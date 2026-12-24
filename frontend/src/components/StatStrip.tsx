import React from 'react';
import type { StatSummary } from '../types';

interface StatStripProps {
  stats: StatSummary;
}

export const StatStrip: React.FC<StatStripProps> = ({ stats }) => {
  return (
    <div id="stats" className="bg-[#184C78] py-5 sm:py-7 px-4 sm:px-8 text-white transition-colors shrink-0">
      <div className="max-w-[1180px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-5 sm:gap-6 md:gap-0">
        <div className="min-w-0 text-center px-1.5 sm:px-4 md:border-r border-white/20 flex flex-col items-center justify-center">
          <div className="font-heading text-xl min-[375px]:text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums whitespace-nowrap">
            {stats.totalProyekCount}<span className="text-base sm:text-[22px] opacity-80">+</span>
          </div>
          <div className="text-xs sm:text-[13px] text-white/80 font-medium leading-snug">Proyek terdaftar</div>
        </div>

        <div className="min-w-0 text-center px-1.5 sm:px-4 md:border-r border-white/20 flex flex-col items-center justify-center">
          <div className="font-heading text-xl min-[375px]:text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums whitespace-nowrap">
            {stats.totalAnggaran}
          </div>
          <div className="text-xs sm:text-[13px] text-white/80 font-medium leading-snug">Total anggaran transparan</div>
        </div>

        <div className="min-w-0 text-center px-1.5 sm:px-4 md:border-r border-white/20 flex flex-col items-center justify-center">
          <div className="font-heading text-xl min-[375px]:text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums whitespace-nowrap">
            {stats.totalWarga}
          </div>
          <div className="text-xs sm:text-[13px] text-white/80 font-medium leading-snug">Warga memantau</div>
        </div>

        <div className="min-w-0 text-center px-1.5 sm:px-4 flex flex-col items-center justify-center">
          <div className="font-heading text-xl min-[375px]:text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums whitespace-nowrap">
            {stats.totalDinas}
          </div>
          <div className="text-xs sm:text-[13px] text-white/80 font-medium leading-snug">Dinas terhubung</div>
        </div>
      </div>
    </div>
  );
};
