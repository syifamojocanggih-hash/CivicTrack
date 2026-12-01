import io
from PIL import Image
from helpers import create_privileged_register_response


def _make_valid_png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), color=(30, 120, 200)).save(buf, format="PNG")
    return buf.getvalue()


def _setup_two_dinas_and_project(client):
    admin_d1 = create_privileged_register_response({
        "nama": "Admin Dinas 1",
        "email": "admin.d1@civictrack.demo",
        "password": "password123",
        "role": "admin_dinas",
        "dinas_id": 1,
    })
    h_d1 = {"Authorization": f"Bearer {admin_d1.json()['access_token']}"}

    w_res = client.post("/api/v1/wilayah", json={
        "kode_wilayah": "35.24.88",
        "nama_wilayah": "Kecamatan Uji IDOR",
        "level": "kecamatan",
    }, headers=h_d1)
    assert w_res.status_code == 201
    wid = w_res.json()["id"]

    d1_res = client.post("/api/v1/dinas", json={"nama_dinas": "Dinas Satu", "wilayah_id": wid}, headers=h_d1)
    d2_res = client.post("/api/v1/dinas", json={"nama_dinas": "Dinas Dua", "wilayah_id": wid}, headers=h_d1)
    assert d1_res.status_code == 201 and d2_res.status_code == 201
    d1_id, d2_id = d1_res.json()["id"], d2_res.json()["id"]

    admin_d2 = create_privileged_register_response({
        "nama": "Admin Dinas 2",
        "email": "admin.d2@civictrack.demo",
        "password": "password123",
        "role": "admin_dinas",
        "dinas_id": d2_id,
    })
    h_d2 = {"Authorization": f"Bearer {admin_d2.json()['access_token']}"}

    p_res = client.post("/api/v1/proyek", json={
        "nama_proyek": "Proyek Uji IDOR Dinas 1",
        "kategori": "jalan",
        "latitude": -7.12,
        "longitude": 112.41,
        "wilayah_id": wid,
        "dinas_id": d1_id,
        "anggaran": 500000000,
        "status": "selesai",
        "progres_persen": 100,
        "tanggal_mulai": "2025-01-01",
        "estimasi_selesai": "2025-06-01",
    }, headers=h_d1)
    assert p_res.status_code == 201
    pid = p_res.json()["id"]

    return h_d1, h_d2, pid


def test_idor_upload_evaluation_proof_blocked_for_other_warga(client):
    """Warga B tidak boleh mengunggah dokumentasi ke evaluasi milik Warga A (harus 404)."""
    h_d1, _, pid = _setup_two_dinas_and_project(client)

    warga_a = client.post("/api/v1/auth/register", json={"nama": "Warga A", "email": "warga.a@test.com", "password": "password123"})
    warga_b = client.post("/api/v1/auth/register", json={"nama": "Warga B", "email": "warga.b@test.com", "password": "password123"})
    h_a = {"Authorization": f"Bearer {warga_a.json()['access_token']}"}
    h_b = {"Authorization": f"Bearer {warga_b.json()['access_token']}"}

    eval_res = client.post(f"/api/v1/proyek/{pid}/evaluasi", json={
        "kategori_masalah": "aspal_retak",
        "deskripsi": "Aspal retak memanjang sepanjang 15 meter di sisi utara."
    }, headers=h_a)
    assert eval_res.status_code == 201
    eval_id = eval_res.json()["id"]

    # Warga B mencoba upload ke evaluasi Warga A -> harus 404
    res_b = client.post(
        f"/api/v1/evaluasi/{eval_id}/dokumentasi",
        files={"file": ("hack.png", _make_valid_png(), "image/png")},
        headers=h_b,
    )
    assert res_b.status_code == 404

    # Warga A (pemilik) harus berhasil -> 201
    res_a = client.post(
        f"/api/v1/evaluasi/{eval_id}/dokumentasi",
        files={"file": ("bukti.png", _make_valid_png(), "image/png")},
        headers=h_a,
    )
    assert res_a.status_code == 201


