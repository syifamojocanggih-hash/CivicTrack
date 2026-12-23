import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DelayMonitoringPanel } from './DelayMonitoringPanel';
import { apiService } from '../../services/api';
import type { ProyekItem } from '../../types';

vi.mock('../../services/api', () => ({
  apiService: {
    getKeterlambatanStats: vi.fn(),
    getEscalations: vi.fn(),
    getScheduleRevisions: vi.fn(),
    getProjectDetail: vi.fn(),
    updateStageSchedule: vi.fn(),
    createEscalation: vi.fn(),
    verifyReport: vi.fn(),
  },
}));

const sampleProject: ProyekItem = {
  id: 1,
  kode_proyek: 'PRJ-001',
  nama_proyek: 'Peningkatan Jalan Poros',
  kategori: 'jalan',
  deskripsi: 'Peningkatan jalan poros kecamatan.',
  latitude: -7.12,
  longitude: 112.41,
  wilayah_id: 1,
  nama_wilayah: 'Lamongan',
  dinas_id: 1,
  nama_dinas: 'Dinas PU',
  anggaran: 1000000000,
  status: 'berjalan',
  progres_persen: 25,
  tanggal_mulai: '2026-01-01',
  estimasi_selesai: '2026-06-01',
  status_keterlambatan: 'terlambat',
  progres_rencana: 60,
  selisih_progres: 35,
  hari_terlambat: 10,
};

