import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SuratTeguranDocument } from './SuratTeguranDocument';
import { RaporEvaluasiDocument } from './RaporEvaluasiDocument';
import type { RaporProyekData, SuratTeguranData } from '../../types';

const instansi = {
  pemerintah: 'Pemerintah Kabupaten Lamongan',
  opd: 'Dinas PU Bina Marga',
  wilayah: 'Kabupaten Lamongan, Provinsi Jawa Timur',
};

const ringkasan = {
  tanggal_evaluasi: '2026-12-21',
  progres_aktual: 30,
  progres_rencana: 50,
  selisih_progres: 20,
  hari_terlambat: 0,
  status_keterlambatan: 'terlambat',
  status_label: 'Terlambat',
  catatan_aturan: 'Status dihitung otomatis dari jadwal rencana vs progres aktual.',
};

const suratData: SuratTeguranData = {
  mode: 'surat_teguran',
  instansi,
  nomor_surat: '900/0007/TEG/2026',
  tanggal_surat: '2026-12-21',
  tempat_terbit: 'Lamongan',
  proyek: {
    id: 1,
    kode_proyek: 'LMG-001',
    nama_proyek: 'Rekonstruksi Jalan Poros Lamongan',
    kategori: 'jalan',
    lokasi: { kecamatan: 'Kecamatan Lamongan', desa: 'Kelurahan Sidoharjo', latitude: -7.118, longitude: 112.416 },
    anggaran: 7500000000,
    sumber_dana: 'DAK Fisik',
    nomor_kontrak_lpse: '602/SPK/2026',
    tanggal_mulai: '2026-11-21',
    estimasi_selesai: '2027-01-20',
    progres_persen: 30,
  },
  kontraktor: {
    nama: 'PT Kontraktor Maju',
    ppk: '-',
    konsultan_pengawas: 'CV Konsultan Pengawas',
    kepala_mandor: '-',
    nomor_kontrak: '602/SPK/2026',
  },
  eskalasi: {
    id: 7,
    tanggal: '2026-12-21',
    jenis: 'teguran_tertulis',
    status: 'terkirim',
    tenggat_respon: '2026-12-24',
    catatan: 'Mohon percepat pekerjaan badan jalan.',
    respon_kontraktor: null,
    tanggal_respon: null,
    nama_pembuat: 'Admin Bina Marga',
  },
  ringkasan_deviasi: ringkasan,
  dasar_teguran: [
    'Progres fisik aktual 30,00% lebih rendah dari rencana 50,00% (selisih 20,00 poin).',
    'Catatan eskalasi: Mohon percepat pekerjaan badan jalan.',
  ],
  instruksi_tindak_lanjut: [
    'Memberikan tanggapan tertulis kepada Dinas PU Bina Marga.',
    'Menyusun rencana percepatan pekerjaan.',
  ],
  batas_waktu: '2026-12-24',
  batas_waktu_label: 'Paling lambat 2026-12-24',
  tanda_tangan: {
    tempat: 'Lamongan',
    tanggal: '2026-12-21',
    jabatan: 'Kepala Dinas PU Bina Marga',
    nama: 'Admin Bina Marga',
    nip: '-',
    peran_penerbit: 'Admin Dinas/OPD',
  },
  diterbitkan_oleh: { nama: 'Admin Bina Marga', peran: 'Admin Dinas/OPD' },
};

