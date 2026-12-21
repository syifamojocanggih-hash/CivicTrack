from datetime import date, timedelta
from decimal import Decimal
from app.core.security import create_access_token, get_password_hash
from app.models.project import Proyek, ProyekKategori, ProyekStatus, TahapanProgres
from app.models.user import Dinas, User, UserRole, WilayahAdministratif, WilayahLevel


def _setup_delay_fixture(db_session):
    wilayah = WilayahAdministratif(kode_wilayah="35.24.18", nama_wilayah="Kecamatan Sukodadi", level=WilayahLevel.kecamatan)
    dinas_a = Dinas(nama_dinas="Dinas PU Bina Marga")
    dinas_b = Dinas(nama_dinas="Dinas Perkim")
    db_session.add_all([wilayah, dinas_a, dinas_b])
    db_session.commit()
    for o in [wilayah, dinas_a, dinas_b]:
        db_session.refresh(o)

    admin_a = User(nama="Admin A", email="adma.delay@test.id", password_hash=get_password_hash("password123"), role=UserRole.admin_dinas, dinas_id=dinas_a.id, is_active=True)
    admin_b = User(nama="Admin B", email="admb.delay@test.id", password_hash=get_password_hash("password123"), role=UserRole.admin_dinas, dinas_id=dinas_b.id, is_active=True)
    pimpinan = User(nama="Pimpinan", email="pimp.delay@test.id", password_hash=get_password_hash("password123"), role=UserRole.pimpinan_instansi, is_active=True)
    warga = User(nama="Warga", email="warga.delay@test.id", password_hash=get_password_hash("password123"), role=UserRole.warga, is_active=True)
    db_session.add_all([admin_a, admin_b, pimpinan, warga])
    db_session.commit()
    for u in [admin_a, admin_b, pimpinan, warga]:
        db_session.refresh(u)

    today = date.today()
    proyek = Proyek(
        nama_proyek="Peningkatan Jalan Uji Keterlambatan",
        kategori=ProyekKategori.jalan,
        latitude=Decimal("-7.118000"),
        longitude=Decimal("112.416000"),
        wilayah_id=wilayah.id,
        dinas_id=dinas_a.id,
        anggaran=Decimal("5000000000"),
        status=ProyekStatus.berjalan,
        progres_persen=60,
        tanggal_mulai=today - timedelta(days=20),
        estimasi_selesai=today + timedelta(days=20),
        kontraktor_pelaksana="PT Kontraktor Maju",
        nomor_kontrak_lpse="602/SPK/001",
        dibuat_oleh=admin_a.id,
        is_published=True,
    )
    db_session.add(proyek)
    db_session.commit()
    db_session.refresh(proyek)

    tahap = TahapanProgres(
        proyek_id=proyek.id,
        nama_tahap="Pekerjaan Perkerasan",
        progres_persen=60,
        bobot_persen=100,
        tanggal_rencana_mulai=today - timedelta(days=20),
        tanggal_rencana_selesai=today + timedelta(days=20),
        dicatat_oleh=admin_a.id,
    )
    db_session.add(tahap)
    db_session.commit()
    db_session.refresh(tahap)

    def hdr(u):
        return {"Authorization": f"Bearer {create_access_token({'sub': u.id, 'email': u.email, 'role': u.role.value})}"}

    return proyek, tahap, hdr(admin_a), hdr(admin_b), hdr(pimpinan), hdr(warga)


