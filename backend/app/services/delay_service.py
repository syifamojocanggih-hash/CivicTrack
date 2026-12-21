from dataclasses import dataclass
from datetime import date, datetime
from typing import Dict, Iterable, Optional
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_

from app.core.config import settings
from app.models.project import Proyek, ProyekStatus, TahapanProgres


@dataclass(frozen=True)
class DelayEvaluation:
    status_keterlambatan: str
    progres_rencana: Optional[float]
    selisih_progres: Optional[float]
    hari_terlambat: int
    catatan_aturan: str


def today_wib() -> date:
    """Mengembalikan tanggal hari ini pada zona waktu Asia/Jakarta."""
    return datetime.now(ZoneInfo(settings.APP_TIMEZONE)).date()


def calculate_stage_planned_fraction(stage: TahapanProgres, ref_date: date) -> Optional[float]:
    """Menghitung fraksi waktu terlewati (0.0..1.0) untuk satu tahapan berdasarkan jadwal rencana."""
    start = stage.tanggal_rencana_mulai
    end = stage.tanggal_rencana_selesai
    if start is None or end is None:
        return None
    if end < start:
        return None
    if ref_date < start:
        return 0.0
    if ref_date >= end:
        return 1.0
    total_days = (end - start).days
    if total_days <= 0:
        return 1.0
    elapsed_days = (ref_date - start).days
    return max(0.0, min(1.0, elapsed_days / float(total_days)))


def evaluate_project_delay(
    proyek: Proyek,
    stages: Optional[Iterable[TahapanProgres]] = None,
    ref_date: Optional[date] = None,
) -> DelayEvaluation:
    """
    Satu-satunya sumber kebenaran perhitungan status keterlambatan proyek berbasis aturan.
    """
    tanggal = ref_date or today_wib()
    stage_list = list(stages if stages is not None else (proyek.tahapan_list or []))

    # Proyek berstatus rencana, ditangguhkan, atau peninjauan ulang tidak dihitung
    excluded_statuses = {
        ProyekStatus.planned,
        ProyekStatus.scheduled,
        ProyekStatus.ditangguhkan,
        ProyekStatus.suspended,
        ProyekStatus.tertunda,
        ProyekStatus.dalam_peninjauan_ulang,
    }
    if proyek.status in excluded_statuses:
        return DelayEvaluation(
            status_keterlambatan="tidak_dihitung",
            progres_rencana=None,
            selisih_progres=None,
            hari_terlambat=0,
            catatan_aturan=f"Proyek berstatus '{proyek.status.value}' tidak dihitung dalam pemantauan keterlambatan.",
        )

    # Proyek selesai: evaluasi berdasarkan tanggal realisasi selesai vs estimasi_selesai
    if proyek.status in (ProyekStatus.selesai, ProyekStatus.completed):
        real_dates = [s.tanggal_realisasi_selesai for s in stage_list if s.tanggal_realisasi_selesai is not None]
        if real_dates:
            actual_finish = max(real_dates)
        elif proyek.updated_at is not None:
            actual_finish = proyek.updated_at.date() if hasattr(proyek.updated_at, "date") else proyek.updated_at
        else:
            actual_finish = proyek.estimasi_selesai

        hari_telat = max(0, (actual_finish - proyek.estimasi_selesai).days) if (actual_finish and proyek.estimasi_selesai) else 0
        status_selesai = "selesai_terlambat" if hari_telat > 0 else "selesai_tepat_waktu"
        return DelayEvaluation(
            status_keterlambatan=status_selesai,
            progres_rencana=100.0,
            selisih_progres=round(100.0 - float(proyek.progres_persen or 100), 2),
            hari_terlambat=hari_telat,
            catatan_aturan="Status proyek selesai dinilai dari tanggal realisasi penyelesaian terhadap target selesai.",
        )

    # Tangani edge case: tahapan kosong, bobot total 0, atau tanggal rencana tahapan belum lengkap
    if not stage_list:
        return DelayEvaluation(
            status_keterlambatan="data_jadwal_belum_lengkap",
            progres_rencana=None,
            selisih_progres=None,
            hari_terlambat=0,
            catatan_aturan="Belum ada tahapan jadwal rencana untuk menghitung progres rencana.",
        )

    weighted_stages = [s for s in stage_list if (s.bobot_persen or 0) > 0]
    total_bobot = sum(int(s.bobot_persen or 0) for s in weighted_stages)
    if total_bobot <= 0:
        return DelayEvaluation(
            status_keterlambatan="data_jadwal_belum_lengkap",
            progres_rencana=None,
            selisih_progres=None,
            hari_terlambat=0,
            catatan_aturan="Total bobot tahapan masih 0% sehingga progres rencana tidak dapat dihitung.",
        )

    progres_rencana = 0.0
    for s in weighted_stages:
        frac = calculate_stage_planned_fraction(s, tanggal)
        if frac is None:
            return DelayEvaluation(
                status_keterlambatan="data_jadwal_belum_lengkap",
                progres_rencana=None,
                selisih_progres=None,
                hari_terlambat=0,
                catatan_aturan=f"Tanggal rencana mulai/selesai pada tahapan '{s.nama_tahap}' belum lengkap atau tidak valid.",
            )
        progres_rencana += float(s.bobot_persen or 0) * frac

    progres_rencana_rounded = round(progres_rencana, 2)
    progres_aktual = float(proyek.progres_persen or 0)
    selisih = round(progres_rencana_rounded - progres_aktual, 2)

    hari_terlambat = 0
    if proyek.estimasi_selesai and tanggal > proyek.estimasi_selesai:
        hari_terlambat = (tanggal - proyek.estimasi_selesai).days

    warn_thresh = float(settings.DELAY_WARNING_THRESHOLD_PCT)
    crit_thresh = float(settings.DELAY_CRITICAL_THRESHOLD_PCT)

    if selisih >= crit_thresh or (proyek.estimasi_selesai is not None and tanggal > proyek.estimasi_selesai):
        status_code = "terlambat"
    elif selisih >= warn_thresh:
        status_code = "berisiko"
    else:
        status_code = "tepat_waktu"

    return DelayEvaluation(
        status_keterlambatan=status_code,
        progres_rencana=progres_rencana_rounded,
        selisih_progres=selisih,
        hari_terlambat=hari_terlambat,
        catatan_aturan="Status dihitung otomatis dari jadwal rencana vs progres aktual.",
    )


