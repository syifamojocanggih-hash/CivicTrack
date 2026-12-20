from datetime import date
from decimal import Decimal
from helpers import create_privileged_register_response
from app.models.user import WilayahAdministratif, WilayahLevel, Dinas, User, UserRole
from app.models.project import Proyek, ProyekKategori, ProyekStatus
from app.core.security import get_password_hash


def _seed_min_project(db_session, *, is_published=True, kode_akses="PJ-99112"):
    wilayah = WilayahAdministratif(
        kode_wilayah="35.24.01",
        nama_wilayah="Kecamatan Test",
        level=WilayahLevel.kecamatan,
    )
    dinas = Dinas(nama_dinas="Dinas Test")
    db_session.add_all([wilayah, dinas])
    db_session.commit()
    db_session.refresh(wilayah)
    db_session.refresh(dinas)

    creator = User(
        nama="Creator Test",
        email="creator.audit@test.id",
        password_hash=get_password_hash("password123"),
        role=UserRole.admin_dinas,
        dinas_id=dinas.id,
        is_active=True,
    )
    db_session.add(creator)
    db_session.commit()
    db_session.refresh(creator)

    proyek = Proyek(
        nama_proyek="Proyek Audit Keamanan",
        kategori=ProyekKategori.jalan,
        deskripsi="Uji keamanan endpoint",
        latitude=Decimal("-7.120000"),
        longitude=Decimal("112.410000"),
        wilayah_id=wilayah.id,
        dinas_id=dinas.id,
        dibuat_oleh=creator.id,
        anggaran=Decimal("100000000"),
        status=ProyekStatus.berjalan,
        progres_persen=40,
        tanggal_mulai=date(2026, 1, 1),
        estimasi_selesai=date(2026, 12, 31),
        kode_proyek="TST-001",
        kode_akses=kode_akses,
        is_published=is_published,
    )
    db_session.add(proyek)
    db_session.commit()
    db_session.refresh(proyek)
    return proyek


def test_cron_lifecycle_scheduler_requires_privileged_role(client):
    """AUD-01: Endpoint cron scheduler tidak boleh bisa dipanggil tanpa login atau oleh warga."""
    res_anon = client.post("/api/v1/proyek/cron/lifecycle-scheduler")
    assert res_anon.status_code == 401

    warga_res = client.post("/api/v1/auth/register", json={
        "nama": "Warga Biasa",
        "email": "warga.cron@test.id",
        "password": "password123",
    })
    assert warga_res.status_code == 201
    warga_headers = {"Authorization": f"Bearer {warga_res.json()['access_token']}"}
    res_warga = client.post("/api/v1/proyek/cron/lifecycle-scheduler", headers=warga_headers)
    assert res_warga.status_code == 403

    admin_res = create_privileged_register_response({
        "nama": "Admin Cron",
        "email": "admin.cron@test.id",
        "role": "admin_dinas",
    })
    admin_headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}
    res_admin = client.post("/api/v1/proyek/cron/lifecycle-scheduler", headers=admin_headers)
    assert res_admin.status_code == 200


def test_public_project_endpoints_hide_kode_akses_and_drafts(client, db_session):
    """AUD-02 & AUD-09: Endpoint publik menyembunyikan kode_akses dan proyek draft."""
    pub = _seed_min_project(db_session, is_published=True, kode_akses="PJ-SECRET1")
    draft = Proyek(
        nama_proyek="Proyek Draft Rahasia",
        kategori=ProyekKategori.taman,
        deskripsi="Draft belum rilis",
        latitude=Decimal("-7.120000"),
        longitude=Decimal("112.410000"),
        wilayah_id=pub.wilayah_id,
        dinas_id=pub.dinas_id,
        dibuat_oleh=pub.dibuat_oleh,
        anggaran=Decimal("50000000"),
        status=ProyekStatus.planned,
        progres_persen=0,
        tanggal_mulai=date(2026, 2, 1),
        estimasi_selesai=date(2026, 12, 31),
        kode_proyek="TST-DRAFT",
        kode_akses="PJ-SECRET2",
        is_published=False,
    )
    db_session.add(draft)
    db_session.commit()
    db_session.refresh(draft)

    # Publik: hanya melihat published & kode_akses harus None
    list_pub = client.get("/api/v1/proyek?page=1&page_size=20")
    assert list_pub.status_code == 200
    items = list_pub.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == pub.id
    assert items[0]["kode_akses"] is None

    det_pub = client.get(f"/api/v1/proyek/{pub.id}")
    assert det_pub.status_code == 200
    assert det_pub.json()["kode_akses"] is None

    det_draft = client.get(f"/api/v1/proyek/{draft.id}")
    assert det_draft.status_code == 404

    # Admin dinas: melihat draft & kode_akses
    admin_res = create_privileged_register_response({
        "nama": "Admin List",
        "email": "admin.list@test.id",
        "role": "admin_dinas",
    })
    admin_headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}
    list_admin = client.get("/api/v1/proyek?page=1&page_size=20", headers=admin_headers)
    assert list_admin.status_code == 200
    assert len(list_admin.json()["items"]) == 2
    assert any(x["kode_akses"] == "PJ-SECRET1" for x in list_admin.json()["items"])


def test_notification_logs_requires_privileged_role(client):
    """AUD-03: GET /notifikasi/logs tidak boleh diakses anonim atau warga."""
    assert client.get("/api/v1/notifikasi/logs").status_code == 401

    warga_res = client.post("/api/v1/auth/register", json={
        "nama": "Warga Log",
        "email": "warga.log@test.id",
        "password": "password123",
    })
    warga_headers = {"Authorization": f"Bearer {warga_res.json()['access_token']}"}
    assert client.get("/api/v1/notifikasi/logs", headers=warga_headers).status_code == 403

    admin_res = create_privileged_register_response({
        "nama": "Pimpinan Log",
        "email": "pimpinan.log@test.id",
        "role": "pimpinan_instansi",
    })
    admin_headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}
    assert client.get("/api/v1/notifikasi/logs", headers=admin_headers).status_code == 200


