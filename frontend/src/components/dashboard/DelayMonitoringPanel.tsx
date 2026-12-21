import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, FileWarning, Send, ShieldCheck, RefreshCw } from 'lucide-react';
import type {
  EskalasiKontraktorItem,
  KeterlambatanStatsData,
  LaporanAduan,
  ProyekItem,
  RiwayatRevisiJadwalItem,
} from '../../types';
import { apiService } from '../../services/api';
import { DelayStatusBadge } from '../DelayStatusBadge';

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

  // Escalation form state (Dinas)
  const [escProjectId, setEscProjectId] = useState<number>(() => projects[0]?.id || 0);
  const [escJenis, setEscJenis] = useState<'teguran_lisan' | 'teguran_tertulis' | 'lainnya'>('teguran_tertulis');
  const [escCatatan, setEscCatatan] = useState('');
  const [escTenggat, setEscTenggat] = useState('');
  const [isSubmittingEsc, setIsSubmittingEsc] = useState(false);
  const [escFeedback, setEscFeedback] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [showActionPanels, setShowActionPanels] = useState<boolean>(mode === 'pimpinan');

  const loadMonitoringData = async () => {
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
  };

  useEffect(() => {
    loadMonitoringData();
  }, [projects.length]);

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
    <div className="bg-white rounded-2xl border border-[#DCE0E6] p-5 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="font-heading text-base font-bold text-[#184C78] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#E67E22]" />
            <span>Pemantauan Keterlambatan Proyek &amp; Eskalasi Kontraktor</span>
          </h3>
          <p className="text-[11px] text-[#6C757D]">Status dihitung otomatis dari jadwal vs progres</p>
        </div>
        <button
          type="button"
          onClick={loadMonitoringData}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#184C78] hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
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
                <DelayStatusBadge status={p.status_keterlambatan} hariTerlambat={p.hari_terlambat} compact />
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
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">{esc.status}</span>
                  </div>
                  <div className="text-[11px] text-slate-600">{esc.catatan}</div>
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
    </div>
  );
};
