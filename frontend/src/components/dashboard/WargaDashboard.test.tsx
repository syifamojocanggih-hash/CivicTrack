import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WargaDashboard } from './WargaDashboard';
import { apiService } from '../../services/api';
import type { ProyekItem } from '../../types';

vi.mock('../../services/api', () => ({
  apiService: {
    getEvaluations: vi.fn(),
    submitLaporan: vi.fn(),
    submitRating: vi.fn(),
    getAllReviews: vi.fn(),
    getProjectDetail: vi.fn(),
    getSavedRoutes: vi.fn().mockResolvedValue([]),
    saveRoute: vi.fn().mockResolvedValue({ id: 1 }),
    deleteSavedRoute: vi.fn().mockResolvedValue({ success: true }),
    getNotifications: vi.fn().mockResolvedValue([]),
    markNotificationRead: vi.fn().mockResolvedValue({}),
    markAllNotificationsRead: vi.fn().mockResolvedValue({}),
    getSubscribedProjectIds: vi.fn().mockResolvedValue([]),
    getAllReports: vi.fn().mockResolvedValue([]),
    generateProjectAIRoutes: vi.fn().mockResolvedValue([
      {
        id: 1,
        proyek_id: 1,
        nama_rute: 'Via Jl. Panglima Sudirman -> Jl. Veteran',
        prioritas: 'utama',
        estimasi_jarak_km: 3.1,
        estimasi_waktu_menit: 8,
        alasan_rekomendasi: 'Menghindari area konstruksi dengan jalur arteri utama.',
        koordinat_rute: [[-7.11, 112.41], [-7.12, 112.42]],
      },
      {
        id: 2,
        proyek_id: 1,
        nama_rute: 'Via Jl. Basuki Rahmat -> Jl. Sunan Drajat',
        prioritas: 'kedua',
        estimasi_jarak_km: 4.0,
        estimasi_waktu_menit: 11,
        alasan_rekomendasi: 'Jalur alternatif sekunder lancar.',
        koordinat_rute: [[-7.11, 112.41], [-7.13, 112.43]],
      },
      {
        id: 3,
        proyek_id: 1,
        nama_rute: 'Rute Khusus Lingkungan Gang Mawar',
        prioritas: 'tambahan',
        estimasi_jarak_km: 2.4,
        estimasi_waktu_menit: 6,
        alasan_rekomendasi: 'Khusus kendaraan roda dua.',
        koordinat_rute: [[-7.11, 112.41], [-7.115, 112.415]],
      },
    ]),
  },
}));

const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