def test_idor_verify_evaluation_blocked_for_other_dinas(client):
    """Admin Dinas B tidak boleh memverifikasi evaluasi proyek milik Dinas A (harus 403)."""
    h_d1, h_d2, pid = _setup_two_dinas_and_project(client)

    warga_a = client.post("/api/v1/auth/register", json={"nama": "Warga Eval", "email": "warga.eval@test.com", "password": "password123"})
    h_a = {"Authorization": f"Bearer {warga_a.json()['access_token']}"}

    eval_res = client.post(f"/api/v1/proyek/{pid}/evaluasi", json={
        "kategori_masalah": "jalan_berlubang",
        "deskripsi": "Lubang cukup dalam di akses masuk persimpangan pasar."
    }, headers=h_a)
    assert eval_res.status_code == 201
    eval_id = eval_res.json()["id"]

    # Admin Dinas 2 mencoba verifikasi evaluasi proyek Dinas 1 -> 403
    res_d2 = client.patch(
        f"/api/v1/evaluasi/{eval_id}/verifikasi",
        json={"status": "terjadwal", "catatan": "Mencoba intervensi dinas lain"},
        headers=h_d2,
    )
    assert res_d2.status_code == 403


def test_idor_upload_project_documentation_blocked_for_other_dinas(client):
    """Admin Dinas B tidak boleh mengunggah dokumentasi ke proyek milik Dinas A (harus 403)."""
    _, h_d2, pid = _setup_two_dinas_and_project(client)

    res_d2 = client.post(
        f"/api/v1/proyek/{pid}/dokumentasi",
        files={"file": ("illegal_doc.png", _make_valid_png(), "image/png")},
        headers=h_d2,
    )
    assert res_d2.status_code == 403


def test_idor_reply_report_blocked_for_other_dinas(client):
    """Admin Dinas B tidak boleh menanggapi laporan warga pada proyek milik Dinas A (harus 403)."""
    _, h_d2, pid = _setup_two_dinas_and_project(client)

    warga_a = client.post("/api/v1/auth/register", json={"nama": "Warga Lapor", "email": "warga.lapor@test.com", "password": "password123"})
    h_a = {"Authorization": f"Bearer {warga_a.json()['access_token']}"}

    rep_res = client.post(
        f"/api/v1/proyek/{pid}/laporan",
        json={"isi_laporan": "Lampu penerangan di sekitar jembatan belum menyala saat malam."},
        headers=h_a,
    )
    assert rep_res.status_code == 201
    report_id = rep_res.json()["id"]

    # Admin Dinas 2 mencoba menanggapi laporan proyek Dinas 1 -> 403
    res_d2 = client.put(
        f"/api/v1/laporan/{report_id}/tanggapi",
        json={"status_tindak_lanjut": "diproses", "tanggapan_dinas": "Bukan wewenang dinas ini."},
        headers=h_d2,
    )
    assert res_d2.status_code == 403


def test_uploaded_photo_strips_exif_gps_and_uses_uuid_filename(client):
    """Memastikan foto dengan metadata EXIF/GPS setelah diunggah bersih dari seluruh tag EXIF dan memakai nama UUID acak."""
    import os
    from app.core.config import settings

    h_d1, _, pid = _setup_two_dinas_and_project(client)

    # Buat JPEG dengan EXIF GPS & Orientation tag
    img = Image.new("RGB", (40, 20), color=(20, 90, 180))
    exif = Image.Exif()
    exif[271] = "TestPhoneMake"       # Make
    exif[274] = 6                     # Orientation: Rotate 90 CW (40x20 -> 20x40 setelah transpose)
    exif[34853] = {1: "S", 2: (7.0, 7.0, 0.0), 3: "E", 4: (112.0, 24.0, 0.0)}  # GPSInfo
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())
    raw_with_exif = buf.getvalue()

    # Pastikan input awal memang mengandung EXIF
    assert len(Image.open(io.BytesIO(raw_with_exif)).getexif()) > 0

    res = client.post(
        f"/api/v1/proyek/{pid}/dokumentasi",
        files={"file": ("../../rahasia_lokasi_rumah.jpg", raw_with_exif, "image/jpeg")},
        headers=h_d1,
    )
    assert res.status_code == 201, res.text
    file_url = res.json()["url_file"]
    saved_filename = os.path.basename(file_url)
    assert "rahasia" not in saved_filename
    assert saved_filename.startswith(f"proyek_{pid}_") and saved_filename.endswith(".jpg")

    saved_path = os.path.join(settings.UPLOAD_DIR, saved_filename)
    assert os.path.exists(saved_path)

    try:
        with Image.open(saved_path) as saved_img:
            assert len(saved_img.getexif()) == 0
            # Orientasi 6 (rotate 90 CW) harus sudah diterapkan ke piksel: 40x20 -> 20x40
            assert saved_img.size == (20, 40)
    finally:
        if os.path.exists(saved_path):
            os.remove(saved_path)
