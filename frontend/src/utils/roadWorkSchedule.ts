import type {
  RoadWorkSchedule,
  RoadWorkStageInfo,
  TahapanProgresItem,
} from '../types';

/**
 * Cermin frontend dari `backend/app/services/road_work_service.py`.
 * Dipakai AIRouteModal untuk preview status penutupan badan jalan dari data
 * `tahapan_list` (bila tersedia) sebelum/ketika endpoint jadwal dipanggil.
 * Sumber kebenaran untuk notifikasi tetap helper backend.
 *
 * Aturan:
 * - Tahap badan jalan dikenali dari `nama_tahap` (kata kunci di bawah) atau
 *   nama generik pada proyek kategori `jalan`.
 * - Aktif bila tanggal evaluasi di dalam rentang rencana (inklusif) ATAU
 *   sudah mulai secara fisik (realisasi mulai / 0 < progres < 100), belum selesai.
 * - Mendatang bila rencana mulai > tanggal evaluasi; "segera" bila <= 14 hari.
 */

export const ROAD_BODY_KEYWORDS = [
  'badan jalan',
  'perkerasan',
  'lapis pondasi',
  'lapis permukaan',
  'sub-base',
  'subbase',
  'sub base',
  'base course',
  'surface course',
  'pengaspalan',
  'aspal',
  'hotmix',
  'hot mix',
  'hot-mix',
  'rigid',
  'rigid pavement',
  'pengecoran jalan',
  'cor jalan',
  'beton jalan',
  'pelat beton',
  'marka jalan',
  'marka termoplastik',
  'pelebaran jalan',
  'peningkatan jalan',
  'rehabilitasi jalan',
  'rekonstruksi jalan',
  'perbaikan jalan',
  'pembangunan jalan',
  'pekerjaan jalan',
  'pemadatan jalan',
  'galian jalan',
  'timbunan jalan',
];

const GENERIC_ROAD_PROJECT_STAGE_KEYWORDS = [
  'konstruksi utama',
  'pekerjaan utama',
  'struktur utama',
];

export const ROUTE_ALERT_WINDOW_DAYS = 14;

type StageLike = Partial<TahapanProgresItem> & { nama_tahap?: string };

const normalizeDateKey = (value?: string | Date | null): string | null => {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(value);
  }
  const raw = String(value).trim();
  if (!raw) return null;
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
};

export const todayJakartaDateKey = (): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const daysBetween = (fromKey: string, toKey: string): number => {
  const from = Date.parse(`${fromKey}T00:00:00Z`);
  const to = Date.parse(`${toKey}T00:00:00Z`);
  return Math.round((to - from) / 86400000);
};

const asInt = (value: unknown, fallback = 0): number => {
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
};

export const isRoadBodyStage = (
  stage: StageLike | null | undefined,
  kategoriProyek?: string | null
): boolean => {
  const name = String(stage?.nama_tahap || '').trim().toLowerCase();
  if (!name) return false;
  if (ROAD_BODY_KEYWORDS.some((keyword) => name.includes(keyword))) return true;
  if (
    String(kategoriProyek || '').toLowerCase() === 'jalan' &&
    GENERIC_ROAD_PROJECT_STAGE_KEYWORDS.some((keyword) => name.includes(keyword))
  ) {
    return true;
  }
  return false;
};

const isStageCompleted = (stage: StageLike, refKey: string): boolean => {
  if (asInt(stage.progres_persen) >= 100) return true;
  const realisasiSelesai = normalizeDateKey(stage.tanggal_realisasi_selesai);
  return realisasiSelesai !== null && realisasiSelesai <= refKey;
};

const isStageActive = (stage: StageLike, refKey: string): boolean => {
  if (isStageCompleted(stage, refKey)) return false;

  const realisasiMulai = normalizeDateKey(stage.tanggal_realisasi_mulai);
  if (realisasiMulai !== null && realisasiMulai <= refKey) return true;

  const progres = asInt(stage.progres_persen);
  if (progres > 0 && progres < 100) return true;

  const mulai = normalizeDateKey(stage.tanggal_rencana_mulai);
  const selesai = normalizeDateKey(stage.tanggal_rencana_selesai);
  if (mulai !== null && selesai !== null) {
    return mulai <= refKey && refKey <= selesai;
  }
  return false;
};

const toStageInfo = (stage: StageLike): RoadWorkStageInfo => ({
  id: stage.id ?? null,
  nama_tahap: String(stage.nama_tahap || ''),
  progres_persen: asInt(stage.progres_persen),
  tanggal_rencana_mulai: normalizeDateKey(stage.tanggal_rencana_mulai),
  tanggal_rencana_selesai: normalizeDateKey(stage.tanggal_rencana_selesai),
  tanggal_realisasi_mulai: normalizeDateKey(stage.tanggal_realisasi_mulai),
  tanggal_realisasi_selesai: normalizeDateKey(stage.tanggal_realisasi_selesai),
});

