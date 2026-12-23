from datetime import date
from decimal import Decimal

from app.core.security import get_password_hash
from app.models.project import Proyek, ProyekKategori, ProyekStatus, TahapanProgres
from app.models.user import Dinas, User, UserRole, WilayahAdministratif, WilayahLevel


def _seed_two_dinas_projects(db_session):
    wilayah = WilayahAdministratif(
        nama_wilayah="Lamongan",
        kode_wilayah="352401",
        level=WilayahLevel.kecamatan,
    )
    db_session.add(wilayah)
    db_session.flush()

    dinas_a = Dinas(nama_dinas="Dinas PU Bina Marga", wilayah_id=wilayah.id)
    dinas_b = Dinas(nama_dinas="Dinas Perikanan", wilayah_id=wilayah.id)
    db_session.add_all([dinas_a, dinas_b])
    db_session.flush()

    admin_a = User(
        nama="Admin PUBM",
        email="admin.pubm@test.go.id",
        password_hash=get_password_hash("secret123"),
        role=UserRole.admin_dinas,
        dinas_id=dinas_a.id,
    )
    db_session.add(admin_a)
    db_session.flush()

    proj_a = Proyek(
        nama_proyek="Jalan Poros A",
        kategori=ProyekKategori.jalan,
        deskripsi="Proyek milik Dinas A",
        latitude=Decimal("-7.120000"),
        longitude=Decimal("112.410000"),
        wilayah_id=wilayah.id,
        dinas_id=dinas_a.id,
        anggaran=Decimal("1000000000.00"),
        sumber_dana="APBD 2026",
        status=ProyekStatus.berjalan,
        progres_persen=45,
        tanggal_mulai=date(2026, 1, 1),
        estimasi_selesai=date(2026, 12, 31),
        dibuat_oleh=admin_a.id,
        is_published=True,
    )
    proj_b = Proyek(
        nama_proyek="Sentra Ikan B",
        kategori=ProyekKategori.gedung_publik,
        deskripsi="Proyek milik Dinas B",
        latitude=Decimal("-7.125000"),
        longitude=Decimal("112.415000"),
        wilayah_id=wilayah.id,
        dinas_id=dinas_b.id,
        anggaran=Decimal("500000000.00"),
        sumber_dana="APBD 2026",
        status=ProyekStatus.berjalan,
        progres_persen=50,
        tanggal_mulai=date(2026, 1, 1),
        estimasi_selesai=date(2026, 12, 31),
        dibuat_oleh=admin_a.id,
        is_published=True,
    )
    db_session.add_all([proj_a, proj_b])
    db_session.commit()
    return admin_a, proj_a, proj_b


