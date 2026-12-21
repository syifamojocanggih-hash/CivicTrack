from datetime import date, timedelta
from decimal import Decimal
import json

from app.core.security import create_access_token, get_password_hash
from app.models.report import LaporanKategori, LaporanMasyarakat, LaporanStatus
from app.models.notification import SubscriptionNotifikasi
from app.models.project import (
    EskalasiKontraktor,
    JenisEskalasi,
    Proyek,
    ProyekKategori,
    ProyekStatus,
    StatusEskalasi,
    TahapanProgres,
)
from app.models.user import Dinas, User, UserRole, WilayahAdministratif, WilayahLevel
import app.services.delay_service as delay_service_mod
import app.services.notification_service as notif_service_mod


def _create_refinement_fixture(db_session):
    wilayah = WilayahAdministratif(
        kode_wilayah="35.24.01",
        nama_wilayah="Kecamatan Lamongan",
        level=WilayahLevel.kecamatan,
    )
    dinas_owner = Dinas(nama_dinas="Dinas Pekerjaan Umum Bina Marga")
    dinas_other = Dinas(nama_dinas="Dinas Perumahan Rakyat")
    db_session.add_all([wilayah, dinas_owner, dinas_other])
    db_session.commit()
    for obj in (wilayah, dinas_owner, dinas_other):
        db_session.refresh(obj)

    admin_owner = User(
        nama="Admin Pemilik",
        email="owner.refinement@test.id",
        password_hash=get_password_hash("Password123"),
        role=UserRole.admin_dinas,
        dinas_id=dinas_owner.id,
        is_active=True,
    )
    admin_other = User(
        nama="Admin Lain",
        email="other.refinement@test.id",
        password_hash=get_password_hash("Password123"),
        role=UserRole.admin_dinas,
        dinas_id=dinas_other.id,
        is_active=True,
    )
    pimpinan = User(
        nama="Pimpinan Daerah",
        email="pimpinan.refinement@test.id",
        password_hash=get_password_hash("Password123"),
        role=UserRole.pimpinan_instansi,
        is_active=True,
    )
    warga = User(
        nama="Budi Pelapor Rahasia",
        email="rahasia.pelapor@test.id",
        password_hash=get_password_hash("Password123"),
        role=UserRole.warga,
        is_active=True,
    )
    db_session.add_all([admin_owner, admin_other, pimpinan, warga])
    db_session.commit()
    for u in (admin_owner, admin_other, pimpinan, warga):
        db_session.refresh(u)

    today = date.today()
    proyek = Proyek(
        nama_proyek="Pelebaran Ruas Jalan Refinement",
        kategori=ProyekKategori.jalan,
        latitude=Decimal("-7.116700"),
        longitude=Decimal("112.416700"),
        wilayah_id=wilayah.id,
        dinas_id=dinas_owner.id,
        anggaran=Decimal("4000000000"),
        status=ProyekStatus.berjalan,
        progres_persen=20,
        tanggal_mulai=today - timedelta(days=30),
        estimasi_selesai=today + timedelta(days=10),
        kontraktor_pelaksana="PT Karya Mandiri",
        nomor_kontrak_lpse="602/SPK/REF-01",
        dibuat_oleh=admin_owner.id,
        is_published=True,
    )
    db_session.add(proyek)
    db_session.commit()
    db_session.refresh(proyek)

    tahap = TahapanProgres(
        proyek_id=proyek.id,
        nama_tahap="Pekerjaan Struktur Jalan",
        progres_persen=20,
        bobot_persen=100,
        tanggal_rencana_mulai=today - timedelta(days=30),
        tanggal_rencana_selesai=today + timedelta(days=10),
        dicatat_oleh=admin_owner.id,
    )
    db_session.add(tahap)
    db_session.add(SubscriptionNotifikasi(user_id=warga.id, proyek_id=proyek.id))
    db_session.commit()
    db_session.refresh(tahap)

    def auth_header(user: User) -> dict[str, str]:
        token = create_access_token({"sub": user.id, "email": user.email, "role": user.role.value})
        return {"Authorization": f"Bearer {token}"}

    return {
        "proyek": proyek,
        "tahap": tahap,
        "admin_owner": admin_owner,
        "admin_other": admin_other,
        "pimpinan": pimpinan,
        "warga": warga,
        "h_owner": auth_header(admin_owner),
        "h_other": auth_header(admin_other),
        "h_pimpinan": auth_header(pimpinan),
        "h_warga": auth_header(warga),
    }


