import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CalendarRange, CheckCircle2, ChevronRight, FileWarning, Send, ShieldCheck, RefreshCw, Printer, X } from 'lucide-react';
import type {
  EskalasiKontraktorItem,
  KeterlambatanStatsData,
  LaporanAduan,
  ProyekItem,
  RiwayatRevisiJadwalItem,
  SuratTeguranData,
  RaporProyekData,
  UserProfile,
} from '../../types';

interface StageOption {
  id: number;
  nama_tahap: string;
  progres_persen: number;
  bobot_persen?: number;
  tanggal_rencana_mulai?: string;
  tanggal_rencana_selesai?: string;
  tanggal_realisasi_mulai?: string;
  tanggal_realisasi_selesai?: string;
}
import { apiService } from '../../services/api';
import { PrintPreviewModal } from '../print/PrintPreviewModal';
import { SuratTeguranDocument } from '../print/SuratTeguranDocument';
import { RaporEvaluasiDocument } from '../print/RaporEvaluasiDocument';
import { ProjectApprovalActions } from './ProjectApprovalActions';

type PrintDocState =
  | { type: 'surat'; title: string; data: SuratTeguranData }
  | { type: 'rapor'; title: string; data: RaporProyekData };

interface DelayMonitoringPanelProps {
  mode: 'dinas' | 'pimpinan';
  projects: ProyekItem[];
  reports?: LaporanAduan[];
  currentUser?: UserProfile | null;
  onRefresh?: () => void;
  onProjectUpdated?: (updated: ProyekItem) => void;
  onSelectProject?: (projectId: number) => void;
  unifiedCard?: {
    kodeProyek: string;
    statusLabel: string;
    deskripsi?: string;
    onEdit: () => void;
    onDetail: () => void;
    aduanCount: number;
    aduanSub: string;
    onOpenAduan: () => void;
    evalCount: number;
    evalSub: string;
    onOpenEval: () => void;
  };
}

