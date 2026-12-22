// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { apiService, labelKategoriAduan, mapBackendToProyekItem } from './api';

describe('Mapping regressions: tahapan_list & kategori aduan', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('mapBackendToProyekItem tidak membuang tahapan_list dari backend', () => {
    const mapped = mapBackendToProyekItem({
      id: 1,
      nama_proyek: 'Peningkatan Jalan Poros',
      kategori: 'jalan',
      latitude: -7.12,
      longitude: 112.41,
      status: 'berjalan',
      progres_persen: 40,
      tahapan_list: [
        { id: 10, proyek_id: 1, nama_tahap: 'Perkerasan Beton', progres_persen: 40, bobot_persen: 100 },
      ],
    } as any);

    expect(mapped.tahapan_list).toHaveLength(1);
    expect(mapped.tahapan_list?.[0].nama_tahap).toBe('Perkerasan Beton');
  });

  it('labelKategoriAduan menerjemahkan kategori backend', () => {
    expect(labelKategoriAduan('keterlambatan')).toBe('Keterlambatan Proyek');
    expect(labelKategoriAduan('kualitas')).toBe('Kualitas Pekerjaan');
    expect(labelKategoriAduan('umum')).toBe('Pengaduan Umum');
    expect(labelKategoriAduan(undefined)).toBe('Pengaduan Teknis Lapangan');
  });

  it('getAllReports memakai kategori asli dari backend, bukan label hardcode', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          id: 99,
          proyek_id: 1,
          nama_proyek: 'Proyek Uji',
          user_id: 3,
          kategori: 'keterlambatan',
          isi_laporan: 'Pekerjaan molor dari jadwal kontrak.',
          status_tindak_lanjut: 'ditanggapi',
          created_at: '2026-12-20T08:00:00Z',
          pelapor: { id: 3, nama: 'Warga Uji', email: 'uji@test.id', role: 'warga' },
        },
      ],
    } as any);

    const rows = await apiService.getAllReports();
    const row = rows.find((r) => r.id === 99);

    expect(row).toBeTruthy();
    expect(row?.kategori).toBe('keterlambatan');
    expect(row?.kategori_aduan).toBe('Keterlambatan Proyek');
    expect(row?.status).toBe('selesai');
  });
});