def test_schedule_revision_validation_and_rbac(client, db_session):
    proyek, tahap, h_a, h_b, h_p, h_w = _setup_delay_fixture(db_session)
    today = date.today()

    # Tanpa token ditolak 401
    assert client.put(f"/api/v1/proyek/{proyek.id}/tahapan/{tahap.id}/jadwal", json={}).status_code == 401
    # Warga dan admin dinas lain ditolak 403
    assert client.put(f"/api/v1/proyek/{proyek.id}/tahapan/{tahap.id}/jadwal", json={"bobot_persen": 50}, headers=h_w).status_code == 403
    assert client.put(f"/api/v1/proyek/{proyek.id}/tahapan/{tahap.id}/jadwal", json={"bobot_persen": 50}, headers=h_b).status_code == 403

    # Realisasi di masa depan ditolak 422
    fut = (today + timedelta(days=5)).isoformat()
    assert client.put(f"/api/v1/proyek/{proyek.id}/tahapan/{tahap.id}/jadwal", json={"tanggal_realisasi_mulai": fut}, headers=h_a).status_code == 422

    # Ubah tanggal rencana saat berjalan tanpa alasan memadai ditolak 422
    new_end = (today + timedelta(days=30)).isoformat()
    assert client.put(
        f"/api/v1/proyek/{proyek.id}/tahapan/{tahap.id}/jadwal",
        json={"tanggal_rencana_selesai": new_end, "alasan": "pendek"},
        headers=h_a,
    ).status_code == 422

    # Dengan alasan >= 10 karakter berhasil dan tercatat di riwayat_revisi_jadwal
    ok = client.put(
        f"/api/v1/proyek/{proyek.id}/tahapan/{tahap.id}/jadwal",
        json={"tanggal_rencana_selesai": new_end, "alasan": "Cuaca ekstrem menghambat pengecoran beton di lapangan."},
        headers=h_a,
    )
    assert ok.status_code == 200
    rev = client.get(f"/api/v1/proyek/{proyek.id}/revisi-jadwal", headers=h_p)
    assert rev.status_code == 200
    assert len(rev.json()) == 1
    assert "Cuaca ekstrem" in rev.json()[0]["alasan"]


def test_unverified_complaint_does_not_change_delay_status_and_escalation_flow(client, db_session):
    proyek, _, h_a, h_b, h_p, h_w = _setup_delay_fixture(db_session)

    # Awalnya tepat_waktu (progres aktual 60% vs rencana ~50%)
    detail1 = client.get(f"/api/v1/proyek/{proyek.id}").json()
    assert detail1["status_keterlambatan"] == "tepat_waktu"
    assert detail1["jumlah_aduan_keterlambatan"] == 0

    # Warga kirim aduan kategori keterlambatan
    rep = client.post(
        f"/api/v1/proyek/{proyek.id}/laporan",
        json={"kategori": "keterlambatan", "isi_laporan": "Alat berat tidak terlihat beroperasi selama satu minggu terakhir."},
        headers=h_w,
    )
    assert rep.status_code == 201
    rep_id = rep.json()["id"]
    assert "email" not in (rep.json().get("pelapor") or {})

    # Aduan BELUM terverifikasi -> status_keterlambatan proyek tetap tepat_waktu, hanya sinyal bertambah
    detail2 = client.get(f"/api/v1/proyek/{proyek.id}").json()
    assert detail2["status_keterlambatan"] == "tepat_waktu"
    assert detail2["jumlah_aduan_keterlambatan"] == 1

    # RBAC verifikasi & eskalasi: warga & admin B ditolak 403
    assert client.put(
        f"/api/v1/laporan/{rep_id}/verifikasi",
        json={"status_tindak_lanjut": "terverifikasi", "tanggapan_dinas": "Terverifikasi oleh warga palsu."},
        headers=h_w,
    ).status_code == 403
    assert client.put(
        f"/api/v1/laporan/{rep_id}/verifikasi",
        json={"status_tindak_lanjut": "terverifikasi", "tanggapan_dinas": "Coba lintas dinas."},
        headers=h_b,
    ).status_code == 403
    assert client.post(
        f"/api/v1/proyek/{proyek.id}/eskalasi",
        json={"jenis": "teguran_tertulis", "catatan": "Teguran tidak sah oleh warga."},
        headers=h_w,
    ).status_code == 403
    assert client.post(
        f"/api/v1/proyek/{proyek.id}/eskalasi",
        json={"jenis": "teguran_tertulis", "catatan": "Teguran tidak sah lintas dinas."},
        headers=h_b,
    ).status_code == 403

    # Admin pemilik memverifikasi aduan + membuat eskalasi kontraktor
    ver = client.put(
        f"/api/v1/laporan/{rep_id}/verifikasi",
        json={"status_tindak_lanjut": "terverifikasi", "tanggapan_dinas": "Tim pengawas memverifikasi perlambatan mobilitas material."},
        headers=h_a,
    )
    assert ver.status_code == 200
    assert ver.json()["status_tindak_lanjut"] == "terverifikasi"

    esc = client.post(
        f"/api/v1/proyek/{proyek.id}/eskalasi",
        json={
            "aduan_id": rep_id,
            "jenis": "teguran_tertulis",
            "catatan": "Surat Teguran I kepada PT Kontraktor Maju agar menambah shift pekerjaan.",
            "tenggat_respon": (date.today() + timedelta(days=3)).isoformat(),
        },
        headers=h_a,
    )
    assert esc.status_code == 201
    esc_id = esc.json()["id"]

    # Update respon kontraktor
    upd_esc = client.patch(
        f"/api/v1/eskalasi/{esc_id}",
        json={"status": "direspon", "respon_kontraktor": "Kontraktor berkomitmen menambah 2 tim pekerja mulai besok."},
        headers=h_a,
    )
    assert upd_esc.status_code == 200
    assert upd_esc.json()["status"] == "direspon"

    # Ringkasan publik muncul di detail proyek (tanpa catatan sensitif), dan agregat /stats/keterlambatan bekerja
    detail3 = client.get(f"/api/v1/proyek/{proyek.id}").json()
    assert len(detail3["eskalasi_ringkasan"]) == 1
    assert "catatan" not in detail3["eskalasi_ringkasan"][0]

    agg = client.get("/api/v1/stats/keterlambatan")
    assert agg.status_code == 200
    assert agg.json()["per_status"]["tepat_waktu"] == 1


