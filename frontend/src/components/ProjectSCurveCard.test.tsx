import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProjectSCurveCard } from './ProjectSCurveCard';
import type { SCurveStageInput } from '../utils/scurve';

const completeStages: SCurveStageInput[] = [
  {
    nama_tahap: 'Persiapan',
    bobot_persen: 50,
    progres_persen: 100,
    tanggal_rencana_mulai: '2026-01-01',
    tanggal_rencana_selesai: '2026-01-11',
    tanggal_realisasi_mulai: '2026-01-01',
    tanggal_realisasi_selesai: '2026-01-11',
  },
  {
    nama_tahap: 'Konstruksi',
    bobot_persen: 50,
    progres_persen: 0,
    tanggal_rencana_mulai: '2026-01-11',
    tanggal_rencana_selesai: '2026-01-21',
  },
];

describe('ProjectSCurveCard', () => {
  it('shows a tidy empty state when tahapan_progres is empty', () => {
    render(<ProjectSCurveCard stages={[]} today="2026-01-11" />);
    expect(screen.getByText('Kurva-S Belum Tersedia')).toBeInTheDocument();
    expect(screen.getByText(/Tahapan progres proyek belum tersedia/i)).toBeInTheDocument();
  });

  it('shows status, deviation, legend, and chart when tahapan data is complete', () => {
    render(<ProjectSCurveCard stages={completeStages} today="2026-01-11" />);
    expect(screen.getByText('Kurva-S Rencana vs Realisasi')).toBeInTheDocument();
    expect(screen.getByText('Sesuai Jadwal')).toBeInTheDocument();
    expect(screen.getAllByText('Rencana').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Realisasi').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Realisasi Aktual')).toBeInTheDocument();
    expect(screen.getByText('Deviasi')).toBeInTheDocument();
  });
});
