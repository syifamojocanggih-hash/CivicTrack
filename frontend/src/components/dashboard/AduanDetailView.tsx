import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Send,
  Edit3,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import type { LaporanAduan, ProyekItem, UserProfile } from '../../types';
import { apiService } from '../../services/api';

interface AduanDetailViewProps {
  aduan: LaporanAduan;
  currentUser: UserProfile;
  projects: ProyekItem[];
  onBack: () => void;
  onOpenProjectDetail?: (project: ProyekItem) => void;
  onAduanUpdated?: (updatedAduan: LaporanAduan) => void;
}

const TEMPLATE_TANGGAPAN = [
  {
    label: 'Instruksi Lapangan Segera',
    text: 'Terima kasih atas laporan dan masukan yang disampaikan. Tim pengawas lapangan dinas teknis telah diinstruksikan untuk melakukan inspeksi langsung bersama kontraktor pelaksana guna penanganan perbaikan dalam waktu 1x24 jam.',
  },
  {
    label: 'Penyiraman & Reduksi Debu',
    text: 'Laporan Anda telah kami terima. Dinas telah menginstruksikan rekanan pelaksana untuk menambah frekuensi penyiraman jalan minimal 4 kali sehari dan memasang jaring penahan debu di sekitar pemukiman warga.',
  },
  {
    label: 'Perbaikan Kualitas / Aspal',
    text: 'Dinas Pekerjaan Umum telah meninjau titik kerusakan yang dilaporkan. Perataan ulang dan penambalan lapisan aspal (overlay) sedang dijadwalkan oleh unit pemeliharaan dan kontraktor penanggung jawab.',
  },
  {
    label: 'Penyelesaian Tuntas',
    text: 'Tindak lanjut atas keluhan ini telah diselesaikan oleh tim teknis lapangan. Hasil perbaikan telah diverifikasi oleh pengawas dinas dan saat ini akses jalan kembali normal serta aman dilalui warga.',
  },
];

