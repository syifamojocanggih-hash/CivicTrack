export type ProyekStatus =
  | 'planned'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'suspended'
  | 'berjalan'
  | 'selesai'
  | 'ditangguhkan'
  | 'direncanakan'
  | 'rencana'
  | 'akan_dimulai';

export type ProyekKategori = 'jalan' | 'taman' | 'drainase' | 'fasilitas' | 'gedung_publik' | 'jembatan' | 'lainnya';

export interface TahapanProgresItem {
  id: number;
  proyek_id: number;
  nama_tahap: string;
  progres_persen: number;
  bobot_persen?: number;
  tanggal_rencana_mulai?: string | null;
  tanggal_rencana_selesai?: string | null;
  tanggal_realisasi_mulai?: string | null;
  tanggal_realisasi_selesai?: string | null;
  catatan?: string | null;
  dicatat_oleh?: number;
  tanggal_pencatatan?: string;
}

export type RoadWorkScheduleStatus =
  | 'no_data'
  | 'no_road_stages'
  | 'active'
  | 'upcoming'
  | 'completed'
  | 'inactive';

export interface RoadWorkStageInfo {
  id?: number | null;
  nama_tahap: string;
  progres_persen: number;
  tanggal_rencana_mulai?: string | null;
  tanggal_rencana_selesai?: string | null;
  tanggal_realisasi_mulai?: string | null;
  tanggal_realisasi_selesai?: string | null;
}

export interface RoadWorkSchedule {
  status: RoadWorkScheduleStatus;
  reference_date: string;
  has_road_stages: boolean;
  is_active: boolean;
  is_upcoming: boolean;
  is_soon: boolean;
  active_stages: RoadWorkStageInfo[];
  next_stage: RoadWorkStageInfo | null;
  closure_start: string | null;
  closure_end: string | null;
  message: string;
}

export interface ProyekItem {
  id: number;
  nama_proyek: string;
  kategori: ProyekKategori;
  deskripsi: string;
  latitude: number;
  longitude: number;
  wilayah_id?: number;
  desa_id?: number | null;
  dinas_id?: number;
  anggaran: number;
  status: ProyekStatus;
  progres_persen: number;
  tanggal_mulai?: string;
  estimasi_selesai?: string;
  nama_wilayah?: string;
  nama_desa?: string;
  nama_dinas?: string;
  kode_proyek?: string;
  kode_akses?: string;
  rata_rata_rating?: number | null;
  jumlah_rating?: number;
  tahap_terkini?: string;
  kontraktor_pelaksana?: string;
  konsultan_pengawas?: string;
  kepala_mandor?: string;
  pejabat_pembuat_komitmen?: string;
  foto_url?: string;
  nomor_kontrak_lpse?: string;
  sumber_dana?: string;

  // Early-Warning & Lead Time Advantage fields (FASE 1)
  tanggal_kontrak_terbit?: string;
  tanggal_mulai_rencana?: string;
  tanggal_input_sistem?: string;
  radius_dampak_meter?: number;
  jalur_terdampak?: string[] | string | any;
  lead_time_hari?: number;
  is_published?: boolean;
  is_seed?: boolean;
  status_keterlambatan?: string;
  progres_rencana?: number | null;
  selisih_progres?: number | null;
  hari_terlambat?: number;
  jumlah_aduan_keterlambatan?: number;
  target_awal?: string | null;
  target_terkini?: string | null;
  tahapan_list?: TahapanProgresItem[];
  eskalasi_ringkasan?: Array<{
    id: number;
    proyek_id: number;
    tanggal: string;
    jenis: 'teguran_lisan' | 'teguran_tertulis' | 'lainnya';
    status: 'terkirim' | 'direspon' | 'selesai';
    tenggat_respon?: string | null;
  }>;
}

