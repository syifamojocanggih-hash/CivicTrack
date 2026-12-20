from decimal import Decimal
from typing import Dict, List, Optional
from datetime import datetime, date
from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, case
from app.core.database import get_db
from app.models.user import WilayahAdministratif, WilayahLevel, Dinas, User, UserRole
from app.models.project import Proyek, ProyekStatus, TahapanProgres
from app.services.delay_service import evaluate_project_delay
from app.core.dependencies import require_roles
from app.models.report import LaporanMasyarakat, LaporanStatus, RatingKepuasan
from app.models.evaluation import EvaluasiPembangunan, EvaluasiStatus
from app.models.notification import NotificationLog, NotificationPriority
from app.schemas.stats import (
    DashboardStatsResponse,
    StatusCount,
    WilayahStat,
    WilayahStatDetail,
    RingkasanKabupatenResponse,
    LeadTimeAdvantageResponse,
    ProjectWargaReach,
    LeadTimeTrendMonth,
    NotificationTargetBreakdown,
    NotificationPriorityBreakdown,
    DinasKinerjaStat,
    ExecutiveAlertStat,
    SentimentSummaryStat,
    PimpinanAnalyticsResponse,
    KeterlambatanGroupStat,
    KeterlambatanStatsResponse,
)

router = APIRouter(prefix="/stats", tags=["Statistik & Agregat"])

@router.get("/dashboard", response_model=DashboardStatsResponse)
def get_dashboard_statistics(db: Session = Depends(get_db)):
    """
    Menyajikan ringkasan metrik statistik agregat untuk dashboard publik
    dan pimpinan instansi (total proyek per status, serapan anggaran, rekap per wilayah & kategori).
    """
    total_proyek = db.query(Proyek).count()

    berjalan = db.query(Proyek).filter(Proyek.status.in_([ProyekStatus.berjalan, ProyekStatus.in_progress])).count()
    selesai = db.query(Proyek).filter(Proyek.status.in_([ProyekStatus.selesai, ProyekStatus.completed])).count()
    tertunda = db.query(Proyek).filter(Proyek.status.in_([ProyekStatus.tertunda, ProyekStatus.ditangguhkan, ProyekStatus.suspended])).count()
    dalam_peninjauan = db.query(Proyek).filter(Proyek.status == ProyekStatus.dalam_peninjauan_ulang).count()
    planned = db.query(Proyek).filter(Proyek.status == ProyekStatus.planned).count()
    scheduled = db.query(Proyek).filter(Proyek.status == ProyekStatus.scheduled).count()

    total_anggaran_raw = db.query(func.sum(Proyek.anggaran)).scalar()
    total_anggaran = Decimal(str(total_anggaran_raw)) if total_anggaran_raw else Decimal("0")

    avg_progres_raw = db.query(func.avg(Proyek.progres_persen)).scalar()
    avg_progres = float(avg_progres_raw) if avg_progres_raw else 0.0

    total_laporan = db.query(LaporanMasyarakat).count()
    laporan_baru = db.query(LaporanMasyarakat).filter(LaporanMasyarakat.status_tindak_lanjut == LaporanStatus.baru).count()

    total_eval = db.query(EvaluasiPembangunan).count()
    eval_menunggu = db.query(EvaluasiPembangunan).filter(EvaluasiPembangunan.status == EvaluasiStatus.menunggu_verifikasi).count()

    total_dinas = db.query(Dinas).count()
    total_warga = db.query(User).filter(User.role == UserRole.warga).count()

    # Breakdown per kategori
    kategori_counts = db.query(Proyek.kategori, func.count(Proyek.id)).group_by(Proyek.kategori).all()
    per_kategori = {k.value: count for k, count in kategori_counts}

    # Breakdown per wilayah (difilter hanya tingkat kecamatan, id 1 kabupaten tidak diikutsertakan)
    wilayah_stats = db.query(
        WilayahAdministratif.id,
        WilayahAdministratif.nama_wilayah,
        func.count(Proyek.id),
        func.coalesce(func.sum(Proyek.anggaran), 0)
    ).outerjoin(Proyek, Proyek.wilayah_id == WilayahAdministratif.id)\
     .filter(WilayahAdministratif.level == WilayahLevel.kecamatan)\
     .group_by(WilayahAdministratif.id, WilayahAdministratif.nama_wilayah)\
     .order_by(WilayahAdministratif.id.asc()).all()

    per_wilayah_list = [
        WilayahStat(
            wilayah_id=w[0],
            nama_wilayah=w[1],
            total_proyek=w[2],
            total_anggaran=Decimal(str(w[3]))
        )
        for w in wilayah_stats
    ]

    return DashboardStatsResponse(
        total_proyek=total_proyek,
        status_proyek=StatusCount(
            berjalan=berjalan,
            selesai=selesai,
            ditangguhkan=tertunda,
            tertunda=tertunda,
            dalam_peninjauan_ulang=dalam_peninjauan,
            planned=planned,
            scheduled=scheduled
        ),
        total_anggaran=total_anggaran,
        rata_rata_progres=round(avg_progres, 2),
        total_laporan=total_laporan,
        laporan_baru=laporan_baru,
        total_evaluasi=total_eval,
        evaluasi_menunggu=eval_menunggu,
        total_dinas=total_dinas,
        total_warga=total_warga,
        per_kategori=per_kategori,
        per_wilayah=per_wilayah_list
    )

