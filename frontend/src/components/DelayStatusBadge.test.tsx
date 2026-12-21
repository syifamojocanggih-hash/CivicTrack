import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DelayStatusBadge } from './DelayStatusBadge';

describe('DelayStatusBadge', () => {
  const cases: Array<[string, string]> = [
    ['tepat_waktu', 'Tepat Waktu'],
    ['berisiko', 'Berisiko Terlambat'],
    ['terlambat', 'Terlambat'],
    ['selesai_tepat_waktu', 'Selesai Tepat Waktu'],
    ['selesai_terlambat', 'Selesai Terlambat'],
    ['data_jadwal_belum_lengkap', 'Data Jadwal Belum Lengkap'],
    ['tidak_dihitung', 'Tidak Dihitung'],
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
