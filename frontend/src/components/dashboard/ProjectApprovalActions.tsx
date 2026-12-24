import React, { useEffect, useState, useCallback } from 'react';
import { Banknote, Calendar, Clock, CheckCircle2, XCircle, Paperclip } from 'lucide-react';
import { apiService } from '../../services/api';
import type { ApbdPengajuanItem, RevisiJadwalPengajuanItem } from '../../types';

interface ProjectApprovalActionsProps {
  projectId: number;
  projectName: string;
  currentAnggaran?: number | null;
  currentSumberDana?: string | null;
  currentNomorKontrak?: string | null;
  currentTargetSelesai?: string | null;
}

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

export const ProjectApprovalActions: React.FC<ProjectApprovalActionsProps> = ({
  projectId,
  projectName,
  currentAnggaran,
  currentSumberDana,
  currentNomorKontrak,
  currentTargetSelesai,
}) => {
  const [apbdItems, setApbdItems] = useState<ApbdPengajuanItem[]>([]);
  const [revisiItems, setRevisiItems] = useState<RevisiJadwalPengajuanItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [modal, setModal] = useState<'apbd' | 'revisi' | null>(null);
  const [anggaran, setAnggaran] = useState(String(currentAnggaran ?? ''));
  const [sumberDana, setSumberDana] = useState(currentSumberDana ?? '');
  const [nomorKontrak, setNomorKontrak] = useState(currentNomorKontrak ?? '');
  const [apbdAlasan, setApbdAlasan] = useState('');

  const [targetBaru, setTargetBaru] = useState('');
  const [revisiAlasan, setRevisiAlasan] = useState('');
  const [lampiran, setLampiran] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const [apbd, rev] = await Promise.all([
        apiService.listApbdPengajuan({ proyek_id: projectId }),
        apiService.listRevisiJadwalPengajuan({ proyek_id: projectId }),
      ]);
      setApbdItems(apbd);
      setRevisiItems(rev);
    } catch {
      // ignore silently if token expired or offline
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const pendingApbd = apbdItems.find((i) => i.status === 'menunggu');
  const latestApbd = apbdItems[0];
  const pendingRevisi = revisiItems.find((i) => i.status === 'menunggu');
  const latestRevisi = revisiItems[0];

  const handleSubmitApbd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (apbdAlasan.trim().length < 10) {
      setMsg({ type: 'err', text: 'Alasan perubahan APBD wajib minimal 10 karakter.' });
      return;
    }
    setSubmitting(true);
    setMsg(null);
    try {
      await apiService.submitApbdPengajuan(projectId, {
        anggaran: anggaran ? Number(anggaran) : undefined,
        sumber_dana: sumberDana.trim() || undefined,
        nomor_kontrak_lpse: nomorKontrak.trim() || undefined,
        alasan: apbdAlasan.trim(),
      });
      setMsg({
        type: 'ok',
        text: 'Pengajuan perubahan APBD terkirim — Menunggu persetujuan Pimpinan.',
      });
      setModal(null);
      setApbdAlasan('');
      await fetchStatus();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Gagal mengajukan perubahan APBD.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRevisi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetBaru) {
      setMsg({ type: 'err', text: 'Pilih target tanggal selesai baru.' });
      return;
    }
    if (revisiAlasan.trim().length < 10) {
      setMsg({ type: 'err', text: 'Alasan revisi jadwal wajib minimal 10 karakter.' });
      return;
    }
    setSubmitting(true);
    setMsg(null);
    try {
      await apiService.submitRevisiJadwalPengajuan(projectId, {
        target_baru: targetBaru,
        alasan: revisiAlasan.trim(),
        lampiran,
      });
      setMsg({
        type: 'ok',
        text: 'Pengajuan revisi jadwal terkirim — Menunggu persetujuan Pimpinan.',
      });
      setModal(null);
      setRevisiAlasan('');
      setLampiran(null);
      await fetchStatus();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Gagal mengajukan revisi jadwal.' });
    } finally {
      setSubmitting(false);
    }
  };

  const renderBadge = (status: string) => {
    if (status === 'menunggu') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3 h-3" /> Menunggu persetujuan
        </span>
      );
    }
    if (status === 'disetujui') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" /> Disetujui
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-800 border border-red-200">
        <XCircle className="w-3 h-3" /> Ditolak
      </span>
    );
  };

  return (
    <div className="border-t border-slate-200 pt-4 mt-4 space-y-3">
      {msg && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline font-semibold">
            Tutup
          </button>
        </div>
      )}

      {/* Status chips for latest B and A */}
      {!loading && (latestApbd || latestRevisi) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {latestApbd && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Pengajuan APBD terakhir</span>
                {renderBadge(latestApbd.status)}
              </div>
              {latestApbd.status === 'ditolak' && latestApbd.alasan_keputusan && (
                <p className="text-red-700">Alasan ditolak: {latestApbd.alasan_keputusan}</p>
              )}
            </div>
          )}
          {latestRevisi && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Revisi jadwal terakhir</span>
                {renderBadge(latestRevisi.status)}
              </div>
              <p className="text-slate-600">
                {formatDateId(latestRevisi.target_lama)} → {formatDateId(latestRevisi.target_baru)}
              </p>
              {latestRevisi.status === 'ditolak' && latestRevisi.alasan_keputusan && (
                <p className="text-red-700">Alasan ditolak: {latestRevisi.alasan_keputusan}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <button
          type="button"
          disabled={Boolean(pendingApbd)}
          onClick={() => {
            setAnggaran(String(currentAnggaran ?? ''));
            setSumberDana(currentSumberDana ?? '');
            setNomorKontrak(currentNomorKontrak ?? '');
            setApbdAlasan('');
            setMsg(null);
            setModal('apbd');
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg border border-[#1A4B76] text-[#1A4B76] bg-white text-xs font-semibold hover:bg-blue-50 disabled:opacity-50"
        >
          <Banknote className="w-4 h-4" />
          {pendingApbd ? 'APBD Menunggu Persetujuan' : 'Pengajuan APBD (Persetujuan)'}
        </button>

        <button
          type="button"
          disabled={Boolean(pendingRevisi)}
          onClick={() => {
            setTargetBaru('');
            setRevisiAlasan('');
            setLampiran(null);
            setMsg(null);
            setModal('revisi');
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg border border-slate-300 text-slate-700 bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
        >
          <Calendar className="w-4 h-4" />
          {pendingRevisi ? 'Revisi Jadwal Menunggu' : 'Pengajuan Revisi (Persetujuan)'}
        </button>
      </div>

      {/* Modal B: APBD */}
      {modal === 'apbd' && (
        <div className="fixed inset-0 z-[1200] bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitApbd}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-lg overflow-hidden shadow-xl"
          >
            <div className="bg-[#1A4B76] px-5 py-4 text-white">
              <h4 className="text-sm font-bold">Ajukan Perubahan Data APBD</h4>
              <p className="text-xs text-blue-100 mt-0.5">{projectName}</p>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Perubahan tidak langsung tayang. Pengajuan akan diverifikasi Pimpinan terlebih dahulu.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pagu Anggaran (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={anggaran}
                  onChange={(e) => setAnggaran(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Sumber Dana</label>
                  <input
                    type="text"
                    value={sumberDana}
                    onChange={(e) => setSumberDana(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">No. Kontrak LPSE</label>
                  <input
                    type="text"
                    value={nomorKontrak}
                    onChange={(e) => setNomorKontrak(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alasan Perubahan (min. 10 karakter) *
                </label>
                <textarea
                  rows={3}
                  value={apbdAlasan}
                  onChange={(e) => setApbdAlasan(e.target.value)}
                  placeholder="Jelaskan dasar penyesuaian anggaran / kontrak..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="flex-1 min-h-[44px] rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[44px] rounded-lg bg-[#1A4B76] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal A: Revisi Jadwal */}
      {modal === 'revisi' && (
        <div className="fixed inset-0 z-[1200] bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitRevisi}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-lg overflow-hidden shadow-xl"
          >
            <div className="bg-[#1A4B76] px-5 py-4 text-white">
              <h4 className="text-sm font-bold">Eskalasi &amp; Revisi Jadwal</h4>
              <p className="text-xs text-blue-100 mt-0.5">{projectName}</p>
            </div>
            <div className="p-5 space-y-3">
              {currentTargetSelesai && (
                <p className="text-xs text-slate-600">
                  Target selesai saat ini: <span className="font-semibold">{formatDateId(currentTargetSelesai)}</span>
                </p>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Selesai Baru *
                </label>
                <input
                  type="date"
                  required
                  value={targetBaru}
                  onChange={(e) => setTargetBaru(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alasan Revisi (min. 10 karakter) *
                </label>
                <textarea
                  rows={3}
                  value={revisiAlasan}
                  onChange={(e) => setRevisiAlasan(e.target.value)}
                  placeholder="Jelaskan kendala lapangan atau justifikasi teknis..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lampiran Pendukung (opsional, JPG/PNG/WebP/MP4)
                </label>
                <label className="flex items-center gap-2 min-h-[44px] px-3 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                  <Paperclip className="w-4 h-4 shrink-0" />
                  <span className="truncate">{lampiran ? lampiran.name : 'Pilih berkas lampiran...'}</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => setLampiran(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="flex-1 min-h-[44px] rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[44px] rounded-lg bg-[#1A4B76] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
