import React, { useState, useEffect, useRef } from 'react';
import { LogOut, Menu, X, Shield, Bell, AlertTriangle, ChevronRight } from 'lucide-react';
import type { UserProfile, ApiNotificationItem, CurrentView } from '../types';
import { apiService } from '../services/api';
import { CivicTrackLogo } from './CivicTrackLogo';
import { formatRelativeTimeJakarta } from '../utils/dateFormat';
import { parseNotifProgress } from '../utils/notificationFormat';

interface NavbarProps {
  currentUser: UserProfile | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
  activeNav: string;
  setActiveNav: (nav: string) => void;
  onFilterCategory?: (cat: string | null) => void;
  currentView?: CurrentView;
  onNavigateView?: (view: CurrentView) => void;
  onSelectProjectNotification?: (proyekId: number) => void;
  onOpenAIRoute?: (projectName: string, project?: any) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  onOpenAuth,
  onLogout,
  activeNav,
  setActiveNav,
  currentView = 'landing',
  onNavigateView,
  onSelectProjectNotification,
  onOpenAIRoute,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<ApiNotificationItem[]>([]);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  // Polling notifikasi berkala saat pengguna sedang login
  useEffect(() => {
    if (!currentUser) {
      setNotifications([]);
      return;
    }

    const fetchNotifs = () => {
      apiService.getNotifications().then((res) => {
        setNotifications(res);
      }).catch(() => {});
    };

    fetchNotifs();
    const interval = setInterval(fetchNotifs, 30000); // 30s interval
    return () => clearInterval(interval);
  }, [currentUser]);

