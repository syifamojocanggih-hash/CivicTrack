"""
Penyusun data dokumen cetak (Surat Teguran Kontraktor & Rapor Evaluasi Proyek).

Modul ini hanya membentuk struktur data siap cetak (JSON). Render PDF dilakukan
di frontend melalui tampilan HTML/CSS @media print agar tidak menambah
dependensi PDF/C di backend maupun image Docker.
"""
from datetime import date, datetime
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.project import (
    EskalasiKontraktor,
    JenisEskalasi,
    Proyek,
    TahapanProgres,
)
from app.models.report import LaporanMasyarakat
from app.models.user import User, UserRole
from app.services.delay_service import (
    calculate_stage_planned_fraction,
    evaluate_project_delay,
    today_wib,
)


STATUS_KETERLAMBATAN_LABELS = {
    "tepat_waktu": "Tepat Waktu",
    "berisiko": "Berisiko Terlambat",
    "terlambat": "Terlambat",
    "selesai_tepat_waktu": "Selesai Tepat Waktu",
    "selesai_terlambat": "Selesai Terlambat",
    "tidak_dihitung": "Tidak Dihitung",
    "data_jadwal_belum_lengkap": "Data Jadwal Belum Lengkap",
}

ROLE_LABELS = {
    UserRole.admin_dinas: "Admin Dinas/OPD",
    UserRole.pimpinan_instansi: "Pimpinan Instansi",
    UserRole.warga: "Warga",
}


def _clean_text(value: Any, default: str = "-") -> str:
    """Menormalkan teks bebas dan membuang karakter kontrol NUL/ASCII tak tercetak."""
    if value is None:
        return default
    text = "".join(
        ch for ch in str(value)
        if ch in ("\n", "\r", "\t") or ord(ch) >= 32
    ).strip()
    return text or default


def _iso(value: Optional[date]) -> Optional[str]:
    return value.isoformat() if value is not None else None


def _iso_dt(value: Optional[datetime]) -> Optional[str]:
    return value.isoformat() if value is not None else None


def _enum_value(value: Any) -> Optional[str]:
    if value is None:
        return None
    return getattr(value, "value", str(value))


def _role_label(user: Optional[User]) -> str:
    if user is None:
        return "-"
    return ROLE_LABELS.get(user.role, _enum_value(user.role) or "-")


def _instansi(proyek: Proyek) -> Dict[str, str]:
    dinas = proyek.dinas
    return {
        "pemerintah": "Pemerintah Kabupaten Lamongan",
        "opd": _clean_text(dinas.nama_dinas if dinas else None),
        "wilayah": "Kabupaten Lamongan, Provinsi Jawa Timur",
    }


def _profil_proyek(proyek: Proyek) -> Dict[str, Any]:
    return {
        "id": proyek.id,
        "kode_proyek": _clean_text(proyek.kode_proyek),
        "nama_proyek": _clean_text(proyek.nama_proyek),
        "kategori": _enum_value(proyek.kategori),
        "status": _enum_value(proyek.status),
        "deskripsi": _clean_text(proyek.deskripsi),
        "lokasi": {
            "kecamatan": _clean_text(proyek.wilayah.nama_wilayah if proyek.wilayah else None),
            "desa": _clean_text(proyek.desa.nama_wilayah if proyek.desa else None),
            "latitude": float(proyek.latitude) if proyek.latitude is not None else None,
            "longitude": float(proyek.longitude) if proyek.longitude is not None else None,
        },
        "kontraktor_pelaksana": _clean_text(proyek.kontraktor_pelaksana),
        "pejabat_pembuat_komitmen": _clean_text(proyek.pejabat_pembuat_komitmen),
        "konsultan_pengawas": _clean_text(proyek.konsultan_pengawas),
        "kepala_mandor": _clean_text(proyek.kepala_mandor),
        "nomor_kontrak_lpse": _clean_text(proyek.nomor_kontrak_lpse),
        "sumber_dana": _clean_text(proyek.sumber_dana),
        "anggaran": float(proyek.anggaran) if proyek.anggaran is not None else None,
        "tanggal_mulai": _iso(proyek.tanggal_mulai),
        "estimasi_selesai": _iso(proyek.estimasi_selesai),
        "tanggal_kontrak_terbit": _iso(proyek.tanggal_kontrak_terbit),
        "tanggal_mulai_rencana": _iso(proyek.tanggal_mulai_rencana),
        "progres_persen": int(proyek.progres_persen or 0),
    }


