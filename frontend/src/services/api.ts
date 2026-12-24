import type {
  ProyekItem,
  ProyekStatus,
  TahapanProgresItem,
  RoadWorkSchedule,
  ProyekUpdatePayload,
  ProyekCreatePayload,
  TahapanCreatePayload,
  TahapanResponseItem,
  LaporanCreatePayload,
  LaporanTanggapiPayload,
  LaporanResponseItem,
  RatingCreatePayload,
  RatingResponseItem,
  RatingSummaryResponseItem,
  EvaluasiCreatePayload,
  EvaluasiVerifikasiPayload,
  EvaluasiResponseItem,
  EvaluasiStatusType,
  UserProfile,
  StatSummary,
  WilayahStatItem,
  RingkasanKabupatenItem,
  WilayahOptionItem,
  ApiNotificationItem,
  SubscriptionStatus,
  ApiEvaluationStatusLog,
  LaporanAduan,
  RatingUlasanItem,
  ProjectVerifyAccessResult,
  SavedRouteItem,
  SaveRoutePayload,
  LeadTimeAdvantageData,
  SuratTeguranData,
  RaporProyekData,
  VisionDecision,
  VisionDecisionChoice,
  VisionFinding,
  VisionHistory,
  VisionResult,
  LaporanStatusLogItem,
  ApbdPengajuanItem,
  RevisiJadwalPengajuanItem,
  RevisiJadwalPublikItem,
  ApbdRiwayatPublikItem,
  ApprovalSummary,
  FhoDokumentasiItem,
} from '../types';
import { LAMONGAN_DESA_GEOJSON } from '../data/lamonganDesaGeoJSON';
import { INITIAL_PROJECTS, STATS_DATA } from '../data/mockData';
import { MOCK_LAPORAN_WARGA, MOCK_RATING_ULASAN } from '../data/dashboardMockData';
import { VERIFIED_PROJECT_TECHNICAL_DATA } from '../utils/projectTechnicalData';

const BASE_URL = '/api/v1';

export function safeGetLocalStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
      return window.localStorage.getItem(key);
    }
  } catch {
    // ignore
  }
  return null;
}

export function safeSetLocalStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // ignore
  }
}

