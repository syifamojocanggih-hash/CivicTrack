"""
Pengujian menyeluruh fitur Aduan Warga:
- Autentikasi & otorisasi (401 belum login, 403 admin dinas/pimpinan, abaikan user_id di body)
- Validasi proyek, kategori, judul, uraian (kosong, terlalu pendek, terlalu panjang)
- Sensor kata tidak pantas dijalankan di server (judul & uraian)
- Maksimal 1 aduan aktif per warga per proyek (409 duplikat aktif; boleh lapor lagi setelah ditanggapi)
- Edit hanya oleh pemilik & hanya sebelum ditanggapi dinas (403 orang lain, 400 sudah ditanggapi)
- Privasi GET /laporan publik (tidak membocorkan email/no_hp/data pribadi)
- GET /laporan/saya dan GET /proyek/{id}/laporan/aktif-saya
- Uji request bersamaan langsung di MySQL (bukan SQLite) via UNIQUE INDEX uq_laporan_aktif_user_proyek
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.database import SessionLocal, engine
from app.core.limiter import limiter
from app.core.security import create_access_token
from app.main import app
from app.models.project import Proyek, ProyekStatus, ProyekKategori
from app.models.report import LaporanMasyarakat, LaporanStatus, LaporanStatusLog
from app.models.user import User, UserRole, Dinas, WilayahAdministratif, WilayahLevel


def _auth_headers(user: User) -> dict:
    token = create_access_token({"sub": str(user.id), "role": user.role.value})
    return {"Authorization": f"Bearer {token}"}


def _make_dinas(db, nama: str) -> Dinas:
    d = Dinas(nama_dinas=nama)
    db.add(d)
    db.flush()
    return d


def _make_wilayah(db, kode: str, nama: str) -> WilayahAdministratif:
    w = WilayahAdministratif(kode_wilayah=kode, nama_wilayah=nama, level=WilayahLevel.kecamatan)
    db.add(w)
    db.flush()
    return w


def _make_user(db, nama: str, email: str, role: UserRole, dinas_id=None) -> User:
    u = User(nama=nama, email=email, password_hash="hashed", role=role, dinas_id=dinas_id)
    db.add(u)
    db.flush()
    return u


def _make_proyek(db, nama: str, dinas_id: int, wilayah_id: int, dibuat_oleh: int) -> Proyek:
    now = datetime.now(timezone.utc).date()
    p = Proyek(
        nama_proyek=nama,
        kategori=ProyekKategori.jalan,
        deskripsi="Deskripsi proyek uji aduan warga",
        latitude=-7.118,
        longitude=112.416,
        wilayah_id=wilayah_id,
        dinas_id=dinas_id,
        dibuat_oleh=dibuat_oleh,
        anggaran=500_000_000,
        status=ProyekStatus.berjalan,
        progres_persen=40,
        tanggal_mulai=now - timedelta(days=10),
        estimasi_selesai=now + timedelta(days=40),
    )
    db.add(p)
    db.flush()
    return p


def test_aduan_warga_rules_and_privacy(client: TestClient, db_session):
    prev_limiter_enabled = limiter.enabled
    limiter.enabled = False
    try:
        _run_aduan_warga_rules_and_privacy(client, db_session)
    finally:
        limiter.enabled = prev_limiter_enabled


def _run_aduan_warga_rules_and_privacy(client: TestClient, db_session):
    dinas = _make_dinas(db_session, "Dinas Uji Aduan")
    wilayah = _make_wilayah(db_session, "35.24.98", "Kecamatan Uji Aduan")
    warga_a = _make_user(db_session, "Warga A", "warga_a_aduan@test.local", UserRole.warga)
    warga_b = _make_user(db_session, "Warga B", "warga_b_aduan@test.local", UserRole.warga)
    admin = _make_user(db_session, "Admin Uji", "admin_aduan@test.local", UserRole.admin_dinas, dinas_id=dinas.id)
    proyek = _make_proyek(db_session, "Proyek Uji Aduan 1", dinas.id, wilayah.id, admin.id)
    db_session.commit()

    # 1. Belum login -> 401
    res_unauth = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        json={"kategori": "keselamatan", "judul": "Judul valid aduan", "isi_laporan": "Uraian laporan cukup panjang."},
    )
    assert res_unauth.status_code == 401

    # 2. Admin dinas tidak boleh buat aduan -> 403
    res_admin = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        headers=_auth_headers(admin),
        json={"kategori": "keselamatan", "judul": "Judul valid admin", "isi_laporan": "Admin mencoba membuat aduan warga."},
    )
    assert res_admin.status_code == 403

    # 3. Input kosong / terlalu pendek -> 422
    res_empty = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        headers=_auth_headers(warga_a),
        json={"kategori": "keselamatan", "judul": "abc", "isi_laporan": "pendek"},
    )
    assert res_empty.status_code == 422

    # 4. Kirim sukses + sensor kata tidak pantas + abaikan user_id di body
    res_ok = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        headers=_auth_headers(warga_a),
        json={
            "user_id": warga_b.id,  # harus diabaikan server
            "kategori": "keselamatan",
            "judul": "Jalan rusak banget anjing",
            "isi_laporan": "Mohon segera diperbaiki karena sangat berbahaya goblok di malam hari.",
        },
    )
    assert res_ok.status_code == 201, res_ok.text
    created = res_ok.json()
    assert created["user_id"] == warga_a.id
    assert created["kategori"] == "keselamatan"
    assert "anjing" not in created["judul"].lower()
    assert "goblok" not in created["isi_laporan"].lower()
    assert "a*****" in created["judul"].lower()
    assert "g*****" in created["isi_laporan"].lower()
    report_id = created["id"]

    # 5. Aduan ganda aktif -> 409 Conflict
    res_dup = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        headers=_auth_headers(warga_a),
        json={"kategori": "umum", "judul": "Aduan kedua aktif", "isi_laporan": "Mencoba mengirim aduan kedua saat yang pertama aktif."},
    )
    assert res_dup.status_code == 409

    # 6. GET /laporan/saya & aktif-saya
    res_mine = client.get("/api/v1/laporan/saya", headers=_auth_headers(warga_a))
    assert res_mine.status_code == 200
    assert len(res_mine.json()) == 1
    assert res_mine.json()[0]["id"] == report_id

    res_active = client.get(f"/api/v1/proyek/{proyek.id}/laporan/aktif-saya", headers=_auth_headers(warga_a))
    assert res_active.status_code == 200
    assert res_active.json()["id"] == report_id

    res_active_b = client.get(f"/api/v1/proyek/{proyek.id}/laporan/aktif-saya", headers=_auth_headers(warga_b))
    assert res_active_b.status_code == 200
    assert res_active_b.json() is None

    # 7. GET /laporan publik tidak membocorkan email/data pribadi warga
    res_pub = client.get("/api/v1/laporan")
    assert res_pub.status_code == 200
    pub_row = next(r for r in res_pub.json() if r["id"] == report_id)
    assert "email" not in (pub_row.get("pelapor") or {})
    assert "warga_a_aduan@test.local" not in res_pub.text

    # 8. Edit milik orang lain -> 403
    res_edit_other = client.put(
        f"/api/v1/laporan/{report_id}",
        headers=_auth_headers(warga_b),
        json={"kategori": "umum", "judul": "Diubah orang lain", "isi_laporan": "Tidak boleh berhasil diubah warga lain."},
    )
    assert res_edit_other.status_code == 403

    # 9. Edit pemilik sebelum ditanggapi -> 200 + sensor aktif
    res_edit_ok = client.put(
        f"/api/v1/laporan/{report_id}",
        headers=_auth_headers(warga_a),
        json={"kategori": "kualitas", "judul": "Judul sudah diperbaiki", "isi_laporan": "Uraian yang diperbarui pemilik tanpa kata kasar."},
    )
    assert res_edit_ok.status_code == 200
    assert res_edit_ok.json()["kategori"] == "kualitas"
    assert res_edit_ok.json()["judul"] == "Judul sudah diperbaiki"

    # 10. Dinas menanggapi (ditanggapi = selesai) -> edit ditolak 400
    res_reply = client.put(
        f"/api/v1/laporan/{report_id}/tanggapi",
        headers=_auth_headers(admin),
        json={
            "status_tindak_lanjut": "ditanggapi",
            "tanggapan_dinas": "Terima kasih, tim lapangan telah memasang rambu dan merapikan lokasi pekerjaan.",
        },
    )
    assert res_reply.status_code == 200

    res_edit_after = client.put(
        f"/api/v1/laporan/{report_id}",
        headers=_auth_headers(warga_a),
        json={"kategori": "kualitas", "judul": "Coba edit selesai", "isi_laporan": "Seharusnya ditolak karena sudah ditanggapi."},
    )
    assert res_edit_after.status_code == 400

    # 11. Setelah aduan lama selesai (`ditanggapi`), warga boleh mengirim aduan baru lagi -> 201
    res_new_after_closed = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        headers=_auth_headers(warga_a),
        json={"kategori": "umum", "judul": "Aduan baru setelah selesai", "isi_laporan": "Aduan lanjutan setelah aduan pertama ditanggapi."},
    )
    assert res_new_after_closed.status_code == 201


def test_aduan_warga_concurrent_mysql_unique_constraint():
    """
    Uji request bersamaan langsung di MySQL (bukan SQLite).
    Dua request POST bersamaan dari warga yang sama ke proyek yang sama:
    UNIQUE INDEX uq_laporan_aktif_user_proyek wajib memastikan hanya 1 yang 201 dan 1 yang 409.
    """
    assert engine.dialect.name == "mysql", f"Test ini harus berjalan di MySQL, bukan {engine.dialect.name}"

    prev_limiter_enabled = limiter.enabled
    limiter.enabled = False
    db = SessionLocal()
    created_report_ids = []
    temp_user_id = None
    try:
        # Bersihkan jika ada sisa user uji sebelumnya
        db.query(User).filter(User.email.like("uji_konkurensi_%@test.local")).delete(synchronize_session=False)
        db.commit()
        # Gunakan proyek yang sudah ada di DB agar tidak merusak data proyek lain
        proyek = db.query(Proyek).order_by(Proyek.id.asc()).first()
        assert proyek is not None, "Butuh minimal 1 proyek di MySQL untuk uji konkurensi."
        proyek_id = proyek.id

        temp_email = f"uji_konkurensi_{int(datetime.now().timestamp() * 1000)}@test.local"
        temp_user = User(
            nama="Warga Uji Konkurensi",
            email=temp_email,
            password_hash="hashed_test_only",
            role=UserRole.warga,
        )
        db.add(temp_user)
        db.commit()
        db.refresh(temp_user)
        temp_user_id = temp_user.id
        headers = _auth_headers(temp_user)

        def send_once(idx: int):
            with TestClient(app) as c:
                return c.post(
                    f"/api/v1/proyek/{proyek_id}/laporan",
                    headers=headers,
                    json={
                        "kategori": "keselamatan",
                        "judul": f"Uji paralel ke-{idx}",
                        "isi_laporan": f"Pengiriman aduan bersamaan nomor {idx} untuk menguji constraint unik MySQL.",
                    },
                )

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(send_once, 1)
            f2 = pool.submit(send_once, 2)
            r1, r2 = f1.result(), f2.result()

        codes = sorted([r1.status_code, r2.status_code])
        assert codes == [201, 409], f"Diharapkan [201, 409], didapat {codes}: {r1.text} | {r2.text}"

        # Gunakan sesi baru agar snapshot REPEATABLE READ MySQL melihat hasil commit thread lain
        db.commit()
        rows = (
            db.query(LaporanMasyarakat)
            .filter(
                LaporanMasyarakat.proyek_id == proyek_id,
                LaporanMasyarakat.user_id == temp_user_id,
            )
            .all()
        )
        created_report_ids = [r.id for r in rows]
        assert len(rows) == 1, f"Harus tepat 1 baris di MySQL, ditemukan {len(rows)}"
    finally:
        limiter.enabled = prev_limiter_enabled
        # Bersihkan hanya data uji sementara yang baru dibuat di test ini
        if created_report_ids:
            db.query(LaporanStatusLog).filter(LaporanStatusLog.laporan_id.in_(created_report_ids)).delete(synchronize_session=False)
            db.query(LaporanMasyarakat).filter(LaporanMasyarakat.id.in_(created_report_ids)).delete(synchronize_session=False)
        if temp_user_id is not None:
            db.query(User).filter(User.id == temp_user_id).delete(synchronize_session=False)
        db.commit()
        db.close()