export interface EskalasiKontraktorItem {
  id: number;
  proyek_id: number;
  nama_proyek?: string;
  kontraktor_pelaksana?: string;
  aduan_id?: number | null;
  dibuat_oleh: number;
  nama_pembuat?: string;
  tanggal: string;
  jenis: 'teguran_lisan' | 'teguran_tertulis' | 'lainnya';
  catatan: string;
  tenggat_respon?: string | null;
  status: 'terkirim' | 'terverifikasi' | 'direspon' | 'selesai';
  respon_kontraktor?: string | null;
  tanggal_respon?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RiwayatRevisiJadwalItem {
  id: number;
  tahapan_id: number;
  proyek_id: number;
  nama_tahap?: string;
  tanggal_lama: string;
  tanggal_baru: string;
  alasan: string;
  diubah_oleh: number;
  nama_pengubah?: string;
  waktu: string;
}

export interface KeterlambatanGroupItem {
  id: number;
  nama: string;
  total_proyek: number;
  tepat_waktu: number;
  berisiko: number;
  terlambat: number;
  selesai_tepat_waktu: number;
  selesai_terlambat: number;
  data_jadwal_belum_lengkap: number;
}

export interface KeterlambatanStatsData {
  total_proyek: number;
  per_status: Record<string, number>;
  per_dinas: KeterlambatanGroupItem[];
  per_kecamatan: KeterlambatanGroupItem[];
}

export interface ProyekUpdatePayload {
  nama_proyek?: string;
  kategori?: ProyekKategori;
  deskripsi?: string;
  anggaran?: number;
  status?: ProyekStatus;
  progres_persen?: number;
  tanggal_mulai?: string;
  estimasi_selesai?: string;
  dinas_id?: number;
  nama_dinas?: string;
  kode_proyek?: string;
  kode_akses?: string;
  pejabat_pembuat_komitmen?: string;
  kontraktor_pelaksana?: string;
  konsultan_pengawas?: string;
  kepala_mandor?: string;
  nomor_kontrak_lpse?: string;
  sumber_dana?: string;
  foto_url?: string;
  catatan_perubahan?: string;
  is_published?: boolean;
}

export interface ProyekCreatePayload {
  nama_proyek: string;
  kategori: ProyekKategori | string;
  deskripsi?: string;
  latitude: number;
  longitude: number;
  wilayah_id: number;
  desa_id?: number | null;
  dinas_id: number;
  nama_dinas?: string;
  anggaran?: number;
  status?: ProyekStatus | string;
  progres_persen?: number;
  tanggal_mulai: string;
  estimasi_selesai: string;
  kode_proyek?: string;
  kode_akses?: string;
  pejabat_pembuat_komitmen?: string;
  kontraktor_pelaksana?: string;
  konsultan_pengawas?: string;
  kepala_mandor?: string;
  nomor_kontrak_lpse?: string;
  sumber_dana?: string;
  foto_url?: string;
  is_published?: boolean;
}

export interface SavedRouteItem {
  id: number;
  user_id: number;
  nama_rute: string;
  koordinat_asal?: { lat: number; lng: number; label?: string } | null;
  koordinat_tujuan?: { lat: number; lng: number; label?: string } | null;
  polyline_data: [number, number][];
  moda_transportasi: 'mobil' | 'motor' | 'pejalan_kaki';
  jarak_km?: number | null;
  estimasi_menit?: number | null;
  catatan?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SaveRoutePayload {
  nama_rute: string;
  koordinat_asal?: { lat: number; lng: number; label?: string } | null;
  koordinat_tujuan?: { lat: number; lng: number; label?: string } | null;
  polyline_data: [number, number][];
  moda_transportasi?: 'mobil' | 'motor' | 'pejalan_kaki';
  jarak_km?: number | null;
  estimasi_menit?: number | null;
  catatan?: string | null;
}

export interface ProjectWargaReach {
  proyek_id: number;
  nama_proyek: string;
  unique_warga: number;
}

export interface LeadTimeTrendMonth {
  bulan: string;
  avg_lead_time_hari: number;
  jumlah_proyek: number;
}

export interface LeadTimeAdvantageData {
  avg_lead_time_hari: number;
  label_hari_peringatan_dini: string;
  total_unique_warga_terjangkau: number;
  warga_terjangkau_per_proyek: ProjectWargaReach[];
  tingkat_akurasi_jadwal_hari: number;
  akurasi_status: string;
  breakdown_target_type: {
    radius: number;
    subscription: number;
    route_overlap: number;
  };
  breakdown_priority: {
    normal: number;
    tinggi: number;
  };
  total_notifikasi_terkirim: number;
  tren_lead_time_per_bulan: LeadTimeTrendMonth[];
}

export interface ProjectVerifyAccessResult {
  success: boolean;
  message: string;
  proyek?: ProyekItem;
}

export interface TahapanCreatePayload {
  nama_tahap: string;
  progres_persen: number;
  catatan?: string;
}

export interface TahapanResponseItem {
  id: number;
  proyek_id: number;
  nama_tahap: string;
  progres_persen: number;
  catatan?: string | null;
  dicatat_oleh: number;
  tanggal_pencatatan: string;
}

export interface LaporanCreatePayload {
  kategori?: 'umum' | 'keterlambatan' | 'kualitas' | 'keselamatan' | 'lainnya';
  judul?: string | null;
  isi_laporan: string;
}

export interface LaporanTanggapiPayload {
  status_tindak_lanjut: 'baru' | 'diproses' | 'ditanggapi' | 'terverifikasi' | 'ditindaklanjuti' | 'ditolak';
  tanggapan_dinas: string;
  petugas_penjawab?: string;
}

export interface LaporanResponseItem {
  id: number;
  proyek_id: number;
  nama_proyek?: string | null;
  user_id: number;
  kategori?: 'umum' | 'keterlambatan' | 'kualitas' | 'keselamatan' | 'lainnya';
  judul?: string | null;
  isi_laporan: string;
  status_tindak_lanjut: 'baru' | 'diproses' | 'ditanggapi' | 'terverifikasi' | 'ditindaklanjuti' | 'ditolak';
  tanggapan_dinas?: string | null;
  ditanggapi_oleh?: number | null;
  created_at: string;
  pelapor?: {
    id: number;
    nama: string;
    email?: string;
    role: string;
  } | null;
  penanggap?: {
    id: number;
    nama: string;
    email?: string;
    role: string;
  } | null;
}

export interface RatingCreatePayload {
  skor: number;
  komentar?: string;
}

export interface RatingResponseItem {
  id: number;
  proyek_id: number;
  user_id: number;
  skor: number;
  komentar?: string | null;
  created_at: string;
  nama_user: string;
  nama_proyek?: string;
}

export interface RatingSummaryResponseItem {
  proyek_id: number;
  rata_rata: number;
  total_ulasan: number;
  sebaran: Record<string, number>;
}

export type EvaluasiStatusType =
  | 'dilaporkan'
  | 'dijadwalkan'
  | 'perbaikan_selesai'
  | 'ditutup'
  | 'menunggu_verifikasi'
  | 'dalam_peninjauan_ulang'
  | 'terverifikasi_perlu_tindak_lanjut'
  | 'selesai_ditindaklanjuti'
  | 'ditolak_tidak_terbukti'
  | 'dalam_penanganan'
  | 'selesai_diperbaiki'
  | 'ditolak';

export interface EvaluasiCreatePayload {
  kategori_masalah: string;
  deskripsi: string;
}

export interface EvaluasiVerifikasiPayload {
  status: EvaluasiStatusType;
  catatan?: string;
}

export interface EvaluasiResponseItem {
  id: number;
  proyek_id: number;
  nama_proyek: string;
  user_id: number;
  kategori_masalah: string;
  deskripsi: string;
  skor_urgensi_ai?: number | null;
  ringkasan_analisis_ai?: string | null;
  status: EvaluasiStatusType;
  ditinjau_oleh?: number | null;
  created_at: string;
  updated_at: string;
  pelapor?: {
    id: number;
    nama: string;
    email: string;
    role: string;
  } | null;
  peninjau?: {
    id: number;
    nama: string;
    email: string;
    role: string;
  } | null;
  status_logs?: ApiEvaluationStatusLog[];
}


export interface WilayahOptionItem {
  id: number;
  kode_wilayah: string;
  nama_wilayah: string;
  level: 'kabupaten' | 'kecamatan' | 'desa';
  parent_id?: number | null;
}

export interface StatSummary {
  totalProyek: string;
  totalProyekCount: number;
  totalAnggaran: string;
  totalWarga: string;
  totalDinas: number;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  iconType: 'map' | 'progress' | 'report' | 'ai' | 'notif' | 'open';
}

export interface StepItem {
  step: number;
  title: string;
  description: string;
}

export interface CategoryItem {
  id: ProyekKategori;
  name: string;
  icon: string;
  count: number;
  description: string;
}

export type UserRole = 'warga' | 'aparatur_pemerintah' | 'penanggung_jawab' | 'pemerintah' | 'admin_dinas' | 'pimpinan_instansi';

export interface UserProfile {
  id: number;
  nama: string;
  email: string;
  role: UserRole;
  dinas_id?: number;
  nama_dinas?: string;
  nip?: string;
  telepon?: string;
  privacy_accepted_at?: string | null;
}

export interface NotificationItem {
  id: number;
  proyek_id?: number;
  nama_proyek?: string;
  judul: string;
  pesan: string;
  kategori: 'progres' | 'aduan' | 'evaluasi' | 'sistem';
  waktu: string;
  dibaca: boolean;
  link_url?: string;
  target_type?: 'radius' | 'subscription' | 'route_overlap' | string;
  is_high_priority?: boolean;
}

export interface ApiNotificationItem {
  id: number;
  user_id: number;
  proyek_id: number;
  pesan: string;
  is_read: boolean;
  created_at: string;
  nama_proyek?: string;
  target_type?: 'radius' | 'subscription' | 'route_overlap' | string;
  is_high_priority?: boolean;
}

export interface SubscriptionStatus {
  proyek_id: number;
  is_subscribed: boolean;
}

export interface AuditTrailLogItem {
  id: number;
  evaluasi_id: number;
  status_sebelumnya?: string;
  status_baru: string;
  diubah_oleh: string;
  role_pengubah: string;
  catatan: string;
  waktu: string;
}

export type StatusAduan = 'menunggu' | 'diproses' | 'selesai' | 'ditolak';

export interface LaporanAduan {
  id: number;
  proyek_id: number;
  nama_proyek: string;
  user_id: number;
  nama_pelapor: string;
  email_pelapor: string;
  judul: string;
  isi_laporan: string;
  kategori?: 'umum' | 'keterlambatan' | 'kualitas' | 'keselamatan' | 'lainnya';
  kategori_aduan: string;
  foto_url?: string;
  status: StatusAduan;
  tanggal_lapor: string;
  tanggapan_dinas?: string;
  tanggal_tanggapan?: string;
  petugas_penjawab?: string;
}

export type StatusVerifikasiEvaluasi = EvaluasiStatusType;

export interface EvaluasiCacatItem {
  id: number;
  proyek_id: number;
  nama_proyek: string;
  user_id: number;
  nama_pelapor: string;
  deskripsi: string;
  lokasi_titik: string;
  skor_urgensi_ai: number; // 1 - 5
  analisis_ai: string;
  kategori_cacat: string;
  foto_url?: string;
  status_verifikasi: StatusVerifikasiEvaluasi;
  catatan_dinas?: string;
  tanggal_lapor: string;
  tanggal_tindakan?: string;
}

export interface ApiEvaluationStatusLog {
  id: number;
  evaluasi_id: number;
  status_sebelumnya?: string | null;
  status_baru: string;
  diubah_oleh: number;
  catatan?: string | null;
  created_at: string;
  nama_pengubah: string;
}

export interface RatingUlasanItem {
  id: number;
  proyek_id: number;
  nama_proyek: string;
  user_id: number;
  nama_warga: string;
  bintang: number; // 1 - 5
  komentar: string;
  aspek_kualitas: number;
  aspek_ketepatan_waktu: number;
  aspek_manfaat: number;
  tanggal: string;
}

export interface LinimasaTahap {
  id: number;
  proyek_id: number;
  nomor_tahap: number;
  nama_tahap: string;
  deskripsi: string;
  target_mulai: string;
  target_selesai: string;
  realisasi_mulai?: string;
  realisasi_selesai?: string;
  persentase_bobot: number;
  status: 'belum_mulai' | 'sedang_berjalan' | 'selesai' | 'tertunda';
  catatan_lapangan?: string;
  is_manual?: boolean;
}

export interface DokumentasiProyek {
  id: number;
  proyek_id: number;
  nama_proyek: string;
  tahap_id?: number;
  nama_tahap?: string;
  judul: string;
  deskripsi: string;
  foto_url: string;
  tanggal_unggah: string;
  diunggah_oleh: string;
  tipe_file: 'foto' | 'video' | 'dokumen_teknis';
}

export interface DinasKinerjaItem {
  id: number;
  kode: string;
  nama_dinas: string;
  kepala_dinas: string;
  total_proyek: number;
  total_anggaran: number;
  realisasi_anggaran: number;
  proyek_on_track: number;
  proyek_terlambat: number;
  proyek_selesai: number;
  aduan_total: number;
  aduan_selesai: number;
  rata_rata_rating: number;
  skor_kinerja: number; // e.g. 92.5
}

export interface SubscribedProject {
  id: number;
  proyek_id: number;
  proyek: ProyekItem;
  tanggal_subscribe: string;
  notifikasi_aktif: boolean;
  update_terakhir: string;
  pesan_update: string;
}

export interface StatusCountItem {
  berjalan: number;
  selesai: number;
  ditangguhkan?: number;
  tertunda: number;
  dalam_peninjauan_ulang: number;
}

export interface WilayahStatItem {
  wilayah_id: number;
  kode_wilayah?: string;
  nama_wilayah: string;
  jumlah_berjalan: number;
  jumlah_selesai: number;
  jumlah_ditangguhkan?: number;
  jumlah_tertunda: number;
  jumlah_dalam_peninjauan_ulang: number;
  status_proyek: StatusCountItem;
  total_proyek: number;
  total_anggaran: number;
  estimasi_penyerapan_anggaran: number;
  rata_rata_progres: number;
}

export interface RingkasanKabupatenItem {
  total_proyek: number;
  status_proyek: StatusCountItem;
  total_anggaran: number;
  estimasi_penyerapan_anggaran: number;
  rasio_penyerapan_persen: number;
  rata_rata_progres: number;
}

export type CurrentView = 'landing' | 'dashboard' | 'map-explorer' | 'login' | 'register' | 'privacy-policy';

export interface PrintInstansi {
  pemerintah: string;
  opd: string;
  wilayah: string;
}

export interface PrintLokasiProyek {
  kecamatan: string;
  desa: string;
  latitude: number | null;
  longitude: number | null;
}

export interface PrintRingkasanProgres {
  tanggal_evaluasi: string;
  progres_aktual: number;
  progres_rencana: number | null;
  selisih_progres: number | null;
  hari_terlambat: number;
  status_keterlambatan: string;
  status_label: string;
  catatan_aturan: string;
}

export interface PrintProyekProfil {
  id: number;
  kode_proyek: string;
  nama_proyek: string;
  kategori: string | null;
  status: string | null;
  deskripsi: string;
  lokasi: PrintLokasiProyek;
  kontraktor_pelaksana: string;
  pejabat_pembuat_komitmen: string;
  konsultan_pengawas: string;
  kepala_mandor: string;
  nomor_kontrak_lpse: string;
  sumber_dana: string;
  anggaran: number | null;
  tanggal_mulai: string | null;
  estimasi_selesai: string | null;
  tanggal_kontrak_terbit: string | null;
  tanggal_mulai_rencana: string | null;
  progres_persen: number;
}

export interface PrintEskalasiRow {
  id: number;
  tanggal: string | null;
  jenis: string | null;
  status: string | null;
  tenggat_respon: string | null;
  catatan: string;
  respon_kontraktor: string | null;
  tanggal_respon: string | null;
  nama_pembuat: string;
}

export interface PrintTahapanRow {
  id: number;
  nama_tahap: string;
  bobot_persen: number;
  progres_persen: number;
  progres_rencana: number | null;
  selisih_progres: number | null;
  status_deviasi: string;
  status_deviasi_label: string;
  tanggal_rencana_mulai: string | null;
  tanggal_rencana_selesai: string | null;
  tanggal_realisasi_mulai: string | null;
  tanggal_realisasi_selesai: string | null;
  catatan: string;
}

export interface PrintAduanRow {
  id: number;
  tanggal: string | null;
  kategori: string | null;
  isi_laporan: string;
  status_tindak_lanjut: string | null;
  tanggapan_dinas: string | null;
}

export interface SuratTeguranData {
  mode: 'surat_teguran';
  instansi: PrintInstansi;
  nomor_surat: string;
  tanggal_surat: string | null;
  tempat_terbit: string;
  proyek: {
    id: number;
    kode_proyek: string;
    nama_proyek: string;
    kategori: string | null;
    lokasi: PrintLokasiProyek;
    anggaran: number | null;
    sumber_dana: string;
    nomor_kontrak_lpse: string;
    tanggal_mulai: string | null;
    estimasi_selesai: string | null;
    progres_persen: number;
  };
  kontraktor: {
    nama: string;
    ppk: string;
    konsultan_pengawas: string;
    kepala_mandor: string;
    nomor_kontrak: string;
  };
  eskalasi: PrintEskalasiRow;
  ringkasan_deviasi: PrintRingkasanProgres;
  dasar_teguran: string[];
  instruksi_tindak_lanjut: string[];
  batas_waktu: string | null;
  batas_waktu_label: string;
  tanda_tangan: {
    tempat: string;
    tanggal: string | null;
    jabatan: string;
    nama: string;
    nip: string;
    peran_penerbit: string;
  };
  diterbitkan_oleh: {
    nama: string;
    peran: string;
  };
}

export interface RaporProyekData {
  mode: 'rapor_evaluasi';
  instansi: PrintInstansi;
  proyek: PrintProyekProfil;
  anggaran: {
    pagu: number | null;
    sumber_dana: string;
    nomor_kontrak_lpse: string;
  };
  progres: PrintRingkasanProgres;
  tahapan: PrintTahapanRow[];
  eskalasi: PrintEskalasiRow[];
  aduan_warga: PrintAduanRow[];
  ringkasan_aduan: {
    total: number;
    belum_selesai: number;
    per_status: Record<string, number>;
  };
  kesimpulan_tindak_lanjut: string[];
  dicetak_pada: string;
  dicetak_oleh: {
    nama: string;
    peran: string;
  };
}

// ── AI VISION DOKUMENTASI ─────────────────────────────────────
export type VisionDecisionChoice = 'diterima' | 'minta_foto' | 'inspeksi';

export interface VisionResult {
  relevansi: 'sesuai' | 'tidak_relevan' | 'tidak_dapat_dinilai';
  tahapan_terdeteksi: string;
  objek_terdeteksi: string[];
  dukungan_tahapan: 'mendukung' | 'perlu_verifikasi' | 'tidak_cukup_bukti';
  observasi: string;
  keterbatasan: string;
  rekomendasi: string;
}

export interface VisionDecision {
  id: number;
  petugas_id: number;
  nama_petugas: string;
  keputusan: VisionDecisionChoice;
  alasan: string;
  created_at: string;
}

export interface VisionHistory {
  id: number;
  dokumentasi_id: number;
  tahapan_id: number | null;
  nama_tahap: string | null;
  progres_persen: number | null;
  model: string;
  versi_instruksi: string;
  status: 'memproses' | 'selesai' | 'gagal';
  hasil: VisionResult | null;
  kode_error: number | null;
  created_at: string;
  terkini: boolean;
  verifikasi: VisionDecision[];
}

export interface VisionFinding {
  proyek_id: number;
  nama_proyek: string;
  dinas: string;
  url_file: string;
  judul: string | null;
  analisis: VisionHistory;
}

// ── RIWAYAT TANGGAPAN ADUAN PER PROSES ────────────────────────
export interface LaporanStatusLogItem {
  id: number;
  laporan_id: number;
  status_dari: string | null;
  status_ke: string;
  catatan_tanggapan: string;
  diubah_oleh: number | null;
  nama_petugas: string;
  created_at: string;
}

// ── ALUR PERSETUJUAN (B: APBD, A: Revisi Jadwal, C: Bukti Perbaikan FHO) ──
export type ApprovalStatus = 'menunggu' | 'disetujui' | 'ditolak';

export interface ApbdPengajuanItem {
  id: number;
  proyek_id: number;
  nama_proyek?: string | null;
  diajukan_oleh: number;
  nama_pengaju?: string | null;
  perubahan_json: Record<string, { lama: string | number | null; baru: string | number | null }>;
  alasan: string;
  status: ApprovalStatus;
  diputuskan_oleh?: number | null;
  nama_pemutus?: string | null;
  alasan_keputusan?: string | null;
  diputuskan_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RevisiJadwalPengajuanItem {
  id: number;
  proyek_id: number;
  nama_proyek?: string | null;
  diajukan_oleh: number;
  nama_pengaju?: string | null;
  target_lama: string;
  target_baru: string;
  alasan: string;
  lampiran_url?: string | null;
  status: ApprovalStatus;
  diputuskan_oleh?: number | null;
  nama_pemutus?: string | null;
  alasan_keputusan?: string | null;
  diputuskan_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RevisiJadwalPublikItem {
  id: number;
  proyek_id: number;
  target_lama: string;
  target_baru: string;
  alasan: string;
  ringkasan: string;
  diputuskan_at?: string | null;
}

export interface ApbdRiwayatPublikItem {
  id: number;
  proyek_id: number;
  perubahan_json: Record<string, { lama: string | number | null; baru: string | number | null }>;
  alasan: string;
  instansi: string;
  diputuskan_at?: string | null;
}

export interface ApprovalSummary {
  apbd_menunggu: number;
  revisi_jadwal_menunggu: number;
  fho_menunggu_pimpinan: number;
  total_menunggu: number;
}

export interface FhoDokumentasiItem {
  id: number;
  evaluasi_id: number;
  tipe_media: 'foto' | 'video';
  url_file: string;
  jenis_bukti?: 'sebelum' | 'sesudah' | string | null;
  created_at?: string;
}

