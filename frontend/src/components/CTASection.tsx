import React from 'react';

interface CTASectionProps {
  onRegisterClick: () => void;
  onOpenMapClick: () => void;
}

export const CTASection: React.FC<CTASectionProps> = ({
  onRegisterClick,
  onOpenMapClick,
}) => {
  return (
    <section className="bg-[#184C78] py-20 px-6 sm:px-8 text-center">
      <div className="max-w-[560px] mx-auto">
        <h2 className="font-heading text-3xl sm:text-4xl font-extrabold text-white tracking-[-0.02em] leading-[1.2] mb-3.5">
          Jadilah warga aktif yang peduli pembangunan
        </h2>
        <p className="text-[15px] text-white/80 leading-[1.65] mb-8">
          Daftarkan diri untuk mengikuti proyek, mengirim laporan, dan mendapat notifikasi pembaruan langsung di kotamu.
        </p>

        <div className="flex gap-3 justify-center flex-wrap">
          <button
            onClick={onRegisterClick}
            className="h-11 px-7 bg-white text-[#184C78] border-none rounded-full text-sm font-semibold cursor-pointer font-heading hover:bg-[#EBF4FB] transition-colors"
          >
            Daftar Gratis
          </button>
          <button
            onClick={onOpenMapClick}
            className="h-11 px-6 bg-transparent text-white border border-white/35 rounded-full text-sm font-medium cursor-pointer font-heading hover:bg-white/10 transition-colors"
          >
            Buka Peta Proyek
          </button>
        </div>
      </div>
    </section>
  );
};
