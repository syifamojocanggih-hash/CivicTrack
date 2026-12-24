import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PimpinanDashboard } from './PimpinanDashboard';
import { apiService } from '../../services/api';

// Mock the API service
vi.mock('../../services/api', () => ({
  apiService: {
    getRingkasanStats: vi.fn(),
    getWilayahStats: vi.fn(),
    getLeadTimeAdvantage: vi.fn(),
    getAllReports: vi.fn().mockResolvedValue([]),
    getAllReviews: vi.fn().mockResolvedValue([]),
    getEvaluations: vi.fn().mockResolvedValue([]),
    getPimpinanAnalytics: vi.fn().mockResolvedValue(null),
  },
}));

// No mock auth provider needed

describe('PimpinanDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiService.getPimpinanAnalytics).mockResolvedValue(null);
  });

  it('renders "Sebaran Wilayah" data correctly for normal data', async () => {
    vi.mocked(apiService.getRingkasanStats).mockResolvedValue({
      total_proyek: 10, total_anggaran: 1000000000, rasio_penyerapan_persen: 50, total_warga_terdaftar: 50, total_dinas_terlibat: 5, total_aduan: 2,
    } as any);

    vi.mocked(apiService.getWilayahStats).mockResolvedValue([
      {
        wilayah_id: 1, nama_wilayah: 'Kecamatan Banyuwangi', total_proyek: 10, total_anggaran: 1000000000,
        status_proyek: { berjalan: 5, selesai: 5, tertunda: 0, dalam_peninjauan_ulang: 0 },
        estimasi_penyerapan_anggaran: 500000000, rata_rata_progres: 75.0, jumlah_berjalan: 5, jumlah_selesai: 5, jumlah_tertunda: 0, jumlah_dalam_peninjauan_ulang: 0,
      }
    ]);

    render(<PimpinanDashboard currentUser={{ id: 1, role: 'pimpinan_instansi', nama: 'Bupati', email: 'test@banyuwangi.go.id' }} projects={[]} activeSection="sebaran_wilayah" />);

    const banyuwangiMatches = await screen.findAllByText('Banyuwangi');
    expect(banyuwangiMatches.length).toBeGreaterThan(0);
    const ang = screen.getAllByText(/Rp\s?1[.,]0\s?M/i);
    expect(ang.length).toBeGreaterThan(0);
  });

  it('renders edge case where total_proyek=0 correctly without crashing', async () => {
    vi.mocked(apiService.getRingkasanStats).mockResolvedValue({
      total_proyek: 0, total_anggaran: 0, rasio_penyerapan_persen: 0, total_warga_terdaftar: 50, total_dinas_terlibat: 5, total_aduan: 0,
    } as any);

    vi.mocked(apiService.getWilayahStats).mockResolvedValue([
      {
        wilayah_id: 2, nama_wilayah: 'Kecamatan Glagah', total_proyek: 0, total_anggaran: 0,
        status_proyek: { berjalan: 0, selesai: 0, tertunda: 0, dalam_peninjauan_ulang: 0 },
        estimasi_penyerapan_anggaran: 0, rata_rata_progres: 0, jumlah_berjalan: 0, jumlah_selesai: 0, jumlah_tertunda: 0, jumlah_dalam_peninjauan_ulang: 0,
      }
    ]);

    render(<PimpinanDashboard currentUser={{ id: 1, role: 'pimpinan_instansi', nama: 'Bupati', email: 'test@banyuwangi.go.id' }} projects={[]} activeSection="sebaran_wilayah" />);

    expect(await screen.findByText('Glagah')).toBeInTheDocument();
    expect(screen.getAllByText(/0 Proyek/i).length).toBeGreaterThan(0);
  });

  it('renders OPD performance scores responsively for both decimal and non-decimal numbers', async () => {
    vi.mocked(apiService.getRingkasanStats).mockResolvedValue({
      total_proyek: 10, total_anggaran: 1000000000, rasio_penyerapan_persen: 50, total_warga_terdaftar: 50, total_dinas_terlibat: 5, total_aduan: 2,
    } as any);

    vi.mocked(apiService.getPimpinanAnalytics).mockResolvedValue({
      total_pagu: 1000000000,
      realisasi_anggaran: 500000000,
      rasio_penyerapan_persen: 50,
      total_aduan: 2,
      aduan_ditangani: 2,
      persentase_respon_aduan: 100,
      indeks_kepuasan_masyarakat: 4.5,
      total_ulasan: 5,
      opd_matrix: [
        { id: 1, kode: 'PU', nama_dinas: 'Dinas PU', kepala_dinas: 'Kepala A', total_proyek: 2, total_anggaran: 200000000, realisasi_anggaran: 150000000, proyek_on_track: 2, proyek_terlambat: 0, proyek_selesai: 1, aduan_total: 1, aduan_selesai: 1, rata_rata_rating: 4.5, skor_kinerja: 91.8 },
        { id: 2, kode: 'CK', nama_dinas: 'Dinas CK', kepala_dinas: 'Kepala B', total_proyek: 2, total_anggaran: 200000000, realisasi_anggaran: 180000000, proyek_on_track: 2, proyek_terlambat: 0, proyek_selesai: 1, aduan_total: 1, aduan_selesai: 1, rata_rata_rating: 4.8, skor_kinerja: 96.2 },
        { id: 3, kode: 'LH', nama_dinas: 'Dinas LH', kepala_dinas: 'Kepala C', total_proyek: 2, total_anggaran: 200000000, realisasi_anggaran: 100000000, proyek_on_track: 2, proyek_terlambat: 0, proyek_selesai: 0, aduan_total: 0, aduan_selesai: 0, rata_rata_rating: 4.2, skor_kinerja: 88.5 },
        { id: 4, kode: 'KS', nama_dinas: 'Dinas Kes', kepala_dinas: 'Kepala D', total_proyek: 2, total_anggaran: 200000000, realisasi_anggaran: 170000000, proyek_on_track: 2, proyek_terlambat: 0, proyek_selesai: 1, aduan_total: 0, aduan_selesai: 0, rata_rata_rating: 4.6, skor_kinerja: 93.4 },
        { id: 5, kode: 'PD', nama_dinas: 'Dinas Pend', kepala_dinas: 'Kepala E', total_proyek: 2, total_anggaran: 200000000, realisasi_anggaran: 190000000, proyek_on_track: 2, proyek_terlambat: 0, proyek_selesai: 2, aduan_total: 0, aduan_selesai: 0, rata_rata_rating: 4.7, skor_kinerja: 95 },
      ],
      ews_alerts: [],
      sentiment_summary: { total_sampel: 0, positive_pct: 0, neutral_pct: 0, negative_pct: 0, positive_count: 0, neutral_count: 0, negative_count: 0 },
      rekomendasi_kebijakan: [],
    });

    render(
      <PimpinanDashboard
        currentUser={{ id: 1, role: 'pimpinan_instansi', nama: 'Bupati', email: 'test@banyuwangi.go.id' }}
        projects={[]}
        activeSection="kinerja_dinas"
      />
    );

    // Verify table header
    expect(await screen.findByText('Skor / 100')).toBeInTheDocument();

    // Verify decimal scores (e.g. 91,8, 96,2, 88,5, 93,4)
    expect(await screen.findByText('91,8')).toBeInTheDocument();
    expect(screen.getByText('96,2')).toBeInTheDocument();
    expect(screen.getByText('88,5')).toBeInTheDocument();
    expect(screen.getByText('93,4')).toBeInTheDocument();

    // Verify non-decimal / integer score (e.g. 95)
    expect(screen.getByText('95')).toBeInTheDocument();

    // Verify max score scale moved to clean table column header
    expect(screen.getByText('Skor / 100')).toBeInTheDocument();
  });

  it('renders honest empty state when database has 0 projects and never leaks MOCK_DINAS_KINERJA', async () => {
    vi.mocked(apiService.getPimpinanAnalytics).mockResolvedValue({
      total_pagu: 0, realisasi_anggaran: 0, rasio_penyerapan_persen: 0,
      total_aduan: 0, aduan_ditangani: 0, persentase_respon_aduan: 0,
      indeks_kepuasan_masyarakat: 0, total_ulasan: 0,
      opd_matrix: [], ews_alerts: [],
      sentiment_summary: { total_sampel: 0, positive_pct: 0, neutral_pct: 0, negative_pct: 0, positive_count: 0, neutral_count: 0, negative_count: 0 },
      rekomendasi_kebijakan: [],
    });

    render(
      <PimpinanDashboard
        currentUser={{ id: 1, role: 'pimpinan_instansi', nama: 'Bupati', email: 'test@banyuwangi.go.id' }}
        projects={[]}
        activeSection="kinerja_dinas"
      />
    );

    expect(await screen.findByText(/Belum ada data proyek OPD di database/i)).toBeInTheDocument();
  });

  it('renders "Lead Time Advantage" early-warning metrics panel correctly', async () => {
    vi.mocked(apiService.getRingkasanStats).mockResolvedValue({
      total_proyek: 10,
      total_anggaran: 1000000000,
      rasio_penyerapan_persen: 50,
      total_warga_terdaftar: 50,
      total_dinas_terlibat: 5,
      total_aduan: 2,
    } as any);

    vi.mocked(apiService.getLeadTimeAdvantage).mockResolvedValue({
      avg_lead_time_hari: 18.5,
      label_hari_peringatan_dini: '18.5 Hari Peringatan Dini',
      total_unique_warga_terjangkau: 125,
      tingkat_akurasi_jadwal_hari: 2.1,
      akurasi_status: 'Optimal (+2.1 Hari)',
      total_notifikasi_terkirim: 340,
      breakdown_target_type: {
        radius: 120,
        subscription: 80,
        route_overlap: 140,
      },
      breakdown_priority: {
        normal: 200,
        tinggi: 140,
      },
      tren_lead_time_per_bulan: [
        { bulan: 'Jan 2026', avg_lead_time_hari: 15.0, jumlah_proyek: 4 },
        { bulan: 'Feb 2026', avg_lead_time_hari: 21.0, jumlah_proyek: 6 },
      ],
      warga_terjangkau_per_proyek: [
        {
          proyek_id: 1,
          nama_proyek: 'Pelebaran Jalan Babat',
          unique_warga: 85,
        },
      ],
    });

    render(
      <PimpinanDashboard
        currentUser={{ id: 1, role: 'pimpinan_instansi', nama: 'Bupati', email: 'test@lamongan.go.id' }}
        projects={[]}
        activeSection="lead_time"
      />
    );

    expect(await screen.findByText('Lead time peringatan dini')).toBeInTheDocument();
    expect(screen.getByText('18,5 hari')).toBeInTheDocument();
    expect(screen.getByText('Optimal, dibanding target SiRUP')).toBeInTheDocument();
    expect(screen.getAllByText('140').length).toBeGreaterThan(0);
  });

  it('derives OPD table, EWS warnings, regional recommendations, and AI sentiment dynamically from live data', async () => {
    const liveProjects = [
      {
        id: 1,
        nama_proyek: 'Rehabilitasi Jembatan Dinamis',
        kategori: 'jalan' as const,
        deskripsi: 'Uji dinamis',
        latitude: -7.11,
        longitude: 112.41,
        wilayah_id: 23,
        dinas_id: 1,
        anggaran: 4000000000,
        status: 'ditangguhkan' as const,
        progres_persen: 25,
        nama_dinas: 'Dinas PU Bina Marga Dinamis',
        nama_wilayah: 'Kecamatan Tikung',
        estimasi_selesai: '2026-12-31',
        rata_rata_rating: 4.2,
      },
      {
        id: 2,
        nama_proyek: 'Taman Kota Dinamis',
        kategori: 'taman' as const,
        deskripsi: 'Uji taman',
        latitude: -7.12,
        longitude: 112.42,
        wilayah_id: 18,
        dinas_id: 2,
        anggaran: 2000000000,
        status: 'selesai' as const,
        progres_persen: 100,
        nama_dinas: 'Dinas Lingkungan Hidup Dinamis',
        nama_wilayah: 'Kecamatan Sukodadi',
        estimasi_selesai: '2026-06-01',
        rata_rata_rating: 4.9,
      },
    ];

    vi.mocked(apiService.getRingkasanStats).mockResolvedValue({
      total_proyek: 2,
      status_proyek: { berjalan: 0, selesai: 1, tertunda: 1, dalam_peninjauan_ulang: 0 },
      total_anggaran: 6000000000,
      estimasi_penyerapan_anggaran: 3000000000,
      rasio_penyerapan_persen: 50,
      rata_rata_progres: 62.5,
    } as any);

    vi.mocked(apiService.getWilayahStats).mockResolvedValue([
      {
        wilayah_id: 23,
        nama_wilayah: 'Kecamatan Tikung',
        total_proyek: 1,
        total_anggaran: 4000000000,
        estimasi_penyerapan_anggaran: 1000000000,
        rata_rata_progres: 25,
        jumlah_berjalan: 0,
        jumlah_selesai: 0,
        jumlah_tertunda: 1,
        jumlah_dalam_peninjauan_ulang: 0,
        status_proyek: { berjalan: 0, selesai: 0, tertunda: 1, dalam_peninjauan_ulang: 0 },
      },
      {
        wilayah_id: 18,
        nama_wilayah: 'Kecamatan Sukodadi',
        total_proyek: 1,
        total_anggaran: 2000000000,
        estimasi_penyerapan_anggaran: 2000000000,
        rata_rata_progres: 100,
        jumlah_berjalan: 0,
        jumlah_selesai: 1,
        jumlah_tertunda: 0,
        jumlah_dalam_peninjauan_ulang: 0,
        status_proyek: { berjalan: 0, selesai: 1, tertunda: 0, dalam_peninjauan_ulang: 0 },
      },
    ]);

    vi.mocked(apiService.getAllReports).mockResolvedValue([
      { id: 11, proyek_id: 1, nama_proyek: 'Rehabilitasi Jembatan Dinamis', user_id: 2, nama_pelapor: 'Warga', email_pelapor: 'w@test.id', judul: 'Macet', isi_laporan: 'Perlu rambu', kategori_aduan: 'Teknis', status: 'menunggu', tanggal_lapor: '2026-12-01' },
      { id: 12, proyek_id: 2, nama_proyek: 'Taman Kota Dinamis', user_id: 3, nama_pelapor: 'Warga 2', email_pelapor: 'w2@test.id', judul: 'Bagus', isi_laporan: 'Sudah rapi', kategori_aduan: 'Apresiasi', status: 'selesai', tanggal_lapor: '2026-12-02' },
    ]);

    vi.mocked(apiService.getAllReviews).mockResolvedValue([
      { id: 21, proyek_id: 2, nama_proyek: 'Taman Kota Dinamis', user_id: 3, nama_warga: 'Warga 2', bintang: 5, komentar: 'Sangat baik', aspek_kualitas: 5, aspek_ketepatan_waktu: 5, aspek_manfaat: 5, tanggal: '2026-12-02' },
    ]);

    const { rerender } = render(
      <PimpinanDashboard
        currentUser={{ id: 1, role: 'aparatur_pemerintah', nama: 'Aparatur', email: 'a@lamongan.go.id' }}
        projects={liveProjects}
        activeSection="kinerja_dinas"
      />
    );

    // Live OPD rows on Ringkasan & Kinerja (Proyek yang perlu perhatian intentionally hidden here)
    expect(await screen.findByText(/Dinas PU Bina Marga Dinamis/i)).toBeInTheDocument();
    expect(screen.getByText('Dinas Lingkungan Hidup Dinamis')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Proyek yang perlu perhatian/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Serapan anggaran, kepatuhan jadwal, dan kepuasan masyarakat pada 2 dinas/i)).toBeInTheDocument();

    // Dynamic AI Sentiment counts + Proyek yang perlu perhatian visible on Evaluasi & Vision AI group
    rerender(
      <PimpinanDashboard
        currentUser={{ id: 1, role: 'aparatur_pemerintah', nama: 'Aparatur', email: 'a@lamongan.go.id' }}
        projects={liveProjects}
        activeSection="sentimen_ai"
      />
    );
    expect(await screen.findByRole('heading', { name: /Rehabilitasi Jembatan Dinamis/i })).toBeInTheDocument();
    expect(await screen.findByText(/Ringkasan AI dari 3 ulasan dan aduan/i)).toBeInTheDocument();
    expect(screen.getByText(/2 dari 3 masukan bernada positif/i)).toBeInTheDocument();
    expect(screen.getByText('67%')).toBeInTheDocument();
    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.queryByText('78.4%')).not.toBeInTheDocument();

    // Dynamic regional recommendations (no hardcoded Deket / Rp 34.5 M)
    rerender(
      <PimpinanDashboard
        currentUser={{ id: 1, role: 'aparatur_pemerintah', nama: 'Aparatur', email: 'a@lamongan.go.id' }}
        projects={liveProjects}
        activeSection="sebaran_wilayah"
      />
    );
    expect(await screen.findByText('Pagu terbesar')).toBeInTheDocument();
    expect(screen.getByText('Prioritas pengawasan')).toBeInTheDocument();
    expect(screen.getByText('Progres tertinggi')).toBeInTheDocument();
    expect(screen.getAllByText('Tikung').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sukodadi').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Rp\s?4[.,]00?\s?M/i).length).toBeGreaterThan(0);
  });
});
