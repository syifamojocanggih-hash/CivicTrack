import React from 'react';
import { Calendar, CalendarClock, Check, Pause, Wrench, X } from 'lucide-react';

interface ProjectStatusBadgeProps {
  status?: string;
  compact?: boolean;
}

const LIFECYCLE_MAP: Record<string, { label: string; icon: 'calendar' | 'scheduled' | 'work' | 'done' | 'pause' | 'cancel' }> = {
  rencana: { label: 'Direncanakan', icon: 'calendar' },
  direncanakan: { label: 'Direncanakan', icon: 'calendar' },
  planned: { label: 'Direncanakan', icon: 'calendar' },
  scheduled: { label: 'Segera dimulai', icon: 'scheduled' },
  akan_dimulai: { label: 'Segera dimulai', icon: 'scheduled' },
  berjalan: { label: 'Sedang berjalan', icon: 'work' },
  in_progress: { label: 'Sedang berjalan', icon: 'work' },
  selesai: { label: 'Selesai', icon: 'done' },
  completed: { label: 'Selesai', icon: 'done' },
  ditangguhkan: { label: 'Ditangguhkan', icon: 'pause' },
  suspended: { label: 'Ditangguhkan', icon: 'pause' },
  tertunda: { label: 'Ditangguhkan', icon: 'pause' },
  dibatalkan: { label: 'Dibatalkan', icon: 'cancel' },
};

export const ProjectStatusBadge: React.FC<ProjectStatusBadgeProps> = ({ status, compact }) => {
  const key = (status || 'berjalan').toLowerCase();
  const cfg = LIFECYCLE_MAP[key] || LIFECYCLE_MAP.berjalan;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-[#EEF2F8] text-[#0B1220] border border-[rgba(11,18,32,0.08)] font-medium ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
    >
      {cfg.icon === 'calendar' && <Calendar className="w-3 h-3 text-[#525C6D] shrink-0" />}
      {cfg.icon === 'scheduled' && <CalendarClock className="w-3 h-3 text-[#525C6D] shrink-0" />}
      {cfg.icon === 'work' && <Wrench className="w-3 h-3 text-[#525C6D] shrink-0" />}
      {cfg.icon === 'done' && <Check className="w-3 h-3 text-[#525C6D] shrink-0" />}
      {cfg.icon === 'pause' && <Pause className="w-3 h-3 text-[#525C6D] shrink-0" />}
      {cfg.icon === 'cancel' && <X className="w-3 h-3 text-[#525C6D] shrink-0" />}
      <span>{cfg.label}</span>
    </span>
  );
};
