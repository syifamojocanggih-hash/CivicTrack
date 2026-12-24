import React, { useState, useEffect, useMemo } from 'react';
import { getJakartaYear } from '../../utils/dateFormat';
import {
  TrendingUp,
  AlertTriangle,
  Sparkles,
  MapPin,
  Clock,
  Search,
  RefreshCw,
  Users,
  Bell,
  CheckCircle2,
} from 'lucide-react';
import type {
  UserProfile,
  ProyekItem,
  DinasKinerjaItem,
  WilayahStatItem,
  RingkasanKabupatenItem,
  LeadTimeAdvantageData,
  LaporanAduan,
  RatingUlasanItem,
  EvaluasiResponseItem,
} from '../../types';
import { MiniMapOverview } from './MiniMapOverview';
import { DelayMonitoringPanel } from './DelayMonitoringPanel';
import { VisionMonitoring } from './VisionMonitoring';
import { PimpinanApprovalPanel } from './PimpinanApprovalPanel';
import { FhoWorkflowPanel } from './FhoWorkflowPanel';
import { apiService } from '../../services/api';

interface PimpinanDashboardProps {
  currentUser: UserProfile;
  projects: ProyekItem[];
  onOpenProjectDetail?: (project: ProyekItem) => void;
  activeSection?: string;
  onSelectSection?: (section: string) => void;
  onOpenMapExplorer?: () => void;
  embedded?: boolean;
}

// Helper untuk format skor kinerja agar responsif & konsisten baik angka desimal maupun non-desimal
const formatSkorKinerja = (score: number | string): string => {
  const val = typeof score === 'number' ? score : parseFloat(String(score));
  if (isNaN(val)) return String(score);
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
};