export interface EvaluateRoadWorkOptions {
  projectCompleted?: boolean;
  kategoriProyek?: string | null;
}

export const evaluateRoadWorkSchedule = (
  stages: StageLike[] | null | undefined,
  refDate?: string | Date | null,
  options: EvaluateRoadWorkOptions = {}
): RoadWorkSchedule => {
  const refKey = normalizeDateKey(refDate) || todayJakartaDateKey();
  const stageList = Array.isArray(stages) ? stages : [];

  if (stageList.length === 0) {
    return {
      status: 'no_data',
      reference_date: refKey,
      has_road_stages: false,
      is_active: false,
      is_upcoming: false,
      is_soon: false,
      active_stages: [],
      next_stage: null,
      closure_start: null,
      closure_end: null,
      message: 'Belum ada data tahapan progres untuk proyek ini.',
    };
  }

  const roadStages = stageList.filter((stage) =>
    isRoadBodyStage(stage, options.kategoriProyek)
  );

  if (roadStages.length === 0) {
    return {
      status: 'no_road_stages',
      reference_date: refKey,
      has_road_stages: false,
      is_active: false,
      is_upcoming: false,
      is_soon: false,
      active_stages: [],
      next_stage: null,
      closure_start: null,
      closure_end: null,
      message: 'Belum ada tahapan pekerjaan badan jalan pada proyek ini.',
    };
  }

  if (options.projectCompleted) {
    return {
      status: 'completed',
      reference_date: refKey,
      has_road_stages: true,
      is_active: false,
      is_upcoming: false,
      is_soon: false,
      active_stages: [],
      next_stage: null,
      closure_start: null,
      closure_end: null,
      message: 'Proyek telah selesai; pekerjaan badan jalan tidak lagi menutup lalu lintas.',
    };
  }

  const active: StageLike[] = [];
  const upcoming: Array<{ start: string; stage: StageLike }> = [];
  let completedCount = 0;

  for (const stage of roadStages) {
    if (isStageCompleted(stage, refKey)) {
      completedCount += 1;
      continue;
    }
    if (isStageActive(stage, refKey)) {
      active.push(stage);
      continue;
    }
    const start = normalizeDateKey(stage.tanggal_rencana_mulai);
    if (start !== null && start > refKey) {
      upcoming.push({ start, stage });
    }
  }

  if (active.length > 0) {
    const starts = active
      .map((stage) => normalizeDateKey(stage.tanggal_rencana_mulai))
      .filter((d): d is string => Boolean(d))
      .sort();
    const ends = active
      .map((stage) => normalizeDateKey(stage.tanggal_rencana_selesai))
      .filter((d): d is string => Boolean(d))
      .sort();
    const names = active.map((stage) => String(stage.nama_tahap || 'Tahap badan jalan')).join(', ');
    return {
      status: 'active',
      reference_date: refKey,
      has_road_stages: true,
      is_active: true,
      is_upcoming: false,
      is_soon: false,
      active_stages: active.map(toStageInfo),
      next_stage: null,
      closure_start: starts[0] ?? null,
      closure_end: ends[ends.length - 1] ?? null,
      message: `Pekerjaan badan jalan sedang aktif: ${names}.`,
    };
  }

  if (upcoming.length > 0) {
    upcoming.sort((a, b) => a.start.localeCompare(b.start));
    const next = upcoming[0];
    const daysUntil = daysBetween(refKey, next.start);
    const isSoon = daysUntil >= 0 && daysUntil <= ROUTE_ALERT_WINDOW_DAYS;
    const name = String(next.stage.nama_tahap || 'Tahap badan jalan');
    return {
      status: 'upcoming',
      reference_date: refKey,
      has_road_stages: true,
      is_active: false,
      is_upcoming: true,
      is_soon: isSoon,
      active_stages: [],
      next_stage: toStageInfo(next.stage),
      closure_start: null,
      closure_end: null,
      message: `Belum ada penutupan badan jalan aktif. Jadwal berikutnya: ${name} mulai ${next.start}.`,
    };
  }

  if (completedCount === roadStages.length) {
    return {
      status: 'completed',
      reference_date: refKey,
      has_road_stages: true,
      is_active: false,
      is_upcoming: false,
      is_soon: false,
      active_stages: [],
      next_stage: null,
      closure_start: null,
      closure_end: null,
      message: 'Seluruh tahapan pekerjaan badan jalan telah selesai.',
    };
  }

  return {
    status: 'inactive',
    reference_date: refKey,
    has_road_stages: true,
    is_active: false,
    is_upcoming: false,
    is_soon: false,
    active_stages: [],
    next_stage: null,
    closure_start: null,
    closure_end: null,
    message: 'Tahapan pekerjaan badan jalan belum memiliki jadwal aktif.',
  };
};
