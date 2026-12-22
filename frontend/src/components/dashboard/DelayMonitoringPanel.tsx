import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarRange, Clock, FileWarning, Send, ShieldCheck, RefreshCw, Printer } from 'lucide-react';
import type {
  EskalasiKontraktorItem,
  KeterlambatanStatsData,
  LaporanAduan,
  ProyekItem,
  RiwayatRevisiJadwalItem,
  SuratTeguranData,
  RaporProyekData,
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
import { DelayStatusBadge } from '../DelayStatusBadge';
import { PrintPreviewModal } from '../print/PrintPreviewModal';
import { SuratTeguranDocument } from '../print/SuratTeguranDocument';
import { RaporEvaluasiDocument } from '../print/RaporEvaluasiDocument';

type PrintDocState =
  | { type: 'surat'; title: string; data: SuratTeguranData }
  | { type: 'rapor'; title: string; data: RaporProyekData };

interface DelayMonitoringPanelProps {
  mode: 'dinas' | 'pimpinan';
  projects: ProyekItem[];
  reports?: LaporanAduan[];
  onRefresh?: () => void;
}

export const DelayMonitoringPanel: React.FC<DelayMonitoringPanelProps> = ({
  mode,
  projects,
  reports = [],
  onRefresh,
}) => {
  const [keterlambatanStats, setKeterlambatanStats] = useState<KeterlambatanStatsData | null>(null);
  const [escalations, setEscalations] = useState<EskalasiKontraktorItem[]>([]);
  const [revisions, setRevisions] = useState<RiwayatRevisiJadwalItem[]>([]);
  const [selectedProjForRevision, setSelectedProjForRevision] = useState<number>(() => projects[0]?.id || 0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [printLoadingKey, setPrintLoadingKey] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintDocState | null>(null);
  const [raporProjectId, setRaporProjectId] = useState<number>(() => projects[0]?.id || 0);

  // Escalation form state (Dinas)
  const [escProjectId, setEscProjectId] = useState<number>(() => projects[0]?.id || 0);
  const [escJenis, setEscJenis] = useState<'teguran_lisan' | 'teguran_tertulis' | 'lainnya'>('teguran_tertulis');
  const [escCatatan, setEscCatatan] = useState('');
  const [escTenggat, setEscTenggat] = useState('');
  const [isSubmittingEsc, setIsSubmittingEsc] = useState(false);
  const [escFeedback, setEscFeedback] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [showActionPanels, setShowActionPanels] = useState<boolean>(mode === 'pimpinan');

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

  const loadMonitoringData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [statsRes, escRes] = await Promise.all([
        typeof apiService.getKeterlambatanStats === 'function' ? apiService.getKeterlambatanStats() : Promise.resolve(null),
        typeof apiService.getEscalations === 'function' ? apiService.getEscalations().catch(() => []) : Promise.resolve([]),
      ]);
      if (statsRes) setKeterlambatanStats(statsRes);
      if (Array.isArray(escRes)) setEscalations(escRes);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat data pemantauan keterlambatan.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = Promise.resolve().then(() => loadMonitoringData());
    void timer;
  }, [projects.length, loadMonitoringData]);

  useEffect(() => {
    if (projects.length === 0) return;
    const hasProject = (id: number) => projects.some((p) => p.id === id);
    const fallbackId = projects[0].id;
    if (!hasProject(raporProjectId)) setRaporProjectId(fallbackId);
    if (!hasProject(escProjectId)) setEscProjectId(fallbackId);
    if (!hasProject(schedProjectId)) setSchedProjectId(fallbackId);
    if (!hasProject(selectedProjForRevision)) setSelectedProjForRevision(fallbackId);
  }, [projects, raporProjectId, escProjectId, schedProjectId, selectedProjForRevision]);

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

  const delayedProjects = projects.filter(
    (p) => p.status_keterlambatan === 'terlambat' || p.status_keterlambatan === 'berisiko'
  );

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
    setPrintError(null);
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
      setPrintError(err?.message || 'Gagal memuat Surat Teguran Kontraktor.');
    } finally {
      setPrintLoadingKey(null);
    }
  };

  const handlePrintRapor = async (projectId: number) => {
    if (!projectId) {
      setPrintError('Pilih proyek terlebih dahulu.');
      return;
    }
    setPrintError(null);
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
      setPrintError(err?.message || 'Gagal memuat Rapor Evaluasi Proyek.');
    } finally {
      setPrintLoadingKey(null);
    }
  };

  const handleVerifyComplaint = async (reportId: number) => {
    setVerifyingId(reportId);
    try {
      await apiService.verifyReport(reportId, {
        status_tindak_lanjut: 'terverifikasi',
        tanggapan_dinas: 'Diverifikasi oleh tim pengawas lapangan terhadap jadwal progres proyek.',
      });
      await loadMonitoringData();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memverifikasi aduan.');
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <div className="bg-white rounded-[20px] border border-[rgba(11,18,32,0.08)] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(11,18,32,0.08)] pb-3">
        <div>
          <h3 className="font-heading text-base font-extrabold text-[#0B1220] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#8A5300]" />
            <span>Pemantauan Keterlambatan Proyek &amp; Eskalasi Kontraktor</span>
          </h3>
          <p className="text-[11px] text-[#525C6D]">Status dihitung otomatis dari jadwal vs progres • Berdasarkan aturan</p>
        </div>
        <button
          type="button"
          onClick={loadMonitoringData}
          className="px-3.5 py-1.5 rounded-full border border-[rgba(11,18,32,0.12)] text-xs font-semibold text-[#0B1220] hover:bg-[#EEF2F8] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {printError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{printError}</span>
        </div>
      )}

      {/* Ringkasan Agregat Backend untuk Pimpinan (per Dinas & per Kecamatan) */}
      {mode === 'pimpinan' && keterlambatanStats && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <h4 className="text-xs font-bold text-[#184C78]">Rekap Keterlambatan per Dinas</h4>
            {keterlambatanStats.per_dinas.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada data proyek dinas.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {keterlambatanStats.per_dinas.map((d) => (
                  <div key={d.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-100">
                    <span className="font-semibold text-slate-800 truncate max-w-[55%]">{d.nama}</span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="text-emerald-700 font-bold">{d.tepat_waktu} Tepat</span>
                      <span className="text-amber-700 font-bold">{d.berisiko} Risiko</span>
                      <span className="text-red-700 font-bold">{d.terlambat} Telat</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <h4 className="text-xs font-bold text-[#184C78]">Rekap Keterlambatan per Kecamatan</h4>
            {keterlambatanStats.per_kecamatan.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada data wilayah proyek.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs pr-1">
                {keterlambatanStats.per_kecamatan.map((k) => (
                  <div key={k.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-100">
                    <span className="font-semibold text-slate-800 truncate max-w-[55%]">{k.nama}</span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="text-emerald-700 font-bold">{k.tepat_waktu} Tepat</span>
                      <span className="text-amber-700 font-bold">{k.berisiko} Risiko</span>
                      <span className="text-red-700 font-bold">{k.terlambat} Telat</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Daftar Proyek Berisiko / Terlambat */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-[#184C78]">Proyek Berisiko &amp; Terlambat ({delayedProjects.length})</h4>
        {delayedProjects.length === 0 ? (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            Tidak ada proyek berstatus berisiko atau terlambat berdasarkan jadwal rencana saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {delayedProjects.map((p) => (
              <div key={p.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate">{p.nama_proyek}</div>
                  <div className="text-[11px] text-slate-500">
                    Aktual {p.progres_persen}% {p.progres_rencana != null ? `vs Rencana ${p.progres_rencana}%` : ''} • Kontraktor: {p.kontraktor_pelaksana || '-'}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <DelayStatusBadge status={p.status_keterlambatan} hariTerlambat={p.hari_terlambat} compact />
                  <button
                    type="button"
                    onClick={() => handlePrintRapor(p.id)}
                    disabled={printLoadingKey === `rapor-${p.id}`}
                    className="px-2 py-1 rounded-lg border border-[#184C78]/30 bg-white text-[10px] font-bold text-[#184C78] hover:bg-[#EBF4FB] disabled:opacity-60 cursor-pointer flex items-center gap-1"
                  >
                    <Printer className="w-3 h-3" />
                    <span>{printLoadingKey === `rapor-${p.id}` ? 'Memuat...' : 'Cetak Rapor'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#184C78]">Tindak Lanjut Eskalasi, Aduan &amp; Revisi Jadwal</span>
        <button
          type="button"
          onClick={() => setShowActionPanels((v) => !v)}
          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-[#184C78] hover:bg-slate-100 cursor-pointer"
        >
          {showActionPanels ? 'Sembunyikan Panel Detail' : 'Buka Panel Eskalasi & Revisi'}
        </button>
      </div>

      {/* Cetak Rapor Evaluasi Proyek (Admin Dinas/OPD & Pimpinan) */}
      {showActionPanels && (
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <h4 className="text-xs font-bold text-[#184C78]">Riwayat Eskalasi Kontraktor ({escalations.length})</h4>
          {escalations.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada eskalasi kontraktor yang tercatat.</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {escalations.map((esc) => (
                <div key={esc.id} className="p-2.5 bg-white rounded-lg border border-slate-200 text-xs space-y-1">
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

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[#184C78]">Riwayat Revisi Jadwal</h4>
            <select
              value={selectedProjForRevision}
              onChange={(e) => setSelectedProjForRevision(Number(e.target.value))}
              className="px-2 py-1 rounded border border-slate-300 bg-white text-[11px] max-w-[190px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.nama_proyek}</option>
              ))}
            </select>
          </div>
          {revisions.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada revisi jadwal rencana pada proyek terpilih.</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {revisions.map((rev) => (
                <div key={rev.id} className="p-2.5 bg-white rounded-lg border border-slate-200 text-xs space-y-0.5">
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
