import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProjectDetailModal } from './ProjectDetailModal';
import { apiService } from '../services/api';
import type { ProyekItem } from '../types';

vi.mock('../services/api', () => ({
  apiService: {
    getProjectDocumentation: vi.fn(),
    checkSubscriptionStatus: vi.fn(),
    getProjectReports: vi.fn(),
    getProjectDetail: vi.fn(),
    getProjectReviews: vi.fn(),
    submitReport: vi.fn(),
    subscribeProject: vi.fn(),
    unsubscribeProject: vi.fn(),
  },
}));

const sampleProject: ProyekItem = {
  id: 7,
  kode_proyek: 'PRJ-007',
  nama_proyek: 'Rehabilitasi Drainase Kota',
  kategori: 'drainase',
  deskripsi: 'Rehabilitasi drainase kawasan kota.',
  latitude: -7.1167,
  longitude: 112.4167,
  wilayah_id: 1,
  nama_wilayah: 'Lamongan',
  dinas_id: 1,
  nama_dinas: 'Dinas PU Sumber Daya Air',
  anggaran: 2500000000,
  status: 'berjalan',
  progres_persen: 35,
  tanggal_mulai: '2026-01-10',
  estimasi_selesai: '2026-08-10',
  status_keterlambatan: 'berisiko',
  progres_rencana: 42,
  selisih_progres: 7,
  hari_terlambat: 0,
};

describe('ProjectDetailModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiService.getProjectDocumentation).mockResolvedValue([]);
    vi.mocked(apiService.getProjectReviews).mockResolvedValue({ reviews: [], summary: { average: 0, total: 0 } } as any);
    vi.mocked(apiService.checkSubscriptionStatus).mockResolvedValue({ is_subscribed: false, proyek_id: 7 });
    vi.mocked(apiService.getProjectReports).mockResolvedValue([]);
    vi.mocked(apiService.getProjectDetail).mockResolvedValue(sampleProject as any);
  });

  it('switches to aduan tab with kategori keterlambatan when clicking Laporkan keterlambatan', async () => {
    const user = userEvent.setup();
    render(
      <ProjectDetailModal
        project={sampleProject}
        isOpen={true}
        onClose={vi.fn()}
        currentUser={{ id: 99, nama: 'Budi', email: 'budi@test.id', role: 'warga' }}
        onOpenAuth={vi.fn()}
        onOpenAIRoute={vi.fn()}
      />
    );

    const btn = await screen.findByRole('button', { name: /Laporkan keterlambatan/i });
    await user.click(btn);

    await waitFor(() => {
      const select = screen.getByRole('combobox') as HTMLSelectElement;
      expect(select.value).toBe('keterlambatan');
    });
  });

  it('renders Target terlewat N hari and Target awal vs Target terkini when revised', async () => {
    render(
      <ProjectDetailModal
        project={{
          ...sampleProject,
          status_keterlambatan: 'terlambat',
          hari_terlambat: 12,
          target_awal: '2026-10-01',
          target_terkini: '2026-12-09',
        }}
        isOpen={true}
        onClose={vi.fn()}
        currentUser={null}
        onOpenAuth={vi.fn()}
        onOpenAIRoute={vi.fn()}
      />
    );

    expect(await screen.findByText('Target terlewat 12 hari')).toBeInTheDocument();
    expect(screen.getByText(/Target terkini:/i)).toBeInTheDocument();
    expect(screen.getByText(/09 Desember 2026/i)).toBeInTheDocument();
    expect(screen.getByText(/Target awal:/i)).toBeInTheDocument();
    expect(screen.getByText(/01 Oktober 2026/i)).toBeInTheDocument();
  });

  it('renders Target belum ditetapkan when estimasi_selesai is missing', async () => {
    render(
      <ProjectDetailModal
        project={{
          ...sampleProject,
          estimasi_selesai: undefined,
          status_keterlambatan: 'data_jadwal_belum_lengkap',
          hari_terlambat: 0,
        }}
        isOpen={true}
        onClose={vi.fn()}
        currentUser={null}
        onOpenAuth={vi.fn()}
        onOpenAIRoute={vi.fn()}
      />
    );

    const missingLabels = await screen.findAllByText('Target belum ditetapkan');
    expect(missingLabels.length).toBeGreaterThanOrEqual(1);
  });
});