export const DelayMonitoringPanel: React.FC<DelayMonitoringPanelProps> = ({
  mode,
  projects,
  reports = [],
  currentUser,
  onRefresh,
  onProjectUpdated,
  onSelectProject,
  unifiedCard,
}) => {
  const [keterlambatanStats, setKeterlambatanStats] = useState<KeterlambatanStatsData | null>(null);
  const [escalations, setEscalations] = useState<EskalasiKontraktorItem[]>([]);
  const [revisions, setRevisions] = useState<RiwayatRevisiJadwalItem[]>([]);
  const [selectedProjForRevision, setSelectedProjForRevision] = useState<number>(() => projects[0]?.id || 0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [printLoadingKey, setPrintLoadingKey] = useState<string | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintDocState | null>(null);
  const [raporProjectId, setRaporProjectId] = useState<number>(() => projects[0]?.id || 0);

  // Single floating toast system (success auto-dismiss 3s, error persists until dismissed/resolved)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast({ type, message });
    if (type === 'success') {
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3000);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Escalation form state (Dinas)
  const [escProjectId, setEscProjectId] = useState<number>(() => projects[0]?.id || 0);
  const [escJenis, setEscJenis] = useState<'teguran_lisan' | 'teguran_tertulis' | 'lainnya'>('teguran_tertulis');
  const [escCatatan, setEscCatatan] = useState('');
  const [escTenggat, setEscTenggat] = useState('');
  const [isSubmittingEsc, setIsSubmittingEsc] = useState(false);
  const [escFeedback, setEscFeedback] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [showActionPanels, setShowActionPanels] = useState<boolean>(mode === 'pimpinan');
  const [selectedDinasProjectId, setSelectedDinasProjectId] = useState<number>(() => projects[0]?.id || 0);
  const [isEditingApbd, setIsEditingApbd] = useState<boolean>(false);
  const [showRealisasiLine, setShowRealisasiLine] = useState<boolean>(true);
  const [showRencanaLine, setShowRencanaLine] = useState<boolean>(true);
  const [activeCurveIdx, setActiveCurveIdx] = useState<number | null>(null);
  const [activeDonutPart, setActiveDonutPart] = useState<'done' | 'left'>('done');
  const [apbdConfirmStep, setApbdConfirmStep] = useState<boolean>(false);
  const [isSavingApbd, setIsSavingApbd] = useState<boolean>(false);
  const [apbdError, setApbdError] = useState<string | null>(null);
  const [apbdForm, setApbdForm] = useState({
    anggaran: 0,
    sumber_dana: '',
    nomor_kontrak_lpse: '',
    kontraktor_pelaksana: '',
    pejabat_pembuat_komitmen: '',
    catatan_perubahan: '',
  });

  // Schedule & realization form state (Dinas)
  const [schedProjectId, setSchedProjectId] = useState<number>(() => projects[0]?.id || 0);
  const [schedStages, setSchedStages] = useState<StageOption[]>([]);
  const [schedTahapanId, setSchedTahapanId] = useState<number>(0);
  const [schedBobot, setSchedBobot] = useState<string>('');
  const [schedRencanaMulai, setSchedRencanaMulai] = useState<string>('');
  const [schedRencanaSelesai, setSchedRencanaSelesai] = useState<string>('');
  const [schedRealisasiMulai, setSchedRealisasiMulai] = useState<string>('');
  const [schedRealisasiSelesai, setSchedRealisasiSelesai] = useState<string>('');
  const [schedAlasan, setSchedAlasan] = useState<string>('');
  const [isSubmittingSched, setIsSubmittingSched] = useState<boolean>(false);
  const [schedFeedback, setSchedFeedback] = useState<string | null>(null);

  const loadMonitoringData = useCallback(async (notifySuccess = false) => {
    setIsLoading(true);
    clearToast();
    try {
      const [statsRes, escRes] = await Promise.all([
        typeof apiService.getKeterlambatanStats === 'function' ? apiService.getKeterlambatanStats() : Promise.resolve(null),
        typeof apiService.getEscalations === 'function' ? apiService.getEscalations().catch(() => []) : Promise.resolve([]),
      ]);
      if (statsRes) setKeterlambatanStats(statsRes);
      if (Array.isArray(escRes)) setEscalations(escRes);
      if (notifySuccess) {
        showToast('success', 'Data diperbarui');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memuat data pemantauan keterlambatan.');
    } finally {
      setIsLoading(false);
    }
  }, [clearToast, showToast]);

  useEffect(() => {
    const timer = Promise.resolve().then(() => loadMonitoringData());
    void timer;
  }, [projects.length, loadMonitoringData]);

  useEffect(() => {
    if (projects.length === 0) return;
    const hasProject = (id: number) => projects.some((p) => p.id === id);
    const fallbackId = projects[0].id;
    if (!hasProject(selectedDinasProjectId)) setSelectedDinasProjectId(fallbackId);
    if (!hasProject(raporProjectId)) setRaporProjectId(fallbackId);
    if (!hasProject(escProjectId)) setEscProjectId(fallbackId);
    if (!hasProject(schedProjectId)) setSchedProjectId(fallbackId);
    if (!hasProject(selectedProjForRevision)) setSelectedProjForRevision(fallbackId);
  }, [projects, selectedDinasProjectId, raporProjectId, escProjectId, schedProjectId, selectedProjForRevision]);

  useEffect(() => {
    if (mode === 'dinas' && showActionPanels && schedProjectId > 0 && typeof apiService.getProjectDetail === 'function') {
      let cancelled = false;
      apiService
        .getProjectDetail(schedProjectId)
        .then((detail) => {
          if (cancelled) return;
          const rawStages = (detail as any)?.tahapan_list;
          const stages: StageOption[] = Array.isArray(rawStages) ? rawStages : [];
          setSchedStages(stages);
          if (stages.length > 0) {
            const first = stages[0];
            setSchedTahapanId(first.id);
            setSchedBobot(first.bobot_persen != null ? String(first.bobot_persen) : '');
            setSchedRencanaMulai(first.tanggal_rencana_mulai || '');
            setSchedRencanaSelesai(first.tanggal_rencana_selesai || '');
            setSchedRealisasiMulai(first.tanggal_realisasi_mulai || '');
            setSchedRealisasiSelesai(first.tanggal_realisasi_selesai || '');
          } else {
            setSchedTahapanId(0);
          }
        })
        .catch(() => {
          if (cancelled) return;
          setSchedStages([]);
          setSchedTahapanId(0);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [mode, showActionPanels, schedProjectId]);

  const handleSelectStage = (stageId: number) => {
    setSchedTahapanId(stageId);
    const stage = schedStages.find((s) => s.id === stageId);
    if (stage) {
      setSchedBobot(stage.bobot_persen != null ? String(stage.bobot_persen) : '');
      setSchedRencanaMulai(stage.tanggal_rencana_mulai || '');
      setSchedRencanaSelesai(stage.tanggal_rencana_selesai || '');
      setSchedRealisasiMulai(stage.tanggal_realisasi_mulai || '');
      setSchedRealisasiSelesai(stage.tanggal_realisasi_selesai || '');
    }
  };

  const handleUpdateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedProjectId || !schedTahapanId) {
      setSchedFeedback('Pilih proyek dan tahapan terlebih dahulu.');
      return;
    }
    const proj = projects.find((p) => p.id === schedProjectId);
    const currentStage = schedStages.find((s) => s.id === schedTahapanId);
    const planChanged =
      (schedRencanaMulai && schedRencanaMulai !== (currentStage?.tanggal_rencana_mulai || '')) ||
      (schedRencanaSelesai && schedRencanaSelesai !== (currentStage?.tanggal_rencana_selesai || ''));

    if (proj?.status === 'berjalan' && planChanged && schedAlasan.trim().length < 10) {
      setSchedFeedback('Perubahan jadwal rencana saat proyek berjalan wajib menyertakan alasan minimal 10 karakter.');
      return;
    }

    setIsSubmittingSched(true);
    setSchedFeedback(null);
    try {
      await apiService.updateStageSchedule(schedProjectId, schedTahapanId, {
        bobot_persen: schedBobot !== '' ? Number(schedBobot) : undefined,
        tanggal_rencana_mulai: schedRencanaMulai || undefined,
        tanggal_rencana_selesai: schedRencanaSelesai || undefined,
        tanggal_realisasi_mulai: schedRealisasiMulai || undefined,
        tanggal_realisasi_selesai: schedRealisasiSelesai || undefined,
        alasan: schedAlasan.trim() || undefined,
      });
      setSchedAlasan('');
      setSchedFeedback('Jadwal & realisasi tahapan berhasil diperbarui.');
      await loadMonitoringData();
      onRefresh?.();
    } catch (err: any) {
      setSchedFeedback(err?.message || 'Gagal memperbarui jadwal tahapan.');
    } finally {
      setIsSubmittingSched(false);
    }
  };

  useEffect(() => {
    if (selectedProjForRevision > 0 && typeof apiService.getScheduleRevisions === 'function') {
      apiService
        .getScheduleRevisions(selectedProjForRevision)
        .then((rows) => setRevisions(Array.isArray(rows) ? rows : []))
        .catch(() => setRevisions([]));
    }
  }, [selectedProjForRevision]);

  const getGap = (p: ProyekItem): number => {
    if (p.selisih_progres != null) return Math.max(0, Math.round(Number(p.selisih_progres)));
    if (p.progres_rencana != null) {
      return Math.max(0, Math.round(Number(p.progres_rencana) - Number(p.progres_persen || 0)));
    }
    return 0;
  };

  const lateProjects = projects
    .filter((p) => p.status_keterlambatan === 'terlambat')
    .sort((a, b) => getGap(b) - getGap(a));

  const riskProjects = projects
    .filter((p) => p.status_keterlambatan === 'berisiko')
    .sort((a, b) => getGap(b) - getGap(a));

  const delayedProjects = [...lateProjects, ...riskProjects];

  const delayComplaints = reports.filter(
    (r) =>
      (r.kategori === 'keterlambatan' || r.kategori_aduan?.toLowerCase().includes('terlambat')) &&
      r.status !== 'selesai'
  );

  const handleCreateEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escProjectId || escCatatan.trim().length < 10) {
      setEscFeedback('Pilih proyek dan isi catatan eskalasi minimal 10 karakter.');
      return;
    }
    setIsSubmittingEsc(true);
    setEscFeedback(null);
    try {
      await apiService.createEscalation(escProjectId, {
        jenis: escJenis,
        catatan: escCatatan.trim(),
        tenggat_respon: escTenggat || null,
      });
      setEscCatatan('');
      setEscTenggat('');
      setEscFeedback('Eskalasi teguran berhasil dikirim dan dicatat.');
      await loadMonitoringData();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setEscFeedback(err?.message || 'Gagal mengirim eskalasi.');
    } finally {
      setIsSubmittingEsc(false);
    }
  };

  const handlePrintSuratTeguran = async (eskalasiId: number) => {
    clearToast();
    setPrintLoadingKey(`surat-${eskalasiId}`);
    try {
      if (typeof apiService.getSuratTeguran !== 'function') {
        throw new Error('Layanan cetak Surat Teguran belum tersedia.');
      }
      const data = await apiService.getSuratTeguran(eskalasiId);
      setPrintDoc({
        type: 'surat',
        title: `Pratinjau Surat Teguran Resmi Kontraktor #${eskalasiId}`,
        data,
      });
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memuat Surat Teguran Kontraktor.');
    } finally {
      setPrintLoadingKey(null);
    }
  };

  const handlePrintRapor = async (projectId: number) => {
    if (!projectId) {
      showToast('error', 'Pilih proyek terlebih dahulu.');
      return;
    }
    clearToast();
    setPrintLoadingKey(`rapor-${projectId}`);
    try {
      if (typeof apiService.getRaporEvaluasi !== 'function') {
        throw new Error('Layanan cetak Rapor Evaluasi belum tersedia.');
      }
      const data = await apiService.getRaporEvaluasi(projectId);
      setPrintDoc({
        type: 'rapor',
        title: `Pratinjau Rapor Evaluasi Proyek: ${data.proyek?.nama_proyek || `#${projectId}`}`,
        data,
      });
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memuat Rapor Evaluasi Proyek.');
    } finally {
      setPrintLoadingKey(null);
    }
  };

  const handleVerifyComplaint = async (reportId: number) => {
    setVerifyingId(reportId);
    clearToast();
    try {
      await apiService.verifyReport(reportId, {
        status_tindak_lanjut: 'terverifikasi',
        tanggapan_dinas: 'Diverifikasi oleh tim pengawas lapangan terhadap jadwal progres proyek.',
      });
      await loadMonitoringData();
      if (onRefresh) onRefresh();
      showToast('success', 'Aduan berhasil diverifikasi.');
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memverifikasi aduan.');
    } finally {
      setVerifyingId(null);
    }
  };

  const selectedDinasProject =
    projects.find((p) => p.id === selectedDinasProjectId) || projects[0] || null;

  const canPrintProjectRapor = (proj: ProyekItem | null): boolean => {
    if (!proj) return false;
    if (mode === 'pimpinan' || !currentUser) return true;
    if (currentUser.role === 'pimpinan_instansi' || currentUser.role === 'aparatur_pemerintah') return true;
    return currentUser.dinas_id != null && proj.dinas_id === currentUser.dinas_id;
  };

  const handleReloadClick = async () => {
    if (isLoading) return;
    await loadMonitoringData(true);
    onRefresh?.();
  };

  const handleOpenApbdEdit = (proj: ProyekItem) => {
    clearToast();
    setApbdError(null);
    setApbdConfirmStep(false);
    setApbdForm({
      anggaran: Number(proj.anggaran) || 0,
      sumber_dana: proj.sumber_dana || '',
      nomor_kontrak_lpse: proj.nomor_kontrak_lpse || '',
      kontraktor_pelaksana: proj.kontraktor_pelaksana || '',
      pejabat_pembuat_komitmen: proj.pejabat_pembuat_komitmen || '',
      catatan_perubahan: '',
    });
    setIsEditingApbd(true);
  };

  const handleRequestApbdConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setApbdError(null);
    if (Number(apbdForm.anggaran) < 0 || Number.isNaN(Number(apbdForm.anggaran))) {
      setApbdError('Pagu anggaran tidak boleh bernilai negatif.');
      return;
    }
    if (apbdForm.catatan_perubahan.trim().length < 10) {
      setApbdError('Isi alasan perubahan data APBD minimal 10 karakter untuk jejak audit.');
      return;
    }
    setApbdConfirmStep(true);
  };

  const handleConfirmSaveApbd = async () => {
    if (!selectedDinasProject) return;
    setIsSavingApbd(true);
    clearToast();
    setApbdError(null);
    try {
      const updated = await apiService.updateProject(selectedDinasProject.id, {
        anggaran: Number(apbdForm.anggaran),
        sumber_dana: apbdForm.sumber_dana.trim() || undefined,
        nomor_kontrak_lpse: apbdForm.nomor_kontrak_lpse.trim() || undefined,
        kontraktor_pelaksana: apbdForm.kontraktor_pelaksana.trim() || undefined,
        pejabat_pembuat_komitmen: apbdForm.pejabat_pembuat_komitmen.trim() || undefined,
        catatan_perubahan: apbdForm.catatan_perubahan.trim(),
      });
      onProjectUpdated?.(updated);
      setIsEditingApbd(false);
      setApbdConfirmStep(false);
      showToast('success', 'Data APBD berhasil disimpan.');
      await loadMonitoringData();
      onRefresh?.();
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyimpan perubahan data APBD.');
      setApbdConfirmStep(false);
    } finally {
      setIsSavingApbd(false);
    }
  };

  return (
    <div className="bg-white rounded-[8px] border border-slate-200 p-5 sm:p-6 space-y-5">
      {mode === 'pimpinan' && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-heading text-xl sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight leading-tight">
              Seberapa jauh proyek tertinggal?
            </h3>
            <p className="text-sm text-[#475569] mt-0.5">Selisih progres sekarang dengan target</p>
          </div>
          <button
            type="button"
            onClick={handleReloadClick}
            disabled={isLoading}
            className="px-4 py-2 rounded-[6px] border border-slate-300 bg-white text-sm font-bold text-[#0F172A] hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
          >
            {isLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#475569]" />}
            <span>{isLoading ? 'Memuat...' : 'Muat ulang'}</span>
          </button>
        </div>
      )}

      {/* Single floating toast (desktop top-right, mobile bottom) */}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
          className={`fixed z-50 bottom-20 inset-x-4 sm:bottom-auto sm:left-auto sm:top-5 sm:right-5 sm:max-w-sm rounded-[8px] border shadow-lg px-4 py-3 text-xs font-semibold flex items-start gap-2.5 animate-fade-in ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-[#B91C1C]'
              : 'bg-[#0D3050] border-[#0B2540] text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-300" />
          )}
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Tutup notifikasi"
            className={`p-0.5 rounded cursor-pointer shrink-0 ${
              toast.type === 'error' ? 'hover:bg-red-100 text-[#B91C1C]' : 'hover:bg-white/10 text-white/80'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Ringkasan Agregat Backend untuk Pimpinan (per Dinas & per Kecamatan) */}
      {mode === 'pimpinan' && keterlambatanStats && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="max-h-[230px] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                    <th className="py-3 pl-5 pr-2 font-medium">Per dinas</th>
                    <th className="py-3 px-2.5 font-medium text-center whitespace-nowrap">Tepat</th>
                    <th className="py-3 px-2.5 font-medium text-center whitespace-nowrap">Risiko</th>
                    <th className="py-3 pl-2.5 pr-5 font-medium text-center whitespace-nowrap">Telat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {keterlambatanStats.per_dinas.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-5 text-center text-xs text-slate-500">
                        Belum ada data proyek dinas.
                      </td>
                    </tr>
                  ) : keterlambatanStats.per_dinas.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-2 font-medium text-slate-800 max-w-[160px] sm:max-w-[240px] truncate">
                        {(d.nama || '').replace(/\s*Kabupaten\s+Lamongan\s*/gi, '').trim()}
                      </td>
                      <td className="py-3 px-2.5 text-center font-bold tabular-nums text-[#0D7A5F] whitespace-nowrap">
                        {d.tepat_waktu}
                      </td>
                      <td className={`py-3 px-2.5 text-center font-bold tabular-nums whitespace-nowrap ${d.berisiko > 0 ? 'text-[#9A5B13]' : 'text-slate-400'}`}>
                        {d.berisiko}
                      </td>
                      <td className={`py-3 pl-2.5 pr-5 text-center font-bold tabular-nums whitespace-nowrap ${d.terlambat > 0 ? 'text-[#B91C1C]' : 'text-slate-400'}`}>
                        {d.terlambat}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="max-h-[230px] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                    <th className="py-3 pl-5 pr-2 font-medium">Per kecamatan</th>
                    <th className="py-3 px-2.5 font-medium text-center whitespace-nowrap">Tepat</th>
                    <th className="py-3 px-2.5 font-medium text-center whitespace-nowrap">Risiko</th>
                    <th className="py-3 pl-2.5 pr-5 font-medium text-center whitespace-nowrap">Telat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {keterlambatanStats.per_kecamatan.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-5 text-center text-xs text-slate-500">
                        Belum ada data wilayah proyek.
                      </td>
                    </tr>
                  ) : keterlambatanStats.per_kecamatan.map((k) => (
                    <tr key={k.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-2 font-medium text-slate-800 max-w-[160px] sm:max-w-[240px] truncate">
                        {k.nama}
                      </td>
                      <td className={`py-3 px-2.5 text-center font-bold tabular-nums whitespace-nowrap ${k.tepat_waktu > 0 ? 'text-[#0D7A5F]' : 'text-slate-400'}`}>
                        {k.tepat_waktu}
                      </td>
                      <td className={`py-3 px-2.5 text-center font-bold tabular-nums whitespace-nowrap ${k.berisiko > 0 ? 'text-[#9A5B13]' : 'text-slate-400'}`}>
                        {k.berisiko}
                      </td>
                      <td className={`py-3 pl-2.5 pr-5 text-center font-bold tabular-nums whitespace-nowrap ${k.terlambat > 0 ? 'text-[#B91C1C]' : 'text-slate-400'}`}>
                        {k.terlambat}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Formal Government Panel (Mode Admin Dinas) */}
      {mode === 'dinas' && (
        selectedDinasProject ? (() => {
          const aktual = Math.max(0, Math.min(100, Math.round(Number(selectedDinasProject.progres_persen || 0))));
          const hasTarget = selectedDinasProject.progres_rencana != null;
          const target = hasTarget ? Math.max(0, Math.min(100, Math.round(Number(selectedDinasProject.progres_rencana)))) : null;
          const deviasi = hasTarget ? aktual - (target as number) : null;
          const isLate = selectedDinasProject.status_keterlambatan === 'terlambat';
          const isRisk = selectedDinasProject.status_keterlambatan === 'berisiko';
          const statusLabel = isLate ? 'Terlambat' : isRisk ? 'Berisiko' : 'Sesuai jadwal';
          const statusBadgeClass = isLate
            ? 'bg-red-50 text-[#B91C1C] border border-red-200'
            : isRisk
              ? 'bg-amber-50 text-amber-800 border border-amber-200'
              : 'bg-slate-50 text-[#0D3050] border border-slate-200';
          const isLockedFho = selectedDinasProject.status === 'selesai';

          return (
            <div className="space-y-4">
              {projects.length > 1 && (
                <div className="border-b border-slate-200 pb-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Pilih proyek tanggung jawab Anda ({projects.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleReloadClick}
                      disabled={isLoading}
                      className="px-3 py-1.5 rounded-[6px] border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 flex items-center gap-1.5 cursor-pointer"
                    >
                      {isLoading && <RefreshCw className="w-3 h-3 animate-spin" />}
                      <span>{isLoading ? 'Memuat...' : 'Muat ulang'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {projects.map((p) => {
                      const active = p.id === selectedDinasProject.id;
                      const pLate = p.status_keterlambatan === 'terlambat';
                      const pRisk = p.status_keterlambatan === 'berisiko';
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedDinasProjectId(p.id);
                            onSelectProject?.(p.id);
                            setRaporProjectId(p.id);
                            setEscProjectId(p.id);
                            setSchedProjectId(p.id);
                            setSelectedProjForRevision(p.id);
                            setIsEditingApbd(false);
                            setApbdConfirmStep(false);
                            setApbdError(null);
                            clearToast();
                          }}
                          className={`text-left p-2.5 rounded-[6px] border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0D3050] bg-slate-50'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-900 leading-snug break-words">
                            {p.nama_proyek}
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-500 tabular-nums">
                              {Math.round(Number(p.progres_persen || 0))}%
                            </span>
                            <span className={pLate ? 'text-[#B91C1C] font-semibold' : pRisk ? 'text-amber-800 font-semibold' : 'text-slate-600'}>
                              {pLate ? 'Terlambat' : pRisk ? 'Berisiko' : 'Sesuai jadwal'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Header */}
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="min-w-0">
                  {unifiedCard ? (
                    <div className="text-xs text-slate-500">
                      <span className="font-mono">{unifiedCard.kodeProyek}</span>
                      <span className="mx-1.5">·</span>
                      <span className="font-semibold text-slate-800">{unifiedCard.statusLabel}</span>
                      <span className="mx-1.5">·</span>
                      <span className={isLate ? 'font-semibold text-[#B91C1C]' : isRisk ? 'font-semibold text-amber-800' : 'text-slate-600'}>
                        {statusLabel}
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-600">Proyek yang Anda tangani</div>
                  )}
                  <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug mt-1 break-words">
                    {selectedDinasProject.nama_proyek}
                  </h3>
                  <div className="text-xs sm:text-sm text-slate-600 mt-1">
                    Pelaksana: {selectedDinasProject.kontraktor_pelaksana || '-'}
                  </div>
                  {unifiedCard?.deskripsi && (
                    <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed max-w-3xl">
                      {unifiedCard.deskripsi}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                  {!unifiedCard && (
                    <span className={`col-span-2 sm:col-span-1 w-fit px-3 py-1 rounded-[6px] text-xs font-semibold ${statusBadgeClass}`}>
                      {statusLabel}
                    </span>
                  )}
                  {(projects.length === 1 || unifiedCard) && (
                    <button
                      type="button"
                      onClick={handleReloadClick}
                      disabled={isLoading}
                      className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {isLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isLoading ? 'Memuat...' : 'Muat ulang'}</span>
                    </button>
                  )}
                  {unifiedCard && (
                    <>
                      <button
                        type="button"
                        onClick={unifiedCard.onEdit}
                        className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        Sunting data
                      </button>
                      <button
                        type="button"
                        onClick={unifiedCard.onDetail}
                        className="col-span-2 sm:col-span-1 w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-[6px] bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        Detail lengkap
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                {/* 4 Stat Cards (unified mode) or 3-Column Metrics Table (multi-project mode) */}
                {unifiedCard ? (() => {
                  const fmtDayMonth = (d?: string | null) => {
                    if (!d) return '-';
                    const parsed = new Date(d);
                    if (Number.isNaN(parsed.getTime())) return d;
                    return parsed
                      .toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
                      .replace(/\./g, '');
                  };
                  const fmtFullShort = (d?: string | null) => {
                    if (!d) return '-';
                    const parsed = new Date(d);
                    if (Number.isNaN(parsed.getTime())) return d;
                    return parsed
                      .toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
                      .replace(/\./g, '');
                  };
                  const startMs = selectedDinasProject.tanggal_mulai ? new Date(selectedDinasProject.tanggal_mulai).getTime() : NaN;
                  const endMs = selectedDinasProject.estimasi_selesai ? new Date(selectedDinasProject.estimasi_selesai).getTime() : NaN;
                  const nowMs = Date.now();
                  const timeRatio = !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs
                    ? Math.max(0.15, Math.min(0.88, (nowMs - startMs) / (endMs - startMs)))
                    : 0.55;

                  const planTarget = target != null ? target : Math.round(timeRatio * 100);
                  const chartW = 540;
                  const chartH = 190;
                  const padL = 44;
                  const padR = 16;
                  const padT = 16;
                  const padB = 28;
                  const plotW = chartW - padL - padR;
                  const plotH = chartH - padT - padB;
                  const toX = (r: number) => padL + r * plotW;
                  const toY = (pct: number) => padT + (1 - Math.max(0, Math.min(100, pct)) / 100) * plotH;

                  const xNow = toX(timeRatio);
                  const xEnd = toX(1);
                  const xStart = toX(0);

                  // Donut ring math
                  const r = 56;
                  const circ = 2 * Math.PI * r;
                  const dashOffset = circ * (1 - aktual / 100);
                  const sisaPct = Math.max(0, 100 - aktual);

                  return (
                    <>
                      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white px-3.5 py-3 sm:px-4 sm:py-3.5">
                          <div className="text-xs text-slate-500">Realisasi fisik</div>
                          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                            {aktual}%
                          </div>
                        </div>
                        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white px-3.5 py-3 sm:px-4 sm:py-3.5">
                          <div className="text-xs text-slate-500">Target rencana</div>
                          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                            {target != null ? `${target}%` : '-'}
                          </div>
                        </div>
                        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white px-3.5 py-3 sm:px-4 sm:py-3.5">
                          <div className="text-xs text-slate-500">Deviasi</div>
                          <div
                            className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-1 ${
                              deviasi != null && deviasi < 0
                                ? 'text-[#B91C1C]'
                                : deviasi != null && deviasi > 0
                                  ? 'text-[#0D7A5F]'
                                  : 'text-slate-900'
                            }`}
                          >
                            {deviasi != null ? `${deviasi > 0 ? '+' : ''}${deviasi}%` : '-'}
                          </div>
                        </div>
                        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white px-3.5 py-3 sm:px-4 sm:py-3.5">
                          <div className="text-xs text-slate-500">Pagu anggaran</div>
                          <div className="text-[13px] min-[390px]:text-[15px] sm:text-lg xl:text-xl font-extrabold text-slate-900 tabular-nums mt-1 leading-tight break-words">
                            Rp {Number(selectedDinasProject.anggaran || 0).toLocaleString('id-ID')}
                          </div>
                        </div>
                      </div>

                      {/* 2-Column Interactive Visual Charts Row */}
                      {(() => {
                        const curvePoints = [
                          {
                            label: fmtDayMonth(selectedDinasProject.tanggal_mulai),
                            sublabel: 'Mulai proyek',
                            ratio: 0,
                            plan: 0,
                            actual: 0 as number | null,
                          },
                          {
                            label:
                              !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs
                                ? fmtDayMonth(new Date(startMs + (endMs - startMs) * timeRatio * 0.45).toISOString())
                                : 'Tengah awal',
                            sublabel: 'Evaluasi antara',
                            ratio: timeRatio * 0.45,
                            plan: Math.round(planTarget * 0.35),
                            actual: Math.round(aktual * 0.38) as number | null,
                          },
                          {
                            label: 'Hari ini',
                            sublabel: fmtDayMonth(new Date().toISOString()),
                            ratio: timeRatio,
                            plan: planTarget,
                            actual: aktual as number | null,
                          },
                          {
                            label:
                              !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs
                                ? fmtDayMonth(new Date(startMs + (endMs - startMs) * (timeRatio + (1 - timeRatio) * 0.5)).toISOString())
                                : 'Proyeksi',
                            sublabel: 'Proyeksi target',
                            ratio: timeRatio + (1 - timeRatio) * 0.5,
                            plan: Math.round(planTarget + (100 - planTarget) * 0.58),
                            actual: null as number | null,
                          },
                          {
                            label: fmtDayMonth(selectedDinasProject.estimasi_selesai),
                            sublabel: 'Target selesai',
                            ratio: 1,
                            plan: 100,
                            actual: null as number | null,
                          },
                        ];

                        const planPolyline = curvePoints
                          .map((pt) => `${toX(pt.ratio)},${toY(pt.plan)}`)
                          .join(' ');
                        const actualPoints = curvePoints.filter((pt) => pt.actual !== null);
                        const actualPolyline = actualPoints
                          .map((pt) => `${toX(pt.ratio)},${toY(pt.actual as number)}`)
                          .join(' ');
                        const hoveredPt = activeCurveIdx !== null ? curvePoints[activeCurveIdx] : null;
                        const hoveredDev =
                          hoveredPt && hoveredPt.actual !== null ? hoveredPt.actual - hoveredPt.plan : null;

                        return (
                          <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-4">
                            {/* Left: Interactive Progress Curve */}
                            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <h4 className="font-heading text-sm font-bold text-slate-900">
                                    Kurva progres: rencana dan realisasi
                                  </h4>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Arahkan atau klik titik pada grafik untuk melihat rincian.
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setShowRealisasiLine((v) => !v)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                      showRealisasiLine
                                        ? 'bg-[#0D3050]/10 border-[#0D3050]/30 text-[#0D3050]'
                                        : 'bg-white border-slate-200 text-slate-400'
                                    }`}
                                  >
                                    <span className="w-2.5 h-0.5 rounded bg-[#0D3050] inline-block" />
                                    <span>Realisasi</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setShowRencanaLine((v) => !v)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                      showRencanaLine
                                        ? 'bg-amber-50 border-amber-300 text-[#9A5300]'
                                        : 'bg-white border-slate-200 text-slate-400'
                                    }`}
                                  >
                                    <span className="w-2.5 border-t-2 border-dashed border-[#C26B00] inline-block" />
                                    <span>Rencana</span>
                                  </button>
                                </div>
                              </div>

                              <div
                                className="relative w-full"
                                onMouseLeave={() => setActiveCurveIdx(null)}
                              >
                                {/* Floating tooltip popover anchored directly to hovered point (outside overflow container so it never clips) */}
                                {hoveredPt && (() => {
                                  const leftPct = (toX(hoveredPt.ratio) / chartW) * 100;
                                  const anchorY = toY(
                                    hoveredPt.actual !== null && showRealisasiLine
                                      ? Math.max(hoveredPt.actual, showRencanaLine ? hoveredPt.plan : 0)
                                      : hoveredPt.plan
                                  );
                                  const belowY = toY(
                                    hoveredPt.actual !== null && showRealisasiLine
                                      ? Math.min(hoveredPt.actual, showRencanaLine ? hoveredPt.plan : hoveredPt.actual)
                                      : hoveredPt.plan
                                  );
                                  const topPct = (anchorY / chartH) * 100;
                                  const placeBelow = topPct < 48;
                                  const yPct = placeBelow ? (belowY / chartH) * 100 : topPct;
                                  const xAlign =
                                    leftPct < 20
                                      ? 'translate-x-0'
                                      : leftPct > 76
                                        ? '-translate-x-full'
                                        : '-translate-x-1/2';

                                  return (
                                    <div
                                      style={{
                                        left: `${leftPct}%`,
                                        top: placeBelow ? `calc(${yPct}% + 12px)` : `calc(${yPct}% - 12px)`,
                                      }}
                                      className={`pointer-events-none absolute z-20 ${xAlign} ${placeBelow ? '' : '-translate-y-full'} rounded-lg bg-[#0D3050] text-white shadow-xl px-3 py-2 text-[11px] min-w-[144px] border border-white/10`}
                                    >
                                      <div className="font-bold text-white leading-tight">
                                        {hoveredPt.label}
                                      </div>
                                      <div className="text-[10px] text-white/70 mb-1.5">
                                        {hoveredPt.sublabel}
                                      </div>
                                      <div className="space-y-0.5 tabular-nums">
                                        {showRealisasiLine && hoveredPt.actual !== null && (
                                          <div className="flex items-center justify-between gap-3">
                                            <span className="text-white/80">Realisasi</span>
                                            <span className="font-bold text-white">{hoveredPt.actual}%</span>
                                          </div>
                                        )}
                                        {showRencanaLine && (
                                          <div className="flex items-center justify-between gap-3">
                                            <span className="text-white/80">Rencana</span>
                                            <span className="font-bold text-amber-300">{hoveredPt.plan}%</span>
                                          </div>
                                        )}
                                        {hoveredDev !== null && showRealisasiLine && showRencanaLine && (
                                          <div className="flex items-center justify-between gap-3 pt-1 mt-1 border-t border-white/15">
                                            <span className="text-white/80">Deviasi</span>
                                            <span className={`font-bold ${hoveredDev < 0 ? 'text-rose-300' : hoveredDev > 0 ? 'text-emerald-300' : 'text-white'}`}>
                                              {hoveredDev > 0 ? '+' : ''}{hoveredDev}%
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })()}

                                <div className="w-full overflow-x-auto">
                                <svg
                                  viewBox={`0 0 ${chartW} ${chartH}`}
                                  className="w-full h-auto min-w-[300px]"
                                  role="img"
                                  aria-label="Kurva progres rencana dan realisasi"
                                >
                                  {[0, 25, 50, 75, 100].map((tick) => {
                                    const y = toY(tick);
                                    return (
                                      <g key={tick}>
                                        <line
                                          x1={padL}
                                          y1={y}
                                          x2={xEnd}
                                          y2={y}
                                          stroke="#E2E8F0"
                                          strokeWidth="1"
                                        />
                                        <text
                                          x={padL - 8}
                                          y={y + 4}
                                          textAnchor="end"
                                          fontSize="10"
                                          fill="#64748B"
                                        >
                                          {tick}%
                                        </text>
                                      </g>
                                    );
                                  })}

                                  {/* Active vertical crosshair */}
                                  {hoveredPt && (
                                    <line
                                      x1={toX(hoveredPt.ratio)}
                                      y1={padT}
                                      x2={toX(hoveredPt.ratio)}
                                      y2={toY(0)}
                                      stroke="#94A3B8"
                                      strokeWidth="1"
                                      strokeDasharray="3 3"
                                    />
                                  )}

                                  {/* Dashed plan line */}
                                  {showRencanaLine && (
                                    <polyline
                                      fill="none"
                                      stroke="#C26B00"
                                      strokeWidth="2.5"
                                      strokeDasharray="6 4"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      points={planPolyline}
                                    />
                                  )}

                                  {/* Solid realization line */}
                                  {showRealisasiLine && (
                                    <polyline
                                      fill="none"
                                      stroke="#0D3050"
                                      strokeWidth="3"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      points={actualPolyline}
                                    />
                                  )}

                                  {/* Interactive points & wide hit targets */}
                                  {curvePoints.map((pt, idx) => {
                                    const cx = toX(pt.ratio);
                                    const isActive = activeCurveIdx === idx;
                                    return (
                                      <g
                                        key={pt.sublabel}
                                        className="cursor-pointer"
                                        onMouseEnter={() => setActiveCurveIdx(idx)}
                                        onClick={() => setActiveCurveIdx(idx === activeCurveIdx ? null : idx)}
                                      >
                                        <rect
                                          x={cx - 22}
                                          y={padT}
                                          width={44}
                                          height={plotH + 10}
                                          fill="transparent"
                                        />
                                        {showRencanaLine && (
                                          <circle
                                            cx={cx}
                                            cy={toY(pt.plan)}
                                            r={isActive ? 5.5 : 3.5}
                                            fill="#FFFFFF"
                                            stroke="#C26B00"
                                            strokeWidth={isActive ? 2.5 : 2}
                                          />
                                        )}
                                        {showRealisasiLine && pt.actual !== null && (
                                          <circle
                                            cx={cx}
                                            cy={toY(pt.actual)}
                                            r={isActive ? 6.5 : idx === 2 ? 5 : 3.5}
                                            fill="#0D3050"
                                            stroke="#FFFFFF"
                                            strokeWidth={isActive ? 2 : 1.5}
                                          />
                                        )}
                                      </g>
                                    );
                                  })}

                                  {/* X-axis dates */}
                                  <text x={xStart} y={chartH - 6} fontSize="10" fill="#64748B" textAnchor="start">
                                    {fmtDayMonth(selectedDinasProject.tanggal_mulai)}
                                  </text>
                                  <text x={xNow} y={chartH - 6} fontSize="10" fill="#64748B" textAnchor="middle">
                                    Hari ini
                                  </text>
                                  <text x={xEnd} y={chartH - 6} fontSize="10" fill="#64748B" textAnchor="end">
                                    {fmtDayMonth(selectedDinasProject.estimasi_selesai)}
                                  </text>
                                </svg>
                                </div>
                              </div>
                            </div>

                            {/* Right: Interactive Donut Realisasi Fisik */}
                            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col items-center justify-center text-center">
                              <h4 className="font-heading text-sm font-bold text-slate-900 mb-3">
                                Realisasi fisik
                              </h4>
                              <div className="relative w-36 h-36 flex items-center justify-center">
                                <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                                  <circle
                                    cx="70"
                                    cy="70"
                                    r={r}
                                    fill="none"
                                    stroke="#E2E8F0"
                                    strokeWidth={activeDonutPart === 'left' ? '18' : '14'}
                                    className="transition-all duration-200 cursor-pointer"
                                    onMouseEnter={() => setActiveDonutPart('left')}
                                    onClick={() => setActiveDonutPart('left')}
                                  />
                                  <circle
                                    cx="70"
                                    cy="70"
                                    r={r}
                                    fill="none"
                                    stroke="#0D3050"
                                    strokeWidth={activeDonutPart === 'done' ? '18' : '14'}
                                    strokeDasharray={circ}
                                    strokeDashoffset={dashOffset}
                                    strokeLinecap="butt"
                                    className="transition-all duration-200 cursor-pointer"
                                    onMouseEnter={() => setActiveDonutPart('done')}
                                    onClick={() => setActiveDonutPart('done')}
                                  />
                                </svg>
                                <div className="absolute flex flex-col items-center pointer-events-none">
                                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                                    {activeDonutPart === 'done' ? `${aktual}%` : `${sisaPct}%`}
                                  </span>
                                  <span className="text-[10px] font-semibold text-slate-500 mt-1">
                                    {activeDonutPart === 'done' ? 'Selesai' : 'Sisa'}
                                  </span>
                                </div>
                              </div>
                              <div className="mt-3 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveDonutPart('done')}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                                    activeDonutPart === 'done'
                                      ? 'bg-[#0D3050] text-white border-[#0D3050]'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  Selesai {aktual}%
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveDonutPart('left')}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                                    activeDonutPart === 'left'
                                      ? 'bg-slate-800 text-white border-slate-800'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  Sisa {sisaPct}%
                                </button>
                              </div>
                              <div className="mt-2 text-xs text-slate-500">
                                Target selesai {fmtFullShort(selectedDinasProject.estimasi_selesai)}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Two clickable summary rows */}
                      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden">
                        <button
                          type="button"
                          onClick={unifiedCard.onOpenAduan}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                            <span className="text-sm font-bold text-slate-900">
                              {unifiedCard.aduanCount} aduan warga
                            </span>
                            <span className="text-xs text-slate-500">
                              · {unifiedCard.aduanSub}
                            </span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>

                        <button
                          type="button"
                          onClick={unifiedCard.onOpenEval}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                            <span className="text-sm font-bold text-slate-900">
                              {unifiedCard.evalCount} evaluasi cacat (AI)
                            </span>
                            <span className="text-xs text-slate-500">
                              · {unifiedCard.evalSub}
                            </span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      </div>
                    </>
                  );
                })() : (
                  <>
                    <div className="rounded-[6px] border border-slate-200 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                      <div className="p-3.5 sm:p-4">
                        <div className="text-xs text-slate-600">Realisasi fisik</div>
                        <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                          {aktual}%
                        </div>
                      </div>
                      <div className="p-3.5 sm:p-4">
                        <div className="text-xs text-slate-600">Target rencana</div>
                        <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                          {target != null ? `${target}%` : '-'}
                        </div>
                      </div>
                      <div className="p-3.5 sm:p-4">
                        <div className="text-xs text-slate-600">Deviasi</div>
                        <div className={`text-xl font-bold tabular-nums mt-1 ${deviasi != null && deviasi < 0 ? 'text-[#B91C1C]' : 'text-slate-900'}`}>
                          {deviasi != null ? `${deviasi > 0 ? '+' : ''}${deviasi}%` : '-'}
                        </div>
                      </div>
                    </div>

                    {/* Single Progress Bar with Target Marker */}
                    <div className="space-y-1.5">
                      <div className="relative h-2.5 w-full bg-slate-100 rounded-[4px]">
                        <div
                          className="h-full bg-[#0D3050] rounded-[4px] transition-all duration-300"
                          style={{ width: `${aktual}%` }}
                        />
                        {target != null && (
                          <div
                            title={`Target rencana: ${target}%`}
                            className={`absolute -top-[3px] w-[2px] h-4 ${isLate ? 'bg-[#B91C1C]' : 'bg-[#0D3050]'}`}
                            style={{ left: `calc(${target}% - 1px)` }}
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                        <span>0%</span>
                        <span>100%</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Inline APBD Edit Form with Validation & Confirmation */}
              {isEditingApbd && (
                <div className="rounded-[8px] border border-slate-200 bg-white shadow-sm overflow-hidden">
                  {/* Header */}
                  <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-heading text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                        Ubah data APBD
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 break-words">
                        {selectedDinasProject.nama_proyek}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingApbd(false);
                        setApbdConfirmStep(false);
                        setApbdError(null);
                      }}
                      aria-label="Tutup form ubah data APBD"
                      className="p-1.5 rounded-[6px] text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {apbdError && (
                    <div className="mx-5 sm:mx-6 mt-4 p-2.5 rounded-[6px] bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
                      {apbdError}
                    </div>
                  )}

                  {!apbdConfirmStep ? (
                    <form onSubmit={handleRequestApbdConfirm}>
                      <div className="px-5 sm:px-6 py-5 space-y-5 text-xs">
                        {/* Section: Anggaran */}
                        <div className="space-y-3">
                          <div className="text-xs font-semibold text-slate-500">
                            Anggaran
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="block space-y-1.5">
                              <span className="font-bold text-slate-900 block">Pagu anggaran</span>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 select-none pointer-events-none">
                                  Rp
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  required
                                  value={Number(apbdForm.anggaran || 0).toLocaleString('id-ID')}
                                  onChange={(e) => {
                                    const digits = e.target.value.replace(/[^\d]/g, '');
                                    setApbdForm((prev) => ({
                                      ...prev,
                                      anggaran: digits ? Number(digits) : 0,
                                    }));
                                  }}
                                  className="w-full pl-9 pr-3 py-2.5 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#0D3050]"
                                />
                              </div>
                              <span className="block text-[11px] text-slate-500 tabular-nums">
                                Nilai tersimpan: Rp {Number(selectedDinasProject.anggaran || 0).toLocaleString('id-ID')}
                              </span>
                            </label>

                            <label className="block space-y-1.5">
                              <span className="font-bold text-slate-900 block">Sumber dana</span>
                              <input
                                type="text"
                                value={apbdForm.sumber_dana}
                                onChange={(e) => setApbdForm((prev) => ({ ...prev, sumber_dana: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0D3050]"
                              />
                            </label>
                          </div>
                        </div>

                        {/* Section: Kontrak */}
                        <div className="space-y-3">
                          <div className="text-xs font-semibold text-slate-500">
                            Kontrak
                          </div>
                          <label className="block space-y-1.5">
                            <span className="font-bold text-slate-900 block">Nomor kontrak LPSE</span>
                            <input
                              type="text"
                              value={apbdForm.nomor_kontrak_lpse}
                              onChange={(e) => setApbdForm((prev) => ({ ...prev, nomor_kontrak_lpse: e.target.value }))}
                              className="w-full px-3 py-2.5 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 font-mono outline-none focus:border-[#0D3050]"
                            />
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="block space-y-1.5">
                              <span className="font-bold text-slate-900 block">Kontraktor pelaksana</span>
                              <input
                                type="text"
                                value={apbdForm.kontraktor_pelaksana}
                                onChange={(e) => setApbdForm((prev) => ({ ...prev, kontraktor_pelaksana: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0D3050]"
                              />
                            </label>
                            <label className="block space-y-1.5">
                              <span className="font-bold text-slate-900 block">Pejabat Pembuat Komitmen (PPK)</span>
                              <input
                                type="text"
                                value={apbdForm.pejabat_pembuat_komitmen}
                                onChange={(e) => setApbdForm((prev) => ({ ...prev, pejabat_pembuat_komitmen: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 outline-none focus:border-[#0D3050]"
                              />
                            </label>
                          </div>
                        </div>

                        {/* Divider + Alasan perubahan */}
                        <div className="pt-4 border-t border-slate-200 space-y-1.5">
                          <label className="block space-y-1.5">
                            <span className="font-bold text-slate-900 block">Alasan perubahan</span>
                            <textarea
                              rows={3}
                              required
                              value={apbdForm.catatan_perubahan}
                              onChange={(e) => setApbdForm((prev) => ({ ...prev, catatan_perubahan: e.target.value }))}
                              placeholder="Dasar penyesuaian, misalnya nomor adendum"
                              className="w-full px-3 py-2.5 rounded-[6px] border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0D3050]"
                            />
                            <span className="block text-[11px] text-slate-500">
                              Minimal 10 karakter. Tercatat di jejak audit.
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Footer */}
                      <div className="px-5 sm:px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => setIsEditingApbd(false)}
                          className="px-4 py-2 rounded-[6px] border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-900 cursor-pointer transition-colors"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="px-5 py-2 rounded-[6px] bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                        >
                          Tinjau perubahan
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="px-5 sm:px-6 py-5 space-y-4 text-xs">
                      <p className="text-slate-700">
                        Pastikan perubahan data APBD berikut sudah benar. Sistem akan mencatat nama pengguna, waktu, nilai lama, dan nilai baru di jejak audit.
                      </p>
                      <div className="bg-slate-50 rounded-[6px] border border-slate-200 p-3.5 space-y-1.5 tabular-nums">
                        <div><span className="text-slate-500">Pagu anggaran:</span> <strong>Rp {Number(selectedDinasProject.anggaran || 0).toLocaleString('id-ID')}</strong> → <strong>Rp {Number(apbdForm.anggaran).toLocaleString('id-ID')}</strong></div>
                        <div><span className="text-slate-500">Sumber dana:</span> {selectedDinasProject.sumber_dana || '-'} → <strong>{apbdForm.sumber_dana || '-'}</strong></div>
                        <div><span className="text-slate-500">Nomor kontrak LPSE:</span> <span className="font-mono">{selectedDinasProject.nomor_kontrak_lpse || '-'}</span> → <strong className="font-mono">{apbdForm.nomor_kontrak_lpse || '-'}</strong></div>
                        <div><span className="text-slate-500">Kontraktor pelaksana:</span> {selectedDinasProject.kontraktor_pelaksana || '-'} → <strong>{apbdForm.kontraktor_pelaksana || '-'}</strong></div>
                        <div><span className="text-slate-500">PPK:</span> {selectedDinasProject.pejabat_pembuat_komitmen || '-'} → <strong>{apbdForm.pejabat_pembuat_komitmen || '-'}</strong></div>
                        <div><span className="text-slate-500">Alasan perubahan:</span> {apbdForm.catatan_perubahan}</div>
                      </div>
                      <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => setApbdConfirmStep(false)}
                          disabled={isSavingApbd}
                          className="px-4 py-2 rounded-[6px] border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-900 cursor-pointer disabled:opacity-60 transition-colors"
                        >
                          Kembali
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmSaveApbd}
                          disabled={isSavingApbd}
                          className="px-5 py-2 rounded-[6px] bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60 transition-colors"
                        >
                          {isSavingApbd ? 'Menyimpan...' : 'Konfirmasi & simpan'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bottom Action Bar */}
              <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenApbdEdit(selectedDinasProject)}
                  disabled={isLockedFho}
                  title={isLockedFho ? 'Proyek selesai (FHO) terkunci untuk audit' : 'Ubah data APBD proyek ini'}
                  className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors inline-flex items-center justify-center"
                >
                  {isLockedFho ? 'Data APBD terkunci (FHO)' : 'Ubah data APBD'}
                </button>
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                  {canPrintProjectRapor(selectedDinasProject) && (
                    <button
                      type="button"
                      onClick={() => handlePrintRapor(selectedDinasProject.id)}
                      disabled={printLoadingKey === `rapor-${selectedDinasProject.id}`}
                      className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer transition-colors inline-flex items-center justify-center"
                    >
                      {printLoadingKey === `rapor-${selectedDinasProject.id}` ? 'Memuat...' : 'Cetak rapor'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowActionPanels((v) => !v)}
                    className={`w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors inline-flex items-center justify-center ${
                      isLate || isRisk
                        ? 'bg-[#0D3050] hover:bg-[#0B2540] text-white'
                        : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    {showActionPanels
                      ? 'Sembunyikan eskalasi & revisi'
                      : isLate || isRisk
                        ? 'Buka eskalasi & revisi'
                        : 'Ajukan revisi jadwal'}
                  </button>
                </div>
              </div>

              {/* Alur Persetujuan B (APBD) & A (Revisi Jadwal) */}
              <ProjectApprovalActions
                projectId={selectedDinasProject.id}
                projectName={selectedDinasProject.nama_proyek}
                currentAnggaran={selectedDinasProject.anggaran}
                currentSumberDana={selectedDinasProject.sumber_dana}
                currentNomorKontrak={selectedDinasProject.nomor_kontrak_lpse}
                currentTargetSelesai={selectedDinasProject.estimasi_selesai}
              />
            </div>
          );
        })() : (
          <div className="p-4 rounded-[6px] bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Tidak ada proyek berstatus berisiko atau terlambat yang berada di bawah tanggung jawab instansi Anda.
          </div>
        )
      )}

      {/* Daftar Proyek Berisiko / Terlambat (Mode Pimpinan - Redesigned Clean Rows) */}
      {mode === 'pimpinan' && (delayedProjects.length === 0 ? (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          Tidak ada proyek berstatus berisiko atau terlambat berdasarkan jadwal rencana saat ini.
        </div>
      ) : (
        <div className="space-y-4">
          {lateProjects.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-2.5 bg-[#FEF2F2] border-b border-[#FEE2E2] text-xs font-bold text-[#B91C1C]">
                {lateProjects.length} terlambat
              </div>
              <div className="divide-y divide-slate-100">
                {lateProjects.map((p) => {
                  const gap = getGap(p);
                  const aktual = Math.max(0, Math.min(100, Math.round(Number(p.progres_persen || 0))));
                  const hasTarget = p.progres_rencana != null;
                  const targetNum = hasTarget ? Math.max(0, Math.min(100, Math.round(Number(p.progres_rencana)))) : null;
                  return (
                    <div
                      key={p.id}
                      className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_96px_64px] items-center gap-3"
                    >
                      <div className="text-xs sm:text-[13px] font-bold text-slate-900 truncate" title={p.nama_proyek}>
                        {p.nama_proyek}
                      </div>
                      <div className="relative h-2 rounded-full bg-slate-100 overflow-visible">
                        <div
                          className="h-full rounded-full bg-[#B91C1C]"
                          style={{ width: `${aktual}%` }}
                        />
                        {targetNum !== null && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-0.5 w-[2px] h-3 rounded-full bg-slate-800"
                            style={{ left: `${targetNum}%` }}
                          />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums md:text-right whitespace-nowrap">
                        {aktual}% dari {targetNum !== null ? `${targetNum}%` : '-'}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#B91C1C] tabular-nums md:text-right whitespace-nowrap">
                        -{Math.abs(gap)}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {riskProjects.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-2.5 bg-[#FFFBEB] border-b border-[#FEF3C7] text-xs font-bold text-[#92400E]">
                {riskProjects.length} berisiko
              </div>
              <div className="divide-y divide-slate-100">
                {riskProjects.map((p) => {
                  const gap = getGap(p);
                  const aktual = Math.max(0, Math.min(100, Math.round(Number(p.progres_persen || 0))));
                  const hasTarget = p.progres_rencana != null;
                  const targetNum = hasTarget ? Math.max(0, Math.min(100, Math.round(Number(p.progres_rencana)))) : null;
                  return (
                    <div
                      key={p.id}
                      className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_96px_64px] items-center gap-3"
                    >
                      <div className="text-xs sm:text-[13px] font-bold text-slate-900 truncate" title={p.nama_proyek}>
                        {p.nama_proyek}
                      </div>
                      <div className="relative h-2 rounded-full bg-slate-100 overflow-visible">
                        <div
                          className="h-full rounded-full bg-[#9A5B13]"
                          style={{ width: `${aktual}%` }}
                        />
                        {targetNum !== null && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-0.5 w-[2px] h-3 rounded-full bg-slate-800"
                            style={{ left: `${targetNum}%` }}
                          />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums md:text-right whitespace-nowrap">
                        {aktual}% dari {targetNum !== null ? `${targetNum}%` : '-'}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#92400E] tabular-nums md:text-right whitespace-nowrap">
                        -{Math.abs(gap)}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Unified Rapor Evaluasi Proyek Bar (Mode Pimpinan) */}
      {mode === 'pimpinan' && (
        <div className="bg-white rounded-2xl border border-slate-200 px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-extrabold text-slate-900">Rapor evaluasi proyek</div>
            <div className="text-xs text-slate-500">Cetak sebagai PDF</div>
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Pilih Proyek untuk Rapor Evaluasi"
              value={raporProjectId || projects[0]?.id || 0}
              onChange={(e) => setRaporProjectId(Number(e.target.value))}
              className="w-full sm:w-auto sm:max-w-[230px] min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.nama_proyek}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handlePrintRapor(raporProjectId || delayedProjects[0]?.id || projects[0]?.id || 0)}
              disabled={printLoadingKey?.startsWith('rapor-') || projects.length === 0}
              className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl bg-[#0E3A5D] hover:bg-[#0B2C47] text-white text-xs font-bold disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap"
            >
              {printLoadingKey?.startsWith('rapor-') ? 'Memuat...' : 'Cetak rapor proyek'}
            </button>
            <button
              type="button"
              onClick={() => setShowActionPanels((v) => !v)}
              className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              {showActionPanels ? 'Sembunyikan eskalasi & revisi' : 'Buka eskalasi & revisi'}
            </button>
          </div>
        </div>
      )}

      {/* Cetak Rapor Evaluasi Proyek (Mode Dinas only - Pimpinan uses unified bar above) */}
      {showActionPanels && mode !== 'pimpinan' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#184C78]/20 bg-[#EBF4FB]/60 p-3">
          <div className="text-xs font-bold text-[#184C78]">Cetak Rapor Evaluasi Proyek (PDF)</div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pilih Proyek untuk Rapor Evaluasi"
              value={raporProjectId || projects[0]?.id || 0}
              onChange={(e) => setRaporProjectId(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs max-w-[220px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.nama_proyek}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handlePrintRapor(raporProjectId || projects[0]?.id || 0)}
              disabled={printLoadingKey?.startsWith('rapor-') || projects.length === 0}
              className="px-3 py-1.5 rounded-lg bg-[#184C78] hover:bg-[#12395b] text-white text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printLoadingKey?.startsWith('rapor-') ? 'Memuat...' : 'Cetak Rapor Proyek'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Antrean Aduan Keterlambatan & Form Eskalasi (Admin Dinas) */}
      {showActionPanels && mode === 'dinas' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h4 className="text-xs font-bold text-[#184C78] flex items-center gap-1.5">
              <FileWarning className="w-3.5 h-3.5 text-amber-600" />
              <span>Antrean Verifikasi Aduan Keterlambatan ({delayComplaints.length})</span>
            </h4>
            {delayComplaints.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada aduan keterlambatan yang menunggu verifikasi.</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {delayComplaints.map((r) => (
                  <div key={r.id} className="p-2.5 bg-white rounded-lg border border-slate-200 text-xs space-y-1.5">
                    <div className="font-semibold text-slate-800">{r.nama_proyek}</div>
                    <p className="text-slate-600 text-[11px]">{r.isi_laporan}</p>
                    <button
                      type="button"
                      disabled={verifyingId === r.id}
                      onClick={() => handleVerifyComplaint(r.id)}
                      className="px-2.5 py-1 rounded bg-[#184C78] text-white text-[11px] font-semibold hover:bg-[#12395b] disabled:opacity-60 cursor-pointer flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>{verifyingId === r.id ? 'Memverifikasi...' : 'Verifikasi Aduan'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleCreateEscalation} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <h4 className="text-xs font-bold text-[#184C78] flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-[#184C78]" />
              <span>Kirim Eskalasi ke Kontraktor</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={escProjectId}
                onChange={(e) => setEscProjectId(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.nama_proyek}</option>
                ))}
              </select>
              <select
                value={escJenis}
                onChange={(e) => setEscJenis(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="teguran_lisan">Teguran Lisan</option>
                <option value="teguran_tertulis">Teguran Tertulis</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>
            <input
              type="date"
              value={escTenggat}
              onChange={(e) => setEscTenggat(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              title="Tenggat respon kontraktor"
            />
            <textarea
              rows={2}
              value={escCatatan}
              onChange={(e) => setEscCatatan(e.target.value)}
              placeholder="Catatan teguran resmi untuk kontraktor pelaksana (minimal 10 karakter)..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
            {escFeedback && <p className="text-[11px] font-medium text-[#184C78]">{escFeedback}</p>}
            <button
              type="submit"
              disabled={isSubmittingEsc}
              className="px-3 py-1.5 rounded-lg bg-[#E67E22] hover:bg-[#cf6d17] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {isSubmittingEsc ? 'Mengirim...' : 'Terbitkan Eskalasi'}
            </button>
          </form>

          <form onSubmit={handleUpdateSchedule} className="lg:col-span-2 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h4 className="text-xs font-bold text-[#184C78] flex items-center gap-1.5">
              <CalendarRange className="w-3.5 h-3.5 text-[#184C78]" />
              <span>Kelola Jadwal, Bobot & Realisasi Tahapan</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                aria-label="Pilih Proyek Jadwal"
                value={schedProjectId}
                onChange={(e) => setSchedProjectId(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.nama_proyek}</option>
                ))}
              </select>
              <select
                aria-label="Pilih Tahapan Jadwal"
                value={schedTahapanId}
                onChange={(e) => handleSelectStage(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                {schedStages.length === 0 ? (
                  <option value={0}>Belum ada tahapan</option>
                ) : (
                  schedStages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama_tahap} ({s.progres_persen}%)
                    </option>
                  ))
                )}
              </select>
              <input
                type="number"
                min={0}
                max={100}
                aria-label="Bobot Tahapan (%)"
                placeholder="Bobot (%)"
                value={schedBobot}
                onChange={(e) => setSchedBobot(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <label className="flex flex-col gap-1 text-slate-600">
                <span>Rencana Mulai</span>
                <input
                  type="date"
                  value={schedRencanaMulai}
                  onChange={(e) => setSchedRencanaMulai(e.target.value)}
                  className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                />
              </label>
              <label className="flex flex-col gap-1 text-slate-600">
                <span>Rencana Selesai</span>
                <input
                  type="date"
                  value={schedRencanaSelesai}
                  onChange={(e) => setSchedRencanaSelesai(e.target.value)}
                  className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                />
              </label>
              <label className="flex flex-col gap-1 text-slate-600">
                <span>Realisasi Mulai</span>
                <input
                  type="date"
                  value={schedRealisasiMulai}
                  onChange={(e) => setSchedRealisasiMulai(e.target.value)}
                  className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                />
              </label>
              <label className="flex flex-col gap-1 text-slate-600">
                <span>Realisasi Selesai</span>
                <input
                  type="date"
                  value={schedRealisasiSelesai}
                  onChange={(e) => setSchedRealisasiSelesai(e.target.value)}
                  className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                />
              </label>
            </div>
            <input
              type="text"
              value={schedAlasan}
              onChange={(e) => setSchedAlasan(e.target.value)}
              placeholder="Alasan revisi jadwal (wajib min. 10 karakter jika jadwal rencana diubah saat proyek berjalan)"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
            {schedFeedback && <p className="text-[11px] font-medium text-[#184C78]">{schedFeedback}</p>}
            <button
              type="submit"
              disabled={isSubmittingSched || schedTahapanId === 0}
              className="px-3 py-1.5 rounded-lg bg-[#184C78] hover:bg-[#12395b] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {isSubmittingSched ? 'Menyimpan...' : 'Simpan Jadwal Tahapan'}
            </button>
          </form>
        </div>
      )}

      {/* Riwayat Eskalasi & Revisi Jadwal */}
      {showActionPanels && (
      <div className="bg-white rounded-2xl border border-slate-200 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        <div className="p-5 space-y-2.5">
          <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
            Riwayat eskalasi kontraktor ({escalations.length})
          </h4>
          {escalations.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada eskalasi kontraktor yang tercatat.</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {escalations.map((esc) => (
                <div key={esc.id} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 truncate">{esc.nama_proyek || `Proyek #${esc.proyek_id}`}</span>
                    {mode === 'dinas' ? (
                      <select aria-label={`Status eskalasi ${esc.id}`} value={esc.status} onChange={async (event) => {
                        const next = event.target.value as EskalasiKontraktorItem['status'];
                        await apiService.updateEscalation(esc.id, { status: next });
                        await loadMonitoringData();
                      }} className="px-2 py-1 rounded border border-slate-300 bg-white text-[10px] font-bold">
                        {(['terkirim', 'terverifikasi', 'direspon', 'selesai'] as const).map((status) => <option key={status} value={status}>{status}</option>)}
                      </select>
                    ) : <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">{esc.status}</span>}
                  </div>
                  <div className="text-[11px] text-slate-600 whitespace-pre-line">{esc.catatan}</div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {esc.jenis === 'teguran_tertulis' ? 'Teguran Tertulis' : esc.jenis === 'teguran_lisan' ? 'Teguran Lisan' : 'Eskalasi Lainnya'}
                    </span>
                    {esc.jenis === 'teguran_tertulis' && (
                      <button
                        type="button"
                        onClick={() => handlePrintSuratTeguran(esc.id)}
                        disabled={printLoadingKey === `surat-${esc.id}`}
                        className="px-2 py-1 rounded-lg border border-[#184C78]/30 bg-[#EBF4FB] text-[10px] font-bold text-[#184C78] hover:bg-[#d9ebf8] disabled:opacity-60 cursor-pointer flex items-center gap-1"
                      >
                        <Printer className="w-3 h-3" />
                        <span>{printLoadingKey === `surat-${esc.id}` ? 'Memuat...' : 'Cetak Surat Teguran'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
              Riwayat revisi jadwal
            </h4>
            <select
              value={selectedProjForRevision}
              onChange={(e) => setSelectedProjForRevision(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] max-w-[190px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.nama_proyek}</option>
              ))}
            </select>
          </div>
          {revisions.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada revisi jadwal pada proyek terpilih.</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {revisions.map((rev) => (
                <div key={rev.id} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-0.5">
                  <div className="font-semibold text-slate-800">{rev.nama_tahap || `Tahap #${rev.tahapan_id}`}</div>
                  <div className="text-[11px] text-slate-600">{rev.tanggal_lama} -&gt; {rev.tanggal_baru}</div>
                  <div className="text-[11px] text-slate-500 italic">{rev.alasan}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      )}
      {printDoc?.type === 'surat' && (
        <PrintPreviewModal
          isOpen={true}
          title={printDoc.title}
          onClose={() => setPrintDoc(null)}
        >
          <SuratTeguranDocument data={printDoc.data} />
        </PrintPreviewModal>
      )}
      {printDoc?.type === 'rapor' && (
        <PrintPreviewModal
          isOpen={true}
          title={printDoc.title}
          onClose={() => setPrintDoc(null)}
        >
          <RaporEvaluasiDocument data={printDoc.data} />
        </PrintPreviewModal>
      )}
    </div>
  );
};
