import React from 'react';
import type { StatSummary } from '../types';

interface StatStripProps {
  stats: StatSummary;
}

export const StatStrip: React.FC<StatStripProps> = ({ stats }) => {
  return (
    <div id="stats" className="bg-[#184C78] py-6 sm:py-7 px-6 sm:px-8 text-white transition-colors shrink-0">
      <div className="max-w-[1180px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-0">
        <div className="text-center px-4 md:border-r border-white/20">
          <div className="font-heading text-3xl sm:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums">
            {stats.totalProyekCount}<span className="text-[22px] opacity-80">+</span>
          </div>
          <div className="text-[13px] text-white/80 font-medium">Proyek terdaftar</div>
        </div>

        <div className="text-center px-4 md:border-r border-white/20">
          <div className="font-heading text-3xl sm:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums">
            {stats.totalAnggaran}
          </div>
          <div className="text-[13px] text-white/80 font-medium">Total anggaran transparan</div>
        </div>

        <div className="text-center px-4 md:border-r border-white/20">
          <div className="font-heading text-3xl sm:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums">
            {stats.totalWarga}
          </div>
          <div className="text-[13px] text-white/80 font-medium">Warga memantau</div>
        </div>

        <div className="text-center px-4">
          <div className="font-heading text-3xl sm:text-4xl font-extrabold tracking-[-0.02em] leading-none mb-1.5 text-white tabular-nums">
            {stats.totalDinas}
          </div>
          <div className="text-[13px] text-white/80 font-medium">Dinas terhubung</div>
        </div>
      </div>
    </div>
  );
};
