import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, FileText, Lock, Shield, UserCheck, Loader2 } from 'lucide-react';
import { CivicTrackLogo } from './CivicTrackLogo';
import type { UserProfile } from '../types';

export type PrivacyPolicyMode = 'view' | 'register-preview' | 'first-login-consent';

interface PrivacyPolicyPageProps {
  mode?: PrivacyPolicyMode;
  user?: UserProfile | null;
  onBack?: () => void;
  onAcceptForRegister?: () => void;
  onAcceptFirstLogin?: () => Promise<void> | void;
  onDeclineFirstLogin?: () => void;
}

const ROLE_DISPLAY: Record<string, string> = {
  warga: 'Warga Masyarakat',
  penanggung_jawab: 'Penanggung Jawab Proyek / Admin Dinas',
  aparatur_pemerintah: 'Aparatur Pemerintah / Pimpinan Instansi',
};

export const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({
  mode = 'view',
  user,
  onBack,
  onAcceptForRegister,
  onAcceptFirstLogin,
  onDeclineFirstLogin,
}) => {
  const [checked, setChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirmFirstLogin = async () => {
    if (!checked || !onAcceptFirstLogin) return;
    setIsSubmitting(true);
    try {
      await onAcceptFirstLogin();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-800 flex flex-col">
      {/* Header */}
      <header className="bg-[#184C78] text-white border-b border-white/10">
        <div className="max-w-4xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <CivicTrackLogo size="sm" theme="dark" subtitle="Kabupaten Lamongan" />

          {mode !== 'first-login-consent' && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-white/90 hover:text-white bg-white/10 hover:bg-white/20 px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{mode === 'register-preview' ? 'Kembali ke Pendaftaran' : 'Kembali'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-8">
        {mode === 'first-login-consent' && (
          <div
            role="status"
            className="mb-6 p-4 rounded-xl bg-[#EBF4FB] border border-[#BFD9EE] text-[#184C78] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#184C78]">
                Persetujuan Pengguna Pertama
              </p>
              <p className="text-sm text-slate-700 mt-0.5">
                Selamat datang{user?.nama ? `, ${user.nama}` : ''}. Sebagai langkah verifikasi awal akses{' '}
                <strong>{user?.role ? ROLE_DISPLAY[user.role] || user.role : 'Pengguna'}</strong>, mohon baca dan
                centang persetujuan Kebijakan Privasi sebelum melanjutkan ke dashboard.
              </p>
            </div>
          </div>
        )}

        <article className="bg-white rounded-2xl border border-[#DCE0E6] shadow-xs overflow-hidden">
          {/* Title Banner */}
          <div className="px-6 sm:px-8 py-6 border-b border-slate-200 bg-slate-50/70">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#184C78] mb-2">
              <Shield className="w-4 h-4" />
              <span>Kebijakan Privasi &amp; Ketentuan Layanan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[#184C78] tracking-tight">
              Pelindungan Data Pribadi &amp; Transparansi Partisipatif CivicTrack
            </h1>
            <p className="text-xs text-slate-500 mt-2">
              Berlaku efektif untuk seluruh pengguna platform pengawasan pembangunan infrastruktur APBD Kabupaten Lamongan.
            </p>
          </div>

          {/* Policy Sections */}
          <div className="px-6 sm:px-8 py-6 space-y-6 text-sm leading-relaxed text-slate-700">
            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#184C78] flex items-center gap-2">
                <FileText className="w-4 h-4 shrink-0" />
                <span>1. Dasar Hukum &amp; Prinsip Keterbukaan Informasi</span>
              </h2>
              <p>
                CivicTrack diselenggarakan untuk mendukung pengawasan partisipatif pembangunan daerah selaras dengan{' '}
                <strong>UU No. 14 Tahun 2008 tentang Keterbukaan Informasi Publik (KIP)</strong> dan{' '}
                <strong>UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)</strong>. Informasi anggaran,
                progres tahapan, jadwal kontrak, serta status keterlambatan proyek merupakan data publik terbuka,
                sedangkan data identitas pribadi pengguna dilindungi secara ketat.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#184C78] flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>2. Data yang Dikumpulkan &amp; Pemrosesan Media</span>
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
                <li>
                  <strong>Data Akun:</strong> Nama lengkap, alamat email, kata sandi terenkripsi satu arah (Bcrypt),
                  dan peran otorisasi pengguna.
                </li>
                <li>
                  <strong>Data Partisipasi Publik:</strong> Isi laporan/aduan lapangan, penilaian kepuasan proyek,
                  evaluasi masa pemeliharaan (FHO), langganan notifikasi proyek, serta rute alternatif tersimpan.
                </li>
                <li>
                  <strong>Pembersihan Metadata Foto (EXIF Stripping):</strong> Setiap foto dokumentasi atau bukti aduan
                  yang diunggah ke server diproses ulang secara otomatis untuk menghapus metadata EXIF sensitif
                  (seperti nomor seri perangkat dan jejak GPS pribadi pada berkas gambar).
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#184C78] flex items-center gap-2">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>3. Kerahasiaan Identitas Pelapor &amp; Batas Data Publik</span>
              </h2>
              <p>
                Alamat email pelapor warga <strong>tidak pernah ditampilkan</strong> pada halaman publik maupun respons
                API terbuka. Catatan internal eskalasi teguran kontraktor serta eskalasi yang belum diverifikasi
                disimpan terbatas hanya untuk pejabat penanggung jawab OPD pemilik proyek dan pimpinan pengawas daerah.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#184C78] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>4. Ketentuan Akses Berdasarkan Peran Gateway</span>
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
                <li>
                  <strong>Warga Masyarakat:</strong> Pendaftaran mandiri hanya berlaku untuk peran Warga Masyarakat.
                  Pengguna wajib menyampaikan laporan secara faktual, santun, dan dapat dipertanggungjawabkan.
                </li>
                <li>
                  <strong>Penanggung Jawab Proyek / Admin Dinas:</strong> Akun diterbitkan secara internal oleh
                  instansi terkait dan hanya berwenang memperbarui proyek milik OPD masing-masing menggunakan verifikasi
                  PIN Kode Akses Proyek serta wajib mencatat alasan atas setiap revisi jadwal atau penurunan progres.
                </li>
                <li>
                  <strong>Aparatur Pemerintah / Pimpinan Instansi:</strong> Mengakses agregasi kinerja lintas OPD,
                  peringatan dini keterlambatan (EWS), dan audit riwayat revisi jadwal untuk pengambilan kebijakan.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#184C78]">
                5. Hak Pengguna &amp; Keamanan Sesi
              </h2>
              <p>
                Pengguna berhak memperbarui laporan yang belum ditindaklanjuti, mengelola langganan notifikasi proyek,
                serta mengakhiri sesi kapan saja. Token autentikasi hanya digunakan untuk menjaga sesi akses resmi di
                peramban Anda dan tidak dibagikan kepada pihak ketiga komersial.
              </p>
            </section>
          </div>

          {/* Action Footer inside Card */}
          {mode === 'register-preview' && (
            <div className="px-6 sm:px-8 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Setujui kebijakan ini untuk mengaktifkan tombol pendaftaran akun Warga Masyarakat.
              </span>
              <div className="flex items-center gap-2.5">
                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Kembali
                  </button>
                )}
                {onAcceptForRegister && (
                  <button
                    type="button"
                    onClick={onAcceptForRegister}
                    className="px-4 py-2 rounded-lg bg-[#184C78] hover:bg-[#12395b] text-xs font-semibold text-white cursor-pointer"
                  >
                    Setujui &amp; Kembali ke Pendaftaran
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'first-login-consent' && (
            <div className="px-6 sm:px-8 py-5 bg-slate-50 border-t border-slate-200 space-y-4">
              <label
                htmlFor="checkbox-first-login-privacy"
                className="flex items-start gap-3 cursor-pointer select-none"
              >
                <input
                  id="checkbox-first-login-privacy"
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-[#184C78] border-slate-300 focus:ring-[#184C78] cursor-pointer"
                />
                <span className="text-xs sm:text-sm text-slate-700 leading-snug">
                  Saya telah membaca, memahami, dan menyetujui Ketentuan Layanan serta Kebijakan Privasi CivicTrack
                  Kabupaten Lamongan sebelum menggunakan layanan.
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {onDeclineFirstLogin ? (
                  <button
                    type="button"
                    onClick={onDeclineFirstLogin}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Keluar
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  disabled={!checked || isSubmitting}
                  onClick={handleConfirmFirstLogin}
                  className="px-6 py-2.5 rounded-lg bg-[#184C78] hover:bg-[#12395b] text-white text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Setujui &amp; Lanjutkan</span>
                </button>
              </div>
            </div>
          )}
        </article>
      </main>
    </div>
  );
};

export default PrivacyPolicyPage;