def check_and_notify_delay_transitions(db: Session, ref_date: Optional[date] = None) -> Dict[str, int]:
    """
    Mendeteksi transisi status keterlambatan proyek melalui scheduler (bukan di endpoint GET).
    Notifikasi 'terlambat' hanya dikirim satu kali per transisi ke status 'terlambat'.
    Jika proyek kembali tepat waktu lalu terlambat lagi, notifikasi akan dikirim ulang.
    """
    from app.services.notification_service import send_project_update_notifications

    active_projects = (
        db.query(Proyek)
        .options(joinedload(Proyek.tahapan_list))
        .filter(
            Proyek.is_published == True,
            Proyek.status.in_([ProyekStatus.berjalan, ProyekStatus.in_progress]),
        )
        .all()
    )

    notified_count = 0
    checked_count = 0

    for proyek in active_projects:
        checked_count += 1
        ev = evaluate_project_delay(proyek, proyek.tahapan_list, ref_date=ref_date)
        new_status = ev.status_keterlambatan

        if new_status == "terlambat":
            if proyek.last_delay_notified_status != "terlambat":
                claimed = db.query(Proyek).filter(
                    Proyek.id == proyek.id,
                    or_(Proyek.last_delay_notified_status != "terlambat", Proyek.last_delay_notified_status.is_(None)),
                ).update({Proyek.last_delay_notified_status: "terlambat"}, synchronize_session=False)
                if not claimed:
                    continue
                db.commit()
                pesan = (
                    f"Peringatan Keterlambatan: Proyek '{proyek.nama_proyek}' berstatus TERLAMBAT "
                    f"(aktual {proyek.progres_persen or 0}% vs rencana {ev.progres_rencana or 0}%)."
                )
                send_project_update_notifications(proyek_id=proyek.id, pesan=pesan)
                notified_count += 1
        else:
            if proyek.last_delay_notified_status != new_status:
                db.query(Proyek).filter(Proyek.id == proyek.id, Proyek.last_delay_notified_status == proyek.last_delay_notified_status).update(
                    {Proyek.last_delay_notified_status: new_status}, synchronize_session=False
                )

    db.commit()
    return {"checked": checked_count, "notified": notified_count}
