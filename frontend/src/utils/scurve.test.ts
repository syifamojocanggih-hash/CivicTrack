import { describe, it, expect } from 'vitest';
import { buildSCurve, normalizeDateKey, type SCurveStageInput } from './scurve';

const onScheduleStages: SCurveStageInput[] = [
  {
    id: 1,
    nama_tahap: 'Persiapan & Mobilisasi',
    bobot_persen: 50,
    progres_persen: 100,
    tanggal_rencana_mulai: '2026-01-01',
    tanggal_rencana_selesai: '2026-01-11',
    tanggal_realisasi_mulai: '2026-01-01',
    tanggal_realisasi_selesai: '2026-01-11',
  },
  {
    id: 2,
    nama_tahap: 'Konstruksi Utama',
    bobot_persen: 50,
    progres_persen: 0,
    tanggal_rencana_mulai: '2026-01-11',
    tanggal_rencana_selesai: '2026-01-21',
  },
];

describe('normalizeDateKey', () => {
  it('normalizes date-only and ISO datetime strings', () => {
    expect(normalizeDateKey('2026-03-14')).toBe('2026-03-14');
    expect(normalizeDateKey('2026-03-14T10:00:00')).toBe('2026-03-14');
    expect(normalizeDateKey('2026-03-14 10:00:00')).toBe('2026-03-14');
  });

  it('rejects empty and invalid dates', () => {
    expect(normalizeDateKey(null)).toBeNull();
    expect(normalizeDateKey('')).toBeNull();
    expect(normalizeDateKey('bukan-tanggal')).toBeNull();
    expect(normalizeDateKey('2026-02-31')).toBeNull();
  });
});

