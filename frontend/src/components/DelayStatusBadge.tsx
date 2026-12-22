import React from 'react';
import { AlertTriangle, CheckCheck, CheckCircle2, Clock, Flag, HelpCircle, Minus } from 'lucide-react';

interface DelayStatusBadgeProps {
  status?: string;
  hariTerlambat?: number;
  compact?: boolean;
}

const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    icon: 'ok' | 'warn' | 'crit' | 'done_ok' | 'done_late' | 'unknown' | 'none';
  }
> = {
  tepat_waktu: {
    label: 'Tepat waktu',
    bg: 'bg-[#DFF5E4]',
    text: 'text-[#176B39]',
    border: 'border-transparent',
    icon: 'ok',
  },
  berisiko: {
    label: 'Berisiko',
    bg: 'bg-[#FFEFCC]',
    text: 'text-[#8A5300]',
    border: 'border-transparent',
    icon: 'warn',
  },
  terlambat: {
    label: 'Terlambat',
    bg: 'bg-[#FDE7E5]',
    text: 'text-[#B81D1A]',
    border: 'border-transparent',
    icon: 'crit',
  },
  selesai_tepat_waktu: {
    label: 'Selesai tepat waktu',
    bg: 'bg-[#DFF5E4]',
    text: 'text-[#176B39]',
    border: 'border-transparent',
    icon: 'done_ok',
  },
  selesai_terlambat: {
    label: 'Selesai terlambat',
    bg: 'bg-[#FDE7E5]',
    text: 'text-[#B81D1A]',
    border: 'border-transparent',
    icon: 'done_late',
  },
  data_jadwal_belum_lengkap: {
    label: 'Jadwal belum lengkap',
    bg: 'bg-[#EEF2F8]',
    text: 'text-[#525C6D]',
    border: 'border-dashed border-[#7C8799]',
    icon: 'unknown',
  },
  tidak_dihitung: {
    label: 'Tidak dihitung',
    bg: 'bg-[#EEF2F8]',
    text: 'text-[#525C6D]',
    border: 'border-[rgba(11,18,32,0.08)]',
    icon: 'none',
  },
};

export const DelayStatusBadge: React.FC<DelayStatusBadgeProps> = ({ status, hariTerlambat, compact }) => {
  const cfg = STATUS_CONFIG[status || 'data_jadwal_belum_lengkap'] || STATUS_CONFIG.data_jadwal_belum_lengkap;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${cfg.bg} ${cfg.text} ${cfg.border} ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
      title="Berdasarkan aturan — dihitung otomatis dari jadwal vs progres"
    >
      {cfg.icon === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {cfg.icon === 'warn' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
      {cfg.icon === 'crit' && <Clock className="w-3.5 h-3.5 shrink-0" />}
      {cfg.icon === 'done_ok' && <CheckCheck className="w-3.5 h-3.5 shrink-0" />}
      {cfg.icon === 'done_late' && <Flag className="w-3.5 h-3.5 shrink-0" />}
      {cfg.icon === 'unknown' && <HelpCircle className="w-3.5 h-3.5 shrink-0" />}
      {cfg.icon === 'none' && <Minus className="w-3.5 h-3.5 shrink-0" />}
      <span className="tabular-nums">
        {cfg.label}
        {hariTerlambat && hariTerlambat > 0 ? ` (+${hariTerlambat}h)` : ''}
      </span>
    </span>
  );
};

interface DelayProgressComparisonProps {
  progresRencana?: number | null;
  progresAktual: number;
  selisihProgres?: number | null;
  statusKeterlambatan?: string;
  hariTerlambat?: number;
}

export const DelayProgressComparison: React.FC<DelayProgressComparisonProps> = ({
  progresRencana,
  progresAktual,
  selisihProgres,
  statusKeterlambatan,
  hariTerlambat,
}) => {
  const actualClamped = Math.min(100, Math.max(0, progresAktual));
  const plannedClamped =
    progresRencana !== null && progresRencana !== undefined
      ? Math.min(100, Math.max(0, progresRencana))
      : null;

  return (
    <div className="p-4 rounded-[20px] bg-white border border-[rgba(11,18,32,0.08)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-[#0B1220] font-heading">
          Progres rencana vs aktual
        </span>
        <DelayStatusBadge status={statusKeterlambatan} hariTerlambat={hariTerlambat} compact />
      </div>

      {plannedClamped !== null ? (
        <div className="space-y-2">
          {/* Satu batang primary untuk aktual + penanda tegak gelap untuk rencana (DESIGN.md) */}
          <div className="relative w-full h-3 bg-[#EEF2F8] rounded-full overflow-visible">
            <div
              className="h-full bg-[#184C78] rounded-full transition-all duration-300"
              style={{ width: `${actualClamped}%` }}
            />
            <div
              aria-label={`Target rencana ${plannedClamped}%`}
              title={`Rencana ${plannedClamped}%`}
              className="absolute -top-1 -bottom-1 w-[3px] rounded-full bg-[#0B1220]"
              style={{ left: `calc(${plannedClamped}% - 1.5px)` }}
            />
          </div>

          <p className="text-xs text-[#0B1220] font-medium tabular-nums">
            Aktual {progresAktual}%, rencana {progresRencana}%
            {selisihProgres !== null && selisihProgres !== undefined
              ? `, selisih ${Math.abs(selisihProgres)} poin`
              : ''}
          </p>
        </div>
      ) : (
        <p className="text-xs text-[#525C6D]">
          Progres rencana belum tersedia karena jadwal atau bobot tahapan proyek belum dilengkapi.
        </p>
      )}

      <p className="text-[11px] text-[#525C6D]">
        Berdasarkan aturan — Status dihitung otomatis dari jadwal vs progres
      </p>
    </div>
  );
};
