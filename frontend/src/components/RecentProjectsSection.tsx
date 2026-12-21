import React from 'react';
import { MapPin, ArrowRight, FilterX } from 'lucide-react';
import type { ProyekItem, ProyekKategori } from '../types';
import { DelayStatusBadge } from './DelayStatusBadge';
import { formatTargetStatusLabel } from '../utils/dateFormat';

interface RecentProjectsSectionProps {
  projects: ProyekItem[];
  onSelectProject: (project: ProyekItem) => void;
  selectedCategory: ProyekKategori | null;
  onClearFilters: () => void;
  searchQuery: string;
  onOpenMapExplorer?: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  jalan: 'Jalan Raya & Koridor',
  drainase: 'Drainase & Pengendali Banjir',
  jembatan: 'Jembatan & Penghubung',
  fasilitas: 'Gedung & Fasilitas Publik',
  gedung_publik: 'Gedung & Fasilitas Publik',
  taman: 'Taman & Ruang Terbuka Hijau',
  lainnya: 'Infrastruktur Lainnya',
};

const normalizeStatusKey = (
  status?: ProyekItem['status']
): 'selesai' | 'ditangguhkan' | 'rencana' | 'berjalan' => {
  if (status === 'selesai' || status === 'completed') return 'selesai';
  if (status === 'ditangguhkan' || status === 'suspended') return 'ditangguhkan';
  if (
    status === 'rencana' ||
    status === 'direncanakan' ||
    status === 'planned' ||
    status === 'scheduled' ||
    status === 'akan_dimulai'
  ) {
    return 'rencana';
  }
  return 'berjalan';
};

