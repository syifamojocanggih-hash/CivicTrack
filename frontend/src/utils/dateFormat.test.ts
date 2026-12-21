import { describe, it, expect } from 'vitest';
import {
  formatFullDateJakarta,
  formatMonthYearJakarta,
  formatRelativeTimeJakarta,
  formatTargetStatusLabel,
  getJakartaYear,
  getRecentMonthLabelsJakarta,
  offsetJakartaDateISO,
} from './dateFormat';

describe('dateFormat utility (Asia/Jakarta, id-ID)', () => {
  it('formats YYYY-MM-DD in id-ID without timezone day-shift', () => {
    expect(formatFullDateJakarta('2026-12-21')).toMatch(/21 Desember 2026/i);
    expect(formatMonthYearJakarta('2026-10-15')).toMatch(/Okt 2026/i);
  });

  it('returns fallback labels when date input is null, undefined, empty, or invalid', () => {
    expect(formatMonthYearJakarta(null)).toBe('Target belum ditetapkan');
    expect(formatMonthYearJakarta(undefined)).toBe('Target belum ditetapkan');
    expect(formatMonthYearJakarta('invalid-date')).toBe('Target belum ditetapkan');
    expect(formatFullDateJakarta(null)).toBe('Belum ditetapkan');
  });

  it('formats target status label for overdue, missing, and on-track projects', () => {
    expect(
      formatTargetStatusLabel({
        estimasiSelesai: '2026-12-01',
        status: 'berjalan',
        statusKeterlambatan: 'terlambat',
        hariTerlambat: 14,
      })
    ).toBe('Target terlewat 14 hari');

    expect(
      formatTargetStatusLabel({
        estimasiSelesai: null,
        status: 'berjalan',
      })
    ).toBe('Target belum ditetapkan');

    expect(
      formatTargetStatusLabel({
        estimasiSelesai: '2027-03-10',
        status: 'berjalan',
        statusKeterlambatan: 'tepat_waktu',
        hariTerlambat: 0,
      })
    ).toMatch(/^Target Mar 2027/i);
  });

  it('computes Jakarta year, relative offsets, relative time, and recent month labels', () => {
    const ref = new Date('2026-12-21T10:00:00+07:00');
    expect(getJakartaYear(ref)).toBe(2026);
    expect(offsetJakartaDateISO(5, ref)).toBe('2026-12-26');
    expect(formatRelativeTimeJakarta('2026-12-21T08:00:00+07:00', ref.getTime())).toBe('2 jam lalu');
    expect(getRecentMonthLabelsJakarta(3, ref)).toHaveLength(3);
  });
});
