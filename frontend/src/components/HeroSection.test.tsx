import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HeroSection } from './HeroSection';
import type { ProyekItem } from '../types';

const makeProject = (
  id: number,
  nama: string,
  status: ProyekItem['status'],
  lat: number,
  lng: number,
  kategori: ProyekItem['kategori'] = 'jalan'
): ProyekItem => ({
  id,
  nama_proyek: nama,
  kategori,
  deskripsi: 'Deskripsi proyek test',
  latitude: lat,
  longitude: lng,
  anggaran: 1000000000,
  status,
  progres_persen: status === 'selesai' ? 100 : status === 'rencana' ? 0 : 60,
  nama_wilayah: 'Kecamatan Lamongan, Kab. Lamongan',
});

describe('HeroSection nearest active/planned project map', () => {
  const originalGeo = navigator.geolocation;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: originalGeo,
    });
  });

  it('excludes completed (selesai) projects and only renders berjalan and rencana projects', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: undefined,
    });

    const projects: ProyekItem[] = [
      makeProject(1, 'Proyek Sudah Selesai', 'selesai', -7.1197, 112.4150),
      makeProject(2, 'Proyek Berjalan Dekat', 'berjalan', -7.1200, 112.4160),
      makeProject(3, 'Proyek Rencana', 'rencana', -7.1500, 112.3500),
    ];

    render(<HeroSection projects={projects} onSelectProject={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Proyek Sudah Selesai' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Proyek Berjalan Dekat' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Proyek Rencana' })).toBeInTheDocument();
    expect(screen.getByText('Berjalan')).toBeInTheDocument();
    expect(screen.getByText('Rencana')).toBeInTheDocument();
    expect(screen.queryByText('Selesai')).not.toBeInTheDocument();
  });

  it('detects GPS location and selects the closest active/planned project first', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: -6.8850,
          longitude: 112.3100,
          accuracy: 20,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      });
    });

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    const onSelect = vi.fn();
    const projects: ProyekItem[] = [
      makeProject(10, 'Proyek Kota Lamongan', 'berjalan', -7.1197, 112.4150),
      makeProject(11, 'Proyek Selesai Paciran', 'selesai', -6.8851, 112.3101),
      makeProject(12, 'Proyek Terdekat Paciran', 'rencana', -6.8860, 112.3120),
    ];

    render(<HeroSection projects={projects} onSelectProject={onSelect} />);

    await waitFor(() => {
      expect(screen.getByText('Proyek Terdekat Paciran')).toBeInTheDocument();
      expect(screen.getByText('Terdekat (GPS)')).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Lihat detail proyek' }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }));
  });
});
