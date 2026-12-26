import React from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  MessageSquare,
  MessageSquarePlus,
  Star,
  Sparkles,
  AlertTriangle,
  LogOut,
  BarChart3,
  FileSpreadsheet,
  ScanEye,
  FolderKanban,
  ListTodo,
  Camera,
  LayoutDashboard,
} from 'lucide-react';
import type { UserProfile, UserRole, ProyekItem } from '../../types';
import { CivicTrackLogo } from '../CivicTrackLogo';

export function ActiveProject({ project, onChange }: { project: ProyekItem; onChange: () => void }) {
  const progress = Math.min(100, Math.max(0, Number(project.progres_persen) || 0));
  const status = progress === 100 || ['selesai', 'completed'].includes(project.status) ? 'Selesai'
    : ['berjalan', 'in_progress'].includes(project.status) ? 'Sedang berjalan'
    : ['ditangguhkan', 'suspended'].includes(project.status) ? 'Ditangguhkan' : 'Direncanakan';

  return (
    <section aria-label="Proyek aktif" className="rounded-xl border border-white/15 bg-white/5 p-4">
      <h2 className="text-xs font-semibold tracking-wide text-cyan-200 uppercase">Proyek aktif</h2>
      <p className="mt-2 text-sm leading-snug font-semibold wrap-anywhere">{project.nama_proyek}</p>
      <div className="mt-3 flex justify-between gap-2 text-xs text-slate-200">
        <span>{status}</span><span className="font-bold tabular-nums">{progress}%</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-cyan-300" style={{ width: progress + '%' }} />
      </div>
      <button type="button" onClick={onChange} className="mt-4 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/25 text-sm font-semibold transition-colors hover:bg-white/10 active:bg-white/20">
        <ArrowLeftRight aria-hidden size={16} /> Ganti Proyek
      </button>
    </section>
  );
}

