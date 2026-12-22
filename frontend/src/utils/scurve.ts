/**
 * Perhitungan Kurva-S (S-Curve) Rencana vs Realisasi.
 *
 * Sumbu X  : rentang tanggal rencana paling awal s.d. tanggal rencana paling akhir
 *            dari seluruh tahapan_progres yang berbobot.
 * Rencana  : akumulasi bobot tahapan yang terdistribusi linear sepanjang durasi
 *            rencana masing-masing tahapan (0% -> total bobot).
 * Realisasi: akumulasi bobot x progres aktual yang sudah tercatat. Garis realisasi
 *            tidak pernah digambar melewati tanggal evaluasi (hari ini, dibatasi
 *            pada rentang sumbu X).
 */

export interface SCurveStageInput {
  id?: number;
  nama_tahap?: string | null;
  progres_persen?: number | null;
  bobot_persen?: number | null;
  tanggal_rencana_mulai?: string | null;
  tanggal_rencana_selesai?: string | null;
  tanggal_realisasi_mulai?: string | null;
  tanggal_realisasi_selesai?: string | null;
  tanggal_pencatatan?: string | null;
}

export type SCurveStatus = 'sesuai_jadwal' | 'lebih_cepat' | 'terlambat';

export interface SCurvePoint {
  date: string;
  plan: number;
  actual: number | null;
}

export interface SCurveResult {
  isComplete: boolean;
  reason: string | null;
  points: SCurvePoint[];
  startDate: string | null;
  endDate: string | null;
  evaluationDate: string | null;
  totalBobot: number;
  planAtEvaluation: number;
  actualAtEvaluation: number;
  /** Realisasi - Rencana pada tanggal evaluasi (poin persentase). */
  deviation: number;
  status: SCurveStatus | null;
  statusLabel: string;
  hasActualData: boolean;
  stageCount: number;
}

export const S_CURVE_STATUS_LABELS: Record<SCurveStatus, string> = {
  sesuai_jadwal: 'Sesuai Jadwal',
  lebih_cepat: 'Lebih Cepat',
  terlambat: 'Terlambat',
};

/** Toleransi kecil (poin persentase) agar selisih pembulatan tetap dianggap sesuai jadwal. */
export const S_CURVE_DEVIATION_TOLERANCE_PCT = 0.5;

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;
const JAKARTA_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function dateKeyFromDate(date: Date): string | null {
  if (Number.isNaN(date.getTime())) return null;
  const parts = JAKARTA_DATE_FORMATTER.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const key = `${get('year')}-${get('month')}-${get('day')}`;
  return normalizeDateKey(key);
}

