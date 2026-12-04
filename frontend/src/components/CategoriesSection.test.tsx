import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CategoriesSection } from './CategoriesSection';
import { CATEGORIES_DATA } from '../data/mockData';
import type { ProyekItem } from '../types';

const makeProject = (id: number, kategori: ProyekItem['kategori']): ProyekItem => ({
  id,
  nama_proyek: `Proyek ${id}`,
  kategori,
  deskripsi: 'Deskripsi proyek test',
  latitude: -7.1197,
  longitude: 112.415,
  anggaran: 1000000000,
  status: 'berjalan',
  progres_persen: 45,
});

describe('CategoriesSection', () => {
  it('updates category counts and total dynamically when projects are added per category', () => {
    const initialProjects: ProyekItem[] = [
      makeProject(1, 'jalan'),
      makeProject(2, 'drainase'),
      makeProject(3, 'jembatan'),
      makeProject(4, 'gedung_publik'),
      makeProject(5, 'taman'),
    ];

    const onSelect = vi.fn();
    const { rerender } = render(
      <CategoriesSection
        categories={CATEGORIES_DATA}
        projects={initialProjects}
        selectedCategory={null}
        onSelectCategory={onSelect}
      />
    );

    expect(screen.getByText(/proyek di 5 kategori/i)).toHaveTextContent('5 proyek di 5 kategori');

    // Tambah proyek baru pada kategori taman, jalan, dan lainnya
    const updatedProjects: ProyekItem[] = [
      ...initialProjects,
      makeProject(6, 'taman'),
      makeProject(7, 'taman'),
      makeProject(8, 'jalan'),
      makeProject(9, 'fasilitas'),
      makeProject(10, 'lainnya'),
    ];

    rerender(
      <CategoriesSection
        categories={CATEGORIES_DATA}
        projects={updatedProjects}
        selectedCategory={null}
        onSelectCategory={onSelect}
      />
    );

    expect(screen.getByText(/proyek di 6 kategori/i)).toHaveTextContent('10 proyek di 6 kategori');
    expect(screen.getByText('Taman & Ruang Terbuka Hijau').parentElement).toHaveTextContent('3');
    expect(screen.getByText('Gedung & Fasilitas Publik').parentElement).toHaveTextContent('2');
    expect(screen.getByText('Infrastruktur Lainnya').parentElement).toHaveTextContent('1');
  });

  it('calls onSelectCategory when a category card is clicked', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <CategoriesSection
        categories={CATEGORIES_DATA}
        projects={[makeProject(1, 'jembatan')]}
        selectedCategory={null}
        onSelectCategory={onSelect}
      />
    );

    await user.click(screen.getByText('Jembatan & Penghubung'));
    expect(onSelect).toHaveBeenCalledWith('jembatan');
  });
});
