import React, { useState, useEffect, useMemo } from 'react';
import { getJakartaYear } from '../../utils/dateFormat';
import {
  CheckCircle2,
  X,
  ChevronDown,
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

  // State modal "Kirim teguran ke PJ" dari panel Proyek yang perlu perhatian
  const [teguranTarget, setTeguranTarget] = useState<{
    proyekId: number;
    title: string;
    dinas: string;
    tone: 'late' | 'risk';
    aktual: number | null;
    rencana: number | null;
    selisih: number | null;
  } | null>(null);
  const [teguranJenis, setTeguranJenis] = useState<'teguran_tertulis' | 'teguran_lisan' | 'lainnya'>('teguran_tertulis');
  const [teguranTenggat, setTeguranTenggat] = useState<string>('');
  const [teguranCatatan, setTeguranCatatan] = useState<string>('');
  const [isSubmittingTeguran, setIsSubmittingTeguran] = useState<boolean>(false);
  const [teguranError, setTeguranError] = useState<string | null>(null);
  const [teguranSentIds, setTeguranSentIds] = useState<number[]>([]);
  const [teguranToast, setTeguranToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openTeguranModal = (row: any, tone: 'late' | 'risk', proyekId: number) => {
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 7);
    const isoDate = defaultDate.toISOString().split('T')[0];
    const isLateTone = tone === 'late';
    const gapText =
      row.aktual !== null && row.rencana !== null && row.selisih !== null
        ? ` (aktual ${String(row.aktual).replace('.', ',')}% vs rencana ${String(row.rencana).replace('.', ',')}%, selisih -${String(row.selisih).replace('.', ',')}%)`
        : '';
    setTeguranTarget({
      proyekId,
      title: row.cleanTitle,
      dinas: row.shortDinas || 'OPD Penanggung Jawab',
      tone,
      aktual: row.aktual,
      rencana: row.rencana,
      selisih: row.selisih,
    });
    setTeguranJenis(isLateTone ? 'teguran_tertulis' : 'teguran_lisan');
    setTeguranTenggat(isoDate);
    setTeguranCatatan(
      isLateTone
        ? `Mohon segera lakukan audit jadwal lapangan dan percepatan pelaksanaan pada proyek "${row.cleanTitle}"${gapText}. Sampaikan rencana tindak lanjut paling lambat sesuai tenggat.`
        : `Mohon tingkatkan pengawasan mingguan pada proyek "${row.cleanTitle}"${gapText} agar selisih progres tidak semakin melebar.`
    );
    setTeguranError(null);
  };

  const closeTeguranModal = () => {
    if (isSubmittingTeguran) return;
    setTeguranTarget(null);
    setTeguranError(null);
  };

  const handleSubmitTeguran = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teguranTarget) return;
    const trimmed = teguranCatatan.trim();
    if (trimmed.length < 5) {
      setTeguranError('Catatan teguran minimal 5 karakter.');
      return;
    }
    setIsSubmittingTeguran(true);
    setTeguranError(null);
    try {
      await apiService.createEscalation(teguranTarget.proyekId, {
        jenis: teguranJenis,
        catatan: trimmed,
        tenggat_respon: teguranTenggat || null,
      });
      setTeguranSentIds((prev) =>
        prev.includes(teguranTarget.proyekId) ? prev : [...prev, teguranTarget.proyekId]
      );
      setTeguranToast({
        type: 'success',
        text: `Teguran untuk "${teguranTarget.title}" berhasil dikirim ke PJ.`,
      });
      setTeguranTarget(null);
      window.setTimeout(() => {
        setTeguranToast((curr) => (curr?.type === 'success' ? null : curr));
      }, 3500);
    } catch (err: any) {
      setTeguranError(err?.message || 'Gagal mengirim teguran ke PJ.');
    } finally {
      setIsSubmittingTeguran(false);
    }
  };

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

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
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
                className="col-span-2 sm:col-span-1 min-h-[44px] px-5 rounded-xl bg-white hover:bg-slate-100 text-[#0E3A5D] font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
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
              <div className="bg-slate-200 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden">
                {/* 1. Total pagu daerah */}
                <div className="bg-white p-5 sm:p-6 min-w-0 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-600">Total pagu daerah</p>
                    <p className="font-heading text-xl sm:text-[26px] font-extrabold text-[#0B1220] mt-1 tabular-nums leading-tight break-words">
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
                <div className="bg-white p-5 sm:p-6 min-w-0 flex flex-col justify-between">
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
                <div className="bg-white p-5 sm:p-6 min-w-0 flex flex-col justify-between">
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
                <div className="bg-white p-5 sm:p-6 min-w-0 flex flex-col justify-between">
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

            const resolveAlertProjectId = (row: any): number | null => {
              const rawId = String(row.id ?? '');
              const projMatch = rawId.match(/^proj-(\d+)$/);
              if (projMatch) return Number(projMatch[1]);
              const evalMatch = rawId.match(/^eval-(\d+)$/);
              if (evalMatch) {
                const ev = liveEvaluations.find((e) => e.id === Number(evalMatch[1]));
                if (ev?.proyek_id) return ev.proyek_id;
              }
              const byTitle = projects.find(
                (p) => p.nama_proyek.trim().toLowerCase() === String(row.cleanTitle || '').trim().toLowerCase()
              );
              return byTitle ? byTitle.id : null;
            };

            const renderGroup = (
              rows: any[],
              tone: 'late' | 'risk',
              heading: string,
              actionText: string
            ) => {
              if (rows.length === 0) return null;
              const isLateTone = tone === 'late';
              const headerTextColor = isLateTone ? 'text-[#991B1B]' : 'text-[#8A5311]';
              const gapColor = isLateTone ? 'text-[#8B231E]' : 'text-[#8A5311]';
              const gapBarColor = isLateTone ? 'bg-[#9E2A25]' : 'bg-[#9A5B13]';
              return (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-3 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={`font-bold ${headerTextColor}`}>
                      {rows.length} {heading.toLowerCase()}
                    </span>
                    <span className="text-slate-500">
                      {actionText}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {rows.map((row: any) => {
                      const hasBar = row.aktual !== null && row.rencana !== null;
                      const aktualClamped = hasBar ? Math.max(0, Math.min(100, row.aktual)) : 0;
                      const rencanaClamped = hasBar ? Math.max(aktualClamped, Math.min(100, row.rencana)) : 0;
                      const gapBarWidth = hasBar ? Math.max(0, rencanaClamped - aktualClamped) : 0;
                      const proyekId = resolveAlertProjectId(row);
                      const alreadySent = proyekId !== null && teguranSentIds.includes(proyekId);
                      return (
                        <div
                          key={row.id}
                          className="px-5 py-4 grid grid-cols-1 md:grid-cols-[88px_minmax(0,1.4fr)_minmax(0,1fr)_172px] gap-3.5 md:gap-5 items-center"
                        >
                          {/* Gap percentage on the left */}
                          <div className={`font-heading text-xl sm:text-[22px] font-extrabold tabular-nums leading-none ${gapColor}`}>
                            {row.selisih !== null ? `-${formatIdPct(row.selisih)}%` : `${row.skor_urgensi}/5`}
                          </div>

                          {/* Project title & OPD */}
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                              {row.cleanTitle}
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {row.shortDinas}, urgensi {row.skor_urgensi}/5
                            </p>
                          </div>

                          {/* Dual-segment progress bar (navy actual + colored gap) */}
                          {hasBar ? (
                            <div className="min-w-0">
                              <div className="h-2 rounded-full bg-slate-100 flex overflow-hidden">
                                <div
                                  className="h-full bg-[#0F2A42]"
                                  style={{ width: `${aktualClamped}%` }}
                                />
                                {gapBarWidth > 0 && (
                                  <div
                                    className={`h-full ${gapBarColor}`}
                                    style={{ width: `${gapBarWidth}%` }}
                                  />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                                Aktual <strong className="text-slate-900">{formatIdPct(row.aktual)}%</strong> dari rencana{' '}
                                <strong className="text-slate-700">{formatIdPct(row.rencana)}%</strong>
                              </p>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-600 leading-relaxed">{row.deskripsi}</p>
                          )}

                          {/* Action button */}
                          {proyekId !== null && (
                            <div className="flex md:justify-end">
                              <button
                                type="button"
                                onClick={() => openTeguranModal(row, tone, proyekId)}
                                className={`min-h-[40px] w-full md:w-[168px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${alreadySent
                                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : isLateTone
                                    ? 'bg-[#9E2A25] hover:bg-[#82221E] text-white border border-transparent'
                                    : 'bg-white hover:bg-amber-50 text-[#8A5311] border border-[#C7A06E]'
                                  }`}
                              >
                                {alreadySent
                                  ? isLateTone
                                    ? 'Teguran terkirim'
                                    : 'Pengawasan dijadwalkan'
                                  : isLateTone
                                    ? 'Kirim teguran'
                                    : 'Jadwalkan pengawasan'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            };

            return (
              <section aria-label="Proyek yang perlu perhatian" className="space-y-3.5">
                <div>
                  <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                    Proyek yang perlu perhatian
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
                    {alertsList.length} dari {projects.length} proyek. Bagian bar berwarna adalah selisih dari rencana.
                  </p>
                </div>

                {alertsList.length === 0 ? (
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Seluruh proyek berjalan sesuai rencana tanpa peringatan keterlambatan atau evaluasi kritis.</span>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {renderGroup(
                      lateRows,
                      'late',
                      'Terlambat',
                      'Terbitkan teguran dan audit jadwal lapangan'
                    )}
                    {renderGroup(
                      riskRows,
                      'risk',
                      'Berisiko',
                      'Tingkatkan pengawasan mingguan'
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
            <div className="border-b border-slate-200 flex flex-nowrap sm:flex-wrap gap-1 overflow-x-auto overflow-y-hidden scrollbar-none">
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
                    className={`shrink-0 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${isActive
                      ? 'border-[#0D3050] text-[#0D3050]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                      }`}
                  >
                    {tab.label}
                    {typeof tab.badge === 'number' && tab.badge > 0 && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${isActive ? 'bg-[#0D3050] text-white' : 'bg-amber-100 text-amber-800'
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
            <div className="border-b border-slate-200 flex flex-nowrap sm:flex-wrap gap-1 overflow-x-auto overflow-y-hidden scrollbar-none">
              {([
                { id: 'vision_monitoring', label: 'Pemantauan Vision AI' },
                { id: 'lead_time', label: 'Lead time' },
                { id: 'sentimen_ai', label: 'Analisis aspirasi' },
                { id: 'evaluasi', label: 'Evaluasi cacat (FHO)' },
              ]).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onSelectSection(tab.id)}
                    className={`shrink-0 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${isActive
                      ? 'border-[#184C78] text-[#184C78]'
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

              {/* Clean OPD Table Card (Responsive Cards on Mobile, Table on Desktop) */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="md:overflow-x-auto">
                  <table className="block md:table w-full text-left text-xs md:min-w-[760px]">
                    <thead className="hidden md:table-header-group">
                      <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                        <th className="py-3 pl-6 pr-3 font-medium">Dinas</th>
                        <th className="py-3 px-3 font-medium whitespace-nowrap">Proyek</th>
                        <th className="py-3 px-3 font-medium min-w-[180px]">Serapan anggaran</th>
                        <th className="py-3 px-3 font-medium whitespace-nowrap">Aduan selesai</th>
                        <th className="py-3 px-3 font-medium whitespace-nowrap">Rating warga</th>
                        <th className="py-3 pl-3 pr-6 font-medium text-right whitespace-nowrap">Skor / 100</th>
                      </tr>
                    </thead>
                    <tbody className="block md:table-row-group divide-y divide-slate-100">
                      {dinasList.length === 0 ? (
                        <tr className="block md:table-row">
                          <td colSpan={6} className="block md:table-cell p-8 text-center text-sm text-slate-500">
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
                          <tr key={dinas.id} className="block md:table-row p-4 md:p-0 space-y-2 md:space-y-0 hover:bg-slate-50/70 transition-colors">
                            <td className="block md:table-cell py-0 md:py-4 pl-0 md:pl-6 pr-0 md:pr-3 font-bold text-xs sm:text-[13px] text-slate-900 md:max-w-[300px] leading-snug">
                              {cleanDinasName}
                            </td>
                            <td className="flex items-center justify-between gap-2 md:table-cell py-0 md:py-4 px-0 md:px-3 text-slate-600 whitespace-nowrap tabular-nums">
                              <span className="md:hidden text-[11px] font-medium text-slate-400">Proyek</span>
                              <span>{dinas.total_proyek} · {dinas.proyek_selesai} selesai</span>
                            </td>
                            <td className="block md:table-cell py-0 md:py-4 px-0 md:px-3 md:w-52">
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
                            <td className="flex items-center justify-between gap-2 md:table-cell py-0 md:py-4 px-0 md:px-3 text-slate-700 whitespace-nowrap tabular-nums">
                              <span className="md:hidden text-[11px] font-medium text-slate-400">Aduan selesai</span>
                              <span>
                                {dinas.aduan_total > 0
                                  ? `${dinas.aduan_selesai} dari ${dinas.aduan_total}`
                                  : 'Belum ada'}
                              </span>
                            </td>
                            <td className="flex items-center justify-between gap-2 md:table-cell py-0 md:py-4 px-0 md:px-3 text-slate-700 whitespace-nowrap tabular-nums">
                              <span className="md:hidden text-[11px] font-medium text-slate-400">Rating warga</span>
                              <span>
                                {dinas.rata_rata_rating > 0
                                  ? dinas.rata_rata_rating.toFixed(2).replace('.', ',')
                                  : 'Belum ada'}
                              </span>
                            </td>
                            <td
                              data-label="Skor / 100"
                              className={`flex items-center justify-between gap-2 md:table-cell py-0 md:py-4 pl-0 md:pl-3 pr-0 md:pr-6 md:text-right font-heading text-base md:text-lg font-extrabold whitespace-nowrap tabular-nums before:content-[attr(data-label)] md:before:content-none before:text-[11px] before:font-sans before:font-medium before:text-slate-400 ${skorColor}`}
                            >
                              <span>{skorStr}</span>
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

          {/* ── TAB CONTENT: LEAD TIME PERINGATAN DINI ── */}
          {activeTab === 'lead_time' && (() => {
            const avgLeadTime = leadTimeData?.avg_lead_time_hari ?? 0;
            const isBelowTarget = avgLeadTime < 14;
            const formatSignedDays = (val: number) => {
              const absFormatted = Math.abs(val).toFixed(1).replace('.', ',');
              if (val < 0) return `−${absFormatted} hari`;
              if (val > 0) return `${absFormatted} hari`;
              return `0,0 hari`;
            };
            const formatDeviationDays = (val: number) => {
              const absFormatted = Math.abs(val).toFixed(1).replace('.', ',');
              if (val > 0) return `+${absFormatted} hari`;
              if (val < 0) return `−${absFormatted} hari`;
              return `0,0 hari`;
            };
            const deviasiHari = leadTimeData?.tingkat_akurasi_jadwal_hari ?? 0;
            const deviasiLabel = leadTimeData?.akurasi_status
              ? `${leadTimeData.akurasi_status.split('(')[0].trim()}, dibanding target SiRUP`
              : deviasiHari > 14
                ? 'Tinggi, dibanding target SiRUP'
                : deviasiHari > 3
                  ? 'Moderat, dibanding target SiRUP'
                  : 'Optimal, dibanding target SiRUP';
            const trendRows = leadTimeData?.tren_lead_time_per_bulan || [];
            const topProjects = leadTimeData?.warga_terjangkau_per_proyek || [];

            return (
              <div className="space-y-4 animate-fade-in">
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                      Lead time peringatan dini
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Seberapa awal warga tahu rencana pekerjaan jalan
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchLiveStats}
                    disabled={isLoadingStats}
                    className="min-h-[40px] px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 rounded-lg border border-slate-300 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isLoadingStats ? 'Menyinkronkan...' : 'Sinkronkan data'}
                  </button>
                </div>

                {/* Dark Navy Highlight Banner */}
                <div className="bg-[#0F2A42] text-white rounded-2xl px-6 py-6 sm:px-8 sm:py-7 grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
                  <div>
                    <div className="text-[11px] font-medium text-white/70">
                      Rata-rata lead time
                    </div>
                    <div className="font-heading text-3xl sm:text-4xl font-extrabold mt-1 tabular-nums tracking-tight">
                      {formatSignedDays(avgLeadTime)}
                    </div>
                  </div>
                  <div className="md:border-l md:border-white/15 md:pl-8">
                    <div className={`text-sm font-bold ${isBelowTarget ? 'text-amber-400' : 'text-emerald-300'}`}>
                      {isBelowTarget ? 'Di bawah target minimal 14 hari' : 'Memenuhi target minimal 14 hari'}
                    </div>
                    <p className="text-xs text-white/75 mt-1 leading-relaxed">
                      {avgLeadTime < 0
                        ? 'Nilai minus berarti proyek baru diinput setelah tanggal rencana mulai, sehingga peringatannya terlambat.'
                        : isBelowTarget
                          ? 'Waktu pemberitahuan awal masih kurang dari 14 hari sebelum tanggal rencana mulai.'
                          : 'Warga menerima pemberitahuan rencana pekerjaan jalan setidaknya 14 hari sebelum tanggal mulai.'}
                    </p>
                  </div>
                </div>

                {/* Unified 3-Column KPI Strip */}
                <div className="bg-white rounded-2xl border border-slate-200/90 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-hidden">
                  <div className="px-6 py-5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Warga terjangkau
                    </div>
                    <div className="font-heading text-2xl sm:text-[26px] font-extrabold text-slate-900 mt-1 tabular-nums leading-tight">
                      {(leadTimeData?.total_unique_warga_terjangkau || 0).toLocaleString('id-ID')}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Akun unik penerima notifikasi
                    </div>
                  </div>

                  <div className="px-6 py-5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Deviasi jadwal dinas
                    </div>
                    <div className="font-heading text-2xl sm:text-[26px] font-extrabold text-slate-900 mt-1 tabular-nums leading-tight">
                      {formatDeviationDays(deviasiHari)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {deviasiLabel}
                    </div>
                  </div>

                  <div className="px-6 py-5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Prioritas tinggi
                    </div>
                    <div className="font-heading text-2xl sm:text-[26px] font-extrabold text-slate-900 mt-1 tabular-nums leading-tight">
                      {(leadTimeData?.breakdown_priority?.tinggi || 0).toLocaleString('id-ID')}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Rute harian dalam 100 m dari proyek
                    </div>
                  </div>
                </div>

                {/* Middle Row: Tren per bulan & Notifikasi per metode */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
                  {/* Tren per bulan */}
                  <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 flex flex-col">
                    <h4 className="font-heading font-bold text-sm text-slate-900 pb-3 border-b border-slate-100">
                      Tren per bulan
                    </h4>
                    {trendRows.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center py-6 text-xs text-slate-500">
                        Belum ada data tren bulanan yang tercatat.
                      </div>
                    ) : (
                      <>
                        <div className="divide-y divide-slate-100 flex-1">
                          {trendRows.map((t, idx) => (
                            <div
                              key={idx}
                              className="py-3.5 flex items-center justify-between gap-4"
                              title={`${t.bulan}: ${t.jumlah_proyek} proyek`}
                            >
                              <span className="text-xs sm:text-sm text-slate-700">
                                {t.bulan}
                              </span>
                              <span className="font-heading text-base sm:text-lg font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                                {formatSignedDays(t.avg_lead_time_hari)}
                              </span>
                            </div>
                          ))}
                        </div>
                        {trendRows.length === 1 && (
                          <p className="text-[11px] text-slate-500 pt-3 border-t border-slate-100">
                            Baru ada satu bulan data, jadi tren belum terlihat.
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {/* Notifikasi per metode */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
                    <h4 className="font-heading font-bold text-sm text-slate-900 pb-3 border-b border-slate-100">
                      Notifikasi per metode
                    </h4>
                    <div className="divide-y divide-slate-100">
                      <div className="py-3 flex items-center justify-between gap-3">
                        <span className="text-xs sm:text-[13px] text-slate-700">Radius pemukiman</span>
                        <span className="font-bold text-sm text-slate-900 tabular-nums">
                          {(leadTimeData?.breakdown_target_type?.radius || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="py-3 flex items-center justify-between gap-3">
                        <span className="text-xs sm:text-[13px] text-slate-700">Warga yang mengikuti</span>
                        <span className="font-bold text-sm text-slate-900 tabular-nums">
                          {(leadTimeData?.breakdown_target_type?.subscription || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="py-3 flex items-center justify-between gap-3">
                        <span className="text-xs sm:text-[13px] text-slate-700">Rute harian beririsan</span>
                        <span className="font-bold text-sm text-slate-900 tabular-nums">
                          {(leadTimeData?.breakdown_target_type?.route_overlap || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Card: Proyek dengan jangkauan terbesar */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
                  <h4 className="font-heading font-bold text-sm text-slate-900 mb-3">
                    Proyek dengan jangkauan terbesar
                  </h4>
                  {topProjects.length === 0 ? (
                    <div className="bg-slate-50 rounded-xl px-4 py-6 text-center text-xs text-slate-500">
                      Belum ada notifikasi terkirim. Proyek akan muncul di sini setelah warga menerima peringatan pertama.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-[11px] text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 pr-4 font-medium">Proyek</th>
                            <th className="py-2.5 pl-4 font-medium text-right whitespace-nowrap">Warga terjangkau</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {topProjects.slice(0, 10).map((proj, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 pr-4 font-semibold text-slate-900">
                                {proj.nama_proyek}
                              </td>
                              <td className="py-3 pl-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                                {(proj.unique_warga ?? 0).toLocaleString('id-ID')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── TAB CONTENT 2: SEBARAN WILAYAH & REKAPITULASI AGREGAT ── */}
          {activeTab === 'sebaran_wilayah' && (() => {
            const withProjects = wilayahStats.filter((w) => w.total_proyek > 0);
            const topBudgetKec = [...withProjects].sort((a, b) => Number(b.total_anggaran) - Number(a.total_anggaran))[0];
            const topProgressKec = [...withProjects].sort((a, b) => (b.rata_rata_progres || 0) - (a.rata_rata_progres || 0))[0];
            const delayedKec = [...withProjects].sort(
              (a, b) =>
                ((b.jumlah_tertunda || 0) + (b.jumlah_dalam_peninjauan_ulang || 0)) -
                ((a.jumlah_tertunda || 0) + (a.jumlah_dalam_peninjauan_ulang || 0))
            )[0];
            const delayedCount = delayedKec
              ? (delayedKec.jumlah_tertunda || 0) + (delayedKec.jumlah_dalam_peninjauan_ulang || 0)
              : 0;
            const fmtM = (val?: number | string | null, digits = 2) =>
              `Rp ${(Number(val || 0) / 1_000_000_000).toFixed(digits).replace('.', ',')} M`;
            const cleanKecName = (raw?: string) => (raw || '').replace(/^Kecamatan\s+/i, '').trim() || '-';

            return (
              <div className="space-y-4">
                {/* Top Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                      Sebaran wilayah
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      Proyek fisik APBD di Kabupaten Lamongan
                    </p>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 tabular-nums">
                    <strong className="text-slate-900">{withProjects.length}</strong> dari {wilayahStats.length || 27} kecamatan memiliki proyek
                  </p>
                </div>

                {/* Dark Navy 3-Column Highlight Banner */}
                {withProjects.length > 0 && (
                  <div className="bg-[#0F2A42] rounded-2xl text-white grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/15 overflow-hidden">
                    <div className="px-6 py-5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] text-white/70 font-medium">Pagu terbesar</div>
                        <div className="font-heading text-base font-extrabold mt-1 truncate">
                          {cleanKecName(topBudgetKec?.nama_wilayah)}
                        </div>
                        <div className="text-[11px] text-white/65 mt-0.5 tabular-nums">
                          {topBudgetKec?.total_proyek || 0} proyek pembangunan strategis
                        </div>
                      </div>
                      <div className="font-heading text-lg font-extrabold whitespace-nowrap tabular-nums">
                        {fmtM(topBudgetKec?.total_anggaran, 1)}
                      </div>
                    </div>

                    <div className="px-6 py-5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] text-white/70 font-medium">Progres tertinggi</div>
                        <div className="font-heading text-base font-extrabold mt-1 truncate">
                          {cleanKecName(topProgressKec?.nama_wilayah)}
                        </div>
                        <div className="text-[11px] text-white/65 mt-0.5 tabular-nums">
                          {topProgressKec?.jumlah_selesai || 0} dari {topProgressKec?.total_proyek || 0} proyek selesai
                        </div>
                      </div>
                      <div className="font-heading text-lg font-extrabold whitespace-nowrap tabular-nums">
                        {Math.round(Number(topProgressKec?.rata_rata_progres || 0))}%
                      </div>
                    </div>

                    <div className="px-6 py-5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] text-white/70 font-medium">Prioritas pengawasan</div>
                        <div className="font-heading text-base font-extrabold mt-1 truncate">
                          {cleanKecName(delayedKec?.nama_wilayah)}
                        </div>
                        <div className="text-[11px] text-white/65 mt-0.5 tabular-nums">
                          {delayedCount > 0
                            ? `${delayedCount} proyek tertunda dari ${delayedKec?.total_proyek || 0}`
                            : `${delayedKec?.total_proyek || 0} proyek aktif, tidak tertunda`}
                        </div>
                      </div>
                      <div className="font-heading text-lg font-extrabold whitespace-nowrap tabular-nums">
                        {Math.round(Number(delayedKec?.rata_rata_progres || 0))}%
                      </div>
                    </div>
                  </div>
                )}

                {/* Clean Search + Checkbox Filter Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="w-full sm:w-72">
                    <input
                      type="text"
                      placeholder="Cari kecamatan"
                      value={searchKecamatan}
                      onChange={(e) => setSearchKecamatan(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E3A5D]"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={filterHanyaAdaProyek}
                      onChange={(e) => setFilterHanyaAdaProyek(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 accent-[#0E3A5D] cursor-pointer"
                    />
                    <span>Hanya dengan proyek</span>
                  </label>
                </div>

                {/* Clean White Table Card */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {isLoadingStats ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Memuat data agregat kecamatan...
                    </div>
                  ) : displayedKecamatan.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Tidak ada kecamatan yang cocok dengan kriteria pencarian atau filter.
                    </div>
                  ) : (
                    <div className="md:overflow-x-auto">
                      <table className="block md:table w-full text-left text-xs md:min-w-[680px]">
                        <thead className="hidden md:table-header-group">
                          <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                            <th className="py-3 pl-6 pr-3 font-medium">Kecamatan</th>
                            <th className="py-3 px-3 font-medium min-w-[220px]">Progres fisik</th>
                            <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Est. serapan</th>
                            <th className="py-3 pl-3 pr-6 font-medium text-right whitespace-nowrap">Pagu</th>
                          </tr>
                        </thead>
                        <tbody className="block md:table-row-group divide-y divide-slate-100">
                          {displayedKecamatan.map((kec) => {
                            const pct = Math.max(0, Math.min(100, Math.round(Number(kec.rata_rata_progres || 0))));
                            const ditangguhkanCount =
                              (kec.jumlah_tertunda || 0) + (kec.jumlah_dalam_peninjauan_ulang || 0);
                            const metaParts: string[] = [];
                            if (kec.kode_wilayah) metaParts.push(kec.kode_wilayah);
                            if (kec.total_proyek === 0) {
                              metaParts.push('0 proyek');
                            } else if (ditangguhkanCount > 0) {
                              metaParts.push(`${kec.total_proyek} proyek, ${ditangguhkanCount} tertunda`);
                            } else if (kec.jumlah_selesai === kec.total_proyek) {
                              metaParts.push(`${kec.total_proyek} proyek selesai`);
                            } else {
                              metaParts.push(`${kec.total_proyek} proyek berjalan`);
                            }

                            return (
                              <tr key={kec.wilayah_id} className="block md:table-row p-4 md:p-0 space-y-2 md:space-y-0 hover:bg-slate-50/70 transition-colors">
                                <td className="block md:table-cell py-0 md:py-4 pl-0 md:pl-6 pr-0 md:pr-3">
                                  <div className="font-bold text-xs sm:text-[13px] text-slate-900">
                                    {cleanKecName(kec.nama_wilayah)}
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                    {metaParts.join(', ')}
                                  </div>
                                </td>
                                <td className="flex items-center justify-between gap-3 md:table-cell py-0 md:py-4 px-0 md:px-3">
                                  <span className="md:hidden text-[11px] font-medium text-slate-400 shrink-0">Progres</span>
                                  <div className="flex items-center gap-3 flex-1 md:flex-none">
                                    <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-[#0E3A5D]"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <span className="font-bold text-slate-900 tabular-nums w-9 text-right">
                                      {pct}%
                                    </span>
                                  </div>
                                </td>
                                <td className="flex items-center justify-between gap-2 md:table-cell py-0 md:py-4 px-0 md:px-3 md:text-right text-slate-700 whitespace-nowrap tabular-nums">
                                  <span className="md:hidden text-[11px] font-medium text-slate-400">Est. serapan</span>
                                  <span>{fmtM(kec.estimasi_penyerapan_anggaran, 2)}</span>
                                </td>
                                <td className="flex items-center justify-between gap-2 md:table-cell py-0 md:py-4 pl-0 md:pl-3 pr-0 md:pr-6 md:text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                                  <span className="md:hidden text-[11px] font-medium text-slate-400">Pagu</span>
                                  <span>{fmtM(kec.total_anggaran, 2)}</span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── TAB CONTENT 3: ANALISIS ASPIRASI WARGA ── */}
          {activeTab === 'sentimen_ai' && (() => {
            const total = sentimentSummary.totalSampel || 0;
            const pos = sentimentSummary.positiveCount || 0;
            const neu = sentimentSummary.neutralCount || 0;
            const neg = sentimentSummary.negativeCount || 0;
            const posPct = Math.round(Number(sentimentSummary.positivePct) || 0);
            const neuPct = Math.round(Number(sentimentSummary.neutralPct) || 0);
            const negPct = Math.round(Number(sentimentSummary.negativePct) || 0);

            const rows = [
              {
                key: 'pos',
                color: 'bg-[#157A54]',
                title: 'Positif',
                desc: 'Bintang 4–5 dan aduan yang sudah selesai ditindaklanjuti',
                count: pos,
                pct: posPct,
              },
              {
                key: 'neu',
                color: 'bg-[#DF9E34]',
                title: 'Netral atau diproses',
                desc: 'Bintang 3 dan aduan yang sedang ditangani dinas',
                count: neu,
                pct: neuPct,
              },
              {
                key: 'neg',
                color: 'bg-[#B03A33]',
                title: 'Butuh atensi',
                desc: 'Bintang 1–2 dan aduan yang menunggu tanggapan',
                count: neg,
                pct: negPct,
              },
            ];

            return (
              <div className="space-y-4 animate-fade-in">
                <div>
                  <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                    Aspirasi warga
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
                    Ringkasan AI dari {total} ulasan dan aduan
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
                  <div className="space-y-3">
                    <h4 className="font-heading text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">
                      {total > 0
                        ? `${pos} dari ${total} masukan bernada positif`
                        : 'Belum ada ulasan dan aduan warga'}
                    </h4>

                    {/* Segmented Horizontal Bar */}
                    {total > 0 ? (
                      <div className="h-2.5 flex gap-1 w-full" aria-hidden="true">
                        {pos > 0 && (
                          <div
                            className="h-full bg-[#157A54] rounded-[3px]"
                            style={{ flexGrow: pos }}
                          />
                        )}
                        {neu > 0 && (
                          <div
                            className="h-full bg-[#DF9E34] rounded-[3px]"
                            style={{ flexGrow: neu }}
                          />
                        )}
                        {neg > 0 && (
                          <div
                            className="h-full bg-[#B03A33] rounded-[3px]"
                            style={{ flexGrow: neg }}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="h-2.5 w-full rounded-[3px] bg-slate-100" aria-hidden="true" />
                    )}
                  </div>

                  {/* Sentiment Breakdown Rows */}
                  <div className="divide-y divide-slate-100">
                    {rows.map((item) => (
                      <div
                        key={item.key}
                        className="py-4 first:pt-2 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
                      >
                        <div className="flex items-start sm:items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-2.5 h-2.5 rounded-[3px] shrink-0 mt-1 sm:mt-0 ${item.color}`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900">
                              {item.title}
                            </div>
                            <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                              {item.desc}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-5 sm:gap-8 shrink-0 pl-5 sm:pl-0 tabular-nums">
                          <span className="text-xs text-slate-500 whitespace-nowrap">
                            {item.count} dari {total}
                          </span>
                          <span className="font-heading text-sm sm:text-base font-extrabold text-slate-900 w-11 text-right whitespace-nowrap">
                            {item.pct}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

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
                    <div className="flex items-center gap-1 overflow-x-auto overflow-y-hidden">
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
                            className={`min-h-[44px] px-3.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${isActive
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
                    <div className="md:overflow-x-auto">
                      <table className="block md:table w-full text-left text-xs md:min-w-[820px]">
                        <thead className="hidden md:table-header-group">
                          <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                            <th className="py-3 pl-6 pr-3 font-medium">Proyek</th>
                            <th className="py-3 px-3 font-medium">Status</th>
                            <th className="py-3 px-3 font-medium">Realisasi fisik</th>
                            <th className="py-3 px-3 font-medium text-right">Pagu</th>
                            <th className="py-3 px-3 font-medium">Target selesai</th>
                            <th className="py-3 pl-3 pr-6 font-medium text-right">Unduh</th>
                          </tr>
                        </thead>
                        <tbody className="block md:table-row-group divide-y divide-slate-100">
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
                              <tr key={`lap-${proj.id}`} className="block md:table-row p-4 md:p-0 space-y-2 md:space-y-0 hover:bg-slate-50/70 transition-colors">
                                <td className="block md:table-cell py-0 md:py-3.5 pl-0 md:pl-6 pr-0 md:pr-3 md:max-w-[340px]">
                                  <div className="font-bold text-xs sm:text-[13px] text-slate-900 leading-snug">
                                    {proj.nama_proyek}
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                    {proj.kode_proyek || `PRJ-LMG-${String(proj.id).padStart(3, '0')}`} · {shortenOpd(proj.nama_dinas)}
                                  </div>
                                </td>
                                <td className={`flex items-center justify-between gap-2 md:table-cell py-0 md:py-3.5 px-0 md:px-3 font-semibold whitespace-nowrap ${statusCls}`}>
                                  <span className="md:hidden text-[11px] font-medium text-slate-400">Status</span>
                                  <span>{statusText}</span>
                                </td>
                                <td className="flex items-center justify-between gap-3 md:table-cell py-0 md:py-3.5 px-0 md:px-3 whitespace-nowrap">
                                  <span className="md:hidden text-[11px] font-medium text-slate-400 shrink-0">Realisasi</span>
                                  <div className="flex items-center gap-3 flex-1 md:flex-none min-w-[150px]">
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
                                <td className="flex items-center justify-between gap-2 md:table-cell py-0 md:py-3.5 px-0 md:px-3 md:text-right font-medium text-slate-800 whitespace-nowrap tabular-nums">
                                  <span className="md:hidden text-[11px] font-medium text-slate-400">Pagu</span>
                                  <span>{fmtRp(proj.anggaran)}</span>
                                </td>
                                <td className="flex items-center justify-between gap-2 md:table-cell py-0 md:py-3.5 px-0 md:px-3 text-slate-600 whitespace-nowrap tabular-nums">
                                  <span className="md:hidden text-[11px] font-medium text-slate-400">Target selesai</span>
                                  <span>{fmtDateShort(proj.estimasi_selesai)}</span>
                                </td>
                                <td className="block md:table-cell pt-1 md:py-3.5 pl-0 md:pl-3 pr-0 md:pr-6 text-right whitespace-nowrap">
                                  <div className="flex md:inline-flex items-center justify-end gap-2">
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

          {/* Toast notifikasi hasil kirim teguran */}
          {teguranToast && (
            <div
              role="status"
              aria-live="polite"
              className={`fixed bottom-20 md:bottom-auto md:top-5 right-4 left-4 md:left-auto z-[1200] md:max-w-sm rounded-xl border px-4 py-3 shadow-lg flex items-start justify-between gap-3 text-xs font-medium ${teguranToast.type === 'success'
                ? 'bg-white border-emerald-200 text-emerald-900'
                : 'bg-white border-red-200 text-red-900'
                }`}
            >
              <span>{teguranToast.text}</span>
              <button
                type="button"
                onClick={() => setTeguranToast(null)}
                aria-label="Tutup notifikasi"
                className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Modal kirim teguran ke PJ */}
          {teguranTarget && (
            <div
              className="fixed inset-0 z-[1100] bg-slate-900/45 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="teguran-modal-title"
              onClick={closeTeguranModal}
            >
              <div
                className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-500">
                      {teguranTarget.dinas}
                    </p>
                    <h3
                      id="teguran-modal-title"
                      className="font-heading text-base font-extrabold text-slate-900 mt-0.5 leading-snug"
                    >
                      {teguranTarget.tone === 'late' ? 'Kirim teguran ke PJ' : 'Jadwalkan pengawasan mingguan'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {teguranTarget.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeTeguranModal}
                    disabled={isSubmittingTeguran}
                    aria-label="Tutup modal teguran"
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSubmitTeguran} className="p-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="teguran-jenis" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Jenis teguran
                      </label>
                      <div className="relative">
                        <select
                          id="teguran-jenis"
                          value={teguranJenis}
                          onChange={(e) => setTeguranJenis(e.target.value as 'teguran_tertulis' | 'teguran_lisan' | 'lainnya')}
                          className="w-full min-h-[42px] appearance-none pl-3 pr-9 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0E3A5D]/20 focus:border-[#0E3A5D]"
                        >
                          <option value="teguran_tertulis">Teguran tertulis</option>
                          <option value="teguran_lisan">Teguran lisan</option>
                          <option value="lainnya">Lainnya</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="teguran-tenggat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Tenggat respon
                      </label>
                      <input
                        id="teguran-tenggat"
                        type="date"
                        value={teguranTenggat}
                        onChange={(e) => setTeguranTenggat(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0E3A5D]/20 focus:border-[#0E3A5D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="teguran-catatan" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Catatan / instruksi teguran
                    </label>
                    <textarea
                      id="teguran-catatan"
                      rows={4}
                      value={teguranCatatan}
                      onChange={(e) => setTeguranCatatan(e.target.value)}
                      placeholder="Tuliskan instruksi tindak lanjut untuk PJ / kontraktor..."
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0E3A5D]/20 focus:border-[#0E3A5D] resize-y"
                    />
                  </div>

                  {teguranError && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      {teguranError}
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={closeTeguranModal}
                      disabled={isSubmittingTeguran}
                      className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingTeguran}
                      className="min-h-[42px] px-4 rounded-lg bg-[#0E3A5D] hover:bg-[#0B2E4B] text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      {isSubmittingTeguran ? 'Mengirim...' : 'Kirim teguran'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      );
};
