import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  ChevronRight,
  AlertTriangle,
  LogOut,
} from 'lucide-react';
import type { UserProfile, NotificationItem } from '../../types';
import { apiService } from '../../services/api';
import { CivicTrackLogo } from '../CivicTrackLogo';
import { parseNotifProgress } from '../../utils/notificationFormat';

interface DashboardHeaderProps {
  currentUser: UserProfile;
  onLogout: () => void;
  onSelectProjectNotification?: (projectId: number) => void;
  onOpenAIRoute?: (projectName: string, project?: any) => void;
  onToggleMobileSidebar?: () => void;
  activeNavTitle?: string;
  mobileNavTitle?: string;
  unreadCount?: number;
  onOpenMapExplorer?: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  currentUser,
  onLogout,
  onSelectProjectNotification,
  onOpenAIRoute,
  onToggleMobileSidebar: _onToggleMobileSidebar,
  activeNavTitle = 'Dashboard Utama',
  mobileNavTitle,
  onOpenMapExplorer: _onOpenMapExplorer,
}) => {
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Tutup dropdown saat klik di luar area notifikasi/profil atau tombol Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifMenu(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifMenu(false);
        setShowProfileMenu(false);
      }
    };

    if (showNotifMenu || showProfileMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showNotifMenu, showProfileMenu]);

  useEffect(() => {
    if (!currentUser) return;
    let isCancelled = false;

    const fetchNotifs = () => {
      if (typeof apiService?.getNotifications !== 'function') return;
      apiService.getNotifications().then((res) => {
        if (!isCancelled && Array.isArray(res)) {
          const mapped: NotificationItem[] = res.map((n) => {
            let waktu = 'Baru saja';
            try {
              const diff = Math.floor((Date.now() - new Date(n.created_at).getTime()) / 1000);
              if (diff < 60) waktu = 'Baru saja';
              else if (diff < 3600) waktu = `${Math.floor(diff / 60)} mnt lalu`;
              else if (diff < 86400) waktu = `${Math.floor(diff / 3600)} jam lalu`;
              else waktu = `${Math.floor(diff / 86400)} hari lalu`;
            } catch {
              waktu = n.created_at;
            }

            const isOverlap =
              n.target_type === 'route_overlap' ||
              n.is_high_priority ||
              n.pesan.includes('PRIORITAS TINGGI') ||
              n.pesan.includes('Rute Harian');

            return {
              id: n.id,
              proyek_id: n.proyek_id,
              nama_proyek: n.nama_proyek || '',
              judul: isOverlap ? '🚨 Rute Harian Terdampak!' : n.nama_proyek ? 'Pembaruan Proyek' : 'CivicTrack Info',
              pesan: n.pesan,
              kategori: 'progres',
              waktu,
              dibaca: n.is_read,
              target_type: isOverlap ? 'route_overlap' : n.target_type || 'radius',
              is_high_priority: isOverlap,
            };
          });
          setNotifications(mapped);
        }
      }).catch(() => {});
    };

    fetchNotifs();
    const interval = setInterval(fetchNotifs, 30000);
    window.addEventListener('civictrack_project_updated', fetchNotifs);
    window.addEventListener('civictrack_new_aduan', fetchNotifs);
    window.addEventListener('civictrack_replied_aduan', fetchNotifs);
    return () => {
      isCancelled = true;
      clearInterval(interval);
      window.removeEventListener('civictrack_project_updated', fetchNotifs);
      window.removeEventListener('civictrack_new_aduan', fetchNotifs);
      window.removeEventListener('civictrack_replied_aduan', fetchNotifs);
    };
  }, [currentUser]);

  const unreadCount = notifications.filter((n) => !n.dibaca).length;

  const handleMarkAllRead = () => {
    apiService.markAllNotificationsRead().catch(() => {});
    setNotifications((prev) => prev.map((n) => ({ ...n, dibaca: true })));
  };

  const handleNotificationClick = (item: NotificationItem) => {
    // Mark as read
    if (!item.dibaca) {
      apiService.markNotificationRead(item.id).catch(() => {});
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, dibaca: true } : n))
    );
    if (item.proyek_id && onSelectProjectNotification) {
      onSelectProjectNotification(item.proyek_id);
      setShowNotifMenu(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[rgba(11,18,32,0.08)] h-[72px] flex items-center px-4 sm:px-6">
      <div className="w-full flex items-center justify-between">
        {/* Left: Logo (mobile) + Breadcrumb */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="md:hidden shrink-0">
            <CivicTrackLogo size="xs" showText={false} />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#525C6D] hidden sm:inline">CivicTrack /</span>
              <h1 className="font-heading font-extrabold text-sm sm:text-lg text-[#0B1220] leading-tight">
                <span className="sm:hidden">{mobileNavTitle || activeNavTitle}</span>
                <span className="hidden sm:inline">{activeNavTitle}</span>
              </h1>
            </div>
            <p className="text-[11px] text-[#525C6D] hidden md:block leading-tight">
              Sistem Pengawasan &amp; Transparansi Pembangunan Daerah
            </p>
          </div>
        </div>

        {/* Right: Notifications, Profile & Logout */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Notification Bell with Dynamic Feed */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => {
                  setShowNotifMenu(!showNotifMenu);
                  setShowProfileMenu(false);
                }}
                className="relative min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525C6D] hover:text-[#0B1220] hover:bg-[#EEF2F8] rounded-full transition-colors cursor-pointer"
                title="Notifikasi Pembaruan"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 bg-[#B81D1A] text-white text-[9px] font-bold rounded-full flex items-center justify-center ring-2 ring-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifMenu && (
                <div className="fixed left-3 right-3 top-[76px] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[340px] sm:max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 animate-fade-in">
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
                        Belum ada notifikasi pembaruan proyek.
                      </div>
                    ) : notifications.map((item) => {
                      const isOverlap = item.is_high_priority || item.target_type === 'route_overlap';
                      const prog = !isOverlap ? parseNotifProgress(`${item.judul || ''} ${item.pesan || ''}`) : null;
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleNotificationClick(item)}
                          className="px-4 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start gap-2.5">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                                item.dibaca
                                  ? 'bg-transparent'
                                  : isOverlap
                                  ? 'bg-rose-600'
                                  : 'bg-[#2563EB]'
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-bold text-slate-900 leading-snug">
                                {item.nama_proyek || item.judul || 'Pembaruan Proyek'}
                              </div>

                              {isOverlap ? (
                                <div className="mt-1 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-bold uppercase tracking-wide text-rose-700 inline-flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>Rute Harianmu Terdampak</span>
                                    </span>
                                    <span className="text-[11px] text-slate-400 shrink-0">{item.waktu}</span>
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
                                    <span className="text-[11px] text-slate-500 shrink-0">{item.waktu}</span>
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
                                  <div className="text-[11px] text-slate-400">{item.waktu}</div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="px-4 py-2.5 border-t border-slate-100 bg-white">
                    <p className="text-xs text-slate-500">Dari proyek yang kamu ikuti</p>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile button with Logout dropdown */}
            <div className="relative sm:pl-2 sm:border-l sm:border-[#DCE0E6]" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu((prev) => !prev);
                  setShowNotifMenu(false);
                }}
                aria-label="Menu Profil"
                aria-expanded={showProfileMenu}
                aria-haspopup="menu"
                className="flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] p-1 rounded-full sm:rounded-xl hover:bg-[#EEF2F8] transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[#184C78] text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                  {currentUser.nama.charAt(0)}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-bold text-[#212529] leading-tight line-clamp-1 max-w-[150px]">
                    {currentUser.nama}
                  </div>
                  <div className="text-[10px] text-[#6C757D] leading-tight truncate max-w-[150px]">
                    {currentUser.email}
                  </div>
                </div>
              </button>

              {showProfileMenu && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 animate-fade-in"
                >
                  <div className="px-4 py-3 border-b border-slate-100">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {currentUser.nama}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {currentUser.email}
                    </div>
                  </div>
                  <div className="p-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>Keluar Akun</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
    </header>
  );
};

