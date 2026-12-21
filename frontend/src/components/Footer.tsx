import React from 'react';
import { CivicTrackLogo } from './CivicTrackLogo';
import { getJakartaYear } from '../utils/dateFormat';

interface FooterProps {
  onOpenOpenData?: () => void;
  onOpenPrivacyPolicy?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenOpenData, onOpenPrivacyPolicy }) => {
  return (
    <footer className="bg-[#0f3252] py-10 px-6 sm:px-8 text-white/50 border-t border-white/5">
      <div className="max-w-[1180px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 flex-wrap">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center no-underline cursor-pointer"
          title="CivicTrack - Kembali ke Beranda"
        >
          <CivicTrackLogo size="xs" theme="dark" />
        </a>

        <div className="flex gap-5 flex-wrap text-center items-center">
          <button
            type="button"
            onClick={() => {
              if (onOpenPrivacyPolicy) {
                onOpenPrivacyPolicy();
              }
            }}
            className="text-xs text-white/40 hover:text-white/80 transition-colors cursor-pointer bg-transparent border-none p-0"
          >
            Kebijakan Privasi
          </button>
          <button
            type="button"
            onClick={() => {
              alert(
                'Syarat Penggunaan CivicTrack:\nPlatform ini dikembangkan untuk partisipasi aktif warga dalam pengawasan pembangunan Kabupaten Lamongan. Data bersumber langsung dari kontrak LPSE/SiRUP Pemkab Lamongan.'
              );
            }}
            className="text-xs text-white/40 hover:text-white/80 transition-colors cursor-pointer bg-transparent border-none p-0"
          >
            Syarat Penggunaan
          </button>
          <button
            onClick={onOpenOpenData}
            className="text-xs text-white/40 hover:text-white/80 transition-colors cursor-pointer bg-transparent border-none p-0"
          >
            Open API Docs
          </button>
          <a
            href="mailto:diskominfo@lamongankab.go.id"
            className="text-xs text-white/40 hover:text-white/80 transition-colors"
            title="Hubungi Diskominfo Lamongan via Email"
          >
            Kontak Dinas
          </a>
        </div>

        <span className="text-xs text-white/40">
          &copy; {getJakartaYear()} CivicTrack &middot; Platform Transparansi Pembangunan Daerah
        </span>
      </div>
    </footer>
  );
};
