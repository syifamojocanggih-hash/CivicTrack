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


def test_cross_dinas_kode_akses_hidden_and_negative_rbac_matrix(client, db_session):
    """AUD-26 & AUD-28: kode_akses lintas dinas disembunyikan + matriks negatif RBAC semua role."""
    from app.core.security import create_access_token
    from app.models.report import LaporanMasyarakat
    from app.models.ai_route import SavedRoute

    proyek_dinas_a = _seed_min_project(db_session, is_published=True, kode_akses="PJ-TEST-001")
    dinas_b = Dinas(nama_dinas="Dinas B Test")
    db_session.add(dinas_b)
    db_session.commit()
    db_session.refresh(dinas_b)

    admin_a = User(nama="Admin A", email="admin.a@test.id", password_hash=get_password_hash("password123"), role=UserRole.admin_dinas, dinas_id=proyek_dinas_a.dinas_id, is_active=True)
    admin_b = User(nama="Admin B", email="admin.b@test.id", password_hash=get_password_hash("password123"), role=UserRole.admin_dinas, dinas_id=dinas_b.id, is_active=True)
    admin_orphan = User(nama="Admin Orphan", email="admin.orphan@test.id", password_hash=get_password_hash("password123"), role=UserRole.admin_dinas, dinas_id=None, is_active=True)
    pimpinan = User(nama="Pimpinan", email="pimp.rbac@test.id", password_hash=get_password_hash("password123"), role=UserRole.pimpinan_instansi, dinas_id=None, is_active=True)
    warga_a = User(nama="Warga A", email="warga.a@test.id", password_hash=get_password_hash("password123"), role=UserRole.warga, dinas_id=None, is_active=True)
    warga_b = User(nama="Warga B", email="warga.b@test.id", password_hash=get_password_hash("password123"), role=UserRole.warga, dinas_id=None, is_active=True)
    db_session.add_all([admin_a, admin_b, admin_orphan, pimpinan, warga_a, warga_b])
    db_session.commit()
    for u in [admin_a, admin_b, admin_orphan, pimpinan, warga_a, warga_b]:
        db_session.refresh(u)

    h_admin_a = {"Authorization": f"Bearer {create_access_token({'sub': admin_a.id, 'email': admin_a.email, 'role': 'admin_dinas'})}"}
    h_admin_b = {"Authorization": f"Bearer {create_access_token({'sub': admin_b.id, 'email': admin_b.email, 'role': 'admin_dinas'})}"}
    h_orphan = {"Authorization": f"Bearer {create_access_token({'sub': admin_orphan.id, 'email': admin_orphan.email, 'role': 'admin_dinas'})}"}
    h_pimp = {"Authorization": f"Bearer {create_access_token({'sub': pimpinan.id, 'email': pimpinan.email, 'role': 'pimpinan_instansi'})}"}
    h_warga_a = {"Authorization": f"Bearer {create_access_token({'sub': warga_a.id, 'email': warga_a.email, 'role': 'warga'})}"}
    h_warga_b = {"Authorization": f"Bearer {create_access_token({'sub': warga_b.id, 'email': warga_b.email, 'role': 'warga'})}"}

    # 1. kode_akses visibility: hanya pemilik (Dinas A) dan pimpinan yg boleh lihat
    assert client.get(f"/api/v1/proyek/{proyek_dinas_a.id}", headers=h_admin_a).json()["kode_akses"] == "PJ-TEST-001"
    assert client.get(f"/api/v1/proyek/{proyek_dinas_a.id}", headers=h_pimp).json()["kode_akses"] == "PJ-TEST-001"
    assert client.get(f"/api/v1/proyek/{proyek_dinas_a.id}", headers=h_admin_b).json()["kode_akses"] is None
    assert client.get(f"/api/v1/proyek/{proyek_dinas_a.id}", headers=h_warga_a).json()["kode_akses"] is None

    # 2. Unauthenticated ditolak 401
    assert client.post("/api/v1/proyek", json={}).status_code == 401
    assert client.get("/api/v1/subscriptions").status_code == 401
    assert client.post(f"/api/v1/proyek/{proyek_dinas_a.id}/laporan", json={"judul": "Test", "isi_laporan": "Detail test"}).status_code == 401

    # 3. Warga ditolak 403 di endpoint admin/dinas
    assert client.put(f"/api/v1/proyek/{proyek_dinas_a.id}", json={"progres_persen": 80}, headers=h_warga_a).status_code == 403
    assert client.delete(f"/api/v1/proyek/{proyek_dinas_a.id}", headers=h_warga_a).status_code == 403
    assert client.post(f"/api/v1/proyek/{proyek_dinas_a.id}/tahapan", json={"nama_tahap": "T1", "bobot_persen": 50}, headers=h_warga_a).status_code == 403

    # 4. Lintas dinas & admin_dinas dinas_id=None ditolak 403
    assert client.put(f"/api/v1/proyek/{proyek_dinas_a.id}", json={"nama_proyek": "Hijack"}, headers=h_admin_b).status_code == 403
    assert client.delete(f"/api/v1/proyek/{proyek_dinas_a.id}", headers=h_admin_b).status_code == 403
    assert client.put(f"/api/v1/proyek/{proyek_dinas_a.id}", json={"nama_proyek": "Orphan"}, headers=h_orphan).status_code == 403

    # 5. IDOR warga lain: warga B tidak bisa edit laporan atau hapus saved_route warga A
    lap_a = LaporanMasyarakat(proyek_id=proyek_dinas_a.id, user_id=warga_a.id, isi_laporan="Isi aduan warga A")
    route_a = SavedRoute(user_id=warga_a.id, nama_rute="Rute A", polyline_data=[[-7.11, 112.41], [-7.12, 112.42]])
    db_session.add_all([lap_a, route_a])
    db_session.commit()
    db_session.refresh(lap_a)
    db_session.refresh(route_a)

    assert client.put(f"/api/v1/laporan/{lap_a.id}", json={"isi_laporan": "Isi diubah B"}, headers=h_warga_b).status_code == 403
    assert client.delete(f"/api/v1/rute-tersimpan/{route_a.id}", headers=h_warga_b).status_code in (403, 404)


