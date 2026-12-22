import json
from datetime import date, timedelta
from types import SimpleNamespace

import pytest

from app.models.ai_route import SavedRoute
from app.models.project import Proyek, ProyekKategori, ProyekStatus, TahapanProgres
from app.models.user import Dinas, User, UserRole, WilayahAdministratif
from app.services.notification_dispatcher import NotificationDispatcher
from app.services.road_work_service import (
    ROUTE_ALERT_WINDOW_DAYS,
    evaluate_road_work_schedule,
    is_road_body_stage,
    is_route_alert_allowed,
    today_wib,
)


REF = date(2026, 6, 15)


def _stage(nama, mulai, selesai, progres=0, **extra):
    return SimpleNamespace(
        id=extra.get("id", 1),
        nama_tahap=nama,
        progres_persen=progres,
        tanggal_rencana_mulai=mulai,
        tanggal_rencana_selesai=selesai,
        tanggal_realisasi_mulai=extra.get("tanggal_realisasi_mulai"),
        tanggal_realisasi_selesai=extra.get("tanggal_realisasi_selesai"),
    )


def test_is_road_body_stage_mendeteksi_tahap_badan_jalan_dan_menolak_non_jalan():
    assert is_road_body_stage({"nama_tahap": "Pekerjaan Badan Jalan (Pengaspalan)"})
    assert is_road_body_stage({"nama_tahap": "Pengecoran Pelat Rigid Pavement K-350"})
    assert is_road_body_stage({"nama_tahap": "Pemasangan Lapis Pondasi Semen Agregat"})
    assert not is_road_body_stage({"nama_tahap": "Pekerjaan Drainase & Box Culvert"})
    assert not is_road_body_stage({"nama_tahap": "Pengecoran Pilar Jembatan"})
    # Nama generik hanya dikenali untuk proyek kategori jalan
    assert not is_road_body_stage({"nama_tahap": "Pekerjaan Konstruksi Utama"})
    assert is_road_body_stage({"nama_tahap": "Pekerjaan Konstruksi Utama"}, "jalan")


def test_tahapan_belum_mulai_tidak_dialihkan():
    stages = [
        _stage("Pengaspalan Badan Jalan", REF + timedelta(days=30), REF + timedelta(days=45)),
    ]
    result = evaluate_road_work_schedule(stages, ref_date=REF)
    assert result.status == "upcoming"
    assert result.is_active is False
    assert result.is_upcoming is True
    assert result.is_soon is False
    assert result.next_stage["nama_tahap"] == "Pengaspalan Badan Jalan"
    assert result.closure_start is None
    assert result.closure_end is None


def test_tahapan_mendatang_dalam_14_hari_dianggap_segera_mulai():
    stages = [
        _stage("Pengaspalan Badan Jalan", REF + timedelta(days=7), REF + timedelta(days=20)),
    ]
    result = evaluate_road_work_schedule(stages, ref_date=REF)
    assert result.status == "upcoming"
    assert result.is_soon is True
    assert (result.next_stage["tanggal_rencana_mulai"]) == (REF + timedelta(days=7)).isoformat()


def test_tahapan_sedang_berlangsung_aktif_dan_dialihkan():
    stages = [
        _stage("Pengaspalan Badan Jalan", REF - timedelta(days=2), REF + timedelta(days=5), progres=40),
    ]
    result = evaluate_road_work_schedule(stages, ref_date=REF)
    assert result.status == "active"
    assert result.is_active is True
    assert result.closure_start == REF - timedelta(days=2)
    assert result.closure_end == REF + timedelta(days=5)
    assert [s["nama_tahap"] for s in result.active_stages] == ["Pengaspalan Badan Jalan"]


def test_tahapan_berlangsung_fisik_tanpa_tanggal_rencana_tetap_aktif():
    stages = [
        _stage("Pekerjaan Badan Jalan", None, None, progres=55),
    ]
    result = evaluate_road_work_schedule(stages, ref_date=REF)
    assert result.status == "active"
    assert result.is_active is True


def test_tahapan_sudah_selesai_tidak_dialihkan():
    stages = [
        _stage("Pengaspalan Badan Jalan", REF - timedelta(days=20), REF - timedelta(days=5), progres=100),
    ]
    result = evaluate_road_work_schedule(stages, ref_date=REF)
    assert result.status == "completed"
    assert result.is_active is False
    assert result.is_upcoming is False
    assert result.next_stage is None


