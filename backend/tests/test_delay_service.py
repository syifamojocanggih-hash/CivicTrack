from datetime import date
from decimal import Decimal
from app.models.project import Proyek, ProyekKategori, ProyekStatus, TahapanProgres
from app.services.delay_service import evaluate_project_delay


def _make_project(
    status=ProyekStatus.berjalan,
    progres=50,
    mulai=date(2026, 1, 1),
    selesai=date(2026, 1, 31),
):
    return Proyek(
        id=1,
        nama_proyek="Proyek Uji Keterlambatan",
        kategori=ProyekKategori.jalan,
        latitude=Decimal("-7.118000"),
        longitude=Decimal("112.416000"),
        wilayah_id=18,
        dinas_id=1,
        status=status,
        progres_persen=progres,
        tanggal_mulai=mulai,
        estimasi_selesai=selesai,
        dibuat_oleh=1,
    )


def _make_stage(bobot=100, mulai=date(2026, 1, 1), selesai=date(2026, 1, 31), real_selesai=None):
    return TahapanProgres(
        id=1,
        proyek_id=1,
        nama_tahap="Tahap Utama",
        progres_persen=50,
        bobot_persen=bobot,
        tanggal_rencana_mulai=mulai,
        tanggal_rencana_selesai=selesai,
        tanggal_realisasi_selesai=real_selesai,
        dicatat_oleh=1,
    )


def test_delay_tepat_waktu_and_ambang_batas_5_and_10():
    # Rentang 10 hari (Jan 1 -> Jan 11): di Jan 6, fraksi = 5/10 = 0.5 -> progres_rencana = 50.0%
    mulai = date(2026, 1, 1)
    selesai = date(2026, 1, 11)
    ref = date(2026, 1, 6)
    stages = [_make_stage(bobot=100, mulai=mulai, selesai=selesai)]

    # selisih = 50 - 46 = 4.0 (< 5) -> tepat_waktu
    res_ok = evaluate_project_delay(_make_project(progres=46, mulai=mulai, selesai=selesai), stages, ref_date=ref)
    assert res_ok.status_keterlambatan == "tepat_waktu"
    assert res_ok.progres_rencana == 50.0
    assert res_ok.selisih_progres == 4.0

    # Batas tepat 5.0 (selisih = 50 - 45 = 5.0) -> berisiko
    res_warn = evaluate_project_delay(_make_project(progres=45, mulai=mulai, selesai=selesai), stages, ref_date=ref)
    assert res_warn.status_keterlambatan == "berisiko"
    assert res_warn.selisih_progres == 5.0

    # Batas tepat 10.0 (selisih = 50 - 40 = 10.0) -> terlambat
    res_crit = evaluate_project_delay(_make_project(progres=40, mulai=mulai, selesai=selesai), stages, ref_date=ref)
    assert res_crit.status_keterlambatan == "terlambat"
    assert res_crit.selisih_progres == 10.0


def test_delay_overdue_past_estimasi_selesai():
    mulai = date(2026, 1, 1)
    selesai = date(2026, 1, 10)
    stages = [_make_stage(bobot=100, mulai=mulai, selesai=selesai)]
    # Progres 99%, sudah lewat estimasi_selesai 5 hari -> tetap terlambat
    res = evaluate_project_delay(_make_project(progres=99, mulai=mulai, selesai=selesai), stages, ref_date=date(2026, 1, 15))
    assert res.status_keterlambatan == "terlambat"
    assert res.hari_terlambat == 5


def test_delay_selesai_tepat_waktu_dan_terlambat():
    mulai = date(2026, 1, 1)
    selesai = date(2026, 1, 10)

    s_ok = [_make_stage(bobot=100, mulai=mulai, selesai=selesai, real_selesai=date(2026, 1, 9))]
    res_ok = evaluate_project_delay(_make_project(status=ProyekStatus.selesai, progres=100, mulai=mulai, selesai=selesai), s_ok)
    assert res_ok.status_keterlambatan == "selesai_tepat_waktu"
    assert res_ok.hari_terlambat == 0

    s_late = [_make_stage(bobot=100, mulai=mulai, selesai=selesai, real_selesai=date(2026, 1, 14))]
    res_late = evaluate_project_delay(_make_project(status=ProyekStatus.selesai, progres=100, mulai=mulai, selesai=selesai), s_late)
    assert res_late.status_keterlambatan == "selesai_terlambat"
    assert res_late.hari_terlambat == 4


def test_delay_incomplete_data_and_excluded_statuses():
    # Tahapan kosong
    res_empty = evaluate_project_delay(_make_project(), [], ref_date=date(2026, 1, 10))
    assert res_empty.status_keterlambatan == "data_jadwal_belum_lengkap"

    # Bobot 0
    res_zero = evaluate_project_delay(_make_project(), [_make_stage(bobot=0)], ref_date=date(2026, 1, 10))
    assert res_zero.status_keterlambatan == "data_jadwal_belum_lengkap"

    # Tanggal rencana None
    res_no_dates = evaluate_project_delay(_make_project(), [_make_stage(bobot=100, mulai=None, selesai=None)], ref_date=date(2026, 1, 10))
    assert res_no_dates.status_keterlambatan == "data_jadwal_belum_lengkap"

    # Status rencana / ditangguhkan tidak dihitung
    res_plan = evaluate_project_delay(_make_project(status=ProyekStatus.planned), [_make_stage()], ref_date=date(2026, 1, 10))
    assert res_plan.status_keterlambatan == "tidak_dihitung"

    res_susp = evaluate_project_delay(_make_project(status=ProyekStatus.ditangguhkan), [_make_stage()], ref_date=date(2026, 1, 10))
    assert res_susp.status_keterlambatan == "tidak_dihitung"