def test_auth_password_policy_and_rate_limit(client):
    """AUD-27: Validasi kebijakan kata sandi (>=8 char huruf+angka) dan rate limit login."""
    weak1 = client.post("/api/v1/auth/register", json={"nama": "Weak User", "email": "weak1@test.id", "password": "123456"})
    assert weak1.status_code == 422
    weak2 = client.post("/api/v1/auth/register", json={"nama": "Weak User", "email": "weak2@test.id", "password": "passwordonly"})
    assert weak2.status_code == 422

    # Rate limit login (20/minute)
    statuses = [
        client.post("/api/v1/auth/login", json={"email": "nobody@test.id", "password": "wrong123"}).status_code
        for _ in range(22)
    ]
    assert 429 in statuses


def test_groq_429_rate_limit_explicit_handling(monkeypatch):
    """AUD-22: Groq HTTP 429 ditangani eksplisit tanpa crash liar."""
    import pytest
    import httpx
    from app.services import groq_service
    from app.core.config import settings

    monkeypatch.setattr(settings, "GROQ_API_KEY", "test-key")

    class FakeResp:
        status_code = 429
        headers = {"Retry-After": "0"}
        text = "rate limited"

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *args):
            return False
        def post(self, *args, **kwargs):
            return FakeResp()

    monkeypatch.setattr(httpx, "Client", FakeClient)
    with pytest.raises(RuntimeError, match="429"):
        groq_service._call_groq_chat("test prompt")


def test_pimpinan_analytics_aggregation_rbac_and_db_mutation(client, db_session):
    """AUD-24: Endpoint /stats/pimpinan-analytics menghitung KPI dari DB nyata, bukan mock."""
    from app.core.security import create_access_token
    from app.models.report import RatingKepuasan

    pimp = User(nama="Pimp Stats", email="pimp.stats@test.id", password_hash=get_password_hash("password123"), role=UserRole.pimpinan_instansi, is_active=True)
    warga = User(nama="Warga Stats", email="warga.stats@test.id", password_hash=get_password_hash("password123"), role=UserRole.warga, is_active=True)
    db_session.add_all([pimp, warga])
    db_session.commit()
    db_session.refresh(pimp)
    db_session.refresh(warga)

    h_pimp = {"Authorization": f"Bearer {create_access_token({'sub': pimp.id, 'email': pimp.email, 'role': 'pimpinan_instansi'})}"}
    h_warga = {"Authorization": f"Bearer {create_access_token({'sub': warga.id, 'email': warga.email, 'role': 'warga'})}"}

    # RBAC negative
    assert client.get("/api/v1/stats/pimpinan-analytics").status_code == 401
    assert client.get("/api/v1/stats/pimpinan-analytics", headers=h_warga).status_code == 403

    # Empty state (0 proyek -> [] tanpa mock)
    empty_res = client.get("/api/v1/stats/pimpinan-analytics", headers=h_pimp)
    assert empty_res.status_code == 200
    assert empty_res.json()["opd_matrix"] == []
    assert empty_res.json()["ews_alerts"] == []

    # Tambah proyek + rating -> cek agregasi & mutasi DB
    proyek = _seed_min_project(db_session, is_published=True)
    db_session.add(RatingKepuasan(proyek_id=proyek.id, user_id=warga.id, skor=5, komentar="Mantap"))
    db_session.commit()

    res1 = client.get("/api/v1/stats/pimpinan-analytics", headers=h_pimp).json()
    assert len(res1["opd_matrix"]) == 1
    assert res1["indeks_kepuasan_masyarakat"] == 5.0

    # Mutasi status -> ditangguhkan harus memunculkan EWS alert
    proyek.status = ProyekStatus.ditangguhkan
    db_session.commit()
    res2 = client.get("/api/v1/stats/pimpinan-analytics", headers=h_pimp).json()
    assert len(res2["ews_alerts"]) == 1
    assert res2["ews_alerts"][0]["level"] == "critical"