def _ringkasan_progres(proyek: Proyek, stages: List[TahapanProgres], ref_date: date) -> Dict[str, Any]:
    delay = evaluate_project_delay(proyek, stages, ref_date=ref_date)
    return {
        "tanggal_evaluasi": ref_date.isoformat(),
        "progres_aktual": float(proyek.progres_persen or 0),
        "progres_rencana": delay.progres_rencana,
        "selisih_progres": delay.selisih_progres,
        "hari_terlambat": delay.hari_terlambat,
        "status_keterlambatan": delay.status_keterlambatan,
        "status_label": STATUS_KETERLAMBATAN_LABELS.get(
            delay.status_keterlambatan, delay.status_keterlambatan
        ),
        "catatan_aturan": delay.catatan_aturan,
    }


def _status_deviasi_tahapan(stage: TahapanProgres, ref_date: date) -> Dict[str, Any]:
    progres = int(stage.progres_persen or 0)
    if progres >= 100:
        return {
            "progres_rencana": 100.0,
            "selisih_progres": round(progres - 100.0, 2),
            "status_deviasi": "selesai",
            "status_deviasi_label": "Selesai",
        }

    planned_fraction = calculate_stage_planned_fraction(stage, ref_date)
    if planned_fraction is None:
        return {
            "progres_rencana": None,
            "selisih_progres": None,
            "status_deviasi": "tanpa_jadwal",
            "status_deviasi_label": "Tanpa Jadwal Rencana",
        }

    if stage.tanggal_rencana_mulai and ref_date < stage.tanggal_rencana_mulai:
        return {
            "progres_rencana": 0.0,
            "selisih_progres": round(0.0 - float(progres), 2),
            "status_deviasi": "belum_mulai",
            "status_deviasi_label": "Belum Dimulai",
        }

    planned_pct = round(planned_fraction * 100.0, 2)
    # Konsisten dengan delay_service.py: selisih = rencana - aktual (positif = terlambat).
    selisih = round(planned_pct - float(progres), 2)
    if selisih >= 5.0:
        code, label = "terlambat", f"Terlambat ({abs(selisih):.1f} poin)"
    elif selisih <= -5.0:
        code, label = "lebih_cepat", f"Lebih Cepat (+{abs(selisih):.1f} poin)"
    else:
        code, label = "sesuai_jadwal", "Sesuai Jadwal"

    return {
        "progres_rencana": planned_pct,
        "selisih_progres": selisih,
        "status_deviasi": code,
        "status_deviasi_label": label,
    }


def _tahapan_rows(stages: List[TahapanProgres], ref_date: date) -> List[Dict[str, Any]]:
    ordered = sorted(
        stages,
        key=lambda s: (
            s.tanggal_rencana_mulai or date.max,
            s.id or 0,
        ),
    )
    rows: List[Dict[str, Any]] = []
    for stage in ordered:
        deviasi = _status_deviasi_tahapan(stage, ref_date)
        rows.append(
            {
                "id": stage.id,
                "nama_tahap": _clean_text(stage.nama_tahap),
                "bobot_persen": int(stage.bobot_persen or 0),
                "progres_persen": int(stage.progres_persen or 0),
                "progres_rencana": deviasi["progres_rencana"],
                "selisih_progres": deviasi["selisih_progres"],
                "status_deviasi": deviasi["status_deviasi"],
                "status_deviasi_label": deviasi["status_deviasi_label"],
                "tanggal_rencana_mulai": _iso(stage.tanggal_rencana_mulai),
                "tanggal_rencana_selesai": _iso(stage.tanggal_rencana_selesai),
                "tanggal_realisasi_mulai": _iso(stage.tanggal_realisasi_mulai),
                "tanggal_realisasi_selesai": _iso(stage.tanggal_realisasi_selesai),
                "catatan": _clean_text(stage.catatan),
            }
        )
    return rows


