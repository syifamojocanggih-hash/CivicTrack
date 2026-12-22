import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { CategoryItem, ProyekItem, ProyekKategori } from '../types';

interface CategoriesSectionProps {
  categories: CategoryItem[];
  projects?: ProyekItem[];
  selectedCategory: ProyekKategori | null;
  onSelectCategory: (cat: ProyekKategori | null) => void;
}

const getCategoryIconSvg = (id: ProyekKategori, isHero: boolean) => {
  const cls = isHero ? 'w-5 h-5' : 'w-4 h-4';
  switch (id) {
    case 'jalan':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 3 4 21M16 3l4 18M12 4v3M12 10v4M12 17v3" />
        </svg>
      );
    case 'drainase':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
        </svg>
      );
    case 'jembatan':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 18h20M4 18V9M20 18V9M4 9c4 0 4 5 8 5s4-5 8-5M8 12v6M16 12v6" />
        </svg>
      );
    case 'fasilitas':
    case 'gedung_publik':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 21V4h9v17M14 9h5v12M2 21h20M8 8h3M8 12h3M8 16h3" />
        </svg>
      );
    case 'taman':
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21v-9M12 12c0-5 4-7 8-7 0 5-3 7-8 7zM12 15c0-4-3-6-7-6 0 4 3 6 7 6z" />
        </svg>
      );
  }
};

const CARD_STYLES: Record<string, { cardBg: string; border: string; accent: string; ring: string }> = {
  drainase: {
    cardBg: 'bg-white',
    border: 'border-[rgba(11,18,32,0.08)]',
    accent: '#184C78',
    ring: 'ring-[#184C78]',
  },
  jembatan: {
    cardBg: 'bg-white',
    border: 'border-[rgba(11,18,32,0.08)]',
    accent: '#0B1220',
    ring: 'ring-[#184C78]',
  },
  fasilitas: {
    cardBg: 'bg-white',
    border: 'border-[rgba(11,18,32,0.08)]',
    accent: '#525C6D',
    ring: 'ring-[#184C78]',
  },
  gedung_publik: {
    cardBg: 'bg-white',
    border: 'border-[rgba(11,18,32,0.08)]',
    accent: '#525C6D',
    ring: 'ring-[#184C78]',
  },
  taman: {
    cardBg: 'bg-white',
    border: 'border-[rgba(11,18,32,0.08)]',
    accent: '#176B39',
    ring: 'ring-[#176B39]',
  },
  lainnya: {
    cardBg: 'bg-white',
    border: 'border-[rgba(11,18,32,0.08)]',
    accent: '#8A5300',
    ring: 'ring-[#8A5300]',
  },
};

const normalizeKategoriId = (raw?: string): string => {
  const val = (raw || '').toLowerCase().trim();
  if (val === 'gedung_publik' || val === 'fasilitas_publik' || val === 'gedung') {
    return 'fasilitas';
  }
  return val || 'lainnya';
};