export function safeRemoveLocalStorage(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.removeItem === 'function') {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

// Bersihkan cache rute lama yang tidak terikat user ID
safeRemoveLocalStorage('civictrack_saved_routes');

export function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('civictrack_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function handleApiError(res: Response, defaultMessage: string): Promise<never> {
  let detailMsg = '';
  const status = res.status;
  try {
    const text = await res.text();
    try {
      const errData = JSON.parse(text);
      if (errData && errData.detail) {
        if (typeof errData.detail === 'string') {
          detailMsg = errData.detail;
        } else if (Array.isArray(errData.detail)) {
          detailMsg = errData.detail
            .map((e: any) => {
              const field = Array.isArray(e.loc) ? e.loc.filter((x: any) => x !== 'body').join('.') : '';
              const prefix = field ? `[${field}]: ` : '';
              return `${prefix}${e.msg || JSON.stringify(e)}`;
            })
            .join('; ');
        } else {
          detailMsg = JSON.stringify(errData.detail);
        }
      } else if (errData && errData.message) {
        detailMsg = errData.message;
      }
    } catch {
      if (text && text.trim().length > 0 && text.length < 300) {
        detailMsg = text.trim();
      }
    }
  } catch {
    // ignore parsing failure
  }

  const finalMsg = detailMsg ? detailMsg : `${defaultMessage} (Status: ${status})`;
  const error = new Error(finalMsg);
  (error as any).status = status;
  (error as any).detail = detailMsg;
  throw error;
}

export interface BackendProjectItem {
  id: number;
  nama_proyek: string;
  kategori: string;
  deskripsi?: string;
  latitude: string | number;
  longitude: string | number;
  wilayah_id?: number;
  desa_id?: number | null;
  dinas_id?: number;
  anggaran?: string | number | null;
  status: string;
  progres_persen: number;
  tanggal_mulai?: string;
  estimasi_selesai?: string;
  nama_wilayah?: string;
  nama_desa?: string | null;
  nama_dinas?: string;
  wilayah?: { id: number; nama_wilayah: string };
  desa?: { id: number; nama_wilayah: string } | null;
  dinas?: { id: number; nama_dinas: string };
  kode_proyek?: string;
  kode_akses?: string;
  rata_rata_rating?: number | null;
  jumlah_rating?: number;
  tahap_terkini?: string;
  tahapan_list?: TahapanProgresItem[];
  tanggal_kontrak_terbit?: string;
  tanggal_mulai_rencana?: string;
  tanggal_input_sistem?: string;
  radius_dampak_meter?: number;
  jalur_terdampak?: string[] | any;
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
  eskalasi_ringkasan?: any[];
}

// Convert backend project schema to frontend ProyekItem
export function mapBackendToProyekItem(p: BackendProjectItem): ProyekItem {
  let cat = (p.kategori || 'jalan').toLowerCase();
  if (cat === 'gedung_publik') cat = 'fasilitas';

  let tahap = p.tahap_terkini;
  if (!tahap && p.tahapan_list && p.tahapan_list.length > 0) {
    tahap = p.tahapan_list[p.tahapan_list.length - 1].nama_tahap;
  }

  const tech = VERIFIED_PROJECT_TECHNICAL_DATA[p.id] || {};
  const mockMatch = INITIAL_PROJECTS.find((x) => x.id === p.id);
  const resolvedCode = (p.kode_proyek && p.kode_proyek.trim() !== '') ? p.kode_proyek : (mockMatch?.kode_proyek || (tech as any).kode_proyek || undefined);
  const resolvedPin = (p.kode_akses && p.kode_akses.trim() !== '') ? p.kode_akses : (mockMatch?.kode_akses || (tech as any).kode_akses || undefined);

  return {
    id: p.id,
    nama_proyek: p.nama_proyek,
    kategori: cat as any,
    deskripsi: p.deskripsi || '',
    latitude: Number(p.latitude) || -7.1195,
    longitude: Number(p.longitude) || 112.4154,
    wilayah_id: p.wilayah_id || (p.wilayah ? p.wilayah.id : 1),
    desa_id: p.desa_id !== undefined ? p.desa_id : (p.desa ? p.desa.id : null),
    dinas_id: p.dinas_id || (p.dinas ? p.dinas.id : 1),
    anggaran: Number(p.anggaran) || 0,
    status: (
      (p.status === 'planned' || p.status === 'direncanakan' || p.status === 'rencana')
        ? 'rencana'
        : (p.status === 'scheduled' || p.status === 'akan_dimulai')
          ? 'scheduled'
          : (Number(p.progres_persen) >= 100 || p.status === 'selesai' || p.status === 'completed')
            ? 'selesai'
            : (p.status === 'ditangguhkan' || p.status === 'suspended' || p.status === 'tertunda' || p.status === 'dalam_peninjauan_ulang')
              ? 'ditangguhkan'
              : 'berjalan'
    ) as ProyekStatus,
    progres_persen: p.progres_persen || 0,
    tanggal_mulai: p.tanggal_mulai ? String(p.tanggal_mulai).split('T')[0] : undefined,
    estimasi_selesai: p.estimasi_selesai ? String(p.estimasi_selesai).split('T')[0] : undefined,
    tanggal_kontrak_terbit: p.tanggal_kontrak_terbit ? String(p.tanggal_kontrak_terbit).split('T')[0] : undefined,
    tanggal_mulai_rencana: p.tanggal_mulai_rencana ? String(p.tanggal_mulai_rencana).split('T')[0] : undefined,
    tanggal_input_sistem: p.tanggal_input_sistem ? String(p.tanggal_input_sistem) : undefined,
    radius_dampak_meter: p.radius_dampak_meter !== undefined ? Number(p.radius_dampak_meter) : 1500,
    status_keterlambatan: p.status_keterlambatan,
    progres_rencana: p.progres_rencana ?? null,
    selisih_progres: p.selisih_progres ?? null,
    hari_terlambat: p.hari_terlambat ?? 0,
    jumlah_aduan_keterlambatan: p.jumlah_aduan_keterlambatan ?? 0,
    target_awal: p.target_awal ?? null,
    target_terkini: p.target_terkini ?? null,
    eskalasi_ringkasan: p.eskalasi_ringkasan || [],
    jalur_terdampak: p.jalur_terdampak || undefined,
    lead_time_hari: p.lead_time_hari !== undefined ? Number(p.lead_time_hari) : undefined,
    is_published: p.is_published !== false,
    is_seed: Boolean(p.is_seed),
    kode_proyek: resolvedCode,
    kode_akses: resolvedPin,
    nama_wilayah: p.nama_wilayah || p.wilayah?.nama_wilayah || 'Kabupaten Lamongan',
    nama_desa: p.nama_desa || p.desa?.nama_wilayah || undefined,
    nama_dinas: p.nama_dinas || p.dinas?.nama_dinas || 'Dinas Pekerjaan Umum Kab. Lamongan',
    rata_rata_rating: p.rata_rata_rating !== null && p.rata_rata_rating !== undefined ? Number(p.rata_rata_rating) : 4.5,
    jumlah_rating: p.jumlah_rating || 0,
    tahap_terkini: tahap || 'Pekerjaan konstruksi lapangan',
    tahapan_list: Array.isArray(p.tahapan_list) ? p.tahapan_list : undefined,
    kontraktor_pelaksana: (p as any).kontraktor_pelaksana || tech.kontraktor_pelaksana,
    konsultan_pengawas: (p as any).konsultan_pengawas || tech.konsultan_pengawas,
    kepala_mandor: (p as any).kepala_mandor || tech.kepala_mandor,
    pejabat_pembuat_komitmen: (p as any).pejabat_pembuat_komitmen || tech.pejabat_pembuat_komitmen,
    nomor_kontrak_lpse: (p as any).nomor_kontrak_lpse || tech.nomor_kontrak_lpse,
    sumber_dana: (p as any).sumber_dana || tech.sumber_dana,
  };
}


export function labelKategoriAduan(kategori?: string | null): string {
  switch ((kategori || '').toLowerCase()) {
    case 'keterlambatan':
      return 'Keterlambatan Proyek';
    case 'kualitas':
      return 'Kualitas Pekerjaan';
    case 'keselamatan':
      return 'Keselamatan Kerja';
    case 'lainnya':
      return 'Aduan Lainnya';
    case 'umum':
      return 'Pengaduan Umum';
    default:
      return 'Pengaduan Teknis Lapangan';
  }
}

export function mapServerRole(rawRole?: string): UserProfile['role'] {
  if (rawRole === 'pimpinan_instansi' || rawRole === 'aparatur_pemerintah') {
    return 'aparatur_pemerintah';
  }
  if (rawRole === 'admin_dinas' || rawRole === 'penanggung_jawab' || rawRole === 'pemerintah') {
    return 'penanggung_jawab';
  }
  return 'warga';
}

export const apiService = {
  // Fetch projects from backend
  async getProjects(): Promise<{ projects: ProyekItem[]; isFromBackend: boolean }> {
    try {
      const res = await fetch(`${BASE_URL}/proyek?page=1&page_size=100`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();
      if (data && Array.isArray(data.items)) {
        const backendProjects = data.items.map(mapBackendToProyekItem);
        return { projects: backendProjects, isFromBackend: true };
      }
      throw new Error('Format respons proyek tidak valid.');
    } catch (err) {
      console.warn('Backend API /proyek not reached, using fallback mock data:', err);
      return { projects: INITIAL_PROJECTS, isFromBackend: false };
    }
  },

  // Fetch dashboard stats from backend
  async getStats(): Promise<StatSummary> {
    try {
      const res = await fetch(`${BASE_URL}/stats/dashboard`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();

      let dinasCount = typeof data.total_dinas === 'number' && data.total_dinas > 0 ? data.total_dinas : 0;
      if (dinasCount === 0) {
        try {
          const dinasRes = await fetch(`${BASE_URL}/dinas`, { headers: { Accept: 'application/json' } });
          if (dinasRes.ok) {
            const dinasData = await dinasRes.json();
            if (Array.isArray(dinasData)) dinasCount = dinasData.length;
          }
        } catch {}
      }

      const totalProyek = typeof data.total_proyek === 'number' ? data.total_proyek : 0;
      const totalLaporan = typeof data.total_laporan === 'number' ? data.total_laporan : 0;
      const totalWargaCount = typeof data.total_warga === 'number' ? data.total_warga : null;

      return {
        totalProyek: `${totalProyek}`,
        totalProyekCount: totalProyek,
        totalAnggaran: `Rp ${(Number(data.total_anggaran || 0) / 1000000000).toFixed(1)}M`,
        totalWarga:
          totalWargaCount !== null && totalWargaCount > 0
            ? `${totalWargaCount}`
            : `${totalLaporan} Laporan`,
        totalDinas: dinasCount || STATS_DATA.totalDinas,
      };
    } catch (err) {
      console.warn('Backend API /stats/dashboard not reached, using fallback mock data:', err);
      return STATS_DATA;
    }
  },

  async getDinasList(): Promise<Array<{ id: number; nama_dinas: string; wilayah_id?: number | null }>> {
    try {
      const res = await fetch(`${BASE_URL}/dinas`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },

  // Fetch wilayah aggregate stats
  async getWilayahStats(): Promise<WilayahStatItem[]> {
    try {
      const res = await fetch(`${BASE_URL}/stats/wilayah`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn('Backend API /stats/wilayah not reached:', err);
      return [];
    }
  },

  // Fetch kabupaten executive summary stats
  async getRingkasanStats(): Promise<RingkasanKabupatenItem | null> {
    try {
      const res = await fetch(`${BASE_URL}/stats/ringkasan`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn('Backend API /stats/ringkasan not reached:', err);
      return null;
    }
  },

  // Fetch aggregate delay statistics (per status, dinas, kecamatan)
  async getKeterlambatanStats(): Promise<any | null> {
    try {
      const res = await fetch(`${BASE_URL}/stats/keterlambatan`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  async getEscalations(projectId?: number): Promise<any[]> {
    const headers = getAuthHeaders();
    const url = projectId ? `${BASE_URL}/proyek/${projectId}/eskalasi` : `${BASE_URL}/eskalasi`;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat riwayat eskalasi kontraktor.');
    }
    return await res.json();
  },

  async createEscalation(
    projectId: number,
    payload: {
      aduan_id?: number | null;
      jenis: 'teguran_lisan' | 'teguran_tertulis' | 'lainnya';
      catatan: string;
      tenggat_respon?: string | null;
    }
  ): Promise<any> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/eskalasi`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal membuat eskalasi kontraktor.');
    }
    return await res.json();
  },

  async updateEscalation(
    eskalasiId: number,
    payload: { status: 'terkirim' | 'terverifikasi' | 'direspon' | 'selesai'; respon_kontraktor?: string }
  ): Promise<any> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/eskalasi/${eskalasiId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memperbarui status eskalasi.');
    }
    return await res.json();
  },

  async getSuratTeguran(eskalasiId: number): Promise<SuratTeguranData> {
    const res = await fetch(`${BASE_URL}/eskalasi/${eskalasiId}/surat-teguran`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat data Surat Teguran Kontraktor.');
    }
    return await res.json();
  },

  async getRaporEvaluasi(projectId: number): Promise<RaporProyekData> {
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/rapor-evaluasi`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat data Rapor Evaluasi Proyek.');
    }
    return await res.json();
  },

  async verifyReport(
    reportId: number,
    payload: { status_tindak_lanjut: 'terverifikasi' | 'ditindaklanjuti' | 'ditolak'; tanggapan_dinas: string }
  ): Promise<any> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/laporan/${reportId}/verifikasi`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memverifikasi aduan warga.');
    }
    return await res.json();
  },

  async updateStageSchedule(
    projectId: number,
    tahapanId: number,
    payload: {
      bobot_persen?: number;
      tanggal_rencana_mulai?: string;
      tanggal_rencana_selesai?: string;
      tanggal_realisasi_mulai?: string;
      tanggal_realisasi_selesai?: string;
      alasan?: string;
    }
  ): Promise<any> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/tahapan/${tahapanId}/jadwal`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memperbarui jadwal tahapan proyek.');
    }
    return await res.json();
  },

  async getScheduleRevisions(projectId: number): Promise<any[]> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/revisi-jadwal`, { headers });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat riwayat revisi jadwal.');
    }
    return await res.json();
  },

  // Fetch Pimpinan aggregate analytics (Matriks OPD, EWS, Sentimen, IKM, Rekomendasi)
  async getPimpinanAnalytics(): Promise<any | null> {
    const headers = getAuthHeaders();
    if (!headers['Authorization']) return null;
    try {
      const res = await fetch(`${BASE_URL}/stats/pimpinan-analytics`, {
        headers,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.warn('Backend API /stats/pimpinan-analytics not reached:', err);
      return null;
    }
  },

  // Fetch sub-wilayah / desa by level and parent_id (API-driven with GeoJSON fallback)
  async getWilayah(level?: string, parentId?: number): Promise<WilayahOptionItem[]> {
    try {
      const params = new URLSearchParams();
      if (level) params.append('level', level);
      if (parentId !== undefined) params.append('parent_id', String(parentId));
      const url = `${BASE_URL}/wilayah${params.toString() ? '?' + params.toString() : ''}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          return data;
        }
      }
    } catch (err) {
      console.warn('Backend /wilayah tidak terhubung, menggunakan dataset batas spasial desa:', err);
    }

    // Fallback dari dataset spasial LAMONGAN_DESA_GEOJSON
    if (level === 'desa' && parentId !== undefined && LAMONGAN_DESA_GEOJSON?.features) {
      const filtered = LAMONGAN_DESA_GEOJSON.features
        .filter((f: any) => f.properties?.kecamatan_id === parentId)
        .map((f: any) => ({
          id: f.properties.id,
          kode_wilayah: f.properties.kode_wilayah,
          nama_wilayah: f.properties.nama_wilayah,
          level: 'desa',
          parent_id: parentId,
          geom_boundary: JSON.stringify(f.geometry),
        }));
      if (filtered.length > 0) return filtered;
    }
    return [];
  },

  // Login with backend
  async login(
    email: string,
    password: string,
    expectedRole?: UserProfile['role']
  ): Promise<{ user: UserProfile; token: string }> {
    let res: Response;
    const payload: Record<string, string> = { email: email.trim(), password };
    if (expectedRole) {
      payload.expected_role = expectedRole;
    }
    try {
      res = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error('Tidak dapat terhubung ke server backend. Pastikan backend (FastAPI/Uvicorn) sedang aktif di port 8000.');
    }

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      if (res.status >= 500) {
        throw new Error(errorData.detail || `Server backend mengalami kendala (Status ${res.status}). Pastikan MySQL di Laragon aktif.`);
      }
      throw new Error(errorData.detail || 'Email atau kata sandi tidak valid.');
    }

    const data = await res.json();
    const token = data.access_token;
    localStorage.setItem('civictrack_token', token);

    const user: UserProfile = {
      id: data.user?.id || 1,
      nama: data.user?.nama || 'Pengguna',
      email: data.user?.email || email,
      role: mapServerRole(data.user?.role),
      dinas_id: data.user?.dinas_id,
      nama_dinas: data.user?.nama_dinas,
      privacy_accepted_at: data.user?.privacy_accepted_at ?? null,
    };

    return { user, token };
  },

  // Register with backend (registrasi publik selalu ditetapkan server sebagai 'warga')
  async register(
    nama: string,
    email: string,
    password: string,
    privacyAccepted = true
  ): Promise<{ user: UserProfile; token: string }> {
    let res: Response;
    try {
      res = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama: nama.trim(),
          email: email.trim(),
          password,
          privacy_accepted: privacyAccepted,
        }),
      });
    } catch {
      throw new Error('Tidak dapat terhubung ke server backend. Pastikan server backend sedang aktif di port 8000.');
    }

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      let msg = 'Gagal melakukan pendaftaran.';
      if (typeof errorData.detail === 'string') {
        msg = errorData.detail;
      } else if (res.status >= 500) {
        msg = `Server backend mengalami kendala (Status ${res.status}). Pastikan MySQL di Laragon aktif.`;
      } else if (Array.isArray(errorData.detail) && errorData.detail.length > 0) {
        msg = errorData.detail
          .map((item: any) => {
            const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : '';
            if (field === 'password') return 'Kata sandi minimal 6 karakter.';
            if (field === 'email') return 'Format alamat email tidak valid.';
            if (field === 'nama') return 'Nama lengkap minimal 2 karakter.';
            return item.msg || item.message || 'Data pendaftaran tidak valid.';
          })
          .join(' ');
      }
      throw new Error(msg);
    }

    const data = await res.json();
    const token = data.access_token;
    localStorage.setItem('civictrack_token', token);

    const user: UserProfile = {
      id: data.user?.id || 1,
      nama: data.user?.nama || nama,
      email: data.user?.email || email,
      role: mapServerRole(data.user?.role),
      dinas_id: data.user?.dinas_id,
      nama_dinas: data.user?.nama_dinas,
      privacy_accepted_at: data.user?.privacy_accepted_at ?? null,
    };

    return { user, token };
  },

  // Get current authenticated user profile from backend database
  async getCurrentUser(): Promise<UserProfile | null> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) return null;
    try {
      const res = await fetch(`${BASE_URL}/auth/me`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        localStorage.removeItem('civictrack_token');
        return null;
      }
      const data = await res.json();
      return {
        id: data.id,
        nama: data.nama,
        email: data.email,
        role: mapServerRole(data.role),
        dinas_id: data.dinas_id,
        nama_dinas: data.dinas?.nama_dinas,
        privacy_accepted_at: data.privacy_accepted_at ?? null,
      };
    } catch {
      return null;
    }
  },

  async acceptPrivacyPolicy(): Promise<UserProfile | null> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) return null;
    const res = await fetch(`${BASE_URL}/auth/accept-privacy`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      throw new Error('Gagal menyimpan persetujuan kebijakan privasi.');
    }
    const data = await res.json();
    return {
      id: data.id,
      nama: data.nama,
      email: data.email,
      role: mapServerRole(data.role),
      dinas_id: data.dinas_id,
      nama_dinas: data.dinas?.nama_dinas,
      privacy_accepted_at: data.privacy_accepted_at ?? new Date().toISOString(),
    };
  },

  // ── Subscription & Notifikasi ──

  async checkSubscriptionStatus(projectId: number): Promise<SubscriptionStatus> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) return { proyek_id: projectId, is_subscribed: false };
    try {
      const res = await fetch(`${BASE_URL}/proyek/${projectId}/subscribe/status`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) return { proyek_id: projectId, is_subscribed: false };
      return await res.json();
    } catch {
      return { proyek_id: projectId, is_subscribed: false };
    }
  },

  async getSubscribedProjectIds(userId?: number): Promise<number[]> {
    const token = safeGetLocalStorage('civictrack_token');
    let currentUserId = userId;
    if (!currentUserId) {
      const userStr = safeGetLocalStorage('civictrack_user');
      if (userStr) {
        try {
          const u = JSON.parse(userStr);
          if (u?.id) currentUserId = u.id;
        } catch {}
      }
    }
    const cacheKey = currentUserId ? `civictrack_subscribed_projects_${currentUserId}` : null;

    if (token) {
      try {
        const res = await fetch(`${BASE_URL}/subscriptions`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.ok) {
          const ids = await res.json();
          const cleanIds = Array.isArray(ids) ? ids.map(Number).filter((n) => !isNaN(n)) : [];
          if (cacheKey) {
            safeSetLocalStorage(cacheKey, JSON.stringify(cleanIds));
          }
          return cleanIds;
        }
      } catch {
        // Fallback to local cache when offline
      }
    }

    if (cacheKey) {
      try {
        const cached = safeGetLocalStorage(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) return parsed.map(Number).filter((n) => !isNaN(n));
        }
      } catch {}
    }
    return [];
  },

  async subscribeProject(projectId: number): Promise<SubscriptionStatus> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) throw new Error('Harap masuk terlebih dahulu untuk berlangganan notifikasi.');
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/subscribe`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Gagal berlangganan proyek.');
    }
    const result: SubscriptionStatus = await res.json();
    try {
      const userStr = safeGetLocalStorage('civictrack_user');
      const u = userStr ? JSON.parse(userStr) : null;
      if (u?.id) {
        const cacheKey = `civictrack_subscribed_projects_${u.id}`;
        const prev = safeGetLocalStorage(cacheKey);
        const list: number[] = prev ? JSON.parse(prev) : [];
        if (!list.includes(projectId)) {
          safeSetLocalStorage(cacheKey, JSON.stringify([projectId, ...list]));
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('civictrack_subscription_updated', {
            detail: { proyek_id: projectId, is_subscribed: true },
          })
        );
      }
    } catch {}
    return result;
  },

  async unsubscribeProject(projectId: number): Promise<SubscriptionStatus> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) throw new Error('Harap masuk terlebih dahulu.');
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/subscribe`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Gagal berhenti berlangganan.');
    }
    const result: SubscriptionStatus = await res.json();
    try {
      const userStr = safeGetLocalStorage('civictrack_user');
      const u = userStr ? JSON.parse(userStr) : null;
      if (u?.id) {
        const cacheKey = `civictrack_subscribed_projects_${u.id}`;
        const prev = safeGetLocalStorage(cacheKey);
        const list: number[] = prev ? JSON.parse(prev) : [];
        safeSetLocalStorage(cacheKey, JSON.stringify(list.filter((id) => id !== projectId)));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('civictrack_subscription_updated', {
            detail: { proyek_id: projectId, is_subscribed: false },
          })
        );
      }
    } catch {}
    return result;
  },

  async getNotifications(): Promise<ApiNotificationItem[]> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) return [];
    try {
      const res = await fetch(`${BASE_URL}/notifikasi`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },

  async markNotificationRead(notificationId: number): Promise<ApiNotificationItem | null> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) return null;
    try {
      const res = await fetch(`${BASE_URL}/notifikasi/${notificationId}/read`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  async getVapidPublicKey(): Promise<string | null> {
    try {
      const res = await fetch(`${BASE_URL}/notifikasi/vapid-public-key`);
      if (!res.ok) return null;
      const data = await res.json();
      return data.public_key || null;
    } catch {
      return null;
    }
  },

  async registerPushSubscription(subPayload: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<any> {
    const token = localStorage.getItem('civictrack_token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch(`${BASE_URL}/notifikasi/push-subscription`, {
      method: 'POST',
      headers,
      body: JSON.stringify(subPayload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Gagal mendaftarkan push subscription.');
    }
    return await res.json();
  },

  async unregisterPushSubscription(endpoint: string): Promise<any> {
    const token = localStorage.getItem('civictrack_token');
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch(`${BASE_URL}/notifikasi/push-subscription?endpoint=${encodeURIComponent(endpoint)}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) return null;
    return await res.json();
  },

  async markAllNotificationsRead(): Promise<boolean> {
    const token = localStorage.getItem('civictrack_token');
    if (!token) return false;
    try {
      const res = await fetch(`${BASE_URL}/notifikasi/read-all`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async getEvaluationStatusLogs(evalId: number): Promise<ApiEvaluationStatusLog[]> {
    try {
      const res = await fetch(`${BASE_URL}/evaluasi/${evalId}/status-log`, {
        headers: {
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },

  async getApbdHistory(projectId: number): Promise<{
    proyek_id: number;
    last_updated: string | null;
    items: Array<{
      id: string;
      tanggal: string | null;
      field: string;
      nilai_lama: string;
      nilai_baru: string;
      alasan: string;
      instansi: string;
      pengubah?: string;
    }>;
  }> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/riwayat-apbd`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) {
      return { proyek_id: projectId, last_updated: null, items: [] };
    }
    return await res.json();
  },

  async updateProject(id: number, data: ProyekUpdatePayload): Promise<ProyekItem> {
    const headers = getAuthHeaders();

    const payload: Record<string, any> = { ...data };
    if (payload.kategori === 'fasilitas') {
      payload.kategori = 'gedung_publik';
    }
    if (payload.status === 'tertunda' || payload.status === 'dalam_peninjauan_ulang') {
      payload.status = 'ditangguhkan';
    }

    const res = await fetch(`${BASE_URL}/proyek/${id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal memperbarui data proyek.');
    }

    const updated = await res.json();
    return mapBackendToProyekItem(updated);
  },

  async deleteProject(id: number): Promise<boolean> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/proyek/${id}`, {
      method: 'DELETE',
      headers,
    });

    if (!res.ok && res.status !== 404) {
      await handleApiError(res, 'Gagal menghapus proyek.');
    }

    // Sinkronkan localStorage & broadcast event hapus real-time hanya setelah server mengonfirmasi
    try {
      const raw = localStorage.getItem('civictrack_all_projects');
      if (raw) {
        const list: ProyekItem[] = JSON.parse(raw);
        const filtered = list.filter((p) => p.id !== id);
        localStorage.setItem('civictrack_all_projects', JSON.stringify(filtered));
      }
      localStorage.removeItem(`civictrack_project_stages_${id}`);
    } catch { }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('civictrack_project_deleted', {
          detail: { projectId: id },
        })
      );
    }

    return true;
  },

  // ── Manajemen Proyek & Linimasa ──

  async createProject(data: ProyekCreatePayload): Promise<ProyekItem> {
    const headers = getAuthHeaders();
    if (!headers['Authorization']) {
      throw new Error('Anda harus login terlebih dahulu untuk membuat proyek baru.');
    }

    let backendKategori = data.kategori;
    if (backendKategori === 'fasilitas') backendKategori = 'gedung_publik';

    let backendStatus = data.status || 'berjalan';
    if (backendStatus === 'tertunda' || (backendStatus as any) === 'dalam_peninjauan_ulang') {
      backendStatus = 'ditangguhkan';
    }

    const parseCoordinate = (val: any, fallback: number): number => {
      if (typeof val === 'number') return isNaN(val) ? fallback : val;
      if (typeof val === 'string') {
        const num = parseFloat(val.replace(',', '.'));
        return isNaN(num) ? fallback : num;
      }
      return fallback;
    };

    const payload = {
      nama_proyek: data.nama_proyek ? data.nama_proyek.trim() : '',
      kategori: backendKategori,
      deskripsi: data.deskripsi ? data.deskripsi.trim() : null,
      latitude: parseCoordinate(data.latitude, -7.1197),
      longitude: parseCoordinate(data.longitude, 112.4150),
      wilayah_id: Number(data.wilayah_id),
      desa_id: data.desa_id && Number(data.desa_id) < 9000 ? Number(data.desa_id) : null,
      dinas_id: Number(data.dinas_id),
      anggaran: data.anggaran !== undefined ? Math.max(0, Number(data.anggaran)) : 0,
      status: backendStatus,
      progres_persen: data.progres_persen !== undefined ? Math.min(100, Math.max(0, Number(data.progres_persen))) : 0,
      tanggal_mulai: data.tanggal_mulai,
      estimasi_selesai: data.estimasi_selesai,
      kode_proyek: data.kode_proyek ? data.kode_proyek.trim().toUpperCase() : undefined,
      kode_akses: data.kode_akses ? data.kode_akses.trim() : undefined,
      is_published: data.is_published !== undefined ? data.is_published : true,
    };

    const res = await fetch(`${BASE_URL}/proyek`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal membuat proyek baru.');
    }

    const created = await res.json();
    return mapBackendToProyekItem(created);
  },

  async getProjectDetail(id: number): Promise<ProyekItem> {
    const res = await fetch(`${BASE_URL}/proyek/${id}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      await handleApiError(res, `Gagal mengambil data proyek #${id}.`);
    }
    const item = await res.json();
    return mapBackendToProyekItem(item);
  },

  async getProjectTahapan(id: number): Promise<TahapanProgresItem[]> {
    const res = await fetch(`${BASE_URL}/proyek/${id}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      await handleApiError(res, `Gagal mengambil tahapan progres proyek #${id}.`);
    }
    const item = await res.json();
    return Array.isArray(item?.tahapan_list) ? item.tahapan_list : [];
  },

  async getProjectRoadWorkSchedule(id: number): Promise<RoadWorkSchedule> {
    const res = await fetch(`${BASE_URL}/proyek/${id}/jadwal-badan-jalan`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      await handleApiError(res, `Gagal mengambil jadwal pekerjaan badan jalan proyek #${id}.`);
    }
    return await res.json();
  },

  async createTimelineStage(projectId: number, data: TahapanCreatePayload): Promise<TahapanResponseItem> {
    const headers = getAuthHeaders();
    if (!headers['Authorization']) {
      throw new Error('Anda harus login untuk menambahkan tahapan proyek.');
    }

    const res = await fetch(`${BASE_URL}/proyek/${projectId}/tahapan`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal menambahkan tahapan linimasa.');
    }

    return await res.json();
  },

  async verifyProjectAccess(kode_proyek: string, kode_akses: string): Promise<ProjectVerifyAccessResult> {
    const res = await fetch(`${BASE_URL}/proyek/verify-access`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        kode_proyek: kode_proyek.trim().toUpperCase(),
        kode_akses: kode_akses.trim(),
      }),
    });

    if (!res.ok) {
      await handleApiError(res, 'Verifikasi kode proyek atau kunci akses gagal.');
    }

    const data = await res.json();
    return {
      success: data.success,
      message: data.message,
      proyek: data.proyek ? mapBackendToProyekItem(data.proyek) : undefined,
    };
  },

  async getWilayahList(level?: 'kabupaten' | 'kecamatan' | 'desa', parentId?: number): Promise<Array<{ id: number; kode_wilayah: string; nama_wilayah: string; level: string; parent_id?: number | null }>> {
    const params = new URLSearchParams();
    if (level) params.append('level', level);
    if (parentId !== undefined && parentId !== null) params.append('parent_id', String(parentId));

    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${BASE_URL}/wilayah${query}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return [];
    }
    return await res.json();
  },

  // Generate real AI/OSRM detour routes for a project
  async generateProjectAIRoutes(
    projectId: number,
    payload?: {
      jenis_kendaraan?: 'semua' | 'mobil' | 'motor';
      origin_name?: string;
      dest_name?: string;
    }
  ): Promise<any[]> {
    const headers = getAuthHeaders();
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/generate-rute`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jenis_kendaraan: payload?.jenis_kendaraan || 'semua',
        ...(payload?.origin_name ? { origin_name: payload.origin_name } : {}),
        ...(payload?.dest_name ? { dest_name: payload.dest_name } : {}),
      }),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal menghitung rute alternatif dari layanan routing backend.');
    }
    const data = await res.json();
    return Array.isArray(data) ? data : data?.rute || [];
  },

  // ── Laporan & Pengaduan Warga ──

  async submitLaporan(
    projectId: number,
    data: LaporanCreatePayload,
    extraMeta?: {
      nama_proyek?: string;
      nama_pelapor?: string;
      email_pelapor?: string;
      judul?: string;
      kategori_aduan?: string;
      user_id?: number;
    }
  ): Promise<LaporanResponseItem> {
    const headers = getAuthHeaders();
    if (!headers['Authorization']) {
      throw new Error('Harap masuk terlebih dahulu untuk mengirim aduan warga.');
    }

    const res = await fetch(`${BASE_URL}/proyek/${projectId}/laporan`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal mengirim aduan ke server.');
    }

    const resData: LaporanResponseItem = await res.json();
    const reportId = resData.id;
    let parsedJudul = extraMeta?.judul || 'Aduan Warga';
    let parsedIsi = data.isi_laporan;
    if (!extraMeta?.judul && data.isi_laporan.includes(': ')) {
      const parts = data.isi_laporan.split(': ');
      parsedJudul = parts[0];
      parsedIsi = parts.slice(1).join(': ');
    }

    const localItem: LaporanAduan = {
      id: reportId,
      proyek_id: projectId,
      nama_proyek: extraMeta?.nama_proyek || resData?.nama_proyek || `Proyek #${projectId}`,
      user_id: extraMeta?.user_id || resData?.user_id || 1,
      nama_pelapor: extraMeta?.nama_pelapor || resData?.pelapor?.nama || 'Warga Masyarakat',
      email_pelapor: extraMeta?.email_pelapor || resData?.pelapor?.email || 'warga@civictrack.id',
      judul: parsedJudul,
      isi_laporan: parsedIsi,
      kategori_aduan: extraMeta?.kategori_aduan || 'Pengaduan Teknis Lapangan',
      status: 'menunggu',
      tanggal_lapor: new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }),
    };

    // Save to localStorage for instant cross-tab and cross-role synchronization
    try {
      const saved = localStorage.getItem('civictrack_submitted_reports');
      const list: LaporanAduan[] = saved ? JSON.parse(saved) : [];
      localStorage.setItem(
        'civictrack_submitted_reports',
        JSON.stringify([localItem, ...list.filter((item) => item.id !== localItem.id)])
      );
    } catch {
      // ignore
    }

    // Dispatch global event for instant UI update across active components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('civictrack_new_aduan', { detail: localItem }));
    }

    if (resData) return resData;

    return {
      id: reportId,
      proyek_id: projectId,
      nama_proyek: localItem.nama_proyek,
      user_id: localItem.user_id,
      isi_laporan: data.isi_laporan,
      status_tindak_lanjut: 'baru',
      created_at: new Date().toISOString(),
      pelapor: {
        id: localItem.user_id,
        nama: localItem.nama_pelapor,
        email: localItem.email_pelapor,
        role: 'warga',
      },
    };
  },

  async getAllReports(): Promise<LaporanAduan[]> {
    let backendItems: LaporanAduan[] = [];
    let backendReachable = false;
    try {
      const res = await fetch(`${BASE_URL}/laporan`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        backendReachable = true;
        const data: LaporanResponseItem[] = await res.json();
        backendItems = data.map((item) => {
          let judul = 'Aduan Warga';
          let isi = item.isi_laporan;
          if (item.isi_laporan.includes(': ')) {
            const parts = item.isi_laporan.split(': ');
            judul = parts[0];
            isi = parts.slice(1).join(': ');
          } else if (item.isi_laporan.length > 50) {
            judul = item.isi_laporan.slice(0, 47) + '...';
          }

          let statusAduan: 'menunggu' | 'diproses' | 'selesai' | 'ditolak' = 'menunggu';
          if (item.status_tindak_lanjut === 'diproses') statusAduan = 'diproses';
          else if (item.status_tindak_lanjut === 'ditanggapi') statusAduan = 'selesai';
          else if (item.status_tindak_lanjut === 'ditindaklanjuti') statusAduan = 'selesai';
          else if (item.status_tindak_lanjut === 'terverifikasi') statusAduan = 'diproses';
          else if (item.status_tindak_lanjut === 'ditolak') statusAduan = 'ditolak';

          const pet = item.penanggap?.nama || (item.ditanggapi_oleh ? `Petugas #${item.ditanggapi_oleh}` : undefined);

          return {
            id: item.id,
            proyek_id: item.proyek_id,
            nama_proyek: item.nama_proyek || `Proyek #${item.proyek_id}`,
            user_id: item.user_id,
            nama_pelapor: item.pelapor?.nama || 'Warga Masyarakat',
            email_pelapor: item.pelapor?.email || 'warga@civictrack.id',
            judul,
            isi_laporan: isi,
            kategori: item.kategori,
            kategori_aduan: labelKategoriAduan(item.kategori),
            status: statusAduan,
            tanggal_lapor: new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }),
            tanggapan_dinas: item.tanggapan_dinas || undefined,
            tanggal_tanggapan: item.tanggapan_dinas
              ? new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })
              : undefined,
            petugas_penjawab: pet,
          };
        });
      }
    } catch (err) {
      console.warn('Gagal memuat aduan dari backend:', err);
    }

    // Retrieve locally submitted reports
    let localSubmitted: LaporanAduan[] = [];
    try {
      const saved = localStorage.getItem('civictrack_submitted_reports');
      if (saved) {
        localSubmitted = JSON.parse(saved);
      }
    } catch {
      // ignore
    }

    // Prioritize locally submitted reports
    const localIds = new Set(localSubmitted.map((l) => l.id));
    const uniqueBackend = backendItems.filter((b) => !localIds.has(b.id));

    // Combine local + backend (newest first); fallback to MOCK only when backend is offline/unreachable
    const combined = [...localSubmitted, ...uniqueBackend];
    const combinedIds = new Set(combined.map((c) => c.id));
    const offlineMocks = !backendReachable
      ? MOCK_LAPORAN_WARGA.filter((m) => !combinedIds.has(m.id))
      : [];

    // Retrieve persistent replies map
    let repliesMap: Record<string, any> = {};
    try {
      const savedReplies = localStorage.getItem('civictrack_aduan_replies');
      if (savedReplies) {
        repliesMap = JSON.parse(savedReplies);
      }
    } catch {
      // ignore
    }

    const mergedReports: LaporanAduan[] = [...combined, ...offlineMocks].map((item) => {
      const reply = repliesMap[item.id] || repliesMap[String(item.id)];
      if (!reply) return item;
      return {
        ...item,
        status: reply.status || (reply.status_tindak_lanjut === 'ditanggapi' ? 'selesai' : reply.status_tindak_lanjut) || item.status,
        tanggapan_dinas: reply.tanggapan_dinas || item.tanggapan_dinas,
        tanggal_tanggapan: reply.tanggal_tanggapan || item.tanggal_tanggapan,
        petugas_penjawab: reply.petugas_penjawab || item.petugas_penjawab,
      };
    });

    return mergedReports;
  },

  async getProjectReports(projectId: number): Promise<LaporanResponseItem[]> {
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/laporan`, {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat daftar laporan proyek.');
    }

    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  async replyAduan(reportId: number, data: LaporanTanggapiPayload): Promise<LaporanResponseItem | null> {
    const headers = getAuthHeaders();
    let resData: LaporanResponseItem | null = null;
    if (headers['Authorization']) {
      try {
        const res = await fetch(`${BASE_URL}/laporan/${reportId}/tanggapi`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            status_tindak_lanjut: data.status_tindak_lanjut,
            tanggapan_dinas: data.tanggapan_dinas,
          }),
        });
        if (res.ok) {
          resData = await res.json();
        }
      } catch (err) {
        console.warn('Backend replyAduan failed:', err);
      }
    }

    const nowFormatted = new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
    const replyStatus: 'diproses' | 'selesai' | 'ditolak' | 'menunggu' =
      data.status_tindak_lanjut === 'ditanggapi'
        ? 'selesai'
        : data.status_tindak_lanjut === 'diproses'
          ? 'diproses'
          : data.status_tindak_lanjut === 'ditolak'
            ? 'ditolak'
            : 'selesai';

    // 1. Save to dedicated civictrack_aduan_replies persistent map
    try {
      const savedReplies = localStorage.getItem('civictrack_aduan_replies');
      const repliesMap = savedReplies ? JSON.parse(savedReplies) : {};
      repliesMap[reportId] = {
        status: replyStatus,
        status_tindak_lanjut: data.status_tindak_lanjut,
        tanggapan_dinas: data.tanggapan_dinas,
        tanggal_tanggapan: nowFormatted,
        petugas_penjawab: data.petugas_penjawab || 'Aparatur Pemerintah Kab. Lamongan',
      };
      localStorage.setItem('civictrack_aduan_replies', JSON.stringify(repliesMap));
    } catch {
      // ignore
    }

    // 2. Also update locally cached report in civictrack_submitted_reports if present
    try {
      const saved = localStorage.getItem('civictrack_submitted_reports');
      if (saved) {
        const list: LaporanAduan[] = JSON.parse(saved);
        const updated = list.map((item) =>
          item.id === reportId
            ? {
              ...item,
              status: replyStatus,
              tanggapan_dinas: data.tanggapan_dinas,
              tanggal_tanggapan: nowFormatted,
              petugas_penjawab: data.petugas_penjawab || item.petugas_penjawab || 'Aparatur Pemerintah Kab. Lamongan',
            }
            : item
        );
        localStorage.setItem('civictrack_submitted_reports', JSON.stringify(updated));
      }
    } catch {
      // ignore
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('civictrack_replied_aduan', {
          detail: {
            reportId,
            status: replyStatus,
            status_tindak_lanjut: data.status_tindak_lanjut,
            tanggapan_dinas: data.tanggapan_dinas,
            tanggal_tanggapan: nowFormatted,
            petugas_penjawab: data.petugas_penjawab || 'Aparatur Pemerintah Kab. Lamongan',
          },
        })
      );
    }

    return resData;
  },

  async updateLaporan(
    reportId: number,
    data: LaporanCreatePayload,
    extraMeta?: {
      judul?: string;
      kategori_aduan?: string;
    }
  ): Promise<LaporanResponseItem> {
    const headers = getAuthHeaders();
    if (!headers['Authorization']) {
      throw new Error('Harap masuk terlebih dahulu untuk mengedit pengaduan.');
    }

    const res = await fetch(`${BASE_URL}/laporan/${reportId}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal memperbarui laporan pengaduan.');
    }

    const resData: LaporanResponseItem = await res.json();

    let parsedJudul = extraMeta?.judul || 'Aduan Warga';
    let parsedIsi = data.isi_laporan;
    if (!extraMeta?.judul && data.isi_laporan.includes(': ')) {
      const parts = data.isi_laporan.split(': ');
      parsedJudul = parts[0];
      parsedIsi = parts.slice(1).join(': ');
    }

    // Update in localStorage as well
    try {
      const saved = localStorage.getItem('civictrack_submitted_reports');
      if (saved) {
        const list: LaporanAduan[] = JSON.parse(saved);
        const updated = list.map((item) =>
          item.id === reportId
            ? {
              ...item,
              judul: parsedJudul,
              isi_laporan: parsedIsi,
              kategori_aduan: extraMeta?.kategori_aduan || item.kategori_aduan,
            }
            : item
        );
        localStorage.setItem('civictrack_submitted_reports', JSON.stringify(updated));
      }
    } catch {
      // ignore
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('civictrack_updated_aduan', {
          detail: {
            id: reportId,
            judul: parsedJudul,
            isi_laporan: parsedIsi,
            kategori_aduan: extraMeta?.kategori_aduan,
          },
        })
      );
    }

    return resData;
  },

  async getReportDetail(reportId: number): Promise<LaporanAduan | null> {
    try {
      const res = await fetch(`${BASE_URL}/laporan/${reportId}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const item: LaporanResponseItem = await res.json();
        let judul = 'Aduan Warga';
        let isi = item.isi_laporan;
        if (item.isi_laporan.includes(': ')) {
          const parts = item.isi_laporan.split(': ');
          judul = parts[0];
          isi = parts.slice(1).join(': ');
        } else if (item.isi_laporan.length > 50) {
          judul = item.isi_laporan.slice(0, 47) + '...';
        }

        let statusAduan: 'menunggu' | 'diproses' | 'selesai' | 'ditolak' = 'menunggu';
        if (item.status_tindak_lanjut === 'diproses') statusAduan = 'diproses';
        else if (item.status_tindak_lanjut === 'ditanggapi') statusAduan = 'selesai';
        else if (item.status_tindak_lanjut === 'ditindaklanjuti') statusAduan = 'selesai';
        else if (item.status_tindak_lanjut === 'terverifikasi') statusAduan = 'diproses';
        else if (item.status_tindak_lanjut === 'ditolak') statusAduan = 'ditolak';

        const pet = item.penanggap?.nama || (item.ditanggapi_oleh ? `Petugas #${item.ditanggapi_oleh}` : undefined);

        return {
          id: item.id,
          proyek_id: item.proyek_id,
          nama_proyek: item.nama_proyek || `Proyek #${item.proyek_id}`,
          user_id: item.user_id,
          nama_pelapor: item.pelapor?.nama || 'Warga Masyarakat',
          email_pelapor: item.pelapor?.email || 'warga@civictrack.id',
          judul,
          isi_laporan: isi,
          kategori: item.kategori,
          kategori_aduan: labelKategoriAduan(item.kategori),
          status: statusAduan,
          tanggal_lapor: new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }),
          tanggapan_dinas: item.tanggapan_dinas || undefined,
          tanggal_tanggapan: item.tanggapan_dinas ? new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : undefined,
          petugas_penjawab: pet,
        };
      }
    } catch {
      // ignore
    }

    // Fallback to local storage if available
    try {
      const saved = localStorage.getItem('civictrack_submitted_reports');
      if (saved) {
        const list: LaporanAduan[] = JSON.parse(saved);
        const found = list.find((item) => item.id === reportId);
        if (found) return found;
      }
    } catch { }

    return null;
  },

  // ── Rating & Ulasan Warga ──

  async submitRating(
    projectId: number,
    data: RatingCreatePayload,
    extraMeta?: {
      nama_proyek?: string;
      user_id?: number;
      nama_warga?: string;
      aspek_kualitas?: number;
      aspek_ketepatan_waktu?: number;
      aspek_manfaat?: number;
    }
  ): Promise<RatingResponseItem> {
    const headers = getAuthHeaders();
    if (!headers['Authorization']) {
      throw new Error('Harap masuk terlebih dahulu untuk memberikan penilaian.');
    }

    const res = await fetch(`${BASE_URL}/proyek/${projectId}/rating`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal mengirimkan penilaian kepuasan.');
    }

    const resData: RatingResponseItem = await res.json();

    const ratingId = resData?.id || Date.now();
    const localItem: RatingUlasanItem = {
      id: ratingId,
      proyek_id: projectId,
      nama_proyek: extraMeta?.nama_proyek || resData?.nama_proyek || `Proyek #${projectId}`,
      user_id: extraMeta?.user_id || resData?.user_id || 1,
      nama_warga: extraMeta?.nama_warga || resData?.nama_user || 'Warga Masyarakat',
      bintang: resData?.skor ?? data.skor,
      komentar: resData?.komentar ?? data.komentar ?? '',
      aspek_kualitas: extraMeta?.aspek_kualitas ?? data.skor,
      aspek_ketepatan_waktu: extraMeta?.aspek_ketepatan_waktu ?? data.skor,
      aspek_manfaat: extraMeta?.aspek_manfaat ?? data.skor,
      tanggal: new Date().toISOString().split('T')[0],
    };

    // Save to localStorage for instant persistence across refreshes & tabs
    try {
      const saved = localStorage.getItem('civictrack_submitted_ratings');
      const list: RatingUlasanItem[] = saved ? JSON.parse(saved) : [];
      localStorage.setItem(
        'civictrack_submitted_ratings',
        JSON.stringify([
          localItem,
          ...list.filter((item) => item.id !== localItem.id && !(item.proyek_id === projectId && item.user_id === localItem.user_id)),
        ])
      );
    } catch {
      // ignore
    }

    // Dispatch global event for instant UI update across active components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('civictrack_new_rating', { detail: localItem }));
    }

    if (resData) return resData;

    return {
      id: ratingId,
      proyek_id: projectId,
      user_id: localItem.user_id,
      skor: localItem.bintang,
      komentar: localItem.komentar,
      created_at: new Date().toISOString(),
      nama_user: localItem.nama_warga,
      nama_proyek: localItem.nama_proyek,
    };
  },

  async getProjectRatingSummary(projectId: number): Promise<RatingSummaryResponseItem> {
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/rating`, {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat ringkasan rating.');
    }

    return await res.json();
  },

  async getProjectReviews(projectId: number): Promise<RatingResponseItem[]> {
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/ulasan`, {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat ulasan warga.');
    }

    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  async getAllReviews(): Promise<RatingUlasanItem[]> {
    let backendItems: RatingUlasanItem[] = [];
    let backendReachable = false;

    try {
      const res = await fetch(`${BASE_URL}/ulasan`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        backendReachable = true;
        const data = await res.json();
        if (Array.isArray(data)) {
          backendItems = data.map((item: any) => ({
            id: item.id,
            proyek_id: item.proyek_id,
            nama_proyek: item.nama_proyek || `Proyek #${item.proyek_id}`,
            user_id: item.user_id,
            nama_warga: item.nama_user || 'Warga Masyarakat',
            bintang: item.skor,
            komentar: item.komentar || '',
            aspek_kualitas: item.skor,
            aspek_ketepatan_waktu: item.skor,
            aspek_manfaat: item.skor,
            tanggal: item.created_at ? String(item.created_at).split('T')[0] : new Date().toISOString().split('T')[0],
          }));
        }
      }
    } catch (err) {
      console.warn('Gagal memuat ulasan dari backend:', err);
    }

    // Retrieve locally submitted ratings
    let localSubmitted: RatingUlasanItem[] = [];
    try {
      const saved = localStorage.getItem('civictrack_submitted_ratings');
      if (saved) {
        localSubmitted = JSON.parse(saved);
      }
    } catch {
      // ignore
    }

    // Merge: local first, then backend (avoid duplicates); only use MOCK when backend offline
    const localIds = new Set(localSubmitted.map((l) => l.id));
    const uniqueBackend = backendItems.filter((b) => !localIds.has(b.id));

    const combined = [...localSubmitted, ...uniqueBackend];
    const combinedIds = new Set(combined.map((c) => c.id));
    const offlineMocks = !backendReachable
      ? MOCK_RATING_ULASAN.filter((m) => !combinedIds.has(m.id))
      : [];

    return [...combined, ...offlineMocks];
  },

  // ── Evaluasi Cacat Pembangunan Pasca-Proyek ──

  async submitEvaluasi(
    projectId: number,
    data: EvaluasiCreatePayload,
    extraMeta?: {
      nama_proyek?: string;
      nama_pelapor?: string;
      lokasi_titik?: string;
      user_id?: number;
    }
  ): Promise<EvaluasiResponseItem> {
    const headers = getAuthHeaders();
    let resData: EvaluasiResponseItem | null = null;
    const evalId = Date.now();

    // Pastikan lokasi_titik tertanam dalam payload agar persisten di database
    let formattedDeskripsi = data.deskripsi.trim();
    if (extraMeta?.lokasi_titik && extraMeta.lokasi_titik.trim() && !formattedDeskripsi.startsWith('[Patokan:')) {
      formattedDeskripsi = `[Patokan: ${extraMeta.lokasi_titik.trim()}] ${formattedDeskripsi}`;
    }

    try {
      if (headers['Authorization']) {
        const res = await fetch(`${BASE_URL}/proyek/${projectId}/evaluasi`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            kategori_masalah: data.kategori_masalah,
            deskripsi: formattedDeskripsi,
          }),
        });

        if (res.ok) {
          resData = await res.json();
        }
      }
    } catch {
      // fallback offline / local
    }

    // Hitung analisis AI heuristik jika backend belum membalas atau offline
    const descLower = `${formattedDeskripsi} ${data.kategori_masalah}`.toLowerCase();
    let calculatedScore = 3;
    let calculatedAnalysis = `Analisis AI: Laporan cacat fisik pada ${extraMeta?.nama_proyek || 'proyek'}. Rekomendasi verifikasi lapangan oleh pengawas dinas.`;

    if (/ambles|amblas|runtuh|ambrol|ambruk|jebol|patah|roboh|longsor|lubang dalam|bahaya|korban|kritis|fatal/.test(descLower)) {
      calculatedScore = 5;
      calculatedAnalysis = `Tingkat Urgensi KRITIS (Skor 5/5). Terdeteksi indikasi kerusakan struktural kritis pada ${extraMeta?.nama_proyek || 'proyek'} yang berpotensi membahayakan keselamatan publik secara langsung. Diperlukan inspeksi darurat 1x24 jam oleh Dinas PUPR dan pemasangan barikade pengaman.`;
    } else if (/retak|beton|struktur|lubang|pondasi|miring|pecah|mengelupas|aspal|terkelupas|berlubang|anjlok/.test(descLower)) {
      calculatedScore = 4;
      calculatedAnalysis = `Tingkat Urgensi TINGGI (Skor 4/5). Terdeteksi degradasi struktural signifikan pada ${data.kategori_masalah}. Berisiko memperparah kerusakan jika terbebani lalu lintas harian. Rekomendasi: Pemanggilan kontraktor pelaksana untuk perbaikan garansi masa pemeliharaan (FHO).`;
    } else if (/genangan|tersumbat|saluran|drainase|endapan|sedimen|paving|gelombang|lampu|rambu/.test(descLower)) {
      calculatedScore = 3;
      calculatedAnalysis = `Tingkat Urgensi SEDANG (Skor 3/5). Penurunan fungsi drainase/utilitas pelengkap pada ${data.kategori_masalah}. Rekomendasi penjadwalan pembersihan dan normalisasi dalam agenda pemeliharaan berkala dinas teknis.`;
    }

    const localItem: EvaluasiResponseItem = resData || {
      id: evalId,
      proyek_id: projectId,
      nama_proyek: extraMeta?.nama_proyek || `Proyek #${projectId}`,
      user_id: extraMeta?.user_id || 1,
      kategori_masalah: data.kategori_masalah,
      deskripsi: formattedDeskripsi,
      skor_urgensi_ai: calculatedScore,
      ringkasan_analisis_ai: calculatedAnalysis,
      status: 'menunggu_verifikasi',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      pelapor: {
        id: extraMeta?.user_id || 1,
        nama: extraMeta?.nama_pelapor || 'Warga Masyarakat',
        email: 'warga@civictrack.id',
        role: 'warga',
      },
      status_logs: [
        {
          id: Date.now(),
          evaluasi_id: evalId,
          status_sebelumnya: null,
          status_baru: 'menunggu_verifikasi',
          diubah_oleh: extraMeta?.user_id || 1,
          catatan: 'Laporan evaluasi awal diajukan oleh warga.',
          created_at: new Date().toISOString(),
          nama_pengubah: extraMeta?.nama_pelapor || 'Warga Masyarakat',
        },
      ],
    };

    // Simpan ke localStorage agar persisten lintas refresh dan lintas role (Warga & Dinas)
    try {
      const saved = localStorage.getItem('civictrack_submitted_evaluations');
      const list: EvaluasiResponseItem[] = saved ? JSON.parse(saved) : [];
      localStorage.setItem(
        'civictrack_submitted_evaluations',
        JSON.stringify([localItem, ...list.filter((item) => item.id !== localItem.id)])
      );
    } catch {
      // ignore
    }

    // Trigger event agar dashboard dinas atau dashboard warga ter-update realtime tanpa reload
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('civictrack_new_evaluasi', { detail: localItem }));
    }

    return localItem;
  },

  async getEvaluations(filters?: { status?: string; proyek_id?: number; min_urgensi?: number }): Promise<EvaluasiResponseItem[]> {
    let apiList: EvaluasiResponseItem[] = [];
    try {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.proyek_id !== undefined) params.append('proyek_id', String(filters.proyek_id));
      if (filters?.min_urgensi !== undefined) params.append('min_urgensi', String(filters.min_urgensi));

      const url = `${BASE_URL}/evaluasi${params.toString() ? '?' + params.toString() : ''}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const data = await res.json();
        apiList = Array.isArray(data) ? data : [];
      }
    } catch {
      // ignore network errors
    }

    // Gabungkan dengan evaluasi di localStorage yang baru diajukan
    try {
      const saved = localStorage.getItem('civictrack_submitted_evaluations');
      if (saved) {
        const localList: EvaluasiResponseItem[] = JSON.parse(saved);
        const existingIds = new Set(apiList.map((e) => e.id));
        const merged = [
          ...localList.filter((e) => !existingIds.has(e.id)),
          ...apiList,
        ];
        return merged;
      }
    } catch {
      // ignore
    }

    return apiList;
  },

  async getEvaluationDetail(evalId: number): Promise<EvaluasiResponseItem> {
    try {
      const res = await fetch(`${BASE_URL}/evaluasi/${evalId}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }

    // Check localStorage fallback
    try {
      const saved = localStorage.getItem('civictrack_submitted_evaluations');
      if (saved) {
        const list: EvaluasiResponseItem[] = JSON.parse(saved);
        const found = list.find((item) => item.id === evalId);
        if (found) return found;
      }
    } catch {
      // ignore
    }

    throw new Error(`Detail evaluasi #${evalId} tidak ditemukan.`);
  },

  async verifyEvaluation(evalId: number, data: EvaluasiVerifikasiPayload): Promise<EvaluasiResponseItem> {
    const headers = getAuthHeaders();

    let backendStatus: EvaluasiStatusType = data.status;
    if (backendStatus === 'dalam_penanganan') {
      backendStatus = 'terverifikasi_perlu_tindak_lanjut';
    } else if (backendStatus === 'selesai_diperbaiki') {
      backendStatus = 'selesai_ditindaklanjuti';
    } else if (backendStatus === 'ditolak') {
      backendStatus = 'ditolak_tidak_terbukti';
    }

    let updatedResult: EvaluasiResponseItem | null = null;

    try {
      if (headers['Authorization']) {
        const res = await fetch(`${BASE_URL}/evaluasi/${evalId}/verifikasi`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            status: backendStatus,
            catatan: data.catatan,
          }),
        });
        if (res.ok) {
          updatedResult = await res.json();
        }
      }
    } catch {
      // fallback
    }

    // Update status dan catatan dinas di localStorage agar tersinkronisasi sempurna
    try {
      const saved = localStorage.getItem('civictrack_submitted_evaluations');
      if (saved) {
        const list: EvaluasiResponseItem[] = JSON.parse(saved);
        const updated = list.map((item) => {
          if (item.id === evalId) {
            return {
              ...item,
              status: backendStatus,
              status_logs: [
                ...(item.status_logs || []),
                {
                  id: Date.now(),
                  evaluasi_id: evalId,
                  status_sebelumnya: item.status,
                  status_baru: backendStatus,
                  diubah_oleh: 1,
                  catatan: data.catatan || 'Diverifikasi oleh Dinas PU',
                  created_at: new Date().toISOString(),
                  nama_pengubah: 'Admin Dinas PUPR',
                },
              ],
            };
          }
          return item;
        });
        localStorage.setItem('civictrack_submitted_evaluations', JSON.stringify(updated));
      }
    } catch {
      // ignore
    }

    // Dispatch event agar role Warga dapat langsung melihat respon dinas secara realtime
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('civictrack_evaluasi_verified', {
          detail: { id: evalId, status: backendStatus, catatan: data.catatan },
        })
      );
    }

    if (updatedResult) return updatedResult;

    return {
      id: evalId,
      proyek_id: 1,
      nama_proyek: 'Proyek Selesai',
      user_id: 1,
      kategori_masalah: 'Evaluasi Fisik',
      deskripsi: 'Evaluasi telah diverifikasi oleh dinas.',
      status: backendStatus,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  },

  async getProjectDocumentation(proyekId: number): Promise<Array<{ id: number; proyek_id: number; tahapan_id?: number; tipe_media: string; url_file: string; created_at?: string }>> {
    try {
      const res = await fetch(`${BASE_URL}/proyek/${proyekId}/dokumentasi`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },

  async uploadDokumentasi(
    proyekId: number,
    file?: File | null,
    tahapanId?: number,
    options?: {
      urlFile?: string;
      judul?: string;
      deskripsi?: string;
      onProgress?: (percent: number) => void;
    }
  ): Promise<{ id: number; url_file: string; tipe_media: string; judul?: string | null; deskripsi?: string | null } | null> {
    const token = localStorage.getItem('civictrack_token');
    const formData = new FormData();
    if (file) {
      formData.append('file', file);
    } else if (options?.urlFile) {
      formData.append('url_file', options.urlFile.trim());
    }
    if (tahapanId) {
      formData.append('tahapan_id', String(tahapanId));
    }
    if (options?.judul?.trim()) {
      formData.append('judul', options.judul.trim());
    }
    if (options?.deskripsi?.trim()) {
      formData.append('deskripsi', options.deskripsi.trim());
    }

    const endpoint = `${BASE_URL}/proyek/${proyekId}/dokumentasi`;

    if (options?.onProgress && typeof XMLHttpRequest !== 'undefined') {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', endpoint);
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            options.onProgress?.(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              options.onProgress?.(100);
              resolve(JSON.parse(xhr.responseText));
            } catch {
              resolve(null);
            }
          } else {
            let msg = `Gagal mengunggah berkas dokumentasi (HTTP ${xhr.status}).`;
            try {
              const errBody = JSON.parse(xhr.responseText);
              if (errBody?.detail) msg = String(errBody.detail);
            } catch {}
            reject(new Error(msg));
          }
        };
        xhr.onerror = () => {
          reject(new Error('Koneksi ke server gagal saat mengunggah dokumentasi.'));
        };
        xhr.send(formData);
      });
    }

    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: formData,
      });
      if (!res.ok) {
        await handleApiError(res, 'Gagal mengunggah berkas dokumentasi fisik');
      }
      return await res.json();
    } catch (err) {
      console.warn('Backend uploadDokumentasi failed or unavailable, fallback to local media URL:', err);
      return null;
    }
  },

  async getVisionHistory(proyekId: number, dokId: number): Promise<VisionHistory[]> {
    const token = localStorage.getItem('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${BASE_URL}/proyek/${proyekId}/dokumentasi/${dokId}/analisis`, { headers });
    if (!res.ok) await handleApiError(res, 'Gagal memuat riwayat pemeriksaan Vision AI');
    return res.json();
  },

  async analyzePhoto(proyekId: number, dokId: number): Promise<VisionResult> {
    const token = localStorage.getItem('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${BASE_URL}/proyek/${proyekId}/dokumentasi/${dokId}/analisis`, {
      method: 'POST',
      headers,
    });
    if (!res.ok) await handleApiError(res, 'Pemeriksaan Vision AI gagal');
    return res.json();
  },

  async recordVisionReview(
    proyekId: number,
    dokId: number,
    analisisId: number,
    payload: { keputusan: VisionDecisionChoice; alasan: string; sebelumnya: number | null }
  ): Promise<VisionDecision> {
    const token = localStorage.getItem('civictrack_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(
      `${BASE_URL}/proyek/${proyekId}/dokumentasi/${dokId}/analisis/${analisisId}/verifikasi`,
      { method: 'POST', headers, body: JSON.stringify(payload) }
    );
    if (!res.ok) await handleApiError(res, 'Gagal menyimpan keputusan petugas');
    return res.json();
  },

  async getVisionFindings(): Promise<VisionFinding[]> {
    const token = localStorage.getItem('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${BASE_URL}/proyek/vision/temuan`, { headers });
    if (!res.ok) await handleApiError(res, 'Gagal memuat temuan Vision AI');
    return res.json();
  },

  async getLaporanHistory(reportId: number): Promise<LaporanStatusLogItem[]> {
    const res = await fetch(`${BASE_URL}/laporan/${reportId}/riwayat`);
    if (!res.ok) return [];
    return res.json();
  },

  async getProjectDokumentasi(proyekId: number): Promise<Array<{
    id: number;
    proyek_id: number;
    tahapan_id: number | null;
    nama_tahap: string | null;
    judul: string | null;
    deskripsi: string | null;
    tipe_media: string;
    url_file: string;
    created_at: string;
  }>> {
    const res = await fetch(`${BASE_URL}/proyek/${proyekId}/dokumentasi`);
    if (!res.ok) return [];
    return res.json();
  },

  async getSavedRoutes(userId?: number): Promise<SavedRouteItem[]> {
    const token = safeGetLocalStorage('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let currentUserId = userId;
    if (!currentUserId) {
      const userStr = safeGetLocalStorage('civictrack_user');
      if (userStr) {
        try {
          const u = JSON.parse(userStr);
          if (u?.id) currentUserId = u.id;
        } catch {}
      }
    }

    // Jika pengguna TIDAK LOGIN, rute tersimpan harus KOSONG (tidak boleh melihat rute user lain)
    if (!token && !currentUserId) {
      return [];
    }

    const userKey = currentUserId ? `civictrack_saved_routes_user_${currentUserId}` : null;

    try {
      if (token) {
        const res = await fetch(`${BASE_URL}/rute-tersimpan`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (userKey) {
            safeSetLocalStorage(userKey, JSON.stringify(data));
          }
          return data;
        }
      }
    } catch {
      // Offline fallback
    }

    if (userKey) {
      const local = safeGetLocalStorage(userKey);
      return local ? JSON.parse(local) : [];
    }
    return [];
  },

  async saveRoute(payload: SaveRoutePayload, userId?: number): Promise<SavedRouteItem> {
    const token = safeGetLocalStorage('civictrack_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let currentUserId = userId;
    if (!currentUserId) {
      const userStr = safeGetLocalStorage('civictrack_user');
      if (userStr) {
        try {
          const u = JSON.parse(userStr);
          if (u?.id) currentUserId = u.id;
        } catch {}
      }
    }

    // WAJIB LOGIN: Pengguna yang belum login TIDAK BISA menyimpan rute harian
    if (!token && !currentUserId) {
      throw new Error('Anda harus login terlebih dahulu untuk menyimpan rute harian.');
    }

    const userKey = currentUserId ? `civictrack_saved_routes_user_${currentUserId}` : null;

    try {
      if (token) {
        const res = await fetch(`${BASE_URL}/rute-tersimpan`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (userKey) {
            const local = safeGetLocalStorage(userKey);
            const list: SavedRouteItem[] = local ? JSON.parse(local) : [];
            safeSetLocalStorage(userKey, JSON.stringify([data, ...list.filter((r) => r.id !== data.id)]));
          }
          return data;
        }
        if (res.status === 400 || res.status === 422) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || 'Batas maksimal 3 rute harian telah tercapai.');
        }
        if (res.status === 401) {
          throw new Error('Sesi Anda telah berakhir. Silakan login kembali untuk menyimpan rute.');
        }
      }
    } catch (e: any) {
      if (e?.message && (e.message.includes('maksimal') || e.message.includes('Batas') || e.message.includes('login') || e.message.includes('Sesi'))) {
        throw e;
      }
    }

    if (!currentUserId) {
      throw new Error('Anda harus login terlebih dahulu untuk menyimpan rute harian.');
    }

    if (userKey) {
      const local = safeGetLocalStorage(userKey);
      const list: SavedRouteItem[] = local ? JSON.parse(local) : [];
      if (list.length >= 3) {
        throw new Error('Batas maksimal 3 rute harian telah tercapai. Hapus salah satu rute terlebih dahulu.');
      }
      const newRoute: SavedRouteItem = {
        id: Date.now(),
        user_id: currentUserId,
        nama_rute: payload.nama_rute,
        koordinat_asal: payload.koordinat_asal,
        koordinat_tujuan: payload.koordinat_tujuan,
        polyline_data: payload.polyline_data,
        moda_transportasi: payload.moda_transportasi || 'mobil',
        jarak_km: payload.jarak_km || null,
        estimasi_menit: payload.estimasi_menit || null,
        catatan: payload.catatan || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      safeSetLocalStorage(userKey, JSON.stringify([newRoute, ...list]));
      return newRoute;
    }

    throw new Error('Gagal menyimpan rute harian.');
  },

  async deleteSavedRoute(id: number, userId?: number): Promise<{ success: boolean; message: string }> {
    const token = safeGetLocalStorage('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let currentUserId = userId;
    if (!currentUserId) {
      const userStr = safeGetLocalStorage('civictrack_user');
      if (userStr) {
        try {
          const u = JSON.parse(userStr);
          if (u?.id) currentUserId = u.id;
        } catch {}
      }
    }

    const userKey = currentUserId ? `civictrack_saved_routes_user_${currentUserId}` : null;

    try {
      if (token) {
        const res = await fetch(`${BASE_URL}/rute-tersimpan/${id}`, {
          method: 'DELETE',
          headers,
        });
        if (res.ok) {
          if (userKey) {
            const local = safeGetLocalStorage(userKey);
            if (local) {
              const list: SavedRouteItem[] = JSON.parse(local);
              safeSetLocalStorage(userKey, JSON.stringify(list.filter((r) => r.id !== id)));
            }
          }
          return await res.json();
        }
      }
    } catch {
      // Offline fallback
    }

    if (userKey) {
      const local = safeGetLocalStorage(userKey);
      if (local) {
        const list: SavedRouteItem[] = JSON.parse(local);
        safeSetLocalStorage(userKey, JSON.stringify(list.filter((r) => r.id !== id)));
      }
    }
    return { success: true, message: 'Rute tersimpan berhasil dihapus.' };
  },

  async getLeadTimeAdvantage(): Promise<LeadTimeAdvantageData | null> {
    const token = safeGetLocalStorage('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const res = await fetch(`${BASE_URL}/statistik/lead-time-advantage`, { headers });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Backend unreachable
    }
    return null;
  },

  // ── ALUR PERSETUJUAN (B: APBD, A: Revisi Jadwal, C: Bukti Perbaikan FHO) ──

  async getApprovalSummary(): Promise<ApprovalSummary> {
    const res = await fetch(`${BASE_URL}/persetujuan/ringkasan`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat ringkasan persetujuan.');
    }
    return await res.json();
  },

  async submitApbdPengajuan(
    projectId: number,
    payload: {
      anggaran?: number;
      sumber_dana?: string;
      nomor_kontrak_lpse?: string;
      alasan: string;
    }
  ): Promise<ApbdPengajuanItem> {
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/apbd/pengajuan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal mengirim pengajuan perubahan APBD.');
    }
    return await res.json();
  },

  async listApbdPengajuan(params?: { status?: string; proyek_id?: number }): Promise<ApbdPengajuanItem[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.proyek_id) qs.set('proyek_id', String(params.proyek_id));
    const url = `${BASE_URL}/apbd/pengajuan${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { headers: getAuthHeaders() });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat daftar pengajuan APBD.');
    }
    return await res.json();
  },

  async decideApbdPengajuan(
    id: number,
    payload: { keputusan: 'setujui' | 'tolak'; alasan?: string }
  ): Promise<ApbdPengajuanItem> {
    const res = await fetch(`${BASE_URL}/apbd/pengajuan/${id}/keputusan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memproses keputusan pengajuan APBD.');
    }
    return await res.json();
  },

  async getApbdPublicHistory(projectId: number): Promise<ApbdRiwayatPublikItem[]> {
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/apbd/riwayat-publik`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  async submitRevisiJadwalPengajuan(
    projectId: number,
    payload: { target_baru: string; alasan: string; lampiran?: File | null }
  ): Promise<RevisiJadwalPengajuanItem> {
    const token = safeGetLocalStorage('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const fd = new FormData();
    fd.append('target_baru', payload.target_baru);
    fd.append('alasan', payload.alasan);
    if (payload.lampiran) {
      fd.append('lampiran', payload.lampiran);
    }

    const res = await fetch(`${BASE_URL}/proyek/${projectId}/revisi-jadwal/pengajuan`, {
      method: 'POST',
      headers,
      body: fd,
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal mengirim pengajuan revisi jadwal.');
    }
    return await res.json();
  },

  async listRevisiJadwalPengajuan(params?: { status?: string; proyek_id?: number }): Promise<RevisiJadwalPengajuanItem[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.proyek_id) qs.set('proyek_id', String(params.proyek_id));
    const url = `${BASE_URL}/revisi-jadwal/pengajuan${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, { headers: getAuthHeaders() });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memuat daftar pengajuan revisi jadwal.');
    }
    return await res.json();
  },

  async decideRevisiJadwalPengajuan(
    id: number,
    payload: { keputusan: 'setujui' | 'tolak'; alasan?: string }
  ): Promise<RevisiJadwalPengajuanItem> {
    const res = await fetch(`${BASE_URL}/revisi-jadwal/pengajuan/${id}/keputusan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memproses keputusan revisi jadwal.');
    }
    return await res.json();
  },

  async getRevisiJadwalPublic(projectId: number): Promise<RevisiJadwalPublikItem[]> {
    const res = await fetch(`${BASE_URL}/proyek/${projectId}/revisi-jadwal/publik`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  async scheduleFhoRepair(evalId: number, catatan: string): Promise<{ id: number; status: string; catatan: string }> {
    const res = await fetch(`${BASE_URL}/evaluasi/${evalId}/jadwal`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ catatan }),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal menjadwalkan perbaikan FHO.');
    }
    return await res.json();
  },

  async submitFhoAfterProof(
    evalId: number,
    payload: { catatan: string; file: File }
  ): Promise<{ id: number; status: string; url_file: string; perbaikan_selesai_at: string }> {
    const token = safeGetLocalStorage('civictrack_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const fd = new FormData();
    fd.append('catatan', payload.catatan);
    fd.append('file', payload.file);

    const res = await fetch(`${BASE_URL}/evaluasi/${evalId}/bukti-sesudah`, {
      method: 'POST',
      headers,
      body: fd,
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal mengunggah foto sesudah perbaikan FHO.');
    }
    return await res.json();
  },

  async confirmFhoByReporter(
    evalId: number,
    payload: { keputusan: 'sudah_beres' | 'belum_beres'; alasan?: string }
  ): Promise<{ id: number; status: string; konfirmasi_warga: string; alasan_warga: string }> {
    const res = await fetch(`${BASE_URL}/evaluasi/${evalId}/konfirmasi-warga`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal mengirim konfirmasi hasil perbaikan.');
    }
    return await res.json();
  },

  async decideFhoByPimpinan(
    evalId: number,
    payload: { keputusan: 'tutup' | 'kembalikan'; alasan?: string }
  ): Promise<{ id: number; status: string }> {
    const res = await fetch(`${BASE_URL}/evaluasi/${evalId}/keputusan-pimpinan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await handleApiError(res, 'Gagal memproses keputusan penutupan FHO.');
    }
    return await res.json();
  },

  async getFhoDokumentasi(evalId: number): Promise<FhoDokumentasiItem[]> {
    const res = await fetch(`${BASE_URL}/evaluasi/${evalId}/dokumentasi`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },
};