def test_public_escalation_privacy_only_shows_verified_without_notes_or_pii(client, db_session):
    proyek, _, h_a, _, _, _ = _setup_delay_fixture(db_session)
    due = (date.today() + timedelta(days=5)).isoformat()

    # Buat eskalasi baru -> status awal 'terkirim' (belum terverifikasi publik)
    esc = client.post(
        f"/api/v1/proyek/{proyek.id}/eskalasi",
        json={"jenis": "teguran_tertulis", "catatan": "Catatan rahasia internal kontraktor", "tenggat_respon": due},
        headers=h_a,
    )
    assert esc.status_code == 201
    esc_id = esc.json()["id"]

    # Endpoint publik tanpa login TIDAK boleh menampilkan eskalasi berstatus 'terkirim'
    pub_detail = client.get(f"/api/v1/proyek/{proyek.id}").json()
    assert pub_detail["eskalasi_ringkasan"] == []
    pub_list = client.get(f"/api/v1/proyek/{proyek.id}/eskalasi").json()
    assert pub_list == []

    # Verifikasi eskalasi -> status 'terverifikasi'
    ver = client.patch(f"/api/v1/eskalasi/{esc_id}", json={"status": "terverifikasi"}, headers=h_a)
    assert ver.status_code == 200

    # Sekarang tampil di endpoint publik TANPA catatan internal dan TANPA data pelapor
    pub_detail2 = client.get(f"/api/v1/proyek/{proyek.id}").json()
    assert len(pub_detail2["eskalasi_ringkasan"]) == 1
    item_detail = pub_detail2["eskalasi_ringkasan"][0]
    assert item_detail["status"] == "terverifikasi"
    for forbidden in ("catatan", "respon_kontraktor", "dibuat_oleh", "aduan_id", "email", "pelapor"):
        assert forbidden not in item_detail

    pub_list2 = client.get(f"/api/v1/proyek/{proyek.id}/eskalasi").json()
    assert len(pub_list2) == 1
    for forbidden in ("catatan", "respon_kontraktor", "dibuat_oleh", "aduan_id", "email", "pelapor"):
        assert forbidden not in pub_list2[0]