const raporData: RaporProyekData = {
  mode: 'rapor_evaluasi',
  instansi,
  proyek: {
    id: 1,
    kode_proyek: 'LMG-001',
    nama_proyek: 'Rekonstruksi Jalan Poros Lamongan',
    kategori: 'jalan',
    status: 'berjalan',
    deskripsi: 'Peningkatan struktur jalan poros kabupaten.',
    lokasi: { kecamatan: 'Kecamatan Lamongan', desa: 'Kelurahan Sidoharjo', latitude: -7.118, longitude: 112.416 },
    kontraktor_pelaksana: 'PT Kontraktor Maju',
    pejabat_pembuat_komitmen: '-',
    konsultan_pengawas: 'CV Konsultan Pengawas',
    kepala_mandor: '-',
    nomor_kontrak_lpse: '602/SPK/2026',
    sumber_dana: 'DAK Fisik',
    anggaran: 7500000000,
    tanggal_mulai: '2026-11-21',
    estimasi_selesai: '2027-01-20',
    tanggal_kontrak_terbit: null,
    tanggal_mulai_rencana: '2026-11-21',
    progres_persen: 30,
  },
  anggaran: { pagu: 7500000000, sumber_dana: 'DAK Fisik', nomor_kontrak_lpse: '602/SPK/2026' },
  progres: ringkasan,
  tahapan: [
    {
      id: 11,
      nama_tahap: 'Perkerasan Beton Badan Jalan',
      bobot_persen: 100,
      progres_persen: 30,
      progres_rencana: 50,
      selisih_progres: -20,
      status_deviasi: 'terlambat',
      status_deviasi_label: 'Terlambat (20.0 poin)',
      tanggal_rencana_mulai: '2026-12-01',
      tanggal_rencana_selesai: '2027-01-10',
      tanggal_realisasi_mulai: '2026-12-02',
      tanggal_realisasi_selesai: null,
      catatan: '-',
    },
  ],
  eskalasi: [
    {
      id: 7,
      tanggal: '2026-12-21',
      jenis: 'teguran_tertulis',
      status: 'terkirim',
      tenggat_respon: '2026-12-24',
      catatan: 'Mohon percepat pekerjaan badan jalan.',
      respon_kontraktor: null,
      tanggal_respon: null,
      nama_pembuat: 'Admin Bina Marga',
    },
  ],
  aduan_warga: [
    {
      id: 21,
      tanggal: '2026-12-20T10:00:00',
      kategori: 'keterlambatan',
      isi_laporan: 'Alat berat tidak terlihat beroperasi.',
      status_tindak_lanjut: 'baru',
      tanggapan_dinas: null,
    },
  ],
  ringkasan_aduan: { total: 1, belum_selesai: 1, per_status: { baru: 1 } },
  kesimpulan_tindak_lanjut: [
    'Progres aktual 30,00% dibandingkan rencana 50,00% (Terlambat); diperlukan percepatan pekerjaan.',
    'Terdapat 1 surat teguran tertulis yang telah diterbitkan kepada kontraktor pelaksana.',
  ],
  dicetak_pada: '2026-12-21T12:00:00+07:00',
  dicetak_oleh: { nama: 'Admin Bina Marga', peran: 'Admin Dinas/OPD' },
};

describe('SuratTeguranDocument', () => {
  it('menampilkan kop, nomor surat, identitas proyek/kontraktor, deviasi, instruksi, dan tanda tangan', () => {
    render(<SuratTeguranDocument data={suratData} />);

    expect(screen.getByText('Pemerintah Kabupaten Lamongan')).toBeInTheDocument();
    expect(screen.getAllByText('Dinas PU Bina Marga').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Nomor: 900\/0007\/TEG\/2026/)).toBeInTheDocument();
    expect(screen.getAllByText('Rekonstruksi Jalan Poros Lamongan').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('PT Kontraktor Maju').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('CV Konsultan Pengawas')).toBeInTheDocument();
    expect(screen.getAllByText(/Progres Fisik Aktual/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('30,00%')).toBeInTheDocument();
    expect(screen.getByText('50,00%')).toBeInTheDocument();
    expect(screen.getByText('Terlambat')).toBeInTheDocument();
    expect(screen.getByText(/Paling lambat 2026-12-24/)).toBeInTheDocument();
    expect(screen.getAllByText('Kepala Dinas PU Bina Marga').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Admin Bina Marga').length).toBeGreaterThanOrEqual(1);
  });

  it('meng-escape teks bebas berisi tag HTML/script saat dirender', () => {
    const malicious = {
      ...suratData,
      eskalasi: {
        ...suratData.eskalasi,
        catatan: '<script>alert("xss")</script> <img src=x onerror="alert(1)"> Mohon percepat.',
      },
      proyek: {
        ...suratData.proyek,
        nama_proyek: 'Proyek <b>Uji</b> XSS',
      },
      dasar_teguran: [
        'Catatan eskalasi: <script>alert("xss")</script> <img src=x onerror="alert(1)"> Mohon percepat.',
      ],
    };
    const { container } = render(<SuratTeguranDocument data={malicious} />);

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/<script>alert\("xss"\)<\/script>/)).toBeInTheDocument();
    expect(screen.getByText('Proyek <b>Uji</b> XSS')).toBeInTheDocument();
  });
});

describe('RaporEvaluasiDocument', () => {
  it('menampilkan profil, anggaran, progres, tabel tahapan, eskalasi, aduan, dan kesimpulan', () => {
    render(<RaporEvaluasiDocument data={raporData} />);

    expect(screen.getByText('Rapor Evaluasi Proyek')).toBeInTheDocument();
    expect(screen.getByText('Pemerintah Kabupaten Lamongan')).toBeInTheDocument();
    expect(screen.getByText('Rekonstruksi Jalan Poros Lamongan')).toBeInTheDocument();
    expect(screen.getAllByText(/Rp\s?7\.500\.000\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Perkerasan Beton Badan Jalan')).toBeInTheDocument();
    expect(screen.getByText('Terlambat (20.0 poin)')).toBeInTheDocument();
    expect(screen.getByText('Mohon percepat pekerjaan badan jalan.')).toBeInTheDocument();
    expect(screen.getByText('Alat berat tidak terlihat beroperasi.')).toBeInTheDocument();
    expect(screen.getByText(/Terdapat 1 surat teguran tertulis/)).toBeInTheDocument();
    expect(screen.getByText(/Admin Bina Marga \(Admin Dinas\/OPD\)/)).toBeInTheDocument();
  });
});
