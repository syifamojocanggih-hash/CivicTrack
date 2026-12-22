import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Clock, LineChart as LineChartIcon } from 'lucide-react';
import { formatFullDateJakarta } from '../utils/dateFormat';
import { buildSCurve, type SCurveStageInput, type SCurveStatus } from '../utils/scurve';

interface ProjectSCurveCardProps {
  stages?: SCurveStageInput[] | null;
  /** Opsional untuk pengujian; default memakai tanggal hari ini (Asia/Jakarta). */
  today?: string | Date;
}

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  timeZone: 'Asia/Jakarta',
});

const STATUS_STYLES: Record<
  SCurveStatus,
  { badge: string; value: string; dot: string }
> = {
  sesuai_jadwal: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    value: 'text-emerald-700',
    dot: 'bg-emerald-500',
  },
  lebih_cepat: {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    value: 'text-sky-700',
    dot: 'bg-sky-500',
  },
  terlambat: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    value: 'text-rose-700',
    dot: 'bg-rose-500',
  },
};

function formatShortDate(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 5));
  return SHORT_DATE_FORMATTER.format(date);
}

function formatPercent(value: number | null | undefined, withSign = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  const rounded = Math.round(value * 100) / 100;
  const sign = withSign && rounded > 0 ? '+' : '';
  return `${sign}${rounded}%`;
}

interface SCurveTooltipProps {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number | null }>;
  label?: string | number;
}

const SCurveTooltip: React.FC<SCurveTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;

  const planItem = payload.find((item) => item.dataKey === 'plan');
  const actualItem = payload.find((item) => item.dataKey === 'actual');
  const actualValue = actualItem?.value;

  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-lg backdrop-blur-xs">
      <div className="font-bold text-[#184C78] mb-1">
        {formatFullDateJakarta(typeof label === 'string' ? label : String(label ?? ''))}
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[#184C78]" />
          Rencana
        </span>
        <span className="font-bold text-[#184C78]">{formatPercent(planItem?.value)}</span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-4 text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[#1A9E6E]" />
          Realisasi
        </span>
        <span
          className={`font-bold ${
            actualValue === null || actualValue === undefined ? 'text-slate-400' : 'text-[#1A9E6E]'
          }`}
        >
          {actualValue === null || actualValue === undefined
            ? 'Belum tercatat'
            : formatPercent(actualValue)}
        </span>
      </div>
    </div>
  );
};

export const ProjectSCurveCard: React.FC<ProjectSCurveCardProps> = ({ stages, today }) => {
  const result = useMemo(() => buildSCurve(stages, today), [stages, today]);

  const statusStyle = result.status ? STATUS_STYLES[result.status] : null;
  const yAxisMax = Math.max(100, Math.ceil(result.totalBobot / 10) * 10);

  return (
    <div
      className="rounded-2xl border border-[#DCE0E6] bg-white p-3.5 sm:p-4 shadow-2xs space-y-3"
      data-testid="scurve-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <LineChartIcon className="w-4 h-4 text-[#184C78] shrink-0" />
            <h4 className="font-heading text-xs sm:text-sm font-bold text-[#184C78]">
              Kurva-S Rencana vs Realisasi
            </h4>
          </div>
          <p className="text-[10.5px] text-[#6C757D] mt-0.5">
            Akumulasi bobot tahapan terhadap jadwal proyek
          </p>
        </div>

        {result.isComplete && result.status && statusStyle && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusStyle.badge}`}
          >
            {result.status === 'sesuai_jadwal' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
            {result.status === 'lebih_cepat' && <Clock className="w-3 h-3 shrink-0" />}
            {result.status === 'terlambat' && <AlertTriangle className="w-3 h-3 shrink-0" />}
            <span>{result.statusLabel}</span>
          </span>
        )}
      </div>

      {!result.isComplete ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center space-y-1.5">
          <LineChartIcon className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">Kurva-S Belum Tersedia</p>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto leading-relaxed">
            {result.reason || 'Data tahapan progres belum lengkap untuk menggambar Kurva-S.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#F5F7FA] border border-[#DCE0E6] px-2.5 py-2 min-w-0">
              <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#6C757D] truncate">
                Rencana
              </div>
              <div className="text-sm font-bold font-heading text-[#184C78]">
                {formatPercent(result.planAtEvaluation)}
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F7FA] border border-[#DCE0E6] px-2.5 py-2 min-w-0">
              <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#6C757D] truncate">
                Realisasi
              </div>
              <div className="text-sm font-bold font-heading text-[#1A9E6E]">
                {formatPercent(result.actualAtEvaluation)}
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F7FA] border border-[#DCE0E6] px-2.5 py-2 min-w-0">
              <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#6C757D] truncate">
                Deviasi
              </div>
              <div
                className={`text-sm font-bold font-heading ${
                  statusStyle ? statusStyle.value : 'text-[#184C78]'
                }`}
              >
                {formatPercent(result.deviation, true)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-[#525C6D]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-5 border-t-2 border-dashed border-[#525C6D]" />
              Rencana
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-[3px] w-5 rounded-full bg-[#184C78]" />
              Realisasi aktual
            </span>
            <span className="ml-auto text-[11px] text-[#525C6D] tabular-nums">
              {formatShortDate(result.startDate || '')} – {formatShortDate(result.endDate || '')}
            </span>
          </div>

          <div className="w-full h-[210px] sm:h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.points} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(11, 18, 32, 0.08)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  tick={{ fontSize: 11, fill: '#525C6D' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(11, 18, 32, 0.08)' }}
                  minTickGap={28}
                />
                <YAxis
                  domain={[0, yAxisMax]}
                  tickFormatter={(value: number) => `${value}%`}
                  tick={{ fontSize: 11, fill: '#525C6D' }}
                  tickLine={false}
                  axisLine={false}
                  width={42}
                />
                <Tooltip content={<SCurveTooltip />} />
                {result.evaluationDate && (
                  <ReferenceLine
                    x={result.evaluationDate}
                    stroke="#0B1220"
                    strokeDasharray="2 2"
                    label={{ value: 'Hari ini', position: 'top', fill: '#525C6D', fontSize: 10 }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="plan"
                  name="Rencana"
                  stroke="#525C6D"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0, fill: '#525C6D' }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Realisasi"
                  stroke="#184C78"
                  strokeWidth={3}
                  dot={{ r: 2.5, fill: '#184C78', strokeWidth: 0 }}
                  activeDot={{ r: 5, strokeWidth: 0, fill: '#184C78' }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <p className="text-[11px] text-[#525C6D]">
            Berdasarkan aturan — {result.hasActualData
              ? `Garis realisasi berhenti pada ${formatFullDateJakarta(result.evaluationDate)}.`
              : 'Belum ada catatan realisasi tahapan; garis realisasi ditampilkan pada 0%.'}
          </p>
        </>
      )}
    </div>
  );
};