interface DashboardSidebarProps {
  activeProject?: React.ReactNode;
  currentUser: UserProfile;
  activeNavSection: string;
  onSelectNavSection: (section: string) => void;
  onBackToLanding?: () => void;
  onOpenMapExplorer?: () => void;
  onLogout: () => void;
  onSwitchRole?: (role: UserRole) => void;
  onOpenOpenDataModal: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const getDashboardNavItems = (role: UserRole) => {
  switch (role) {
    case 'aparatur_pemerintah':
    case 'pimpinan_instansi':
      return [
        { id: 'kinerja_dinas', label: 'Ringkasan & Kinerja', icon: BarChart3, desc: 'Ringkasan OPD, Lead Time & sebaran wilayah' },
        { id: 'proyek', label: 'Kelola Proyek', icon: FolderKanban, desc: 'Input proyek baru & status pengerjaan' },
        { id: 'aduan', label: 'Tanggapan Aduan', icon: MessageSquarePlus, desc: 'Respon tiket & aspirasi publik' },
        { id: 'vision_monitoring', label: 'Evaluasi & Vision AI', icon: ScanEye, desc: 'Vision AI, sentimen warga & cacat FHO' },
        { id: 'laporan_eksekutif', label: 'Laporan Eksekutif', icon: FileSpreadsheet, desc: 'Ekspor data CSV dan cetak PDF' },
      ];
    case 'penanggung_jawab':
    case 'admin_dinas':
    case 'pemerintah':
      return [
        { id: 'proyek', label: 'Kelola Data Proyek', icon: FolderKanban, desc: 'Input proyek baru & status pengerjaan' },
        { id: 'linimasa', label: 'Tahapan & Linimasa', icon: ListTodo, desc: 'Update kurva-S & bobot progres' },
        { id: 'dokumentasi', label: 'Dokumentasi Foto & Video', icon: Camera, desc: 'Unggah berkas foto & drone video' },
        { id: 'aduan', label: 'Tanggapan Aduan Warga', icon: MessageSquare, desc: 'Respon tiket & aspirasi publik' },
        { id: 'evaluasi', label: 'Verifikasi Evaluasi Cacat', icon: AlertTriangle, desc: 'Tindak lanjut laporan kerusakan' },
      ];
    case 'warga':
    default:
      return [
        { id: 'overview', label: 'Overview & Ringkasan', icon: LayoutDashboard, desc: 'Ringkasan utama & peta sebaran proyek' },
        { id: 'langganan', label: 'Proyek Diikuti (Subscribe)', icon: Bookmark, desc: 'Proyek yang dipantau & notifikasi' },
        { id: 'laporan', label: 'Aduan & Evaluasi Proyek', icon: MessageSquarePlus, desc: 'Kirim aduan proyek & evaluasi pasca-proyek' },
        { id: 'rating', label: 'Rating & Ulasan Kepuasan', icon: Star, desc: 'Beri penilaian mutu infrastruktur' },
        { id: 'rute', label: 'Rute Alternatif AI', icon: Sparkles, desc: 'Pengalihan jalur cerdas proyek jalan' },
      ];
  }
};

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  currentUser,
  activeProject,
  activeNavSection,
  onSelectNavSection,
  onBackToLanding: _onBackToLanding,
  onOpenMapExplorer: _onOpenMapExplorer,
  onLogout,
  onSwitchRole: _onSwitchRole,
  onOpenOpenDataModal: _onOpenOpenDataModal,
  isCollapsed,
  onToggleCollapse: _onToggleCollapse,
  isMobileOpen: _isMobileOpen,
  onCloseMobile: _onCloseMobile,
}) => {
  const navItems = getDashboardNavItems(currentUser.role);
  const isPimpinan =
    currentUser.role === 'pimpinan_instansi' ||
    currentUser.role === 'aparatur_pemerintah';

  return (
    <aside
      className={`hidden md:flex fixed top-0 bottom-0 left-0 z-50 bg-[#0f2d48] text-white flex-col border-r border-[#1a446c] transition-all duration-300 shadow-xl ${activeProject ? 'motion-safe:animate-[sidebarIn_220ms_ease-out]' : ''} ${isCollapsed ? 'w-20' : 'w-72'}`}
    >
      {/* ── 1. HEADER & BRAND ── */}
      <div className="h-[72px] px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center overflow-hidden">
          {isCollapsed ? (
            <div className="mx-auto" title="CivicTrack">
              <CivicTrackLogo size="sm" showText={false} theme="dark" />
            </div>
          ) : (
            <div className="overflow-hidden">
              <CivicTrackLogo size="md" theme="dark" subtitle="Kabupaten Lamongan" />
            </div>
          )}
        </div>
      </div>

      {/* ── 3. MAIN NAVIGATION ITEMS (SCROLLABLE) ── */}
      <div className="flex-1 overflow-y-auto px-2 py-4 space-y-6 scrollbar-none">
        {activeProject && !isCollapsed && !isPimpinan && <div className="px-1">{activeProject}</div>}
        {/* Main Module Nav Group */}
        <div>
          {!isCollapsed && (
            <div className="px-3 mb-2 text-[10px] font-bold tracking-wider uppercase text-cyan-200/50">
              Fitur &amp; Menu Utama
            </div>
          )}

          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNavSection === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectNavSection(item.id);
                  }}
                  className={`w-full min-h-11 flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${isActive
                    ? 'bg-[#184C78] text-white font-semibold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <Icon className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-105 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  {!isCollapsed && (
                    <div className="text-left flex-1 min-w-0">
                      <div className="truncate leading-tight">{item.label}</div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── 4. BOTTOM LOGOUT & FOOTER ── */}
      <div className="p-3 border-t border-white/10 bg-black/20 shrink-0">
        <button
          onClick={onLogout}
          className="w-full min-h-11 flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/20 hover:text-rose-100 transition-colors cursor-pointer group"
          title={isCollapsed ? 'Keluar dari Akun' : undefined}
        >
          <LogOut className="w-4 h-4 shrink-0 text-rose-400 group-hover:translate-x-0.5 transition-transform" />
          {!isCollapsed && <span>Keluar Akun</span>}
        </button>
      </div>
    </aside>
  );
};
