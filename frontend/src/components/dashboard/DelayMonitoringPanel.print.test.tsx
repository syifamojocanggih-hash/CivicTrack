import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DelayMonitoringPanel } from './DelayMonitoringPanel';
import { apiService } from '../../services/api';
import type { ProyekItem, RaporProyekData, SuratTeguranData } from '../../types';

vi.mock('../../services/api', () => ({
  apiService: {
    getKeterlambatanStats: vi.fn(),
    getEscalations: vi.fn(),
    getScheduleRevisions: vi.fn(),
    getProjectDetail: vi.fn(),
    updateStageSchedule: vi.fn(),
    createEscalation: vi.fn(),
    verifyReport: vi.fn(),
    getSuratTeguran: vi.fn(),
    getRaporEvaluasi: vi.fn(),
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
  kontraktor_pelaksana: 'PT Kontraktor Maju',
  status_keterlambatan: 'terlambat',
  progres_rencana: 60,
  selisih_progres: 35,
  hari_terlambat: 10,
};

const suratData: SuratTeguranData = {
  mode: 'surat_teguran',
  instansi: {
    pemerintah: 'Pemerintah Kabupaten Lamongan',
    opd: 'Dinas PU Bina Marga',
    wilayah: 'Kabupaten Lamongan, Provinsi Jawa Timur',
  },
  nomor_surat: '900/0001/TEG/2026',
  tanggal_surat: '2026-12-21',
  tempat_terbit: 'Lamongan',
  proyek: {
    id: 1,
    kode_proyek: 'PRJ-001',
    nama_proyek: 'Peningkatan Jalan Poros',
    kategori: 'jalan',
    lokasi: { kecamatan: 'Lamongan', desa: '-', latitude: -7.12, longitude: 112.41 },
    anggaran: 1000000000,
    sumber_dana: 'DAK',
    nomor_kontrak_lpse: '001/SPK',
    tanggal_mulai: '2026-01-01',
    estimasi_selesai: '2026-06-01',
    progres_persen: 25,
  },
  kontraktor: {
    nama: 'PT Kontraktor Maju',
    ppk: '-',
    konsultan_pengawas: '-',
    kepala_mandor: '-',
    nomor_kontrak: '001/SPK',
  },
  eskalasi: {
    id: 42,
    tanggal: '2026-12-21',
    jenis: 'teguran_tertulis',
    status: 'terkirim',
    tenggat_respon: '2026-12-24',
    catatan: 'Mohon percepat pekerjaan.',
    respon_kontraktor: null,
    tanggal_respon: null,
    nama_pembuat: 'Admin PU',
  },
  ringkasan_deviasi: {
    tanggal_evaluasi: '2026-12-21',
    progres_aktual: 25,
    progres_rencana: 60,
    selisih_progres: 35,
    hari_terlambat: 10,
    status_keterlambatan: 'terlambat',
    status_label: 'Terlambat',
    catatan_aturan: 'Otomatis.',
  },
  dasar_teguran: ['Progres fisik aktual 25,00% lebih rendah dari rencana 60,00%.'],
  instruksi_tindak_lanjut: ['Memberikan tanggapan tertulis.'],
  batas_waktu: '2026-12-24',
  batas_waktu_label: 'Paling lambat 2026-12-24',
  tanda_tangan: {
    tempat: 'Lamongan',
    tanggal: '2026-12-21',
    jabatan: 'Kepala Dinas PU Bina Marga',
    nama: 'Admin PU',
    nip: '-',
    peran_penerbit: 'Admin Dinas/OPD',
  },
  diterbitkan_oleh: { nama: 'Admin PU', peran: 'Admin Dinas/OPD' },
};

const raporData: RaporProyekData = {
  mode: 'rapor_evaluasi',
  instansi: suratData.instansi,
  proyek: {
    id: 1,
    kode_proyek: 'PRJ-001',
    nama_proyek: 'Peningkatan Jalan Poros',
    kategori: 'jalan',
    status: 'berjalan',
    deskripsi: 'Peningkatan jalan poros kecamatan.',
    lokasi: { kecamatan: 'Lamongan', desa: '-', latitude: -7.12, longitude: 112.41 },
    kontraktor_pelaksana: 'PT Kontraktor Maju',
    pejabat_pembuat_komitmen: '-',
    konsultan_pengawas: '-',
    kepala_mandor: '-',
    nomor_kontrak_lpse: '001/SPK',
    sumber_dana: 'DAK',
    anggaran: 1000000000,
    tanggal_mulai: '2026-01-01',
    estimasi_selesai: '2026-06-01',
    tanggal_kontrak_terbit: null,
    tanggal_mulai_rencana: '2026-01-01',
    progres_persen: 25,
  },
  anggaran: { pagu: 1000000000, sumber_dana: 'DAK', nomor_kontrak_lpse: '001/SPK' },
  progres: suratData.ringkasan_deviasi,
  tahapan: [],
  eskalasi: [suratData.eskalasi],
  aduan_warga: [],
  ringkasan_aduan: { total: 0, belum_selesai: 0, per_status: {} },
  kesimpulan_tindak_lanjut: ['Progres aktual 25,00% dibandingkan rencana 60,00% (Terlambat).'],
  dicetak_pada: '2026-12-21T12:00:00+07:00',
  dicetak_oleh: { nama: 'Admin PU', peran: 'Admin Dinas/OPD' },
};

describe('DelayMonitoringPanel - cetak dokumen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiService.getKeterlambatanStats).mockResolvedValue({
      per_status: { tepat_waktu: 0, berisiko: 0, terlambat: 1, selesai: 0, data_jadwal_belum_lengkap: 0 },
      per_dinas: [],
      per_kecamatan: [],
    });
    vi.mocked(apiService.getEscalations).mockResolvedValue([
      {
        id: 42,
        proyek_id: 1,
        nama_proyek: 'Peningkatan Jalan Poros',
        kontraktor_pelaksana: 'PT Kontraktor Maju',
        dibuat_oleh: 1,
        nama_pembuat: 'Admin PU',
        tanggal: '2026-12-21',
        jenis: 'teguran_tertulis',
        catatan: 'Mohon percepat pekerjaan.',
        status: 'terkirim',
        created_at: '2026-12-21T10:00:00',
        updated_at: '2026-12-21T10:00:00',
      },
      {
        id: 43,
        proyek_id: 1,
        nama_proyek: 'Peningkatan Jalan Poros',
        kontraktor_pelaksana: 'PT Kontraktor Maju',
        dibuat_oleh: 1,
        nama_pembuat: 'Admin PU',
        tanggal: '2026-12-20',
        jenis: 'teguran_lisan',
        catatan: 'Peringatan lisan.',
        status: 'terkirim',
        created_at: '2026-12-20T10:00:00',
        updated_at: '2026-12-20T10:00:00',
      },
    ]);
    vi.mocked(apiService.getScheduleRevisions).mockResolvedValue([]);
    vi.mocked(apiService.getProjectDetail).mockResolvedValue({ ...sampleProject, tahapan_list: [] } as any);
    vi.mocked(apiService.getSuratTeguran).mockResolvedValue(suratData);
    vi.mocked(apiService.getRaporEvaluasi).mockResolvedValue(raporData);
  });

  it('mencetak Surat Teguran hanya dari eskalasi teguran_tertulis', async () => {
    const user = userEvent.setup();
    render(<DelayMonitoringPanel mode="dinas" projects={[sampleProject]} />);

    await user.click(screen.getByRole('button', { name: /Buka Panel Eskalasi & Revisi/i }));
    const printButtons = await screen.findAllByRole('button', { name: /Cetak Surat Teguran/i });
    expect(printButtons).toHaveLength(1);
    await user.click(printButtons[0]);

    await waitFor(() => {
      expect(apiService.getSuratTeguran).toHaveBeenCalledWith(42);
      expect(screen.getByText(/Pratinjau Surat Teguran Resmi Kontraktor #42/)).toBeInTheDocument();
      expect(screen.getAllByText(/Surat Teguran Resmi Kontraktor/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Kepala Dinas PU Bina Marga').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('mencetak Rapor Evaluasi Proyek untuk proyek terpilih', async () => {
    const user = userEvent.setup();
    render(<DelayMonitoringPanel mode="dinas" projects={[sampleProject]} />);

    const printButtons = await screen.findAllByRole('button', { name: /^Cetak Rapor$/i });
    await user.click(printButtons[0]);

    await waitFor(() => {
      expect(apiService.getRaporEvaluasi).toHaveBeenCalledWith(1);
      expect(screen.getByText(/Pratinjau Rapor Evaluasi Proyek: Peningkatan Jalan Poros/)).toBeInTheDocument();
      expect(screen.getByText(/Kesimpulan dan Tindak Lanjut/i)).toBeInTheDocument();
      expect(screen.getByText('PT Kontraktor Maju')).toBeInTheDocument();
    });
  });
});
