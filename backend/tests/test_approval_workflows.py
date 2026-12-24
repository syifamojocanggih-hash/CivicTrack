from datetime import date, datetime, timedelta
from io import BytesIO

from app.core.security import create_access_token, get_password_hash
from app.models.approval import ApprovalAuditLog
from app.models.evaluation import EvaluasiPembangunan, EvaluasiStatus
from app.models.notification import Notifikasi, SubscriptionNotifikasi
from app.models.project import Proyek, ProyekStatus
from app.models.user import Dinas, User, UserRole, WilayahAdministratif, WilayahLevel


def _auth_header(user: User) -> dict:
    token = create_access_token({"sub": user.id, "email": user.email, "role": user.role.value})
    return {"Authorization": f"Bearer {token}"}


def _seed_actors_and_projects(db):
    dinas_a = Dinas(id=1, nama_dinas="Dinas PU Bina Marga")
    dinas_b = Dinas(id=2, nama_dinas="Dinas Lingkungan Hidup")
    wil = WilayahAdministratif(id=1, kode_wilayah="35.24.01", nama_wilayah="Lamongan", level=WilayahLevel.kecamatan)
    db.add_all([dinas_a, dinas_b, wil])
    db.flush()

    admin_a = User(
        nama="Admin Dinas A",
        email="admin.a@civictrack.test",
        password_hash=get_password_hash("password123"),
        role=UserRole.admin_dinas,
        dinas_id=1,
        is_active=True,
    )
    admin_b = User(
        nama="Admin Dinas B",
        email="admin.b@civictrack.test",
        password_hash=get_password_hash("password123"),
        role=UserRole.admin_dinas,
        dinas_id=2,
        is_active=True,
    )
    pimpinan = User(
        nama="Pimpinan Daerah",
        email="pimpinan@civictrack.test",
        password_hash=get_password_hash("password123"),
        role=UserRole.pimpinan_instansi,
        dinas_id=1,
        is_active=True,
    )
    warga = User(
        nama="Warga Pelapor",
        email="warga@civictrack.test",
        password_hash=get_password_hash("password123"),
        role=UserRole.warga,
        is_active=True,
    )
    warga_lain = User(
        nama="Warga Lain",
        email="wargalain@civictrack.test",
        password_hash=get_password_hash("password123"),
        role=UserRole.warga,
        is_active=True,
    )
    db.add_all([admin_a, admin_b, pimpinan, warga, warga_lain])
    db.flush()

    proyek_a = Proyek(
        nama_proyek="Peningkatan Jalan Poros Desa",
        deskripsi="Perbaikan jalan poros",
        kategori="jalan",
        wilayah_id=1,
        dinas_id=1,
        latitude=-7.12,
        longitude=112.41,
        status=ProyekStatus.berjalan,
        progres_persen=50,
        anggaran=1_000_000_000,
        sumber_dana="APBD 2026",
        nomor_kontrak_lpse="LPSE-001",
        tanggal_mulai=date.today() - timedelta(days=30),
        estimasi_selesai=date.today() + timedelta(days=30),
        dibuat_oleh=admin_a.id,
    )
    proyek_b = Proyek(
        nama_proyek="Revitalisasi Taman Kota",
        deskripsi="Penataan taman",
        kategori="taman",
        wilayah_id=1,
        dinas_id=2,
        latitude=-7.13,
        longitude=112.42,
        status=ProyekStatus.berjalan,
        progres_persen=40,
        anggaran=500_000_000,
        sumber_dana="APBD 2026",
        tanggal_mulai=date.today() - timedelta(days=20),
        estimasi_selesai=date.today() + timedelta(days=40),
        dibuat_oleh=admin_b.id,
    )
    db.add_all([proyek_a, proyek_b])
    db.flush()

    # Warga mengikuti proyek A
    db.add(SubscriptionNotifikasi(user_id=warga.id, proyek_id=proyek_a.id))
    db.commit()
    return {
        "admin_a": admin_a,
        "admin_b": admin_b,
        "pimpinan": pimpinan,
        "warga": warga,
        "warga_lain": warga_lain,
        "proyek_a": proyek_a,
        "proyek_b": proyek_b,
    }