def _eskalasi_row(esc: EskalasiKontraktor) -> Dict[str, Any]:
    return {
        "id": esc.id,
        "tanggal": _iso(esc.tanggal),
        "jenis": _enum_value(esc.jenis),
        "status": _enum_value(esc.status),
        "tenggat_respon": _iso(esc.tenggat_respon),
        "catatan": _clean_text(esc.catatan),
        "respon_kontraktor": _clean_text(esc.respon_kontraktor) if esc.respon_kontraktor else None,
        "tanggal_respon": _iso_dt(esc.tanggal_respon),
        "nama_pembuat": _clean_text(esc.pembuat.nama if esc.pembuat else None),
    }


def _aduan_row(laporan: LaporanMasyarakat) -> Dict[str, Any]:
    return {
        "id": laporan.id,
        "tanggal": _iso_dt(laporan.created_at),
        "kategori": _enum_value(laporan.kategori),
        "isi_laporan": _clean_text(laporan.isi_laporan),
        "status_tindak_lanjut": _enum_value(laporan.status_tindak_lanjut),
        "tanggapan_dinas": _clean_text(laporan.tanggapan_dinas) if laporan.tanggapan_dinas else None,
    }


def build_surat_teguran(esc: EskalasiKontraktor, current_user: Optional[User] = None) -> Dict[str, Any]:
    """Menyusun data Surat Teguran Resmi Kontraktor untuk eskalasi teguran_tertulis."""
    if esc.jenis != JenisEskalasi.teguran_tertulis:
        raise ValueError("Surat teguran hanya dapat dibuat dari eskalasi berjenis teguran_tertulis.")

    proyek = esc.proyek
    if proyek is None:
        raise ValueError("Eskalasi tidak terhubung dengan proyek.")

    ref_date = today_wib()
    stages = list(proyek.tahapan_list or [])
    ringkasan = _ringkasan_progres(proyek, stages, ref_date)
    profil = _profil_proyek(proyek)
    profil_nama_opd = _clean_text(proyek.dinas.nama_dinas if proyek.dinas else None)
    tahun_surat = esc.tanggal.year if esc.tanggal else ref_date.year
    nomor_surat = f"900/{esc.id:04d}/TEG/{tahun_surat}"

    dasar_teguran: List[str] = []
    status = ringkasan["status_keterlambatan"]
    if status in ("terlambat", "berisiko", "selesai_terlambat"):
        rencana_txt = (
            f"{ringkasan['progres_rencana']:.2f}%"
            if ringkasan["progres_rencana"] is not None
            else "-"
        )
        selisih_txt = (
            f"{ringkasan['selisih_progres']:.2f} poin"
            if ringkasan["selisih_progres"] is not None
            else "-"
        )
        dasar_teguran.append(
            f"Progres fisik aktual {ringkasan['progres_aktual']:.2f}% lebih rendah dari "
            f"rencana {rencana_txt} (selisih {selisih_txt}) per {ref_date.isoformat()}; "
            f"status keterlambatan: {ringkasan['status_label']}."
        )
        if ringkasan["hari_terlambat"] > 0:
            dasar_teguran.append(
                f"Proyek telah melewati estimasi selesai selama {ringkasan['hari_terlambat']} hari."
            )
    elif status == "data_jadwal_belum_lengkap":
        dasar_teguran.append(
            "Data jadwal tahapan belum lengkap sehingga evaluasi keterlambatan belum dapat dihitung secara penuh."
        )
    else:
        dasar_teguran.append(
            f"Hasil pemantauan proyek per {ref_date.isoformat()} menunjukkan status: {ringkasan['status_label']}."
        )
    dasar_teguran.append(f"Catatan eskalasi: {_clean_text(esc.catatan)}")

    instruksi = [
        f"Memberikan tanggapan tertulis atas surat teguran ini kepada {profil_nama_opd}.",
        "Menyusun dan melaksanakan rencana percepatan pekerjaan agar progres fisik kembali sesuai jadwal.",
        "Melaporkan perkembangan tindak lanjut secara berkala kepada PPK dan konsultan pengawas.",
    ]
    if esc.tenggat_respon:
        instruksi.append(
            f"Memenuhi seluruh kewajiban tindak lanjut paling lambat {esc.tenggat_respon.isoformat()}."
        )
    else:
        instruksi.append("Memenuhi seluruh kewajiban tindak lanjut segera setelah surat diterima.")

    pembuat = esc.pembuat
    nama_pembuat = _clean_text(pembuat.nama if pembuat else None)
    jabatan_penandatangan = f"Kepala {profil_nama_opd}" if profil_nama_opd != "-" else "Kepala Dinas"

    return {
        "mode": "surat_teguran",
        "instansi": _instansi(proyek),
        "nomor_surat": nomor_surat,
        "tanggal_surat": _iso(esc.tanggal),
        "tempat_terbit": "Lamongan",
        "proyek": {
            "id": profil["id"],
            "kode_proyek": profil["kode_proyek"],
            "nama_proyek": profil["nama_proyek"],
            "kategori": profil["kategori"],
            "lokasi": profil["lokasi"],
            "anggaran": profil["anggaran"],
            "sumber_dana": profil["sumber_dana"],
            "nomor_kontrak_lpse": profil["nomor_kontrak_lpse"],
            "tanggal_mulai": profil["tanggal_mulai"],
            "estimasi_selesai": profil["estimasi_selesai"],
            "progres_persen": profil["progres_persen"],
        },
        "kontraktor": {
            "nama": profil["kontraktor_pelaksana"],
            "ppk": profil["pejabat_pembuat_komitmen"],
            "konsultan_pengawas": profil["konsultan_pengawas"],
            "kepala_mandor": profil["kepala_mandor"],
            "nomor_kontrak": profil["nomor_kontrak_lpse"],
        },
        "eskalasi": _eskalasi_row(esc),
        "ringkasan_deviasi": ringkasan,
        "dasar_teguran": dasar_teguran,
        "instruksi_tindak_lanjut": instruksi,
        "batas_waktu": _iso(esc.tenggat_respon),
        "batas_waktu_label": (
            f"Paling lambat {esc.tenggat_respon.isoformat()}"
            if esc.tenggat_respon
            else "Segera setelah surat diterima (tenggat respon belum ditetapkan)"
        ),
        "tanda_tangan": {
            "tempat": "Lamongan",
            "tanggal": _iso(esc.tanggal),
            "jabatan": jabatan_penandatangan,
            "nama": nama_pembuat,
            "nip": "-",
            "peran_penerbit": _role_label(pembuat or current_user),
        },
        "diterbitkan_oleh": {
            "nama": nama_pembuat,
            "peran": _role_label(pembuat or current_user),
        },
    }