@router.get("/wilayah", response_model=List[WilayahStatDetail])
def get_wilayah_statistics(db: Session = Depends(get_db)):
    """
    Menyajikan rekapitulasi statistik proyek per kecamatan di Kabupaten Lamongan.
    Mengembalikan per kecamatan:
    - nama kecamatan, wilayah_id, dan kode_wilayah
    - jumlah proyek berjalan, selesai, tertunda, dalam_peninjauan_ulang
    - total proyek
    - total anggaran (pagu) dan estimasi penyerapan anggaran (anggaran * progres / 100)
    - rata-rata progres fisik
    Dijalankan secara efisien dengan query SQL agregasi (GROUP BY wilayah_id) di database.
    """
    wilayah_query = db.query(
        WilayahAdministratif.id,
        WilayahAdministratif.kode_wilayah,
        WilayahAdministratif.nama_wilayah,
        func.count(Proyek.id).label("total_proyek"),
        func.coalesce(func.sum(case((Proyek.status.in_([ProyekStatus.berjalan, ProyekStatus.in_progress]), 1), else_=0)), 0).label("berjalan"),
        func.coalesce(func.sum(case((Proyek.status.in_([ProyekStatus.selesai, ProyekStatus.completed]), 1), else_=0)), 0).label("selesai"),
        func.coalesce(func.sum(case((Proyek.status.in_([ProyekStatus.ditangguhkan, ProyekStatus.tertunda, ProyekStatus.suspended]), 1), else_=0)), 0).label("ditangguhkan"),
        func.coalesce(func.sum(case((Proyek.status.in_([ProyekStatus.ditangguhkan, ProyekStatus.tertunda, ProyekStatus.suspended]), 1), else_=0)), 0).label("tertunda"),
        func.coalesce(func.sum(case((Proyek.status == ProyekStatus.dalam_peninjauan_ulang, 1), else_=0)), 0).label("dalam_peninjauan_ulang"),
        func.coalesce(func.sum(case((Proyek.status == ProyekStatus.planned, 1), else_=0)), 0).label("planned"),
        func.coalesce(func.sum(case((Proyek.status == ProyekStatus.scheduled, 1), else_=0)), 0).label("scheduled"),
        func.coalesce(func.sum(Proyek.anggaran), 0).label("total_anggaran"),
        func.coalesce(func.sum(Proyek.anggaran * Proyek.progres_persen / 100), 0).label("estimasi_penyerapan"),
        func.coalesce(func.avg(Proyek.progres_persen), 0).label("rata_rata_progres"),
    ).outerjoin(Proyek, Proyek.wilayah_id == WilayahAdministratif.id)\
     .filter(WilayahAdministratif.level == WilayahLevel.kecamatan)\
     .group_by(WilayahAdministratif.id, WilayahAdministratif.kode_wilayah, WilayahAdministratif.nama_wilayah)\
     .order_by(WilayahAdministratif.id.asc()).all()

    results = []
    for row in wilayah_query:
        total_anggaran = Decimal(str(row.total_anggaran)) if row.total_anggaran else Decimal("0")
        estimasi_penyerapan = Decimal(str(row.estimasi_penyerapan)) if row.estimasi_penyerapan else Decimal("0")
        results.append(
            WilayahStatDetail(
                wilayah_id=row.id,
                kode_wilayah=row.kode_wilayah,
                nama_wilayah=row.nama_wilayah,
                jumlah_berjalan=int(row.berjalan),
                jumlah_selesai=int(row.selesai),
                jumlah_tertunda=int(row.tertunda),
                jumlah_dalam_peninjauan_ulang=int(row.dalam_peninjauan_ulang),
                status_proyek=StatusCount(
                    berjalan=int(row.berjalan),
                    selesai=int(row.selesai),
                    ditangguhkan=int(row.ditangguhkan),
                    tertunda=int(row.tertunda),
                    dalam_peninjauan_ulang=int(row.dalam_peninjauan_ulang),
                    planned=int(row.planned),
                    scheduled=int(row.scheduled),
                ),
                total_proyek=int(row.total_proyek),
                total_anggaran=total_anggaran,
                estimasi_penyerapan_anggaran=estimasi_penyerapan,
                rata_rata_progres=round(float(row.rata_rata_progres), 2),
            )
        )
    return results