export const AduanDetailView: React.FC<AduanDetailViewProps> = ({
  aduan,
  currentUser,
  projects,
  onBack,
  onOpenProjectDetail,
  onAduanUpdated,
}) => {
  const [currentAduan, setCurrentAduan] = useState<LaporanAduan>(aduan);

  const isDinasUser =
    currentUser.role === 'admin_dinas' ||
    currentUser.role === 'penanggung_jawab' ||
    currentUser.role === 'pimpinan_instansi' ||
    currentUser.role === 'aparatur_pemerintah';

  const [replyText, setReplyText] = useState(aduan.tanggapan_dinas || '');
  const [replyStatus, setReplyStatus] = useState<'diproses' | 'selesai'>(
    aduan.status === 'selesai' ? 'selesai' : 'diproses'
  );
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [replySuccessMessage, setReplySuccessMessage] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);

  const isOwner = currentUser.id === currentAduan.user_id || currentUser.role === 'warga';
  const canEdit = isOwner && !currentAduan.tanggapan_dinas && currentAduan.status === 'menunggu';

  const [isEditingWarga, setIsEditingWarga] = useState(false);
  const [editJudul, setEditJudul] = useState(currentAduan?.judul || 'Aduan Warga');
  const [editIsi, setEditIsi] = useState(currentAduan?.isi_laporan || '');
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editSuccessMessage, setEditSuccessMessage] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const matchedProject = projects.find((p) => p.id === currentAduan.proyek_id);

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;

    setIsSubmittingReply(true);
    setReplyError(null);
    setReplySuccessMessage(null);

    try {
      const responder = `${currentUser.nama} (${
        currentUser.nama_dinas ||
        (currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi'
          ? 'Pemerintah Kabupaten Lamongan'
          : 'Dinas PU')
      })`;

      await apiService.replyAduan(currentAduan.id, {
        status_tindak_lanjut: replyStatus === 'selesai' ? 'ditanggapi' : 'diproses',
        tanggapan_dinas: replyText.trim(),
        petugas_penjawab: responder,
      });

      const updated: LaporanAduan = {
        ...currentAduan,
        tanggapan_dinas: replyText.trim(),
        status: replyStatus,
        tanggal_tanggapan: new Date().toLocaleString('id-ID', {
          dateStyle: 'short',
          timeStyle: 'short',
        }),
        petugas_penjawab: responder,
      };

      setCurrentAduan(updated);
      if (onAduanUpdated) onAduanUpdated(updated);

      setReplySuccessMessage('Tanggapan resmi dinas berhasil dipublikasikan.');
      setTimeout(() => setReplySuccessMessage(null), 4000);
    } catch (err: any) {
      setReplyError(err.message || 'Gagal mempublikasikan tanggapan dinas.');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editIsi.trim() || editIsi.trim().length < 10) {
      setEditError('Uraian laporan minimal harus 10 karakter.');
      return;
    }

    setIsSubmittingEdit(true);
    setEditError(null);
    setEditSuccessMessage(null);

    try {
      const fullText = editJudul.trim() ? `${editJudul.trim()}: ${editIsi.trim()}` : editIsi.trim();

      await apiService.updateLaporan(
        currentAduan.id,
        { isi_laporan: fullText },
        {
          judul: editJudul.trim(),
          kategori_aduan: currentAduan.kategori_aduan,
        }
      );

      const updated: LaporanAduan = {
        ...currentAduan,
        judul: editJudul.trim() || 'Aduan Warga',
        isi_laporan: editIsi.trim(),
      };

      setCurrentAduan(updated);
      if (onAduanUpdated) onAduanUpdated(updated);

      setIsEditingWarga(false);
      setEditSuccessMessage('Pengaduan Anda berhasil diperbarui.');
      setTimeout(() => setEditSuccessMessage(null), 4000);
    } catch (err: any) {
      setEditError(err.message || 'Gagal memperbarui pengaduan.');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const currentStep =
    currentAduan.status === 'selesai' ? 4 : currentAduan.status === 'diproses' ? 3 : 2;

  const steps = [
    { num: 1, title: 'Aduan masuk', sub: currentAduan.tanggal_lapor || '-', state: 'done' as const },
    { num: 2, title: 'Telaah lapangan', sub: 'Verifikasi teknis dinas', state: currentStep >= 2 ? 'done' : 'pending' },
    {
      num: 3,
      title: 'Tindak lanjut',
      sub: 'Pengerjaan rekanan',
      state: currentStep >= 4 ? 'active_ring' : currentStep === 3 ? 'active_ring' : 'pending',
    },
    { num: 4, title: 'Ditanggapi', sub: 'Respon terverifikasi', state: currentStep >= 4 ? 'done' : 'pending' },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 lg:p-10 animate-fade-in">
      <div className="flex flex-col lg:flex-row gap-8 lg:gap-10">
        {/* ── KOLOM KIRI: KONTEN UTAMA ADUAN ── */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Tombol Kembali (gaya ← Semua proyek) */}
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#184C78] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Semua aduan</span>
          </button>

          {/* Alerts */}
          {(replySuccessMessage || editSuccessMessage) && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{replySuccessMessage || editSuccessMessage}</span>
            </div>
          )}
          {(replyError || editError) && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{replyError || editError}</span>
            </div>
          )}

          {/* Identitas Pelapor Ringkas */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-800 font-bold text-sm flex items-center justify-center shrink-0">
                {(currentAduan?.nama_pelapor || 'W').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 truncate">
                  {currentAduan?.nama_pelapor || 'Warga Masyarakat'}
                </div>
                <div className="text-xs text-slate-500">
                  Warga terverifikasi{currentAduan?.tanggal_lapor ? `, ${currentAduan.tanggal_lapor}` : ''}
                </div>
              </div>
            </div>

            {canEdit && !isEditingWarga && (
              <button
                type="button"
                onClick={() => setIsEditingWarga(true)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
          </div>

          {/* Isi Utama Aduan / Form Edit */}
          {isEditingWarga ? (
            <form onSubmit={handleSubmitEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Judul Pengaduan</label>
                <input
                  type="text"
                  required
                  value={editJudul}
                  onChange={(e) => setEditJudul(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:border-[#0D7A5F]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Uraian Detail Keluhan</label>
                <textarea
                  rows={4}
                  required
                  value={editIsi}
                  onChange={(e) => setEditIsi(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded-xl outline-none focus:border-[#0D7A5F]"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingWarga(false);
                    setEditJudul(currentAduan.judul);
                    setEditIsi(currentAduan.isi_laporan);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="px-4 py-2 text-xs font-bold bg-[#184C78] hover:bg-[#12395b] text-white rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingEdit ? 'Menyimpan...' : 'Simpan Pembaruan'}
                </button>
              </div>
            </form>
          ) : (
            <h1 className="font-heading text-2xl sm:text-[28px] font-extrabold text-slate-900 leading-snug tracking-tight">
              {currentAduan.isi_laporan}
            </h1>
          )}

          {/* Jawaban Dinas (Kotak Hijau Lembut) */}
          {currentAduan.tanggapan_dinas ? (
            <div className="bg-[#EAF5F1] rounded-2xl p-5 sm:p-6 space-y-2.5">
              <div className="text-sm font-bold text-[#0D7A5F]">
                Jawaban {matchedProject?.nama_dinas ? matchedProject.nama_dinas.split(',')[0] : 'Dinas Teknis'}
              </div>
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                {currentAduan.tanggapan_dinas}
              </p>
              <div className="text-xs text-slate-500 pt-1">
                {currentAduan.petugas_penjawab || 'Petugas Dinas'}
                {currentAduan.tanggal_tanggapan ? `, ${currentAduan.tanggal_tanggapan}` : ''}
              </div>
            </div>
          ) : (
            !isDinasUser && (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-5 flex items-center gap-3 text-xs text-slate-600">
                <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                <span>Pengaduan sedang dalam antrean telaah dinas teknis. Tanggapan akan muncul otomatis di sini.</span>
              </div>
            )
          )}

          {/* Form Respon Khusus Dinas */}
          {isDinasUser && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap gap-1.5 items-center">
                <Sparkles className="w-3.5 h-3.5 text-[#0D7A5F]" />
                {TEMPLATE_TANGGAPAN.map((tpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setReplyText(tpl.text)}
                    className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer font-medium"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
              <form onSubmit={handleSubmitReply} className="space-y-3 text-xs">
                <select
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value as 'diproses' | 'selesai')}
                  className="w-full sm:w-auto px-3 py-2 border border-slate-200 rounded-xl bg-white outline-none focus:border-[#0D7A5F] font-medium"
                >
                  <option value="diproses">Sedang Ditindaklanjuti</option>
                  <option value="selesai">Tindak Lanjut Selesai</option>
                </select>
                <textarea
                  rows={4}
                  required
                  placeholder="Tuliskan tanggapan dan langkah konkret dinas..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full p-3 border border-slate-200 rounded-xl outline-none focus:border-[#0D7A5F] leading-relaxed"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmittingReply || !replyText.trim()}
                    className="px-4 py-2 bg-[#184C78] hover:bg-[#12395b] text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSubmittingReply ? 'Mempublikasikan...' : 'Publikasikan Tanggapan'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* ── KOLOM KANAN: TIMELINE VERTIKAL & PROYEK TERKAIT ── */}
        <aside className="w-full lg:w-[290px] shrink-0 lg:border-l lg:border-slate-200 lg:pl-8 space-y-7">
          {/* Vertical Stepper */}
          <div className="space-y-0">
            {steps.map((step, idx) => {
              const isLast = idx === steps.length - 1;
              return (
                <div key={step.num} className="relative flex items-start gap-3.5 pb-5 last:pb-0">
                  {!isLast && (
                    <span className="absolute left-[5px] top-4 bottom-0 w-px bg-slate-200" aria-hidden="true" />
                  )}
                  <span
                    className={`relative z-10 mt-1 w-3 h-3 rounded-full shrink-0 ${
                      step.state === 'done'
                        ? 'bg-[#0D7A5F]'
                        : step.state === 'active_ring'
                        ? 'bg-white border-[2.5px] border-[#D97706]'
                        : 'bg-white border-[2px] border-slate-300'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 leading-tight">
                      {step.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 leading-snug">
                      {step.sub}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <hr className="border-slate-200" />

          {/* Info Proyek Terkait */}
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-900 leading-snug">
                {matchedProject?.nama_proyek || currentAduan.nama_proyek}
              </div>
              {matchedProject?.nama_dinas && (
                <div className="text-xs text-slate-500 leading-relaxed">
                  {matchedProject.nama_dinas}
                </div>
              )}
            </div>

            {matchedProject && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-600 font-medium">Progres fisik</span>
                  <span className="font-bold text-slate-900">{matchedProject.progres_persen}%</span>
                </div>
                <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0D7A5F] rounded-full transition-all"
                    style={{ width: `${matchedProject.progres_persen}%` }}
                  />
                </div>
              </div>
            )}

            {matchedProject && onOpenProjectDetail && (
              <button
                type="button"
                onClick={() => onOpenProjectDetail(matchedProject)}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                Buka detail proyek
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