def _tiny_png() -> BytesIO:
    from PIL import Image
    buf = BytesIO()
    Image.new("RGB", (4, 4), color=(26, 75, 118)).save(buf, format="PNG")
    buf.seek(0)
    return buf


def test_workflow_b_apbd_approval_full_lifecycle(client, db_session):
    ctx = _seed_actors_and_projects(db_session)
    pa = ctx["proyek_a"]
    pb = ctx["proyek_b"]

    # Cross-dinas submit forbidden (403)
    r_cross = client.post(
        f"/api/v1/proyek/{pb.id}/apbd/pengajuan",
        json={"anggaran": 750_000_000, "alasan": "Penyesuaian volume pekerjaan taman."},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_cross.status_code == 403

    # Admin A submits APBD change -> status menunggu, proyek NOT updated yet
    r_sub = client.post(
        f"/api/v1/proyek/{pa.id}/apbd/pengajuan",
        json={"anggaran": 1_250_000_000, "alasan": "Penambahan drainase tepi jalan utama."},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_sub.status_code == 201, r_sub.text
    pid = r_sub.json()["id"]
    assert r_sub.json()["status"] == "menunggu"

    db_session.refresh(pa)
    assert float(pa.anggaran) == 1_000_000_000

    # Max 1 pending per project -> 409
    r_dup = client.post(
        f"/api/v1/proyek/{pa.id}/apbd/pengajuan",
        json={"anggaran": 1_300_000_000, "alasan": "Pengajuan ganda yang harus ditolak."},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_dup.status_code == 409

    # Public history does NOT expose pending request
    r_pub = client.get(f"/api/v1/proyek/{pa.id}/apbd/riwayat-publik")
    assert r_pub.status_code == 200
    assert r_pub.json() == []

    # Admin Dinas cannot approve (403)
    r_self = client.post(
        f"/api/v1/apbd/pengajuan/{pid}/keputusan",
        json={"keputusan": "setujui"},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_self.status_code == 403

    # Reject < 10 chars -> 422
    r_short = client.post(
        f"/api/v1/apbd/pengajuan/{pid}/keputusan",
        json={"keputusan": "tolak", "alasan": "kurang"},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_short.status_code == 422

    # Pimpinan rejects with valid reason
    r_rej = client.post(
        f"/api/v1/apbd/pengajuan/{pid}/keputusan",
        json={"keputusan": "tolak", "alasan": "Perlu lampiran rincian RAB terlebih dahulu."},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_rej.status_code == 200
    assert r_rej.json()["status"] == "ditolak"

    # Double process -> 409
    r_double = client.post(
        f"/api/v1/apbd/pengajuan/{pid}/keputusan",
        json={"keputusan": "setujui"},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_double.status_code == 409

    # Public history still empty after rejection
    assert client.get(f"/api/v1/proyek/{pa.id}/apbd/riwayat-publik").json() == []

    # Submit again and approve
    r_sub2 = client.post(
        f"/api/v1/proyek/{pa.id}/apbd/pengajuan",
        json={"anggaran": 1_250_000_000, "alasan": "Revisi disertai dokumen RAB lengkap."},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_sub2.status_code == 201
    pid2 = r_sub2.json()["id"]

    r_ok = client.post(
        f"/api/v1/apbd/pengajuan/{pid2}/keputusan",
        json={"keputusan": "setujui", "alasan": "Disetujui sesuai evaluasi anggaran."},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["status"] == "disetujui"

    db_session.refresh(pa)
    assert float(pa.anggaran) == 1_250_000_000

    # Public history now shows approved item only
    pub_items = client.get(f"/api/v1/proyek/{pa.id}/apbd/riwayat-publik").json()
    assert len(pub_items) >= 1

    # Citizen follower notified
    notif_count = (
        db_session.query(Notifikasi)
        .filter(Notifikasi.user_id == ctx["warga"].id, Notifikasi.proyek_id == pa.id)
        .count()
    )
    assert notif_count >= 1


def test_workflow_a_schedule_revision_lifecycle(client, db_session):
    ctx = _seed_actors_and_projects(db_session)
    pa = ctx["proyek_a"]
    old_target = pa.estimasi_selesai
    new_target = old_target + timedelta(days=20)

    # Summary endpoint works for pimpinan
    r_sum_before = client.get("/api/v1/persetujuan/ringkasan", headers=_auth_header(ctx["pimpinan"]))
    assert r_sum_before.status_code == 200
    assert r_sum_before.json()["revisi_jadwal_menunggu"] == 0

    # Submit with attachment
    r_sub = client.post(
        f"/api/v1/proyek/{pa.id}/revisi-jadwal/pengajuan",
        data={"target_baru": new_target.isoformat(), "alasan": "Cuaca ekstrem menghambat pengaspalan."},
        files={"lampiran": ("bukti.png", _tiny_png(), "image/png")},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_sub.status_code == 201, r_sub.text
    rid = r_sub.json()["id"]
    assert r_sub.json()["status"] == "menunggu"
    assert r_sub.json()["lampiran_url"]

    # Max 1 pending -> 409
    r_dup = client.post(
        f"/api/v1/proyek/{pa.id}/revisi-jadwal/pengajuan",
        data={"target_baru": (new_target + timedelta(days=5)).isoformat(), "alasan": "Pengajuan revisi kedua paralel."},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_dup.status_code == 409

    # Public endpoint hides pending revision
    assert client.get(f"/api/v1/proyek/{pa.id}/revisi-jadwal/publik").json() == []

    # Pimpinan summary badge updates
    assert client.get("/api/v1/persetujuan/ringkasan", headers=_auth_header(ctx["pimpinan"])).json()["revisi_jadwal_menunggu"] == 1

    # Approve
    r_ok = client.post(
        f"/api/v1/revisi-jadwal/pengajuan/{rid}/keputusan",
        json={"keputusan": "setujui", "alasan": "Justifikasi teknis cuaca dapat diterima."},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["status"] == "disetujui"

    db_session.refresh(pa)
    assert pa.estimasi_selesai == new_target

    # Public shows exact format "Target selesai diubah dari [lama] ke [baru]"
    pub = client.get(f"/api/v1/proyek/{pa.id}/revisi-jadwal/publik").json()
    assert len(pub) == 1
    assert pub[0]["ringkasan"] == f"Target selesai diubah dari {old_target.isoformat()} ke {new_target.isoformat()}"

    # Audit log written
    audits = db_session.query(ApprovalAuditLog).filter(ApprovalAuditLog.entitas == "revisi_jadwal").all()
    assert len(audits) >= 2


def test_workflow_c_fho_repair_proof_and_confirmation(client, db_session):
    ctx = _seed_actors_and_projects(db_session)
    pa = ctx["proyek_a"]

    ev = EvaluasiPembangunan(
        proyek_id=pa.id,
        user_id=ctx["warga"].id,
        kategori_masalah="Aspal Retak",
        deskripsi="Retak pada bahu jalan baru sisi barat.",
        status=EvaluasiStatus.dilaporkan,
    )
    db_session.add(ev)
    db_session.commit()
    db_session.refresh(ev)

    # 1. Admin Dinas schedules repair -> dijadwalkan
    r_sch = client.patch(
        f"/api/v1/evaluasi/{ev.id}/jadwal",
        json={"catatan": "Dijadwalkan perbaikan oleh kontraktor minggu ini."},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_sch.status_code == 200
    assert r_sch.json()["status"] == "dijadwalkan"

    # Cross-dinas admin cannot upload after photo
    r_cross = client.post(
        f"/api/v1/evaluasi/{ev.id}/bukti-sesudah",
        data={"catatan": "Perbaikan selesai dilakukan tim kami."},
        files={"file": ("sesudah.png", _tiny_png(), "image/png")},
        headers=_auth_header(ctx["admin_b"]),
    )
    assert r_cross.status_code == 403

    # 2. Admin Dinas uploads mandatory after-photo -> perbaikan_selesai
    r_after = client.post(
        f"/api/v1/evaluasi/{ev.id}/bukti-sesudah",
        data={"catatan": "Bahu jalan sudah ditambal dan dipadatkan ulang."},
        files={"file": ("sesudah.png", _tiny_png(), "image/png")},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_after.status_code == 200, r_after.text
    assert r_after.json()["status"] == "perbaikan_selesai"

    # Non-reporter cannot confirm
    r_other = client.post(
        f"/api/v1/evaluasi/{ev.id}/konfirmasi-warga",
        json={"keputusan": "sudah_beres"},
        headers=_auth_header(ctx["warga_lain"]),
    )
    assert r_other.status_code == 403

    # 3. Reporter disputes without reason -> 422
    r_bad_disp = client.post(
        f"/api/v1/evaluasi/{ev.id}/konfirmasi-warga",
        json={"keputusan": "belum_beres", "alasan": "pendek"},
        headers=_auth_header(ctx["warga"]),
    )
    assert r_bad_disp.status_code == 422

    # Reporter disputes validly -> returns to dijadwalkan
    r_disp = client.post(
        f"/api/v1/evaluasi/{ev.id}/konfirmasi-warga",
        json={"keputusan": "belum_beres", "alasan": "Masih ada bagian retak sepanjang 2 meter."},
        headers=_auth_header(ctx["warga"]),
    )
    assert r_disp.status_code == 200
    assert r_disp.json()["status"] == "dijadwalkan"

    # 4. Admin Dinas re-uploads after photo -> perbaikan_selesai
    r_after2 = client.post(
        f"/api/v1/evaluasi/{ev.id}/bukti-sesudah",
        data={"catatan": "Tambahan retak 2 meter telah diperbaiki tuntas."},
        files={"file": ("sesudah2.png", _tiny_png(), "image/png")},
        headers=_auth_header(ctx["admin_a"]),
    )
    assert r_after2.status_code == 200

    # 5. Reporter confirms sudah_beres
    r_conf = client.post(
        f"/api/v1/evaluasi/{ev.id}/konfirmasi-warga",
        json={"keputusan": "sudah_beres"},
        headers=_auth_header(ctx["warga"]),
    )
    assert r_conf.status_code == 200
    assert r_conf.json()["konfirmasi_warga"] == "sudah_beres"

    # 6. Pimpinan returns once (with reason >= 10 chars) -> dijadwalkan
    r_ret = client.post(
        f"/api/v1/evaluasi/{ev.id}/keputusan-pimpinan",
        json={"keputusan": "kembalikan", "alasan": "Foto sudut kiri kurang jelas untuk verifikasi."},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_ret.status_code == 200
    assert r_ret.json()["status"] == "dijadwalkan"

    # 7. Admin uploads final photo & Pimpinan closes -> ditutup
    assert client.post(
        f"/api/v1/evaluasi/{ev.id}/bukti-sesudah",
        data={"catatan": "Foto ulang sudut kiri dan kanan telah diunggah."},
        files={"file": ("final.png", _tiny_png(), "image/png")},
        headers=_auth_header(ctx["admin_a"]),
    ).status_code == 200

    r_close = client.post(
        f"/api/v1/evaluasi/{ev.id}/keputusan-pimpinan",
        json={"keputusan": "tutup", "alasan": "Hasil perbaikan sesuai spesifikasi."},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_close.status_code == 200
    assert r_close.json()["status"] == "ditutup"

    # Double close -> 409
    r_close2 = client.post(
        f"/api/v1/evaluasi/{ev.id}/keputusan-pimpinan",
        json={"keputusan": "tutup"},
        headers=_auth_header(ctx["pimpinan"]),
    )
    assert r_close2.status_code == 409