  // Tutup dropdown saat klik di luar area notifikasi (sembarang arah) atau tombol Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifMenu(false);
      }
    };

    if (showNotifMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showNotifMenu]);

  const handleNotificationClick = async (item: ApiNotificationItem) => {
    if (!item.is_read) {
      await apiService.markNotificationRead(item.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
    }
    if (item.proyek_id && onSelectProjectNotification) {
      onSelectProjectNotification(item.proyek_id);
      setShowNotifMenu(false);
    }
  };

  const handleMarkAllRead = async () => {
    await apiService.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const formatRelativeTime = (dateStr: string) => formatRelativeTimeJakarta(dateStr);

  const handleNavClick = (nav: string, href: string) => {
    setActiveNav(nav);
    setIsMobileMenuOpen(false);
    if (currentView !== 'landing' && onNavigateView) {
      onNavigateView('landing');
      setTimeout(() => {
        const element = document.querySelector(href);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    } else {
      const element = document.querySelector(href);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-[rgba(11,18,32,0.08)] h-14 flex items-center px-4 sm:px-8 transition-colors">
      <div className="w-full max-w-[1180px] mx-auto flex items-center justify-between">
        {/* Logo */}
        <a 
          href="#" 
          onClick={(e) => { e.preventDefault(); handleNavClick('beranda', '#hero'); }}
          className="flex items-center no-underline mr-4 sm:mr-6 shrink-0 group"
          title="CivicTrack Beranda"
        >
          <CivicTrackLogo size="sm" />
        </a>

        {/* Desktop Navigation Links */}
        <div className="hidden lg:flex items-center gap-1 flex-1 ml-3">
          <button
            onClick={() => handleNavClick('beranda', '#hero')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              activeNav === 'beranda' && currentView === 'landing' ? 'text-[#184C78] font-semibold bg-[#EBF4FB]' : 'text-[#525C6D] hover:bg-[#EEF2F8] hover:text-[#0B1220]'
            }`}
          >
            Beranda
          </button>

          <button
            onClick={() => handleNavClick('fitur', '#features')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              activeNav === 'fitur' && currentView === 'landing' ? 'text-[#184C78] font-semibold bg-[#EBF4FB]' : 'text-[#525C6D] hover:bg-[#EEF2F8] hover:text-[#0B1220]'
            }`}
          >
            Fitur
          </button>

          <button
            onClick={() => handleNavClick('alur', '#how-it-works')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              activeNav === 'alur' && currentView === 'landing' ? 'text-[#184C78] font-semibold bg-[#EBF4FB]' : 'text-[#525C6D] hover:bg-[#EEF2F8] hover:text-[#0B1220]'
            }`}
          >
            Alur Partisipasi
          </button>

          <button
            onClick={() => handleNavClick('daftar', '#recent-projects')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              activeNav === 'daftar' && currentView === 'landing' ? 'text-[#184C78] font-semibold bg-[#EBF4FB]' : 'text-[#525C6D] hover:bg-[#EEF2F8] hover:text-[#0B1220]'
            }`}
          >
            Daftar Proyek
          </button>
        </div>

        {/* Right action buttons / User status */}
        <div className="hidden sm:flex items-center gap-2.5">
          {currentUser ? (
            <div className="flex items-center gap-2">
              {/* Notification Bell with Badge & Dropdown */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => setShowNotifMenu(!showNotifMenu)}
                  className="relative p-2 text-[#525C6D] hover:text-[#0B1220] hover:bg-[#EEF2F8] rounded-full transition-colors cursor-pointer"
                  title="Notifikasi Pembaruan Proyek"
                  aria-label="Notifikasi Pembaruan Proyek"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-4 h-4 px-1 bg-[#B81D1A] text-white text-[9px] font-bold rounded-full flex items-center justify-center ring-2 ring-white tabular-nums">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                {showNotifMenu && (
                  <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-[340px] max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 animate-fade-in">
                    <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100">
                      <span className="text-sm font-extrabold text-slate-900">Notifikasi</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-xs font-bold text-[#0D7A5F] hover:underline cursor-pointer"
                        >
                          Tandai dibaca
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-7 text-center text-xs text-slate-400">
                          <Bell className="w-6 h-6 mx-auto mb-2 opacity-30" />
                          <p className="font-medium">Belum ada notifikasi pembaruan</p>
                        </div>
                      ) : (
                        notifications.map((item) => {
                          const isOverlap =
                            item.is_high_priority ||
                            item.target_type === 'route_overlap' ||
                            item.pesan.includes('PRIORITAS TINGGI') ||
                            item.pesan.includes('Rute Harian');
                          const prog = !isOverlap ? parseNotifProgress(item.pesan) : null;
                          return (
                            <div
                              key={item.id}
                              onClick={() => handleNotificationClick(item)}
                              className="px-4 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                                    item.is_read
                                      ? 'bg-transparent'
                                      : isOverlap
                                      ? 'bg-rose-600'
                                      : 'bg-[#2563EB]'
                                  }`}
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="text-sm font-bold text-slate-900 leading-snug">
                                    {item.nama_proyek || 'CivicTrack Info'}
                                  </div>

                                  {isOverlap ? (
                                    <div className="mt-1 space-y-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] font-bold uppercase tracking-wide text-rose-700 inline-flex items-center gap-1">
                                          <AlertTriangle className="w-3 h-3" />
                                          <span>Rute Harianmu Terdampak</span>
                                        </span>
                                        <span className="text-[11px] text-slate-400 shrink-0">
                                          {formatRelativeTime(item.created_at)}
                                        </span>
                                      </div>
                                      <p className="text-xs text-slate-600 leading-relaxed">{item.pesan}</p>
                                      {onOpenAIRoute && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onOpenAIRoute(item.nama_proyek || '', null);
                                            setShowNotifMenu(false);
                                          }}
                                          className="mt-1 px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <span>Lihat Rute Alternatif</span>
                                          <ChevronRight className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  ) : prog ? (
                                    <div className="mt-2 space-y-1.5">
                                      <div className="flex items-baseline justify-between gap-2">
                                        <div className="flex items-baseline gap-2 tabular-nums">
                                          <span className="text-2xl font-extrabold text-slate-900 leading-none tracking-tight">
                                            {prog.percent}%
                                          </span>
                                          {prog.deltaText && (
                                            <span className="text-xs font-bold text-[#0D7A5F]">
                                              {prog.deltaText}
                                            </span>
                                          )}
                                        </div>
                                        <span className="text-[11px] text-slate-500 shrink-0">
                                          {formatRelativeTime(item.created_at)}
                                        </span>
                                      </div>
                                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                                        <div
                                          className="h-full bg-[#0D7A5F] rounded-full transition-all"
                                          style={{ width: `${prog.percent}%` }}
                                        />
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="mt-1 space-y-1">
                                      <p className="text-xs text-slate-600 leading-relaxed">{item.pesan}</p>
                                      <div className="text-[11px] text-slate-400">
                                        {formatRelativeTime(item.created_at)}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-100 bg-white">
                      <p className="text-xs text-slate-500">Dari proyek yang kamu ikuti</p>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => onNavigateView && onNavigateView('dashboard')}
                className="px-4 py-1.5 rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer bg-[#184C78] text-white hover:bg-[#12395b]"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Buka Dashboard</span>
              </button>

              <div className="flex items-center gap-2 bg-[#EEF2F8] border border-[rgba(11,18,32,0.08)] px-3 py-1 rounded-full text-xs font-medium text-[#0B1220]">
                <span className="font-semibold">{currentUser.nama}</span>
                <span className="text-[10px] text-[#525C6D] capitalize">({currentUser.role.replace('_', ' ')})</span>
              </div>
              <button
                onClick={onLogout}
                title="Keluar"
                className="btn-ghost !h-8 !px-2.5 text-[#525C6D] hover:text-[#B81D1A] hover:border-[#B81D1A]/30 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => onOpenAuth('login')}
              className="btn-primary cursor-pointer"
            >
              Masuk
            </button>
          )}
        </div>

        {/* Mobile menu hamburger toggle */}
        <div className="lg:hidden flex items-center gap-2">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-[#184C78] rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="Toggle menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile dropdown menu */}
      {isMobileMenuOpen && (
        <div className="absolute top-14 left-0 right-0 bg-white border-b border-[#DCE0E6] shadow-lg p-4 flex flex-col gap-2 lg:hidden animate-fade-in z-50">
          <button
            onClick={() => handleNavClick('beranda', '#hero')}
            className={`text-left px-3 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeNav === 'beranda' ? 'text-[#184C78] font-bold bg-[#EBF4FB]' : 'text-[#212529] hover:bg-[#F5F7FA]'
            }`}
          >
            🏠 Beranda Utama
          </button>

          <button
            onClick={() => {
              setIsMobileMenuOpen(false);
              onNavigateView && onNavigateView('map-explorer');
            }}
            className="text-left px-3 py-2 text-sm font-semibold rounded-lg text-slate-700 hover:bg-[#F5F7FA] hover:text-[#184C78] transition-colors"
          >
            🗺️ Peta Spasial
          </button>

          <button
            onClick={() => handleNavClick('fitur', '#features')}
            className={`text-left px-3 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeNav === 'fitur' ? 'text-[#184C78] font-bold bg-[#EBF4FB]' : 'text-[#212529] hover:bg-[#F5F7FA]'
            }`}
          >
            ✨ Fitur Unggulan
          </button>

          <button
            onClick={() => handleNavClick('alur', '#how-it-works')}
            className={`text-left px-3 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeNav === 'alur' ? 'text-[#184C78] font-bold bg-[#EBF4FB]' : 'text-[#212529] hover:bg-[#F5F7FA]'
            }`}
          >
            🧭 Alur Partisipasi
          </button>

          <button
            onClick={() => handleNavClick('daftar', '#recent-projects')}
            className={`text-left px-3 py-2 text-sm font-semibold rounded-lg transition-colors ${
              activeNav === 'daftar' ? 'text-[#184C78] font-bold bg-[#EBF4FB]' : 'text-[#212529] hover:bg-[#F5F7FA]'
            }`}
          >
            📋 Daftar Proyek
          </button>

          <div className="pt-2 border-t border-[#DCE0E6] flex flex-col gap-2">
            {currentUser ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-[#184C78]">{currentUser.nama}</span>
                  <span className="text-[10px] text-slate-500 capitalize">({currentUser.role.replace('_', ' ')})</span>
                </div>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onNavigateView && onNavigateView('dashboard');
                  }}
                  className="w-full py-2 bg-[#184C78] text-white text-xs font-bold rounded-lg text-center shadow-xs"
                >
                  Buka Dashboard
                </button>
                <button onClick={onLogout} className="text-center py-1.5 text-xs text-red-600 hover:underline">
                  Keluar dari Akun
                </button>
              </div>
            ) : (
              <div className="flex">
                <button onClick={() => { setIsMobileMenuOpen(false); onOpenAuth('login'); }} className="btn-primary flex-1">Masuk</button>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};
