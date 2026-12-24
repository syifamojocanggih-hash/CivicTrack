import React, { useState, useEffect, useRef } from 'react';
import { LayoutDashboard, Map, FolderKanban, ListTodo, MessageSquare, MessageSquarePlus, BarChart3, Bookmark, Menu, X, LogOut } from 'lucide-react';
import { readUnlockedProject } from '../../utils/adminOwnership';
import { ProjectAccess } from './ProjectAccess';
import { ActiveProject, DashboardSidebar, getDashboardNavItems } from './DashboardSidebar';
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
  const isAdminDinasRole = (role: UserRole) =>
    role === 'penanggung_jawab' || role === 'admin_dinas' || role === 'pemerintah';

  const isOfficer = isAdminDinasRole(currentUser.role);
  const [project, setProject] = useState<ProyekItem | null>(() => isOfficer ? readUnlockedProject() : null);

  useEffect(() => {
    if (!isOfficer) return;
    try {
      if (project) {
        const { kode_akses: _key, ...summary } = project;
        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(summary));
      } else {
        sessionStorage.removeItem('civictrack_pj_unlocked_project');
      }
    } catch {
      // The current workspace still works when storage is unavailable.
    }
  }, [isOfficer, project]);

  const getDefaultSection = (role: UserRole) => {
    return isAdminDinasRole(role) ? 'proyek' : 'overview';
  };

  // Persist active section across page refreshes within the session
  const [activeNavSection, setActiveNavSection] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem('civictrack_active_nav_section');
      if (saved) {
        if (isAdminDinasRole(currentUser.role) && saved === 'overview') {
          return 'proyek';
        }
        return saved;
      }
    } catch {}
    return getDefaultSection(currentUser.role);
  });

  const [showPimpinanCreateModal, setShowPimpinanCreateModal] = useState(false);

  useEffect(() => {
    const handleOpen = () => setShowPimpinanCreateModal(true);
    window.addEventListener('civictrack_open_new_project_modal', handleOpen);
    return () => window.removeEventListener('civictrack_open_new_project_modal', handleOpen);
  }, []);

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
        return 'Aduan & Evaluasi Proyek';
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

  const getMobileNavTitle = () => {
    switch (activeNavSection) {
      case 'proyek':
        return 'Kelola Proyek';
      case 'linimasa':
        return 'Tahapan & Linimasa';
      case 'dokumentasi':
        return 'Dokumentasi';
      case 'aduan':
        return 'Aduan Warga';
      case 'evaluasi':
        return 'Evaluasi Cacat';
      default:
        return getNavTitle();
    }
  };

  function changeProject(next: ProyekItem | null) {
    setIsMobileSidebarOpen(false);
    setActiveNavSection('proyek');
    setProject(next);
    document.documentElement.scrollTop = 0;
  }

  if (isOfficer && !project) {
    return <ProjectAccess user={currentUser} projects={projects} onOpen={changeProject} onLogout={onLogout} />;
  }

  const activeProject = isOfficer && project
    ? <ActiveProject project={project} onChange={() => changeProject(null)} />
    : null;

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex font-sans text-[#212529] relative">
      {/* ── 1. SIDEBAR NAVIGATION ── */}
      <DashboardSidebar
        activeProject={activeProject}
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
        className={`flex-1 flex flex-col min-w-0 overflow-x-hidden pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0 transition-all duration-300 ${
          isSidebarCollapsed ? 'md:pl-20' : 'md:pl-72'
        }`}
      >
        {/* Top Header Bar */}
        <DashboardHeader
          currentUser={currentUser}
          onLogout={onLogout}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
          activeNavTitle={getNavTitle()}
          mobileNavTitle={getMobileNavTitle()}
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
              ['proyek', 'linimasa', 'dokumentasi', 'aduan'].includes(activeNavSection) ? (
                <div className="space-y-8">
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
                  {activeNavSection === 'aduan' && (
                    <PimpinanDashboard
                      embedded
                      currentUser={currentUser}
                      projects={projects}
                      onOpenProjectDetail={onOpenProjectDetail}
                      activeSection="sebaran_wilayah"
                      onSelectSection={(sec) => setActiveNavSection(sec)}
                    />
                  )}
                </div>
              ) : (
                <>
                  <PimpinanDashboard
                    currentUser={currentUser}
                    projects={projects}
                    onOpenProjectDetail={onOpenProjectDetail}
                    activeSection={activeNavSection}
                    onSelectSection={(sec) => setActiveNavSection(sec)}
                    onOpenMapExplorer={onOpenMapExplorer}
                  />
                  {showPimpinanCreateModal && (
                    <AdminDinasDashboard
                      createModalOnly
                      onCloseCreateModal={() => setShowPimpinanCreateModal(false)}
                      currentUser={currentUser}
                      projects={projects}
                      onOpenProjectDetail={onOpenProjectDetail}
                      activeSection="proyek"
                      onSelectSection={(sec) => setActiveNavSection(sec)}
                      onOpenMapExplorer={onOpenMapExplorer}
                      onProjectCreated={onProjectCreated}
                      onProjectUpdated={onProjectUpdated}
                    />
                  )}
                </>
              )
            )}

            {/* Role 3: Penanggung Jawab Proyek (Kelola Proyek, Update Tahapan, Upload Foto/Video & Respon Aduan) */}
            {(currentUser.role === 'penanggung_jawab' ||
              currentUser.role === 'admin_dinas' ||
              currentUser.role === 'pemerintah' ||
              (!['warga', 'aparatur_pemerintah', 'pimpinan_instansi'].includes(currentUser.role))) && (
              <AdminDinasDashboard
                unlockedProject={isOfficer ? project : null}
                setUnlockedProject={setProject}
                currentUser={isOfficer && currentUser.role !== 'penanggung_jawab'
                  ? { ...currentUser, role: 'penanggung_jawab' } : currentUser}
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

      {/* ── 3. MOBILE BOTTOM SHEET MENU (NO SIDE DRAWER) ── */}
      {isMobileSidebarOpen && (
        <>
          <div
            onClick={() => setIsMobileSidebarOpen(false)}
            className="md:hidden fixed inset-0 z-40 bg-black/40 backdrop-blur-xs animate-fade-in"
          />
          <div
            role="dialog"
            aria-label="Menu Navigasi Mobile"
            className="md:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] inset-x-0 z-50 bg-white rounded-t-2xl border-t border-slate-200 shadow-2xl p-4 max-h-[70dvh] overflow-y-auto animate-fade-in"
          >
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-100">
              <span className="text-sm font-extrabold text-slate-900">Menu Navigasi</span>
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(false)}
                className="grid size-11 place-items-center rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {activeProject && <div className="mb-3 rounded-xl bg-primary-pressed text-white">{activeProject}</div>}
            <div className="space-y-1">
              {getDashboardNavItems(currentUser.role).map((item) => {
                const Icon = item.icon;
                const isActive = activeNavSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNavSection(item.id);
                      setIsMobileSidebarOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#EBF4FB] text-[#184C78]'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-3 mt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  onLogout();
                }}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Keluar Akun</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── 4. MOBILE PWA BOTTOM NAVIGATION BAR ── */}
      <nav
        aria-label="Navigasi Cepat Mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[rgba(11,18,32,0.08)] pb-[env(safe-area-inset-bottom)]"
      >
        {isAdminDinasRole(currentUser.role) ? (
          <div className="grid grid-cols-4 h-16 max-w-md mx-auto px-1">
            <button
              type="button"
              onClick={() => setActiveNavSection('proyek')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                activeNavSection === 'proyek'
                  ? 'text-[#0D3050]'
                  : 'text-[#525C6D] hover:text-[#0B1220]'
              }`}
            >
              <FolderKanban className="w-5 h-5" />
              <span>Proyek</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveNavSection('linimasa')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                activeNavSection === 'linimasa'
                  ? 'text-[#0D3050]'
                  : 'text-[#525C6D] hover:text-[#0B1220]'
              }`}
            >
              <ListTodo className="w-5 h-5" />
              <span>Tahapan</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveNavSection('aduan')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                activeNavSection === 'aduan'
                  ? 'text-[#0D3050]'
                  : 'text-[#525C6D] hover:text-[#0B1220]'
              }`}
            >
              <MessageSquare className="w-5 h-5" />
              <span>Aduan</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                isMobileSidebarOpen || ['dokumentasi', 'evaluasi'].includes(activeNavSection)
                  ? 'text-[#0D3050]'
                  : 'text-[#525C6D] hover:text-[#0D3050]'
              }`}
            >
              <Menu className="w-5 h-5" />
              <span>Menu</span>
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-4 h-16 max-w-md mx-auto px-1">
          <button
            type="button"
            onClick={() =>
              setActiveNavSection(isAdminDinasRole(currentUser.role) ? 'proyek' : 'overview')
            }
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              (isAdminDinasRole(currentUser.role)
                ? activeNavSection === 'proyek'
                : activeNavSection === 'overview')
                ? 'text-[#184C78]'
                : 'text-[#525C6D] hover:text-[#0B1220]'
            }`}
          >
            {isAdminDinasRole(currentUser.role) ? (
              <FolderKanban className="w-5 h-5" />
            ) : (
              <LayoutDashboard className="w-5 h-5" />
            )}
            <span>{isAdminDinasRole(currentUser.role) ? 'Proyek' : 'Overview'}</span>
          </button>

          {onOpenMapExplorer ? (
            <button
              type="button"
              onClick={onOpenMapExplorer}
              className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#525C6D] hover:text-[#184C78] transition-colors cursor-pointer"
            >
              <Map className="w-5 h-5" />
              <span>Peta</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                setActiveNavSection(
                  currentUser.role === 'warga' ? 'langganan' : 'linimasa'
                )
              }
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                (currentUser.role === 'warga'
                  ? activeNavSection === 'langganan'
                  : activeNavSection === 'linimasa')
                  ? 'text-[#184C78]'
                  : 'text-[#525C6D] hover:text-[#184C78]'
              }`}
            >
              {currentUser.role === 'warga' ? (
                <Bookmark className="w-5 h-5" />
              ) : (
                <Map className="w-5 h-5" />
              )}
              <span>{currentUser.role === 'warga' ? 'Diikuti' : 'Linimasa'}</span>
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
                  : 'aduan'
              )
            }
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              (currentUser.role === 'warga'
                ? activeNavSection === 'laporan'
                : currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi'
                ? activeNavSection === 'kinerja_dinas'
                : activeNavSection === 'aduan')
                ? 'text-[#184C78]'
                : 'text-[#525C6D] hover:text-[#0B1220]'
            }`}
          >
            {currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi' ? (
              <BarChart3 className="w-5 h-5" />
            ) : (
              <MessageSquarePlus className="w-5 h-5" />
            )}
            <span>
              {currentUser.role === 'warga'
                ? 'Laporan'
                : currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi'
                ? 'OPD'
                : 'Aduan'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              isMobileSidebarOpen ||
              (currentUser.role === 'warga' && ['langganan', 'rating', 'rute'].includes(activeNavSection))
                ? 'text-[#184C78]'
                : 'text-[#525C6D] hover:text-[#184C78]'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>Menu</span>
          </button>
        </div>
        )}
      </nav>
    </div>
  );
};