def test_delay_notify_called_twice_consecutively_sends_only_one_notification(db_session, monkeypatch):
    """2a. check_and_notify_delay_transitions dipanggil dua kali berurutan -> hanya 1 notifikasi."""
    fx = _create_refinement_fixture(db_session)
    proyek = fx["proyek"]

    sent: list[tuple[int, str]] = []
    monkeypatch.setattr(
        notif_service_mod,
        "send_project_update_notifications",
        lambda proyek_id, pesan: sent.append((proyek_id, pesan)),
    )

    ref_day = date.today()
    first_run = delay_service_mod.check_and_notify_delay_transitions(db_session, ref_date=ref_day)
    second_run = delay_service_mod.check_and_notify_delay_transitions(db_session, ref_date=ref_day)

    assert first_run["notified"] == 1
    assert second_run["notified"] == 0
    assert len(sent) == 1
    assert sent[0][0] == proyek.id
    db_session.refresh(proyek)
    assert proyek.last_delay_notified_status == "terlambat"


def test_delay_notify_transition_late_to_ontime_to_late_resends_notification(db_session, monkeypatch):
    """2b. Transisi terlambat -> tepat_waktu -> terlambat lagi mengirim notifikasi ulang."""
    fx = _create_refinement_fixture(db_session)
    proyek = fx["proyek"]
    tahap = fx["tahap"]

    sent: list[tuple[int, str]] = []
    monkeypatch.setattr(
        notif_service_mod,
        "send_project_update_notifications",
        lambda proyek_id, pesan: sent.append((proyek_id, pesan)),
    )

    today = date.today()
    # 1) Terlambat (aktual 20% vs rencana ~75%) -> kirim notifikasi #1
    r1 = delay_service_mod.check_and_notify_delay_transitions(db_session, ref_date=today)
    assert r1["notified"] == 1
    assert len(sent) == 1

    # 2) Pulih menjadi tepat_waktu (aktual 85% vs rencana ~75%) -> reset state, tidak kirim notifikasi
    tahap.progres_persen = 85
    proyek.progres_persen = 85
    db_session.commit()
    r2 = delay_service_mod.check_and_notify_delay_transitions(db_session, ref_date=today)
    assert r2["notified"] == 0
    assert len(sent) == 1
    db_session.refresh(proyek)
    assert proyek.last_delay_notified_status == "tepat_waktu"

    # 3) Kembali terlambat (melewati tanggal rencana selesai dengan progres 85%) -> kirim notifikasi #2
    r3 = delay_service_mod.check_and_notify_delay_transitions(db_session, ref_date=today + timedelta(days=15))
    assert r3["notified"] == 1
    assert len(sent) == 2


