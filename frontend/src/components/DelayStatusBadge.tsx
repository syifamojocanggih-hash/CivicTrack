import React from 'react';
import { Clock, AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';

interface DelayStatusBadgeProps {
  status?: string;
  hariTerlambat?: number;
  compact?: boolean;
}

const STATUS_CONFIG: Record<string, { label: string; bg: string; text: string; border: string; icon: 'ok' | 'warn' | 'crit' | 'info' }> = {
  tepat_waktu: {
    label: 'Tepat Waktu',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    icon: 'ok',
  },
  berisiko: {
    label: 'Berisiko Terlambat',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    icon: 'warn',
  },
  terlambat: {
    label: 'Terlambat',
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    icon: 'crit',
  },
  selesai_tepat_waktu: {
    label: 'Selesai Tepat Waktu',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    icon: 'ok',
  },
  selesai_terlambat: {
    label: 'Selesai Terlambat',
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    border: 'border-orange-200',
    icon: 'warn',
  },
  data_jadwal_belum_lengkap: {
    label: 'Data Jadwal Belum Lengkap',
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    border: 'border-slate-200',
    icon: 'info',
  },
  tidak_dihitung: {
    label: 'Tidak Dihitung',
    bg: 'bg-slate-100',
    text: 'text-slate-500',
    border: 'border-slate-200',
    icon: 'info',
  },
};

export const DelayStatusBadge: React.FC<DelayStatusBadgeProps> = ({ status, hariTerlambat, compact }) => {
  const cfg = STATUS_CONFIG[status || 'data_jadwal_belum_lengkap'] || STATUS_CONFIG.data_jadwal_belum_lengkap;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-bold ${cfg.bg} ${cfg.text} ${cfg.border} ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
      }`}
      title="Status dihitung otomatis dari jadwal vs progres"
    >
      {cfg.icon === 'ok' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
      {cfg.icon === 'warn' && <Clock className="w-3 h-3 shrink-0" />}
      {cfg.icon === 'crit' && <AlertTriangle className="w-3 h-3 shrink-0" />}
      {cfg.icon === 'info' && <HelpCircle className="w-3 h-3 shrink-0" />}
      <span>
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
  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#184C78]">Pemantauan Jadwal (Rencana vs Aktual)</span>
        <DelayStatusBadge status={statusKeterlambatan} hariTerlambat={hariTerlambat} compact />
      </div>

      {progresRencana !== null && progresRencana !== undefined ? (
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] font-semibold text-slate-600">
            <span>Progres Rencana: {progresRencana}%</span>
            <span>Progres Aktual: {progresAktual}%</span>
          </div>
          <div className="space-y-1">
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-slate-400 rounded-full" style={{ width: `${Math.min(100, Math.max(0, progresRencana))}%` }} />
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  statusKeterlambatan === 'terlambat'
                    ? 'bg-red-500'
                    : statusKeterlambatan === 'berisiko'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, progresAktual))}%` }}
              />
            </div>
          </div>
          {selisihProgres !== null && selisihProgres !== undefined && (
            <p className="text-[11px] text-slate-600">
              Selisih jadwal: <strong>{selisihProgres > 0 ? `-${selisihProgres}% tertinggal` : `+${Math.abs(selisihProgres)}% lebih cepat`}</strong>
            </p>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">
          Progres rencana belum tersedia karena jadwal atau bobot tahapan proyek belum dilengkapi.
        </p>
      )}

      <p className="text-[10px] text-slate-400 italic">Status dihitung otomatis dari jadwal vs progres</p>
    </div>
  );
};