def test_scheduler_delay_transition_notifies_once_per_transition_and_resets(db_session, monkeypatch):
    from app.models.notification import SubscriptionNotifikasi
    import app.services.notification_service as notif_svc
    import app.services.delay_service as delay_mod

    sent_calls = []
    monkeypatch.setattr(
        notif_svc,
        "send_project_update_notifications",
        lambda proyek_id, pesan: sent_calls.append((proyek_id, pesan)),
    )

    proyek, tahap, _, _, _, _ = _setup_delay_fixture(db_session)
    warga = db_session.query(User).filter(User.email == "warga.delay@test.id").first()
    db_session.add(SubscriptionNotifikasi(user_id=warga.id, proyek_id=proyek.id))
    db_session.commit()

    today = date.today()
    # Atur progres aktual 10% sedangkan rencana sudah ~75% (hari ke-30 dari 40) -> terlambat
    tahap.progres_persen = 10
    proyek.progres_persen = 10
    db_session.commit()

    day_late = today + timedelta(days=10)
    res1 = delay_mod.check_and_notify_delay_transitions(db_session, ref_date=day_late)
    assert res1["notified"] == 1
    assert len(sent_calls) == 1
    assert db_session.query(Proyek).filter(Proyek.id == proyek.id).first().last_delay_notified_status == "terlambat"

    # Pemanggilan ulang di status yang sama tidak boleh mengirim notifikasi lagi
    res2 = delay_mod.check_and_notify_delay_transitions(db_session, ref_date=day_late)
    assert res2["notified"] == 0
    assert len(sent_calls) == 1

    # Uji klaim bersyarat berurutan: worker kedua tak boleh mengklaim transisi yang sudah dicatat.
    from sqlalchemy import update
    claimed_again = db_session.execute(
        update(Proyek).where(Proyek.id == proyek.id, Proyek.last_delay_notified_status != "terlambat")
        .values(last_delay_notified_status="terlambat")
    )
    assert claimed_again.rowcount == 0

    # Proyek pulih ke tepat_waktu (progres 85% >= rencana ~75%) -> state notifikasi di-reset
    tahap.progres_persen = 85
    proyek.progres_persen = 85
    db_session.commit()
    res3 = delay_mod.check_and_notify_delay_transitions(db_session, ref_date=day_late)
    assert res3["notified"] == 0
    assert len(sent_calls) == 1

    # Proyek kembali terlambat (melewati tanggal_rencana_selesai namun progres masih 85%) -> kirim 1 notifikasi baru
    day_overdue = today + timedelta(days=25)
    res4 = delay_mod.check_and_notify_delay_transitions(db_session, ref_date=day_overdue)
    assert res4["notified"] == 1
    assert len(sent_calls) == 2


def test_single_source_of_truth_progress_consistency(client, db_session):
    from app.services.delay_service import evaluate_project_delay

    proyek, _, _, _, h_p, _ = _setup_delay_fixture(db_session)
    db_session.refresh(proyek)
    expected = evaluate_project_delay(proyek)

    list_res = client.get("/api/v1/proyek").json()
    item = next(p for p in list_res["items"] if p["id"] == proyek.id)
    detail = client.get(f"/api/v1/proyek/{proyek.id}").json()
    keterlambatan = client.get("/api/v1/stats/keterlambatan").json()
    pimpinan = client.get("/api/v1/stats/pimpinan-analytics", headers=h_p).json()

    assert item["status_keterlambatan"] == expected.status_keterlambatan
    assert detail["status_keterlambatan"] == expected.status_keterlambatan
    assert item["selisih_progres"] == expected.selisih_progres
    assert detail["selisih_progres"] == expected.selisih_progres
    assert item["progres_rencana"] == expected.progres_rencana
    assert detail["progres_rencana"] == expected.progres_rencana
    assert keterlambatan["per_status"][expected.status_keterlambatan] >= 1
    assert isinstance(pimpinan["ews_alerts"], list)
