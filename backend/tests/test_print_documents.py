from datetime import timedelta
from decimal import Decimal

import pytest

from app.core.security import create_access_token, get_password_hash
from app.models.project import (
    EskalasiKontraktor,
    JenisEskalasi,
    Proyek,
    ProyekKategori,
    ProyekStatus,
    TahapanProgres,
)
from app.models.report import LaporanKategori, LaporanMasyarakat, LaporanStatus
from app.models.user import Dinas, User, UserRole, WilayahAdministratif, WilayahLevel
from app.services.delay_service import today_wib


def _headers(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': user.id, 'email': user.email, 'role': user.role.value})}"}


@pytest.fixture
def print_ctx(db_session):
    today = today_wib()
    wilayah = WilayahAdministratif(
        kode_wilayah="35.24.01",
        nama_wilayah="Kecamatan Lamongan",
        level=WilayahLevel.kecamatan,
    )
    desa = WilayahAdministratif(
        kode_wilayah="35.24.01.1001",
        nama_wilayah="Kelurahan Sidoharjo",
        level=WilayahLevel.desa,
    )
    dinas_a = Dinas(nama_dinas="Dinas PU Bina Marga")
    dinas_b = Dinas(nama_dinas="Dinas Perumahan dan Kawasan Permukiman")
    db_session.add_all([wilayah, desa, dinas_a, dinas_b])
    db_session.commit()
    for obj in [wilayah, desa, dinas_a, dinas_b]:
        db_session.refresh(obj)
    desa.parent_id = wilayah.id
    db_session.commit()

    admin_a = User(
        nama="Admin Bina Marga",
        email="admin.print.a@test.id",
        password_hash=get_password_hash("password123"),
        role=UserRole.admin_dinas,
        dinas_id=dinas_a.id,
        is_active=True,
    )
    admin_b = User(
        nama="Admin Perkim",
        email="admin.print.b@test.id",
        password_hash=get_password_hash("password123"),
        role=UserRole.admin_dinas,
        dinas_id=dinas_b.id,
        is_active=True,
    )
    pimpinan = User(
        nama="Pimpinan Daerah",
        email="pimpinan.print@test.id",
        password_hash=get_password_hash("password123"),
        role=UserRole.pimpinan_instansi,
        is_active=True,
    )
    warga = User(
        nama="Warga Uji",
        email="warga.print@test.id",
        password_hash=get_password_hash("password123"),
        role=UserRole.warga,
        is_active=True,
    )
    db_session.add_all([admin_a, admin_b, pimpinan, warga])
    db_session.commit()
    for user in [admin_a, admin_b, pimpinan, warga]:
        db_session.refresh(user)

    proyek = Proyek(
        nama_proyek="Rekonstruksi Jalan Poros Lamongan",
        kategori=ProyekKategori.jalan,
        deskripsi="Peningkatan struktur jalan poros kabupaten.",
        latitude=Decimal("-7.118000"),
        longitude=Decimal("112.416000"),
        wilayah_id=wilayah.id,
        desa_id=desa.id,
        dinas_id=dinas_a.id,
        anggaran=Decimal("7500000000"),
        status=ProyekStatus.berjalan,
        progres_persen=30,
        tanggal_mulai=today - timedelta(days=30),
        estimasi_selesai=today + timedelta(days=30),
        kontraktor_pelaksana="PT Kontraktor Maju",
        pejabat_pembuat_komitmen=None,
        konsultan_pengawas="CV Konsultan Pengawas",
        kepala_mandor=None,
        nomor_kontrak_lpse="602/SPK/2026",
        sumber_dana="DAK Fisik",
        dibuat_oleh=admin_a.id,
        is_published=True,
    )
    db_session.add(proyek)
    db_session.commit()
    db_session.refresh(proyek)

    tahap = TahapanProgres(
        proyek_id=proyek.id,
        nama_tahap="Perkerasan Beton Badan Jalan",
        progres_persen=30,
        bobot_persen=100,
        tanggal_rencana_mulai=today - timedelta(days=20),
        tanggal_rencana_selesai=today + timedelta(days=20),
        dicatat_oleh=admin_a.id,
    )
    db_session.add(tahap)
    db_session.commit()
    db_session.refresh(tahap)

    esc_tertulis = EskalasiKontraktor(
        proyek_id=proyek.id,
        dibuat_oleh=admin_a.id,
        tanggal=today,
        jenis=JenisEskalasi.teguran_tertulis,
        catatan='<script>alert("xss")</script> Mohon percepat pekerjaan badan jalan.',
        tenggat_respon=today + timedelta(days=3),
    )
    esc_lisan = EskalasiKontraktor(
        proyek_id=proyek.id,
        dibuat_oleh=admin_a.id,
        tanggal=today - timedelta(days=1),
        jenis=JenisEskalasi.teguran_lisan,
        catatan="Peringatan lisan kepada pelaksana lapangan.",
    )
    laporan = LaporanMasyarakat(
        proyek_id=proyek.id,
        user_id=warga.id,
        kategori=LaporanKategori.keterlambatan,
        isi_laporan="Alat berat tidak terlihat beroperasi selama seminggu.",
        status_tindak_lanjut=LaporanStatus.baru,
    )
    db_session.add_all([esc_tertulis, esc_lisan, laporan])
    db_session.commit()
    db_session.refresh(esc_tertulis)
    db_session.refresh(esc_lisan)

    return {
        "proyek": proyek,
        "tahap": tahap,
        "esc_tertulis": esc_tertulis,
        "esc_lisan": esc_lisan,
        "laporan": laporan,
        "admin_a": admin_a,
        "admin_b": admin_b,
        "pimpinan": pimpinan,
        "warga": warga,
    }


def test_surat_teguran_rbac_dan_validasi_jenis_eskalasi(client, print_ctx):
    esc_tertulis = print_ctx["esc_tertulis"]
    esc_lisan = print_ctx["esc_lisan"]
    url_tertulis = f"/api/v1/eskalasi/{esc_tertulis.id}/surat-teguran"
    url_lisan = f"/api/v1/eskalasi/{esc_lisan.id}/surat-teguran"

    # Tanpa token 401, warga 403, admin dinas lain 403
    assert client.get(url_tertulis).status_code == 401
    assert client.get(url_tertulis, headers=_headers(print_ctx["warga"])).status_code == 403
    assert client.get(url_tertulis, headers=_headers(print_ctx["admin_b"])).status_code == 403

    # Admin dinas pemilik dan pimpinan diizinkan
    res_admin = client.get(url_tertulis, headers=_headers(print_ctx["admin_a"]))
    res_pimpinan = client.get(url_tertulis, headers=_headers(print_ctx["pimpinan"]))
    assert res_admin.status_code == 200
    assert res_pimpinan.status_code == 200

    # Eskalasi non teguran_tertulis ditolak 422
    res_lisan = client.get(url_lisan, headers=_headers(print_ctx["admin_a"]))
    assert res_lisan.status_code == 422
    assert "teguran_tertulis" in res_lisan.json()["detail"]


def test_surat_teguran_data_lengkap_dan_fallback_strip(client, print_ctx):
    res = client.get(
        f"/api/v1/eskalasi/{print_ctx['esc_tertulis'].id}/surat-teguran",
        headers=_headers(print_ctx["admin_a"]),
    )
    assert res.status_code == 200
    body = res.json()

    assert body["mode"] == "surat_teguran"
    assert body["instansi"]["pemerintah"] == "Pemerintah Kabupaten Lamongan"
    assert body["instansi"]["opd"] == "Dinas PU Bina Marga"
    assert body["nomor_surat"].startswith("900/")
    assert "/TEG/" in body["nomor_surat"]
    assert body["tanggal_surat"] == today_wib().isoformat()

    assert body["proyek"]["nama_proyek"] == "Rekonstruksi Jalan Poros Lamongan"
    assert body["proyek"]["kode_proyek"] == "-"
    assert body["proyek"]["lokasi"]["kecamatan"] == "Kecamatan Lamongan"
    assert body["proyek"]["lokasi"]["desa"] == "Kelurahan Sidoharjo"

    # Field kosong harus menjadi "-"
    assert body["kontraktor"]["nama"] == "PT Kontraktor Maju"
    assert body["kontraktor"]["ppk"] == "-"
    assert body["kontraktor"]["konsultan_pengawas"] == "CV Konsultan Pengawas"
    assert body["kontraktor"]["kepala_mandor"] == "-"

    assert body["ringkasan_deviasi"]["status_keterlambatan"] in ("terlambat", "berisiko")
    assert body["ringkasan_deviasi"]["progres_rencana"] is not None
    assert body["dasar_teguran"]
    assert any("Catatan eskalasi" in item for item in body["dasar_teguran"])
    assert body["instruksi_tindak_lanjut"]
    assert body["batas_waktu"] == (today_wib() + timedelta(days=3)).isoformat()
    assert body["tanda_tangan"]["nama"] == "Admin Bina Marga"
    assert body["tanda_tangan"]["jabatan"] == "Kepala Dinas PU Bina Marga"

    # Teks bebas dikembalikan sebagai data mentah; escape dilakukan saat render React.
    assert "<script>" in body["eskalasi"]["catatan"]


def test_rapor_evaluasi_rbac_dan_kelengkapan_data(client, print_ctx):
    proyek = print_ctx["proyek"]
    url = f"/api/v1/proyek/{proyek.id}/rapor-evaluasi"

    assert client.get(url).status_code == 401
    assert client.get(url, headers=_headers(print_ctx["warga"])).status_code == 403
    assert client.get(url, headers=_headers(print_ctx["admin_b"])).status_code == 403

    res_admin = client.get(url, headers=_headers(print_ctx["admin_a"]))
    res_pimpinan = client.get(url, headers=_headers(print_ctx["pimpinan"]))
    assert res_admin.status_code == 200
    assert res_pimpinan.status_code == 200

    body = res_admin.json()
    assert body["mode"] == "rapor_evaluasi"
    assert body["instansi"]["opd"] == "Dinas PU Bina Marga"
    assert body["proyek"]["nama_proyek"] == "Rekonstruksi Jalan Poros Lamongan"
    assert body["proyek"]["kontraktor_pelaksana"] == "PT Kontraktor Maju"
    assert body["anggaran"]["pagu"] == 7500000000.0
    assert body["anggaran"]["sumber_dana"] == "DAK Fisik"
    assert body["progres"]["progres_aktual"] == 30.0
    assert body["progres"]["progres_rencana"] is not None
    assert body["progres"]["status_keterlambatan"] in ("terlambat", "berisiko")

    assert len(body["tahapan"]) == 1
    tahap = body["tahapan"][0]
    assert tahap["nama_tahap"] == "Perkerasan Beton Badan Jalan"
    assert tahap["bobot_persen"] == 100
    assert tahap["status_deviasi"] in ("terlambat", "sesuai_jadwal", "lebih_cepat")
    assert "status_deviasi_label" in tahap
    # Konsistensi tanda: selisih_progres = rencana - aktual (positif = terlambat)
    if tahap["progres_rencana"] is not None:
        expected_selisih = round(tahap["progres_rencana"] - tahap["progres_persen"], 2)
        assert tahap["selisih_progres"] == expected_selisih

    assert len(body["eskalasi"]) == 2
    assert {e["jenis"] for e in body["eskalasi"]} == {"teguran_tertulis", "teguran_lisan"}
    assert len(body["aduan_warga"]) == 1
    assert body["ringkasan_aduan"]["total"] == 1
    assert body["ringkasan_aduan"]["belum_selesai"] == 1
    assert body["kesimpulan_tindak_lanjut"]
    assert any("teguran tertulis" in item.lower() for item in body["kesimpulan_tindak_lanjut"])
    assert body["dicetak_oleh"]["nama"] == "Admin Bina Marga"
    assert body["dicetak_oleh"]["peran"] == "Admin Dinas/OPD"


def test_endpoint_dokumen_404_untuk_data_tidak_ada(client, print_ctx):
    h_admin = _headers(print_ctx["admin_a"])
    assert client.get("/api/v1/eskalasi/99999/surat-teguran", headers=h_admin).status_code == 404
    assert client.get("/api/v1/proyek/99999/rapor-evaluasi", headers=h_admin).status_code == 404
