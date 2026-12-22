import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Bell,
  LogOut,
  Check,
  ArrowLeft,
  Sparkles,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import type { UserProfile, NotificationItem } from '../../types';
import { apiService } from '../../services/api';
import { CivicTrackLogo } from '../CivicTrackLogo';

interface DashboardHeaderProps {
  currentUser: UserProfile;
  onLogout: () => void;
  onSelectProjectNotification?: (projectId: number) => void;
  onOpenAIRoute?: (projectName: string, project?: any) => void;
  onToggleMobileSidebar: () => void;
  activeNavTitle?: string;
  unreadCount?: number;
  onOpenMapExplorer?: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  currentUser,
  onLogout,
  onSelectProjectNotification,
  onOpenAIRoute,
  onToggleMobileSidebar,
  activeNavTitle = 'Dashboard Utama',
  onOpenMapExplorer,
}) => {
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);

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
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[rgba(11,18,32,0.08)] h-16 flex items-center px-4 sm:px-6">
      <div className="w-full flex items-center justify-between">
        {/* Left: Mobile Sidebar Toggle + Breadcrumb */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={onToggleMobileSidebar}
            className="md:hidden p-2 rounded-full text-[#525C6D] hover:bg-[#EEF2F8] transition-colors cursor-pointer"
            title="Buka Menu Sidebar"
          >
            <Menu className="w-5 h-5 text-[#0B1220]" />
          </button>

          <div className="md:hidden shrink-0">
            <CivicTrackLogo size="xs" showText={false} />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#525C6D] hidden sm:inline">CivicTrack /</span>
              <h1 className="font-heading font-extrabold text-sm sm:text-lg text-[#0B1220] leading-tight truncate max-w-[165px] sm:max-w-none">
                {activeNavTitle}
              </h1>
            </div>
            <p className="text-[11px] text-[#525C6D] hidden md:block leading-tight">
              Sistem Pengawasan &amp; Transparansi Pembangunan Daerah
            </p>
          </div>
        </div>

        {/* Right: Notifications, Back to Map, Profile & Logout */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {onOpenMapExplorer && (
            <button
              type="button"
              onClick={onOpenMapExplorer}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#EEF2F8] hover:bg-[#EBF4FB] text-[#184C78] border border-[rgba(11,18,32,0.08)] rounded-full text-xs font-semibold transition-colors cursor-pointer group"
              title="Kembali ke Beranda Peta & Data Proyek"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span className="hidden sm:inline">Peta &amp; Data Proyek</span>
              <span className="sm:hidden">Peta</span>
            </button>
          )}

          {/* Notification Bell with Dynamic Feed */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setShowNotifMenu(!showNotifMenu)}
                className="relative p-2 text-[#525C6D] hover:text-[#0B1220] hover:bg-[#EEF2F8] rounded-full transition-colors cursor-pointer"
                title="Notifikasi Pembaruan"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-4 h-4 px-1 bg-[#B81D1A] text-white text-[9px] font-bold rounded-full flex items-center justify-center ring-2 ring-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifMenu && (
                <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-88 max-w-sm bg-white rounded-[20px] shadow-lg border border-[rgba(11,18,32,0.08)] p-3 z-50 animate-fade-in">
                  <div className="flex items-center justify-between pb-2 border-b border-[rgba(11,18,32,0.08)]">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#0B1220]">Notifikasi Pembaruan</span>
                      {unreadCount > 0 && (
                        <span className="text-[10px] font-semibold bg-[#FDE7E5] text-[#B81D1A] px-2 py-0.5 rounded-full tabular-nums">
                          {unreadCount} Baru
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-semibold text-[#184C78] hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>Tandai Semua Dibaca</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 mt-2.5 max-h-72 overflow-y-auto text-xs pr-1">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-[#6C757D] bg-[#F5F7FA] rounded-xl">
                        Belum ada notifikasi pembaruan proyek.
                      </div>
                    ) : notifications.map((item) => {
                      const isOverlap = item.is_high_priority || item.target_type === 'route_overlap';
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleNotificationClick(item)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer ${
                            isOverlap
                              ? !item.dibaca
                                ? 'bg-red-50/90 border-red-300 hover:bg-red-100 shadow-xs'
                                : 'bg-red-50/40 border-red-200/60 hover:bg-red-50/80 opacity-90'
                              : !item.dibaca
                              ? 'bg-[#EBF4FB]/60 border-[#2980B9]/40 hover:bg-[#EBF4FB]'
                              : 'bg-[#F5F7FA] border-transparent hover:bg-slate-100 opacity-80'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1 mb-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {!item.dibaca && (
                                <span className={`w-2 h-2 rounded-full shrink-0 ${isOverlap ? 'bg-red-600 animate-ping' : 'bg-[#2980B9]'}`} />
                              )}
                              {isOverlap ? (
                                <span className="text-[10px] font-extrabold uppercase tracking-wide bg-red-600 text-white px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  <span>Rute Harianmu Terdampak!</span>
                                </span>
                              ) : (
                                <span className="font-bold text-[#184C78] text-[12px]">{item.judul}</span>
                              )}
                            </div>
                            <span className="text-[10px] text-[#6C757D] font-mono shrink-0">{item.waktu}</span>
                          </div>
                          {item.nama_proyek && (
                            <div className={`text-[11px] font-bold mb-1 ${isOverlap ? 'text-red-900' : 'text-[#2980B9]'}`}>
                              📍 {item.nama_proyek}
                            </div>
                          )}
                          <p className={`text-[11px] leading-relaxed ${isOverlap ? 'text-red-950/90 font-medium' : 'text-[#495057]'}`}>
                            {item.pesan}
                          </p>

                          {isOverlap && onOpenAIRoute && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenAIRoute(item.nama_proyek || '', null);
                                setShowNotifMenu(false);
                              }}
                              className="mt-2.5 w-full py-1.5 px-3 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-98"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                              <span>Lihat Rute Alternatif AI</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-[#DCE0E6] mt-2 text-center">
                    <p className="text-[10px] text-[#6C757D]">
                      💡 Notifikasi otomatis terkirim saat proyek yang Anda ikuti diperbarui.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile info */}
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-[#DCE0E6]">
              <div className="w-8 h-8 rounded-full bg-[#184C78] text-white flex items-center justify-center font-bold text-xs shadow-xs">
                {currentUser.nama.charAt(0)}
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-[#212529] leading-tight line-clamp-1 max-w-[150px]">
                  {currentUser.nama}
                </div>
                <div className="text-[10px] text-[#6C757D] leading-tight truncate max-w-[150px]">
                  {currentUser.email}
                </div>
              </div>
            </div>

            {/* Logout button */}
            <button
              onClick={onLogout}
              className="p-2 text-[#6C757D] hover:text-[#E74C3C] hover:bg-[#FDEDEC] rounded-lg transition-colors cursor-pointer"
              title="Keluar dari Akun"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
    </header>
  );
};

