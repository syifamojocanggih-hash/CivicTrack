import pytest
from app.models.user import UserRole

def test_register_and_login_flow(client):
    """Pengujian alur registrasi, login, dan akses profile /auth/me."""
    reg_payload = {
        "nama": "Budi Penguji",
        "email": "budi.test@example.com",
        "password": "password123",
        "role": "warga"
    }
    reg_res = client.post("/api/v1/auth/register", json=reg_payload)
    assert reg_res.status_code == 201, reg_res.text
    token_data = reg_res.json()
    assert "access_token" in token_data
    assert "refresh_token" in token_data
    assert token_data["user"]["email"] == "budi.test@example.com"

    # Login
    login_payload = {
        "email": "budi.test@example.com",
        "password": "password123"
    }
    login_res = client.post("/api/v1/auth/login", json=login_payload)
    assert login_res.status_code == 200
    access_token = login_res.json()["access_token"]
    refresh_tok = login_res.json()["refresh_token"]

    # Akses /auth/me dengan Bearer token
    headers = {"Authorization": f"Bearer {access_token}"}
    me_res = client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["nama"] == "Budi Penguji"

    # Refresh token
    refresh_res = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_tok})
    assert refresh_res.status_code == 200
    assert "access_token" in refresh_res.json()

def test_rbac_protection(client):
    """Memastikan role warga biasa ditolak (403) saat mencoba akses endpoint administratif admin."""
    # Daftar warga
    warga_payload = {
        "nama": "Warga Biasa",
        "email": "warga.biasa@example.com",
        "password": "password123",
        "role": "warga"
    }
    warga_res = client.post("/api/v1/auth/register", json=warga_payload)
    warga_token = warga_res.json()["access_token"]

    headers = {"Authorization": f"Bearer {warga_token}"}

    # Warga mencoba input proyek baru (harus 403 Forbidden)
    proyek_payload = {
        "nama_proyek": "Jalan Ilegal",
        "kategori": "jalan",
        "latitude": -7.15,
        "longitude": 111.88,
        "wilayah_id": 1,
        "dinas_id": 1,
        "tanggal_mulai": "2025-01-01",
        "estimasi_selesai": "2025-06-01"
    }
    res = client.post("/api/v1/proyek", json=proyek_payload, headers=headers)
    assert res.status_code == 403

def test_register_duplicate_email_rejected(client):
    """Memastikan bahwa mendaftarkan email yang sudah ada ditolak dengan 400 Bad Request."""
    payload = {
        "nama": "Akun Pertama",
        "email": "unik.pendaftar@example.com",
        "password": "password123",
        "role": "warga"
    }
    res1 = client.post("/api/v1/auth/register", json=payload)
    assert res1.status_code == 201

    # Percobaan kedua dengan email yang sama persis
    payload_duplikat = {
        "nama": "Hacker Impersonator",
        "email": "UNIK.PENDAFTAR@example.com",
        "password": "new_password_attack1",
        "role": "pimpinan_instansi"
    }
    res2 = client.post("/api/v1/auth/register", json=payload_duplikat)
    assert res2.status_code == 400
    assert "Email sudah terdaftar" in res2.json()["detail"]

def test_login_wrong_password_rejected_and_hash_unchanged(client, db_session):
    """Memastikan login dengan password salah selalu ditolak 401 dan TIDAK mengubah password_hash di DB."""
    from app.models.user import User
    reg_payload = {
        "nama": "Penguji Login Ketat",
        "email": "strict.login@example.com",
        "password": "passwordBenar123",
    }
    res_reg = client.post("/api/v1/auth/register", json=reg_payload)
    assert res_reg.status_code == 201

    user_before = db_session.query(User).filter(User.email == "strict.login@example.com").first()
    original_hash = user_before.password_hash

    # Coba login dengan password salah (>= 3 karakter)
    res_wrong = client.post("/api/v1/auth/login", json={
        "email": "strict.login@example.com",
        "password": "passwordSalah999"
    })
    assert res_wrong.status_code == 401

    # Pastikan hash di DB tidak tertimpa/berubah
    db_session.expire_all()
    user_after = db_session.query(User).filter(User.email == "strict.login@example.com").first()
    assert user_after.password_hash == original_hash

    # Login dengan password asli masih harus berhasil
    res_ok = client.post("/api/v1/auth/login", json={
        "email": "strict.login@example.com",
        "password": "passwordBenar123"
    })
    assert res_ok.status_code == 200

def test_register_forces_warga_role_and_prevents_escalation(client):
    """Memastikan request register dengan role='admin_dinas' tidak menghasilkan akun admin_dinas."""
    res = client.post("/api/v1/auth/register", json={
        "nama": "Penyerang Escalation",
        "email": "attacker.role@example.com",
        "password": "password123",
        "role": "admin_dinas",
        "dinas_id": 1,
    })
    assert res.status_code in (201, 422)
    if res.status_code == 201:
        data = res.json()
        assert data["user"]["role"] == "warga"
        assert data["user"]["dinas_id"] is None
        # Pastikan tidak bisa mengakses endpoint admin_dinas
        headers = {"Authorization": f"Bearer {data['access_token']}"}
        proyek_res = client.post("/api/v1/proyek", json={
            "nama_proyek": "Proyek Ilegal",
            "kategori": "jalan",
            "latitude": -7.15,
            "longitude": 111.88,
            "wilayah_id": 1,
            "dinas_id": 1,
            "tanggal_mulai": "2025-01-01",
            "estimasi_selesai": "2025-06-01"
        }, headers=headers)
        assert proyek_res.status_code == 403

