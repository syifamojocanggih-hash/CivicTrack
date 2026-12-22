const JAKARTA_TZ = 'Asia/Jakarta';

const monthYearFormatter = new Intl.DateTimeFormat('id-ID', {
  month: 'short',
  year: 'numeric',
  timeZone: JAKARTA_TZ,
});

const fullDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: JAKARTA_TZ,
});

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: JAKARTA_TZ,
});

const jakartaYmdFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: JAKARTA_TZ,
});

function parseDateSafe(input?: string | Date | null): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const raw = String(input).trim();
  if (!raw) return null;
  // Parse YYYY-MM-DD at noon UTC so Asia/Jakarta (+7) stays on the exact calendar date
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (ymd) {
    const d = new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 5, 0, 0));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getJakartaYear(refDate: Date = new Date()): number {
  const ymd = jakartaYmdFormatter.format(refDate);
  return Number(ymd.slice(0, 4)) || refDate.getFullYear();
}

export function offsetJakartaDateISO(daysDelta: number, refDate: Date = new Date()): string {
  const shifted = new Date(refDate.getTime() + daysDelta * 86400000);
  return jakartaYmdFormatter.format(shifted);
}

export function formatMonthYearJakarta(input?: string | Date | null, emptyLabel = 'Target belum ditetapkan'): string {
  const parsed = parseDateSafe(input);
  if (!parsed) return emptyLabel;
  return monthYearFormatter.format(parsed);
}

export function formatFullDateJakarta(input?: string | Date | null, emptyLabel = 'Belum ditetapkan'): string {
  const parsed = parseDateSafe(input);
  if (!parsed) return emptyLabel;
  return fullDateFormatter.format(parsed);
}

export function formatShortDateJakarta(input?: string | Date | null, emptyLabel = 'Belum ditetapkan'): string {
  const parsed = parseDateSafe(input);
  if (!parsed) return emptyLabel;
  return shortDateFormatter.format(parsed);
}

export function formatBudgetFull(amount?: number | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Belum tersedia';
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

export function formatBudgetCompact(amount?: number | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Belum tersedia';
  if (amount >= 1_000_000_000) {
    return `Rp${(amount / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} miliar`;
  }
  if (amount >= 1_000_000) {
    return `Rp${(amount / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} juta`;
  }
  return formatBudgetFull(amount);
}

export function formatTargetStatusLabel(params: {
  estimasiSelesai?: string | null;
  status?: string;
  statusKeterlambatan?: string;
  hariTerlambat?: number;
}): string {
  const { estimasiSelesai, status, statusKeterlambatan, hariTerlambat = 0 } = params;
  const parsed = parseDateSafe(estimasiSelesai);
  if (!parsed) {
    return 'Target belum ditetapkan';
  }
  const isCompleted = status === 'selesai' || status === 'completed';
  if (!isCompleted && (statusKeterlambatan === 'terlambat' || hariTerlambat > 0) && hariTerlambat > 0) {
    return `Target terlewat ${hariTerlambat} hari`;
  }
  if (!isCompleted && statusKeterlambatan === 'terlambat') {
    return 'Target terlewat';
  }
  return `Target ${monthYearFormatter.format(parsed)}`;
}

export function formatRelativeTimeJakarta(input?: string | Date | null, nowMs: number = Date.now()): string {
  const parsed = parseDateSafe(input);
  if (!parsed) return 'Baru saja';
  const diffSec = Math.floor((nowMs - parsed.getTime()) / 1000);
  if (diffSec < 60) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} menit lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  return fullDateFormatter.format(parsed);
}

export function getRecentMonthLabelsJakarta(count = 6, refDate: Date = new Date()): string[] {
  const baseYear = getJakartaYear(refDate);
  const ymd = jakartaYmdFormatter.format(refDate);
  const baseMonthIdx = Number(ymd.slice(5, 7)) - 1;
  const labels: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonthIdx - i, 15, 5, 0, 0));
    labels.push(monthYearFormatter.format(d));
  }
  return labels;
}