def _login_headers(client, email: str, password: str = "secret123"):
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_admin_dinas_blocked_from_reports_routes_and_other_dinas_project(client, db_session):
    _, proj_a, proj_b = _seed_two_dinas_projects(db_session)
    headers = _login_headers(client, "admin.pubm@test.go.id")

    # 1. Tidak boleh membuat pengaduan warga
    res_report = client.post(
        f"/api/v1/proyek/{proj_b.id}/laporan",
        json={"isi_laporan": "Percobaan pengaduan oleh akun admin dinas.", "kategori": "keterlambatan"},
        headers=headers,
    )
    assert res_report.status_code == 403, res_report.text

    # 2. Tidak boleh mengakses rute rutin / saved routes
    assert client.get("/api/v1/rute-tersimpan", headers=headers).status_code == 403
    assert client.post(
        "/api/v1/rute-tersimpan",
        json={
            "nama_rute": "Rumah - Kantor",
            "koordinat_asal": {"lat": -7.12, "lng": 112.41},
            "koordinat_tujuan": {"lat": -7.13, "lng": 112.42},
            "polyline_data": [[-7.12, 112.41], [-7.13, 112.42]],
        },
        headers=headers,
    ).status_code == 403

    # 3. Tidak boleh memakai endpoint generate rute / parse-intent
    res_route = client.post(
        "/api/routes",
        json={
            "origin": {"lat": -7.12, "lng": 112.41},
            "destination": {"lat": -7.14, "lng": 112.43},
            "vehicle": "motor",
        },
        headers=headers,
    )
    assert res_route.status_code == 403, res_route.text

    res_intent = client.post(
        "/api/routes/parse-intent",
        json={"message": "mau ke turi dari deket naik motor"},
        headers=headers,
    )
    assert res_intent.status_code == 403, res_intent.text

    # 4. Ditolak saat edit APBD proyek milik dinas lain
    res_edit_other = client.put(
        f"/api/v1/proyek/{proj_b.id}",
        json={"anggaran": 750000000, "catatan_perubahan": "Percobaan ubah lintas dinas"},
        headers=headers,
    )
    assert res_edit_other.status_code == 403, res_edit_other.text

    # 5. Ditolak saat cetak rapor proyek milik dinas lain
    res_rapor_other = client.get(f"/api/v1/proyek/{proj_b.id}/rapor-evaluasi", headers=headers)
    assert res_rapor_other.status_code == 403, res_rapor_other.text

    # 6. Ditolak jika ubah APBD tanpa alasan (< 10 karakter)
    res_no_reason = client.put(
        f"/api/v1/proyek/{proj_a.id}",
        json={"anggaran": 1150000000},
        headers=headers,
    )
    assert res_no_reason.status_code == 422, res_no_reason.text

    # 7. Siapkan pimpinan berwenang & warga subscriber proyek A
    from app.models.notification import Notifikasi, SubscriptionNotifikasi

    pimpinan_a = User(
        nama="Pimpinan PUBM",
        email="pimpinan.pubm@test.go.id",
        password_hash=get_password_hash("secret123"),
        role=UserRole.pimpinan_instansi,
        dinas_id=proj_a.dinas_id,
    )
    warga_sub = User(
        nama="Warga Pemantau",
        email="warga.pemantau@test.go.id",
        password_hash=get_password_hash("secret123"),
        role=UserRole.warga,
    )
    db_session.add_all([pimpinan_a, warga_sub])
    db_session.flush()
    db_session.add(SubscriptionNotifikasi(user_id=warga_sub.id, proyek_id=proj_a.id))
    db_session.commit()

    # 8. Diizinkan edit APBD proyek sendiri + mencatat audit trail + notifikasi pimpinan & warga
    res_edit_own = client.put(
        f"/api/v1/proyek/{proj_a.id}",
        json={
            "anggaran": 1250000000,
            "sumber_dana": "APBD Perubahan 2026",
            "catatan_perubahan": "Penyesuaian pagu APBD perubahan sesuai DPA terbaru.",
        },
        headers=headers,
    )
    assert res_edit_own.status_code == 200, res_edit_own.text

    audit_row = (
        db_session.query(TahapanProgres)
        .filter(TahapanProgres.proyek_id == proj_a.id, TahapanProgres.nama_tahap == "Perubahan Data APBD")
        .first()
    )
    assert audit_row is not None
    assert "admin.pubm@test.go.id" in audit_row.catatan
    assert "1000000000" in audit_row.catatan
    assert "1250000000" in audit_row.catatan
    assert "APBD Perubahan 2026" in audit_row.catatan

    pimpinan_notif = db_session.query(Notifikasi).filter(Notifikasi.user_id == pimpinan_a.id).first()
    assert pimpinan_notif is not None
    assert "Jalan Poros A" in pimpinan_notif.pesan
    assert "Admin PUBM" in pimpinan_notif.pesan

    warga_notif = db_session.query(Notifikasi).filter(Notifikasi.user_id == warga_sub.id).first()
    assert warga_notif is not None
    assert "admin.pubm@test.go.id" not in warga_notif.pesan
    assert "Admin PUBM" not in warga_notif.pesan

    # 9. Endpoint publik riwayat-apbd TIDAK boleh membocorkan nama akun atau email
    res_pub_hist = client.get(f"/api/v1/proyek/{proj_a.id}/riwayat-apbd")
    assert res_pub_hist.status_code == 200, res_pub_hist.text
    pub_body = res_pub_hist.json()
    assert len(pub_body["items"]) == 2
    assert "pengubah" not in pub_body["items"][0]
    assert "admin.pubm@test.go.id" not in str(pub_body)

    # 10. Endpoint terautentikasi pimpinan menampilkan nama pengubah
    pimpinan_headers = _login_headers(client, "pimpinan.pubm@test.go.id")
    res_priv_hist = client.get(f"/api/v1/proyek/{proj_a.id}/riwayat-apbd", headers=pimpinan_headers)
    assert res_priv_hist.status_code == 200
    assert res_priv_hist.json()["items"][0]["pengubah"] == "Admin PUBM"

    # 11. Simpan tanpa perubahan nilai -> TIDAK menambah riwayat atau notifikasi
    notif_count_before = db_session.query(Notifikasi).count()
    hist_count_before = db_session.query(TahapanProgres).filter(
        TahapanProgres.proyek_id == proj_a.id,
        TahapanProgres.nama_tahap == "Perubahan Data APBD",
    ).count()
    res_noop = client.put(
        f"/api/v1/proyek/{proj_a.id}",
        json={"anggaran": 1250000000, "sumber_dana": "APBD Perubahan 2026"},
        headers=headers,
    )
    assert res_noop.status_code == 200
    assert db_session.query(Notifikasi).count() == notif_count_before
    assert db_session.query(TahapanProgres).filter(
        TahapanProgres.proyek_id == proj_a.id,
        TahapanProgres.nama_tahap == "Perubahan Data APBD",
    ).count() == hist_count_before