def test_verify_access_bcrypt_hash_and_lockout_on_6th_attempt(client, db_session):
    """Memastikan kode_akses disimpan sebagai hash bcrypt dan 6 percobaan gagal berturut-turut terkena 429."""
    from helpers import create_privileged_register_response
    from app.models.project import Proyek

    admin_res = create_privileged_register_response({
        "nama": "Admin Proyek Lockout",
        "email": "admin.lockout@civictrack.demo",
        "password": "password123",
        "role": "admin_dinas",
    })
    admin_headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}

    # Buat wilayah & dinas & proyek
    w_res = client.post("/api/v1/wilayah", json={
        "kode_wilayah": "35.24.77",
        "nama_wilayah": "Kecamatan Uji PIN",
        "level": "kecamatan",
    }, headers=admin_headers)
    assert w_res.status_code == 201
    wid = w_res.json()["id"]

    d_res = client.post("/api/v1/dinas", json={
        "nama_dinas": "Dinas Uji PIN",
        "wilayah_id": wid,
    }, headers=admin_headers)
    assert d_res.status_code == 201
    did = d_res.json()["id"]

    p_res = client.post("/api/v1/proyek", json={
        "nama_proyek": "Proyek Uji Kode Akses",
        "kategori": "jalan",
        "latitude": -7.12,
        "longitude": 112.41,
        "wilayah_id": wid,
        "dinas_id": did,
        "anggaran": 1000000000,
        "tanggal_mulai": "2026-01-01",
        "estimasi_selesai": "2026-06-01",
    }, headers=admin_headers)
    assert p_res.status_code == 201
    proyek_data = p_res.json()
    kode_proyek = proyek_data["kode_proyek"]
    plain_kode_akses = proyek_data["kode_akses"]
    assert plain_kode_akses and len(plain_kode_akses) >= 8

    # Pastikan yang tersimpan di DB adalah hash bcrypt ($2b$)
    db_proyek = db_session.query(Proyek).filter(Proyek.id == proyek_data["id"]).first()
    assert db_proyek.kode_akses.startswith("$2b$")
    assert db_proyek.kode_akses != plain_kode_akses

    # 5 percobaan salah -> harus 401
    for i in range(5):
        bad_res = client.post("/api/v1/proyek/verify-access", json={
            "kode_proyek": kode_proyek,
            "kode_akses": f"SALAH-{i}"
        })
        assert bad_res.status_code == 401

    # Percobaan ke-6 -> harus ditolak 429 (rate limit / lockout)
    sixth_res = client.post("/api/v1/proyek/verify-access", json={
        "kode_proyek": kode_proyek,
        "kode_akses": plain_kode_akses
    })
    assert sixth_res.status_code == 429


def test_login_role_gateway_and_first_login_privacy_consent(client):
    """Memastikan login role gateway menolak peran salah, register wajib setuju privasi, dan accept-privacy tersimpan."""
    # Register tanpa privacy_accepted -> 422
    denied_reg = client.post("/api/v1/auth/register", json={
        "nama": "Warga Tanpa Privasi",
        "email": "nopriv@example.com",
        "password": "password123",
        "privacy_accepted": False,
    })
    assert denied_reg.status_code == 422

    # Register valid -> privacy_accepted_at awal masih None agar tampil persetujuan pada login pertama
    ok_reg = client.post("/api/v1/auth/register", json={
        "nama": "Warga Uji Gateway",
        "email": "gateway.warga@example.com",
        "password": "password123",
        "privacy_accepted": True,
    })
    assert ok_reg.status_code == 201
    assert ok_reg.json()["user"]["privacy_accepted_at"] is None

    # Login warga tapi memilih portal aparatur_pemerintah -> ditolak 403
    wrong_portal = client.post("/api/v1/auth/login", json={
        "email": "gateway.warga@example.com",
        "password": "password123",
        "expected_role": "aparatur_pemerintah",
    })
    assert wrong_portal.status_code == 403

    # Login warga memilih portal warga -> berhasil 200
    right_portal = client.post("/api/v1/auth/login", json={
        "email": "gateway.warga@example.com",
        "password": "password123",
        "expected_role": "warga",
    })
    assert right_portal.status_code == 200
    token = right_portal.json()["access_token"]
    assert right_portal.json()["user"]["privacy_accepted_at"] is None

    # Simpan persetujuan kebijakan privasi pada login pertama -> privacy_accepted_at terisi
    accept_res = client.post(
        "/api/v1/auth/accept-privacy",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert accept_res.status_code == 200
    assert accept_res.json()["privacy_accepted_at"] is not None