def test_public_endpoints_escalation_privacy_strict_json_inspection(client, db_session):
    """2c. GET /proyek/{id} & GET /proyek/{id}/eskalasi tanpa token bebas catatan, respon, PII, & status terkirim."""
    fx = _create_refinement_fixture(db_session)
    proyek = fx["proyek"]
    warga = fx["warga"]
    admin_owner = fx["admin_owner"]

    aduan = LaporanMasyarakat(
        proyek_id=proyek.id,
        user_id=warga.id,
        kategori=LaporanKategori.keterlambatan,
        isi_laporan="Pekerjaan berhenti di lapangan",
        status_tindak_lanjut=LaporanStatus.terverifikasi,
    )
    db_session.add(aduan)
    db_session.commit()
    db_session.refresh(aduan)

    esc_hidden = EskalasiKontraktor(
        proyek_id=proyek.id,
        aduan_id=aduan.id,
        dibuat_oleh=admin_owner.id,
        tanggal=date.today(),
        jenis=JenisEskalasi.teguran_lisan,
        catatan="RAHASIA_INTERNAL_BELUM_VERIF",
        respon_kontraktor="RESPON_INTERNAL_BELUM_VERIF",
        status=StatusEskalasi.terkirim,
    )
    esc_visible = EskalasiKontraktor(
        proyek_id=proyek.id,
        aduan_id=aduan.id,
        dibuat_oleh=admin_owner.id,
        tanggal=date.today(),
        jenis=JenisEskalasi.teguran_tertulis,
        catatan="RAHASIA_INTERNAL_VERIFIED",
        respon_kontraktor="RESPON_KONTRAKTOR_RAHASIA",
        status=StatusEskalasi.terverifikasi,
    )
    db_session.add_all([esc_hidden, esc_visible])
    db_session.commit()

    allowed_public_statuses = {"terverifikasi", "direspon", "selesai"}

    detail_resp = client.get(f"/api/v1/proyek/{proyek.id}")
    assert detail_resp.status_code == 200
    detail_json = detail_resp.json()
    detail_serialized = json.dumps(detail_json)

    assert len(detail_json["eskalasi_ringkasan"]) == 1
    assert detail_json["eskalasi_ringkasan"][0]["status"] in allowed_public_statuses
    for forbidden_str in (
        "RAHASIA_INTERNAL_BELUM_VERIF",
        "RAHASIA_INTERNAL_VERIFIED",
        "RESPON_INTERNAL_BELUM_VERIF",
        "RESPON_KONTRAKTOR_RAHASIA",
        "rahasia.pelapor@test.id",
        "Budi Pelapor Rahasia",
    ):
        assert forbidden_str not in detail_serialized

    for item in detail_json["eskalasi_ringkasan"]:
        assert item["status"] in allowed_public_statuses
        for forbidden_key in ("catatan", "respon_kontraktor", "dibuat_oleh", "aduan_id", "email", "nama_pelapor"):
            assert forbidden_key not in item

    esc_resp = client.get(f"/api/v1/proyek/{proyek.id}/eskalasi")
    assert esc_resp.status_code == 200
    esc_json = esc_resp.json()
    esc_serialized = json.dumps(esc_json)

    assert len(esc_json) == 1
    assert esc_json[0]["status"] in allowed_public_statuses
    for forbidden_str in (
        "RAHASIA_INTERNAL_BELUM_VERIF",
        "RAHASIA_INTERNAL_VERIFIED",
        "RESPON_KONTRAKTOR_RAHASIA",
        "rahasia.pelapor@test.id",
        "Budi Pelapor Rahasia",
    ):
        assert forbidden_str not in esc_serialized
    for forbidden_key in ("catatan", "respon_kontraktor", "dibuat_oleh", "aduan_id", "email", "nama_pelapor"):
        assert forbidden_key not in esc_json[0]