@router.get("/ringkasan", response_model=RingkasanKabupatenResponse)
def get_ringkasan_kabupaten(db: Session = Depends(get_db)):
    """
    Menyajikan ringkasan eksekutif kabupaten (se-Kabupaten Lamongan):
    Total proyek per status, total anggaran (pagu), estimasi penyerapan anggaran,
    rasio penyerapan persen, dan rata-rata progres fisik keseluruhan.
    """
    total_proyek = db.query(Proyek).count()
    berjalan = db.query(Proyek).filter(Proyek.status.in_([ProyekStatus.berjalan, ProyekStatus.in_progress])).count()
    selesai = db.query(Proyek).filter(Proyek.status.in_([ProyekStatus.selesai, ProyekStatus.completed])).count()
    tertunda = db.query(Proyek).filter(Proyek.status.in_([ProyekStatus.tertunda, ProyekStatus.ditangguhkan, ProyekStatus.suspended])).count()
    dalam_peninjauan = db.query(Proyek).filter(Proyek.status == ProyekStatus.dalam_peninjauan_ulang).count()
    planned = db.query(Proyek).filter(Proyek.status == ProyekStatus.planned).count()
    scheduled = db.query(Proyek).filter(Proyek.status == ProyekStatus.scheduled).count()

    total_anggaran_raw = db.query(func.sum(Proyek.anggaran)).scalar()
    total_anggaran = Decimal(str(total_anggaran_raw)) if total_anggaran_raw else Decimal("0")

    estimasi_penyerapan_raw = db.query(func.sum(Proyek.anggaran * Proyek.progres_persen / 100)).scalar()
    estimasi_penyerapan = Decimal(str(estimasi_penyerapan_raw)) if estimasi_penyerapan_raw else Decimal("0")

    if total_anggaran > 0:
        rasio_penyerapan = round(float((estimasi_penyerapan / total_anggaran) * 100), 2)
    else:
        rasio_penyerapan = 0.0

    avg_progres_raw = db.query(func.avg(Proyek.progres_persen)).scalar()
    avg_progres = round(float(avg_progres_raw), 2) if avg_progres_raw else 0.0

    return RingkasanKabupatenResponse(
        total_proyek=total_proyek,
        status_proyek=StatusCount(
            berjalan=berjalan,
            selesai=selesai,
            ditangguhkan=tertunda,
            tertunda=tertunda,
            dalam_peninjauan_ulang=dalam_peninjauan,
            planned=planned,
            scheduled=scheduled,
        ),
        total_anggaran=total_anggaran,
        estimasi_penyerapan_anggaran=estimasi_penyerapan,
        rasio_penyerapan_persen=rasio_penyerapan,
        rata_rata_progres=avg_progres,
    )