describe('WargaDashboard', () => {
  const mockUser = {
    id: 10,
    role: 'warga' as const,
    nama: 'mione',
    email: 'mione@gmail.com',
  };

  const mockProjects: ProyekItem[] = [
    {
      id: 99,
      nama_proyek: 'Pelebaran Jalan Soekarno Hatta',
      deskripsi: 'Proyek pelebaran jalan utama',
      wilayah_id: 23,
      status: 'berjalan',
      kategori: 'jalan',
      anggaran: 5000000000,
      latitude: -7.118,
      longitude: 112.416,
      progres_persen: 45,
    },
    {
      id: 100,
      nama_proyek: 'Normalisasi Drainase Jl. Babat',
      deskripsi: 'Proyek normalisasi saluran air',
      wilayah_id: 23,
      status: 'selesai',
      kategori: 'drainase',
      anggaran: 2500000000,
      latitude: -7.12,
      longitude: 112.42,
      progres_persen: 100,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(apiService.getEvaluations).mockResolvedValue([]);
    vi.mocked(apiService.getSubscribedProjectIds).mockResolvedValue([]);
    vi.mocked(apiService.getAllReports).mockResolvedValue([]);
    vi.mocked(apiService.submitLaporan).mockResolvedValue({ id: 99 } as any);
    vi.mocked(apiService.submitRating).mockImplementation(async (id, data, meta) => {
      const res = {
        id: 999,
        proyek_id: id,
        user_id: 10,
        skor: data.skor,
        bintang: data.skor,
        komentar: data.komentar,
        created_at: new Date().toISOString(),
        nama_user: meta?.nama_warga || 'mione',
        nama_warga: meta?.nama_warga || 'mione',
        nama_proyek: meta?.nama_proyek || 'Proyek Selesai',
        aspek_kualitas: meta?.aspek_kualitas || 5,
        aspek_ketepatan_waktu: meta?.aspek_ketepatan_waktu || 5,
        aspek_manfaat: meta?.aspek_manfaat || 5,
        tanggal: new Date().toISOString().split('T')[0],
      };
      const saved = localStorage.getItem('civictrack_submitted_ratings');
      const list = saved ? JSON.parse(saved) : [];
      localStorage.setItem('civictrack_submitted_ratings', JSON.stringify([res, ...list]));
      return res as any;
    });
    vi.mocked(apiService.getAllReviews).mockImplementation(async () => {
      const saved = localStorage.getItem('civictrack_submitted_ratings');
      return saved ? JSON.parse(saved) : [];
    });
    vi.mocked(apiService.getProjectDetail).mockResolvedValue({ id: 100 } as any);
  });

  it('renders hero banner with greeting and "+ Buat Laporan / Masukan Baru" button', () => {
    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
      />
    );

    expect(screen.getByText(/Selamat Datang, mione!/i)).toBeInTheDocument();
    const reportBtn = screen.getByRole('button', { name: /Buat Laporan \/ Masukan Baru/i });
    expect(reportBtn).toBeInTheDocument();
  });

  it('opens responsive modal when "+ Buat Laporan / Masukan Baru" is clicked and can be closed via X button', async () => {
    const user = userEvent.setup();
    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
      />
    );

    // Modal should not be open initially
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Click "+ Buat Laporan / Masukan Baru"
    const reportBtn = screen.getByRole('button', { name: /Buat Laporan \/ Masukan Baru/i });
    await user.click(reportBtn);

    // Modal is now open
    const modal = screen.getByRole('dialog');
    expect(modal).toBeInTheDocument();
    expect(screen.getByText('Kirim Laporan / Tanggapan Warga')).toBeInTheDocument();

    // Close via X button
    const closeBtn = screen.getByRole('button', { name: /Tutup Modal/i });
    await user.click(closeBtn);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes modal when Batal button or Escape key is pressed', async () => {
    const user = userEvent.setup();
    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
      />
    );

    // Open modal
    const reportBtn = screen.getByRole('button', { name: /Buat Laporan \/ Masukan Baru/i });
    await user.click(reportBtn);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Close via Batal button
    const cancelBtn = screen.getByRole('button', { name: /Batal/i });
    await user.click(cancelBtn);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Reopen modal and test Escape key
    await user.click(reportBtn);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('submits a new report via form inputs and calls apiService.submitLaporan', async () => {
    const user = userEvent.setup();
    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
      />
    );

    // Open modal
    const reportBtn = screen.getByRole('button', { name: /Buat Laporan \/ Masukan Baru/i });
    await user.click(reportBtn);

    // Fill form
    const titleInput = screen.getByPlaceholderText(/Rambu keselamatan malam hari perlu ditambah/i);
    const descInput = screen.getByPlaceholderText(/Jelaskan secara runtut kejadian/i);

    await user.type(titleInput, 'Lampu penerangan mati di sekitar lokasi');
    await user.type(descInput, 'Mohon agar dipasang lampu penerangan tambahan karena sangat gelap saat malam hari.');

    const submitBtn = screen.getByRole('button', { name: /Kirim Laporan Sekarang/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(apiService.submitLaporan).toHaveBeenCalled();
    });

    // Modal closes after submit
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('renders Rute Alternatif AI button on all subscribed projects and syncs live subscription events', async () => {
    vi.mocked(apiService.getSubscribedProjectIds).mockResolvedValueOnce([99, 100]);
    const handleOpenAIRoute = vi.fn();
    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={handleOpenAIRoute}
        activeSection="langganan"
      />
    );

    // Dynamically reflects the 2 subscribed projects from apiService.getSubscribedProjectIds
    const routeButtons = await screen.findAllByTitle('Rute Alternatif AI');
    expect(routeButtons.length).toBe(2);

    // Click the second route button
    fireEvent.click(routeButtons[1]);
    expect(handleOpenAIRoute).toHaveBeenCalled();

    // Unsubscribing updates live via civictrack_subscription_updated event (no static mock list)
    vi.mocked(apiService.getSubscribedProjectIds).mockResolvedValueOnce([]);
    fireEvent(window, new CustomEvent('civictrack_subscription_updated', { detail: { proyek_id: 99, is_subscribed: false } }));
    expect(await screen.findByText(/Total 0 Proyek Aktif/i)).toBeInTheDocument();
  });

  it('synchronizes rating parameter detail sliders and overall stars in real time', async () => {
    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
        activeSection="rating"
      />
    );

    // Initial state: 5.0 / 5.0 and Sangat Memuaskan
    expect(screen.getByText('5.0')).toBeInTheDocument();
    expect(screen.getByText('Sangat Memuaskan')).toBeInTheDocument();

    // Find step button '1' for "Mutu & Kerapian Fisik" and click it
    const step1KualitasBtn = screen.getByTitle('Pilih nilai 1 untuk Mutu & Kerapian Fisik');
    fireEvent.click(step1KualitasBtn);

    // Average becomes (1 + 5 + 5) / 3 = 3.66... => 3.7 / 5.0
    // Descriptor becomes 'Baik & Memuaskan'
    expect(screen.getByText('3.7')).toBeInTheDocument();
    expect(screen.getByText('Baik & Memuaskan')).toBeInTheDocument();

    // Click overall star button for 2 stars
    const star2Btn = screen.getByTitle(/Beri rating 2 bintang/i);
    fireEvent.click(star2Btn);

    // All parameters synchronize to 2 => average 2.0 / 5.0, Kurang Memuaskan
    expect(screen.getByText('2.0')).toBeInTheDocument();
    expect(screen.getByText('Kurang Memuaskan')).toBeInTheDocument();
    expect(screen.getAllByText('2 / 5').length).toBeGreaterThanOrEqual(3);
  });

  it('persists newly submitted rating reviews so they remain visible after page refresh', async () => {
    localStorage.clear();
    const user = userEvent.setup();

    const { unmount } = render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
        activeSection="rating"
      />
    );

    // Type a review comment
    const commentInput = screen.getByPlaceholderText(/Bagikan pengalaman atau dampak positif/i);
    await user.type(commentInput, 'Mantap sekali pengerjaannya sangat rapi!');

    // Submit review
    const submitRatingBtn = screen.getByRole('button', { name: /Kirim Penilaian Kepuasan/i });
    await user.click(submitRatingBtn);

    // The review should be displayed immediately
    expect(await screen.findByText(/"Mantap sekali pengerjaannya sangat rapi!"/i)).toBeInTheDocument();

    // Verify localStorage has persisted the rating
    const saved = localStorage.getItem('civictrack_submitted_ratings');
    expect(saved).not.toBeNull();
    expect(saved).toContain('Mantap sekali pengerjaannya sangat rapi!');

    // Simulate page refresh: unmount and remount component
    unmount();

    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
        activeSection="rating"
      />
    );

    // After refresh / remount, the persisted review MUST still be present
    expect(screen.getByText(/"Mantap sekali pengerjaannya sangat rapi!"/i)).toBeInTheDocument();

    // And since the citizen has already rated this project, the top box shows "Anda Sudah Memberikan Penilaian untuk Proyek Ini" with "Edit Ulasan"
    expect(screen.getByText(/Anda Sudah Memberikan Penilaian untuk Proyek Ini/i)).toBeInTheDocument();
    const editReviewBtn = screen.getByRole('button', { name: /Edit Ulasan/i });
    expect(editReviewBtn).toBeInTheDocument();

    // Clicking "Edit Ulasan" allows the citizen to update their review
    await user.click(editReviewBtn);
    expect(screen.getByText(/Mode Edit Ulasan/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Simpan Pembaruan Ulasan/i })).toBeInTheDocument();
  });

  it('renders rute tab empty initially with prompt and no dummy cards, then generates real Lamongan recommendations upon text input', async () => {
    const user = userEvent.setup();
    const handleOpenAIRoute = vi.fn();

    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={handleOpenAIRoute}
        activeSection="rute"
      />
    );

    // Initial state MUST be empty (no Malang dummy cards)
    expect(screen.getByText(/Belum Ada Rekomendasi Rute yang Diproses/i)).toBeInTheDocument();
    expect(screen.queryByText(/Via Jl. Borobudur/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Via Simpang Cengger Ayam/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Via Gang Jati Murni/i)).not.toBeInTheDocument();

    // Type route query
    const textarea = screen.getByPlaceholderText(/Contoh: Saya mau berangkat dari Alun-Alun Lamongan/i);
    await user.type(textarea, 'Dari Alun-Alun Lamongan ke Deket naik mobil');

    // Submit consultation
    const submitBtn = screen.getByRole('button', { name: /Dapatkan Rekomendasi Rute AI/i });
    await user.click(submitBtn);

    // After analysis finishes, Masukan AI and 3 real Lamongan routes MUST be displayed
    expect(await screen.findByText(/Masukan & Analisis Lapangan AI/i)).toBeInTheDocument();
    expect(screen.getByText(/3 Rekomendasi Jalur Pengalihan Resmi/i)).toBeInTheDocument();

    // Verify Lamongan routes (NOT Malang!)
    expect(screen.getByText(/Via Jl. Panglima Sudirman/i)).toBeInTheDocument();
    expect(screen.getByText(/Rute Utama \(Prioritas 1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Rute Kedua \(Prioritas 2\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Rute Khusus Lingkungan/i).length).toBeGreaterThanOrEqual(1);

    // Test clicking full interactive map simulation button
    const mapSimBtn = screen.getByRole('button', { name: /Buka Simulasi Peta Interaktif Lengkap/i });
    await user.click(mapSimBtn);
    expect(handleOpenAIRoute).toHaveBeenCalledTimes(1);
  });

  it('resets route recommendations back to empty state when reset button is clicked', async () => {
    const user = userEvent.setup();

    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
        activeSection="rute"
      />
    );

    // Click quick suggestion chip
    const quickChip = screen.getByRole('button', { name: /Alun-Alun ➔ Deket/i });
    await user.click(quickChip);

    // Wait for result
    expect(await screen.findByText(/Masukan & Analisis Lapangan AI/i)).toBeInTheDocument();

    // Click Reset
    const resetBtn = screen.getByRole('button', { name: /Reset/i });
    await user.click(resetBtn);

    // Should return to empty state
    expect(screen.getByText(/Belum Ada Rekomendasi Rute yang Diproses/i)).toBeInTheDocument();
  });

  it('filters and sorts citizen reports using the sorting dropdown (terbaru, terlama, terbanyak)', async () => {
    const user = userEvent.setup();

    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
        activeSection="laporan"
      />
    );

    // Verify sort select exists
    const sortSelect = screen.getByRole('combobox', { name: /Urutkan Riwayat Laporan/i });
    expect(sortSelect).toBeInTheDocument();
    expect(sortSelect).toHaveValue('terbaru');

    // Change to 'terlama'
    await user.selectOptions(sortSelect, 'terlama');
    expect(sortSelect).toHaveValue('terlama');

    // Change to 'terbanyak'
    await user.selectOptions(sortSelect, 'terbanyak');
    expect(sortSelect).toHaveValue('terbanyak');
  });

  it('excludes reports, ratings, and evaluations owned by other users', async () => {
    vi.mocked(apiService.getAllReports).mockResolvedValue([
      {
        id: 101,
        proyek_id: 1,
        nama_proyek: 'Proyek A',
        user_id: 999,
        nama_pelapor: 'Orang Lain',
        email_pelapor: 'lain@civictrack.demo',
        judul: 'Aduan Orang Lain',
        isi_laporan: 'Bukan milik user aktif',
        kategori_aduan: 'Pengaduan Teknis Lapangan',
        status: 'menunggu',
        tanggal_lapor: '2026-12-22',
      },
    ]);
    vi.mocked(apiService.getAllReviews).mockResolvedValue([
      {
        id: 201,
        proyek_id: 1,
        nama_proyek: 'Proyek A',
        user_id: 999,
        nama_warga: 'Orang Lain',
        bintang: 5,
        komentar: 'Review orang lain',
        aspek_kualitas: 5,
        aspek_ketepatan_waktu: 5,
        aspek_manfaat: 5,
        tanggal: '2026-12-22',
      },
    ]);
    vi.mocked(apiService.getEvaluations).mockResolvedValue([
      {
        id: 301,
        proyek_id: 1,
        nama_proyek: 'Proyek A',
        user_id: 999,
        kategori_masalah: 'Retak',
        deskripsi: 'Evaluasi orang lain',
        lokasi_titik: 'KM 1',
        skor_urgensi_ai: 4,
        ringkasan_analisis_ai: 'Perlu cek',
        status: 'menunggu_verifikasi',
        created_at: '2026-12-22T00:00:00Z',
      } as any,
    ]);

    render(
      <WargaDashboard
        currentUser={mockUser}
        projects={mockProjects}
        onOpenProjectDetail={() => {}}
        onOpenAIRoute={() => {}}
        activeSection="overview"
      />
    );

    await screen.findByText(/Laporan terkirim/i);
    expect(screen.queryByText('Aduan Orang Lain')).not.toBeInTheDocument();
    // All 4 overview counters (Proyek Diikuti, Laporan Terkirim, Rating Diberikan, Evaluasi Cacat Fisik) should be 0
    const zeroCounters = screen.getAllByText('0');
    expect(zeroCounters.length).toBeGreaterThanOrEqual(4);
  });
});
