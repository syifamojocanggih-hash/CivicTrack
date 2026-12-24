import React, { useEffect, useState, useCallback } from 'react';
import { Camera, CheckCircle2, RotateCcw, CalendarCheck, Upload } from 'lucide-react';
import { apiService } from '../../services/api';
import type { FhoDokumentasiItem } from '../../types';

interface FhoWorkflowPanelProps {
  evaluasiId: number;
  status: string;
  role: 'admin_dinas' | 'pimpinan_instansi' | 'warga';
  isReporter?: boolean;
  onUpdated?: (newStatus: string) => void;
}

export const FhoWorkflowPanel: React.FC<FhoWorkflowPanelProps> = ({
  evaluasiId,
  status,
  role,
  isReporter = false,
  onUpdated,
}) => {
  const [docs, setDocs] = useState<FhoDokumentasiItem[]>([]);
  const [catatan, setCatatan] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [alasan, setAlasan] = useState('');
  const [showDispute, setShowDispute] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadDocs = useCallback(async () => {
    try {
      const list = await apiService.getFhoDokumentasi(evaluasiId);
      setDocs(list);
    } catch {
      // ignore
    }
  }, [evaluasiId]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs, status]);

  const beforePhotos = docs.filter((d) => d.jenis_bukti !== 'sesudah');
  const afterPhotos = docs.filter((d) => d.jenis_bukti === 'sesudah');

  const handleSchedule = async () => {
    if (catatan.trim().length < 5) {
      setMsg({ type: 'err', text: 'Catatan jadwal perbaikan minimal 5 karakter.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiService.scheduleFhoRepair(evaluasiId, catatan.trim());
      setMsg({ type: 'ok', text: 'Perbaikan berhasil dijadwalkan.' });
      setCatatan('');
      onUpdated?.(res.status);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Gagal menjadwalkan perbaikan.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadAfter = async () => {
    if (!file) {
      setMsg({ type: 'err', text: 'Foto sesudah perbaikan wajib dipilih.' });
      return;
    }
    if (catatan.trim().length < 10) {
      setMsg({ type: 'err', text: 'Catatan penyelesaian minimal 10 karakter.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiService.submitFhoAfterProof(evaluasiId, {
        catatan: catatan.trim(),
        file,
      });
      setMsg({ type: 'ok', text: 'Bukti sesudah diunggah. Status: Perbaikan Selesai.' });
      setFile(null);
      setCatatan('');
      await loadDocs();
      onUpdated?.(res.status);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Gagal mengunggah bukti sesudah.' });
    } finally {
      setBusy(false);
    }
  };

  const handleWargaConfirm = async (keputusan: 'sudah_beres' | 'belum_beres') => {
    if (keputusan === 'belum_beres' && alasan.trim().length < 10) {
      setMsg({ type: 'err', text: 'Alasan sanggahan minimal 10 karakter.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiService.confirmFhoByReporter(evaluasiId, {
        keputusan,
        alasan: keputusan === 'belum_beres' ? alasan.trim() : undefined,
      });
      setMsg({
        type: 'ok',
        text:
          keputusan === 'sudah_beres'
            ? 'Terima kasih, konfirmasi Anda diteruskan ke Pimpinan.'
            : 'Sanggahan dikirim. Status dikembalikan ke Dijadwalkan.',
      });
      setShowDispute(false);
      setAlasan('');
      onUpdated?.(res.status);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Gagal mengirim konfirmasi.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePimpinanDecision = async (keputusan: 'tutup' | 'kembalikan') => {
    if (keputusan === 'kembalikan' && alasan.trim().length < 10) {
      setMsg({ type: 'err', text: 'Alasan pengembalian minimal 10 karakter.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiService.decideFhoByPimpinan(evaluasiId, {
        keputusan,
        alasan: alasan.trim() || undefined,
      });
      setMsg({
        type: 'ok',
        text:
          keputusan === 'tutup'
            ? 'Laporan evaluasi cacat (FHO) resmi ditutup.'
            : 'Laporan dikembalikan ke Dijadwalkan.',
      });
      setAlasan('');
      setShowDispute(false);
      onUpdated?.(res.status);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Gagal memproses keputusan Pimpinan.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-slate-200 pt-3 mt-3 space-y-3">
      {/* Before & After Photos */}
      {(beforePhotos.length > 0 || afterPhotos.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {beforePhotos.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-slate-600">Foto Sebelum</p>
              <a href={beforePhotos[0].url_file} target="_blank" rel="noreferrer" className="block">
                <img
                  src={beforePhotos[0].url_file}
                  alt="Bukti sebelum perbaikan"
                  className="w-full h-28 object-cover rounded-lg border border-slate-200"
                />
              </a>
            </div>
          )}
          {afterPhotos.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-emerald-700">Foto Sesudah Perbaikan</p>
              <a href={afterPhotos[afterPhotos.length - 1].url_file} target="_blank" rel="noreferrer" className="block">
                <img
                  src={afterPhotos[afterPhotos.length - 1].url_file}
                  alt="Bukti sesudah perbaikan"
                  className="w-full h-28 object-cover rounded-lg border border-emerald-200"
                />
              </a>
            </div>
          )}
        </div>
      )}

      {msg && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            msg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Admin Dinas actions */}
      {role === 'admin_dinas' &&
        (status === 'dilaporkan' ||
          status === 'menunggu_verifikasi' ||
          status === 'terverifikasi_perlu_tindak_lanjut') && (
          <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-xs font-semibold text-[#0F2A47]">Jadwalkan Perbaikan FHO</p>
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan penjadwalan perbaikan (min. 5 karakter)..."
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-xs bg-white"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleSchedule}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg bg-[#1A4B76] text-white text-xs font-semibold hover:bg-[#143b5e] disabled:opacity-50"
            >
              <CalendarCheck className="w-4 h-4" />
              {busy ? 'Menyimpan...' : 'Tandai Dijadwalkan'}
            </button>
          </div>
        )}

      {role === 'admin_dinas' && status === 'dijadwalkan' && (
        <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
          <p className="text-xs font-semibold text-[#0F2A47]">
            Unggah Foto Sesudah Perbaikan (wajib)
          </p>
          <label className="flex items-center gap-2 min-h-[44px] px-3 rounded-lg border border-dashed border-slate-300 bg-white text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
            <Camera className="w-4 h-4 shrink-0" />
            <span className="truncate">{file ? file.name : 'Pilih foto sesudah (JPG/PNG/WebP)...'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <textarea
            rows={2}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Catatan teknis penyelesaian (min. 10 karakter)..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleUploadAfter}
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg bg-[#1A4B76] text-white text-xs font-semibold hover:bg-[#143b5e] disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {busy ? 'Mengunggah...' : 'Unggah & Tandai Perbaikan Selesai'}
          </button>
        </div>
      )}

      {/* Pimpinan actions */}
      {role === 'pimpinan_instansi' && status === 'perbaikan_selesai' && (
        <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
          <p className="text-xs font-semibold text-[#0F2A47]">Keputusan Akhir Pimpinan</p>
          {showDispute && (
            <textarea
              rows={2}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Alasan pengembalian ke Dijadwalkan (min. 10 karakter)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
            />
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handlePimpinanDecision('tutup')}
              className="flex-1 min-h-[44px] rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              Tutup Laporan
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!showDispute) {
                  setShowDispute(true);
                } else {
                  handlePimpinanDecision('kembalikan');
                }
              }}
              className="flex-1 min-h-[44px] rounded-lg border border-red-300 text-red-700 bg-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              {showDispute ? 'Konfirmasi Kembalikan' : 'Kembalikan'}
            </button>
          </div>
        </div>
      )}

      {/* Warga reporter actions */}
      {role === 'warga' && isReporter && status === 'perbaikan_selesai' && (
        <div className="space-y-2 bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-xs font-semibold text-[#0F2A47]">
            Konfirmasi Hasil Perbaikan (berlaku 7 hari)
          </p>
          {showDispute && (
            <textarea
              rows={2}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Jelaskan bagian yang belum beres (min. 10 karakter)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
            />
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleWargaConfirm('sudah_beres')}
              className="flex-1 min-h-[44px] rounded-lg bg-[#1A4B76] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              Sudah beres
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!showDispute) {
                  setShowDispute(true);
                } else {
                  handleWargaConfirm('belum_beres');
                }
              }}
              className="flex-1 min-h-[44px] rounded-lg border border-red-300 text-red-700 bg-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              {showDispute ? 'Kirim Sanggahan' : 'Belum beres'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