def _compute_lead_time_advantage(db: Session) -> LeadTimeAdvantageResponse:
    # 1. Rata-rata Lead Time: AVG(tanggal_mulai_rencana - tanggal_input_sistem)
    active_statuses = [
        ProyekStatus.planned,
        ProyekStatus.scheduled,
        ProyekStatus.in_progress,
        ProyekStatus.berjalan,
    ]
    all_projects = db.query(Proyek).all()
    active_projects = [p for p in all_projects if p.status in active_statuses]

    lead_times = []
    for p in (active_projects or all_projects):
        lt = p.lead_time_hari
        if lt is not None:
            lead_times.append(lt)

    avg_lead_time = round(sum(lead_times) / len(lead_times), 1) if lead_times else 14.0
    label_hari = f"{int(round(avg_lead_time))} Hari Peringatan Dini"

    # 2. Warga Terjangkau Notifikasi (dari notification_logs)
    total_unique_warga = (
        db.query(func.count(func.distinct(NotificationLog.user_id)))
        .filter(NotificationLog.user_id.isnot(None))
        .scalar()
        or 0
    )

    per_proyek_raw = (
        db.query(
            NotificationLog.proyek_id,
            func.count(func.distinct(NotificationLog.user_id)),
        )
        .filter(
            NotificationLog.user_id.isnot(None),
            NotificationLog.proyek_id.isnot(None),
        )
        .group_by(NotificationLog.proyek_id)
        .all()
    )

    warga_per_proyek = []
    for pid, count_u in per_proyek_raw:
        proj = db.query(Proyek).filter(Proyek.id == pid).first()
        warga_per_proyek.append(
            ProjectWargaReach(
                proyek_id=pid,
                nama_proyek=proj.nama_proyek if proj else f"Proyek #{pid}",
                unique_warga=count_u,
            )
        )
    warga_per_proyek.sort(key=lambda x: x.unique_warga, reverse=True)

    # 3. Tingkat Akurasi Jadwal Dinas: AVG(tanggal_mulai_aktual - tanggal_mulai_rencana)
    diffs = []
    for p in all_projects:
        if p.tanggal_mulai and p.tanggal_mulai_rencana:
            delta = (p.tanggal_mulai - p.tanggal_mulai_rencana).days
            diffs.append(delta)

    avg_akurasi = round(sum(diffs) / len(diffs), 1) if diffs else 0.0
    if avg_akurasi <= 0:
        akurasi_status = "Tepat Waktu / Lebih Cepat"
    elif avg_akurasi <= 3:
        akurasi_status = f"Optimal (Deviasi {avg_akurasi} hari)"
    else:
        akurasi_status = f"Deviasi Moderat (+{avg_akurasi} hari)"

    # 4. Breakdown jumlah notifikasi per target_type & per priority
    target_counts = dict(
        db.query(NotificationLog.target_type, func.count(NotificationLog.id))
        .group_by(NotificationLog.target_type)
        .all()
    )
    priority_counts = dict(
        db.query(NotificationLog.priority, func.count(NotificationLog.id))
        .group_by(NotificationLog.priority)
        .all()
    )

    breakdown_target = NotificationTargetBreakdown(
        radius=target_counts.get("radius", 0),
        subscription=target_counts.get("subscription", 0),
        route_overlap=target_counts.get("route_overlap", 0),
    )

    norm_count = priority_counts.get("normal", 0) or priority_counts.get(NotificationPriority.normal, 0)
    tinggi_count = priority_counts.get("tinggi", 0) or priority_counts.get(NotificationPriority.tinggi, 0)

    breakdown_prio = NotificationPriorityBreakdown(
        normal=norm_count,
        tinggi=tinggi_count,
    )

    total_notif = db.query(NotificationLog).count()

    # 5. Tren rata-rata lead time per bulan
    monthly_data: Dict[str, List[float]] = defaultdict(list)
    for p in all_projects:
        lt = p.lead_time_hari
        if lt is not None:
            dt = p.tanggal_input_sistem or p.tanggal_kontrak_terbit or p.created_at
            if dt:
                month_key = dt.strftime("%b %Y") if hasattr(dt, "strftime") else str(dt)[:7]
                monthly_data[month_key].append(lt)

    tren_list = []
    if monthly_data:
        for m_key, vals in monthly_data.items():
            tren_list.append(
                LeadTimeTrendMonth(
                    bulan=m_key,
                    avg_lead_time_hari=round(sum(vals) / len(vals), 1),
                    jumlah_proyek=len(vals),
                )
            )

    return LeadTimeAdvantageResponse(
        avg_lead_time_hari=avg_lead_time,
        label_hari_peringatan_dini=label_hari,
        total_unique_warga_terjangkau=total_unique_warga,
        warga_terjangkau_per_proyek=warga_per_proyek,
        tingkat_akurasi_jadwal_hari=avg_akurasi,
        akurasi_status=akurasi_status,
        breakdown_target_type=breakdown_target,
        breakdown_priority=breakdown_prio,
        total_notifikasi_terkirim=total_notif,
        tren_lead_time_per_bulan=tren_list,
    )

