import React from 'react';
import {
  MapPin,
  Bookmark,
  MessageSquarePlus,
  Star,
  Sparkles,
  AlertTriangle,
  LogOut,
  BarChart3,
  FileSpreadsheet,
  FolderKanban,
  ListTodo,
  Camera,
  Clock,
  LayoutDashboard,
} from 'lucide-react';
import type { UserProfile, UserRole } from '../../types';
import { CivicTrackLogo } from '../CivicTrackLogo';

interface DashboardSidebarProps {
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

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  currentUser,
  activeNavSection,
  onSelectNavSection,
  onBackToLanding: _onBackToLanding,
  onOpenMapExplorer: _onOpenMapExplorer,
  onLogout,
  onSwitchRole: _onSwitchRole,
  onOpenOpenDataModal: _onOpenOpenDataModal,
  isCollapsed,
  onToggleCollapse: _onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) => {

  // Define role specific menu items
  const getNavItems = () => {
    switch (currentUser.role) {
      case 'aparatur_pemerintah':
      case 'pimpinan_instansi':
        return [
          { id: 'overview', label: 'Overview & Ringkasan', icon: LayoutDashboard, desc: 'Ringkasan utama & peta sebaran proyek' },
          { id: 'kinerja_dinas', label: 'Matriks Kinerja OPD', icon: BarChart3, desc: 'Evaluasi kinerja 5 dinas teknis' },
          { id: 'lead_time', label: 'Lead Time Advantage', icon: Clock, desc: 'Peringatan dini & jangkauan warga' },
          { id: 'sebaran_wilayah', label: 'Sebaran Wilayah & Agregat', icon: MapPin, desc: 'Bagan rekapitulasi per kecamatan' },
          { id: 'proyek', label: 'Kelola & Input Proyek', icon: FolderKanban, desc: 'Input proyek baru & status pengerjaan' },
          { id: 'aduan', label: 'Tanggapan Aduan Warga', icon: MessageSquarePlus, desc: 'Respon tiket & aspirasi publik' },
          { id: 'evaluasi', label: 'Verifikasi Evaluasi Cacat', icon: AlertTriangle, desc: 'Tindak lanjut laporan kerusakan' },
          { id: 'sentimen_ai', label: 'Analisis Aspirasi (AI)', icon: Sparkles, desc: 'AI sentimen kepuasan warga' },
          { id: 'laporan_eksekutif', label: 'Unduh Laporan Eksekutif', icon: FileSpreadsheet, desc: 'Ekspor data CSV dan cetak PDF' },
        ];
      case 'penanggung_jawab':
      case 'admin_dinas':
      case 'pemerintah':
        return [
          { id: 'overview', label: 'Overview & Ringkasan', icon: LayoutDashboard, desc: 'Ringkasan utama & peta sebaran proyek' },
          { id: 'proyek', label: 'Kelola Data Proyek', icon: FolderKanban, desc: 'Input proyek baru & status pengerjaan' },
          { id: 'linimasa', label: 'Tahapan & Linimasa', icon: ListTodo, desc: 'Update kurva-S & bobot progres' },
          { id: 'dokumentasi', label: 'Dokumentasi Foto & Video', icon: Camera, desc: 'Unggah berkas foto & drone video' },
          { id: 'aduan', label: 'Tanggapan Aduan Warga', icon: MessageSquarePlus, desc: 'Respon tiket & aspirasi publik' },
          { id: 'evaluasi', label: 'Verifikasi Evaluasi Cacat', icon: AlertTriangle, desc: 'Tindak lanjut laporan kerusakan' },
        ];
      case 'warga':
      default:
        return [
          { id: 'overview', label: 'Overview & Ringkasan', icon: LayoutDashboard, desc: 'Ringkasan utama & peta sebaran proyek' },
          { id: 'langganan', label: 'Proyek Diikuti (Subscribe)', icon: Bookmark, desc: 'Proyek yang dipantau & notifikasi' },
          { id: 'laporan', label: 'Aduan & Aspirasi Saya', icon: MessageSquarePlus, desc: 'Kirim & pantau tanggapan dinas' },
          { id: 'rating', label: 'Rating & Ulasan Kepuasan', icon: Star, desc: 'Beri penilaian mutu infrastruktur' },
          { id: 'evaluasi', label: 'Evaluasi Cacat Pasca-Proyek', icon: AlertTriangle, desc: 'Lapor cacat fisik dengan skor AI' },
          { id: 'rute', label: 'Rute Alternatif AI', icon: Sparkles, desc: 'Pengalihan jalur cerdas proyek jalan' },
        ];
    }
  };

  const navItems = getNavItems();

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden animate-fade-in"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 bg-[#0f2d48] text-white flex flex-col border-r border-[#1a446c] transition-all duration-300 shadow-xl pb-[env(safe-area-inset-bottom)] ${isCollapsed ? 'w-20' : 'w-72'
          } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* ── 1. HEADER & BRAND ── */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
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
                      if (isMobileOpen) onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${isActive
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
                    {!isCollapsed && isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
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
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/20 hover:text-rose-100 transition-colors cursor-pointer group"
            title={isCollapsed ? 'Keluar dari Akun' : undefined}
          >
            <LogOut className="w-4 h-4 shrink-0 text-rose-400 group-hover:translate-x-0.5 transition-transform" />
            {!isCollapsed && <span>Keluar Akun</span>}
          </button>
        </div>
      </aside>
    </>
  );
};
