import { describe, it, expect } from 'vitest';
import {
  evaluateRoadWorkSchedule,
  isRoadBodyStage,
  ROUTE_ALERT_WINDOW_DAYS,
} from './roadWorkSchedule';
import type { TahapanProgresItem } from '../types';

const REF = '2026-06-15';

const stage = (overrides: Partial<TahapanProgresItem>): TahapanProgresItem => ({
  id: 1,
  proyek_id: 1,
  nama_tahap: 'Pengaspalan Badan Jalan',
  progres_persen: 0,
  ...overrides,
});

describe('roadWorkSchedule', () => {
  it('mendeteksi tahapan badan jalan dan menolak tahapan non-jalan', () => {
    expect(isRoadBodyStage({ nama_tahap: 'Pekerjaan Badan Jalan (Pengaspalan)' })).toBe(true);
    expect(isRoadBodyStage({ nama_tahap: 'Pengecoran Pelat Rigid Pavement K-350' })).toBe(true);
    expect(isRoadBodyStage({ nama_tahap: 'Pekerjaan Drainase & Box Culvert' })).toBe(false);
    expect(isRoadBodyStage({ nama_tahap: 'Pekerjaan Konstruksi Utama' })).toBe(false);
    expect(isRoadBodyStage({ nama_tahap: 'Pekerjaan Konstruksi Utama' }, 'jalan')).toBe(true);
  });

  it('empty state saat tahapan kosong', () => {
    const result = evaluateRoadWorkSchedule([], REF);
    expect(result.status).toBe('no_data');
    expect(result.is_active).toBe(false);
  });

  it('tahapan belum mulai: upcoming dan tidak dialihkan', () => {
    const result = evaluateRoadWorkSchedule(
      [stage({ tanggal_rencana_mulai: '2026-07-15', tanggal_rencana_selesai: '2026-07-30' })],
      REF
    );
    expect(result.status).toBe('upcoming');
    expect(result.is_active).toBe(false);
    expect(result.is_upcoming).toBe(true);
    expect(result.is_soon).toBe(false);
    expect(result.next_stage?.nama_tahap).toBe('Pengaspalan Badan Jalan');
    expect(result.closure_start).toBeNull();
  });

  it('tahapan mendatang dalam 14 hari ditandai segera mulai', () => {
    const result = evaluateRoadWorkSchedule(
      [
        stage({
          tanggal_rencana_mulai: '2026-06-22',
          tanggal_rencana_selesai: '2026-07-05',
        }),
      ],
      REF
    );
    expect(result.status).toBe('upcoming');
    expect(result.is_soon).toBe(true);
    expect(ROUTE_ALERT_WINDOW_DAYS).toBe(14);
  });

  it('tahapan sedang berlangsung: aktif dan dialihkan', () => {
    const result = evaluateRoadWorkSchedule(
      [
        stage({
          tanggal_rencana_mulai: '2026-06-13',
          tanggal_rencana_selesai: '2026-06-20',
          progres_persen: 40,
        }),
      ],
      REF
    );
    expect(result.status).toBe('active');
    expect(result.is_active).toBe(true);
    expect(result.closure_start).toBe('2026-06-13');
    expect(result.closure_end).toBe('2026-06-20');
    expect(result.active_stages[0].nama_tahap).toBe('Pengaspalan Badan Jalan');
  });

  it('tahapan berlangsung fisik tanpa tanggal rencana tetap aktif', () => {
    const result = evaluateRoadWorkSchedule([stage({ progres_persen: 55 })], REF);
    expect(result.status).toBe('active');
    expect(result.is_active).toBe(true);
  });

  it('tahapan sudah selesai: tidak dialihkan', () => {
    const result = evaluateRoadWorkSchedule(
      [
        stage({
          tanggal_rencana_mulai: '2026-05-01',
          tanggal_rencana_selesai: '2026-06-01',
          progres_persen: 100,
        }),
      ],
      REF
    );
    expect(result.status).toBe('completed');
    expect(result.is_active).toBe(false);
    expect(result.is_upcoming).toBe(false);
    expect(result.next_stage).toBeNull();
  });

  it('tahapan non-badan jalan tidak memicu pengalihan', () => {
    const result = evaluateRoadWorkSchedule(
      [
        stage({
          nama_tahap: 'Pekerjaan Drainase & Box Culvert',
          tanggal_rencana_mulai: '2026-06-10',
          tanggal_rencana_selesai: '2026-06-25',
          progres_persen: 40,
        }),
      ],
      REF
    );
    expect(result.status).toBe('no_road_stages');
    expect(result.has_road_stages).toBe(false);
    expect(result.is_active).toBe(false);
  });

  it('proyek selesai menonaktifkan penutupan meski tanggal tahap masih berjalan', () => {
    const result = evaluateRoadWorkSchedule(
      [stage({ tanggal_rencana_mulai: '2026-06-10', tanggal_rencana_selesai: '2026-06-25' })],
      REF,
      { projectCompleted: true }
    );
    expect(result.status).toBe('completed');
    expect(result.is_active).toBe(false);
  });
});
