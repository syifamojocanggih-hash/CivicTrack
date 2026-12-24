import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { StatStrip } from './components/StatStrip';
import { FeaturesSection } from './components/FeaturesSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { CategoriesSection } from './components/CategoriesSection';
import { RecentProjectsSection } from './components/RecentProjectsSection';
import { CTASection } from './components/CTASection';
import { Footer } from './components/Footer';
import { LoginPage } from './components/LoginPage';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { ProjectDetailModal } from './components/ProjectDetailModal';
import { AIRouteModal } from './components/AIRouteModal';
import { OpenDataModal } from './components/OpenDataModal';
import { DashboardMain } from './components/dashboard/DashboardMain';
import { NearbyMapModal } from './components/NearbyMapModal';
import { PublicMapExplorer } from './components/PublicMapExplorer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { apiService } from './services/api';

import {
  STATS_DATA,
  INITIAL_PROJECTS,
  CATEGORIES_DATA,
  FEATURES_DATA,
  HOW_IT_WORKS_DATA,
} from './data/mockData';
import type { ProyekItem, ProyekKategori, UserProfile, UserRole, StatSummary, CurrentView } from './types';

export function App() {
  // Helper to determine initial view based on browser path/hash
  const getInitialView = (): CurrentView => {
    if (typeof window === 'undefined') return 'landing';
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    if (path === '/login' || hash === '#login' || hash === '#/login') return 'login';
    if (path === '/register' || hash === '#register' || hash === '#/register') return 'register';
    if (path === '/privacy-policy' || path === '/kebijakan-privasi' || hash === '#privacy-policy') return 'privacy-policy';
    if (path === '/dashboard' || hash === '#dashboard' || hash === '#/dashboard') return 'dashboard';
    if (path === '/map' || path === '/peta' || hash === '#map' || hash === '#/map') return 'map-explorer';
    return 'landing';
  };

  const getPrivacyConsentStorageKey = (user: Pick<UserProfile, 'id' | 'email'>) =>
    `civictrack_privacy_login_accepted_${user.id || user.email}`;

  const hasUserAcceptedFirstLoginPrivacy = (user: UserProfile): boolean => {
    if (user.privacy_accepted_at) return true;
    try {
      return localStorage.getItem(getPrivacyConsentStorageKey(user)) === 'true';
    } catch {
      return false;
    }
  };

  // State
  const [projects, setProjects] = useState<ProyekItem[]>(INITIAL_PROJECTS);
  const [stats, setStats] = useState<StatSummary>(STATS_DATA);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<ProyekKategori | null>(null);
  const [activeNav, setActiveNav] = useState<string>('peta');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const savedUser = localStorage.getItem('civictrack_user');
      if (savedUser) return JSON.parse(savedUser);
    } catch { }
    return null;
  });
  const currentUserRef = useRef<UserProfile | null>(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const [currentView, setCurrentView] = useState<CurrentView>(() => {
    const initial = getInitialView();
    const hasSavedUser = Boolean(localStorage.getItem('civictrack_user'));
    if (hasSavedUser && (initial === 'landing' || initial === 'login' || initial === 'register')) {
      return 'dashboard';
    }
    return initial;
  });
  const [authNotice, setAuthNotice] = useState<string>('');
  const [postLoginRedirect, setPostLoginRedirect] = useState<'dashboard' | 'map-explorer' | null>(null);
  const [requiresFirstLoginConsent, setRequiresFirstLoginConsent] = useState<boolean>(false);
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);

  const syncLiveProjects = useCallback(() => {
    apiService.getProjects().then((res) => {
      setIsOfflineMode(!res.isFromBackend);
      if (res.isFromBackend && res.projects.length > 0) {
        setProjects(res.projects);
        try {
          localStorage.setItem('civictrack_all_projects', JSON.stringify(res.projects));
        } catch { }
      }
    }).catch(() => {
      setIsOfflineMode(true);
    });

    apiService.getStats().then((resStats) => {
      setStats(resStats);
    }).catch(() => { });
  }, []);

  // Sync projects and stats from backend on mount, plus restore database user session
  useEffect(() => {
    document.title = 'CivicTrack: Transparansi Pembangunan Daerah';

    // 0. Check real authenticated user session from database
    const token = localStorage.getItem('civictrack_token');
    if (token) {
      apiService
        .getCurrentUser()
        .then((user) => {
          if (user) {
            setCurrentUser(user);
            if (!hasUserAcceptedFirstLoginPrivacy(user)) {
              setRequiresFirstLoginConsent(true);
            }
            try {
              localStorage.setItem('civictrack_user', JSON.stringify(user));
            } catch { }
          } else {
            localStorage.removeItem('civictrack_token');
            localStorage.removeItem('civictrack_user');
            setCurrentUser(null);
          }
        })
        .catch(() => {
          localStorage.removeItem('civictrack_token');
          localStorage.removeItem('civictrack_user');
          setCurrentUser(null);
        });
    }

    // Validate dataset version & clear legacy cache
    try {
      const cacheVer = localStorage.getItem('civictrack_dataset_version');
      if (cacheVer !== 'v2026_35_projects') {
        localStorage.removeItem('civictrack_all_projects');
        localStorage.setItem('civictrack_dataset_version', 'v2026_35_projects');
      }
    } catch { }

    syncLiveProjects();
  }, [syncLiveProjects]);

  // Re-sync live projects & stats whenever navigating back to landing page
  useEffect(() => {
    if (currentView === 'landing') {
      syncLiveProjects();
    }
  }, [currentView, syncLiveProjects]);

  // Modal States
  const [selectedProject, setSelectedProject] = useState<ProyekItem | null>(null);
  const [initialMapProjectId, setInitialMapProjectId] = useState<number | null>(null);
  const [isNearbyModalOpen, setIsNearbyModalOpen] = useState<boolean>(false);
  const [aiRouteModal, setAIRouteModal] = useState<{
    isOpen: boolean;
    projectName: string;
    project?: ProyekItem | null;
    initialSavedRoute?: any;
  }>({
    isOpen: false,
    projectName: '',
    project: null,
    initialSavedRoute: null,
  });
  const [isOpenDataModalOpen, setIsOpenDataModalOpen] = useState<boolean>(false);

  const handleNavigateToMap = (proj: ProyekItem) => {
    setSelectedProject(null);
    setInitialMapProjectId(proj.id);
    navigateToView('map-explorer');
  };

  const handleOpenAIRoute = (name: string, proj?: ProyekItem | null, savedRoute?: any) => {
    const matchedProject = proj || projects.find((p) => p.nama_proyek === name) || null;
    setAIRouteModal({
      isOpen: true,
      projectName: name,
      project: matchedProject,
      initialSavedRoute: savedRoute || null,
    });
  };

  // Real-time synchronization callbacks for created/updated projects
  const handleProjectCreated = (newProject: ProyekItem) => {
    setProjects((prev) => {
      const next = prev.some((p) => p.id === newProject.id) ? prev : [newProject, ...prev];
      try {
        localStorage.setItem('civictrack_all_projects', JSON.stringify(next));
      } catch { }
      return next;
    });
    apiService.getStats().then((resStats) => setStats(resStats)).catch(() => { });
  };

  const handleProjectUpdated = useCallback((updatedProject: ProyekItem) => {
    setProjects((prev) => {
      const existing = prev.find((p) => p.id === updatedProject.id);
      const mergedItem = existing ? { ...existing, ...updatedProject } : updatedProject;
      const next = [mergedItem, ...prev.filter((p) => p.id !== updatedProject.id)];
      try {
        localStorage.setItem('civictrack_all_projects', JSON.stringify(next));
      } catch { }
      return next;
    });
    setSelectedProject((prev) => (prev && prev.id === updatedProject.id ? { ...prev, ...updatedProject } : prev));
    apiService.getStats().then((resStats) => setStats(resStats)).catch(() => { });
  }, []);

  // Listener sinkronisasi live global (Live Sync)
  useEffect(() => {
    const handleGlobalLiveSync = (e: any) => {
      const updated = e.detail as ProyekItem;
      if (!updated || !updated.id) return;
      handleProjectUpdated(updated);
    };

    const handleGlobalLiveDelete = (e: any) => {
      const deletedId = e.detail?.projectId;
      if (!deletedId) return;
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== deletedId);
        try {
          localStorage.setItem('civictrack_all_projects', JSON.stringify(next));
        } catch { }
        return next;
      });
      setSelectedProject((prev) => (prev && prev.id === deletedId ? null : prev));
      apiService.getStats().then((resStats) => setStats(resStats)).catch(() => { });
    };

    window.addEventListener('civictrack_project_updated', handleGlobalLiveSync as EventListener);
    window.addEventListener('civictrack_project_deleted', handleGlobalLiveDelete as EventListener);
    return () => {
      window.removeEventListener('civictrack_project_updated', handleGlobalLiveSync as EventListener);
      window.removeEventListener('civictrack_project_deleted', handleGlobalLiveDelete as EventListener);
    };
  }, [handleProjectUpdated]);

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      // Category filter
      if (selectedCategory) {
        if (selectedCategory === 'fasilitas') {
          if (p.kategori !== 'fasilitas' && p.kategori !== 'gedung_publik') {
            return false;
          }
        } else if (p.kategori !== selectedCategory) {
          return false;
        }
      }
      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = p.nama_proyek.toLowerCase().includes(q);
        const matchDesc = p.deskripsi.toLowerCase().includes(q);
        const matchLoc = (p.nama_wilayah || '').toLowerCase().includes(q);
        const matchCategory = p.kategori.toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchLoc && !matchCategory) {
          return false;
        }
      }
      return true;
    });
  }, [projects, selectedCategory, searchQuery]);

  // Handlers
  const handleSearchSubmit = (q: string) => {
    setSearchQuery(q);
    const recentElem = document.querySelector('#recent-projects');
    if (recentElem) {
      recentElem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSelectChip = (chip: string) => {
    let catMatch: ProyekKategori | null = null;
    if (chip.toLowerCase().includes('jalan') || chip.toLowerCase().includes('jembatan')) {
      catMatch = 'jalan';
    } else if (chip.toLowerCase().includes('taman')) {
      catMatch = 'taman';
    } else if (chip.toLowerCase().includes('drainase')) {
      catMatch = 'drainase';
    } else if (chip.toLowerCase().includes('fasilitas')) {
      catMatch = 'fasilitas';
    }

    if (catMatch) {
      setSelectedCategory(catMatch);
    }
    setSearchQuery(chip);
    const recentElem = document.querySelector('#recent-projects');
    if (recentElem) {
      recentElem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const navigateToView = (view: CurrentView) => {
    const resolvedView: CurrentView =
      currentUserRef.current && (view === 'landing' || view === 'login' || view === 'register')
        ? 'dashboard'
        : view;
    setCurrentView(resolvedView);
    const pathMap: Record<CurrentView, string> = {
      landing: '/',
      dashboard: '/dashboard',
      'map-explorer': '/map',
      login: '/login',
      register: '/register',
      'privacy-policy': '/privacy-policy',
    };
    const target = pathMap[resolvedView] || '/';
    if (typeof window !== 'undefined' && window.location.pathname !== target && window.location.pathname !== target + '/') {
      window.history.pushState({ view: resolvedView }, '', target);
    }
  };

  // Synchronize browser history (back/forward buttons) with CurrentView
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      let nextView: CurrentView = 'landing';
      if (path === '/login' || hash === '#login' || hash === '#/login') {
        nextView = 'login';
      } else if (path === '/register' || hash === '#register' || hash === '#/register') {
        nextView = 'register';
      } else if (path === '/privacy-policy' || path === '/kebijakan-privasi' || hash === '#privacy-policy') {
        nextView = 'privacy-policy';
      } else if (path === '/dashboard' || hash === '#dashboard' || hash === '#/dashboard') {
        nextView = 'dashboard';
      } else if (path === '/map' || path === '/peta' || hash === '#map' || hash === '#/map') {
        nextView = 'map-explorer';
      }
      if (currentUserRef.current && (nextView === 'landing' || nextView === 'login' || nextView === 'register')) {
        nextView = 'dashboard';
      }
      setCurrentView(nextView);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenAuth = (mode: 'login' | 'register' = 'login') => {
    navigateToView(mode);
  };

  const handleCekDisekitarAction = () => {
    navigateToView('map-explorer');
  };

  const handleLoginSuccess = (user: UserProfile) => {
    sessionStorage.removeItem('civictrack_pj_unlocked_project');
    sessionStorage.removeItem('civictrack_active_nav_section');
    currentUserRef.current = user;
    setCurrentUser(user);
    try {
      localStorage.setItem('civictrack_user', JSON.stringify(user));
    } catch { }
    setAuthNotice('');

    if (!hasUserAcceptedFirstLoginPrivacy(user)) {
      setRequiresFirstLoginConsent(true);
      navigateToView('privacy-policy');
      return;
    }

    setRequiresFirstLoginConsent(false);
    if (postLoginRedirect === 'map-explorer') {
      navigateToView('map-explorer');
      setPostLoginRedirect(null);
    } else {
      navigateToView('dashboard');
    }
  };

  const handleAcceptFirstLoginPrivacy = async () => {
    if (!currentUser) return;
    let acceptedAt = new Date().toISOString();
    try {
      const updated = await apiService.acceptPrivacyPolicy();
      if (updated?.privacy_accepted_at) {
        acceptedAt = updated.privacy_accepted_at;
      }
    } catch {
      // Fallback simpan lokal jika offline / sesi lokal
    }
    const nextUser: UserProfile = {
      ...currentUser,
      privacy_accepted_at: acceptedAt,
    };
    setCurrentUser(nextUser);
    try {
      localStorage.setItem(getPrivacyConsentStorageKey(nextUser), 'true');
      localStorage.setItem('civictrack_user', JSON.stringify(nextUser));
    } catch { }
    setRequiresFirstLoginConsent(false);
    if (postLoginRedirect === 'map-explorer') {
      navigateToView('map-explorer');
      setPostLoginRedirect(null);
    } else {
      navigateToView('dashboard');
    }
  };

  const handleOpenDashboard = () => {
    if (!currentUser) {
      setPostLoginRedirect('dashboard');
      setAuthNotice('Silakan masuk ke akun Anda untuk mengakses Dashboard.');
      navigateToView('login');
      return;
    }
    if (!hasUserAcceptedFirstLoginPrivacy(currentUser)) {
      setRequiresFirstLoginConsent(true);
      navigateToView('privacy-policy');
      return;
    }
    navigateToView('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem('civictrack_token');
    localStorage.removeItem('civictrack_user');
    localStorage.removeItem('civictrack_saved_routes');
    if (currentUser?.id) {
      localStorage.removeItem(`civictrack_saved_routes_user_${currentUser.id}`);
    }
    sessionStorage.removeItem('civictrack_pj_unlocked_project');
    sessionStorage.removeItem('civictrack_active_nav_section');
    currentUserRef.current = null;
    setCurrentUser(null);
    setRequiresFirstLoginConsent(false);
    navigateToView('landing');
    setPostLoginRedirect(null);
    setAuthNotice('');
  };

  const handleSwitchRole = (newRole: UserRole) => {
    if (currentUser) {
      setCurrentUser({
        ...currentUser,
        role: newRole,
      });
    }
  };

  const handleOpenFeature = (featureId: string) => {
    if (featureId === 'ai') {
      const targetProj = projects[0] || null;
      setAIRouteModal({
        isOpen: true,
        projectName: targetProj ? targetProj.nama_proyek : 'Rekomendasi Rute Pembangunan',
        project: targetProj,
      });
    } else if (featureId === 'open') {
      setIsOpenDataModalOpen(true);
    } else if (featureId === 'map') {
      handleCekDisekitarAction();
    } else if (featureId === 'report' || featureId === 'progress') {
      if (projects.length > 0) {
        setSelectedProject(projects[0]);
      }
    } else if (featureId === 'notif') {
      if (!currentUser) {
        handleOpenAuth('register');
      } else {
        navigateToView('dashboard');
      }
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCategory(null);
  };

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans text-[#212529]">
      {/* ── CONDITIONAL RENDERING: PRIVACY CONSENT / PAGE vs LOGIN/REGISTER vs MAP EXPLORER vs DASHBOARD vs LANDING PAGE ── */}
      {(requiresFirstLoginConsent && currentUser) || currentView === 'privacy-policy' ? (
        <PrivacyPolicyPage
          mode={requiresFirstLoginConsent && currentUser ? 'first-login-consent' : 'view'}
          user={currentUser}
          onBack={() => navigateToView('landing')}
          onAcceptFirstLogin={handleAcceptFirstLoginPrivacy}
          onDeclineFirstLogin={handleLogout}
        />
      ) : currentView === 'login' || currentView === 'register' ? (
        <LoginPage
          initialMode={currentView === 'register' ? 'register' : 'login'}
          notice={authNotice}
          onLoginSuccess={handleLoginSuccess}
          onBackToHome={() => {
            setAuthNotice('');
            navigateToView('landing');
          }}
        />
      ) : currentView === 'map-explorer' ? (
        <ErrorBoundary fallbackTitle="Peta Spasial Sedang Dioptimalkan">
          <PublicMapExplorer
            currentUser={currentUser}
            projects={projects}
            onBackToLanding={() => navigateToView('landing')}
            onOpenDashboard={() => navigateToView('dashboard')}
            onOpenProjectDetail={(proj) => setSelectedProject(proj)}
            onOpenAIRoute={(name, proj) => handleOpenAIRoute(name, proj)}
            onOpenAuth={(mode) => handleOpenAuth(mode)}
            initialProjectId={initialMapProjectId}
          />
        </ErrorBoundary>
      ) : currentUser ? (
        <ErrorBoundary fallbackTitle="Dashboard CivicTrack Sedang Dioptimalkan">
          <DashboardMain
            key={currentUser.id}
            currentUser={currentUser}
            projects={projects}
            onOpenMapExplorer={() => navigateToView('map-explorer')}
            onLogout={handleLogout}
            onSwitchRole={handleSwitchRole}
            onOpenProjectDetail={(proj) => setSelectedProject(proj)}
            onOpenAIRoute={(name, proj, savedRoute) => {
              handleOpenAIRoute(name, proj, savedRoute);
            }}
            onOpenOpenDataModal={() => setIsOpenDataModalOpen(true)}
            onProjectCreated={handleProjectCreated}
            onProjectUpdated={handleProjectUpdated}
          />
        </ErrorBoundary>
      ) : (
        <>
          {/* ── NAVBAR ── */}
          <Navbar
            currentUser={currentUser}
            onOpenAuth={handleOpenAuth}
            onLogout={handleLogout}
            activeNav={activeNav}
            setActiveNav={setActiveNav}
            currentView={currentView}
            onNavigateView={(view) => navigateToView(view)}
            onSelectProjectNotification={(proyekId) => {
              const proj = projects.find((p) => p.id === proyekId);
              if (proj) setSelectedProject(proj);
            }}
            onOpenAIRoute={(name, proj) => handleOpenAIRoute(name, proj)}
          />

          {isOfflineMode && (
            <div
              role="status"
              className="bg-[#FFEFCC] border-b border-[#8A5300]/20 text-[#8A5300] px-4 py-2 text-xs font-medium text-center"
            >
              Mode Offline / Data Contoh: Server backend belum terhubung, menampilkan data cadangan lokal.
            </div>
          )}

          {/* ── ABOVE-THE-FOLD: HERO + STAT STRIP FIT 100% VIEWPORT ── */}
          <div className="lg:min-h-[calc(100dvh-64px)] flex flex-col">
            {/* ── HERO ── */}
            <HeroSection
              onOpenNearbyMap={handleCekDisekitarAction}
              onOpenDashboard={handleOpenDashboard}
              onOpenAuth={(mode = 'login') => handleOpenAuth(mode)}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              onSearchSubmit={handleSearchSubmit}
              onSelectChip={handleSelectChip}
              onSelectProject={(proj) => setSelectedProject(proj)}
              projects={projects}
            />

            {/* ── STAT STRIP ── */}
            <StatStrip stats={stats} />
          </div>

          {/* ── FEATURES ── */}
          <FeaturesSection
            features={FEATURES_DATA}
            onOpenFeature={handleOpenFeature}
          />

          {/* ── HOW IT WORKS ── */}
          <HowItWorksSection steps={HOW_IT_WORKS_DATA} />

          {/* ── CATEGORIES ── */}
          <CategoriesSection
            categories={CATEGORIES_DATA}
            projects={projects}
            selectedCategory={selectedCategory}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              if (cat) {
                const recentElem = document.querySelector('#recent-projects');
                if (recentElem) {
                  recentElem.scrollIntoView({ behavior: 'smooth' });
                }
              }
            }}
          />

          {/* ── RECENT PROJECTS ── */}
          <RecentProjectsSection
            projects={filteredProjects}
            onSelectProject={(proj) => setSelectedProject(proj)}
            selectedCategory={selectedCategory}
            onClearFilters={handleClearFilters}
            searchQuery={searchQuery}
            onOpenMapExplorer={() => navigateToView('map-explorer')}
          />

          {/* ── CTA SECTION ── */}
          <CTASection
            onRegisterClick={() => handleOpenAuth('register')}
            onOpenMapClick={() => setIsNearbyModalOpen(true)}
          />

          {/* ── FOOTER ── */}
          <Footer
            onOpenOpenData={() => setIsOpenDataModalOpen(true)}
            onOpenPrivacyPolicy={() => navigateToView('privacy-policy')}
          />
        </>
      )}

      {/* ── GLOBAL MODALS ── */}
      <NearbyMapModal
        isOpen={isNearbyModalOpen}
        onClose={() => setIsNearbyModalOpen(false)}
        projects={projects}
        onSelectProject={(proj) => setSelectedProject(proj)}
        onOpenAIRoute={(name) => handleOpenAIRoute(name)}
      />

      <ProjectDetailModal
        project={selectedProject}
        isOpen={!!selectedProject && currentView !== 'map-explorer'}
        onClose={() => setSelectedProject(null)}
        currentUser={currentUser}
        onOpenAIRoute={(name) => handleOpenAIRoute(name, selectedProject)}
        onOpenAuth={() => handleOpenAuth('login')}
        onProjectUpdated={handleProjectUpdated}
        onNavigateToMap={handleNavigateToMap}
      />

      <AIRouteModal
        isOpen={aiRouteModal.isOpen}
        projectName={aiRouteModal.projectName}
        project={aiRouteModal.project}
        allProjects={projects}
        initialSavedRoute={aiRouteModal.initialSavedRoute}
        currentUser={currentUser}
        onOpenAuth={(mode = 'login') => handleOpenAuth(mode)}
        onClose={() => setAIRouteModal({ isOpen: false, projectName: '', project: null, initialSavedRoute: null })}
      />

      <OpenDataModal
        isOpen={isOpenDataModalOpen}
        projects={projects}
        onClose={() => setIsOpenDataModalOpen(false)}
      />
    </div>
  );
}

export default App;