export const PimpinanDashboard: React.FC<PimpinanDashboardProps> = ({
  currentUser,
  projects,
  activeSection,
  onSelectSection,
  onOpenMapExplorer,
  embedded = false,
}) => {
  const activeTab = (activeSection as any) || 'kinerja_dinas';
  const isKinerjaGroup = !embedded && ['kinerja_dinas', 'overview', 'persetujuan'].includes(activeTab);
  const isAiGroup = !embedded && ['vision_monitoring', 'sentimen_ai', 'evaluasi', 'lead_time'].includes(activeTab);
  const isLaporanOnly = activeTab === 'laporan_eksekutif';
  const showExecutiveHeader = !embedded && isKinerjaGroup;
  const [pendingApprovalCount, setPendingApprovalCount] = useState<number>(0);
  const [laporanSearch, setLaporanSearch] = useState<string>('');
  const [laporanStatusFilter, setLaporanStatusFilter] = useState<'semua' | 'terlambat' | 'berisiko' | 'sesuai'>('semua');

  // Live stats from API
  const [wilayahStats, setWilayahStats] = useState<WilayahStatItem[]>([]);
  const [ringkasanKabupaten, setRingkasanKabupaten] = useState<RingkasanKabupatenItem | null>(null);
  const [leadTimeData, setLeadTimeData] = useState<LeadTimeAdvantageData | null>(null);
  const [liveReports, setLiveReports] = useState<LaporanAduan[]>([]);
  const [liveReviews, setLiveReviews] = useState<RatingUlasanItem[]>([]);
  const [liveEvaluations, setLiveEvaluations] = useState<EvaluasiResponseItem[]>([]);
  const [pimpinanAnalytics, setPimpinanAnalytics] = useState<any | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);
  const [searchKecamatan, setSearchKecamatan] = useState<string>('');
  const [filterHanyaAdaProyek, setFilterHanyaAdaProyek] = useState<boolean>(false);

  // Fetch real statistics & feedback feeds from backend
  const fetchLiveStats = () => {
    setIsLoadingStats(true);
    Promise.all([
      apiService.getWilayahStats(),
      apiService.getRingkasanStats(),
      typeof apiService.getLeadTimeAdvantage === 'function' ? apiService.getLeadTimeAdvantage() : Promise.resolve(null),
      typeof apiService.getAllReports === 'function' ? apiService.getAllReports() : Promise.resolve([]),
      typeof apiService.getAllReviews === 'function' ? apiService.getAllReviews() : Promise.resolve([]),
      typeof apiService.getEvaluations === 'function' ? apiService.getEvaluations() : Promise.resolve([]),
      typeof apiService.getPimpinanAnalytics === 'function' ? apiService.getPimpinanAnalytics() : Promise.resolve(null),
      typeof apiService.getApprovalSummary === 'function' ? apiService.getApprovalSummary().catch(() => null) : Promise.resolve(null),
    ])
      .then(([wStats, rStats, ltStats, reportsRes, reviewsRes, evalsRes, analyticsRes, approvalSum]) => {
        if (approvalSum) {
          setPendingApprovalCount(approvalSum.apbd_menunggu + approvalSum.revisi_jadwal_menunggu);
        }
        if (wStats && Array.isArray(wStats)) {
          setWilayahStats(wStats);
        }
        if (rStats) {
          setRingkasanKabupaten(rStats);
        }
        if (ltStats) {
          setLeadTimeData(ltStats);
        }
        if (Array.isArray(reportsRes)) {
          setLiveReports(reportsRes);
        }
        if (Array.isArray(reviewsRes)) {
          setLiveReviews(reviewsRes);
        }
        if (Array.isArray(evalsRes)) {
          setLiveEvaluations(evalsRes);
        }
        if (analyticsRes) {
          setPimpinanAnalytics(analyticsRes);
        }
      })
      .catch((err) => {
        console.warn('Gagal memuat statistik live:', err);
      })
      .finally(() => {
        setIsLoadingStats(false);
      });
  };

  useEffect(() => {
    fetchLiveStats();
    const handleSync = () => fetchLiveStats();
    window.addEventListener('civictrack_project_updated', handleSync);
    window.addEventListener('civictrack_project_deleted', handleSync);
    window.addEventListener('civictrack_new_aduan', handleSync);
    window.addEventListener('civictrack_replied_aduan', handleSync);
    window.addEventListener('civictrack_new_rating', handleSync);
    window.addEventListener('civictrack_new_evaluasi', handleSync);
    window.addEventListener('civictrack_evaluasi_verified', handleSync);
    return () => {
      window.removeEventListener('civictrack_project_updated', handleSync);
      window.removeEventListener('civictrack_project_deleted', handleSync);
      window.removeEventListener('civictrack_new_aduan', handleSync);
      window.removeEventListener('civictrack_replied_aduan', handleSync);
      window.removeEventListener('civictrack_new_rating', handleSync);
      window.removeEventListener('civictrack_new_evaluasi', handleSync);
      window.removeEventListener('civictrack_evaluasi_verified', handleSync);
    };
  }, [projects.length]);

  // Prefer backend-aggregated OPD performance matrix; no static mock fallback when empty
  const dinasList: DinasKinerjaItem[] = useMemo(() => {
    if (pimpinanAnalytics?.opd_matrix && Array.isArray(pimpinanAnalytics.opd_matrix)) {
      return pimpinanAnalytics.opd_matrix.map((d: any) => ({
        ...d,
        total_anggaran: Number(d.total_anggaran) || 0,
        realisasi_anggaran: Number(d.realisasi_anggaran) || 0,
        rata_rata_rating: Number(d.rata_rata_rating) || 0,
        skor_kinerja: Number(d.skor_kinerja) || 0,
      }));
    }
    if (!projects || projects.length === 0) {
      return [];
    }

    const grouped = new Map<string, {
      id: number;
      nama_dinas: string;
      proyekList: ProyekItem[];
    }>();

    projects.forEach((p, idx) => {
      const nama = (p.nama_dinas || 'Dinas Pekerjaan Umum Kab. Lamongan').trim();
      const key = nama.toLowerCase();
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: p.dinas_id || idx + 1,
          nama_dinas: nama,
          proyekList: [],
        });
      }
      grouped.get(key)!.proyekList.push(p);
    });

    const today = new Date().toISOString().split('T')[0];

    return Array.from(grouped.values()).map((grp) => {
      const projectIds = new Set(grp.proyekList.map((p) => p.id));
      const totalProyek = grp.proyekList.length;
      const totalAnggaran = grp.proyekList.reduce((acc, p) => acc + (Number(p.anggaran) || 0), 0);
      const realisasiAnggaran = grp.proyekList.reduce(
        (acc, p) => acc + ((Number(p.anggaran) || 0) * (Number(p.progres_persen) || 0)) / 100,
        0
      );
      const proyekSelesai = grp.proyekList.filter(
        (p) => p.status === 'selesai' || Number(p.progres_persen) >= 100
      ).length;
      const proyekTerlambat = grp.proyekList.filter(
        (p) =>
          p.status === 'ditangguhkan' ||
          (p.status !== 'selesai' && Number(p.progres_persen) < 100 && p.estimasi_selesai && p.estimasi_selesai < today)
      ).length;
      const proyekOnTrack = Math.max(0, totalProyek - proyekTerlambat);

      const matchedReports = liveReports.filter((r) => projectIds.has(r.proyek_id));
      const aduanTotal = matchedReports.length;
      const aduanSelesai = matchedReports.filter(
        (r) => r.status === 'selesai' || r.status === 'diproses'
      ).length;

      const matchedReviews = liveReviews.filter((r) => projectIds.has(r.proyek_id));
      const avgProjectRating =
        matchedReviews.length > 0
          ? matchedReviews.reduce((acc, r) => acc + r.bintang, 0) / matchedReviews.length
          : grp.proyekList.reduce((acc, p) => acc + (Number(p.rata_rata_rating) || 4.5), 0) / totalProyek;

      const serapanRatio = totalAnggaran > 0 ? realisasiAnggaran / totalAnggaran : 0;
      const onTrackRatio = totalProyek > 0 ? proyekOnTrack / totalProyek : 1;
      const aduanRatio = aduanTotal > 0 ? aduanSelesai / aduanTotal : 1;
      const ratingRatio = avgProjectRating / 5;
      const skorKinerja = Number(
        (onTrackRatio * 40 + serapanRatio * 25 + aduanRatio * 20 + ratingRatio * 15).toFixed(1)
      );

      const words = grp.nama_dinas
        .replace(/Kabupaten Lamongan|Kab\. Lamongan/gi, '')
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 2);
      const kode = words
        .slice(0, 3)
        .map((w) => w[0].toUpperCase())
        .join('') || `OPD-${grp.id}`;

      const ppk = grp.proyekList.find((p) => p.pejabat_pembuat_komitmen)?.pejabat_pembuat_komitmen;

      return {
        id: grp.id,
        kode,
        nama_dinas: grp.nama_dinas,
        kepala_dinas: ppk || 'Kepala OPD Terkait',
        total_proyek: totalProyek,
        total_anggaran: totalAnggaran,
        realisasi_anggaran: Math.round(realisasiAnggaran),
        proyek_on_track: proyekOnTrack,
        proyek_terlambat: proyekTerlambat,
        proyek_selesai: proyekSelesai,
        aduan_total: aduanTotal,
        aduan_selesai: aduanSelesai,
        rata_rata_rating: Number(avgProjectRating.toFixed(2)),
        skor_kinerja: Math.min(100, Math.max(0, skorKinerja)),
      };
    });
  }, [pimpinanAnalytics, projects, liveReports, liveReviews]);

  // Prefer backend-aggregated EWS alerts; no static mock fallback when empty
  const alertsList = useMemo(() => {
    if (pimpinanAnalytics?.ews_alerts && Array.isArray(pimpinanAnalytics.ews_alerts)) {
      return pimpinanAnalytics.ews_alerts;
    }
    if ((!projects || projects.length === 0) && liveEvaluations.length === 0) {
      return [];
    }

    const alerts: Array<{
      id: number | string;
      level: 'critical' | 'warning' | 'info';
      dinas: string;
      title: string;
      deskripsi: string;
      rekomendasi: string;
      skor_urgensi: number;
    }> = [];

    liveEvaluations
      .filter((e) => (e.skor_urgensi_ai || 0) >= 4 && e.status !== 'selesai_ditindaklanjuti' && e.status !== 'ditolak_tidak_terbukti')
      .slice(0, 3)
      .forEach((ev) => {
        alerts.push({
          id: `eval-${ev.id}`,
          level: (ev.skor_urgensi_ai || 0) >= 5 ? 'critical' : 'warning',
          dinas: ev.nama_proyek,
          title: `Evaluasi FHO: ${ev.kategori_masalah}`,
          deskripsi: ev.ringkasan_analisis_ai || ev.deskripsi,
          rekomendasi: 'Verifikasi lapangan oleh tim pengawas dinas dan panggil pelaksana pekerjaan.',
          skor_urgensi: ev.skor_urgensi_ai || 4,
        });
      });

    const today = new Date().toISOString().split('T')[0];
    projects
      .filter(
        (p) =>
          p.status === 'ditangguhkan' ||
          (p.status !== 'selesai' && Number(p.progres_persen) < 100 && p.estimasi_selesai && p.estimasi_selesai < today)
      )
      .slice(0, Math.max(0, 3 - alerts.length))
      .forEach((p) => {
        const isSuspended = p.status === 'ditangguhkan';
        alerts.push({
          id: `proj-${p.id}`,
          level: isSuspended ? 'critical' : 'warning',
          dinas: p.nama_dinas || 'OPD Penanggung Jawab',
          title: `${p.nama_proyek} (${isSuspended ? 'Ditangguhkan' : 'Melewati Target'})`,
          deskripsi: `Progres fisik saat ini ${p.progres_persen}% (${p.nama_wilayah || 'Kab. Lamongan'}). Target selesai: ${p.estimasi_selesai || '-'}.`,
          rekomendasi: isSuspended
            ? 'Rapat evaluasi teknis lintas dinas untuk membuka hambatan konstruksi.'
            : 'Instruksikan percepatan jadwal pekerjaan & lembur terkendali.',
          skor_urgensi: isSuspended ? 5 : 4,
        });
      });

    return alerts;
  }, [pimpinanAnalytics, projects, liveEvaluations]);

  // Filtered kecamatan for Tab Sebaran Wilayah
  const displayedKecamatan = useMemo(() => {
    let list = wilayahStats;
    if (searchKecamatan.trim()) {
      const q = searchKecamatan.toLowerCase();
      list = list.filter(
        (w) =>
          w.nama_wilayah.toLowerCase().includes(q) ||
          (w.kode_wilayah && w.kode_wilayah.toLowerCase().includes(q))
      );
    }
    if (filterHanyaAdaProyek) {
      list = list.filter((w) => w.total_proyek > 0);
    }
    return list;
  }, [wilayahStats, searchKecamatan, filterHanyaAdaProyek]);

  // Aggregate stats across all agencies (derived from live data when available)
  const totalPaguDaerah = dinasList.reduce((acc, d) => acc + d.total_anggaran, 0);
  const totalRealisasiDaerah = dinasList.reduce((acc, d) => acc + d.realisasi_anggaran, 0);
  const realisasiPersen = totalPaguDaerah > 0 ? ((totalRealisasiDaerah / totalPaguDaerah) * 100).toFixed(1) : '0.0';

  // Real statistics from ringkasan kabupaten
  const displayTotalPagu = pimpinanAnalytics
    ? (Number(pimpinanAnalytics.total_pagu) / 1000000000).toFixed(1)
    : ringkasanKabupaten
    ? (Number(ringkasanKabupaten.total_anggaran) / 1000000000).toFixed(1)
    : (totalPaguDaerah / 1000000000).toFixed(1);

  const displayRealisasi = pimpinanAnalytics
    ? (Number(pimpinanAnalytics.realisasi_anggaran) / 1000000000).toFixed(1)
    : ringkasanKabupaten
    ? (Number(ringkasanKabupaten.estimasi_penyerapan_anggaran) / 1000000000).toFixed(1)
    : (totalRealisasiDaerah / 1000000000).toFixed(1);

  const displayRealisasiPersen = pimpinanAnalytics
    ? Number(pimpinanAnalytics.rasio_penyerapan_persen).toFixed(1)
    : ringkasanKabupaten
    ? ringkasanKabupaten.rasio_penyerapan_persen.toFixed(1)
    : realisasiPersen;

  const totalAduanDaerah = pimpinanAnalytics
    ? Number(pimpinanAnalytics.total_aduan)
    : projects.length > 0
    ? liveReports.length
    : dinasList.reduce((acc, d) => acc + d.aduan_total, 0);
  const totalAduanSelesai = pimpinanAnalytics
    ? Number(pimpinanAnalytics.aduan_ditangani)
    : projects.length > 0
    ? liveReports.filter((r) => r.status === 'selesai' || r.status === 'diproses').length
    : dinasList.reduce((acc, d) => acc + d.aduan_selesai, 0);
  const penyelesaianAduanPersen = pimpinanAnalytics
    ? Number(pimpinanAnalytics.persentase_respon_aduan).toFixed(1)
    : totalAduanDaerah > 0
    ? ((totalAduanSelesai / totalAduanDaerah) * 100).toFixed(1)
    : '0.0';

  const avgRatingDaerah = pimpinanAnalytics
    ? Number(pimpinanAnalytics.indeks_kepuasan_masyarakat).toFixed(2)
    : liveReviews.length > 0
    ? (liveReviews.reduce((acc, r) => acc + r.bintang, 0) / liveReviews.length).toFixed(2)
    : dinasList.length > 0
    ? (dinasList.reduce((acc, d) => acc + d.rata_rata_rating, 0) / dinasList.length).toFixed(2)
    : '0.00';

  const sentimentSummary = useMemo(() => {
    if (pimpinanAnalytics?.sentiment_summary) {
      const s = pimpinanAnalytics.sentiment_summary;
      return {
        totalSampel: Number(s.total_sampel) || 0,
        positivePct: Number(s.positive_pct || 0).toFixed(1),
        neutralPct: Number(s.neutral_pct || 0).toFixed(1),
        negativePct: Number(s.negative_pct || 0).toFixed(1),
        positiveCount: Number(s.positive_count) || 0,
        neutralCount: Number(s.neutral_count) || 0,
        negativeCount: Number(s.negative_count) || 0,
      };
    }
    const totalReviewsCount = liveReviews.length;
    const totalReportsCount = liveReports.length;
    const totalSampel = totalReviewsCount + totalReportsCount;

    const positiveCount =
      liveReviews.filter((r) => r.bintang >= 4).length +
      liveReports.filter((r) => r.status === 'selesai').length;
    const neutralCount =
      liveReviews.filter((r) => r.bintang === 3).length +
      liveReports.filter((r) => r.status === 'diproses').length;
    const negativeCount =
      liveReviews.filter((r) => r.bintang <= 2).length +
      liveReports.filter((r) => r.status === 'menunggu').length;

    const denom = Math.max(1, totalSampel);
    return {
      totalSampel,
      positivePct: totalSampel > 0 ? ((positiveCount / denom) * 100).toFixed(1) : '0.0',
      neutralPct: totalSampel > 0 ? ((neutralCount / denom) * 100).toFixed(1) : '0.0',
      negativePct: totalSampel > 0 ? ((negativeCount / denom) * 100).toFixed(1) : '0.0',
      positiveCount,
      neutralCount,
      negativeCount,
    };
  }, [pimpinanAnalytics, liveReviews, liveReports]);

  const handleExportPDF = () => {
    window.print();
  };

  const handleExportCSV = () => {
    const headers = 'Kode,Nama Dinas,Kepala Dinas,Total Proyek,Pagu Anggaran,Realisasi Anggaran,Aduan Selesai %,Rating Kepuasan,Skor Kinerja\n';
    const rows = dinasList
      .map(
        (d) =>
          `"${d.kode}","${d.nama_dinas}","${d.kepala_dinas}",${d.total_proyek},${d.total_anggaran},${d.realisasi_anggaran},${d.aduan_total > 0 ? ((d.aduan_selesai / d.aduan_total) * 100).toFixed(1) : '100.0'}%,${d.rata_rata_rating},${d.skor_kinerja}`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Laporan_Eksekutif_Pembangunan_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 animate-hero-in">
      {/* ── TOP EXECUTIVE BANNER (Hanya di Ringkasan & Kinerja) ── */}
      {showExecutiveHeader && (
      <div className="bg-[#0E3A5D] rounded-2xl px-6 py-6 sm:px-8 sm:py-7 text-white relative overflow-hidden">
        {/* Subtle curved line decoration on the right */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 180"
          fill="none"
          className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-15"
        >
          <path d="M90 -20 C 120 70, 210 120, 440 90" stroke="white" strokeWidth="1.5" />
          <path d="M135 -20 C 165 80, 250 135, 440 118" stroke="white" strokeWidth="1.5" />
          <path d="M180 -20 C 210 90, 290 150, 440 146" stroke="white" strokeWidth="1.5" />
          <path d="M225 -20 C 255 100, 330 165, 440 174" stroke="white" strokeWidth="1.5" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              {currentUser.nama}
            </h1>
            <p className="text-white/80 text-xs sm:text-sm mt-1.5 leading-relaxed">
              Bupati / Walikota / Kepala Bappeda · Pengawasan makro dan evaluasi kebijakan pembangunan
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-white/75 mt-4 tabular-nums">
              <span>
                Tahun anggaran <strong className="text-white font-bold ml-1">{getJakartaYear()}</strong>
              </span>
              <span>
                Kecamatan <strong className="text-white font-bold ml-1">{wilayahStats.length > 0 ? wilayahStats.length : 27}</strong>
              </span>
              <span>
                Proyek fisik <strong className="text-white font-bold ml-1">{ringkasanKabupaten ? ringkasanKabupaten.total_proyek : projects.length}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/15 border border-white/25 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Ekspor CSV
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/15 border border-white/25 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Cetak PDF
            </button>
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('civictrack_open_new_project_modal'));
              }}
              className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-100 text-[#0E3A5D] font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Kelola &amp; input proyek
            </button>
          </div>
        </div>
      </div>
      )}

      {/* ── SPATIAL MINIMAP OVERVIEW WIDGET (GIS PREVIEW) ── */}
      {showExecutiveHeader && onOpenMapExplorer && (
        <MiniMapOverview
          projects={projects}
          onOpenMapExplorer={onOpenMapExplorer}
        />
      )}

      {/* ── EXECUTIVE KPI METRICS (UNIFIED HORIZONTAL STRIP) ── */}
      {showExecutiveHeader && (() => {
        const toComma = (val: string | number) => String(val).replace('.', ',');
        const serapanPct = Math.max(0, Math.min(100, Number(displayRealisasiPersen) || 0));
        const ikmNum = Math.max(0, Math.min(5, Number(avgRatingDaerah) || 0));
        const ikmPct = (ikmNum / 5) * 100;
        const aduanNum = Math.max(0, Math.min(100, Number(penyelesaianAduanPersen) || 0));
        const aduanDisplay = Number.isInteger(aduanNum)
          ? String(aduanNum)
          : aduanNum.toFixed(1).replace('.', ',');
        const predikatLabel =
          ikmNum >= 4.25
            ? 'Predikat A, sangat baik'
            : ikmNum >= 3.5
              ? 'Predikat B, baik'
              : ikmNum > 0
                ? 'Predikat C, perlu peningkatan'
                : 'Belum ada ulasan warga';

        return (
          <div className="bg-white rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
            {/* 1. Total pagu daerah */}
            <div className="p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">Total pagu daerah</p>
                <p className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#0B1220] mt-1 tabular-nums leading-tight">
                  Rp {toComma(displayTotalPagu)} M
                </p>
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0E3A5D]"
                    style={{ width: `${serapanPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Estimasi serapan Rp {toComma(displayRealisasi)} M ({toComma(displayRealisasiPersen)}%)
                </p>
              </div>
            </div>

            {/* 2. Indeks kepuasan (IKM) */}
            <div className="p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">Indeks kepuasan (IKM)</p>
                <p className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#0B1220] mt-1 tabular-nums leading-tight">
                  {toComma(avgRatingDaerah)}{' '}
                  <span className="text-sm font-medium text-slate-500">/ 5</span>
                </p>
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0E3A5D]"
                    style={{ width: `${ikmPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">{predikatLabel}</p>
              </div>
            </div>

            {/* 3. Respons aduan warga */}
            <div className="p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">Respons aduan warga</p>
                <p className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#0B1220] mt-1 tabular-nums leading-tight">
                  {aduanDisplay}%
                </p>
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0D7A5F]"
                    style={{ width: `${aduanNum}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {totalAduanSelesai} dari {totalAduanDaerah} aduan selesai
                </p>
              </div>
            </div>

            {/* 4. Lead time peringatan */}
            <div className="p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-slate-600">Lead time peringatan</p>
                <p className="font-heading text-2xl sm:text-[26px] font-extrabold text-[#0B1220] mt-1 tabular-nums leading-tight">
                  {leadTimeData ? (
                    <>
                      {toComma(leadTimeData.avg_lead_time_hari)}{' '}
                      <span className="text-sm font-medium text-slate-500">hari</span>
                    </>
                  ) : (
                    <>
                      {Number(ringkasanKabupaten?.rata_rata_progres || 0).toFixed(0)}%{' '}
                      <span className="text-sm font-medium text-slate-500">progres</span>
                    </>
                  )}
                </p>
              </div>
              <p className="text-[11px] text-slate-500 mt-5">
                {leadTimeData ? 'Peringatan dini sebelum konstruksi' : 'Rata-rata progres fisik daerah'}
              </p>
            </div>
          </div>
        );
      })()}

      {/* ── PROYEK YANG PERLU PERHATIAN (EWS GROUPED ROWS - Disembunyikan di Ringkasan & Kinerja dan Laporan Eksekutif) ── */}
      {!embedded && !isKinerjaGroup && !isLaporanOnly && (() => {
        const formatIdPct = (n: number) =>
          Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');

        const shortenDinas = (raw: string) => {
          const clean = (raw || 'OPD')
            .replace(/\s*kabupaten\s+lamongan\s*/gi, '')
            .replace(/\s*kab\.\s*lamongan\s*/gi, '')
            .trim();
          if (/^dinas\s+pekerjaan\s+umum\s+bina\s+marga$/i.test(clean)) return 'PU Bina Marga';
          if (/^dinas\s+pekerjaan\s+umum\s+sumber\s+daya\s+air$/i.test(clean)) return 'PU SDA';
          if (/^dinas\s+pekerjaan\s+umum\s+cipta\s+karya$/i.test(clean)) return 'PU Cipta Karya';
          return clean;
        };

        const parseAlertRow = (alert: any) => {
          const desc = String(alert.deskripsi || '');
          const m = desc.match(/aktual\s+([\d.,]+)%\s+vs\s+rencana\s+([\d.,]+)%(?:\s*\(selisih\s+([\d.,]+)%\))?/i);
          const aktual = m ? parseFloat(m[1].replace(',', '.')) : null;
          const rencana = m ? parseFloat(m[2].replace(',', '.')) : null;
          const selisih = m
            ? m[3]
              ? parseFloat(m[3].replace(',', '.'))
              : Math.max(0, (rencana ?? 0) - (aktual ?? 0))
            : null;
          const cleanTitle = String(alert.title || '')
            .replace(/\s*\((Terlambat|Berisiko|Ditangguhkan|Melewati Target)\)\s*$/i, '')
            .trim();
          return {
            ...alert,
            cleanTitle,
            shortDinas: shortenDinas(String(alert.dinas || '')),
            aktual,
            rencana,
            selisih,
          };
        };

        const parsedRows = alertsList.map(parseAlertRow);
        const sortByGapDesc = (a: any, b: any) => (b.selisih ?? -1) - (a.selisih ?? -1);
        const lateRows = parsedRows.filter((r: any) => r.level === 'critical').sort(sortByGapDesc);
        const riskRows = parsedRows.filter((r: any) => r.level !== 'critical').sort(sortByGapDesc);

        const renderGroup = (
          rows: any[],
          tone: 'late' | 'risk',
          heading: string,
          actionText: string
        ) => {
          if (rows.length === 0) return null;
          const isLateTone = tone === 'late';
          return (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div
                className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isLateTone
                    ? 'bg-[#FEF2F2] text-[#B91C1C] border-b border-[#FEE2E2]'
                    : 'bg-[#FFFBEB] text-[#92400E] border-b border-[#FEF3C7]'
                }`}
              >
                <span className="font-bold">
                  {heading} ({rows.length})
                </span>
                <span className="text-slate-600">
                  <strong className="text-slate-800">Tindakan:</strong> {actionText}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {rows.map((row: any) => {
                  const hasBar = row.aktual !== null && row.rencana !== null;
                  const barColor = isLateTone ? 'bg-[#B91C1C]' : 'bg-[#9A5B13]';
                  const gapColor = isLateTone ? 'text-[#991B1B]' : 'text-[#92400E]';
                  return (
                    <div
                      key={row.id}
                      className="px-4 py-3.5 grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_88px] gap-3 items-center"
                    >
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                          {row.cleanTitle}
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {row.shortDinas} · urgensi {row.skor_urgensi}/5
                        </p>
                      </div>

                      {hasBar ? (
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                            <span className="text-slate-600">
                              Aktual <strong className="text-slate-900">{formatIdPct(row.aktual)}%</strong>
                            </span>
                            <span className="text-slate-500">
                              Rencana <strong className="text-slate-700">{formatIdPct(row.rencana)}%</strong>
                            </span>
                          </div>
                          <div className="relative h-2 rounded-full bg-slate-100 overflow-visible">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.max(0, Math.min(100, row.aktual))}%` }}
                            />
                            <span
                              aria-hidden="true"
                              className="absolute -top-0.5 w-[2px] h-3 rounded-full bg-slate-800"
                              style={{ left: `${Math.max(0, Math.min(100, row.rencana))}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 leading-relaxed">{row.deskripsi}</p>
                      )}

                      <div className={`text-left md:text-right font-heading text-lg font-extrabold tabular-nums ${gapColor}`}>
                        {row.selisih !== null ? `-${formatIdPct(row.selisih)}%` : `Skor ${row.skor_urgensi}/5`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        };

        return (
          <section aria-label="Proyek yang perlu perhatian" className="space-y-3">
            <div>
              <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                Proyek yang perlu perhatian
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
                {alertsList.length} dari {projects.length} proyek, selisih jadwal terbesar di atas
              </p>
            </div>

            {alertsList.length === 0 ? (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Seluruh proyek berjalan sesuai rencana tanpa peringatan keterlambatan atau evaluasi kritis.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {renderGroup(
                  lateRows,
                  'late',
                  'Terlambat',
                  'terbitkan teguran ke kontraktor dan audit jadwal lapangan'
                )}
                {renderGroup(
                  riskRows,
                  'risk',
                  'Berisiko',
                  'tingkatkan pengawasan mingguan'
                )}
              </div>
            )}
          </section>
        );
      })()}

      {/* ── ACTIVE SECTION VIEW (DRIVEN BY SIDEBAR) ── */}
      {/* ── SECTION 1: MATRIKS KINERJA DINAS ── */}
      {/* Sub-tab strip untuk Ringkasan & Kinerja (Matriks Kinerja OPD & Persetujuan) */}
      {isKinerjaGroup && onSelectSection && (
        <div className="border-b border-slate-200 flex flex-wrap gap-1 overflow-x-auto">
          {([
            { id: 'kinerja_dinas', label: 'Matriks Kinerja OPD' },
            { id: 'persetujuan', label: 'Persetujuan', badge: pendingApprovalCount },
          ] as Array<{ id: string; label: string; badge?: number }>).map((tab) => {
            const isActive = activeTab === tab.id || (tab.id === 'kinerja_dinas' && activeTab === 'overview');
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectSection(tab.id)}
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  isActive
                    ? 'border-[#0D3050] text-[#0D3050]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                      isActive ? 'bg-[#0D3050] text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Sub-tab strip untuk Evaluasi & Vision AI (Vision AI, Lead Time Advantage, Sentimen, Cacat FHO) */}
      {isAiGroup && onSelectSection && (
        <div className="border-b border-slate-200 flex flex-wrap gap-1 overflow-x-auto">
          {([
            { id: 'vision_monitoring', label: 'Pemantauan Vision AI' },
            { id: 'lead_time', label: 'Lead Time Advantage' },
            { id: 'sentimen_ai', label: 'Analisis aspirasi (AI)' },
            { id: 'evaluasi', label: 'Evaluasi cacat (FHO)' },
          ]).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectSection(tab.id)}
                className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'border-[#0D3050] text-[#0D3050]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {(activeTab === 'kinerja_dinas' || activeTab === 'overview' || !['lead_time', 'sebaran_wilayah', 'persetujuan', 'sentimen_ai', 'vision_monitoring', 'evaluasi', 'laporan_eksekutif'].includes(activeTab)) && (
        <div className="space-y-5">
          {/* White Header Card with subtle curved line decoration */}
          <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 relative overflow-hidden">
            <svg
              aria-hidden="true"
              viewBox="0 0 360 120"
              fill="none"
              className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-60"
            >
              <path d="M80 -20 C 110 50, 190 90, 380 65" stroke="#E2E8F0" strokeWidth="1.5" />
              <path d="M125 -20 C 155 60, 230 105, 380 90" stroke="#E2E8F0" strokeWidth="1.5" />
              <path d="M170 -20 C 200 70, 270 115, 380 112" stroke="#E2E8F0" strokeWidth="1.5" />
            </svg>
            <div className="relative z-10">
              <h3 className="font-heading text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
                Matriks kinerja OPD
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
                Serapan anggaran, kepatuhan jadwal, dan kepuasan masyarakat pada {dinasList.length} dinas
              </p>
            </div>
          </div>

          {/* Clean OPD Table Card */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                    <th className="py-3 pl-6 pr-3 font-medium">Dinas</th>
                    <th className="py-3 px-3 font-medium whitespace-nowrap">Proyek</th>
                    <th className="py-3 px-3 font-medium min-w-[180px]">Serapan anggaran</th>
                    <th className="py-3 px-3 font-medium whitespace-nowrap">Aduan selesai</th>
                    <th className="py-3 px-3 font-medium whitespace-nowrap">Rating warga</th>
                    <th className="py-3 pl-3 pr-6 font-medium text-right whitespace-nowrap">Skor / 100</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dinasList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-sm text-slate-500">
                        Belum ada data proyek OPD di database untuk ditampilkan pada Matriks Kinerja.
                      </td>
                    </tr>
                  ) : dinasList.map((dinas) => {
                    const serapanPersenNum = dinas.total_anggaran > 0
                      ? Math.round((dinas.realisasi_anggaran / dinas.total_anggaran) * 100)
                      : 0;
                    const serapanM = (dinas.realisasi_anggaran / 1_000_000_000)
                      .toFixed(1)
                      .replace('.', ',');
                    const cleanDinasName = (dinas.nama_dinas || '')
                      .replace(/\s*Kabupaten\s+Lamongan\s*/gi, '')
                      .trim();
                    const skorStr = formatSkorKinerja(dinas.skor_kinerja).replace('.', ',');
                    const skorColor = dinas.skor_kinerja >= 80 ? 'text-[#0E3A5D]' : 'text-[#9A5B13]';

                    return (
                      <tr key={dinas.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-4 pl-6 pr-3 font-bold text-xs sm:text-[13px] text-slate-900 max-w-[300px] leading-snug">
                          {cleanDinasName}
                        </td>
                        <td className="py-4 px-3 text-slate-600 whitespace-nowrap tabular-nums">
                          {dinas.total_proyek} · {dinas.proyek_selesai} selesai
                        </td>
                        <td className="py-4 px-3 w-52">
                          <div className="flex justify-between text-[11px] mb-1.5 tabular-nums">
                            <span className="text-slate-600">Rp {serapanM} M</span>
                            <span className="font-bold text-slate-900">{serapanPersenNum}%</span>
                          </div>
                          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-[#0E3A5D] h-full rounded-full"
                              style={{ width: `${Math.max(0, Math.min(100, serapanPersenNum))}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-4 px-3 text-slate-700 whitespace-nowrap tabular-nums">
                          {dinas.aduan_total > 0
                            ? `${dinas.aduan_selesai} dari ${dinas.aduan_total}`
                            : 'Belum ada'}
                        </td>
                        <td className="py-4 px-3 text-slate-700 whitespace-nowrap tabular-nums">
                          {dinas.rata_rata_rating > 0
                            ? dinas.rata_rata_rating.toFixed(2).replace('.', ',')
                            : 'Belum ada'}
                        </td>
                        <td className={`py-4 pl-3 pr-6 text-right font-heading text-lg font-extrabold whitespace-nowrap tabular-nums ${skorColor}`}>
                          {skorStr}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <DelayMonitoringPanel
            mode="pimpinan"
            projects={projects}
            onRefresh={fetchLiveStats}
          />
        </div>
      )}

      {/* ── TAB CONTENT: LEAD TIME ADVANTAGE & PERINGATAN DINI (FASE 4) ── */}
      {activeTab === 'lead_time' && (
        <div className="space-y-5 animate-fade-in">
          <div>
            <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
              Lead time advantage
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Peringatan dini keterlambatan dan keunggulan transparansi hulu proyek daerah
            </p>
          </div>
          {/* Executive Header Banner */}
          <div className="bg-gradient-to-r from-[#184C78] via-[#1E5D94] to-[#2980B9] text-white p-6 rounded-2xl shadow-md relative overflow-hidden">
            <div className="absolute right-0 bottom-0 w-80 h-80 bg-white/5 rounded-full blur-2xl pointer-events-none" />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider bg-white/20 text-white border border-white/30 px-3 py-1 rounded-full flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Transparansi Hulu SiRUP &amp; LPSE Lamongan</span>
                  </span>
                  <span className="text-[10px] font-mono text-cyan-200 bg-cyan-950/40 border border-cyan-400/30 px-2.5 py-1 rounded-full">
                    Sistem GIS Peringatan Dini
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold font-heading text-white">
                  Executive Dashboard: Lead Time Advantage
                </h2>
                <p className="text-xs sm:text-sm text-cyan-100/90 mt-1 max-w-2xl leading-relaxed">
                  Platform transparansi yang memberi tahu warga rencana penutupan jalan jauh lebih awal dibanding Google Maps, memanfaatkan data kontrak pengadaan hulu Pemkab Lamongan.
                </p>
              </div>

              <button
                type="button"
                onClick={fetchLiveStats}
                className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer self-start md:self-auto shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStats ? 'animate-spin' : ''}`} />
                <span>Sinkronisasi Data</span>
              </button>
            </div>
          </div>

          {/* 4 Kartu Metrik Utama */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metrik 1: Rata-rata Lead Time */}
            <div className="bg-white p-5 rounded-2xl border-2 border-indigo-200 shadow-sm relative overflow-hidden">
              <div className="text-xs text-[#6C757D] font-bold uppercase tracking-wide flex items-center justify-between">
                <span>Rata-rata Lead Time</span>
                <Clock className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-heading font-black text-indigo-900 mt-2">
                {leadTimeData?.label_hari_peringatan_dini || '18 Hari Peringatan Dini'}
              </div>
              <p className="text-[11px] text-[#6C757D] mt-1.5 leading-relaxed">
                Rata-rata warga tahu rencana proyek <strong className="text-indigo-800">{leadTimeData?.avg_lead_time_hari || 18.4} hari</strong> sebelum alat berat mulai mobilisasi ke lapangan.
              </p>
            </div>

            {/* Metrik 2: Warga Terjangkau Notifikasi */}
            <div className="bg-white p-5 rounded-2xl border-2 border-emerald-200 shadow-sm relative overflow-hidden">
              <div className="text-xs text-[#6C757D] font-bold uppercase tracking-wide flex items-center justify-between">
                <span>Warga Terjangkau Notifikasi</span>
                <Users className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-heading font-black text-emerald-900 mt-2">
                {(leadTimeData?.total_unique_warga_terjangkau || 0).toLocaleString('id-ID')}{' '}
                <span className="text-sm font-bold text-emerald-700">Warga</span>
              </div>
              <p className="text-[11px] text-[#6C757D] mt-1.5 leading-relaxed">
                Total akun warga unik yang telah menerima pesan pengalihan jalur via Web Push &amp; In-App.
              </p>
            </div>

            {/* Metrik 3: Tingkat Akurasi Jadwal Dinas */}
            <div className="bg-white p-5 rounded-2xl border-2 border-amber-200 shadow-sm relative overflow-hidden">
              <div className="text-xs text-[#6C757D] font-bold uppercase tracking-wide flex items-center justify-between">
                <span>Akurasi Jadwal Dinas</span>
                <CheckCircle2 className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-lg sm:text-xl font-heading font-extrabold text-amber-900 mt-2">
                {leadTimeData?.akurasi_status || 'Optimal (Deviasi 1.2 hari)'}
              </div>
              <p className="text-[11px] text-[#6C757D] mt-1.5 leading-relaxed">
                Rata-rata selisih tanggal mulai fisik lapangan vs target kontrak SiRUP: <strong className="text-amber-800">{leadTimeData?.tingkat_akurasi_jadwal_hari || 0} hari</strong>.
              </p>
            </div>

            {/* Metrik 4: Notifikasi Rute Overlap Prioritas Tinggi */}
            <div className="bg-white p-5 rounded-2xl border-2 border-rose-200 shadow-sm relative overflow-hidden">
              <div className="text-xs text-[#6C757D] font-bold uppercase tracking-wide flex items-center justify-between">
                <span>Prioritas Tinggi (Overlap)</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-heading font-black text-rose-900 mt-2">
                {(leadTimeData?.breakdown_priority?.tinggi || 0).toLocaleString('id-ID')}{' '}
                <span className="text-sm font-bold text-rose-700">Peringatan</span>
              </div>
              <p className="text-[11px] text-[#6C757D] mt-1.5 leading-relaxed">
                Notifikasi rute harian komuter yang beririsan langsung (&le; 100m) dengan zona pekerjaan jalan.
              </p>
            </div>
          </div>

          {/* Chart Tren Lead Time per Bulan & Breakdown Metrik */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Visual Bar Chart: Tren Rata-rata Lead Time per Bulan */}
            <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-2xl border border-[#DCE0E6] shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-[#DCE0E6] pb-3">
                <div>
                  <h3 className="font-heading font-bold text-sm sm:text-base text-[#184C78] flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#2980B9]" />
                    <span>Tren Rata-rata Lead Time Peringatan Dini per Bulan</span>
                  </h3>
                  <p className="text-xs text-[#6C757D] mt-0.5">
                    Evaluasi kesiapan dinas dalam mempublikasikan rencana proyek sebelum tanggal mulai fisik.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg shrink-0">
                  Target: &ge; 14 Hari
                </span>
              </div>

              {/* Bar Chart Container */}
              <div className="pt-4 pb-2">
                <div className="h-48 flex items-end gap-3 sm:gap-6 justify-between px-2 border-b border-slate-200">
                  {(leadTimeData?.tren_lead_time_per_bulan || []).map((t, idx) => {
                    const maxVal = Math.max(
                      ...((leadTimeData?.tren_lead_time_per_bulan || []).map((x) => x.avg_lead_time_hari)),
                      30
                    );
                    const heightPercent = Math.max(15, Math.min(100, (t.avg_lead_time_hari / maxVal) * 100));
                    return (
                      <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                        <span className="text-[11px] font-bold text-indigo-900 group-hover:scale-110 transition-transform">
                          {t.avg_lead_time_hari}d
                        </span>
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className="w-full max-w-[42px] bg-gradient-to-t from-indigo-700 via-blue-600 to-cyan-400 rounded-t-xl group-hover:brightness-110 transition-all shadow-sm"
                          title={`${t.bulan}: Rata-rata ${t.avg_lead_time_hari} hari (${t.jumlah_proyek} proyek)`}
                        />
                        <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 truncate max-w-full mt-1">
                          {t.bulan}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#6C757D] pt-1">
                <span>* Data dihitung dari selisih `tanggal_mulai_rencana - tanggal_input_sistem`.</span>
                <span className="font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Seluruh proyek terverifikasi SiRUP LPSE
                </span>
              </div>
            </div>

            {/* Breakdown Kanal Target & Prioritas */}
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#DCE0E6] shadow-xs space-y-4">
              <div className="border-b border-[#DCE0E6] pb-3">
                <h3 className="font-heading font-bold text-sm sm:text-base text-[#184C78] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-500" />
                  <span>Komposisi Penargetan &amp; Prioritas</span>
                </h3>
                <p className="text-xs text-[#6C757D] mt-0.5">
                  Distribusi log notifikasi berdasarkan metode deteksi spasial.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                      Radius Pemukiman (Haversine)
                    </span>
                    <span className="font-bold text-[#184C78]">
                      {(leadTimeData?.breakdown_target_type?.radius || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{
                        width: `${Math.min(
                          100,
                          ((leadTimeData?.breakdown_target_type?.radius || 0) /
                            Math.max(1, leadTimeData?.total_notifikasi_terkirim || 1)) *
                            100
                        )}%`,
                      }}
                      className="h-full bg-blue-500 rounded-full"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      Langganan Warga (Follow)
                    </span>
                    <span className="font-bold text-[#184C78]">
                      {(leadTimeData?.breakdown_target_type?.subscription || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{
                        width: `${Math.min(
                          100,
                          ((leadTimeData?.breakdown_target_type?.subscription || 0) /
                            Math.max(1, leadTimeData?.total_notifikasi_terkirim || 1)) *
                            100
                        )}%`,
                      }}
                      className="h-full bg-amber-500 rounded-full"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                      Rute Overlap Harian (&le; 100m)
                    </span>
                    <span className="font-bold text-rose-700">
                      {(leadTimeData?.breakdown_target_type?.route_overlap || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{
                        width: `${Math.min(
                          100,
                          ((leadTimeData?.breakdown_target_type?.route_overlap || 0) /
                            Math.max(1, leadTimeData?.total_notifikasi_terkirim || 1)) *
                            100
                        )}%`,
                      }}
                      className="h-full bg-rose-600 rounded-full"
                    />
                  </div>
                </div>
              </div>

              {/* Priority Badges */}
              <div className="pt-3 border-t border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block mb-2">Tingkat Urgensi Notifikasi:</span>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="text-xs text-slate-500">Normal</div>
                    <div className="text-base font-extrabold text-[#184C78] mt-0.5">
                      {leadTimeData?.breakdown_priority.normal || 0}
                    </div>
                  </div>
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl">
                    <div className="text-xs text-red-600 font-semibold">Tinggi (Overlap)</div>
                    <div className="text-base font-extrabold text-red-700 mt-0.5">
                      {leadTimeData?.breakdown_priority.tinggi || 0}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Tabel Jangkauan Warga per Proyek */}
          <div className="bg-white rounded-2xl border border-[#DCE0E6] shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#DCE0E6] flex items-center justify-between">
              <div>
                <h3 className="font-heading font-bold text-sm sm:text-base text-[#184C78] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#2980B9]" />
                  <span>Daftar Proyek dengan Jangkauan Warga Terbesar</span>
                </h3>
                <p className="text-xs text-[#6C757D]">
                  Monitoring proyek-proyek strategis dengan jangkauan notifikasi peringatan dini tertinggi di Kabupaten Lamongan.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[600px]">
                <thead className="bg-[#F5F7FA] text-[#184C78] font-heading font-bold border-b border-[#DCE0E6]">
                  <tr>
                    <th className="p-3.5">Nama Proyek Konstruksi</th>
                    <th className="p-3.5 text-center">ID Proyek</th>
                    <th className="p-3.5 text-right">Warga Unik Terjangkau</th>
                    <th className="p-3.5 text-center">Status Peringatan Dini</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE0E6]">
                  {(leadTimeData?.warga_terjangkau_per_proyek || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-slate-400">
                        Belum ada data riwayat notifikasi proyek yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    (leadTimeData?.warga_terjangkau_per_proyek || []).slice(0, 10).map((proj, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5 font-bold text-[#184C78]">
                          {proj.nama_proyek}
                        </td>
                        <td className="p-3.5 text-center font-mono text-slate-500">
                          #{proj.proyek_id}
                        </td>
                        <td className="p-3.5 text-right font-extrabold text-emerald-700">
                          {(proj.unique_warga ?? 0).toLocaleString('id-ID')} Warga
                        </td>
                        <td className="p-3.5 text-center">
                          <span className="text-[10px] font-extrabold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full">
                            Aktif Tersebar
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB CONTENT 2: SEBARAN WILAYAH & REKAPITULASI AGREGAT ── */}
      {activeTab === 'sebaran_wilayah' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
              Sebaran wilayah
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
              Distribusi proyek fisik dan status pengerjaan di {wilayahStats.length || 27} kecamatan Kabupaten Lamongan
            </p>
          </div>
          {/* Top Aggregate Visual Chart & Breakdown */}
          <div className="bg-white p-6 rounded-2xl border border-[#DCE0E6] shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DCE0E6] pb-4">
              <div>
                <h3 className="font-heading font-bold text-base text-[#184C78] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#2980B9]" />
                  <span>Rekapitulasi Agregat Proyek per Wilayah Kecamatan (Kabupaten Lamongan)</span>
                </h3>
                <p className="text-xs text-[#6C757D] mt-0.5">
                  Distribusi sebaran proyek fisik, status pengerjaan, dan alokasi dana APBD di 27 kecamatan Kabupaten Lamongan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="flex items-center gap-1 text-[#2980B9] font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2980B9]" /> Berjalan
                </span>
                <span className="flex items-center gap-1 text-[#1A9E6E] font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1A9E6E]" /> Selesai
                </span>
                <span className="flex items-center gap-1 text-[#E74C3C] font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E74C3C]" /> Tertunda
                </span>
                <span className="flex items-center gap-1 text-[#E67E22] font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E67E22]" /> Tinjau Ulang
                </span>
              </div>
            </div>

            {/* Filter and Search Bar for 27 Kecamatan */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-[#F8FAFC] rounded-xl border border-[#DCE0E6]">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#6C757D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari kecamatan (mis. Babat, Lamongan Kota)..."
                  value={searchKecamatan}
                  onChange={(e) => setSearchKecamatan(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#DCE0E6] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#184C78]"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-[#495057] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterHanyaAdaProyek}
                    onChange={(e) => setFilterHanyaAdaProyek(e.target.checked)}
                    className="rounded border-[#DCE0E6] text-[#184C78] focus:ring-0"
                  />
                  <span>
                    Hanya dengan proyek ({wilayahStats.filter((w) => w.total_proyek > 0).length})
                  </span>
                </label>
                <button
                  onClick={fetchLiveStats}
                  title="Segarkan data dari server"
                  className="p-1.5 text-[#184C78] hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStats ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {isLoadingStats ? (
              <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <div className="w-4 h-4 border-2 border-[#184C78] border-t-transparent rounded-full animate-spin" />
                <span>Memuat data agregat 27 kecamatan dari server...</span>
              </div>
            ) : displayedKecamatan.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-[#F8FAFC] rounded-xl border border-dashed border-[#DCE0E6]">
                Tidak ada kecamatan yang cocok dengan kriteria pencarian/filter.
              </div>
            ) : (
              /* Visual Bar Charts per Subdistrict (Real Live API Data) */
              <div className="space-y-4">
                {displayedKecamatan.map((kec) => {
                  const totalProyekKec = kec.total_proyek;
                  const berjalanPct = totalProyekKec > 0 ? ((kec.jumlah_berjalan / totalProyekKec) * 100).toFixed(0) : '0';
                  const selesaiPct = totalProyekKec > 0 ? ((kec.jumlah_selesai / totalProyekKec) * 100).toFixed(0) : '0';
                  const ditangguhkanCount = (kec.jumlah_tertunda || 0) + (kec.jumlah_dalam_peninjauan_ulang || 0);
                  const ditangguhkanPct = totalProyekKec > 0 ? ((ditangguhkanCount / totalProyekKec) * 100).toFixed(0) : '0';
                  const totalAnggaranMiliar = (Number(kec.total_anggaran) / 1000000000).toFixed(2);
                  const penyerapanMiliar = (Number(kec.estimasi_penyerapan_anggaran) / 1000000000).toFixed(2);

                  return (
                    <div key={kec.wilayah_id} className="p-4 bg-[#F8FAFC] rounded-xl border border-[#DCE0E6] space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                        <div>
                          <strong className="text-sm font-bold text-[#184C78]">{kec.nama_wilayah}</strong>
                          {kec.kode_wilayah && (
                            <span className="text-[#6C757D] text-[11px] ml-2 font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                              {kec.kode_wilayah}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 font-semibold text-xs">
                          <span className="text-slate-700">Total: <strong>{totalProyekKec} Proyek</strong></span>
                          <span className="text-[#184C78]">Pagu: <strong>Rp {totalAnggaranMiliar} M</strong></span>
                          <span className="text-emerald-700">Est. Serapan: <strong>Rp {penyerapanMiliar} M</strong></span>
                          <span className="text-amber-700">Avg Progres: <strong>{kec.rata_rata_progres}%</strong></span>
                        </div>
                      </div>

                      {/* Stacked Percentage Bar Chart */}
                      {totalProyekKec > 0 ? (
                        <div className="w-full bg-[#E2E8F0] h-3.5 rounded-full overflow-hidden flex shadow-inner">
                          {kec.jumlah_berjalan > 0 && (
                            <div
                              style={{ width: `${berjalanPct}%` }}
                              className="bg-[#2980B9] h-full transition-all"
                              title={`Berjalan: ${kec.jumlah_berjalan} Proyek (${berjalanPct}%)`}
                            />
                          )}
                          {kec.jumlah_selesai > 0 && (
                            <div
                              style={{ width: `${selesaiPct}%` }}
                              className="bg-[#1A9E6E] h-full transition-all"
                              title={`Selesai: ${kec.jumlah_selesai} Proyek (${selesaiPct}%)`}
                            />
                          )}
                          {ditangguhkanCount > 0 && (
                            <div
                              style={{ width: `${ditangguhkanPct}%` }}
                              className="bg-[#E74C3C] h-full transition-all"
                              title={`Ditangguhkan: ${ditangguhkanCount} Proyek (${ditangguhkanPct}%)`}
                            />
                          )}
                        </div>
                      ) : (
                        <div className="w-full bg-slate-200/60 h-2.5 rounded-full" title="Belum ada proyek" />
                      )}

                      {/* Numeric breakdown badges */}
                      <div className="flex flex-wrap items-center justify-between text-[11px] text-[#6C757D] pt-1 border-t border-slate-200/60 gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <span>Sedang Berjalan: <strong className="text-[#2980B9] font-bold">{kec.jumlah_berjalan}</strong></span>
                          <span>Selesai (FHO): <strong className="text-[#1A9E6E] font-bold">{kec.jumlah_selesai}</strong></span>
                          <span>Ditangguhkan: <strong className={ditangguhkanCount > 0 ? "text-[#E74C3C] font-bold" : "text-slate-500"}>{ditangguhkanCount}</strong></span>
                        </div>
                        <span className="text-[10px] bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-slate-600">
                          ID Wilayah: {kec.wilayah_id}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dynamic Executive Recommendations */}
          <div className="bg-white p-5 rounded-[20px] border border-[rgba(11,18,32,0.08)] space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="font-heading font-extrabold text-base text-[#0B1220]">
                Rekomendasi Kebijakan Pimpinan Daerah Berbasis Data Wilayah
              </h3>
              <span className="text-[11px] font-medium text-[#525C6D] bg-[#EEF2F8] px-2.5 py-0.5 rounded-full">
                Berdasarkan aturan
              </span>
            </div>
            {(() => {
              const withProjects = wilayahStats.filter((w) => w.total_proyek > 0);
              const delayedKec = [...withProjects].sort(
                (a, b) => ((b.jumlah_tertunda || 0) + (b.jumlah_dalam_peninjauan_ulang || 0)) - ((a.jumlah_tertunda || 0) + (a.jumlah_dalam_peninjauan_ulang || 0))
              )[0];
              const topProgressKec = [...withProjects].sort(
                (a, b) => (b.rata_rata_progres || 0) - (a.rata_rata_progres || 0)
              )[0];
              const topBudgetKec = [...withProjects].sort(
                (a, b) => Number(b.total_anggaran) - Number(a.total_anggaran)
              )[0];

              if (withProjects.length === 0) {
                return (
                  <p className="text-xs text-[#6C757D]">
                    Belum ada data proyek per wilayah kecamatan untuk dianalisis.
                  </p>
                );
              }

              const delayedCount = (delayedKec?.jumlah_tertunda || 0) + (delayedKec?.jumlah_dalam_peninjauan_ulang || 0);
              const topBudgetM = (Number(topBudgetKec?.total_anggaran || 0) / 1000000000).toFixed(1);

              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 bg-[#EBF4FB] rounded-xl border border-[#c5def2] text-[#184C78] space-y-1">
                    <div className="font-bold">1. Prioritas Pengawasan ({delayedKec?.nama_wilayah}):</div>
                    <p className="text-[#212529] text-[11px] leading-relaxed">
                      {delayedCount > 0
                        ? `Terdapat ${delayedCount} proyek tertunda/peninjauan ulang dari total ${delayedKec.total_proyek} proyek. Perlu koordinasi percepatan teknis.`
                        : `Seluruh ${delayedKec.total_proyek} proyek aktif di wilayah ini berjalan tanpa status tertunda.`}
                    </p>
                  </div>
                  <div className="p-3.5 bg-[#E6F7F1] rounded-xl border border-[#B7EBD8] text-[#0E6243] space-y-1">
                    <div className="font-bold">2. Capaian Progres Tertinggi ({topProgressKec?.nama_wilayah}):</div>
                    <p className="text-[#212529] text-[11px] leading-relaxed">
                      Rata-rata progres fisik mencapai {topProgressKec?.rata_rata_progres}% dengan {topProgressKec?.jumlah_selesai} dari {topProgressKec?.total_proyek} proyek berstatus selesai.
                    </p>
                  </div>
                  <div className="p-3.5 bg-[#FEF3E7] rounded-xl border border-[#FBD8B3] text-[#9A4C08] space-y-1">
                    <div className="font-bold">3. Fokus Pagu Terbesar ({topBudgetKec?.nama_wilayah}):</div>
                    <p className="text-[#212529] text-[11px] leading-relaxed">
                      Mengelola alokasi anggaran terbesar senilai Rp {topBudgetM} M untuk {topBudgetKec?.total_proyek} proyek pembangunan strategis.
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ── TAB CONTENT 3: SENTIMEN & ASPIRASI AI ── */}
      {activeTab === 'sentimen_ai' && (
        <div className="bg-white rounded-[20px] border border-[rgba(11,18,32,0.08)] p-6 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#184C78]" />
                <h3 className="font-heading font-extrabold text-base text-[#0B1220]">
                  Analisis Aspirasi Publik &amp; Sentimen Partisipasi
                </h3>
              </div>
              <p className="text-[11px] text-[#525C6D] mt-0.5">Disusun AI &amp; agregasi ulasan warga</p>
            </div>
            <span className="text-xs bg-[#EBF4FB] text-[#184C78] font-semibold px-3 py-1 rounded-full tabular-nums">
              Sampel: {sentimentSummary.totalSampel} Ulasan &amp; Aduan Warga
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-[#E6F7F1] rounded-2xl border border-[#B7EBD8] space-y-2">
              <div className="text-xs font-bold text-[#0E6243] flex items-center justify-between">
                <span>Sentimen Positif Warga</span>
                <span className="text-base font-extrabold">{sentimentSummary.positivePct}%</span>
              </div>
              <p className="text-xs text-[#212529] leading-relaxed">
                Tercatat {sentimentSummary.positiveCount} penilaian bintang 4–5 dan laporan pengaduan yang sudah selesai ditindaklanjuti.
              </p>
            </div>

            <div className="p-4 bg-[#FEF3E7] rounded-2xl border border-[#FBD8B3] space-y-2">
              <div className="text-xs font-bold text-[#9A4C08] flex items-center justify-between">
                <span>Proses / Netral</span>
                <span className="text-base font-extrabold">{sentimentSummary.neutralPct}%</span>
              </div>
              <p className="text-xs text-[#212529] leading-relaxed">
                Mencakup {sentimentSummary.neutralCount} ulasan netral (bintang 3) serta aduan warga yang sedang dalam penanganan aktif dinas.
              </p>
            </div>

            <div className="p-4 bg-[#FDEDEC] rounded-2xl border border-[#FADBD8] space-y-2">
              <div className="text-xs font-bold text-[#E74C3C] flex items-center justify-between">
                <span>Butuh Atensi / Negatif</span>
                <span className="text-base font-extrabold">{sentimentSummary.negativePct}%</span>
              </div>
              <p className="text-xs text-[#212529] leading-relaxed">
                Tercatat {sentimentSummary.negativeCount} ulasan skor 1–2 dan aduan berstatus menunggu tanggapan yang perlu segera ditindaklanjuti.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB CONTENT: PERSETUJUAN (B: APBD & A: REVISI JADWAL) ── */}
      {activeTab === 'persetujuan' && (
        <PimpinanApprovalPanel onPendingCountChange={setPendingApprovalCount} />
      )}

      {/* ── TAB CONTENT: EVALUASI CACAT (FHO) — REVIEW SEBELUM/SESUDAH ── */}
      {activeTab === 'evaluasi' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
            <h3 className="text-base sm:text-lg font-bold text-[#0F2A47]">
              Evaluasi Cacat &amp; Bukti Perbaikan (FHO)
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Tinjau foto sebelum dan sesudah perbaikan beserta konfirmasi warga pelapor sebelum menutup atau mengembalikan laporan.
            </p>
          </div>
          {liveEvaluations.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Belum ada laporan evaluasi cacat (FHO).
            </div>
          ) : (
            <div className="space-y-3">
              {liveEvaluations.map((ev) => (
                <article key={`pim-fho-${ev.id}`} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0F2A47]">
                        {ev.nama_proyek || `Proyek #${ev.proyek_id}`}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ev.kategori_masalah} · Pelapor: {ev.pelapor?.nama || 'Warga'}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 capitalize">
                      {(ev.status || '').replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700">{ev.deskripsi}</p>
                  <FhoWorkflowPanel
                    evaluasiId={ev.id}
                    status={ev.status}
                    role="pimpinan_instansi"
                    onUpdated={() => fetchLiveStats()}
                  />
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB CONTENT: PEMANTAUAN BUKTI VISION AI ── */}
      {activeTab === 'vision_monitoring' && (
        <VisionMonitoring />
      )}

      {/* ── TAB CONTENT 4: PUSAT LAPORAN EKSEKUTIF PER PROYEK ── */}
      {activeTab === 'laporan_eksekutif' && (() => {
        const getStatusKey = (p: ProyekItem): 'terlambat' | 'berisiko' | 'sesuai' => {
          if (p.status_keterlambatan === 'terlambat') return 'terlambat';
          if (p.status_keterlambatan === 'berisiko') return 'berisiko';
          return 'sesuai';
        };

        const filteredLaporanProjects = projects.filter((p) => {
          if (laporanStatusFilter !== 'semua' && getStatusKey(p) !== laporanStatusFilter) {
            return false;
          }
          if (!laporanSearch.trim()) return true;
          const q = laporanSearch.toLowerCase();
          return (
            (p.nama_proyek || '').toLowerCase().includes(q) ||
            (p.nama_dinas || '').toLowerCase().includes(q) ||
            (p.nama_wilayah || '').toLowerCase().includes(q) ||
            (p.kode_proyek || '').toLowerCase().includes(q)
          );
        });

        const fmtDateShort = (iso?: string | null) => {
          if (!iso) return '-';
          const d = new Date(iso);
          if (Number.isNaN(d.getTime())) return iso;
          return d.toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });
        };

        const shortenOpd = (raw?: string | null) =>
          (raw || 'OPD')
            .replace(/\s*Kabupaten\s+Lamongan\s*/gi, '')
            .replace(/Dinas Pekerjaan Umum Bina Marga/gi, 'Dinas PU Bina Marga')
            .trim();

        const fmtRp = (n?: number | null) => {
          const v = Number(n || 0);
          if (v >= 1_000_000_000) return `Rp ${(v / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
          if (v >= 1_000_000) return `Rp ${(v / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
          return `Rp ${v.toLocaleString('id-ID')}`;
        };

        const downloadProjectCsv = (p: ProyekItem) => {
          const headers = ['Kode', 'Nama Proyek', 'OPD', 'Wilayah', 'Status', 'Progres (%)', 'Anggaran (Rp)', 'Mulai', 'Target Selesai'];
          const row = [
            p.kode_proyek || `PRJ-${p.id}`,
            `"${(p.nama_proyek || '').replace(/"/g, '""')}"`,
            `"${(p.nama_dinas || '').replace(/"/g, '""')}"`,
            `"${(p.nama_wilayah || '').replace(/"/g, '""')}"`,
            p.status,
            p.progres_persen ?? 0,
            p.anggaran ?? 0,
            p.tanggal_mulai || '',
            p.estimasi_selesai || '',
          ];
          const csv = `${headers.join(',')}\n${row.join(',')}`;
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Laporan_${(p.kode_proyek || `PRJ-${p.id}`).replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        };

        const printProjectReport = (p: ProyekItem) => {
          const win = window.open('', '_blank', 'width=860,height=680');
          if (!win) return;
          win.document.write(`<!doctype html><html><head><title>Laporan Proyek - ${p.nama_proyek}</title>
            <style>body{font-family:Arial,sans-serif;padding:32px;color:#0f172a}h1{font-size:20px;margin:0 0 4px}
            .meta{color:#475569;font-size:12px;margin-bottom:20px}table{width:100%;border-collapse:collapse;font-size:13px}
            td{padding:10px 12px;border:1px solid #e2e8f0}td.k{background:#f8fafc;font-weight:bold;width:36%}</style></head>
            <body><h1>${p.nama_proyek}</h1><div class="meta">Laporan Eksekutif CivicTrack Kabupaten Lamongan · ${new Date().toLocaleDateString('id-ID')}</div>
            <table>
              <tr><td class="k">Kode Proyek</td><td>${p.kode_proyek || `PRJ-${p.id}`}</td></tr>
              <tr><td class="k">Dinas / OPD</td><td>${p.nama_dinas || '-'}</td></tr>
              <tr><td class="k">Wilayah Kecamatan</td><td>${p.nama_wilayah || '-'}</td></tr>
              <tr><td class="k">Status</td><td>${p.status}</td></tr>
              <tr><td class="k">Progres Fisik</td><td>${p.progres_persen ?? 0}%</td></tr>
              <tr><td class="k">Pagu Anggaran</td><td>${fmtRp(p.anggaran)}</td></tr>
              <tr><td class="k">Tanggal Mulai</td><td>${p.tanggal_mulai || '-'}</td></tr>
              <tr><td class="k">Target Selesai</td><td>${p.estimasi_selesai || '-'}</td></tr>
              <tr><td class="k">Deskripsi</td><td>${p.deskripsi || '-'}</td></tr>
            </table>
            <script>window.onload=()=>window.print();</script></body></html>`);
          win.document.close();
        };

        return (
          <div className="space-y-5">
            {/* Solid Navy Header Banner */}
            <div className="bg-[#0E3A5D] rounded-2xl px-6 py-5 sm:px-8 sm:py-6 text-white relative overflow-hidden">
              <svg
                aria-hidden="true"
                viewBox="0 0 420 140"
                fill="none"
                className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-15"
              >
                <path d="M90 -20 C 120 60, 210 100, 440 72" stroke="white" strokeWidth="1.5" />
                <path d="M135 -20 C 165 70, 250 115, 440 98" stroke="white" strokeWidth="1.5" />
                <path d="M180 -20 C 210 80, 290 130, 440 124" stroke="white" strokeWidth="1.5" />
              </svg>

              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-heading text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">
                    Laporan eksekutif
                  </h3>
                  <p className="text-white/80 text-xs sm:text-sm mt-1 tabular-nums">
                    {projects.length} proyek siap diunduh dan dicetak per proyek
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/15 border border-white/25 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Semua CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPDF}
                    className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-100 text-[#0E3A5D] text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Cetak semua PDF
                  </button>
                </div>
              </div>
            </div>

            {/* White Tabbed Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              {/* Top filter tabs + search bar */}
              <div className="px-4 sm:px-6 pt-2 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'semua', label: 'Semua' },
                      { id: 'terlambat', label: 'Terlambat' },
                      { id: 'berisiko', label: 'Berisiko' },
                      { id: 'sesuai', label: 'Sesuai jadwal' },
                    ] as const
                  ).map((tab) => {
                    const isActive = laporanStatusFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setLaporanStatusFilter(tab.id)}
                        className={`min-h-[44px] px-3.5 text-xs sm:text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[#0E3A5D] text-[#0E3A5D]'
                            : 'border-transparent text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="pb-2 sm:pb-0 sm:py-2 w-full sm:w-64">
                  <input
                    type="text"
                    value={laporanSearch}
                    onChange={(e) => setLaporanSearch(e.target.value)}
                    placeholder="Cari nama proyek, OPD, wilayah"
                    className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E3A5D]"
                  />
                </div>
              </div>

              {filteredLaporanProjects.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Tidak ada proyek yang cocok dengan filter atau pencarian Anda.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[820px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                        <th className="py-3 pl-6 pr-3 font-medium">Proyek</th>
                        <th className="py-3 px-3 font-medium">Status</th>
                        <th className="py-3 px-3 font-medium">Realisasi fisik</th>
                        <th className="py-3 px-3 font-medium text-right">Pagu</th>
                        <th className="py-3 px-3 font-medium">Target selesai</th>
                        <th className="py-3 pl-3 pr-6 font-medium text-right">Unduh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLaporanProjects.map((proj) => {
                        const pct = Math.max(0, Math.min(100, Number(proj.progres_persen) || 0));
                        const isLate = proj.status_keterlambatan === 'terlambat';
                        const isRisk = proj.status_keterlambatan === 'berisiko';
                        const isDone = proj.status === 'selesai' || pct >= 100;
                        const statusText = isDone
                          ? 'Selesai'
                          : isLate
                            ? 'Terlambat'
                            : isRisk
                              ? 'Berisiko'
                              : 'Sesuai jadwal';
                        const statusCls = isDone
                          ? 'text-[#0D7A5F]'
                          : isLate
                            ? 'text-[#B91C1C]'
                            : isRisk
                              ? 'text-[#92400E]'
                              : 'text-[#0E3A5D]';
                        const barCls = isDone
                          ? 'bg-[#0D7A5F]'
                          : isLate
                            ? 'bg-[#B91C1C]'
                            : isRisk
                              ? 'bg-[#9A5B13]'
                              : 'bg-[#0E3A5D]';

                        return (
                          <tr key={`lap-${proj.id}`} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 pl-6 pr-3 max-w-[340px]">
                              <div className="font-bold text-xs sm:text-[13px] text-slate-900 leading-snug">
                                {proj.nama_proyek}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                {proj.kode_proyek || `PRJ-LMG-${String(proj.id).padStart(3, '0')}`} · {shortenOpd(proj.nama_dinas)}
                              </div>
                            </td>
                            <td className={`py-3.5 px-3 font-semibold whitespace-nowrap ${statusCls}`}>
                              {statusText}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-3 min-w-[150px]">
                                <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${barCls}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-bold text-slate-900 tabular-nums w-9 text-right">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 text-right font-medium text-slate-800 whitespace-nowrap tabular-nums">
                              {fmtRp(proj.anggaran)}
                            </td>
                            <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap tabular-nums">
                              {fmtDateShort(proj.estimasi_selesai)}
                            </td>
                            <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => downloadProjectCsv(proj)}
                                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer transition-colors"
                                >
                                  CSV
                                </button>
                                <button
                                  type="button"
                                  onClick={() => printProjectReport(proj)}
                                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer transition-colors"
                                >
                                  PDF
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="px-6 py-3 border-t border-slate-100 text-center text-[11px] text-slate-400 tabular-nums">
                Menampilkan {filteredLaporanProjects.length} dari {projects.length} proyek
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