export const RecentProjectsSection: React.FC<RecentProjectsSectionProps> = ({
  projects,
  onSelectProject,
  selectedCategory,
  onClearFilters,
  searchQuery,
  onOpenMapExplorer,
}) => {
  const getStatusBadge = (status: ProyekItem['status']) => {
    switch (normalizeStatusKey(status)) {
      case 'selesai':
        return (
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap bg-[#E6F7F1] text-[#1A9E6E]">
            Selesai
          </span>
        );
      case 'ditangguhkan':
        return (
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap bg-rose-50 text-rose-700 border border-rose-200">
            Ditangguhkan
          </span>
        );
      case 'rencana':
        return (
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap bg-[#EBF4FB] text-[#184C78] border border-[#CBE1F5]">
            Rencana
          </span>
        );
      case 'berjalan':
      default:
        return (
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap bg-[#FEF3E7] text-[#E67E22]">
            Berjalan
          </span>
        );
    }
  };

  const getStatusDot = (status: ProyekItem['status']) => {
    switch (normalizeStatusKey(status)) {
      case 'selesai':
        return <span className="w-2.5 h-2.5 rounded-full bg-[#1A9E6E] shrink-0" />;
      case 'ditangguhkan':
        return <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />;
      case 'rencana':
        return <span className="w-2.5 h-2.5 rounded-full bg-[#2980B9] shrink-0" />;
      case 'berjalan':
      default:
        return <span className="w-2.5 h-2.5 rounded-full bg-[#E67E22] shrink-0" />;
    }
  };

  const getProgressBarColor = (status: ProyekItem['status']) => {
    const key = normalizeStatusKey(status);
    if (key === 'selesai') return 'bg-[#1A9E6E]';
    if (key === 'ditangguhkan') return 'bg-rose-500';
    if (key === 'rencana') return 'bg-[#2980B9]';
    return 'bg-gradient-to-r from-[#2980B9] to-[#184C78]';
  };

  return (
    <section id="recent-projects" className="bg-[#F5F7FA] border-t border-[#DCE0E6] py-20 px-6 sm:px-8">
      <div className="max-w-[1180px] mx-auto">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-7 gap-4">
          <div>
            <h2 className="font-heading text-2xl font-extrabold text-[#184C78] tracking-[-0.6px]">
              Proyek diperbarui baru-baru ini
            </h2>
            {(selectedCategory || searchQuery) && (
              <div className="flex items-center gap-2 mt-2">
                <span className="text-xs text-[#6C757D]">
                  Menampilkan {projects.length} proyek
                  {selectedCategory ? ` • Kategori "${CATEGORY_LABELS[selectedCategory] || selectedCategory}"` : ''}
                  {searchQuery ? ` • Pencarian "${searchQuery}"` : ''}
                </span>
                <button
                  onClick={onClearFilters}
                  className="text-xs text-red-600 hover:underline flex items-center gap-1 font-medium cursor-pointer"
                >
                  <FilterX className="w-3.5 h-3.5" /> Hapus filter
                </button>
              </div>
            )}
          </div>
          {onOpenMapExplorer ? (
            <button
              onClick={onOpenMapExplorer}
              className="text-[13px] font-bold text-[#184C78] hover:text-[#2980B9] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#DCE0E6] hover:border-[#184C78] shadow-2xs transition-all cursor-pointer group"
            >
              <span>Buka di Peta Spasial (GIS)</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#2980B9] group-hover:translate-x-0.5 transition-transform" />
            </button>
          ) : (
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="text-[13px] font-semibold text-[#2980B9] hover:underline flex items-center gap-1 cursor-pointer"
            >
              Lihat semua proyek <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Project List */}
        <div className="flex flex-col gap-2.5">
          {projects.length === 0 ? (
            <div className="bg-white border border-[#DCE0E6] rounded-xl p-8 text-center text-[#6C757D]">
              <p className="font-medium">Tidak ada proyek yang sesuai dengan kriteria pencarian.</p>
              <button
                onClick={onClearFilters}
                className="mt-3 text-sm text-[#2980B9] font-semibold hover:underline"
              >
                Reset pencarian &amp; filter
              </button>
            </div>
          ) : (
            projects.map((proj) => (
              <div
                key={proj.id}
                onClick={() => onSelectProject(proj)}
                className="bg-white border border-[#DCE0E6] rounded-[10px] p-4 sm:px-5 sm:py-4 grid grid-cols-1 sm:grid-cols-[auto_1fr_auto_auto] items-center gap-4 hover:shadow-[0_1px_3px_rgba(24,76,120,0.07),0_2px_8px_rgba(24,76,120,0.05)] hover:border-[#c5d9eb] transition-all cursor-pointer group"
              >
                {/* Dot */}
                <div className="hidden sm:block">
                  {getStatusDot(proj.status)}
                </div>

                {/* Info */}
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="sm:hidden">{getStatusDot(proj.status)}</span>
                    <h3 className="text-sm font-semibold text-[#184C78] group-hover:text-[#2980B9] transition-colors">
                      {proj.nama_proyek}
                    </h3>
                  </div>
                  <div className="text-xs text-[#6C757D] flex items-center gap-2 flex-wrap">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#6C757D] shrink-0" />
                      <span>{proj.nama_wilayah || 'Kab. Lamongan'}</span>
                    </span>
                    {proj.status_keterlambatan && (
                      <DelayStatusBadge status={proj.status_keterlambatan} hariTerlambat={proj.hari_terlambat} compact />
                    )}
                    <span className="text-[11px] font-medium text-slate-500">
                      • {formatTargetStatusLabel({
                        estimasiSelesai: proj.estimasi_selesai,
                        status: proj.status,
                        statusKeterlambatan: proj.status_keterlambatan,
                        hariTerlambat: proj.hari_terlambat,
                      })}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full sm:w-[140px]">
                  <div className="flex justify-between text-[11px] text-[#6C757D] mb-1.5 font-medium">
                    <span>Progres</span>
                    <span>{proj.progres_persen ?? 0}%</span>
                  </div>
                  <div className="h-1.5 bg-[#DCE0E6] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(proj.status)}`}
                      style={{ width: `${proj.progres_persen ?? 0}%` }}
                    />
                  </div>
                </div>

                {/* Status badge */}
                <div className="flex justify-end sm:block">
                  {getStatusBadge(proj.status)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