def test_tahapan_non_badan_jalan_tidak_dialihkan():
    stages = [
        _stage("Pekerjaan Drainase & Box Culvert", REF - timedelta(days=2), REF + timedelta(days=5), progres=40),
    ]
    result = evaluate_road_work_schedule(stages, ref_date=REF)
    assert result.status == "no_road_stages"
    assert result.has_road_stages is False
    assert result.is_active is False


def test_tanpa_data_tahapan_mempertahankan_perilaku_default():
    result = evaluate_road_work_schedule([], ref_date=REF)
    assert result.status == "no_data"
    assert result.is_active is False

    proyek = SimpleNamespace(
        id=1,
        status=ProyekStatus.berjalan,
        progres_persen=50,
        kategori=ProyekKategori.jalan,
        tahapan_list=[],
    )
    # Proyek tanpa tahapan sama sekali tetap memakai aturan default lama
    assert is_route_alert_allowed(proyek, ref_date=REF) is True


def test_gate_notifikasi_rute_hanya_aktif_atau_segera_mulai():
    def proyek_dengan(stages):
        return SimpleNamespace(
            id=1,
            status=ProyekStatus.berjalan,
            progres_persen=40,
            kategori=ProyekKategori.jalan,
            tahapan_list=stages,
        )

    far_upcoming = proyek_dengan([
        _stage("Pengaspalan Badan Jalan", REF + timedelta(days=ROUTE_ALERT_WINDOW_DAYS + 5), REF + timedelta(days=40)),
    ])
    soon_upcoming = proyek_dengan([
        _stage("Pengaspalan Badan Jalan", REF + timedelta(days=3), REF + timedelta(days=20)),
    ])
    active = proyek_dengan([
        _stage("Pengaspalan Badan Jalan", REF - timedelta(days=1), REF + timedelta(days=10)),
    ])
    completed = proyek_dengan([
        _stage("Pengaspalan Badan Jalan", REF - timedelta(days=30), REF - timedelta(days=1), progres=100),
    ])
    non_road = proyek_dengan([
        _stage("Pekerjaan Drainase", REF - timedelta(days=1), REF + timedelta(days=10)),
    ])

    assert is_route_alert_allowed(far_upcoming, ref_date=REF) is False
    assert is_route_alert_allowed(soon_upcoming, ref_date=REF) is True
    assert is_route_alert_allowed(active, ref_date=REF) is True
    assert is_route_alert_allowed(completed, ref_date=REF) is False
    assert is_route_alert_allowed(non_road, ref_date=REF) is False


@pytest.fixture
def road_project_base(db_session):
    wilayah = WilayahAdministratif(
        kode_wilayah="35.24.23",
        nama_wilayah="Kecamatan Lamongan (Kota)",
        level="kecamatan",
    )
    db_session.add(wilayah)
    db_session.flush()

    dinas = Dinas(nama_dinas="Dinas PU Bina Marga", wilayah_id=wilayah.id)
    db_session.add(dinas)
    db_session.flush()

    admin = User(
        nama="Admin PU",
        email="admin.pu.roadwork@lamongankab.go.id",
        password_hash="hashed_pw",
        role=UserRole.admin_dinas,
        is_active=True,
        wilayah_id=wilayah.id,
        dinas_id=dinas.id,
    )
    commuter = User(
        nama="Warga Komuter",
        email="komuter.roadwork@lamongankab.go.id",
        password_hash="hashed_pw",
        role=UserRole.warga,
        is_active=True,
        wilayah_id=wilayah.id,
    )
    db_session.add_all([admin, commuter])
    db_session.commit()
    return {"wilayah": wilayah, "dinas": dinas, "admin": admin, "commuter": commuter}


def _buat_proyek(db_session, base, **overrides):
    today = today_wib()
    data = dict(
        nama_proyek="Rekonstruksi Jalan Poros Lamongan",
        kategori=ProyekKategori.jalan,
        status=ProyekStatus.berjalan,
        latitude=-7.1197,
        longitude=112.4150,
        wilayah_id=base["wilayah"].id,
        dinas_id=base["dinas"].id,
        dibuat_oleh=base["admin"].id,
        anggaran=2500000000,
        tanggal_mulai=today - timedelta(days=30),
        estimasi_selesai=today + timedelta(days=60),
        tanggal_mulai_rencana=today - timedelta(days=30),
        radius_dampak_meter=1000,
        jalur_terdampak=json.dumps([[-7.1197, 112.4150]]),
        is_published=True,
    )
    data.update(overrides)
    proyek = Proyek(**data)
    db_session.add(proyek)
    db_session.commit()
    db_session.refresh(proyek)
    return proyek