export const CategoriesSection: React.FC<CategoriesSectionProps> = ({
  categories,
  projects,
  selectedCategory,
  onSelectCategory,
}) => {
  const hasLiveProjects = Boolean(projects && projects.length > 0);

  // Hitung jumlah proyek per kategori secara dinamis dari `projects`
  const liveCountMap = new Map<string, number>();
  if (hasLiveProjects && projects) {
    for (const p of projects) {
      const key = normalizeKategoriId(p.kategori);
      liveCountMap.set(key, (liveCountMap.get(key) || 0) + 1);
    }
  }

  // Sertakan kategori 'lainnya' secara dinamis bila ada proyek baru berkategori tersebut
  const displayCategories: CategoryItem[] = [...categories];
  const lainnyaCount = liveCountMap.get('lainnya') || 0;
  if (hasLiveProjects && lainnyaCount > 0 && !displayCategories.some((c) => c.id === 'lainnya')) {
    displayCategories.push({
      id: 'lainnya',
      name: 'Infrastruktur Lainnya',
      icon: '🏗️',
      count: lainnyaCount,
      description: 'Proyek infrastruktur daerah kategori lainnya',
    });
  }

  const counts = displayCategories.map((cat) =>
    hasLiveProjects ? liveCountMap.get(normalizeKategoriId(cat.id)) || 0 : cat.count
  );

  const totalProjects = hasLiveProjects
    ? projects!.length
    : counts.reduce((sum, n) => sum + n, 0);

  return (
    <section id="categories" className="w-full py-12 sm:py-14 px-6 sm:px-8">
      <div className="max-w-[1180px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div className="max-w-[520px]">
          <h2 className="font-heading text-2xl sm:text-[28px] font-extrabold text-[#0B1220] tracking-[-0.02em] leading-[1.2] mb-1.5">
            Telusuri berdasarkan kategori
          </h2>
          <p className="text-sm sm:text-[15px] text-[#525C6D] leading-[1.6]">
            Jenis proyek apa yang ingin kamu pantau?
          </p>
        </div>

        <div className="text-xs sm:text-sm font-medium text-[#525C6D]">
          <span className="text-lg sm:text-xl font-semibold text-[#0B1220] mr-1.5 tabular-nums">
            {totalProjects}
          </span>{' '}
          proyek di {displayCategories.length} kategori
        </div>
      </div>

      {/* Bento Grid Proporsional & Ringkas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 lg:auto-rows-[152px]">
        {displayCategories.map((cat, idx) => {
          const isSelected = selectedCategory === cat.id;
          const isHero = idx === 0 || cat.id === 'jalan';
          const count = counts[idx];
          const sharePct = totalProjects > 0 ? Math.max(6, Math.round((count / totalProjects) * 100)) : 0;
          const theme = CARD_STYLES[cat.id] || CARD_STYLES.fasilitas;

          if (isHero) {
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(isSelected ? null : cat.id)}
                className={`group relative overflow-hidden col-span-2 lg:row-span-2 flex flex-col justify-between text-left rounded-[20px] p-5 sm:p-6 text-white bg-[#184C78] border border-[#184C78] transition-colors duration-200 cursor-pointer hover:bg-[#12395b] ${
                  isSelected ? 'ring-2 ring-[#EBF4FB] ring-offset-2' : ''
                }`}
              >
                {/* Decorative Subtle Road Watermark */}
                <svg
                  className="absolute -right-6 bottom-6 w-40 sm:w-44 opacity-15 pointer-events-none"
                  viewBox="0 0 260 200"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="10"
                  strokeLinecap="round"
                >
                  <path d="M110 0 40 200M170 0l70 200" />
                  <path d="M140 10v30M140 70v40M140 140v50" strokeWidth="6" />
                </svg>

                {/* Top Row: Icon + Hover Arrow */}
                <div className="relative z-10 flex items-start justify-between">
                  <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-white">
                    {getCategoryIconSvg(cat.id, true)}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-full bg-white text-[#184C78] flex items-center justify-center transition-all duration-200 ${
                      isSelected
                        ? 'opacity-100 translate-x-0 translate-y-0'
                        : 'opacity-0 -translate-x-1 translate-y-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0'
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>

                {/* Bottom Info */}
                <div className="relative z-10 mt-5 lg:mt-0">
                  <div className="font-heading text-base sm:text-[18px] font-medium leading-snug mb-1.5 max-w-[16ch]">
                    {cat.name}
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl sm:text-[48px] font-semibold tracking-[-0.03em] leading-none tabular-nums">
                      {count}
                    </span>
                    <span className="text-xs sm:text-[13px] font-medium text-white/80">
                      proyek
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/25 overflow-hidden mt-3">
                    <div
                      className="h-full rounded-full bg-white transition-all duration-500"
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          }

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(isSelected ? null : cat.id)}
              className={`group relative overflow-hidden flex flex-col justify-between text-left rounded-[20px] p-4 ${theme.cardBg} border ${theme.border} text-[#0B1220] transition-colors duration-200 cursor-pointer hover:border-[#184C78]/40 ${
                isSelected ? `ring-2 ${theme.ring} ring-offset-2` : ''
              }`}
            >
              {/* Top Row: Icon + Hover Arrow */}
              <div className="flex items-start justify-between">
                <span
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: theme.accent }}
                >
                  {getCategoryIconSvg(cat.id, false)}
                </span>
                <span
                  className={`w-6 h-6 rounded-full bg-[#EEF2F8] text-[#0B1220] flex items-center justify-center transition-all duration-200 ${
                    isSelected
                      ? 'opacity-100 translate-x-0 translate-y-0'
                      : 'opacity-0 -translate-x-1 translate-y-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0'
                  }`}
                >
                  <ArrowUpRight className="w-3 h-3" />
                </span>
              </div>

              {/* Bottom Info */}
              <div className="mt-3 lg:mt-0">
                <div className="font-heading text-[13px] font-medium leading-[1.25] mb-1 line-clamp-2 text-[#0B1220]">
                  {cat.name}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl sm:text-[26px] font-semibold tracking-[-0.02em] leading-none tabular-nums text-[#0B1220]">
                    {count}
                  </span>
                  <span className="text-[11px] font-medium text-[#525C6D]">
                    proyek
                  </span>
                </div>
                <div className="h-[5px] rounded-full bg-[#EEF2F8] overflow-hidden mt-2">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${sharePct}%`, backgroundColor: theme.accent }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>
      </div>
    </section>
  );
};