def test_generate_rute_official_overwrite_protected_and_personal_sim_works(client, db_session, monkeypatch):
    """AUD-04: Overwrite rute resmi proyek butuh admin/pimpinan; simulasi personal tidak crash NameError."""
    proyek = _seed_min_project(db_session, is_published=True)

    # Anonim mencoba overwrite rute resmi proyek ({}) -> 401
    res_anon = client.post(f"/api/v1/proyek/{proyek.id}/generate-rute", json={})
    assert res_anon.status_code == 401

    # Simulasi personal warga (custom origin/dest) -> tidak crash NameError datetime.utcnow()
    monkeypatch.setattr(
        "app.routers.ai_routes.generate_ai_alternative_routes",
        lambda **kwargs: [
            {
                "nama_rute": "Jalur Simulasi Personal Warga",
                "prioritas": "utama",
                "estimasi_jarak_km": 2.5,
                "estimasi_waktu_menit": 7,
                "alasan_rekomendasi": "Menghindari area konstruksi",
                "geografis_terverifikasi": False,
                "koordinat_rute": [[-7.12, 112.41], [-7.125, 112.415]],
            }
        ],
    )
    res_sim = client.post(
        f"/api/v1/proyek/{proyek.id}/generate-rute",
        json={"origin_name": "Pasar", "dest_name": "Alun-Alun"},
    )
    assert res_sim.status_code == 200
    assert len(res_sim.json()) == 1


def test_evaluasi_does_not_prematurely_flip_berjalan_project_and_hides_pii_email(client, db_session, monkeypatch):
    """AUD-05 & AUD-07: Evaluasi low-urgency pada proyek berjalan tidak membalik status sepihak; email tidak bocor di GET /laporan & /evaluasi."""
    proyek = _seed_min_project(db_session, is_published=True)

    warga_res = client.post("/api/v1/auth/register", json={
        "nama": "Warga Uji PII",
        "email": "rahasia.warga@test.id",
        "password": "password123",
    })
    assert warga_res.status_code == 201
    warga_headers = {"Authorization": f"Bearer {warga_res.json()['access_token']}"}

    # Kirim laporan & cek GET /laporan tidak mengandung email pelapor
    rep_res = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        json={"isi_laporan": "Mohon rambu jalan ditambah di area pekerjaan."},
        headers=warga_headers,
    )
    assert rep_res.status_code == 201
    all_rep = client.get("/api/v1/laporan")
    assert all_rep.status_code == 200
    assert "email" not in (all_rep.json()[0].get("pelapor") or {})

    # Evaluasi urgensi rendah pada proyek berjalan tidak langsung membalik status ke dalam_peninjauan_ulang
    monkeypatch.setattr(
        "app.routers.evaluations.analyze_evaluation_with_ai",
        lambda **kwargs: {
            "skor_urgensi_ai": 2,
            "ringkasan_analisis_ai": "Keluhan ringan.",
            "raw_response_ai": {"skor": 2},
        },
    )
    ev_res = client.post(
        f"/api/v1/proyek/{proyek.id}/evaluasi",
        json={"kategori_masalah": "Cat Marka", "deskripsi": "Cat marka agak tipis di pinggir jalan."},
        headers=warga_headers,
    )
    assert ev_res.status_code == 201
    assert "email" not in (ev_res.json().get("pelapor") or {})
    assert client.get(f"/api/v1/proyek/{proyek.id}").json()["status"] == "berjalan"


def test_admin_dinas_without_dinas_id_blocked_and_push_hijack_blocked(client, db_session):
    """AUD-06 & AUD-08: admin_dinas tanpa dinas_id ditolak 403; user lain tidak bisa membajak push endpoint."""
    proyek = _seed_min_project(db_session, is_published=True)

    # Admin dinas tanpa dinas_id (None)
    orphan_admin = User(
        nama="Admin Orphan",
        email="orphan.admin@test.id",
        password_hash=get_password_hash("password123"),
        role=UserRole.admin_dinas,
        dinas_id=None,
        is_active=True,
    )
    db_session.add(orphan_admin)
    db_session.commit()
    db_session.refresh(orphan_admin)
    from app.core.security import create_access_token
    orphan_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': orphan_admin.id, 'email': orphan_admin.email, 'role': 'admin_dinas'})}"
    }
    del_res = client.delete(f"/api/v1/proyek/{proyek.id}", headers=orphan_headers)
    assert del_res.status_code == 403

    # Push subscription hijack check
    u1 = client.post("/api/v1/auth/register", json={"nama": "User Satu", "email": "u1.push@test.id", "password": "password123"}).json()
    u2 = client.post("/api/v1/auth/register", json={"nama": "User Dua", "email": "u2.push@test.id", "password": "password123"}).json()
    sub_payload = {"endpoint": "https://push.example.com/sub/abc", "keys": {"p256dh": "k1", "auth": "a1"}}
    assert client.post("/api/v1/notifikasi/push-subscription", json=sub_payload, headers={"Authorization": f"Bearer {u1['access_token']}"}).status_code == 200
    hijack = client.post("/api/v1/notifikasi/push-subscription", json=sub_payload, headers={"Authorization": f"Bearer {u2['access_token']}"})
    assert hijack.status_code == 403