def _tambah_tahap(db_session, proyek, base, nama, mulai, selesai, progres=0):
    tahap = TahapanProgres(
        proyek_id=proyek.id,
        nama_tahap=nama,
        progres_persen=progres,
        bobot_persen=50,
        tanggal_rencana_mulai=mulai,
        tanggal_rencana_selesai=selesai,
        dicatat_oleh=base["admin"].id,
    )
    db_session.add(tahap)
    db_session.commit()
    db_session.refresh(tahap)
    return tahap


def test_endpoint_jadwal_badan_jalan_mengembalikan_status_aktif(client, db_session, road_project_base):
    proyek = _buat_proyek(db_session, road_project_base)
    today = today_wib()
    _tambah_tahap(
        db_session,
        proyek,
        road_project_base,
        "Pengaspalan Badan Jalan",
        today - timedelta(days=1),
        today + timedelta(days=5),
        progres=30,
    )

    res = client.get(f"/api/v1/proyek/{proyek.id}/jadwal-badan-jalan")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "active"
    assert body["is_active"] is True
    assert body["active_stages"][0]["nama_tahap"] == "Pengaspalan Badan Jalan"
    assert body["closure_start"] == (today - timedelta(days=1)).isoformat()
    assert body["closure_end"] == (today + timedelta(days=5)).isoformat()


def test_endpoint_jadwal_badan_jalan_404_untuk_proyek_tidak_ada(client):
    res = client.get("/api/v1/proyek/99999/jadwal-badan-jalan")
    assert res.status_code == 404


def test_notifikasi_route_overlap_tidak_terpicu_saat_tahap_belum_mulai(db_session, road_project_base):
    proyek = _buat_proyek(db_session, road_project_base)
    today = today_wib()
    _tambah_tahap(
        db_session,
        proyek,
        road_project_base,
        "Pengaspalan Badan Jalan",
        today + timedelta(days=30),
        today + timedelta(days=45),
    )
    db_session.add(
        SavedRoute(
            user_id=road_project_base["commuter"].id,
            nama_rute="Rute Harian Warga",
            polyline_data=[[-7.1190, 112.4140], [-7.1197, 112.4150], [-7.1210, 112.4160]],
        )
    )
    db_session.commit()

    targets = NotificationDispatcher.get_notification_targets(proyek, db_session)
    assert not any(t.get("target_type") == "route_overlap" for t in targets)


def test_notifikasi_route_overlap_terpicu_saat_tahap_aktif(db_session, road_project_base):
    proyek = _buat_proyek(db_session, road_project_base)
    today = today_wib()
    _tambah_tahap(
        db_session,
        proyek,
        road_project_base,
        "Pengaspalan Badan Jalan",
        today - timedelta(days=1),
        today + timedelta(days=10),
    )
    db_session.add(
        SavedRoute(
            user_id=road_project_base["commuter"].id,
            nama_rute="Rute Harian Warga",
            polyline_data=[[-7.1190, 112.4140], [-7.1197, 112.4150], [-7.1210, 112.4160]],
        )
    )
    db_session.commit()

    targets = NotificationDispatcher.get_notification_targets(proyek, db_session)
    assert any(t.get("target_type") == "route_overlap" for t in targets)


def test_jadwal_badan_jalan_draft_disembunyikan_dari_publik(client, db_session, road_project_base):
    """Proyek draft (is_published=False) tidak boleh bocor jadwalnya ke publik/warga."""
    from app.core.security import create_access_token
    from app.models.user import UserRole

    proyek = _buat_proyek(db_session, road_project_base)
    proyek.is_published = False
    db_session.commit()

    # Tanpa token -> 404
    assert client.get(f"/api/v1/proyek/{proyek.id}/jadwal-badan-jalan").status_code == 404

    # Warga biasa -> 404
    warga = road_project_base["commuter"]
    warga_token = create_access_token({"sub": warga.id, "email": warga.email, "role": UserRole.warga.value})
    assert client.get(
        f"/api/v1/proyek/{proyek.id}/jadwal-badan-jalan",
        headers={"Authorization": f"Bearer {warga_token}"},
    ).status_code == 404

    # Admin dinas -> 200
    admin = road_project_base["admin"]
    admin_token = create_access_token({"sub": admin.id, "email": admin.email, "role": admin.role.value})
    assert client.get(
        f"/api/v1/proyek/{proyek.id}/jadwal-badan-jalan",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).status_code == 200