@router.get("/lead-time-advantage", response_model=LeadTimeAdvantageResponse)
def get_lead_time_advantage(db: Session = Depends(get_db)):
    """Mengambil metrik analitik Lead Time Advantage & Jangkauan Peringatan Dini untuk pimpinan daerah."""
    return _compute_lead_time_advantage(db)

@router.get("/statistik/lead-time-advantage", response_model=LeadTimeAdvantageResponse)
def get_statistik_lead_time_advantage(db: Session = Depends(get_db)):
    """Alias rute bahasa Indonesia sesuai spesifikasi PRD Fase 4."""
    return _compute_lead_time_advantage(db)


@router.get("/pimpinan-analytics", response_model=PimpinanAnalyticsResponse)
def get_pimpinan_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.pimpinan_instansi, UserRole.admin_dinas])),
):
    """
    Menghitung seluruh KPI eksekutif Pimpinan langsung dari agregasi database nyata:
    Matriks OPD, Early Warning System (EWS), Sentimen Publik, IKM, Respon Aduan, & Rekomendasi Kebijakan.
    """
    all_projects = db.query(Proyek).all()
    all_dinas = {d.id: d for d in db.query(Dinas).all()}
    all_reports = db.query(LaporanMasyarakat).all()
    all_reviews = db.query(RatingKepuasan).all()
    all_evaluations = db.query(EvaluasiPembangunan).all()

    today_date = date.today()

    total_pagu = sum((Decimal(str(p.anggaran or 0)) for p in all_projects), Decimal("0"))
    realisasi_anggaran = sum(
        (Decimal(str(p.anggaran or 0)) * Decimal(str(p.progres_persen or 0)) / Decimal("100") for p in all_projects),
        Decimal("0"),
    )
    rasio_penyerapan_persen = round(float(realisasi_anggaran / total_pagu * 100), 1) if total_pagu > 0 else 0.0

    total_aduan = len(all_reports)
    aduan_ditangani = sum(
        1 for r in all_reports if r.status_tindak_lanjut in (LaporanStatus.diproses, LaporanStatus.ditanggapi)
    )
    persentase_respon_aduan = round((aduan_ditangani / total_aduan) * 100, 1) if total_aduan > 0 else 0.0

    total_ulasan = len(all_reviews)
    indeks_kepuasan_masyarakat = (
        round(sum(float(r.skor or 0) for r in all_reviews) / total_ulasan, 2) if total_ulasan > 0 else 0.0
    )

    # Kelompokkan proyek, laporan, dan ulasan per dinas_id
    proyek_by_dinas: Dict[int, List[Proyek]] = defaultdict(list)
    proyek_dinas_map: Dict[int, int] = {}
    for p in all_projects:
        did = p.dinas_id or 0
        proyek_by_dinas[did].append(p)
        proyek_dinas_map[p.id] = did

    reports_by_dinas: Dict[int, List[LaporanMasyarakat]] = defaultdict(list)
    for r in all_reports:
        did = proyek_dinas_map.get(r.proyek_id, 0)
        reports_by_dinas[did].append(r)

    reviews_by_dinas: Dict[int, List[RatingKepuasan]] = defaultdict(list)
    for rv in all_reviews:
        did = proyek_dinas_map.get(rv.proyek_id, 0)
        reviews_by_dinas[did].append(rv)

    opd_matrix: List[DinasKinerjaStat] = []
    for did, p_list in proyek_by_dinas.items():
        dinas_obj = all_dinas.get(did)
        nama_dinas = dinas_obj.nama_dinas if dinas_obj else "Dinas Terkait"
        words = [
            w for w in nama_dinas.replace("Kabupaten Lamongan", "").replace("Kab. Lamongan", "").strip().split()
            if len(w) > 2
        ]
        kode = "".join(w[0].upper() for w in words[:3]) or f"OPD-{did}"
        kepala_dinas = (dinas_obj.kepala_dinas if dinas_obj and getattr(dinas_obj, "kepala_dinas", None) else None) or "Kepala OPD Terkait"

        d_pagu = sum((Decimal(str(p.anggaran or 0)) for p in p_list), Decimal("0"))
        d_real = sum(
            (Decimal(str(p.anggaran or 0)) * Decimal(str(p.progres_persen or 0)) / Decimal("100") for p in p_list),
            Decimal("0"),
        )
        d_selesai = sum(
            1 for p in p_list if p.status in (ProyekStatus.selesai, ProyekStatus.completed) or (p.progres_persen or 0) >= 100
        )
        d_terlambat = sum(
            1
            for p in p_list
            if p.status in (ProyekStatus.ditangguhkan, ProyekStatus.tertunda, ProyekStatus.suspended)
            or (
                p.status not in (ProyekStatus.selesai, ProyekStatus.completed)
                and (p.progres_persen or 0) < 100
                and p.estimasi_selesai is not None
                and p.estimasi_selesai < today_date
            )
        )
        d_on_track = max(0, len(p_list) - d_terlambat)

        d_reports = reports_by_dinas.get(did, [])
        d_aduan_total = len(d_reports)
        d_aduan_selesai = sum(
            1 for r in d_reports if r.status_tindak_lanjut in (LaporanStatus.diproses, LaporanStatus.ditanggapi)
        )

        d_reviews = reviews_by_dinas.get(did, [])
        d_avg_rating = (
            round(sum(float(rv.skor or 0) for rv in d_reviews) / len(d_reviews), 2) if d_reviews else 0.0
        )

        serapan_ratio = float(d_real / d_pagu) if d_pagu > 0 else 0.0
        on_track_ratio = d_on_track / len(p_list) if p_list else 1.0
        aduan_ratio = d_aduan_selesai / d_aduan_total if d_aduan_total > 0 else 1.0
        rating_ratio = d_avg_rating / 5.0 if d_avg_rating > 0 else 0.0
        skor_kinerja = round(min(100.0, max(0.0, on_track_ratio * 40 + serapan_ratio * 25 + aduan_ratio * 20 + rating_ratio * 15)), 1)

        opd_matrix.append(
            DinasKinerjaStat(
                id=did,
                kode=kode,
                nama_dinas=nama_dinas,
                kepala_dinas=kepala_dinas,
                total_proyek=len(p_list),
                total_anggaran=d_pagu,
                realisasi_anggaran=d_real.quantize(Decimal("1")),
                proyek_on_track=d_on_track,
                proyek_terlambat=d_terlambat,
                proyek_selesai=d_selesai,
                aduan_total=d_aduan_total,
                aduan_selesai=d_aduan_selesai,
                rata_rata_rating=d_avg_rating,
                skor_kinerja=skor_kinerja,
            )
        )

    # EWS Alerts nyata dari Evaluasi & Proyek
    proyek_by_id = {p.id: p for p in all_projects}
    ews_alerts: List[ExecutiveAlertStat] = []
    for ev in all_evaluations:
        if (ev.skor_urgensi_ai or 0) >= 4 and ev.status not in (
            EvaluasiStatus.selesai_ditindaklanjuti,
            EvaluasiStatus.ditolak_tidak_terbukti,
        ):
            p_ref = proyek_by_id.get(ev.proyek_id)
            ews_alerts.append(
                ExecutiveAlertStat(
                    id=f"eval-{ev.id}",
                    level="critical" if (ev.skor_urgensi_ai or 0) >= 5 else "warning",
                    dinas=p_ref.nama_proyek if p_ref else f"Proyek #{ev.proyek_id}",
                    title=f"Evaluasi FHO: {ev.kategori_masalah}",
                    deskripsi=ev.ringkasan_analisis_ai or ev.deskripsi,
                    rekomendasi="Verifikasi lapangan oleh tim pengawas dinas dan panggil pelaksana pekerjaan.",
                    skor_urgensi=int(ev.skor_urgensi_ai or 4),
                )
            )
            if len(ews_alerts) >= 5:
                break

    all_stages = db.query(TahapanProgres).all()
    stages_by_proyek: Dict[int, List[TahapanProgres]] = defaultdict(list)
    for st in all_stages:
        stages_by_proyek[st.proyek_id].append(st)

    for p in all_projects:
        if len(ews_alerts) >= 5:
            break
        is_suspended = p.status in (ProyekStatus.ditangguhkan, ProyekStatus.tertunda, ProyekStatus.suspended)
        delay_eval = evaluate_project_delay(p, stages_by_proyek.get(p.id, []))
        is_delayed = delay_eval.status_keterlambatan in ("terlambat", "berisiko")
        if is_suspended or is_delayed:
            d_obj = all_dinas.get(p.dinas_id) if p.dinas_id else None
            is_crit = is_suspended or delay_eval.status_keterlambatan == "terlambat"
            status_label = (
                "Ditangguhkan"
                if is_suspended
                else ("Terlambat" if delay_eval.status_keterlambatan == "terlambat" else "Berisiko")
            )
            ews_alerts.append(
                ExecutiveAlertStat(
                    id=f"proj-{p.id}",
                    level="critical" if is_crit else "warning",
                    dinas=d_obj.nama_dinas if d_obj else "OPD Penanggung Jawab",
                    title=f"{p.nama_proyek} ({status_label})",
                    deskripsi=(
                        f"Progres aktual {p.progres_persen or 0}%"
                        + (f" vs rencana {delay_eval.progres_rencana}% (selisih {delay_eval.selisih_progres}%)." if delay_eval.progres_rencana is not None else ".")
                        + (f" Terlambat {delay_eval.hari_terlambat} hari." if delay_eval.hari_terlambat > 0 else "")
                    ),
                    rekomendasi=(
                        "Rapat evaluasi teknis lintas dinas untuk membuka hambatan konstruksi."
                        if is_suspended
                        else (
                            "Terbitkan eskalasi teguran ke kontraktor pelaksana & audit jadwal lapangan."
                            if delay_eval.status_keterlambatan == "terlambat"
                            else "Tingkatkan pengawasan mingguan agar selisih progres tidak melebar."
                        )
                    ),
                    skor_urgensi=5 if is_crit else 4,
                )
            )

    # Sentimen publik nyata
    pos_count = sum(1 for r in all_reviews if (r.skor or 0) >= 4) + sum(
        1 for r in all_reports if r.status_tindak_lanjut == LaporanStatus.ditanggapi
    )
    neu_count = sum(1 for r in all_reviews if (r.skor or 0) == 3) + sum(
        1 for r in all_reports if r.status_tindak_lanjut == LaporanStatus.diproses
    )
    neg_count = sum(1 for r in all_reviews if (r.skor or 0) <= 2) + sum(
        1 for r in all_reports if r.status_tindak_lanjut == LaporanStatus.baru
    )
    total_sampel = total_ulasan + total_aduan
    denom = max(1, total_sampel)
    sentiment = SentimentSummaryStat(
        total_sampel=total_sampel,
        positive_pct=round((pos_count / denom) * 100, 1) if total_sampel > 0 else 0.0,
        neutral_pct=round((neu_count / denom) * 100, 1) if total_sampel > 0 else 0.0,
        negative_pct=round((neg_count / denom) * 100, 1) if total_sampel > 0 else 0.0,
        positive_count=pos_count,
        neutral_count=neu_count,
        negative_count=neg_count,
    )

    # Rekomendasi kebijakan berbasis data nyata
    rekomendasi_kebijakan: List[str] = []
    if ews_alerts:
        rekomendasi_kebijakan.append(
            f"Prioritaskan rapat pengendalian untuk {len(ews_alerts)} temuan EWS proyek kritis/terlambat."
        )
    aduan_baru = sum(1 for r in all_reports if r.status_tindak_lanjut == LaporanStatus.baru)
    if aduan_baru > 0:
        rekomendasi_kebijakan.append(
            f"Tindak lanjuti {aduan_baru} aduan warga yang masih berstatus menunggu respons OPD."
        )
    if rasio_penyerapan_persen < 50.0 and total_pagu > 0:
        rekomendasi_kebijakan.append(
            f"Akselerasi realisasi APBD saat ini ({rasio_penyerapan_persen}%) agar target serapan triwulanan tercapai."
        )
    if not rekomendasi_kebijakan and all_projects:
        rekomendasi_kebijakan.append(
            "Seluruh proyek dan respons aduan berada dalam batas kendali normal; pertahankan pemantauan berkala."
        )

    return PimpinanAnalyticsResponse(
        total_pagu=total_pagu,
        realisasi_anggaran=realisasi_anggaran.quantize(Decimal("1")),
        rasio_penyerapan_persen=rasio_penyerapan_persen,
        total_aduan=total_aduan,
        aduan_ditangani=aduan_ditangani,
        persentase_respon_aduan=persentase_respon_aduan,
        indeks_kepuasan_masyarakat=indeks_kepuasan_masyarakat,
        total_ulasan=total_ulasan,
        opd_matrix=opd_matrix,
        ews_alerts=ews_alerts,
        sentiment_summary=sentiment,
        rekomendasi_kebijakan=rekomendasi_kebijakan,
    )


