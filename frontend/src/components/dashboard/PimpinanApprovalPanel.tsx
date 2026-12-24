import React, { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Calendar,
  Banknote,
  Paperclip,
  RefreshCw,
} from 'lucide-react';
import { apiService } from '../../services/api';
import type { ApbdPengajuanItem, RevisiJadwalPengajuanItem } from '../../types';

interface PimpinanApprovalPanelProps {
  onPendingCountChange?: (count: number) => void;
}

const formatRupiah = (val: string | number | null | undefined): string => {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
};

const formatFieldLabel = (key: string): string => {
  if (key === 'anggaran') return 'Pagu Anggaran';
  if (key === 'sumber_dana') return 'Sumber Dana';
  if (key === 'nomor_kontrak_lpse') return 'Nomor Kontrak LPSE';
  return key;
};

const formatDateId = (iso?: string | null): string => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

export const PimpinanApprovalPanel: React.FC<PimpinanApprovalPanelProps> = ({
  onPendingCountChange,
}) => {
  const [apbdList, setApbdList] = useState<ApbdPengajuanItem[]>([]);
  const [revisiList, setRevisiList] = useState<RevisiJadwalPengajuanItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'menunggu' | 'disetujui' | 'ditolak' | ''>('menunggu');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [activeDecision, setActiveDecision] = useState<{
    kind: 'apbd' | 'revisi';
    id: number;
    action: 'setujui' | 'tolak';
    title: string;
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [apbd, revisi, summary] = await Promise.all([
        apiService.listApbdPengajuan(statusFilter ? { status: statusFilter } : undefined),
        apiService.listRevisiJadwalPengajuan(statusFilter ? { status: statusFilter } : undefined),
        apiService.getApprovalSummary().catch(() => null),
      ]);
      setApbdList(apbd);
      setRevisiList(revisi);
      if (summary && onPendingCountChange) {
        onPendingCountChange(summary.apbd_menunggu + summary.revisi_jadwal_menunggu);
      } else if (statusFilter === 'menunggu' && onPendingCountChange) {
        onPendingCountChange(apbd.length + revisi.length);
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat daftar pengajuan persetujuan.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onPendingCountChange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const submitDecision = async () => {
    if (!activeDecision) return;
    if (activeDecision.action === 'tolak' && decisionReason.trim().length < 10) {
      setToast({ type: 'err', msg: 'Alasan penolakan wajib diisi minimal 10 karakter.' });
      return;
    }

    setSubmitting(true);
    setToast(null);
    try {
      if (activeDecision.kind === 'apbd') {
        await apiService.decideApbdPengajuan(activeDecision.id, {
          keputusan: activeDecision.action,
          alasan: decisionReason.trim() || undefined,
        });
      } else {
        await apiService.decideRevisiJadwalPengajuan(activeDecision.id, {
          keputusan: activeDecision.action,
          alasan: decisionReason.trim() || undefined,
        });
      }
      setToast({
        type: 'ok',
        msg:
          activeDecision.action === 'setujui'
            ? `Pengajuan "${activeDecision.title}" berhasil disetujui.`
            : `Pengajuan "${activeDecision.title}" telah ditolak.`,
      });
      setActiveDecision(null);
      setDecisionReason('');
      await loadData();
    } catch (err: any) {
      setToast({ type: 'err', msg: err?.message || 'Gagal memproses keputusan.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0F2A47]">
            Persetujuan Perubahan APBD &amp; Revisi Jadwal
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Tinjau pengajuan Admin Dinas sebelum perubahan ditayangkan ke publik. Penolakan wajib beralasan minimal 10 karakter.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
            {(
              [
                { id: 'menunggu', label: 'Menunggu' },
                { id: 'disetujui', label: 'Disetujui' },
                { id: 'ditolak', label: 'Ditolak' },
                { id: '', label: 'Semua' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id || 'all'}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 min-h-[44px] text-xs font-semibold transition-colors ${
                  statusFilter === opt.id
                    ? 'bg-[#1A4B76] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{toast.msg}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Memuat daftar pengajuan...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {/* B: Pengajuan Perubahan APBD */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Banknote className="w-5 h-5 text-[#1A4B76]" />
              <h3 className="text-sm sm:text-base font-bold text-[#0F2A47]">
                Perubahan APBD ({apbdList.length})
              </h3>
            </div>

            {apbdList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs sm:text-sm text-slate-500">
                Tidak ada pengajuan perubahan APBD pada filter ini.
              </div>
            ) : (
              apbdList.map((item) => (
                <article
                  key={`apbd-${item.id}`}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0F2A47]">
                        {item.nama_proyek || `Proyek #${item.proyek_id}`}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pengaju: {item.nama_pengaju || `User #${item.diajukan_oleh}`} · {formatDateId(item.created_at)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                        item.status === 'menunggu'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : item.status === 'disetujui'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-800 border border-red-200'
                      }`}
                    >
                      {item.status === 'menunggu' ? (
                        <Clock className="w-3 h-3" />
                      ) : item.status === 'disetujui' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      {item.status === 'menunggu'
                        ? 'Menunggu'
                        : item.status === 'disetujui'
                          ? 'Disetujui'
                          : 'Ditolak'}
                    </span>
                  </div>

                  {/* Diff table */}
                  <div className="border-t border-slate-100 pt-2 space-y-1.5">
                    {Object.entries(item.perubahan_json || {}).map(([key, diff]) => {
                      const isAnggaran = key === 'anggaran';
                      const selisih =
                        isAnggaran && diff.lama !== null && diff.baru !== null
                          ? Number(diff.baru) - Number(diff.lama)
                          : null;
                      return (
                        <div
                          key={key}
                          className="text-xs bg-slate-50 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                        >
                          <span className="font-semibold text-slate-700">{formatFieldLabel(key)}</span>
                          <div className="flex flex-wrap items-center gap-1.5 text-slate-800">
                            <span className="line-through text-slate-500">
                              {isAnggaran ? formatRupiah(diff.lama) : String(diff.lama ?? '-')}
                            </span>
                            <span>→</span>
                            <span className="font-bold text-[#1A4B76]">
                              {isAnggaran ? formatRupiah(diff.baru) : String(diff.baru ?? '-')}
                            </span>
                            {selisih !== null && !Number.isNaN(selisih) && (
                              <span
                                className={`text-[11px] font-semibold ${
                                  selisih >= 0 ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                ({selisih >= 0 ? '+' : ''}
                                {formatRupiah(selisih)})
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-slate-700">
                    <span className="font-semibold">Alasan:</span> {item.alasan}
                  </p>

                  {item.alasan_keputusan && (
                    <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                      <span className="font-semibold">Catatan keputusan:</span> {item.alasan_keputusan}
                    </p>
                  )}

                  {item.status === 'menunggu' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDecision({
                            kind: 'apbd',
                            id: item.id,
                            action: 'setujui',
                            title: item.nama_proyek || `APBD #${item.id}`,
                          });
                          setDecisionReason('');
                        }}
                        className="flex-1 min-h-[44px] rounded-lg bg-[#1A4B76] text-white text-xs font-semibold hover:bg-[#143b5e] transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Setujui Perubahan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDecision({
                            kind: 'apbd',
                            id: item.id,
                            action: 'tolak',
                            title: item.nama_proyek || `APBD #${item.id}`,
                          });
                          setDecisionReason('');
                        }}
                        className="flex-1 min-h-[44px] rounded-lg border border-red-300 text-red-700 bg-white text-xs font-semibold hover:bg-red-50 transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" />
                        Tolak
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </section>

          {/* A: Pengajuan Eskalasi & Revisi Jadwal */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#1A4B76]" />
              <h3 className="text-sm sm:text-base font-bold text-[#0F2A47]">
                Revisi Jadwal &amp; Eskalasi ({revisiList.length})
              </h3>
            </div>

            {revisiList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs sm:text-sm text-slate-500">
                Tidak ada pengajuan revisi jadwal pada filter ini.
              </div>
            ) : (
              revisiList.map((item) => (
                <article
                  key={`rev-${item.id}`}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#0F2A47]">
                        {item.nama_proyek || `Proyek #${item.proyek_id}`}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pengaju: {item.nama_pengaju || `User #${item.diajukan_oleh}`} · {formatDateId(item.created_at)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                        item.status === 'menunggu'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : item.status === 'disetujui'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-800 border border-red-200'
                      }`}
                    >
                      {item.status === 'menunggu'
                        ? 'Menunggu'
                        : item.status === 'disetujui'
                          ? 'Disetujui'
                          : 'Ditolak'}
                    </span>
                  </div>

                  <div className="text-xs bg-slate-50 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-slate-700">Target Selesai</span>
                    <div className="flex items-center gap-1.5">
                      <span className="line-through text-slate-500">{formatDateId(item.target_lama)}</span>
                      <span>→</span>
                      <span className="font-bold text-[#1A4B76]">{formatDateId(item.target_baru)}</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700">
                    <span className="font-semibold">Alasan:</span> {item.alasan}
                  </p>

                  {item.lampiran_url && (
                    <a
                      href={item.lampiran_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A4B76] hover:underline"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      Lihat lampiran pendukung
                    </a>
                  )}

                  {item.alasan_keputusan && (
                    <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                      <span className="font-semibold">Catatan keputusan:</span> {item.alasan_keputusan}
                    </p>
                  )}

                  {item.status === 'menunggu' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDecision({
                            kind: 'revisi',
                            id: item.id,
                            action: 'setujui',
                            title: item.nama_proyek || `Revisi #${item.id}`,
                          });
                          setDecisionReason('');
                        }}
                        className="flex-1 min-h-[44px] rounded-lg bg-[#1A4B76] text-white text-xs font-semibold hover:bg-[#143b5e] transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Setujui Revisi
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDecision({
                            kind: 'revisi',
                            id: item.id,
                            action: 'tolak',
                            title: item.nama_proyek || `Revisi #${item.id}`,
                          });
                          setDecisionReason('');
                        }}
                        className="flex-1 min-h-[44px] rounded-lg border border-red-300 text-red-700 bg-white text-xs font-semibold hover:bg-red-50 transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" />
                        Tolak
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </section>
        </div>
      )}

      {/* Decision Modal */}
      {activeDecision && (
        <div className="fixed inset-0 z-[1200] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md overflow-hidden shadow-xl">
            <div className="bg-[#1A4B76] px-5 py-4 text-white flex items-center gap-2">
              <FileText className="w-5 h-5" />
              <div>
                <h4 className="text-sm font-bold">
                  {activeDecision.action === 'setujui' ? 'Konfirmasi Persetujuan' : 'Tolak Pengajuan'}
                </h4>
                <p className="text-xs text-blue-100">{activeDecision.title}</p>
              </div>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                {activeDecision.action === 'tolak'
                  ? 'Alasan Penolakan (wajib minimal 10 karakter) *'
                  : 'Catatan Persetujuan (opsional)'}
              </label>
              <textarea
                rows={3}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder={
                  activeDecision.action === 'tolak'
                    ? 'Jelaskan alasan penolakan agar Admin Dinas dapat memperbaiki pengajuan...'
                    : 'Tambahkan catatan resmi jika diperlukan...'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A4B76]"
              />
              {activeDecision.action === 'tolak' && decisionReason.trim().length > 0 && decisionReason.trim().length < 10 && (
                <p className="text-xs text-red-600">
                  Minimal 10 karakter ({decisionReason.trim().length}/10).
                </p>
              )}
              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setActiveDecision(null);
                    setDecisionReason('');
                  }}
                  className="flex-1 min-h-[44px] rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={submitDecision}
                  className={`flex-1 min-h-[44px] rounded-lg text-white text-xs font-semibold disabled:opacity-50 ${
                    activeDecision.action === 'setujui'
                      ? 'bg-[#1A4B76] hover:bg-[#143b5e]'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {submitting
                    ? 'Memproses...'
                    : activeDecision.action === 'setujui'
                      ? 'Ya, Setujui'
                      : 'Ya, Tolak'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