describe('buildSCurve', () => {
  it('returns a tidy incomplete result when tahapan_progres is empty', () => {
    const empty = buildSCurve([], '2026-01-15');
    expect(empty.isComplete).toBe(false);
    expect(empty.points).toHaveLength(0);
    expect(empty.status).toBeNull();
    expect(empty.statusLabel).toBe('Data Belum Lengkap');
    expect(empty.reason).toMatch(/belum tersedia/i);

    const missing = buildSCurve(null, '2026-01-15');
    expect(missing.isComplete).toBe(false);
    expect(missing.points).toHaveLength(0);
  });

  it('returns incomplete when planned dates or weights are not complete', () => {
    const noDates = buildSCurve(
      [{ nama_tahap: 'Tahap A', bobot_persen: 100, progres_persen: 40 }],
      '2026-01-15',
    );
    expect(noDates.isComplete).toBe(false);
    expect(noDates.reason).toMatch(/tanggal rencana/i);

    const noWeight = buildSCurve(
      [
        {
          nama_tahap: 'Tahap A',
          bobot_persen: 0,
          progres_persen: 40,
          tanggal_rencana_mulai: '2026-01-01',
          tanggal_rencana_selesai: '2026-02-01',
        },
      ],
      '2026-01-15',
    );
    expect(noWeight.isComplete).toBe(false);
    expect(noWeight.reason).toMatch(/bobot/i);
  });

  it('builds the planned curve from earliest start to latest end and reaches 100%', () => {
    const result = buildSCurve(onScheduleStages, '2026-01-11');
    expect(result.isComplete).toBe(true);
    expect(result.startDate).toBe('2026-01-01');
    expect(result.endDate).toBe('2026-01-21');
    expect(result.totalBobot).toBe(100);
    expect(result.stageCount).toBe(2);

    expect(result.points[0].date).toBe('2026-01-01');
    expect(result.points[0].plan).toBe(0);

    const endPoint = result.points.find((p) => p.date === '2026-01-21');
    expect(endPoint).toBeDefined();
    expect(endPoint?.plan).toBe(100);

    // Rencana linear: 50% tahap pertama selesai pada 11 Jan + tahap kedua mulai.
    const midPoint = result.points.find((p) => p.date === '2026-01-11');
    expect(midPoint?.plan).toBe(50);
  });

  it('marks the project as Sesuai Jadwal when actual equals plan at evaluation date', () => {
    const result = buildSCurve(onScheduleStages, '2026-01-11');
    expect(result.evaluationDate).toBe('2026-01-11');
    expect(result.planAtEvaluation).toBe(50);
    expect(result.actualAtEvaluation).toBe(50);
    expect(result.deviation).toBe(0);
    expect(result.status).toBe('sesuai_jadwal');
    expect(result.statusLabel).toBe('Sesuai Jadwal');
  });

  it('marks the project as Terlambat when actual is behind plan', () => {
    const lateStages: SCurveStageInput[] = [
      {
        ...onScheduleStages[0],
        progres_persen: 50,
      },
      onScheduleStages[1],
    ];
    const result = buildSCurve(lateStages, '2026-01-11');
    expect(result.planAtEvaluation).toBe(50);
    expect(result.actualAtEvaluation).toBe(25);
    expect(result.deviation).toBe(-25);
    expect(result.status).toBe('terlambat');
    expect(result.statusLabel).toBe('Terlambat');
  });

  it('marks the project as Lebih Cepat when actual is ahead of plan', () => {
    const aheadStages: SCurveStageInput[] = [
      onScheduleStages[0],
      {
        ...onScheduleStages[1],
        progres_persen: 50,
        tanggal_realisasi_mulai: '2026-01-11',
      },
    ];
    const result = buildSCurve(aheadStages, '2026-01-11');
    expect(result.planAtEvaluation).toBe(50);
    expect(result.actualAtEvaluation).toBe(75);
    expect(result.deviation).toBe(25);
    expect(result.status).toBe('lebih_cepat');
    expect(result.statusLabel).toBe('Lebih Cepat');
  });

  it('does not extend the actual line beyond today/evaluation date', () => {
    const result = buildSCurve(onScheduleStages, '2026-01-11');
    const afterEvaluation = result.points.filter((p) => p.date > '2026-01-11');
    expect(afterEvaluation.length).toBeGreaterThan(0);
    afterEvaluation.forEach((point) => {
      expect(point.actual).toBeNull();
      expect(point.plan).not.toBeNull();
    });

    const lastActualPoint = [...result.points].reverse().find((p) => p.actual !== null);
    expect(lastActualPoint?.date).toBe('2026-01-11');
  });

  it('supports total bobot below 100% without rescaling the percentage axis', () => {
    const partialWeight: SCurveStageInput[] = [
      {
        nama_tahap: 'Tahap A',
        bobot_persen: 40,
        progres_persen: 100,
        tanggal_rencana_mulai: '2026-01-01',
        tanggal_rencana_selesai: '2026-01-11',
        tanggal_realisasi_mulai: '2026-01-01',
        tanggal_realisasi_selesai: '2026-01-11',
      },
      {
        nama_tahap: 'Tahap B',
        bobot_persen: 40,
        progres_persen: 0,
        tanggal_rencana_mulai: '2026-01-11',
        tanggal_rencana_selesai: '2026-01-21',
      },
    ];
    const result = buildSCurve(partialWeight, '2026-01-11');
    expect(result.totalBobot).toBe(80);
    expect(result.planAtEvaluation).toBe(40);
    expect(result.actualAtEvaluation).toBe(40);
    expect(result.deviation).toBe(0);
    expect(result.status).toBe('sesuai_jadwal');
    expect(result.points[result.points.length - 1].plan).toBe(80);
  });

  it('falls back to tanggal_pencatatan when realisasi dates are missing', () => {
    const stages: SCurveStageInput[] = [
      {
        nama_tahap: 'Tahap A',
        bobot_persen: 100,
        progres_persen: 100,
        tanggal_rencana_mulai: '2026-01-01',
        tanggal_rencana_selesai: '2026-01-11',
        tanggal_pencatatan: '2026-01-06 10:00:00',
      },
    ];
    const result = buildSCurve(stages, '2026-01-08');
    expect(result.hasActualData).toBe(true);
    const before = result.points.find((p) => p.date === '2026-01-06');
    expect(before?.actual).toBe(100);
    expect(result.actualAtEvaluation).toBe(100);
    expect(result.status).toBe('lebih_cepat');
  });

  it('keeps actual at zero before the project starts and clamps evaluation to the plan range', () => {
    const result = buildSCurve(onScheduleStages, '2025-12-20');
    expect(result.evaluationDate).toBe('2026-01-01');
    expect(result.planAtEvaluation).toBe(0);
    expect(result.actualAtEvaluation).toBe(0);
    expect(result.deviation).toBe(0);
    expect(result.status).toBe('sesuai_jadwal');
  });
});