/** Normalisasi berbagai format tanggal (YYYY-MM-DD, ISO datetime, Date) menjadi YYYY-MM-DD. */
export function normalizeDateKey(value?: string | Date | null): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return dateKeyFromDate(value);

  const raw = String(value).trim();
  if (!raw) return null;

  const match = DATE_KEY_PATTERN.exec(raw);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function toDayNumber(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function fromDayNumber(dayNumber: number): string {
  return new Date(dayNumber * 86400000).toISOString().slice(0, 10);
}

function roundPercent(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function linearFraction(day: number, start: number, end: number): number {
  if (end <= start) return day >= end ? 1 : 0;
  if (day <= start) return 0;
  if (day >= end) return 1;
  return (day - start) / (end - start);
}

function createIncompleteResult(reason: string, stageCount = 0): SCurveResult {
  return {
    isComplete: false,
    reason,
    points: [],
    startDate: null,
    endDate: null,
    evaluationDate: null,
    totalBobot: 0,
    planAtEvaluation: 0,
    actualAtEvaluation: 0,
    deviation: 0,
    status: null,
    statusLabel: 'Data Belum Lengkap',
    hasActualData: false,
    stageCount,
  };
}

export function buildSCurve(
  stagesInput?: SCurveStageInput[] | null,
  todayInput?: string | Date | null,
): SCurveResult {
  if (!Array.isArray(stagesInput) || stagesInput.length === 0) {
    return createIncompleteResult('Tahapan progres proyek belum tersedia.');
  }

  const todayKey = normalizeDateKey(todayInput ?? new Date());
  if (!todayKey) {
    return createIncompleteResult('Tanggal evaluasi tidak valid.');
  }
  const todayDay = toDayNumber(todayKey);

  const weightedStages = stagesInput.filter((stage) => Number(stage?.bobot_persen ?? 0) > 0);
  if (weightedStages.length === 0) {
    return createIncompleteResult(
      'Bobot setiap tahapan belum diisi sehingga kurva rencana tidak dapat dihitung.',
    );
  }

  interface PreparedStage {
    bobot: number;
    planStart: number;
    planEnd: number;
    progress: number;
    realStartKey: string | null;
    realEndKey: string | null;
    recordKey: string | null;
  }

  const preparedStages: PreparedStage[] = [];
  for (const stage of weightedStages) {
    const planStartKey = normalizeDateKey(stage.tanggal_rencana_mulai);
    const planEndKey = normalizeDateKey(stage.tanggal_rencana_selesai);
    const stageName = stage.nama_tahap || 'tanpa nama';

    if (!planStartKey || !planEndKey) {
      return createIncompleteResult(
        `Tanggal rencana tahapan "${stageName}" belum lengkap.`,
      );
    }

    const planStart = toDayNumber(planStartKey);
    const planEnd = toDayNumber(planEndKey);
    if (planEnd < planStart) {
      return createIncompleteResult(
        `Tanggal rencana tahapan "${stageName}" tidak valid (selesai lebih awal dari mulai).`,
      );
    }

    preparedStages.push({
      bobot: Number(stage.bobot_persen) || 0,
      planStart,
      planEnd,
      progress: Math.max(0, Math.min(100, Number(stage.progres_persen ?? 0) || 0)),
      realStartKey: normalizeDateKey(stage.tanggal_realisasi_mulai),
      realEndKey: normalizeDateKey(stage.tanggal_realisasi_selesai),
      recordKey: normalizeDateKey(stage.tanggal_pencatatan),
    });
  }

  const totalBobot = roundPercent(preparedStages.reduce((sum, stage) => sum + stage.bobot, 0));
  const startDay = Math.min(...preparedStages.map((stage) => stage.planStart));
  const endDay = Math.max(...preparedStages.map((stage) => stage.planEnd));

  const planAt = (day: number): number => {
    let total = 0;
    for (const stage of preparedStages) {
      total += stage.bobot * linearFraction(day, stage.planStart, stage.planEnd);
    }
    return total;
  };

  interface ActualSegment {
    start: number;
    end: number;
    contribution: number;
  }

  const actualSegments: ActualSegment[] = [];
  for (const stage of preparedStages) {
    const contribution = (stage.bobot * stage.progress) / 100;
    if (contribution <= 0) continue;

    let start: number;
    let end: number;

    if (stage.realStartKey) {
      start = toDayNumber(stage.realStartKey);
      end = stage.realEndKey ? toDayNumber(stage.realEndKey) : todayDay;
    } else if (stage.realEndKey) {
      start = toDayNumber(stage.realEndKey);
      end = start;
    } else if (stage.recordKey) {
      start = toDayNumber(stage.recordKey);
      end = start;
    } else {
      start = todayDay;
      end = todayDay;
    }

    // Catatan yang bertanggal di masa depan belum dianggap tercatat pada hari ini.
    if (start > todayDay) continue;
    if (end < start) end = start;
    if (end > todayDay) end = todayDay;

    actualSegments.push({ start, end, contribution });
  }

  const actualAt = (day: number): number => {
    let total = 0;
    for (const segment of actualSegments) {
      total += segment.contribution * linearFraction(day, segment.start, segment.end);
    }
    return total;
  };

  const evaluationDay = Math.min(Math.max(todayDay, startDay), endDay);
  const planAtEvaluation = roundPercent(planAt(evaluationDay));
  const actualAtEvaluation = roundPercent(actualAt(evaluationDay));
  const deviation = roundPercent(actualAtEvaluation - planAtEvaluation);

  let status: SCurveStatus = 'sesuai_jadwal';
  if (deviation > S_CURVE_DEVIATION_TOLERANCE_PCT) {
    status = 'lebih_cepat';
  } else if (deviation < -S_CURVE_DEVIATION_TOLERANCE_PCT) {
    status = 'terlambat';
  }

  const daySet = new Set<number>([startDay, endDay, evaluationDay]);
  for (const stage of preparedStages) {
    daySet.add(stage.planStart);
    daySet.add(stage.planEnd);
  }
  for (const segment of actualSegments) {
    daySet.add(segment.start);
    daySet.add(segment.end);
  }

  const totalDays = endDay - startDay;
  if (totalDays > 0) {
    const step = Math.max(1, Math.ceil(totalDays / 48));
    for (let day = startDay; day <= endDay; day += step) {
      daySet.add(day);
    }
  }

  const sortedDays = Array.from(daySet)
    .filter((day) => day >= startDay && day <= endDay)
    .sort((a, b) => a - b);

  const points: SCurvePoint[] = sortedDays.map((day) => ({
    date: fromDayNumber(day),
    plan: roundPercent(planAt(day)),
    actual: day <= evaluationDay ? roundPercent(actualAt(day)) : null,
  }));

  return {
    isComplete: true,
    reason: null,
    points,
    startDate: fromDayNumber(startDay),
    endDate: fromDayNumber(endDay),
    evaluationDate: fromDayNumber(evaluationDay),
    totalBobot,
    planAtEvaluation,
    actualAtEvaluation,
    deviation,
    status,
    statusLabel: S_CURVE_STATUS_LABELS[status],
    hasActualData: actualSegments.length > 0,
    stageCount: preparedStages.length,
  };
}