def test_actual_progress_and_delay_status_identical_across_all_endpoints(client, db_session):
    """2d. Progres aktual & status keterlambatan identik di list, detail, /stats/keterlambatan, & /stats/pimpinan-analytics."""
    fx = _create_refinement_fixture(db_session)
    proyek = fx["proyek"]
    h_pimpinan = fx["h_pimpinan"]

    list_res = client.get("/api/v1/proyek")
    detail_res = client.get(f"/api/v1/proyek/{proyek.id}")
    keterlambatan_res = client.get("/api/v1/stats/keterlambatan")
    pimpinan_res = client.get("/api/v1/stats/pimpinan-analytics", headers=h_pimpinan)

    assert list_res.status_code == 200
    assert detail_res.status_code == 200
    assert keterlambatan_res.status_code == 200
    assert pimpinan_res.status_code == 200

    list_item = next(p for p in list_res.json()["items"] if p["id"] == proyek.id)
    detail_item = detail_res.json()
    keterlambatan_data = keterlambatan_res.json()
    pimpinan_data = pimpinan_res.json()

    # Progres aktual & status keterlambatan identik antara list dan detail
    assert list_item["progres_persen"] == detail_item["progres_persen"] == 20
    assert list_item["status_keterlambatan"] == detail_item["status_keterlambatan"] == "terlambat"

    # Agregat /stats/keterlambatan mencerminkan status terlambat yang sama
    assert keterlambatan_data["per_status"]["terlambat"] == 1
    assert any(d["terlambat"] == 1 for d in keterlambatan_data["per_dinas"])

    # EWS di /stats/pimpinan-analytics mencerminkan progres aktual & status keterlambatan yang sama
    ews_match = next(
        (alert for alert in pimpinan_data["ews_alerts"] if proyek.nama_proyek in alert["title"]),
        None,
    )
    assert ews_match is not None
    assert "Terlambat" in ews_match["title"]
    assert "Progres aktual 20%" in ews_match["deskripsi"]


def test_escalation_status_update_rbac_owner_and_pimpinan_only(client, db_session):
    """2e. Hanya admin_dinas pemilik atau pimpinan yang bisa mengubah status eskalasi; lainnya ditolak."""
    fx = _create_refinement_fixture(db_session)
    proyek = fx["proyek"]

    create_res = client.post(
        f"/api/v1/proyek/{proyek.id}/eskalasi",
        json={
            "jenis": "teguran_tertulis",
            "catatan": "Teguran resmi karena progres tertinggal jauh dari rencana.",
            "tenggat_respon": (date.today() + timedelta(days=7)).isoformat(),
        },
        headers=fx["h_owner"],
    )
    assert create_res.status_code == 201
    esc_id = create_res.json()["id"]

    # Tanpa token -> 401
    assert client.patch(f"/api/v1/eskalasi/{esc_id}", json={"status": "terverifikasi"}).status_code == 401

    # Warga -> 403
    assert client.patch(
        f"/api/v1/eskalasi/{esc_id}",
        json={"status": "terverifikasi"},
        headers=fx["h_warga"],
    ).status_code == 403

    # Admin dinas lain -> 403
    assert client.patch(
        f"/api/v1/eskalasi/{esc_id}",
        json={"status": "terverifikasi"},
        headers=fx["h_other"],
    ).status_code == 403

    # Admin dinas pemilik -> 200
    owner_upd = client.patch(
        f"/api/v1/eskalasi/{esc_id}",
        json={"status": "terverifikasi"},
        headers=fx["h_owner"],
    )
    assert owner_upd.status_code == 200
    assert owner_upd.json()["status"] == "terverifikasi"

    # Pimpinan instansi -> 200
    pimp_upd = client.patch(
        f"/api/v1/eskalasi/{esc_id}",
        json={"status": "selesai", "respon_kontraktor": "Kontraktor menambah shift kerja."},
        headers=fx["h_pimpinan"],
    )
    assert pimp_upd.status_code == 200
    assert pimp_upd.json()["status"] == "selesai"


def test_scheduler_registers_configurable_delay_interval_job():
    """4. Scheduler mendaftarkan job pengecekan keterlambatan berkala sesuai DELAY_CHECK_INTERVAL_HOURS."""
    from app.core.config import settings
    from app.core import scheduler as sched_mod

    assert 1 <= settings.DELAY_CHECK_INTERVAL_HOURS <= 24
    if not sched_mod.HAS_APSCHEDULER or sched_mod.scheduler is None:
        return

    was_running = sched_mod.scheduler.running
    sched_mod.start_scheduler()
    try:
        job = sched_mod.scheduler.get_job("periodic_delay_transition_job")
        assert job is not None
        assert job.coalesce is True
        assert job.max_instances == 1
        assert int(job.trigger.interval.total_seconds()) == settings.DELAY_CHECK_INTERVAL_HOURS * 3600
    finally:
        if not was_running:
            sched_mod.stop_scheduler()
