import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecentProjectsSection } from './RecentProjectsSection';
import type { ProyekItem } from '../types';

const makeProject = (
  id: number,
  nama: string,
  status: ProyekItem['status'],
  progres: number
): ProyekItem => ({
  id,
  nama_proyek: nama,
  kategori: 'jalan',
  deskripsi: 'Deskripsi test',
  latitude: -7.1197,
  longitude: 112.415,
  anggaran: 500000000,
  status,
  progres_persen: progres,
  nama_wilayah: 'Kecamatan Sukodadi',
});

describe('RecentProjectsSection', () => {
  it('renders live project updates including Rencana status and triggers onSelectProject', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const initial = [
      makeProject(1, 'Jalan Lama', 'berjalan', 50),
      makeProject(2, 'Taman Baru Rencana', 'rencana', 0),
    ];

    const { rerender } = render(
      <RecentProjectsSection
        projects={initial}
        onSelectProject={onSelect}
        selectedCategory="fasilitas"
        onClearFilters={vi.fn()}
        searchQuery=""
      />
    );

    expect(screen.getByText('Jalan Lama')).toBeInTheDocument();
    expect(screen.getByText('Taman Baru Rencana')).toBeInTheDocument();
    expect(screen.getByText('Direncanakan')).toBeInTheDocument();
    expect(screen.getByText(/Gedung & Fasilitas Publik/i)).toBeInTheDocument();

    const updated = [makeProject(3, 'Jembatan Baru Ditambahkan', 'selesai', 100), ...initial];
    rerender(
      <RecentProjectsSection
        projects={updated}
        onSelectProject={onSelect}
        selectedCategory={null}
        onClearFilters={vi.fn()}
        searchQuery=""
      />
    );

    expect(screen.getByText('Jembatan Baru Ditambahkan')).toBeInTheDocument();
    expect(screen.getByText('Selesai')).toBeInTheDocument();

    await user.click(screen.getByText('Jembatan Baru Ditambahkan'));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
  });
});
