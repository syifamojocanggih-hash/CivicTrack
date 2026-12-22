import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DelayStatusBadge } from './DelayStatusBadge';

describe('DelayStatusBadge', () => {
  const cases: Array<[string, string]> = [
    ['tepat_waktu', 'Tepat waktu'],
    ['berisiko', 'Berisiko'],
    ['terlambat', 'Terlambat'],
    ['selesai_tepat_waktu', 'Selesai tepat waktu'],
    ['selesai_terlambat', 'Selesai terlambat'],
    ['data_jadwal_belum_lengkap', 'Jadwal belum lengkap'],
    ['tidak_dihitung', 'Tidak dihitung'],
  ];

  it.each(cases)('renders status "%s" with label "%s"', (status, expectedLabel) => {
    render(<DelayStatusBadge status={status} />);
    expect(screen.getByText(new RegExp(expectedLabel))).toBeInTheDocument();
  });

  it('shows days late when status is terlambat and hariTerlambat > 0', () => {
    render(<DelayStatusBadge status="terlambat" hariTerlambat={12} />);
    expect(screen.getByText(/Terlambat \(\+12h\)/)).toBeInTheDocument();
  });
});