def build_rapor_evaluasi(
    proyek: Proyek,
    current_user: Optional[User],
    db: Session,
    ref_date: Optional[date] = None,
) -> Dict[str, Any]:
    """Menyusun data Rapor Evaluasi Proyek (progres, tahapan, eskalasi, aduan, kesimpulan)."""
    ref = ref_date or today_wib()
    stages = list(proyek.tahapan_list or [])
    profil = _profil_proyek(proyek)
    ringkasan = _ringkasan_progres(proyek, stages, ref)

    eskalasi_rows = (
        db.query(EskalasiKontraktor)
        .filter(EskalasiKontraktor.proyek_id == proyek.id)
        .order_by(EskalasiKontraktor.created_at.desc())
        .all()
    )
    laporan_rows = (
        db.query(LaporanMasyarakat)
        .filter(LaporanMasyarakat.proyek_id == proyek.id)
        .order_by(LaporanMasyarakat.created_at.desc())
        .limit(100)
        .all()
    )

    eskalasi = [_eskalasi_row(esc) for esc in eskalasi_rows]
    aduan = [_aduan_row(row) for row in laporan_rows]
    aduan_counts: Dict[str, int] = {}
    for row in laporan_rows:
        key = _enum_value(row.status_tindak_lanjut) or "baru"
        aduan_counts[key] = aduan_counts.get(key, 0) + 1
    aduan_belum_selesai = sum(
        count for key, count in aduan_counts.items()
        if key not in ("selesai", "ditolak", "ditindaklanjuti")
    )

    kesimpulan: List[str] = []
    status = ringkasan["status_keterlambatan"]
    if status in ("terlambat", "berisiko", "selesai_terlambat"):
        rencana_txt = (
            f"{ringkasan['progres_rencana']:.2f}%"
            if ringkasan["progres_rencana"] is not None
            else "-"
        )
        kesimpulan.append(
            f"Progres aktual {ringkasan['progres_aktual']:.2f}% dibandingkan rencana {rencana_txt} "
            f"({ringkasan['status_label']}); diperlukan percepatan pekerjaan dan pengawasan intensif."
        )
    elif status == "tepat_waktu":
        kesimpulan.append(
            "Progres fisik sesuai jadwal rencana; pemantauan berkala tetap diperlukan hingga proyek selesai."
        )
    elif status == "data_jadwal_belum_lengkap":
        kesimpulan.append(
            "Data jadwal tahapan belum lengkap; dinas perlu melengkapi tanggal dan bobot tahapan agar evaluasi dapat dihitung."
        )
    else:
        kesimpulan.append(
            f"Status evaluasi saat ini: {ringkasan['status_label']}. Pemantauan berkala tetap dilakukan."
        )

    teguran_tertulis = sum(1 for esc in eskalasi_rows if esc.jenis == JenisEskalasi.teguran_tertulis)
    if teguran_tertulis > 0:
        kesimpulan.append(
            f"Terdapat {teguran_tertulis} surat teguran tertulis yang telah diterbitkan kepada kontraktor pelaksana."
        )
    elif not eskalasi_rows:
        kesimpulan.append(
            "Belum ada eskalasi kontraktor yang tercatat; teguran tertulis dapat diterbitkan bila keterlambatan berlanjut."
        )

    if aduan_belum_selesai > 0:
        kesimpulan.append(
            f"Terdapat {aduan_belum_selesai} aduan warga yang belum selesai ditindaklanjuti; dinas perlu mempercepat respon."
        )
    elif aduan:
        kesimpulan.append("Seluruh aduan warga yang tercatat telah ditindaklanjuti.")
    else:
        kesimpulan.append("Belum ada aduan warga yang tercatat pada proyek ini.")

    return {
        "mode": "rapor_evaluasi",
        "instansi": _instansi(proyek),
        "proyek": profil,
        "anggaran": {
            "pagu": profil["anggaran"],
            "sumber_dana": profil["sumber_dana"],
            "nomor_kontrak_lpse": profil["nomor_kontrak_lpse"],
        },
        "progres": ringkasan,
        "tahapan": _tahapan_rows(stages, ref),
        "eskalasi": eskalasi,
        "aduan_warga": aduan,
        "ringkasan_aduan": {
            "total": len(laporan_rows),
            "belum_selesai": aduan_belum_selesai,
            "per_status": aduan_counts,
        },
        "kesimpulan_tindak_lanjut": kesimpulan,
        "dicetak_pada": datetime.now(ZoneInfo(settings.APP_TIMEZONE)).isoformat(),
        "dicetak_oleh": {
            "nama": _clean_text(current_user.nama if current_user else None),
            "peran": _role_label(current_user),
        },
    }
