from datetime import date, timedelta
from decimal import Decimal
import pytest

from app.core.security import create_access_token, get_password_hash
from app.models.project import Proyek, ProyekKategori, ProyekStatus, TahapanProgres
from app.models.user import Dinas, User, UserRole, WilayahAdministratif, WilayahLevel
from scripts import refresh_seed_dates as refresh_mod


def _setup_seed_and_real_projects(db_session):
    wilayah = WilayahAdministratif(kode_wilayah="35.24.91", nama_wilayah="Kecamatan Uji Refresh", level=WilayahLevel.kecamatan)
    dinas = Dinas(nama_dinas="Dinas PU Uji Refresh")
    db_session.add_all([wilayah, dinas])
    db_session.commit()
    for obj in (wilayah, dinas):
        db_session.refresh(obj)

    admin = User(
        nama="Admin Uji Refresh",
        email="admin.refresh@test.id",
        password_hash=get_password_hash("Password123"),
        role=UserRole.admin_dinas,
        dinas_id=dinas.id,
        is_active=True,
    )
    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)

    stale_start = date(2024, 3, 1)
    stale_end = date(2025, 10, 31)

    seed_proj = Proyek(
        nama_proyek="Proyek Seed Basi",
        kategori=ProyekKategori.jalan,
        latitude=Decimal("-7.116700"),
        longitude=Decimal("112.416700"),
        wilayah_id=wilayah.id,
        dinas_id=dinas.id,
        anggaran=Decimal("1000000000"),
        status=ProyekStatus.berjalan,
        progres_persen=60,
        tanggal_mulai=stale_start,
        estimasi_selesai=stale_end,
        dibuat_oleh=admin.id,
        kode_proyek="PRJ-LMG-901",
        is_published=True,
        is_seed=True,
    )
    real_proj = Proyek(
        nama_proyek="Proyek Asli Terlewat",
        kategori=ProyekKategori.drainase,
        latitude=Decimal("-7.117000"),
        longitude=Decimal("112.417000"),
        wilayah_id=wilayah.id,
        dinas_id=dinas.id,
        anggaran=Decimal("2000000000"),
        status=ProyekStatus.berjalan,
        progres_persen=45,
        tanggal_mulai=stale_start,
        estimasi_selesai=stale_end,
        dibuat_oleh=admin.id,
        kode_proyek="ASLI-001",
        is_published=True,
        is_seed=False,
    )
    db_session.add_all([seed_proj, real_proj])
    db_session.commit()
    db_session.refresh(seed_proj)
    db_session.refresh(real_proj)

    seed_stage = TahapanProgres(
        proyek_id=seed_proj.id,
        nama_tahap="Pekerjaan Utama",
        progres_persen=60,
        bobot_persen=100,
        tanggal_rencana_mulai=stale_start,
        tanggal_rencana_selesai=stale_end,
        dicatat_oleh=admin.id,
    )
    db_session.add(seed_stage)
    db_session.commit()

    token = create_access_token({"sub": admin.id, "email": admin.email, "role": admin.role.value})
    return seed_proj, real_proj, seed_stage, {"Authorization": f"Bearer {token}"}


def test_refresh_seed_dates_dry_run_vs_apply_and_real_data_protection(db_session):
    seed_proj, real_proj, seed_stage, _ = _setup_seed_and_real_projects(db_session)
    today = date(2026, 12, 21)

    # 1. --dry-run tidak boleh menulis ke DB
    dry_res = refresh_mod.refresh_seed_dates(db_session, apply=False, ref_date=today)
    assert dry_res["mode"] == "dry-run"
    assert dry_res["changed_projects"] == 1
    assert dry_res["real_overdue_untouched"] == 1

    db_session.refresh(seed_proj)
    db_session.refresh(real_proj)
    assert seed_proj.estimasi_selesai == date(2025, 10, 31)
    assert real_proj.estimasi_selesai == date(2025, 10, 31)

    # 2. --apply hanya mengubah baris is_seed=True, TIDAK menyentuh is_seed=False
    apply_res = refresh_mod.refresh_seed_dates(db_session, apply=True, ref_date=today)
    assert apply_res["mode"] == "apply"
    assert apply_res["changed_projects"] == 1
    assert apply_res["real_overdue_untouched"] == 1

    db_session.refresh(seed_proj)
    db_session.refresh(real_proj)
    db_session.refresh(seed_stage)
    assert seed_proj.estimasi_selesai > today
    assert seed_proj.tanggal_mulai < seed_proj.estimasi_selesai
    assert seed_stage.tanggal_rencana_selesai == seed_proj.estimasi_selesai
    # Baris asli wajib tidak berubah
    assert real_proj.tanggal_mulai == date(2024, 3, 1)
    assert real_proj.estimasi_selesai == date(2025, 10, 31)


def test_refresh_seed_dates_rejected_in_production(db_session, monkeypatch):
    monkeypatch.setattr(refresh_mod.settings, "ENVIRONMENT", "production")
    with pytest.raises(RuntimeError, match="DITOLAK"):
        refresh_mod.refresh_seed_dates(db_session, apply=False)


def test_project_detail_exposes_target_awal_and_terkini_after_revision(client, db_session):
    _, real_proj, _, headers = _setup_seed_and_real_projects(db_session)
    st = TahapanProgres(
        proyek_id=real_proj.id,
        nama_tahap="Pengecoran",
        progres_persen=45,
        bobot_persen=100,
        tanggal_rencana_mulai=date(2026, 10, 1),
        tanggal_rencana_selesai=date(2026, 11, 15),
        dicatat_oleh=real_proj.dibuat_oleh,
    )
    db_session.add(st)
    db_session.commit()
    db_session.refresh(st)

    upd = client.put(
        f"/api/v1/proyek/{real_proj.id}/tahapan/{st.id}/jadwal",
        json={
            "tanggal_rencana_selesai": "2026-12-30",
            "alasan": "Penyesuaian jadwal karena kendala distribusi material beton.",
        },
        headers=headers,
    )
    assert upd.status_code == 200

    detail = client.get(f"/api/v1/proyek/{real_proj.id}").json()
    assert detail["target_awal"] == "2026-11-15"
    assert detail["target_terkini"] == "2026-12-30"