@router.get("/keterlambatan", response_model=KeterlambatanStatsResponse)
def get_keterlambatan_statistics(db: Session = Depends(get_db)):
    """
    Agregasi statistik pemantauan keterlambatan proyek di backend:
    jumlah per status keterlambatan, per dinas, dan per kecamatan.
    """
    all_projects = db.query(Proyek).filter(Proyek.is_published == True).all()
    all_dinas = {d.id: d.nama_dinas for d in db.query(Dinas).all()}
    all_kecamatan = {
        w.id: w.nama_wilayah
        for w in db.query(WilayahAdministratif).filter(WilayahAdministratif.level == WilayahLevel.kecamatan).all()
    }
    all_stages = db.query(TahapanProgres).all()
    stages_by_proyek: Dict[int, List[TahapanProgres]] = defaultdict(list)
    for st in all_stages:
        stages_by_proyek[st.proyek_id].append(st)

    status_counts: Dict[str, int] = {
        "tepat_waktu": 0,
        "berisiko": 0,
        "terlambat": 0,
        "selesai_tepat_waktu": 0,
        "selesai_terlambat": 0,
        "data_jadwal_belum_lengkap": 0,
        "tidak_dihitung": 0,
    }
    dinas_agg: Dict[int, Dict[str, int]] = {}
    kec_agg: Dict[int, Dict[str, int]] = {}

    for did, dname in all_dinas.items():
        dinas_agg[did] = {
            "id": did,
            "nama": dname,
            "total_proyek": 0,
            "tepat_waktu": 0,
            "berisiko": 0,
            "terlambat": 0,
            "selesai_tepat_waktu": 0,
            "selesai_terlambat": 0,
            "data_jadwal_belum_lengkap": 0,
        }
    for wid, wname in all_kecamatan.items():
        kec_agg[wid] = {
            "id": wid,
            "nama": wname,
            "total_proyek": 0,
            "tepat_waktu": 0,
            "berisiko": 0,
            "terlambat": 0,
            "selesai_tepat_waktu": 0,
            "selesai_terlambat": 0,
            "data_jadwal_belum_lengkap": 0,
        }

    for p in all_projects:
        ev = evaluate_project_delay(p, stages_by_proyek.get(p.id, []))
        st_code = ev.status_keterlambatan
        status_counts[st_code] = status_counts.get(st_code, 0) + 1

        if p.dinas_id in dinas_agg:
            dinas_agg[p.dinas_id]["total_proyek"] += 1
            if st_code in dinas_agg[p.dinas_id]:
                dinas_agg[p.dinas_id][st_code] += 1
        if p.wilayah_id in kec_agg:
            kec_agg[p.wilayah_id]["total_proyek"] += 1
            if st_code in kec_agg[p.wilayah_id]:
                kec_agg[p.wilayah_id][st_code] += 1

    return KeterlambatanStatsResponse(
        total_proyek=len(all_projects),
        per_status=status_counts,
        per_dinas=[KeterlambatanGroupStat(**v) for v in dinas_agg.values() if v["total_proyek"] > 0],
        per_kecamatan=[KeterlambatanGroupStat(**v) for v in kec_agg.values() if v["total_proyek"] > 0],
    )