describe('DelayMonitoringPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiService.getScheduleRevisions).mockResolvedValue([]);
    vi.mocked(apiService.getProjectDetail).mockResolvedValue({
      ...sampleProject,
      tahapan_list: [
        {
          id: 10,
          proyek_id: 1,
          nama_tahap: 'Perkerasan Beton',
          progres_persen: 25,
          bobot_persen: 100,
          tanggal_rencana_mulai: '2026-01-01',
          tanggal_rencana_selesai: '2026-06-01',
        },
      ],
    } as any);
  });

  it('shows loading state while fetching stats', async () => {
    let resolveStats!: (v: any) => void;
    vi.mocked(apiService.getKeterlambatanStats).mockReturnValue(
      new Promise((res) => {
        resolveStats = res;
      })
    );
    vi.mocked(apiService.getEscalations).mockResolvedValue([]);

    const { container } = render(<DelayMonitoringPanel mode="dinas" projects={[sampleProject]} />);
    await waitFor(() => {
      expect(container.querySelector('.animate-spin')).toBeTruthy();
    });

    resolveStats({
      per_status: { tepat_waktu: 0, berisiko: 0, terlambat: 1, selesai: 0, data_jadwal_belum_lengkap: 0 },
      per_dinas: [],
      per_kecamatan: [],
    });
    await waitFor(() => {
      expect(container.querySelector('.animate-spin')).toBeNull();
    });
  });

  it('shows error state when API rejects', async () => {
    vi.mocked(apiService.getKeterlambatanStats).mockRejectedValue(new Error('Koneksi terputus'));
    vi.mocked(apiService.getEscalations).mockResolvedValue([]);

    render(<DelayMonitoringPanel mode="dinas" projects={[sampleProject]} />);
    await waitFor(() => {
      expect(screen.getByText(/Koneksi terputus/i)).toBeInTheDocument();
    });
  });

  it('shows on-schedule status in formal panel with secondary Ajukan revisi jadwal button', async () => {
    const okProject: ProyekItem = { ...sampleProject, status_keterlambatan: 'tepat_waktu', selisih_progres: 0, progres_persen: 60, progres_rencana: 60 };
    vi.mocked(apiService.getKeterlambatanStats).mockResolvedValue({
      per_status: { tepat_waktu: 1, berisiko: 0, terlambat: 0, selesai: 0, data_jadwal_belum_lengkap: 0 },
      per_dinas: [],
      per_kecamatan: [],
    });
    vi.mocked(apiService.getEscalations).mockResolvedValue([]);

    render(<DelayMonitoringPanel mode="dinas" projects={[okProject]} />);
    await waitFor(() => {
      expect(screen.getByText(/Sesuai jadwal/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Ajukan revisi jadwal/i })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Buka eskalasi & revisi/i })).not.toBeInTheDocument();
    });
  });

  it('hides Cetak rapor for non-owner admin_dinas and shows single toast Data diperbarui on reload', async () => {
    const user = userEvent.setup();
    vi.mocked(apiService.getKeterlambatanStats).mockResolvedValue({
      per_status: { tepat_waktu: 0, berisiko: 0, terlambat: 1, selesai: 0, data_jadwal_belum_lengkap: 0 },
      per_dinas: [],
      per_kecamatan: [],
    });
    vi.mocked(apiService.getEscalations).mockResolvedValue([]);

    const nonOwnerAdmin = {
      id: 99,
      nama: 'Admin Dinas Lain',
      email: 'lain@civictrack.id',
      role: 'admin_dinas' as const,
      dinas_id: 2,
    };

    render(
      <DelayMonitoringPanel
        mode="dinas"
        projects={[sampleProject]}
        currentUser={nonOwnerAdmin}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Peningkatan Jalan Poros')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /^Cetak rapor$/i })).not.toBeInTheDocument();

    const reloadBtn = screen.getByRole('button', { name: /Muat ulang/i });
    await user.click(reloadBtn);
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Data diperbarui');
    });
  });

  it('renders delayed project data and submits stage schedule update', async () => {
    const user = userEvent.setup();
    vi.mocked(apiService.getKeterlambatanStats).mockResolvedValue({
      per_status: { tepat_waktu: 0, berisiko: 0, terlambat: 1, selesai: 0, data_jadwal_belum_lengkap: 0 },
      per_dinas: [],
      per_kecamatan: [],
    });
    vi.mocked(apiService.getEscalations).mockResolvedValue([]);
    vi.mocked(apiService.updateStageSchedule).mockResolvedValue({ message: 'ok' });

    render(<DelayMonitoringPanel mode="dinas" projects={[sampleProject]} />);

    await waitFor(() => {
      expect(screen.getByText('Peningkatan Jalan Poros')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Buka eskalasi & revisi/i }));

    await waitFor(() => {
      expect(screen.getByText(/Kelola Jadwal, Bobot & Realisasi Tahapan/i)).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /Perkerasan Beton/i })).toBeInTheDocument();
    });

    const reasonInput = screen.getByPlaceholderText(/Alasan revisi jadwal/i);
    await user.type(reasonInput, 'Penyesuaian jadwal karena pengiriman material tertunda');
    await user.click(screen.getByRole('button', { name: /Simpan Jadwal Tahapan/i }));

    await waitFor(() => {
      expect(apiService.updateStageSchedule).toHaveBeenCalledWith(
        1,
        10,
        expect.objectContaining({
          bobot_persen: 100,
          alasan: 'Penyesuaian jadwal karena pengiriman material tertunda',
        })
      );
      expect(screen.getByText(/Jadwal & realisasi tahapan berhasil diperbarui/i)).toBeInTheDocument();
    });
  });

  it('memilih proyek otomatis saat daftar proyek datang belakangan (regresi dropdown tahapan kosong)', async () => {
    const user = userEvent.setup();
    vi.mocked(apiService.getKeterlambatanStats).mockResolvedValue({
      per_status: { tepat_waktu: 0, berisiko: 0, terlambat: 1, selesai: 0, data_jadwal_belum_lengkap: 0 },
      per_dinas: [],
      per_kecamatan: [],
    });
    vi.mocked(apiService.getEscalations).mockResolvedValue([]);

    const { rerender } = render(<DelayMonitoringPanel mode="dinas" projects={[]} />);
    await waitFor(() => {
      expect(apiService.getKeterlambatanStats).toHaveBeenCalled();
    });

    rerender(<DelayMonitoringPanel mode="dinas" projects={[sampleProject]} />);
    await user.click(screen.getByRole('button', { name: /Buka eskalasi & revisi/i }));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /Perkerasan Beton/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Simpan Jadwal Tahapan/i })).toBeEnabled();
    });
  });
});
