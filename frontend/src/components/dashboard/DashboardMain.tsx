import React, { useState, useEffect, useRef } from 'react';
import { LayoutDashboard, Map, FolderKanban, Menu } from 'lucide-react';
import { DashboardSidebar } from './DashboardSidebar';
import { DashboardHeader } from './DashboardHeader';
import { WargaDashboard } from './WargaDashboard';
import { AdminDinasDashboard } from './AdminDinasDashboard';
import { PimpinanDashboard } from './PimpinanDashboard';
import { ErrorBoundary } from '../ErrorBoundary';
import type { UserProfile, ProyekItem, UserRole } from '../../types';

interface DashboardMainProps {
  currentUser: UserProfile;
  projects: ProyekItem[];
  onOpenMapExplorer?: () => void;
  onLogout: () => void;
  onSwitchRole?: (role: UserRole) => void;
  onOpenProjectDetail: (project: ProyekItem) => void;
  onOpenAIRoute: (projectName: string, project?: ProyekItem | null, savedRoute?: any) => void;
  onOpenOpenDataModal: () => void;
  onProjectCreated?: (project: ProyekItem) => void;
  onProjectUpdated?: (project: ProyekItem) => void;
}

export const DashboardMain: React.FC<DashboardMainProps> = ({
  currentUser,
  projects,
  onOpenMapExplorer,
  onLogout,
  onSwitchRole,
  onOpenProjectDetail,
  onOpenAIRoute,
  onOpenOpenDataModal,
  onProjectCreated,
  onProjectUpdated,
}) => {
  // Sidebar state
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Default active section per role
  const getDefaultSection = (_role: UserRole) => {
    return 'overview';
  };

  // Persist active section across page refreshes within the session
  const [activeNavSection, setActiveNavSection] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem('civictrack_active_nav_section');
      if (saved) return saved;
    } catch {}
    return getDefaultSection(currentUser.role);
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('civictrack_active_nav_section', activeNavSection);
    } catch {}
  }, [activeNavSection]);

  // Reset section only when role actually switches (keep persisted section across reload)
  const prevRoleRef = useRef<UserRole>(currentUser.role);
  useEffect(() => {
    if (prevRoleRef.current === currentUser.role) return;
    prevRoleRef.current = currentUser.role;
    const defaultSec = getDefaultSection(currentUser.role);
    setActiveNavSection(defaultSec);
    try {
      sessionStorage.setItem('civictrack_active_nav_section', defaultSec);
    } catch {}
  }, [currentUser.role]);

  // Compute title for the top header breadcrumb
  const getNavTitle = () => {
    switch (activeNavSection) {
      case 'overview':
        return 'Dashboard Ringkasan & Monitoring';
      case 'langganan':
        return 'Proyek Diikuti';
      case 'laporan':
        return 'Kanal Aduan & Aspirasi Publik';
      case 'rating':
        return 'Rating & Ulasan Kepuasan Warga';
      case 'evaluasi':
        return 'Evaluasi Cacat Pasca-Proyek (FHO)';
      case 'rute':
        return 'Rekomendasi Jalur Alternatif (AI)';
      case 'kinerja_dinas':
        return 'Matriks Kinerja Organisasi Perangkat Daerah (OPD)';
      case 'sebaran_wilayah':
        return 'Sebaran Wilayah & Rekapitulasi Agregat';
      case 'sentimen_ai':
        return 'Analisis Aspirasi Publik (Groq AI)';
      case 'lead_time':
        return 'Lead Time Advantage & Peringatan Dini';
      case 'laporan_eksekutif':
        return 'Pusat Unduh Laporan Eksekutif Daerah';
      case 'proyek':
        return 'Pengelolaan & Input Proyek Pembangunan';
      case 'linimasa':
        return 'Manajemen Tahapan & Bobot Linimasa';
      case 'dokumentasi':
        return 'Dokumentasi Foto & Video Lapangan';
      case 'aduan':
        return 'Tanggapan Aduan & Aspirasi Warga';
      default:
        return 'Dashboard CivicTrack';
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex font-sans text-[#212529] relative">
      {/* ── 1. SIDEBAR NAVIGATION ── */}
      <DashboardSidebar
        currentUser={currentUser}
        activeNavSection={activeNavSection}
        onSelectNavSection={(sec) => setActiveNavSection(sec)}
        onOpenMapExplorer={onOpenMapExplorer}
        onLogout={onLogout}
        onSwitchRole={onSwitchRole}
        onOpenOpenDataModal={onOpenOpenDataModal}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* ── 2. MAIN CONTENT WRAPPER ── */}
      <div
        className={`flex-1 flex flex-col min-w-0 pb-20 md:pb-0 transition-all duration-300 ${
          isSidebarCollapsed ? 'md:pl-20' : 'md:pl-72'
        }`}
      >
        {/* Top Header Bar */}
        <DashboardHeader
          currentUser={currentUser}
          onLogout={onLogout}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
          activeNavTitle={getNavTitle()}
          onSelectProjectNotification={(pId) => {
            const found = projects.find((p) => p.id === pId);
            if (found) onOpenProjectDetail(found);
          }}
          onOpenAIRoute={onOpenAIRoute}
          onOpenMapExplorer={onOpenMapExplorer}
        />

        {/* Main Content View (Driven by Active Role & Section) */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <ErrorBoundary fallbackTitle="Panel Dashboard Sedang Memuat">
            {/* Role 1: Warga Masyarakat */}
            {currentUser.role === 'warga' && (
              <WargaDashboard
                currentUser={currentUser}
                projects={projects}
                onOpenProjectDetail={onOpenProjectDetail}
                onOpenAIRoute={onOpenAIRoute}
                activeSection={activeNavSection}
                onSelectSection={(sec) => setActiveNavSection(sec)}
                onOpenMapExplorer={onOpenMapExplorer}
                onProjectUpdated={onProjectUpdated}
              />
            )}

            {/* Role 2: Aparatur Pemerintah & Pimpinan Instansi (Monitoring Eksekutif & Manajemen Proyek) */}
            {(currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi') && (
              ['proyek', 'linimasa', 'dokumentasi', 'aduan', 'evaluasi'].includes(activeNavSection) ? (
                <AdminDinasDashboard
                  currentUser={currentUser}
                  projects={projects}
                  onOpenProjectDetail={onOpenProjectDetail}
                  activeSection={activeNavSection}
                  onSelectSection={(sec) => setActiveNavSection(sec)}
                  onOpenMapExplorer={onOpenMapExplorer}
                  onProjectCreated={onProjectCreated}
                  onProjectUpdated={onProjectUpdated}
                />
              ) : (
                <PimpinanDashboard
                  currentUser={currentUser}
                  projects={projects}
                  onOpenProjectDetail={onOpenProjectDetail}
                  activeSection={activeNavSection}
                  onSelectSection={(sec) => setActiveNavSection(sec)}
                  onOpenMapExplorer={onOpenMapExplorer}
                />
              )
            )}

            {/* Role 3: Penanggung Jawab Proyek (Kelola Proyek, Update Tahapan, Upload Foto/Video & Respon Aduan) */}
            {(currentUser.role === 'penanggung_jawab' ||
              currentUser.role === 'admin_dinas' ||
              currentUser.role === 'pemerintah' ||
              (!['warga', 'aparatur_pemerintah', 'pimpinan_instansi'].includes(currentUser.role))) && (
              <AdminDinasDashboard
                currentUser={currentUser}
                projects={projects}
                onOpenProjectDetail={onOpenProjectDetail}
                activeSection={activeNavSection}
                onSelectSection={(sec) => setActiveNavSection(sec)}
                onOpenMapExplorer={onOpenMapExplorer}
                onProjectCreated={onProjectCreated}
                onProjectUpdated={onProjectUpdated}
              />
            )}
          </ErrorBoundary>
        </main>

        {/* Footer for Dashboard */}
        <footer className="border-t border-[#DCE0E6] bg-white py-4 text-center text-xs text-[#6C757D] mt-auto">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-center gap-2">
            <span>&copy; {new Date().getFullYear()} CivicTrack — Sistem Transparansi &amp; Akuntabilitas Pembangunan Daerah</span>
          </div>
        </footer>
      </div>

      {/* ── 3. MOBILE PWA BOTTOM NAVIGATION BAR ── */}
      <nav
        aria-label="Navigasi Cepat Mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[rgba(11,18,32,0.08)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-16 max-w-md mx-auto px-1">
          <button
            type="button"
            onClick={() => setActiveNavSection('overview')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeNavSection === 'overview'
                ? 'text-[#184C78]'
                : 'text-[#525C6D] hover:text-[#0B1220]'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Overview</span>
          </button>

          {onOpenMapExplorer ? (
            <button
              type="button"
              onClick={onOpenMapExplorer}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#525C6D] hover:text-[#184C78] transition-colors cursor-pointer"
            >
              <Map className="w-5 h-5" />
              <span>Peta</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                setActiveNavSection(
                  currentUser.role === 'warga' ? 'langganan' : 'aduan'
                )
              }
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#525C6D] hover:text-[#184C78] transition-colors cursor-pointer"
            >
              <Map className="w-5 h-5" />
              <span>{currentUser.role === 'warga' ? 'Diikuti' : 'Aduan'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setActiveNavSection(
                currentUser.role === 'warga'
                  ? 'laporan'
                  : currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi'
                  ? 'kinerja_dinas'
                  : 'proyek'
              )
            }
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              ['laporan', 'kinerja_dinas', 'proyek'].includes(activeNavSection)
                ? 'text-[#184C78]'
                : 'text-[#525C6D] hover:text-[#0B1220]'
            }`}
          >
            <FolderKanban className="w-5 h-5" />
            <span>
              {currentUser.role === 'warga'
                ? 'Laporan'
                : currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi'
                ? 'OPD'
                : 'Proyek'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#525C6D] hover:text-[#184C78] transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
