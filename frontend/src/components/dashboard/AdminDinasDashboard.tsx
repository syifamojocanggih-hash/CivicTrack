import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { offsetJakartaDateISO } from '../../utils/dateFormat';
import {
  MessageSquare,
  Wrench,
  Plus,
  CheckCircle2,
  ChevronDown,
  Search,
  Sparkles,
  Check,
  AlertTriangle,
  Clock,
  ShieldCheck,
  RefreshCw,
  CheckCheck,
  Eye,
  EyeOff,
  Edit3,
  X,
  AlertCircle,
  Film,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import type {
  UserProfile,
  ProyekItem,
  LaporanAduan,
  EvaluasiCacatItem,
  LinimasaTahap,
  DokumentasiProyek,
  ProyekKategori,
  ProyekStatus,
  EvaluasiStatusType,
} from '../../types';
import {
  MOCK_LAPORAN_WARGA,
  MOCK_EVALUASI_CACAT,
  MOCK_DOKUMENTASI_PROYEK,
} from '../../data/dashboardMockData';
import { apiService } from '../../services/api';
import { MiniMapOverview } from './MiniMapOverview';
import { DelayMonitoringPanel } from './DelayMonitoringPanel';
import { FhoWorkflowPanel } from './FhoWorkflowPanel';
import { LocationPickerMap } from '../LocationPickerMap';
import { WILAYAH_DATA } from '../../data/geoWilayahData';
import {
  findWilayahByCoordinates,
  findCoordinatesByDesa,
} from '../../utils/spatial';
import {
  getProjectTimelineStages,
  saveProjectTimelineStages,
  broadcastProjectUpdate,
  broadcastProjectDeletion,
} from '../../utils/projectConsistency';
import { getProjectTechnicalDetails } from '../../utils/projectTechnicalData';
import { canAdminManageProject } from '../../utils/adminOwnership';
import { REAL_PROJECT_IMAGES } from '../../utils/projectImages';
import { VisionReview } from './VisionReview';
import type { LaporanStatusLogItem } from '../../types';

const KECAMATAN_ID_MAP: Record<string, number> = {
  'Kecamatan Sukorame': 2,
  'Kecamatan Bluluk': 3,
  'Kecamatan Modo': 4,
  'Kecamatan Ngimbang': 5,
  'Kecamatan Babat': 6,
  'Kecamatan Kedungpring': 7,
  'Kecamatan Brondong': 8,
  'Kecamatan Laren': 9,
  'Kecamatan Sekaran': 10,
  'Kecamatan Maduran': 11,
  'Kecamatan Sambeng': 12,
  'Kecamatan Sugio': 13,
  'Kecamatan Pucuk': 14,
  'Kecamatan Paciran': 15,
  'Kecamatan Solokuro': 16,
  'Kecamatan Mantup': 17,
  'Kecamatan Sukodadi': 18,
  'Kecamatan Karanggeneng': 19,
  'Kecamatan Kembangbahu': 20,
  'Kecamatan Kalitengah': 21,
  'Kecamatan Turi': 22,
  'Kecamatan Lamongan (Kota)': 23,
  'Kecamatan Tikung': 24,
  'Kecamatan Karangbinangun': 25,
  'Kecamatan Deket': 26,
  'Kecamatan Glagah': 27,
  'Kecamatan Sarirejo': 28,
};

export const KECAMATAN_CODE_MAP: Record<string, string> = {
  'Kecamatan Sukorame': 'SKR',
  'Kecamatan Bluluk': 'BLK',
  'Kecamatan Modo': 'MDO',
  'Kecamatan Ngimbang': 'NGB',
  'Kecamatan Babat': 'BBT',
  'Kecamatan Kedungpring': 'KDP',
  'Kecamatan Brondong': 'BRD',
  'Kecamatan Laren': 'LRN',
  'Kecamatan Sekaran': 'SKN',
  'Kecamatan Maduran': 'MDR',
  'Kecamatan Sambeng': 'SMB',
  'Kecamatan Sugio': 'SGO',
  'Kecamatan Pucuk': 'PCK',
  'Kecamatan Paciran': 'PCR',
  'Kecamatan Solokuro': 'SLK',
  'Kecamatan Mantup': 'MTP',
  'Kecamatan Sukodadi': 'SKD',
  'Kecamatan Karanggeneng': 'KGN',
  'Kecamatan Kembangbahu': 'KBH',
  'Kecamatan Kalitengah': 'KTG',
  'Kecamatan Turi': 'TUR',
  'Kecamatan Lamongan (Kota)': 'LMG',
  'Kecamatan Tikung': 'TKG',
  'Kecamatan Karangbinangun': 'KBN',
  'Kecamatan Deket': 'DKT',
  'Kecamatan Glagah': 'GLG',
  'Kecamatan Sarirejo': 'SRJ',
};

export const TEMPLATE_TANGGAPAN = [
  {
    label: '⚡ Instruksi Lapangan Segera',
    text: 'Terima kasih atas laporan dan masukan yang disampaikan. Tim pengawas lapangan dinas teknis telah diinstruksikan untuk melakukan inspeksi langsung bersama kontraktor pelaksana guna penanganan perbaikan dalam waktu 1x24 jam.',
  },
  {
    label: '💧 Penyiraman & Reduksi Debu',
    text: 'Laporan Anda telah kami terima. Dinas telah menginstruksikan rekanan pelaksana untuk menambah frekuensi penyiraman jalan minimal 4 kali sehari dan memasang jaring penahan debu di sekitar pemukiman warga.',
  },
  {
    label: '🛠️ Perbaikan Kualitas / Aspal',
    text: 'Dinas Pekerjaan Umum telah meninjau titik kerusakan yang dilaporkan. Perataan ulang dan penambalan lapisan aspal (overlay) sedang dijadwalkan oleh unit pemeliharaan dan kontraktor penanggung jawab.',
  },
  {
    label: '✅ Penyelesaian Tuntas',
    text: 'Tindak lanjut atas keluhan ini telah diselesaikan oleh tim teknis lapangan. Hasil perbaikan telah diverifikasi oleh pengawas dinas dan saat ini akses jalan kembali normal serta aman dilalui warga.',
  },
];

export const DAFTAR_DINAS_LAMONGAN = [
  { id: 1, nama: 'Dinas Pekerjaan Umum Bina Marga Kabupaten Lamongan', singkatan: 'Dinas PU Bina Marga' },
  { id: 2, nama: 'Dinas Perumahan Rakyat, Kawasan Permukiman dan Cipta Karya Kabupaten Lamongan', singkatan: 'Dinas PRKPCK' },
  { id: 3, nama: 'Dinas Lingkungan Hidup Kabupaten Lamongan', singkatan: 'Dinas Lingkungan Hidup' },
  { id: 4, nama: 'Dinas Sumber Daya Air Kabupaten Lamongan', singkatan: 'Dinas Sumber Daya Air' },
  { id: 5, nama: 'Dinas Kesehatan Kabupaten Lamongan', singkatan: 'Dinas Kesehatan' },
];

export function abbreviateDesa(desaName: string): string {
  const clean = desaName.replace(/Kelurahan|Desa/gi, '').trim().toUpperCase();
  const consonants = clean.replace(/[^BCDFGHJKLMNPQRSTVWXYZ]/g, '');
  if (consonants.length >= 3) return consonants.slice(0, 3);
  const letters = clean.replace(/[^A-Z]/g, '');
  return (letters + 'XXX').slice(0, 3);
}

export function generateProjectSerialNumber(
  kecName: string,
  desaName: string | undefined,
  skala: 'skala_desa' | 'skala_kecamatan',
  projectList: ProyekItem[]
): string {
  const kecCode = KECAMATAN_CODE_MAP[kecName] || 'LMG';
  let prefix = kecCode;
  if (skala === 'skala_desa' && desaName && desaName !== 'Semua Desa / Kelurahan' && desaName !== 'Seluruh Wilayah Kecamatan') {
    prefix = `${kecCode}-${abbreviateDesa(desaName)}`;
  }
  const count = projectList.filter((p) => p.kode_proyek && p.kode_proyek.startsWith(prefix)).length;
  const seq = count + 1;
  return `${prefix}-${String(seq).padStart(3, '0')}`;
}

export function generateRandomAccessKey(): string {
  const pin = Math.floor(10000 + Math.random() * 90000);
  return `PJ-${pin}`;
}

export const PRESET_PROJECT_CODES: Record<number, { kode: string; pin: string }> = {
  1: { kode: 'SKD-SKD-001', pin: 'PJ-48291' },
  2: { kode: 'PCK-PCK-002', pin: 'PJ-73054' },
  3: { kode: 'SGO-GDL-003', pin: 'PJ-29518' },
  4: { kode: 'BBT-BBT-004', pin: 'PJ-61842' },
  5: { kode: 'DKT-SDR-005', pin: 'PJ-94107' },
  6: { kode: 'TUR-TUR-006', pin: 'PJ-15639' },
  7: { kode: 'BRD-BRD-007', pin: 'PJ-82475' },
  8: { kode: 'SMB-ARD-008', pin: 'PJ-37920' },
  9: { kode: 'SKR-SKR-009', pin: 'PJ-50361' },
  10: { kode: 'LRN-PLG-010', pin: 'PJ-66183' },
  11: { kode: 'TKG-WNK-011', pin: 'PJ-21947' },
  12: { kode: 'MDO-MJR-012', pin: 'PJ-88512' },
  13: { kode: 'KBN-KUR-013', pin: 'PJ-55219' },
  14: { kode: 'KBN-KUR-014', pin: 'PJ-31604' },
  15: { kode: 'KTG-PCG-015', pin: 'PJ-90731' },
  16: { kode: 'LMG-SKR-016', pin: 'PJ-46982' },
  17: { kode: 'SGO-KDB-017', pin: 'PJ-62415' },
  18: { kode: 'KGN-KGN-018', pin: 'PJ-39046' },
  19: { kode: 'BBT-BBT-019', pin: 'PJ-70523' },
  20: { kode: 'KBN-KUR-020', pin: 'PJ-14928' },
  21: { kode: 'BRD-BRD-021', pin: 'PJ-95264' },
  22: { kode: 'LMG-BNJ-022', pin: 'PJ-27401' },
  23: { kode: 'LMG-SKR-023', pin: 'PJ-63817' },
  24: { kode: 'DKT-SDR-024', pin: 'PJ-41795' },
  25: { kode: 'LMG-JTS-025', pin: 'PJ-78149' },
  26: { kode: 'BBT-BBT-026', pin: 'PJ-33587' },
  27: { kode: 'MDR-PNG-027', pin: 'PJ-69412' },
  28: { kode: 'SLK-SLK-028', pin: 'PJ-84620' },
  29: { kode: 'BRD-BRD-029', pin: 'PJ-52903' },
  30: { kode: 'NGB-NGB-030', pin: 'PJ-16378' },
  31: { kode: 'SKD-BNJ-031', pin: 'PJ-43069' },
  32: { kode: 'KBN-BLW-032', pin: 'PJ-24188' },
  33: { kode: 'SKR-SKR-033', pin: 'PJ-81390' },
  34: { kode: 'PCR-PCR-034', pin: 'PJ-77426' },
  35: { kode: 'LMG-PLW-035', pin: 'PJ-19853' },
};

export function getProjectEffectiveCode(proj: ProyekItem): string {
  if (proj.kode_proyek && proj.kode_proyek.trim() !== '') return proj.kode_proyek;
  if (PRESET_PROJECT_CODES[proj.id]) return PRESET_PROJECT_CODES[proj.id].kode;
  const kecCode = KECAMATAN_CODE_MAP[proj.nama_wilayah || ''] || 'LMG';
  const desaCode = abbreviateDesa(proj.nama_desa || 'DES');
  return `${kecCode}-${desaCode}-${String(proj.id).padStart(3, '0')}`;
}

export function getProjectEffectivePin(proj: ProyekItem): string {
  if (proj.kode_akses && proj.kode_akses.trim() !== '') return proj.kode_akses;
  if (PRESET_PROJECT_CODES[proj.id]) return PRESET_PROJECT_CODES[proj.id].pin;
  return `PJ-${10000 + (proj.id * 1111) % 90000}`;
}

interface AdminDinasDashboardProps {
  currentUser: UserProfile;
  projects: ProyekItem[];
  onOpenProjectDetail: (project: ProyekItem) => void;
  activeSection?: string;
  onSelectSection?: (section: string) => void;
  onOpenMapExplorer?: () => void;
  onProjectCreated?: (project: ProyekItem) => void;
  onProjectUpdated?: (project: ProyekItem) => void;
  createModalOnly?: boolean;
  onCloseCreateModal?: () => void;
}

const renderPortal = (modal: React.ReactNode) => {
  if (typeof document === 'undefined') return modal;
  return createPortal(modal, document.body);
};

export const AdminDinasDashboard: React.FC<AdminDinasDashboardProps> = ({
  currentUser,
  projects,
  onOpenProjectDetail,
  activeSection,
  onSelectSection,
  onOpenMapExplorer,
  onProjectCreated,
  onProjectUpdated,
  createModalOnly = false,
  onCloseCreateModal,
}) => {
  const activeTab = (activeSection as any) || 'proyek';

  // Local state for projects management
  const [projectList, setProjectList] = useState<ProyekItem[]>(projects);
  const [searchProj, setSearchProj] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('semua');
  const [focusedMapProjectId, setFocusedMapProjectId] = useState<number | null>(null);
  const [showAllKeys, setShowAllKeys] = useState(false);
  const [revealedKeyIds, setRevealedKeyIds] = useState<Record<number, boolean>>({});
  const [showEditPin, setShowEditPin] = useState(false);

  React.useEffect(() => {
    setProjectList(projects);
  }, [projects]);

  // Modal new project
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [isSubmittingNewProj, setIsSubmittingNewProj] = useState(false);
  const [createProjError, setCreateProjError] = useState<string | null>(null);
  const [desaOptions, setDesaOptions] = useState<Array<{ id: number; nama_wilayah: string }>>([
    { id: 400, nama_wilayah: 'Kelurahan Jetis' },
    { id: 394, nama_wilayah: 'Kelurahan Sukorejo' },
    { id: 395, nama_wilayah: 'Kelurahan Sukomulyo' },
    { id: 396, nama_wilayah: 'Kelurahan Sidoharjo' },
    { id: 397, nama_wilayah: 'Kelurahan Tumenggungan' },
    { id: 398, nama_wilayah: 'Kelurahan Sidokumpul' },
    { id: 399, nama_wilayah: 'Kelurahan Tlogoanyar' },
    { id: 401, nama_wilayah: 'Kelurahan Banjarmendalan' },
    { id: 410, nama_wilayah: 'Desa Plosowahyu' },
    { id: 412, nama_wilayah: 'Desa Made' },
  ]);
  const [isLoadingDesa, setIsLoadingDesa] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [docSearch, setDocSearch] = useState('');
  const [docFilterProyek, setDocFilterProyek] = useState('semua');
  const [docFilterTahap, setDocFilterTahap] = useState('semua');
  const [docFilterTipe, setDocFilterTipe] = useState<'semua' | 'foto' | 'video'>('semua');
  const [selectedDocDetail, setSelectedDocDetail] = useState<DokumentasiProyek | null>(null);
  const [isDocZoomed, setIsDocZoomed] = useState(false);

  const [newProjectForm, setNewProjectForm] = useState({
    nama_proyek: '',
    kategori: 'jalan' as ProyekKategori,
    deskripsi: '',
    anggaran: 5000000000,
    status: 'berjalan' as ProyekStatus,
    tanggal_mulai: new Date().toISOString().split('T')[0],
    estimasi_selesai: new Date(Date.now() + 180 * 86400000).toISOString().split('T')[0],
    progres_persen: 0,
    skala_proyek: 'skala_desa' as 'skala_desa' | 'skala_kecamatan',
    nama_wilayah: 'Kecamatan Lamongan (Kota)',
    nama_desa: 'Kelurahan Jetis',
    desa_id: 400 as number | null,
    kode_proyek: 'LMG-JTS-001',
    kode_akses: 'PJ-' + Math.floor(10000 + Math.random() * 90000),
    latitude: -7.1197,
    longitude: 112.4150,
    nama_dinas: currentUser.nama_dinas || 'Dinas Pekerjaan Umum Bina Marga Kabupaten Lamongan',
    dinas_id: currentUser.dinas_id || 1,
    tahap_terkini: 'Pembersihan & Pengukuran Lahan',
    is_published: true,
    pejabat_pembuat_komitmen: '',
    kontraktor_pelaksana: '',
    konsultan_pengawas: '',
    kepala_mandor: '',
    nomor_kontrak_lpse: '',
    sumber_dana: 'APBD Kab. Lamongan',
  });

  // State Gerbang Verifikasi Penanggung Jawab Proyek
  const [unlockedProject, setUnlockedProject] = useState<ProyekItem | null>(() => {
    try {
      const saved = sessionStorage.getItem('civictrack_pj_unlocked_project');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            ...parsed,
            kategori: parsed.kategori || 'jalan',
            anggaran: Number(parsed.anggaran) || 0,
            status: parsed.status || 'berjalan',
            progres_persen: Number(parsed.progres_persen) || 0,
            nama_wilayah: parsed.nama_wilayah || 'Kabupaten Lamongan',
            nama_proyek: parsed.nama_proyek || 'Proyek Pembangunan',
          };
        }
      }
    } catch (e) {
      // ignore
    }
    return null;
  });
  const [gateCode, setGateCode] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [showGatePassword, setShowGatePassword] = useState(false);
  const [isVerifyingGate, setIsVerifyingGate] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  // Helper copy text ke clipboard
  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopyFeedback(label);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  // Buka modal input proyek baru dengan kode seri & pin segar
  const handleOpenNewProjectModal = () => {
    const nextPin = generateRandomAccessKey();
    const nextCode = generateProjectSerialNumber(
      newProjectForm.nama_wilayah,
      newProjectForm.skala_proyek === 'skala_desa' ? newProjectForm.nama_desa : undefined,
      newProjectForm.skala_proyek,
      projectList
    );
    setNewProjectForm((prev) => ({
      ...prev,
      kode_proyek: nextCode,
      kode_akses: nextPin,
    }));
    setIsNewProjectModalOpen(true);
  };

  // Buka langsung form Input Proyek Baru jika diarahkan dari tombol header Pimpinan
  const wasCreateModalOpenRef = useRef(false);
  useEffect(() => {
    if (createModalOnly) {
      handleOpenNewProjectModal();
      return;
    }
    const consumeOpenIntent = () => {
      try {
        if (sessionStorage.getItem('civictrack_open_new_project') === '1') {
          sessionStorage.removeItem('civictrack_open_new_project');
          handleOpenNewProjectModal();
        }
      } catch {
        // ignore storage errors
      }
    };
    consumeOpenIntent();
    window.addEventListener('civictrack_open_new_project', consumeOpenIntent);
    return () => window.removeEventListener('civictrack_open_new_project', consumeOpenIntent);
  }, [createModalOnly]);

  useEffect(() => {
    if (!createModalOnly) return;
    if (isNewProjectModalOpen) {
      wasCreateModalOpenRef.current = true;
    } else if (wasCreateModalOpenRef.current) {
      wasCreateModalOpenRef.current = false;
      onCloseCreateModal?.();
    }
  }, [createModalOnly, isNewProjectModalOpen, onCloseCreateModal]);

  const projectListRef = useRef(projectList);
  useEffect(() => {
    projectListRef.current = projectList;
  }, [projectList]);

  // Muat daftar desa ketika kecamatan berubah
  useEffect(() => {
    const namaWilayah = newProjectForm.nama_wilayah;
    const kecId = KECAMATAN_ID_MAP[namaWilayah];
    if (!kecId) return;

    const applyDesaList = (list: { id: number; nama_wilayah: string }[]) => {
      setDesaOptions(list);
      if (list.length === 0) return;
      setNewProjectForm((prev) => {
        if (prev.skala_proyek !== 'skala_desa') return prev;
        const matchedDesa = list.find(
          (d) =>
            d.id === prev.desa_id ||
            d.nama_wilayah.toLowerCase() === (prev.nama_desa || '').toLowerCase()
        );
        const selectedDesa = matchedDesa || list[0];
        const newCode = generateProjectSerialNumber(
          namaWilayah,
          selectedDesa.nama_wilayah,
          'skala_desa',
          projectListRef.current
        );
        return {
          ...prev,
          desa_id: selectedDesa.id,
          nama_desa: selectedDesa.nama_wilayah,
          kode_proyek: newCode,
        };
      });
    };

    const getFallbackDesaList = () => {
      const matched = WILAYAH_DATA.kecamatanList.find((k) => k.nama === namaWilayah);
      if (!matched?.desaList) return [];
      return matched.desaList
        .filter((d) => d !== 'Semua Desa / Kelurahan')
        .map((d, idx) => ({ id: 9000 + idx, nama_wilayah: d }));
    };

    if (typeof apiService.getWilayahList === 'function') {
      setIsLoadingDesa(true);
      apiService
        .getWilayahList('desa', kecId)
        .then((res) => {
          if (res && res.length > 0) {
            applyDesaList(res.map((d) => ({ id: d.id, nama_wilayah: d.nama_wilayah })));
          } else {
            const fallbackList = getFallbackDesaList();
            if (fallbackList.length > 0) applyDesaList(fallbackList);
          }
        })
        .catch(() => {
          const fallbackList = getFallbackDesaList();
          if (fallbackList.length > 0) applyDesaList(fallbackList);
        })
        .finally(() => {
          setIsLoadingDesa(false);
        });
    } else {
      const fallbackList = getFallbackDesaList();
      if (fallbackList.length > 0) applyDesaList(fallbackList);
    }
  }, [newProjectForm.nama_wilayah]);

  // Sinkronisasi otomatis saat user memilih titik di peta (klik/geser marker) atau ketik koordinat
  const handleMapLocationChange = ({ lat, lng }: { lat: number; lng: number }) => {
    const detected = findWilayahByCoordinates(lat, lng);
    const targetKecamatan = detected.kecamatan;
    const targetDesa = detected.desa || newProjectForm.nama_desa;
    const targetDesaId = detected.desaId || newProjectForm.desa_id;

    const newCode = generateProjectSerialNumber(
      targetKecamatan,
      newProjectForm.skala_proyek === 'skala_desa' ? targetDesa : undefined,
      newProjectForm.skala_proyek,
      projectList
    );

    setNewProjectForm((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
      nama_wilayah: targetKecamatan,
      nama_desa: targetDesa,
      desa_id: targetDesaId,
      kode_proyek: newCode,
    }));
  };

  // Handle verifikasi akses penanggung jawab proyek
  const handleVerifyGate = async (e?: React.FormEvent, directCode?: string, directPw?: string) => {
    if (e) e.preventDefault();
    const codeToVerify = (directCode || gateCode).trim().toUpperCase();
    const pwToVerify = (directPw || gatePassword).trim();

    if (!codeToVerify || !pwToVerify) {
      setGateError('Harap masukkan Nomor Seri Kode Proyek dan Kunci Akses Khusus.');
      return;
    }

    setIsVerifyingGate(true);
    setGateError(null);

    try {
      const res = await apiService.verifyProjectAccess(codeToVerify, pwToVerify);
      if (res.success && res.proyek) {
        const sanitizedProj: ProyekItem = {
          ...res.proyek,
          kategori: res.proyek.kategori || 'jalan',
          anggaran: Number(res.proyek.anggaran) || 0,
          status: res.proyek.status || 'berjalan',
          progres_persen: Number(res.proyek.progres_persen) || 0,
          nama_wilayah: res.proyek.nama_wilayah || 'Kabupaten Lamongan',
          nama_proyek: res.proyek.nama_proyek || 'Proyek Pembangunan',
        };
        setUnlockedProject(sanitizedProj);
        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(sanitizedProj));
        setSelectedProjectForTimeline(sanitizedProj.id);
        setNewDocForm((prev) => ({ ...prev, proyek_id: sanitizedProj.id }));
        setCopyFeedback(`Lembar kerja "${sanitizedProj.nama_proyek}" berhasil dibuka!`);
        setTimeout(() => setCopyFeedback(null), 3500);
        return;
      } else {
        setGateError(res.message || 'Verifikasi akses gagal.');
      }
    } catch (err: any) {
      // Graceful fallback jika kode cocok dengan proyek lokal atau mock data
      const matched = projectList.find(
        (p) => getProjectEffectiveCode(p).toUpperCase() === codeToVerify
      );
      if (matched) {
        const sanitizedProj: ProyekItem = {
          ...matched,
          kode_proyek: codeToVerify,
          kode_akses: pwToVerify,
          kategori: matched.kategori || 'jalan',
          anggaran: Number(matched.anggaran) || 0,
          status: matched.status || 'berjalan',
          progres_persen: Number(matched.progres_persen) || 0,
          nama_wilayah: matched.nama_wilayah || 'Kabupaten Lamongan',
          nama_proyek: matched.nama_proyek || 'Proyek Pembangunan',
        };
        setUnlockedProject(sanitizedProj);
        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(sanitizedProj));
        setSelectedProjectForTimeline(sanitizedProj.id);
        setNewDocForm((prev) => ({ ...prev, proyek_id: sanitizedProj.id }));
        setCopyFeedback(`Lembar kerja "${sanitizedProj.nama_proyek}" berhasil dibuka!`);
        setTimeout(() => setCopyFeedback(null), 3500);
        return;
      }
      setGateError(err.message || 'Kode proyek atau kunci akses khusus tidak valid.');
    } finally {
      setIsVerifyingGate(false);
    }
  };

  // Handle seleksi cepat mode demo (1-klik langsung buka lembar kerja proyek yang dipilih)
  const handleSelectDemoProject = async (demoProj: ProyekItem) => {
    const code = getProjectEffectiveCode(demoProj);
    const pin = getProjectEffectivePin(demoProj);

    setGateCode(code);
    setGatePassword(pin);
    setGateError(null);
    setIsVerifyingGate(true);

    try {
      const res = await apiService.verifyProjectAccess(code, pin);
      if (res.success && res.proyek) {
        const sanitizedProj: ProyekItem = {
          ...res.proyek,
          kode_proyek: code,
          kode_akses: pin,
          kategori: res.proyek.kategori || 'jalan',
          anggaran: Number(res.proyek.anggaran) || 0,
          status: res.proyek.status || 'berjalan',
          progres_persen: Number(res.proyek.progres_persen) || 0,
          nama_wilayah: res.proyek.nama_wilayah || 'Kabupaten Lamongan',
          nama_proyek: res.proyek.nama_proyek || 'Proyek Pembangunan',
        };
        setUnlockedProject(sanitizedProj);
        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(sanitizedProj));
        setSelectedProjectForTimeline(sanitizedProj.id);
        setNewDocForm((prev) => ({ ...prev, proyek_id: sanitizedProj.id }));
        return;
      }
    } catch (err: any) {
      console.warn('Backend verify-access fallback to direct demo unlock:', err);
    } finally {
      setIsVerifyingGate(false);
    }

    // Reliable demo mode fallback
    const fallbackSanitized: ProyekItem = {
      ...demoProj,
      kode_proyek: code,
      kode_akses: pin,
      kategori: demoProj.kategori || 'jalan',
      anggaran: Number(demoProj.anggaran) || 0,
      status: demoProj.status || 'berjalan',
      progres_persen: Number(demoProj.progres_persen) || 0,
      nama_wilayah: demoProj.nama_wilayah || 'Kabupaten Lamongan',
      nama_proyek: demoProj.nama_proyek || 'Proyek Pembangunan',
    };
    setUnlockedProject(fallbackSanitized);
    sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(fallbackSanitized));
    setSelectedProjectForTimeline(fallbackSanitized.id);
    setNewDocForm((prev) => ({ ...prev, proyek_id: fallbackSanitized.id }));
  };

  // Edit project state
  const [editingProject, setEditingProject] = useState<ProyekItem | null>(null);
  const editPhotoInputRef = useRef<HTMLInputElement>(null);
  const [editForm, setEditForm] = useState({
    nama_proyek: '',
    kategori: 'jalan' as ProyekKategori,
    anggaran: 0,
    tanggal_mulai: '',
    estimasi_selesai: '',
    progres_persen: 0,
    status: 'berjalan' as ProyekStatus,
    catatan_perubahan: '',
    is_published: true,
    dinas_id: 1,
    nama_dinas: '',
    pejabat_pembuat_komitmen: '',
    kontraktor_pelaksana: '',
    konsultan_pengawas: '',
    kepala_mandor: '',
    nomor_kontrak_lpse: '',
    sumber_dana: '',
    foto_url: '',
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);

  // File picker handler untuk upload foto utama proyek pada modal edit
  const handleEditPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setEditError('Berkas yang dipilih harus berupa file gambar (JPG, PNG, WebP).');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setEditError('Ukuran file foto maksimal 8 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const dataUrl = loadEvent.target?.result as string;
      setEditForm((prev) => ({ ...prev, foto_url: dataUrl }));
      setEditError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveEditPhoto = () => {
    setEditForm((prev) => ({ ...prev, foto_url: '' }));
    if (editPhotoInputRef.current) {
      editPhotoInputRef.current.value = '';
    }
  };

  // Linimasa state
  const [selectedProjectForTimeline, setSelectedProjectForTimeline] = useState<number>(() => {
    if (currentUser.role === 'penanggung_jawab' && unlockedProject) {
      return unlockedProject.id;
    }
    return 2;
  });
  const [timelineStages, setTimelineStages] = useState<LinimasaTahap[]>(() => {
    const targetProj =
      (currentUser.role === 'penanggung_jawab' && unlockedProject) ||
      projectList.find((p) => p.id === 2) ||
      projectList[0];
    return targetProj ? getProjectTimelineStages(targetProj) : [];
  });

  // Sinkronisasi otomatis tahapan linimasa dengan proyek terpilih & status progres
  useEffect(() => {
    const targetId =
      currentUser.role === 'penanggung_jawab' && unlockedProject
        ? unlockedProject.id
        : selectedProjectForTimeline;
    const targetProj =
      (currentUser.role === 'penanggung_jawab' && unlockedProject) ||
      projectList.find((p) => p.id === targetId) ||
      projectList[0];

    if (targetProj) {
      setTimelineStages(getProjectTimelineStages(targetProj));
    }
  }, [selectedProjectForTimeline, unlockedProject, projectList, currentUser.role]);

  // Sinkronisasi status/progres unlockedProject jika ada pembaruan di projectList
  useEffect(() => {
    if (currentUser.role === 'penanggung_jawab' && unlockedProject) {
      const latest = projectList.find((p) => p.id === unlockedProject.id);
      if (
        latest &&
        (latest.progres_persen !== unlockedProject.progres_persen ||
          latest.status !== unlockedProject.status ||
          latest.nama_proyek !== unlockedProject.nama_proyek)
      ) {
        setUnlockedProject(latest);
        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(latest));
      }
    }
  }, [projectList, unlockedProject, currentUser.role]);

  // Listener sinkronisasi live antar komponen / browser tab tanpa perlu reload
  useEffect(() => {
    const handleLiveSync = (e: any) => {
      const updated = e.detail as ProyekItem;
      if (!updated || !updated.id) return;

      setProjectList((prev) => {
        const exists = prev.some((p) => p.id === updated.id);
        if (exists) {
          return prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p));
        }
        return [updated, ...prev];
      });

      if (
        currentUser.role === 'penanggung_jawab' &&
        unlockedProject &&
        unlockedProject.id === updated.id
      ) {
        setUnlockedProject((prev) => (prev ? { ...prev, ...updated } : prev));
      }
    };

    const handleLiveDelete = (e: any) => {
      const deletedId = e.detail?.projectId;
      if (!deletedId) return;

      setProjectList((prev) => prev.filter((p) => p.id !== deletedId));
      if (
        currentUser.role === 'penanggung_jawab' &&
        unlockedProject &&
        unlockedProject.id === deletedId
      ) {
        setUnlockedProject(null);
        sessionStorage.removeItem('civictrack_pj_unlocked_project');
      }
    };

    window.addEventListener('civictrack_project_updated', handleLiveSync as EventListener);
    window.addEventListener('civictrack_project_deleted', handleLiveDelete as EventListener);
    return () => {
      window.removeEventListener('civictrack_project_updated', handleLiveSync as EventListener);
      window.removeEventListener('civictrack_project_deleted', handleLiveDelete as EventListener);
    };
  }, [currentUser.role, unlockedProject]);
  const [isNewStageModalOpen, setIsNewStageModalOpen] = useState(false);
  const [newStageForm, setNewStageForm] = useState({
    nama_tahap: '',
    deskripsi: '',
    target_mulai: new Date().toISOString().split('T')[0],
    target_selesai: new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0],
    persentase_bobot: 20,
    status: 'sedang_berjalan' as 'belum_mulai' | 'sedang_berjalan' | 'selesai',
  });

  // Edit stage state
  const [editingStage, setEditingStage] = useState<LinimasaTahap | null>(null);
  const [editStageForm, setEditStageForm] = useState({
    nama_tahap: '',
    deskripsi: '',
    target_mulai: '',
    target_selesai: '',
    realisasi_mulai: '',
    realisasi_selesai: '',
    persentase_bobot: 20,
    status: 'belum_mulai' as 'belum_mulai' | 'sedang_berjalan' | 'selesai' | 'tertunda',
    catatan_lapangan: '',
  });

  const handleOpenEditStageModal = (stage: LinimasaTahap) => {
    setEditingStage(stage);
    setEditStageForm({
      nama_tahap: stage.nama_tahap || '',
      deskripsi: stage.deskripsi || '',
      target_mulai: stage.target_mulai || '',
      target_selesai: stage.target_selesai || '',
      realisasi_mulai: stage.realisasi_mulai || '',
      realisasi_selesai: stage.realisasi_selesai || '',
      persentase_bobot: stage.persentase_bobot || 0,
      status: stage.status || 'belum_mulai',
      catatan_lapangan: stage.catatan_lapangan || '',
    });
  };

  // Dokumentasi state
  const [dokumentasiList, setDokumentasiList] = useState<DokumentasiProyek[]>(() => {
    try {
      const saved = localStorage.getItem('civictrack_dokumentasi_proyek');
      if (saved) return JSON.parse(saved);
    } catch { }
    return MOCK_DOKUMENTASI_PROYEK;
  });
  const [isNewDocModalOpen, setIsNewDocModalOpen] = useState(false);
  const [docUploadMode, setDocUploadMode] = useState<'file' | 'url'>('file');
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null);
  const [docFilePreview, setDocFilePreview] = useState<string | null>(null);
  const [docFileError, setDocFileError] = useState<string | null>(null);
  const [isSubmittingDoc, setIsSubmittingDoc] = useState(false);
  const [docUploadProgress, setDocUploadProgress] = useState(0);
  const [docFieldErrors, setDocFieldErrors] = useState<{
    proyek_id?: string;
    nama_tahap?: string;
    judul?: string;
    deskripsi?: string;
    source?: string;
  }>({});
  const [isDocDragging, setIsDocDragging] = useState(false);
  const docFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [newDocForm, setNewDocForm] = useState({
    proyek_id: 2,
    nama_tahap: 'Galian & Pemadatan Lapis Pondasi',
    judul: '',
    deskripsi: '',
    foto_url: '',
    tipe_file: 'foto' as 'foto' | 'video' | 'dokumen_teknis',
  });

  const handleDocFileSelect = (file: File) => {
    setDocFileError(null);
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|avi)$/i.test(file.name);

    if (!isImage && !isVideo) {
      setDocFileError('Format berkas tidak didukung. Harap pilih foto (JPG, PNG, WebP) atau video (MP4, WebM, MOV).');
      return;
    }

    const maxSize = 50 * 1024 * 1024; // 50 MB
    if (file.size > maxSize) {
      setDocFileError('Ukuran berkas melebihi batas maksimal 50 MB.');
      return;
    }

    setSelectedDocFile(file);
    const detectedType: 'foto' | 'video' = isVideo ? 'video' : 'foto';
    setNewDocForm((prev) => ({
      ...prev,
      tipe_file: detectedType,
      judul: prev.judul ? prev.judul : file.name.replace(/\.[^/.]+$/, ''),
    }));

    const reader = new FileReader();
    reader.onload = () => {
      setDocFilePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleClearDocFile = () => {
    setSelectedDocFile(null);
    setDocFilePreview(null);
    setDocFileError(null);
    if (docFileInputRef.current) {
      docFileInputRef.current.value = '';
    }
  };

  // Aduan state
  const [aduanList, setAduanList] = useState<LaporanAduan[]>(MOCK_LAPORAN_WARGA);
  const [aduanSearch, setAduanSearch] = useState<string>('');
  const [aduanFilterStatus, setAduanFilterStatus] = useState<'semua' | 'menunggu' | 'diproses' | 'selesai'>('semua');
  const [aduanFilterProyek, setAduanFilterProyek] = useState<string>('semua');
  const [selectedAduanToReply, setSelectedAduanToReply] = useState<LaporanAduan | null>(null);
  const [replyText, setReplyText] = useState<string>('');
  const [replyStatus, setReplyStatus] = useState<'baru' | 'diproses' | 'selesai'>('diproses');
  const [replyHistory, setReplyHistory] = useState<LaporanStatusLogItem[]>([]);
  const [isLoadingReplyHistory, setIsLoadingReplyHistory] = useState<boolean>(false);
  const [isSubmittingReply, setIsSubmittingReply] = useState<boolean>(false);
  const [replySuccessMessage, setReplySuccessMessage] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);

  const REPLY_MIN_LEN: Record<'baru' | 'diproses' | 'selesai', number> = {
    baru: 10,
    diproses: 15,
    selesai: 20,
  };
  const REPLY_STATUS_LABEL: Record<string, string> = {
    baru: 'Diterima',
    menunggu: 'Diterima',
    diproses: 'Diproses',
    ditanggapi: 'Selesai',
    selesai: 'Selesai',
  };

  const handleOpenReplyModal = (aduan: LaporanAduan) => {
    setSelectedAduanToReply(aduan);
    setReplyText('');
    setReplyStatus(
      aduan.status === 'selesai'
        ? 'selesai'
        : aduan.status === 'menunggu'
          ? 'baru'
          : 'diproses'
    );
    setReplyError(null);
    setReplySuccessMessage(null);
    setReplyHistory([]);
    if (typeof apiService.getLaporanHistory === 'function') {
      setIsLoadingReplyHistory(true);
      apiService
        .getLaporanHistory(aduan.id)
        .then((logs) => {
          if (Array.isArray(logs)) setReplyHistory(logs);
        })
        .catch(() => setReplyHistory([]))
        .finally(() => setIsLoadingReplyHistory(false));
    }
  };

  const handleSubmitReplyAduan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAduanToReply) return;

    const cleanReply = replyText.trim();
    const minLen = REPLY_MIN_LEN[replyStatus];
    const isFinished = selectedAduanToReply.status === 'selesai';

    if (isFinished && replyStatus === 'baru') {
      setReplyError('Status aduan yang sudah selesai tidak dapat dikembalikan ke Diterima.');
      return;
    }
    if (cleanReply.length < minLen) {
      setReplyError(
        `Tanggapan untuk status '${REPLY_STATUS_LABEL[replyStatus]}' minimal ${minLen} karakter.`
      );
      return;
    }

    setIsSubmittingReply(true);
    setReplyError(null);
    setReplySuccessMessage(null);

    try {
      const responder = `${currentUser.nama} (${currentUser.nama_dinas ||
        (currentUser.role === 'aparatur_pemerintah' || currentUser.role === 'pimpinan_instansi'
          ? 'Pemerintah Kabupaten Lamongan'
          : 'Dinas PU & Penataan Ruang')
        })`;

      const resStatus =
        replyStatus === 'selesai' ? 'ditanggapi' : replyStatus === 'baru' ? 'baru' : 'diproses';

      await apiService.replyAduan(selectedAduanToReply.id, {
        status_tindak_lanjut: resStatus,
        tanggapan_dinas: cleanReply,
        petugas_penjawab: responder,
      });

      const uiStatus: LaporanAduan['status'] =
        replyStatus === 'baru' ? 'menunggu' : replyStatus;

      const updated: LaporanAduan = {
        ...selectedAduanToReply,
        tanggapan_dinas: cleanReply,
        status: uiStatus,
        tanggal_tanggapan: new Date().toLocaleString('id-ID', {
          dateStyle: 'short',
          timeStyle: 'short',
        }),
        petugas_penjawab: responder,
      };

      setSelectedAduanToReply(updated);
      setAduanList((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );

      setReplyHistory((prev) => [
        ...prev,
        {
          id: Date.now(),
          laporan_id: updated.id,
          status_dari: selectedAduanToReply.status,
          status_ke: resStatus,
          catatan_tanggapan: cleanReply,
          diubah_oleh: currentUser.id,
          nama_petugas: currentUser.nama,
          created_at: new Date().toISOString(),
        },
      ]);
      setReplyText('');

      setReplySuccessMessage('Tanggapan resmi dinas berhasil dipublikasikan secara transparan.');
      setTimeout(() => {
        setSelectedAduanToReply(null);
        setReplySuccessMessage(null);
      }, 1400);
    } catch (err: any) {
      setReplyError(err.message || 'Gagal mempublikasikan tanggapan dinas.');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  // Load aduan warga from database & persistent storage + real-time listener
  React.useEffect(() => {
    const loadReports = () => {
      if (typeof apiService.getAllReports === 'function') {
        apiService
          .getAllReports()
          .then((reports) => {
            if (reports && reports.length > 0) {
              setAduanList(reports);
            }
          })
          .catch((err) => {
            console.warn('Gagal memuat aduan masyarakat:', err);
          });
      }
    };

    loadReports();

    const handleNewAduan = (event: any) => {
      if (event?.detail) {
        setAduanList((prev) => [event.detail, ...prev.filter((item) => item.id !== event.detail.id)]);
      }
      loadReports();
    };

    const handleRepliedAduan = (event: any) => {
      if (event?.detail) {
        const { reportId, status, tanggapan_dinas, tanggal_tanggapan, petugas_penjawab } = event.detail;
        setAduanList((prev) =>
          prev.map((item) =>
            item.id === reportId
              ? {
                ...item,
                status: status || item.status,
                tanggapan_dinas: tanggapan_dinas || item.tanggapan_dinas,
                tanggal_tanggapan: tanggal_tanggapan || item.tanggal_tanggapan,
                petugas_penjawab: petugas_penjawab || item.petugas_penjawab,
              }
              : item
          )
        );
      }
      loadReports();
    };

    const handleStorageChange = () => {
      loadReports();
    };

    window.addEventListener('civictrack_new_aduan', handleNewAduan);
    window.addEventListener('civictrack_replied_aduan', handleRepliedAduan);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('focus', loadReports);

    // Auto-refresh interval hanya aktif saat tab aduan terbuka
    const aduanInterval = activeSection === 'aduan' ? setInterval(loadReports, 5000) : null;

    return () => {
      window.removeEventListener('civictrack_new_aduan', handleNewAduan);
      window.removeEventListener('civictrack_replied_aduan', handleRepliedAduan);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('focus', loadReports);
      if (aduanInterval) clearInterval(aduanInterval);
    };
  }, [activeSection]);

  // Evaluasi cacat state
  const [evaluasiList, setEvaluasiList] = useState<EvaluasiCacatItem[]>(MOCK_EVALUASI_CACAT);
  const [selectedEvalToVerify, setSelectedEvalToVerify] = useState<EvaluasiCacatItem | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<EvaluasiStatusType>('terverifikasi_perlu_tindak_lanjut');
  const [tindakanDinasText, setTindakanDinasText] = useState('');
  const [evalStatusLogs, setEvalStatusLogs] = useState<any[]>([]);

  React.useEffect(() => {
    // Load real evaluations from database and localStorage
    const loadEvaluations = () => {
      apiService
        .getEvaluations()
        .then((apiEvals) => {
          if (apiEvals && apiEvals.length > 0) {
            const mapped: EvaluasiCacatItem[] = apiEvals.map((e) => {
              let cleanDesc = e.deskripsi || '';
              let lokasi = (e as any).lokasi_titik || 'Lokasi Proyek';
              const patokanMatch = cleanDesc.match(/^\[Patokan:\s*([^\]]+)\]\s*/);
              if (patokanMatch) {
                lokasi = patokanMatch[1].trim();
                cleanDesc = cleanDesc.replace(/^\[Patokan:\s*([^\]]+)\]\s*/, '').trim();
              }
              const dinasLog = e.status_logs?.slice().reverse().find((l) => l.status_baru !== 'menunggu_verifikasi');
              const catatan_dinas = dinasLog?.catatan || (e.status !== 'menunggu_verifikasi' ? (e as any).catatan_dinas : undefined);
              const tanggal_tindakan = dinasLog?.created_at
                ? new Date(dinasLog.created_at).toLocaleDateString('id-ID')
                : (catatan_dinas ? 'Telah diverifikasi' : undefined);

              return {
                id: e.id,
                proyek_id: e.proyek_id,
                nama_proyek: e.nama_proyek,
                user_id: e.user_id,
                nama_pelapor: e.pelapor?.nama || (e as any).nama_pelapor || 'Warga Masyarakat',
                deskripsi: cleanDesc,
                lokasi_titik: lokasi,
                skor_urgensi_ai: e.skor_urgensi_ai || 3,
                analisis_ai: e.ringkasan_analisis_ai || 'Analisis AI Groq',
                kategori_cacat: e.kategori_masalah,
                status_verifikasi: e.status,
                catatan_dinas,
                tanggal_tindakan,
                tanggal_lapor: String(e.created_at).split('T')[0],
              };
            });
            setEvaluasiList(mapped);
          }
        })
        .catch(() => { });
    };

    loadEvaluations();

    const handleNewEvaluasi = (event?: any) => {
      if (event?.detail) {
        const e = event.detail;
        const newEval: EvaluasiCacatItem = {
          id: e.id,
          proyek_id: e.proyek_id,
          nama_proyek: e.nama_proyek || 'Proyek Lapangan',
          user_id: e.user_id,
          nama_pelapor: e.pelapor?.nama || (e as any).nama_pelapor || 'Warga Masyarakat',
          deskripsi: e.deskripsi || '',
          lokasi_titik: (e as any).lokasi_titik || 'Lokasi Proyek',
          skor_urgensi_ai: e.skor_urgensi_ai || 3,
          analisis_ai: e.ringkasan_analisis_ai || (e as any).analisis_ai || 'Analisis AI Groq',
          kategori_cacat: e.kategori_masalah || (e as any).kategori_cacat || 'Kerusakan Fisik',
          status_verifikasi: e.status || 'menunggu_verifikasi',
          tanggal_lapor: String(e.created_at || new Date().toISOString()).split('T')[0],
        };
        setEvaluasiList((prev) => [newEval, ...prev.filter((item) => item.id !== newEval.id)]);
      }
      loadEvaluations();
    };

    const handleEvaluasiVerified = () => {
      loadEvaluations();
    };

    const handleStorageChange = () => {
      loadEvaluations();
    };

    window.addEventListener('civictrack_new_evaluasi', handleNewEvaluasi);
    window.addEventListener('civictrack_evaluasi_verified', handleEvaluasiVerified);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('focus', loadEvaluations);

    // Auto-refresh interval hanya aktif saat tab evaluasi terbuka
    const evalInterval = activeSection === 'evaluasi_cacat' ? setInterval(loadEvaluations, 5000) : null;

    return () => {
      window.removeEventListener('civictrack_new_evaluasi', handleNewEvaluasi);
      window.removeEventListener('civictrack_evaluasi_verified', handleEvaluasiVerified);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('focus', loadEvaluations);
      if (evalInterval) clearInterval(evalInterval);
    };
  }, [activeSection]);

  React.useEffect(() => {
    if (selectedEvalToVerify) {
      apiService
        .getEvaluationStatusLogs(selectedEvalToVerify.id)
        .then((logs) => {
          setEvalStatusLogs(logs || []);
        })
        .catch(() => {
          setEvalStatusLogs([]);
        });
    } else {
      setEvalStatusLogs([]);
    }
  }, [selectedEvalToVerify]);

  // Handle create new project via backend API
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();

    setIsSubmittingNewProj(true);
    setCreateProjError(null);

    try {
      const wilayahId = KECAMATAN_ID_MAP[newProjectForm.nama_wilayah] || 23;
      const dinasId = newProjectForm.dinas_id || currentUser.dinas_id || 1;

      const parseCoordinate = (val: any, fallback: number): number => {
        if (typeof val === 'number') return isNaN(val) ? fallback : val;
        if (typeof val === 'string') {
          const num = parseFloat(val.replace(',', '.'));
          return isNaN(num) ? fallback : num;
        }
        return fallback;
      };

      const payload = {
        nama_proyek: newProjectForm.nama_proyek.trim(),
        kategori: newProjectForm.kategori,
        deskripsi: newProjectForm.deskripsi.trim() || undefined,
        latitude: parseCoordinate(newProjectForm.latitude, -7.1197),
        longitude: parseCoordinate(newProjectForm.longitude, 112.4150),
        wilayah_id: wilayahId,
        desa_id: (newProjectForm.skala_proyek === 'skala_desa' && newProjectForm.desa_id && newProjectForm.desa_id < 9000)
          ? newProjectForm.desa_id
          : null,
        dinas_id: dinasId,
        anggaran: Number(newProjectForm.anggaran),
        status: newProjectForm.status,
        progres_persen: Number(newProjectForm.progres_persen),
        tanggal_mulai: newProjectForm.tanggal_mulai,
        estimasi_selesai: newProjectForm.estimasi_selesai,
        kode_proyek: newProjectForm.kode_proyek.trim() || undefined,
        kode_akses: newProjectForm.kode_akses.trim() || undefined,
        pejabat_pembuat_komitmen: newProjectForm.pejabat_pembuat_komitmen.trim() || undefined,
        kontraktor_pelaksana: newProjectForm.kontraktor_pelaksana.trim() || undefined,
        konsultan_pengawas: newProjectForm.konsultan_pengawas.trim() || undefined,
        kepala_mandor: newProjectForm.kepala_mandor.trim() || undefined,
        nomor_kontrak_lpse: newProjectForm.nomor_kontrak_lpse.trim() || undefined,
        sumber_dana: newProjectForm.sumber_dana.trim() || undefined,
        is_published: newProjectForm.is_published,
      };

      const created = await apiService.createProject(payload);

      // Inisialisasi tahapan linimasa kosong untuk proyek baru
      saveProjectTimelineStages(created.id, []);

      const finalCreated: ProyekItem = {
        ...created,
        dinas_id: dinasId,
        nama_dinas: created.nama_dinas || newProjectForm.nama_dinas || 'Dinas Pekerjaan Umum Bina Marga Kabupaten Lamongan',
        nama_wilayah: created.nama_wilayah || newProjectForm.nama_wilayah,
        nama_desa: created.nama_desa || (newProjectForm.skala_proyek === 'skala_desa' ? newProjectForm.nama_desa : undefined),
        pejabat_pembuat_komitmen: newProjectForm.pejabat_pembuat_komitmen.trim() || created.pejabat_pembuat_komitmen,
        kontraktor_pelaksana: newProjectForm.kontraktor_pelaksana.trim() || created.kontraktor_pelaksana,
        konsultan_pengawas: newProjectForm.konsultan_pengawas.trim() || created.konsultan_pengawas,
        kepala_mandor: newProjectForm.kepala_mandor.trim() || created.kepala_mandor,
        nomor_kontrak_lpse: newProjectForm.nomor_kontrak_lpse.trim() || created.nomor_kontrak_lpse,
        sumber_dana: newProjectForm.sumber_dana.trim() || created.sumber_dana,
        kode_proyek: newProjectForm.kode_proyek.trim() || created.kode_proyek,
        kode_akses: newProjectForm.kode_akses.trim() || created.kode_akses,
      };

      setProjectList((prev) => [finalCreated, ...prev]);
      broadcastProjectUpdate(finalCreated);
      if (onProjectCreated) {
        onProjectCreated(finalCreated);
      }

      setIsNewProjectModalOpen(false);
      const nextPin = generateRandomAccessKey();
      const nextCode = generateProjectSerialNumber(
        'Kecamatan Lamongan (Kota)',
        'Kelurahan Jetis',
        'skala_desa',
        [finalCreated, ...projectList]
      );
      setNewProjectForm({
        nama_proyek: '',
        kategori: 'jalan',
        deskripsi: '',
        anggaran: 5000000000,
        status: 'berjalan',
        tanggal_mulai: new Date().toISOString().split('T')[0],
        estimasi_selesai: new Date(Date.now() + 180 * 86400000).toISOString().split('T')[0],
        progres_persen: 0,
        skala_proyek: 'skala_desa',
        nama_wilayah: 'Kecamatan Lamongan (Kota)',
        nama_desa: 'Kelurahan Jetis',
        desa_id: 400,
        dinas_id: currentUser.dinas_id || 1,
        nama_dinas: currentUser.nama_dinas || 'Dinas Pekerjaan Umum Bina Marga Kabupaten Lamongan',
        kode_proyek: nextCode,
        kode_akses: nextPin,
        latitude: -7.1197,
        longitude: 112.4150,
        tahap_terkini: 'Pembersihan & Pengukuran Lahan',
        is_published: true,
        pejabat_pembuat_komitmen: '',
        kontraktor_pelaksana: '',
        konsultan_pengawas: '',
        kepala_mandor: '',
        nomor_kontrak_lpse: '',
        sumber_dana: 'APBD Kab. Lamongan',
      });
    } catch (error: any) {
      console.log('Submit proyek gagal:', error);
      console.error('Submit proyek gagal (detail):', error);
      setCreateProjError(error?.message || 'Gagal membuat proyek baru.');
    } finally {
      setIsSubmittingNewProj(false);
    }
  };

  // Handle open edit project modal
  const handleOpenEditModal = (p: ProyekItem) => {
    setEditingProject(p);
    let initialStatus: ProyekStatus = 'berjalan';
    if (p.progres_persen >= 100 || p.status === 'selesai') {
      initialStatus = 'selesai';
    } else if (
      p.status === 'ditangguhkan' ||
      (p.status as any) === 'tertunda' ||
      (p.status as any) === 'dalam_peninjauan_ulang'
    ) {
      initialStatus = 'ditangguhkan';
    } else if (
      p.status === 'rencana' ||
      p.status === 'direncanakan' ||
      p.status === 'planned' ||
      p.status === 'scheduled' ||
      p.status === 'akan_dimulai'
    ) {
      initialStatus = 'rencana';
    } else {
      initialStatus = 'berjalan';
    }
    const tech = getProjectTechnicalDetails(p);
    setEditForm({
      nama_proyek: p.nama_proyek,
      kategori: (p.kategori === 'gedung_publik' ? 'fasilitas' : p.kategori) as ProyekKategori,
      anggaran: p.anggaran,
      tanggal_mulai: p.tanggal_mulai || offsetJakartaDateISO(-60),
      estimasi_selesai: p.estimasi_selesai || offsetJakartaDateISO(60),
      progres_persen: p.progres_persen,
      status: initialStatus,
      catatan_perubahan: '',
      is_published: p.is_published ?? true,
      dinas_id: p.dinas_id || 1,
      nama_dinas: p.nama_dinas || tech.instansi_penanggung_jawab || 'Dinas Pekerjaan Umum Bina Marga Kabupaten Lamongan',
      pejabat_pembuat_komitmen: p.pejabat_pembuat_komitmen || tech.pejabat_pembuat_komitmen || '',
      kontraktor_pelaksana: p.kontraktor_pelaksana || tech.kontraktor_pelaksana || '',
      konsultan_pengawas: p.konsultan_pengawas || tech.konsultan_pengawas || '',
      kepala_mandor: p.kepala_mandor || tech.kepala_mandor || '',
      nomor_kontrak_lpse: p.nomor_kontrak_lpse || tech.nomor_kontrak_lpse || '',
      sumber_dana: p.sumber_dana || tech.sumber_dana || 'APBD Kab. Lamongan',
      foto_url: p.foto_url || '',
    });
    setEditError(null);
  };

  // Handle delete project
  const handleDeleteProject = async () => {
    if (!editingProject) return;
    setIsDeletingProject(true);
    try {
      await apiService.deleteProject(editingProject.id);
      broadcastProjectDeletion(editingProject.id);
      setProjectList((prev) => prev.filter((item) => item.id !== editingProject.id));
      if (unlockedProject && unlockedProject.id === editingProject.id) {
        setUnlockedProject(null);
        sessionStorage.removeItem('civictrack_pj_unlocked_project');
      }
      setIsDeleteConfirmOpen(false);
      setEditingProject(null);
      setCopyFeedback(`Proyek '${editingProject.nama_proyek}' berhasil dihapus.`);
      setTimeout(() => setCopyFeedback(null), 3500);
    } catch (err: any) {
      setEditError(err.message || 'Gagal menghapus proyek.');
      setIsDeleteConfirmOpen(false);
    } finally {
      setIsDeletingProject(false);
    }
  };

  // Handle submit edit project
  const handleUpdateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;

    const oldProgres = editingProject.progres_persen;
    const newProgres = Number(editForm.progres_persen);
    const isDecreased = newProgres < oldProgres;

    if (isDecreased) {
      const cleanCatatan = editForm.catatan_perubahan.trim();
      if (cleanCatatan.length < 10) {
        setEditError(
          `Penurunan progres dari ${oldProgres}% ke ${newProgres}% wajib menyertakan alasan minimal 10 karakter (Aturan PRD 10.1).`
        );
        return;
      }
    }

    if (editForm.estimasi_selesai && editForm.tanggal_mulai && editForm.estimasi_selesai < editForm.tanggal_mulai) {
      setEditError('Estimasi tanggal selesai tidak boleh lebih awal dari tanggal mulai pengerjaan.');
      return;
    }

    setIsSubmittingEdit(true);
    setEditError(null);

    try {
      const updated = await apiService.updateProject(editingProject.id, {
        nama_proyek: editForm.nama_proyek,
        kategori: editForm.kategori,
        anggaran: Number(editForm.anggaran),
        tanggal_mulai: editForm.tanggal_mulai,
        estimasi_selesai: editForm.estimasi_selesai,
        progres_persen: newProgres,
        status: editForm.status,
        dinas_id: editForm.dinas_id,
        catatan_perubahan: editForm.catatan_perubahan.trim() || undefined,
        is_published: editForm.is_published,
        pejabat_pembuat_komitmen: editForm.pejabat_pembuat_komitmen.trim() || undefined,
        kontraktor_pelaksana: editForm.kontraktor_pelaksana.trim() || undefined,
        konsultan_pengawas: editForm.konsultan_pengawas.trim() || undefined,
        kepala_mandor: editForm.kepala_mandor.trim() || undefined,
        nomor_kontrak_lpse: editForm.nomor_kontrak_lpse.trim() || undefined,
        sumber_dana: editForm.sumber_dana.trim() || undefined,
        foto_url: editForm.foto_url ? editForm.foto_url.trim() : undefined,
      });

      const mergedUpdated: ProyekItem = {
        ...editingProject,
        ...updated,
        dinas_id: editForm.dinas_id,
        nama_dinas: editForm.nama_dinas || editingProject.nama_dinas,
        pejabat_pembuat_komitmen: editForm.pejabat_pembuat_komitmen.trim() || editingProject.pejabat_pembuat_komitmen,
        kontraktor_pelaksana: editForm.kontraktor_pelaksana.trim() || editingProject.kontraktor_pelaksana,
        konsultan_pengawas: editForm.konsultan_pengawas.trim() || editingProject.konsultan_pengawas,
        kepala_mandor: editForm.kepala_mandor.trim() || editingProject.kepala_mandor,
        nomor_kontrak_lpse: editForm.nomor_kontrak_lpse.trim() || editingProject.nomor_kontrak_lpse,
        sumber_dana: editForm.sumber_dana.trim() || editingProject.sumber_dana,
        foto_url: editForm.foto_url ? editForm.foto_url.trim() : (updated.foto_url || ''),
      };

      setProjectList((prev) =>
        prev.map((item) => (item.id === editingProject.id ? mergedUpdated : item))
      );
      if (
        currentUser.role === 'penanggung_jawab' &&
        unlockedProject &&
        unlockedProject.id === editingProject.id
      ) {
        setUnlockedProject(mergedUpdated);
        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(mergedUpdated));
      }
      broadcastProjectUpdate(mergedUpdated);
      if (onProjectUpdated) {
        onProjectUpdated(mergedUpdated);
      }
      setEditingProject(null);
    } catch (err: any) {
      setEditError(err.message || 'Gagal memperbarui data proyek.');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Handle add new timeline stage
  const handleAddTimelineStage = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeTargetId =
      currentUser.role === 'penanggung_jawab' && unlockedProject
        ? unlockedProject.id
        : selectedProjectForTimeline;
    if (!activeTargetId) return;

    try {
      let stageRes: any;
      try {
        stageRes = await apiService.createTimelineStage(activeTargetId, {
          nama_tahap: newStageForm.nama_tahap.trim(),
          progres_persen: Number(newStageForm.persentase_bobot),
          catatan: newStageForm.deskripsi.trim() || undefined,
        });
      } catch (backendErr: any) {
        console.warn('Backend createTimelineStage error, continuing with client persistence:', backendErr);
        stageRes = {
          id: Date.now(),
          proyek_id: activeTargetId,
          nama_tahap: newStageForm.nama_tahap.trim(),
          progres_persen: Number(newStageForm.persentase_bobot),
          catatan: newStageForm.deskripsi.trim() || undefined,
        };
      }

      const initialStatus = newStageForm.status || (stageRes.progres_persen >= 100 ? 'selesai' : 'sedang_berjalan');
      const newStage: LinimasaTahap = {
        id: stageRes.id,
        proyek_id: activeTargetId,
        nomor_tahap: timelineStages.length + 1,
        nama_tahap: stageRes.nama_tahap,
        deskripsi: newStageForm.deskripsi,
        target_mulai: newStageForm.target_mulai,
        target_selesai: newStageForm.target_selesai,
        persentase_bobot: stageRes.progres_persen,
        status: initialStatus,
        realisasi_selesai: initialStatus === 'selesai' ? new Date().toISOString().split('T')[0] : undefined,
        catatan_lapangan: stageRes.catatan || 'Tahap baru ditambahkan secara manual oleh aparatur pemerintah.',
        is_manual: true,
      };
      const updatedStages = [...timelineStages, newStage];
      setTimelineStages(updatedStages);
      saveProjectTimelineStages(activeTargetId, updatedStages);

      const projToUpdate = projectList.find((p) => p.id === activeTargetId);
      if (projToUpdate) {
        const nextProgress = Math.max(projToUpdate.progres_persen, stageRes.progres_persen);
        const updatedProj: ProyekItem = {
          ...projToUpdate,
          progres_persen: nextProgress,
          status: nextProgress >= 100 ? 'selesai' : (projToUpdate.status === 'rencana' ? 'berjalan' : projToUpdate.status),
          tahap_terkini: stageRes.nama_tahap,
        };
        setProjectList((prev) => prev.map((p) => (p.id === updatedProj.id ? updatedProj : p)));
        broadcastProjectUpdate(updatedProj);
        if (
          currentUser.role === 'penanggung_jawab' &&
          unlockedProject &&
          unlockedProject.id === activeTargetId
        ) {
          setUnlockedProject(updatedProj);
          sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(updatedProj));
        }
        if (onProjectUpdated) {
          onProjectUpdated(updatedProj);
        }
      }

      setIsNewStageModalOpen(false);
      setNewStageForm({
        nama_tahap: '',
        deskripsi: '',
        target_mulai: new Date().toISOString().split('T')[0],
        target_selesai: new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0],
        persentase_bobot: 20,
        status: 'sedang_berjalan',
      });
      setCopyFeedback(`Tahap "${newStage.nama_tahap}" berhasil ditambahkan ke linimasa!`);
      setTimeout(() => setCopyFeedback(null), 3500);
    } catch (err: any) {
      alert(err.message || 'Gagal menambahkan tahapan linimasa.');
    }
  };

  // Handle delete timeline stage
  const handleDeleteTimelineStage = (stageId: number) => {
    const activeTargetId =
      currentUser.role === 'penanggung_jawab' && unlockedProject
        ? unlockedProject.id
        : selectedProjectForTimeline;
    if (!activeTargetId) return;

    const updatedStages = timelineStages
      .filter((s) => s.id !== stageId)
      .map((s, idx) => ({ ...s, nomor_tahap: idx + 1, is_manual: true }));

    setTimelineStages(updatedStages);
    saveProjectTimelineStages(activeTargetId, updatedStages);
    setCopyFeedback('Tahapan linimasa berhasil dihapus.');
    setTimeout(() => setCopyFeedback(null), 3000);
  };

  const [editStageError, setEditStageError] = useState<string | null>(null);

  // Handle edit / update timeline stage
  const handleUpdateTimelineStage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStage) return;
    setEditStageError(null);

    const activeTargetId =
      currentUser.role === 'penanggung_jawab' && unlockedProject
        ? unlockedProject.id
        : selectedProjectForTimeline;
    if (!activeTargetId) return;

    const bobotNum = Number(editStageForm.persentase_bobot);
    if (!editStageForm.nama_tahap.trim()) {
      setEditStageError('Nama tahapan wajib diisi.');
      return;
    }
    if (Number.isNaN(bobotNum) || bobotNum < 1 || bobotNum > 100) {
      setEditStageError('Bobot tahapan harus antara 1% hingga 100%.');
      return;
    }
    if (
      editStageForm.target_mulai &&
      editStageForm.target_selesai &&
      editStageForm.target_selesai < editStageForm.target_mulai
    ) {
      setEditStageError('Tanggal rencana selesai tidak boleh lebih awal dari rencana mulai.');
      return;
    }
    if (
      editStageForm.realisasi_mulai &&
      editStageForm.realisasi_selesai &&
      editStageForm.realisasi_selesai < editStageForm.realisasi_mulai
    ) {
      setEditStageError('Tanggal realisasi selesai tidak boleh lebih awal dari realisasi mulai.');
      return;
    }

    const cleanStatus = editStageForm.status;
    const nowStr = new Date().toISOString().split('T')[0];

    const updatedStage: LinimasaTahap = {
      ...editingStage,
      nama_tahap: editStageForm.nama_tahap.trim(),
      deskripsi: editStageForm.deskripsi.trim(),
      target_mulai: editStageForm.target_mulai,
      target_selesai: editStageForm.target_selesai,
      realisasi_mulai:
        cleanStatus !== 'belum_mulai'
          ? editStageForm.realisasi_mulai || editingStage.realisasi_mulai || editStageForm.target_mulai || nowStr
          : undefined,
      realisasi_selesai:
        cleanStatus === 'selesai'
          ? editStageForm.realisasi_selesai || editingStage.realisasi_selesai || nowStr
          : undefined,
      persentase_bobot: Number(editStageForm.persentase_bobot) || 0,
      status: cleanStatus,
      catatan_lapangan: editStageForm.catatan_lapangan.trim() || undefined,
      is_manual: true,
    };

    const updatedStages = timelineStages.map((st) =>
      st.id === editingStage.id ? updatedStage : st
    );

    setTimelineStages(updatedStages);
    saveProjectTimelineStages(activeTargetId, updatedStages);

    // Hitung bobot akumulasi tahap selesai
    const completedWeight = updatedStages
      .filter((s) => s.status === 'selesai')
      .reduce((sum, s) => sum + (Number(s.persentase_bobot) || 0), 0);

    const activeStage = updatedStages.find((s) => s.status === 'sedang_berjalan') || updatedStage;

    const projToUpdate = projectList.find((p) => p.id === activeTargetId);
    if (projToUpdate) {
      const calculatedProgress = Math.min(100, Math.max(projToUpdate.progres_persen, completedWeight));
      const nextStatus =
        calculatedProgress >= 100
          ? 'selesai'
          : projToUpdate.status === 'rencana' && cleanStatus !== 'belum_mulai'
            ? 'berjalan'
            : projToUpdate.status;

      const updatedProj: ProyekItem = {
        ...projToUpdate,
        progres_persen: calculatedProgress,
        status: nextStatus,
        tahap_terkini: activeStage.nama_tahap,
      };

      setProjectList((prev) => prev.map((p) => (p.id === updatedProj.id ? updatedProj : p)));
      broadcastProjectUpdate(updatedProj);

      if (
        currentUser.role === 'penanggung_jawab' &&
        unlockedProject &&
        unlockedProject.id === activeTargetId
      ) {
        setUnlockedProject(updatedProj);
        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify(updatedProj));
      }
      if (onProjectUpdated) {
        onProjectUpdated(updatedProj);
      }
    }

    setEditingStage(null);
    setCopyFeedback(`Tahap "${updatedStage.nama_tahap}" berhasil diperbarui.`);
    setTimeout(() => setCopyFeedback(null), 3000);
  };

  // Handle submit documentation
  const handleAddDocumentation = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocFileError(null);
    setDocFieldErrors({});

    const nextErrors: {
      proyek_id?: string;
      nama_tahap?: string;
      judul?: string;
      deskripsi?: string;
      source?: string;
    } = {};

    const selectedProjectId = Number(newDocForm.proyek_id) || scopedProjects[0]?.id || 0;
    const selProj = projectList.find((p) => p.id === selectedProjectId)
      || scopedProjects.find((p) => p.id === selectedProjectId)
      || (currentUser.role === 'penanggung_jawab' && unlockedProject?.id === selectedProjectId ? unlockedProject : undefined);
    if (!selectedProjectId) {
      nextErrors.proyek_id = 'Proyek terkait wajib dipilih.';
    }

    if (!newDocForm.nama_tahap.trim()) {
      nextErrors.nama_tahap = 'Tahapan proyek wajib dipilih.';
    }

    if (!newDocForm.judul.trim()) {
      nextErrors.judul = 'Judul dokumentasi wajib diisi.';
    }

    if (!newDocForm.deskripsi.trim()) {
      nextErrors.deskripsi = 'Catatan teknis pengawas wajib diisi.';
    }

    let finalFileUrl = '';
    let finalType: 'foto' | 'video' | 'dokumen_teknis' = newDocForm.tipe_file;

    if (docUploadMode === 'file') {
      if (!selectedDocFile && !docFilePreview) {
        nextErrors.source = 'Pilih berkas foto atau video dari perangkat Anda.';
      } else {
        finalType =
          selectedDocFile?.type.startsWith('video/') ||
            (docFilePreview && docFilePreview.startsWith('data:video/'))
            ? 'video'
            : 'foto';
      }
    } else {
      const candidateUrl = newDocForm.foto_url.trim();
      if (!candidateUrl) {
        nextErrors.source = 'Masukkan tautan/URL berkas foto atau video bukti.';
      } else {
        try {
          const parsedUrl = new URL(candidateUrl);
          if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
            nextErrors.source = 'Hanya tautan http:// atau https:// yang diizinkan.';
          } else {
            finalFileUrl = candidateUrl;
            finalType = /\.(mp4|mov|webm|avi)(\?|$)/i.test(candidateUrl) ? 'video' : 'foto';
          }
        } catch {
          nextErrors.source = 'Format URL tidak valid. Gunakan awalan http:// atau https://.';
        }
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setDocFieldErrors(nextErrors);
      if (nextErrors.source) setDocFileError(nextErrors.source);
      return;
    }

    setIsSubmittingDoc(true);
    setDocUploadProgress(15);

    const projectStages = selProj ? getProjectTimelineStages(selProj) : [];
    const matchedStage = projectStages.find((s) => s.nama_tahap === newDocForm.nama_tahap);
    const validTahapanId = matchedStage?.id && Number(matchedStage.id) < 1_000_000_000 ? Number(matchedStage.id) : undefined;

    let uploadedDocId: number | null = null;
    try {
      if (docUploadMode === 'file') {
        if (selectedDocFile) {
          const uploaded = await apiService.uploadDokumentasi(
            selectedProjectId,
            selectedDocFile,
            validTahapanId,
            {
              judul: newDocForm.judul.trim(),
              deskripsi: newDocForm.deskripsi.trim(),
              onProgress: (pct) => setDocUploadProgress(Math.max(15, pct)),
            }
          );
          if (uploaded?.url_file) {
            finalFileUrl = uploaded.url_file;
            if (uploaded.id) uploadedDocId = uploaded.id;
            if (uploaded.tipe_media === 'video') finalType = 'video';
          } else {
            finalFileUrl = docFilePreview || '';
          }
        } else if (docFilePreview) {
          finalFileUrl = docFilePreview;
        }
      } else {
        setDocUploadProgress(55);
        const uploaded = await apiService.uploadDokumentasi(
          selectedProjectId,
          null,
          validTahapanId,
          {
            urlFile: finalFileUrl,
            judul: newDocForm.judul.trim(),
            deskripsi: newDocForm.deskripsi.trim(),
            onProgress: (pct) => setDocUploadProgress(Math.max(55, pct)),
          }
        );
        if (uploaded?.url_file) {
          finalFileUrl = uploaded.url_file;
          if (uploaded.id) uploadedDocId = uploaded.id;
          if (uploaded.tipe_media === 'video') finalType = 'video';
        }
      }
    } catch (err: any) {
      setIsSubmittingDoc(false);
      setDocUploadProgress(0);
      const errMsg = err?.message || 'Gagal mengunggah dokumentasi ke server. Periksa kembali berkas atau koneksi Anda.';
      setDocFileError(errMsg);
      setDocFieldErrors((prev) => ({ ...prev, source: errMsg }));
      return;
    }

    if (!finalFileUrl) {
      setIsSubmittingDoc(false);
      setDocUploadProgress(0);
      const errMsg = 'Gagal memproses berkas dokumentasi. Pastikan berkas atau URL valid.';
      setDocFileError(errMsg);
      setDocFieldErrors((prev) => ({ ...prev, source: errMsg }));
      return;
    }

    setDocUploadProgress(100);

    const newDoc: DokumentasiProyek = {
      id: uploadedDocId ?? Date.now(),
      proyek_id: selectedProjectId,
      nama_proyek: selProj?.nama_proyek || 'Proyek Pembangunan',
      nama_tahap: newDocForm.nama_tahap.trim(),
      judul: newDocForm.judul.trim(),
      deskripsi: newDocForm.deskripsi.trim(),
      foto_url: finalFileUrl,
      tanggal_unggah: new Date().toISOString().split('T')[0],
      diunggah_oleh: `${currentUser.nama} (${currentUser.role === 'penanggung_jawab' ? 'Penanggung Jawab Proyek' : 'Admin Dinas PUPR'
        })`,
      tipe_file: finalType,
    };

    const updatedList = [newDoc, ...dokumentasiList];
    setDokumentasiList(updatedList);
    try {
      localStorage.setItem('civictrack_dokumentasi_proyek', JSON.stringify(updatedList));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('civictrack_documentation_updated', { detail: newDoc }));
      }
    } catch { }

    setIsSubmittingDoc(false);
    setDocUploadProgress(0);
    setDocFieldErrors({});
    setDocSearch('');
    setDocFilterProyek('semua');
    setDocFilterTahap('semua');
    setDocFilterTipe('semua');
    setIsNewDocModalOpen(false);
    handleClearDocFile();
    setNewDocForm({
      proyek_id:
        currentUser.role === 'penanggung_jawab' && unlockedProject ? unlockedProject.id : 2,
      nama_tahap: '',
      judul: '',
      deskripsi: '',
      foto_url: '',
      tipe_file: 'foto',
    });
  };



  // Handle verify defect
  const handleVerifyDefect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvalToVerify || !tindakanDinasText.trim()) return;

    try {
      await apiService.verifyEvaluation(selectedEvalToVerify.id, {
        status: verifyStatus,
        catatan: tindakanDinasText.trim(),
      });

      setEvaluasiList((prev) =>
        prev.map((item) =>
          item.id === selectedEvalToVerify.id
            ? {
              ...item,
              status_verifikasi: verifyStatus,
              catatan_dinas: tindakanDinasText,
              tanggal_tindakan: new Date().toLocaleDateString('id-ID'),
            }
            : item
        )
      );

      if (onProjectUpdated) {
        apiService.getProjectDetail(selectedEvalToVerify.proyek_id).then((p) => {
          onProjectUpdated(p);
        }).catch(() => { });
      }

      setSelectedEvalToVerify(null);
      setTindakanDinasText('');
      setVerifyStatus('terverifikasi_perlu_tindak_lanjut');
    } catch (err: any) {
      alert(err.message || 'Gagal memverifikasi evaluasi.');
    }
  };

  // Helper normalisasi status proyek: hanya berjalan, selesai, ditangguhkan, rencana
  const getDisplayStatus = (st?: string, progres?: number): 'selesai' | 'berjalan' | 'ditangguhkan' | 'rencana' => {
    if (st === 'rencana' || st === 'direncanakan' || st === 'planned') return 'rencana';
    if (st === 'selesai' || (progres !== undefined && progres >= 100)) return 'selesai';
    if (st === 'berjalan' || st === 'in_progress') return 'berjalan';
    return 'ditangguhkan';
  };

  // Single source of truth: proyek yang boleh dikelola / dilihat akun saat ini
  const isPimpinanAccount =
    currentUser.role === 'pimpinan_instansi' || currentUser.role === 'aparatur_pemerintah';
  const hasExplicitAdminScope =
    currentUser.dinas_id != null || Boolean((currentUser.nama_dinas || '').trim());

  const scopedProjects = useMemo(() => {
    if (isPimpinanAccount) return projectList;
    if (currentUser.role === 'penanggung_jawab' && unlockedProject) {
      return [unlockedProject];
    }
    if (hasExplicitAdminScope) {
      return projectList.filter((p) => canAdminManageProject(currentUser, p));
    }
    return projectList;
  }, [projectList, currentUser, unlockedProject, isPimpinanAccount, hasExplicitAdminScope]);

  // Load dokumentasi proyek dari backend agar unggahan selalu muncul & tidak hilang saat refresh
  React.useEffect(() => {
    if (typeof apiService.getProjectDokumentasi !== 'function') return;
    if (scopedProjects.length === 0) return;

    let cancelled = false;
    Promise.all(
      scopedProjects.map(async (proj) => {
        try {
          const rows = await apiService.getProjectDokumentasi(proj.id);
          return rows.map((row): DokumentasiProyek => ({
            id: row.id,
            proyek_id: row.proyek_id,
            nama_proyek: proj.nama_proyek,
            nama_tahap: row.nama_tahap || 'Dokumentasi Lapangan',
            judul: row.judul || `Dokumentasi ${proj.nama_proyek}`,
            deskripsi: row.deskripsi || 'Dokumentasi progres fisik lapangan.',
            foto_url: row.url_file,
            tanggal_unggah: (row.created_at || '').split('T')[0] || new Date().toISOString().split('T')[0],
            diunggah_oleh: proj.nama_dinas || currentUser.nama_dinas || currentUser.nama,
            tipe_file: row.tipe_media === 'video' ? 'video' : 'foto',
          }));
        } catch {
          return [];
        }
      })
    ).then((groups) => {
      if (cancelled) return;
      const serverDocs = groups.flat();
      if (serverDocs.length === 0) return;
      setDokumentasiList((prev) => {
        const seenKeys = new Set(serverDocs.map((d) => `${d.id}|${d.foto_url}`));
        const localOnly = prev.filter(
          (d) => !seenKeys.has(`${d.id}|${d.foto_url}`) && !serverDocs.some((s) => s.foto_url === d.foto_url)
        );
        return [...serverDocs, ...localOnly];
      });
    });

    return () => {
      cancelled = true;
    };
  }, [scopedProjects.map((p) => p.id).join(',')]);

  const matchesScopedProject = (itemProyekId?: number | string | null, itemNamaProyek?: string | null) => {
    if (isPimpinanAccount) return true;
    const idNum = Number(itemProyekId);
    const nameNorm = (itemNamaProyek || '').trim().toLowerCase();
    return scopedProjects.some((p) => {
      if (!Number.isNaN(idNum) && idNum > 0 && Number(p.id) === idNum) return true;
      const pNameNorm = (p.nama_proyek || '').trim().toLowerCase();
      if (nameNorm && pNameNorm) {
        return nameNorm === pNameNorm || nameNorm.includes(pNameNorm) || pNameNorm.includes(nameNorm);
      }
      return false;
    });
  };

  // Filter aduan dan evaluasi sesuai proyek yang menjadi tanggung jawab akun (PJ maupun Admin Dinas)
  const projectAduanList = useMemo(() => {
    if (isPimpinanAccount) return aduanList;
    if (currentUser.role === 'penanggung_jawab' && unlockedProject) {
      return aduanList.filter((item) => matchesScopedProject(item.proyek_id, item.nama_proyek));
    }
    if (hasExplicitAdminScope) {
      return aduanList.filter((item) => matchesScopedProject(item.proyek_id, item.nama_proyek));
    }
    return aduanList;
  }, [aduanList, currentUser.role, unlockedProject, scopedProjects, isPimpinanAccount, hasExplicitAdminScope]);

  const projectAduanMenungguCount = useMemo(() => {
    return projectAduanList.filter((a) => a.status === 'menunggu').length;
  }, [projectAduanList]);

  const projectEvaluasiList = useMemo(() => {
    if (isPimpinanAccount) return evaluasiList;
    if (currentUser.role === 'penanggung_jawab' && unlockedProject) {
      return evaluasiList.filter((item) => matchesScopedProject(item.proyek_id, item.nama_proyek));
    }
    if (hasExplicitAdminScope) {
      return evaluasiList.filter((item) => matchesScopedProject(item.proyek_id, item.nama_proyek));
    }
    return evaluasiList;
  }, [evaluasiList, currentUser.role, unlockedProject, scopedProjects, isPimpinanAccount, hasExplicitAdminScope]);

  // Quick stats calculation (disinkronkan dengan scopedProjects & projectAduanList)
  const totalAnggaran = scopedProjects.reduce((acc, p) => acc + p.anggaran, 0);
  const berjalanCount = scopedProjects.filter((p) => p.status === 'berjalan').length;
  const selesaiCount = scopedProjects.filter((p) => p.status === 'selesai').length;
  const tertundaCount = scopedProjects.filter((p) => p.status === 'ditangguhkan').length;
  const aduanMenungguCount = projectAduanList.filter((a) => a.status === 'menunggu').length;

  const filteredProjects = scopedProjects.filter((p) => {
    if (filterStatus !== 'semua') {
      const normalized = getDisplayStatus(p.status, p.progres_persen);
      if (p.status !== filterStatus && normalized !== filterStatus) return false;
    }
    if (searchProj.trim()) {
      const q = searchProj.toLowerCase();
      const code = getProjectEffectiveCode(p).toLowerCase();
      const pin = getProjectEffectivePin(p).toLowerCase();
      return (
        p.nama_proyek.toLowerCase().includes(q) ||
        (p.nama_wilayah || '').toLowerCase().includes(q) ||
        (p.nama_desa || '').toLowerCase().includes(q) ||
        p.kategori.toLowerCase().includes(q) ||
        code.includes(q) ||
        pin.includes(q)
      );
    }
    return true;
  });

  const isAnyFormOpen =
    isNewProjectModalOpen ||
    !!editingProject ||
    isNewStageModalOpen ||
    !!editingStage ||
    isNewDocModalOpen ||
    !!selectedEvalToVerify ||
    !!selectedAduanToReply;

  useEffect(() => {
    if (isAnyFormOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isNewProjectModalOpen) {
          setIsNewProjectModalOpen(false);
          setCreateProjError(null);
        }
        if (editingProject) setEditingProject(null);
        if (isNewStageModalOpen) setIsNewStageModalOpen(false);
        if (editingStage) setEditingStage(null);
        if (isNewDocModalOpen) {
          setIsNewDocModalOpen(false);
          handleClearDocFile();
        }
        if (selectedEvalToVerify) setSelectedEvalToVerify(null);
        if (selectedAduanToReply) {
          setSelectedAduanToReply(null);
          setReplyError(null);
          setReplySuccessMessage(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAnyFormOpen, isNewProjectModalOpen, editingProject, isNewStageModalOpen, editingStage, isNewDocModalOpen, selectedEvalToVerify, selectedAduanToReply]);

  // ── GERBANG AKSES VERIFIKASI PENANGGUNG JAWAB PROYEK ──
  if (currentUser.role === 'penanggung_jawab' && !unlockedProject) {
    return (
      <div className="max-w-5xl w-full mx-auto py-6 sm:py-8 px-4 space-y-7 animate-fade-in">
        {/* Toast Notifikasi Feedback Copy */}
        {copyFeedback && (
          <div className="fixed top-6 right-6 z-50 bg-[#184C78] text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 animate-bounce">
            <CheckCheck className="w-4 h-4 text-emerald-400" />
            <span>{copyFeedback} berhasil disalin ke clipboard!</span>
          </div>
        )}

        {/* Split Card */}
        <div className="bg-white rounded-3xl border border-[#DCE0E6] shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Panel: Navy Branding */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#0B2540] via-[#10385C] to-[#184C78] text-white p-8 sm:p-10 flex flex-col justify-center">
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              Gerbang Akses Penanggung Jawab Proyek
            </h2>
            <p className="text-xs sm:text-sm text-white/80 mt-3 leading-relaxed">
              Masukkan kode registrasi proyek dan kunci akses khusus dari Pimpinan Instansi / Dinas untuk membuka lembar kerja proyek Anda.
            </p>
          </div>

          {/* Right Panel: Verification Form */}
          <form onSubmit={handleVerifyGate} autoComplete="off" className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-4">
            {gateError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800 text-xs">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Akses Ditolak / Tidak Ditemukan</p>
                  <p className="mt-0.5 leading-relaxed">{gateError}</p>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="gate_kode_proyek" className="block text-xs font-bold text-[#0B1220] mb-1.5">
                Nomor Seri / Kode Registrasi Proyek
              </label>
              <input
                id="gate_kode_proyek"
                name="project_registration_code_noautofill"
                autoComplete="off"
                type="text"
                required
                value={gateCode}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  if (!val.includes('@')) {
                    setGateCode(val);
                  }
                }}
                placeholder="Contoh: SKD-SKD-001 atau LMG-JTS-001"
                className="w-full px-4 py-2.5 bg-[#F5F7FA] border border-[#DCE0E6] rounded-xl text-sm text-[#0B1220] placeholder:text-[#94A3B8] outline-none focus:border-[#184C78] focus:bg-white transition-colors"
              />
              <p className="text-[11px] text-[#64748B] mt-1">
                Kecamatan - Desa - Urutan, diterbitkan saat proyek diinput.
              </p>
            </div>

            <div>
              <label htmlFor="gate_password" className="block text-xs font-bold text-[#0B1220] mb-1.5">
                Kunci Akses Khusus / Password Proyek
              </label>
              <div className="relative">
                <input
                  id="gate_password"
                  name="project_security_pin_noautofill"
                  autoComplete="new-password"
                  type={showGatePassword ? 'text' : 'password'}
                  required
                  value={gatePassword}
                  onChange={(e) => setGatePassword(e.target.value)}
                  placeholder="Masukkan kunci akses"
                  className="w-full px-4 pr-10 py-2.5 bg-[#F5F7FA] border border-[#DCE0E6] rounded-xl text-sm text-[#0B1220] placeholder:text-[#94A3B8] outline-none focus:border-[#184C78] focus:bg-white transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowGatePassword(!showGatePassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#184C78] cursor-pointer"
                  aria-label="Tampilkan atau sembunyikan kunci akses"
                >
                  {showGatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#64748B] mt-1">
                Diserahkan pimpinan kepada mandor / pelaksana.
              </p>
            </div>

            <button
              type="submit"
              disabled={isVerifyingGate}
              className="w-full py-3 bg-[#184C78] hover:bg-[#12395b] text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 mt-1"
            >
              {isVerifyingGate ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Memverifikasi Otorisasi Proyek...</span>
                </>
              ) : (
                <span>Buka Lembar Kerja Proyek</span>
              )}
            </button>
          </form>
        </div>

        {/* Pilihan Proyek Demo (tanpa menampilkan kunci akses) */}
        <div className="space-y-3.5">
          <div>
            <h3 className="text-sm font-extrabold font-heading text-[#0B1220]">
              Pilihan proyek untuk pengujian (mode demo)
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Gunakan data contoh. Kunci akses tidak ditampilkan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {projectList.slice(0, 4).map((demoProj) => {
              const effCode = getProjectEffectiveCode(demoProj);
              return (
                <div
                  key={demoProj.id}
                  className="bg-white rounded-2xl border border-[#DCE0E6] p-4 flex flex-col justify-between gap-4 hover:border-[#184C78]/40 transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono font-bold text-[#184C78]">
                      {effCode}
                    </div>
                    <div className="text-sm font-bold text-[#0B1220] leading-snug line-clamp-2 mt-1">
                      {demoProj.nama_proyek}
                    </div>
                    <div className="text-xs text-[#64748B] mt-1 truncate">
                      {demoProj.nama_wilayah || 'Kab. Lamongan'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectDemoProject(demoProj)}
                    className="w-full py-2 rounded-xl border border-[#184C78]/40 bg-white hover:bg-[#EBF4FB] text-[#184C78] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Buka lembar kerja
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={createModalOnly ? '' : 'space-y-6 animate-hero-in'}>
      {/* Toast Notifikasi Feedback Copy */}
      {!createModalOnly && copyFeedback && (
        <div className="fixed top-6 right-6 z-50 bg-[#184C78] text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 animate-bounce">
          <CheckCheck className="w-4 h-4 text-emerald-400" />
          <span>{copyFeedback} berhasil disalin ke clipboard!</span>
        </div>
      )}

      {/* ── MODAL: INPUT PROYEK BARU ── */}
      {isNewProjectModalOpen && renderPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-new-project-title"
          className="fixed inset-0 z-[9999] overflow-y-auto bg-black/65 backdrop-blur-xs animate-fade-in"
          onClick={() => {
            setIsNewProjectModalOpen(false);
            setCreateProjError(null);
          }}
        >
          <div className="flex min-h-full items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
            <div
              className="relative w-full max-w-lg sm:max-w-2xl lg:max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left border border-slate-200 my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Clean White Header with subtle curved lines */}
              <div className="relative bg-white border-b border-slate-200 px-6 sm:px-8 py-5 flex items-start justify-between gap-4 shrink-0 overflow-hidden">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 360 120"
                  fill="none"
                  className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-60"
                >
                  <path d="M80 -20 C 110 50, 190 90, 380 65" stroke="#E2E8F0" strokeWidth="1.5" />
                  <path d="M125 -20 C 155 60, 230 105, 380 90" stroke="#E2E8F0" strokeWidth="1.5" />
                  <path d="M170 -20 C 200 70, 270 115, 380 112" stroke="#E2E8F0" strokeWidth="1.5" />
                </svg>
                <div className="relative z-10">
                  <h3 id="modal-new-project-title" className="font-heading text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
                    Input data proyek baru
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-snug">
                    Proyek langsung masuk peta interaktif dan dapat dipantau warga
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewProjectModalOpen(false);
                    setCreateProjError(null);
                  }}
                  className="relative z-10 min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Tutup Modal"
                  aria-label="Tutup Modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable 2-Column Editorial Form Body */}
              <form onSubmit={handleCreateProject} className="flex flex-col flex-1 overflow-hidden min-h-0">
                <div className="flex-1 overflow-y-auto px-6 sm:px-8 divide-y divide-slate-200 text-xs scrollbar-thin">
                  {/* SECTION 1: DATA PROYEK */}
                  <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">Data proyek</h4>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        Nama, anggaran, jadwal, dan uraian pekerjaan.
                      </p>
                    </div>
                    <div className="space-y-4">
                      <div>
                        <label htmlFor="nama_proyek" className="block font-semibold text-slate-800 mb-1.5">
                          Nama proyek
                        </label>
                        <input
                          id="nama_proyek"
                          type="text"
                          required
                          placeholder="Contoh: Peningkatan Jalan Raya Arjuno KM 1–3"
                          value={newProjectForm.nama_proyek}
                          onChange={(e) => setNewProjectForm({ ...newProjectForm, nama_proyek: e.target.value })}
                          className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="kategori" className="block font-semibold text-slate-800 mb-1.5">
                            Kategori sektor
                          </label>
                          <select
                            id="kategori"
                            value={newProjectForm.kategori}
                            onChange={(e) => setNewProjectForm({ ...newProjectForm, kategori: e.target.value as any })}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          >
                            <option value="jalan">Jalan Raya &amp; Koridor</option>
                            <option value="jembatan">Jembatan &amp; Penghubung</option>
                            <option value="drainase">Drainase &amp; Sanitasi</option>
                            <option value="fasilitas">Gedung &amp; Fasilitas Publik</option>
                            <option value="taman">Taman &amp; RTH</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor="anggaran" className="block font-semibold text-slate-800 mb-1.5">
                            Pagu anggaran (Rp)
                          </label>
                          <input
                            id="anggaran"
                            type="number"
                            required
                            min={10000000}
                            step={10000000}
                            value={newProjectForm.anggaran}
                            onChange={(e) => setNewProjectForm({ ...newProjectForm, anggaran: Number(e.target.value) })}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 tabular-nums outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="tanggal_mulai" className="block font-semibold text-slate-800 mb-1.5">
                            Tanggal mulai
                          </label>
                          <input
                            id="tanggal_mulai"
                            type="date"
                            required
                            value={newProjectForm.tanggal_mulai}
                            onChange={(e) => setNewProjectForm({ ...newProjectForm, tanggal_mulai: e.target.value })}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>
                        <div>
                          <label htmlFor="estimasi_selesai" className="block font-semibold text-slate-800 mb-1.5">
                            Target rampung
                          </label>
                          <input
                            id="estimasi_selesai"
                            type="date"
                            required
                            min={newProjectForm.tanggal_mulai}
                            value={newProjectForm.estimasi_selesai}
                            onChange={(e) => setNewProjectForm({ ...newProjectForm, estimasi_selesai: e.target.value })}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="deskripsi" className="block font-semibold text-slate-800 mb-1.5">
                          Uraian pekerjaan
                        </label>
                        <textarea
                          id="deskripsi"
                          rows={3}
                          required
                          placeholder="Jelaskan ruang lingkup konstruksi"
                          value={newProjectForm.deskripsi}
                          onChange={(e) => setNewProjectForm({ ...newProjectForm, deskripsi: e.target.value })}
                          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">Status pekerjaan</label>
                          <select
                            value={newProjectForm.status}
                            onChange={(e) => {
                              const newStatus = e.target.value as any;
                              setNewProjectForm({
                                ...newProjectForm,
                                status: newStatus,
                                progres_persen: newStatus === 'rencana' ? 0 : newProjectForm.progres_persen,
                              });
                            }}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          >
                            <option value="rencana">Rencana (Proyek yang Akan Datang)</option>
                            <option value="berjalan">Sedang Berjalan</option>
                            <option value="selesai">Selesai</option>
                            <option value="ditangguhkan">Ditangguhkan</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">Progres awal (%)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={newProjectForm.progres_persen}
                            onChange={(e) => setNewProjectForm({ ...newProjectForm, progres_persen: Number(e.target.value) })}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 tabular-nums outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* SECTION 2: LOKASI */}
                  <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">Lokasi</h4>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        Wilayah terisi otomatis dari titik di peta.
                      </p>
                    </div>
                    <div className="space-y-4">
                      <LocationPickerMap
                        latitude={newProjectForm.latitude}
                        longitude={newProjectForm.longitude}
                        onChange={handleMapLocationChange}
                        kategori={newProjectForm.kategori}
                        wilayahName={newProjectForm.nama_wilayah}
                        desaName={newProjectForm.nama_desa}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="latitude" className="block font-semibold text-slate-800 mb-1.5">
                            Latitude
                          </label>
                          <input
                            id="latitude"
                            type="number"
                            step="0.0001"
                            required
                            value={newProjectForm.latitude}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              handleMapLocationChange({ lat: val, lng: newProjectForm.longitude });
                            }}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 tabular-nums outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>
                        <div>
                          <label htmlFor="longitude" className="block font-semibold text-slate-800 mb-1.5">
                            Longitude
                          </label>
                          <input
                            id="longitude"
                            type="number"
                            step="0.0001"
                            required
                            value={newProjectForm.longitude}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              handleMapLocationChange({ lat: newProjectForm.latitude, lng: val });
                            }}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 tabular-nums outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            const newCode = generateProjectSerialNumber(
                              newProjectForm.nama_wilayah,
                              newProjectForm.nama_desa,
                              'skala_desa',
                              projectList
                            );
                            setNewProjectForm({
                              ...newProjectForm,
                              skala_proyek: 'skala_desa',
                              kode_proyek: newCode,
                            });
                          }}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${newProjectForm.skala_proyek === 'skala_desa'
                            ? 'bg-white border-[#0E3A5D] ring-1 ring-[#0E3A5D]'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                        >
                          <div
                            className={`mt-0.5 w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${newProjectForm.skala_proyek === 'skala_desa'
                              ? 'border-[#0E3A5D]'
                              : 'border-slate-300'
                              }`}
                          >
                            {newProjectForm.skala_proyek === 'skala_desa' && (
                              <div className="w-2 h-2 rounded-full bg-[#0E3A5D]" />
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-xs text-slate-900">Skala desa / kelurahan</div>
                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                              Satu desa atau kelurahan (KEC-DES-XXX)
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const newCode = generateProjectSerialNumber(
                              newProjectForm.nama_wilayah,
                              undefined,
                              'skala_kecamatan',
                              projectList
                            );
                            setNewProjectForm({
                              ...newProjectForm,
                              skala_proyek: 'skala_kecamatan',
                              kode_proyek: newCode,
                            });
                          }}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${newProjectForm.skala_proyek === 'skala_kecamatan'
                            ? 'bg-white border-[#0E3A5D] ring-1 ring-[#0E3A5D]'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                        >
                          <div
                            className={`mt-0.5 w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${newProjectForm.skala_proyek === 'skala_kecamatan'
                              ? 'border-[#0E3A5D]'
                              : 'border-slate-300'
                              }`}
                          >
                            {newProjectForm.skala_proyek === 'skala_kecamatan' && (
                              <div className="w-2 h-2 rounded-full bg-[#0E3A5D]" />
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-xs text-slate-900">Skala kecamatan</div>
                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                              Koridor lintas desa (KEC-XXX)
                            </p>
                          </div>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Kecamatan
                          </label>
                          <select
                            value={newProjectForm.nama_wilayah}
                            onChange={(e) => {
                              const selName = e.target.value;
                              const matched = WILAYAH_DATA.kecamatanList.find((k) => k.nama === selName);
                              const newLat = matched ? matched.koordinatPusat[0] : newProjectForm.latitude;
                              const newLng = matched ? matched.koordinatPusat[1] : newProjectForm.longitude;
                              const newCode = newProjectForm.skala_proyek === 'skala_kecamatan'
                                ? generateProjectSerialNumber(selName, undefined, 'skala_kecamatan', projectList)
                                : generateProjectSerialNumber(selName, newProjectForm.nama_desa, 'skala_desa', projectList);
                              setNewProjectForm({
                                ...newProjectForm,
                                nama_wilayah: selName,
                                latitude: newLat,
                                longitude: newLng,
                                kode_proyek: newCode,
                              });
                            }}
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          >
                            {WILAYAH_DATA.kecamatanList.map((k) => (
                              <option key={k.nama} value={k.nama}>
                                {k.nama}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Desa / kelurahan
                          </label>
                          {newProjectForm.skala_proyek === 'skala_desa' ? (
                            <select
                              value={newProjectForm.desa_id || (desaOptions[0]?.id ?? '')}
                              disabled={isLoadingDesa}
                              onChange={(e) => {
                                const selId = Number(e.target.value);
                                const selDesa = desaOptions.find((d) => d.id === selId);
                                const selName = selDesa ? selDesa.nama_wilayah : 'Kelurahan';
                                const desaCoords =
                                  findCoordinatesByDesa(selId, newProjectForm.nama_wilayah) ||
                                  findCoordinatesByDesa(selName, newProjectForm.nama_wilayah);
                                const newLat = desaCoords ? desaCoords[0] : newProjectForm.latitude;
                                const newLng = desaCoords ? desaCoords[1] : newProjectForm.longitude;
                                const newCode = generateProjectSerialNumber(
                                  newProjectForm.nama_wilayah,
                                  selName,
                                  'skala_desa',
                                  projectList
                                );
                                setNewProjectForm({
                                  ...newProjectForm,
                                  desa_id: selId,
                                  nama_desa: selName,
                                  latitude: newLat,
                                  longitude: newLng,
                                  kode_proyek: newCode,
                                });
                              }}
                              className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D] disabled:bg-slate-100"
                            >
                              {isLoadingDesa ? (
                                <option value="">Memuat daftar desa...</option>
                              ) : desaOptions.length > 0 ? (
                                desaOptions.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.nama_wilayah}
                                  </option>
                                ))
                              ) : (
                                <option value="">Pusat Kecamatan / Ibu Kota</option>
                              )}
                            </select>
                          ) : (
                            <div className="min-h-[42px] px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs flex items-center">
                              Cakupan lintas wilayah kecamatan
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* SECTION 3: PENANGGUNG JAWAB */}
                  <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">Penanggung jawab</h4>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        Tampil di detail proyek pada peta publik sesuai data LPSE.
                      </p>
                    </div>
                    <div className="space-y-3.5">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1.5">
                          Dinas penanggung jawab <span className="text-red-600">*</span>
                        </label>
                        <select
                          value={newProjectForm.dinas_id}
                          onChange={(e) => {
                            const selId = Number(e.target.value);
                            const selDinas = DAFTAR_DINAS_LAMONGAN.find((d) => d.id === selId);
                            setNewProjectForm({
                              ...newProjectForm,
                              dinas_id: selId,
                              nama_dinas: selDinas ? selDinas.nama : newProjectForm.nama_dinas,
                            });
                          }}
                          className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                        >
                          {DAFTAR_DINAS_LAMONGAN.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.nama}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Pejabat Pembuat Komitmen (PPK)
                          </label>
                          <input
                            type="text"
                            value={newProjectForm.pejabat_pembuat_komitmen}
                            onChange={(e) =>
                              setNewProjectForm({ ...newProjectForm, pejabat_pembuat_komitmen: e.target.value })
                            }
                            placeholder="Contoh: Suyitno, S.T."
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Kontraktor pelaksana
                          </label>
                          <input
                            type="text"
                            value={newProjectForm.kontraktor_pelaksana}
                            onChange={(e) =>
                              setNewProjectForm({ ...newProjectForm, kontraktor_pelaksana: e.target.value })
                            }
                            placeholder="Contoh: CV Jaya Abadi"
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Konsultan pengawas
                          </label>
                          <input
                            type="text"
                            value={newProjectForm.konsultan_pengawas}
                            onChange={(e) =>
                              setNewProjectForm({ ...newProjectForm, konsultan_pengawas: e.target.value })
                            }
                            placeholder="Contoh: CV Sinar Karya Konsultan"
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Kepala mandor / site manager
                          </label>
                          <input
                            type="text"
                            value={newProjectForm.kepala_mandor}
                            onChange={(e) =>
                              setNewProjectForm({ ...newProjectForm, kepala_mandor: e.target.value })
                            }
                            placeholder="Contoh: H. Suwandi"
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Nomor kontrak LPSE
                          </label>
                          <input
                            type="text"
                            value={newProjectForm.nomor_kontrak_lpse}
                            onChange={(e) =>
                              setNewProjectForm({ ...newProjectForm, nomor_kontrak_lpse: e.target.value })
                            }
                            placeholder="602/SPK-JLN/LAM-JLN-2026-003"
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 font-mono text-xs placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Sumber pembiayaan
                          </label>
                          <input
                            type="text"
                            value={newProjectForm.sumber_dana}
                            onChange={(e) =>
                              setNewProjectForm({ ...newProjectForm, sumber_dana: e.target.value })
                            }
                            placeholder="APBD Kab. Lamongan"
                            className="w-full min-h-[42px] px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* SECTION 4: AKSES DAN PUBLIKASI */}
                  <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">Akses dan publikasi</h4>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        Kode dan kunci dibuat otomatis oleh sistem.
                      </p>
                    </div>
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Kode seri proyek
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              required
                              value={newProjectForm.kode_proyek}
                              onChange={(e) =>
                                setNewProjectForm({ ...newProjectForm, kode_proyek: e.target.value.toUpperCase() })
                              }
                              placeholder="LMG-JTS-001"
                              className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 font-mono font-bold text-xs tracking-wider text-slate-900 bg-white border border-slate-200 rounded-xl outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const refreshed = generateProjectSerialNumber(
                                  newProjectForm.nama_wilayah,
                                  newProjectForm.skala_proyek === 'skala_desa' ? newProjectForm.nama_desa : undefined,
                                  newProjectForm.skala_proyek,
                                  projectList
                                );
                                setNewProjectForm({ ...newProjectForm, kode_proyek: refreshed });
                              }}
                              className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Buat ulang
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            Mengikuti kode kecamatan dan desa
                          </p>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Kunci akses khusus
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              required
                              value={newProjectForm.kode_akses}
                              onChange={(e) =>
                                setNewProjectForm({ ...newProjectForm, kode_akses: e.target.value })
                              }
                              placeholder="PJ-44510"
                              className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 font-mono font-bold text-xs tracking-wider text-slate-900 bg-white border border-slate-200 rounded-xl outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const newPin = generateRandomAccessKey();
                                setNewProjectForm({ ...newProjectForm, kode_akses: newPin });
                              }}
                              className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Acak
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyText(newProjectForm.kode_akses, 'Kunci Akses Form')}
                              className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              {copyFeedback === 'Kunci Akses Form' ? 'Disalin!' : 'Salin'}
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            Berikan hanya ke penanggung jawab proyek
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-xs text-slate-900">Publikasikan ke publik</div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Tampil di peta warga dan memicu notifikasi peringatan dini
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={newProjectForm.is_published}
                          onChange={(e) => setNewProjectForm({ ...newProjectForm, is_published: e.target.checked })}
                          className="w-4 h-4 accent-[#0E3A5D] rounded cursor-pointer shrink-0"
                        />
                      </div>

                      {createProjError && (
                        <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs">
                          <p className="font-semibold">{createProjError}</p>
                        </div>
                      )}
                    </div>
                  </section>
                </div>

                {/* Sticky Clean White Footer */}
                <div className="px-6 sm:px-8 py-4 bg-white border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewProjectModalOpen(false);
                      setCreateProjError(null);
                    }}
                    className="w-full sm:w-auto min-h-[42px] px-5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-center"
                    disabled={isSubmittingNewProj}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingNewProj}
                    className="w-full sm:w-auto min-h-[42px] px-6 text-xs font-bold text-white bg-[#0E3A5D] hover:bg-[#0B2C47] rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmittingNewProj ? 'Menyimpan...' : 'Simpan & publikasikan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: SUNTING DATA PROYEK ── */}
      {editingProject && (() => {
        const isProjectCompleted = editingProject.status === 'selesai' || editingProject.progres_persen >= 100;
        const editCode = getProjectEffectiveCode(editingProject);
        const editPin = getProjectEffectivePin(editingProject);

        return renderPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-edit-project-title"
            className="fixed inset-0 z-[9999] overflow-y-auto bg-black/65 backdrop-blur-xs animate-fade-in"
            onClick={() => setEditingProject(null)}
          >
            <div className="flex min-h-full items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
              <div
                className="relative w-full max-w-lg sm:max-w-2xl lg:max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left border border-slate-200 my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Clean White Header with subtle curved lines */}
                <div className="relative bg-white border-b border-slate-200 px-6 sm:px-8 py-5 flex items-start justify-between gap-4 shrink-0 overflow-hidden">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 360 120"
                    fill="none"
                    className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-60"
                  >
                    <path d="M80 -20 C 110 50, 190 90, 380 65" stroke="#E2E8F0" strokeWidth="1.5" />
                    <path d="M125 -20 C 155 60, 230 105, 380 90" stroke="#E2E8F0" strokeWidth="1.5" />
                    <path d="M170 -20 C 200 70, 270 115, 380 112" stroke="#E2E8F0" strokeWidth="1.5" />
                  </svg>
                  <div className="relative z-10 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 leading-tight">
                      Sunting data proyek · {editCode}
                    </div>
                    <h3 id="modal-edit-project-title" className="font-heading text-lg sm:text-xl font-extrabold text-slate-900 leading-snug mt-0.5 break-words">
                      {editingProject.nama_proyek}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingProject(null)}
                    className="relative z-10 min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title="Tutup Modal"
                    aria-label="Tutup Modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrollable 2-Column Editorial Form Body */}
                <form onSubmit={handleUpdateProject} className="flex flex-col flex-1 overflow-hidden min-h-0">
                  <div className="flex-1 overflow-y-auto px-6 sm:px-8 divide-y divide-slate-200 text-xs scrollbar-thin">
                    {(editError || isProjectCompleted) && (
                      <div className="py-4 space-y-3">
                        {editError && (
                          <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                            <div>
                              <strong className="block font-semibold">Validasi Gagal</strong>
                              <span>{editError}</span>
                            </div>
                          </div>
                        )}
                        {isProjectCompleted && (
                          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-start gap-2.5">
                            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            <div>
                              <div className="font-bold text-emerald-950 flex flex-wrap items-center gap-2">
                                <span>Proyek Berstatus Selesai (FHO / PHO)</span>
                                <span className="bg-emerald-100 text-emerald-800 font-mono text-[10px] px-2 py-0.5 rounded border border-emerald-300">
                                  Data Inti Terkunci
                                </span>
                              </div>
                              <p className="text-emerald-800 text-[11px] mt-0.5 leading-relaxed">
                                Pagu anggaran, nama proyek, kategori sektor, dan jadwal pelaksanaan dikunci demi kepatuhan audit LPSE &amp; BPK RI karena proyek telah selesai 100%.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* SECTION 1: DATA PROYEK */}
                    <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">Data proyek</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Spesifikasi, anggaran, jadwal, dan capaian fisik.
                        </p>
                      </div>
                      <div className="space-y-4">
                        <div>
                          <label htmlFor="edit_nama_proyek" className="block font-semibold text-slate-800 mb-1.5">
                            Nama proyek {isProjectCompleted && <span className="text-xs font-normal text-slate-500">(Terkunci)</span>}
                          </label>
                          <input
                            id="edit_nama_proyek"
                            type="text"
                            required
                            disabled={isProjectCompleted}
                            value={editForm.nama_proyek}
                            onChange={(e) => setEditForm({ ...editForm, nama_proyek: e.target.value })}
                            className={`w-full min-h-[42px] px-3.5 py-2 border rounded-xl outline-none transition-colors ${isProjectCompleted
                              ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed select-none'
                              : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                              }`}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label htmlFor="edit_kategori" className="block font-semibold text-slate-800 mb-1.5">
                              Kategori sektor
                            </label>
                            <div className="relative">
                              <select
                                id="edit_kategori"
                                disabled={isProjectCompleted}
                                value={editForm.kategori}
                                onChange={(e) => setEditForm({ ...editForm, kategori: e.target.value as ProyekKategori })}
                                className={`w-full min-h-[42px] pl-3.5 pr-9 py-2 border rounded-xl outline-none appearance-none transition-colors ${isProjectCompleted
                                  ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                                  : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                  }`}
                              >
                                <option value="jalan">Jalan Raya &amp; Koridor</option>
                                <option value="jembatan">Jembatan &amp; Penghubung</option>
                                <option value="drainase">Drainase &amp; Saluran Air</option>
                                <option value="fasilitas">Gedung &amp; Fasilitas Publik</option>
                                <option value="taman">Taman &amp; Lanskap</option>
                              </select>
                              <ChevronDown aria-hidden="true" className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="edit_anggaran" className="block font-semibold text-slate-800 mb-1.5">
                              Pagu anggaran (Rp)
                            </label>
                            <input
                              id="edit_anggaran"
                              type="number"
                              required
                              min={0}
                              disabled={isProjectCompleted}
                              value={editForm.anggaran}
                              onChange={(e) => setEditForm({ ...editForm, anggaran: Number(e.target.value) })}
                              className={`w-full min-h-[42px] px-3.5 py-2 border rounded-xl tabular-nums outline-none transition-colors ${isProjectCompleted
                                ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed select-none'
                                : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label htmlFor="edit_tanggal_mulai" className="block font-semibold text-slate-800 mb-1.5">
                              Tanggal mulai
                            </label>
                            <input
                              id="edit_tanggal_mulai"
                              type="date"
                              required
                              disabled={isProjectCompleted}
                              value={editForm.tanggal_mulai}
                              onChange={(e) => setEditForm({ ...editForm, tanggal_mulai: e.target.value })}
                              className={`w-full min-h-[42px] px-3.5 py-2 border rounded-xl outline-none transition-colors ${isProjectCompleted
                                ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed select-none'
                                : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>

                          <div>
                            <label htmlFor="edit_estimasi_selesai" className="block font-semibold text-slate-800 mb-1.5">
                              Estimasi selesai
                            </label>
                            <input
                              id="edit_estimasi_selesai"
                              type="date"
                              required
                              disabled={isProjectCompleted}
                              value={editForm.estimasi_selesai}
                              onChange={(e) => setEditForm({ ...editForm, estimasi_selesai: e.target.value })}
                              className={`w-full min-h-[42px] px-3.5 py-2 border rounded-xl outline-none transition-colors ${isProjectCompleted
                                ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed select-none'
                                : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label htmlFor="edit_status" className="block font-semibold text-slate-800 mb-1.5">
                              Status proyek
                            </label>
                            <div className="relative">
                              <select
                                id="edit_status"
                                disabled={isProjectCompleted}
                                value={editForm.status}
                                onChange={(e) => {
                                  const newStatus = e.target.value as ProyekStatus;
                                  setEditForm({
                                    ...editForm,
                                    status: newStatus,
                                    progres_persen: newStatus === 'rencana' ? 0 : editForm.progres_persen,
                                  });
                                }}
                                className={`w-full min-h-[42px] pl-3.5 pr-9 py-2 border rounded-xl outline-none appearance-none transition-colors ${isProjectCompleted
                                  ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                                  : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                  }`}
                              >
                                <option value="rencana">Rencana (Proyek yang Akan Datang)</option>
                                <option value="berjalan">Sedang Berjalan</option>
                                <option value="selesai">Selesai (FHO)</option>
                                <option value="ditangguhkan">Ditangguhkan / Tertunda</option>
                              </select>
                              <ChevronDown aria-hidden="true" className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="edit_progres_persen" className="block font-semibold text-slate-800 mb-1.5">
                              Progres fisik (%)
                            </label>
                            <input
                              id="edit_progres_persen"
                              type="number"
                              min={0}
                              max={100}
                              required
                              disabled={isProjectCompleted}
                              value={editForm.progres_persen}
                              onChange={(e) => setEditForm({ ...editForm, progres_persen: Number(e.target.value) })}
                              className={`w-full min-h-[42px] px-3.5 py-2 border rounded-xl tabular-nums outline-none transition-colors ${isProjectCompleted
                                ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed select-none'
                                : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                              Saat ini {editingProject.progres_persen}%
                            </p>
                          </div>
                        </div>

                        {!isProjectCompleted && editForm.progres_persen < editingProject.progres_persen && (
                          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                            <div className="flex items-center gap-1.5 font-bold text-amber-800 text-[11px]">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>Penurunan progres fisik terdeteksi ({editingProject.progres_persen}% → {editForm.progres_persen}%)</span>
                            </div>
                            <p className="text-[11px] text-amber-900 leading-snug">
                              Penurunan persentase progres wajib menyertakan alasan minimal 10 karakter untuk riwayat audit trail.
                            </p>
                            <div>
                              <label htmlFor="edit_catatan_perubahan" className="block font-semibold text-amber-900 mb-1">
                                Alasan penurunan progres <span className="text-red-600">*</span>
                              </label>
                              <textarea
                                id="edit_catatan_perubahan"
                                rows={2}
                                required
                                placeholder="Contoh: Revisi volume lapangan, perbaikan struktur cor beton yang retak..."
                                value={editForm.catatan_perubahan}
                                onChange={(e) => setEditForm({ ...editForm, catatan_perubahan: e.target.value })}
                                className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl outline-none focus:border-amber-500 text-xs"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* SECTION 2: PENANGGUNG JAWAB */}
                    <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">Penanggung jawab</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Tampil di peta publik sesuai data LPSE.
                        </p>
                      </div>
                      <div className="space-y-3.5">
                        <div>
                          <label className="block font-semibold text-slate-800 mb-1.5">
                            Dinas penanggung jawab
                          </label>
                          <div className="relative">
                            <select
                              disabled={isProjectCompleted}
                              value={editForm.dinas_id}
                              onChange={(e) => {
                                const selId = Number(e.target.value);
                                const selDinas = DAFTAR_DINAS_LAMONGAN.find((d) => d.id === selId);
                                setEditForm({
                                  ...editForm,
                                  dinas_id: selId,
                                  nama_dinas: selDinas ? selDinas.nama : editForm.nama_dinas,
                                });
                              }}
                              className={`w-full min-h-[42px] pl-3.5 pr-9 py-2 text-xs border rounded-xl outline-none appearance-none font-medium ${isProjectCompleted ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            >
                              {DAFTAR_DINAS_LAMONGAN.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.nama}
                                </option>
                              ))}
                            </select>
                            <ChevronDown aria-hidden="true" className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block font-semibold text-slate-800 mb-1.5">
                              Pejabat Pembuat Komitmen (PPK)
                            </label>
                            <input
                              type="text"
                              disabled={isProjectCompleted}
                              value={editForm.pejabat_pembuat_komitmen}
                              onChange={(e) => setEditForm({ ...editForm, pejabat_pembuat_komitmen: e.target.value })}
                              placeholder="Contoh: Dwi Prasetyo, S.T."
                              className={`w-full min-h-[42px] px-3.5 py-2 text-xs border rounded-xl outline-none ${isProjectCompleted ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-800 mb-1.5">
                              Kontraktor pelaksana
                            </label>
                            <input
                              type="text"
                              disabled={isProjectCompleted}
                              value={editForm.kontraktor_pelaksana}
                              onChange={(e) => setEditForm({ ...editForm, kontraktor_pelaksana: e.target.value })}
                              placeholder="Contoh: CV Jaya Abadi Konstruksi"
                              className={`w-full min-h-[42px] px-3.5 py-2 text-xs border rounded-xl outline-none ${isProjectCompleted ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-800 mb-1.5">
                              Konsultan pengawas
                            </label>
                            <input
                              type="text"
                              disabled={isProjectCompleted}
                              value={editForm.konsultan_pengawas}
                              onChange={(e) => setEditForm({ ...editForm, konsultan_pengawas: e.target.value })}
                              placeholder="Contoh: CV Multi Rekayasa Graha"
                              className={`w-full min-h-[42px] px-3.5 py-2 text-xs border rounded-xl outline-none ${isProjectCompleted ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-800 mb-1.5">
                              Kepala mandor / site manager
                            </label>
                            <input
                              type="text"
                              disabled={isProjectCompleted}
                              value={editForm.kepala_mandor}
                              onChange={(e) => setEditForm({ ...editForm, kepala_mandor: e.target.value })}
                              placeholder="Contoh: Budi Hermawan & Suharno"
                              className={`w-full min-h-[42px] px-3.5 py-2 text-xs border rounded-xl outline-none ${isProjectCompleted ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-800 mb-1.5">
                              Nomor kontrak LPSE
                            </label>
                            <input
                              type="text"
                              disabled={isProjectCompleted}
                              value={editForm.nomor_kontrak_lpse}
                              onChange={(e) => setEditForm({ ...editForm, nomor_kontrak_lpse: e.target.value })}
                              placeholder="640/SPK-DRA/LAM-DRA-2026-004"
                              className={`w-full min-h-[42px] px-3.5 py-2 font-mono text-xs border rounded-xl outline-none ${isProjectCompleted ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-800 mb-1.5">
                              Sumber pembiayaan
                            </label>
                            <input
                              type="text"
                              disabled={isProjectCompleted}
                              value={editForm.sumber_dana}
                              onChange={(e) => setEditForm({ ...editForm, sumber_dana: e.target.value })}
                              placeholder="APBD Kab. Lamongan"
                              className={`w-full min-h-[42px] px-3.5 py-2 text-xs border rounded-xl outline-none ${isProjectCompleted ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed' : 'bg-white border-slate-200 text-slate-900 focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]'
                                }`}
                            />
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* SECTION 3: FOTO UTAMA */}
                    <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">Foto utama</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Banner saat proyek diklik di peta. Tanpa foto, peta menampilkan gambar pengganti.
                        </p>
                      </div>
                      <div>
                        <input
                          type="file"
                          ref={editPhotoInputRef}
                          accept="image/jpeg,image/png,image/webp,image/jpg"
                          onChange={handleEditPhotoSelect}
                          className="hidden"
                        />

                        {editForm.foto_url ? (
                          <div className="space-y-2">
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 h-40 bg-slate-900 group">
                              <img
                                src={editForm.foto_url}
                                alt="Pratinjau Foto Proyek"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => editPhotoInputRef.current?.click()}
                                  className="px-3.5 py-2 bg-white text-slate-900 text-xs font-bold rounded-xl hover:bg-slate-100 cursor-pointer"
                                >
                                  Ganti foto
                                </button>
                                <button
                                  type="button"
                                  onClick={handleRemoveEditPhoto}
                                  className="px-3.5 py-2 bg-red-600 text-white text-xs font-bold rounded-xl hover:bg-red-700 cursor-pointer"
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => editPhotoInputRef.current?.click()}
                            className="w-full border border-dashed border-slate-300 hover:border-[#0E3A5D] bg-slate-50/60 hover:bg-slate-50 rounded-xl px-4 py-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors"
                          >
                            <div className="font-bold text-xs sm:text-sm text-slate-900">
                              Pilih dan unggah foto lapangan
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">
                              JPG, PNG, atau WebP, maksimal 8 MB
                            </p>
                          </button>
                        )}
                      </div>
                    </section>

                    {/* SECTION 4: AKSES DAN PUBLIKASI */}
                    <section className="py-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-4 md:gap-8">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">Akses dan publikasi</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Dipakai penanggung jawab untuk masuk ke portalnya.
                        </p>
                      </div>
                      <div className="divide-y divide-slate-100">
                        <div className="pb-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500">Kode proyek</div>
                            <div className="font-mono font-extrabold text-xs sm:text-sm tracking-wider text-slate-900 mt-0.5 truncate">
                              {editCode}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyText(editCode, `Kode Proyek ${editCode}`)}
                            title="Salin Kode Proyek"
                            className="min-h-[38px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 cursor-pointer shrink-0"
                          >
                            Salin
                          </button>
                        </div>

                        <div className="py-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500">PIN penanggung jawab</div>
                            <div className="font-mono font-extrabold text-xs sm:text-sm tracking-wider text-slate-900 mt-0.5 truncate">
                              {showEditPin ? editPin : '••••••'}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => setShowEditPin((v) => !v)}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              {showEditPin ? 'Tutup' : 'Lihat'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyText(editPin, `Password PJ ${editPin}`)}
                              title="Salin Password Akses Penanggung Jawab"
                              className="min-h-[38px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 cursor-pointer shrink-0"
                            >
                              Salin
                            </button>
                          </div>
                        </div>

                        <div className="pt-3.5 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-xs text-slate-900">Publikasikan ke publik</div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {editForm.is_published
                                ? 'Tampil di peta warga, peringatan dini aktif'
                                : 'Disembunyikan sebagai draft internal dinas'}
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={editForm.is_published}
                            onChange={(e) => setEditForm({ ...editForm, is_published: e.target.checked })}
                            className="w-4 h-4 accent-[#0E3A5D] rounded cursor-pointer shrink-0"
                          />
                        </div>
                      </div>
                    </section>
                  </div>

                  {/* Sticky Clean White Footer */}
                  <div className="px-6 sm:px-8 py-4 bg-white border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
                    <div>
                      {currentUser.role !== 'penanggung_jawab' && (
                        <button
                          type="button"
                          onClick={() => setIsDeleteConfirmOpen(true)}
                          className="w-full sm:w-auto min-h-[42px] px-2 text-xs font-semibold text-[#B91C1C] hover:text-red-800 hover:underline cursor-pointer text-center"
                          title="Hapus Proyek Ini"
                        >
                          Hapus Proyek
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setEditingProject(null)}
                        className="w-full sm:w-auto min-h-[42px] px-5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-center"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingEdit || isProjectCompleted}
                        className={`w-full sm:w-auto min-h-[42px] px-6 text-xs font-bold rounded-xl transition-colors ${isProjectCompleted
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          : 'bg-[#0E3A5D] hover:bg-[#0B2C47] text-white cursor-pointer'
                          }`}
                        title={isProjectCompleted ? 'Data proyek selesai dikunci demi integritas audit' : 'Simpan Perubahan'}
                      >
                        {isProjectCompleted ? 'Data Dikunci (Audit-Lock)' : (isSubmittingEdit ? 'Menyimpan...' : 'Simpan perubahan')}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL KONFIRMASI HAPUS PROYEK ── */}
      {isDeleteConfirmOpen && editingProject && renderPortal(
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[10000] overflow-y-auto bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setIsDeleteConfirmOpen(false)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-red-200 p-6 text-left space-y-4 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-red-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-heading font-bold text-base text-slate-900 leading-tight">
                  Konfirmasi Hapus Proyek
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tindakan ini permanen dan tidak dapat dibatalkan.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-red-50/70 border border-red-100 rounded-xl space-y-1.5 text-xs text-red-900">
              <p className="font-semibold text-red-950">
                Apakah Anda yakin ingin menghapus proyek ini?
              </p>
              <p className="font-mono font-bold text-[#184C78]">
                [{getProjectEffectiveCode(editingProject)}] {editingProject.nama_proyek}
              </p>
              <p className="text-[11px] text-red-700">
                Seluruh data tahapan linimasa, dokumentasi pengerjaan, dan riwayat laporan warga terkait proyek ini akan ikut terhapus dari sistem.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(false)}
                disabled={isDeletingProject}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                disabled={isDeletingProject}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isDeletingProject ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Ya, Hapus Proyek</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: TAMBAH TAHAP LINIMASA ── */}
      {isNewStageModalOpen && renderPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-stage-title"
          className="fixed inset-0 z-[9999] overflow-y-auto bg-black/65 backdrop-blur-xs animate-fade-in"
          onClick={() => setIsNewStageModalOpen(false)}
        >
          <div className="flex min-h-full items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
            <div
              className="relative w-full max-w-lg sm:max-w-xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col text-left border border-[#DCE0E6] my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header: Dark Blue #184C78 */}
              <div className="bg-[#184C78] text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white shrink-0">
                    <Clock className="w-4 h-4 text-emerald-300" />
                  </div>
                  <div>
                    <h3 id="modal-stage-title" className="font-heading text-base sm:text-lg font-bold leading-tight">
                      Tambah Tahapan Pengerjaan Baru
                    </h3>
                    <p className="text-[11px] sm:text-xs text-white/80 mt-0.5 leading-tight">
                      Catat milestone mingguan dan bobot pengerjaan kurva-S proyek.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNewStageModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-3"
                  title="Tutup Modal"
                  aria-label="Tutup Modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form onSubmit={handleAddTimelineStage} className="flex flex-col flex-1 overflow-hidden min-h-0">
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs scrollbar-thin">
                  <div>
                    <label className="block font-semibold text-[#184C78] mb-1">Nama Tahapan</label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Pengecoran Abutmen Jembatan"
                      value={newStageForm.nama_tahap}
                      onChange={(e) => setNewStageForm({ ...newStageForm, nama_tahap: e.target.value })}
                      className="w-full p-2.5 border border-[#DCE0E6] rounded-lg outline-none focus:border-[#2980B9]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#184C78] mb-1">Uraian Teknis</label>
                    <textarea
                      rows={3}
                      required
                      value={newStageForm.deskripsi}
                      onChange={(e) => setNewStageForm({ ...newStageForm, deskripsi: e.target.value })}
                      className="w-full p-2.5 border border-[#DCE0E6] rounded-lg outline-none focus:border-[#2980B9]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#184C78] mb-1">Target Mulai</label>
                      <input
                        type="date"
                        value={newStageForm.target_mulai}
                        onChange={(e) => setNewStageForm({ ...newStageForm, target_mulai: e.target.value })}
                        className="w-full p-2.5 border border-[#DCE0E6] rounded-lg outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#184C78] mb-1">Target Selesai</label>
                      <input
                        type="date"
                        value={newStageForm.target_selesai}
                        onChange={(e) => setNewStageForm({ ...newStageForm, target_selesai: e.target.value })}
                        className="w-full p-2.5 border border-[#DCE0E6] rounded-lg outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#184C78] mb-1">Status Pengerjaan</label>
                      <select
                        value={newStageForm.status}
                        onChange={(e) => setNewStageForm({ ...newStageForm, status: e.target.value as any })}
                        className="w-full p-2.5 border border-[#DCE0E6] rounded-lg bg-white outline-none focus:border-[#2980B9]"
                      >
                        <option value="belum_mulai">Belum Mulai (Rencana)</option>
                        <option value="sedang_berjalan">Sedang Berjalan</option>
                        <option value="selesai">Selesai</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#184C78] mb-1">Target Capaian Progres (%)</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={newStageForm.persentase_bobot}
                        onChange={(e) => setNewStageForm({ ...newStageForm, persentase_bobot: Number(e.target.value) })}
                        className="w-full p-2.5 border border-[#DCE0E6] rounded-lg outline-none focus:border-[#2980B9]"
                      />
                    </div>
                  </div>

                </div>

                {/* Sticky Responsive Footer */}
                <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsNewStageModalOpen(false)}
                    className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer text-center"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto btn-primary !h-9 text-xs flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambahkan Tahapan</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: EDIT TAHAPAN LINIMASA ── */}
      {editingStage && (() => {
        const activeProjForStage =
          (currentUser.role === 'penanggung_jawab' && unlockedProject)
            ? unlockedProject
            : scopedProjects.find((p) => p.id === selectedProjectForTimeline) ||
            projectList.find((p) => p.id === selectedProjectForTimeline) ||
            null;
        const shortStageLabel = (name: string, idx: number) => {
          const clean = (name || '').trim();
          const lower = clean.toLowerCase();
          if (lower.includes('lahan') || lower.includes('persiapan') || lower.includes('pengukuran')) return 'Lahan';
          if (lower.includes('paving') || lower.includes('drainase') || lower.includes('pondasi')) return 'Paving';
          if (lower.includes('wahana') || lower.includes('struktur') || lower.includes('beton')) return 'Wahana';
          if (lower.includes('vegetasi') || lower.includes('taman') || lower.includes('aspal')) return 'Vegetasi';
          if (lower.includes('lampu') || lower.includes('serah') || lower.includes('fho') || lower.includes('finishing')) return 'Lampu';
          return clean.split(/\s+/)[0] || `Tahap ${idx + 1}`;
        };

        return renderPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-edit-stage-title"
            className="fixed inset-0 z-[9999] overflow-y-auto bg-black/65 backdrop-blur-xs animate-fade-in"
            onClick={() => {
              setEditStageError(null);
              setEditingStage(null);
            }}
          >
            <div className="flex min-h-full items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
              <div
                className="relative w-full max-w-[600px] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left border border-slate-200 my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header: Navy #0D3050 + Stage Stepper */}
                <div className="bg-[#0D3050] text-white px-5 sm:px-6 pt-5 pb-4 shrink-0 relative overflow-hidden">
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-y-0 right-0 h-full w-2/3"
                    viewBox="0 0 360 120"
                    fill="none"
                    preserveAspectRatio="xMaxYMid slice"
                  >
                    <path d="M40 125 C140 50, 220 95, 340 10" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
                    <path d="M120 130 C210 60, 270 80, 365 -5" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
                  </svg>

                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 id="modal-edit-stage-title" className="font-heading text-lg sm:text-xl font-extrabold leading-tight">
                        Edit tahap {editingStage.nomor_tahap}
                      </h3>
                      <p className="text-xs text-white/75 mt-1 truncate">
                        {activeProjForStage?.nama_proyek || 'Proyek Pembangunan'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditStageError(null);
                        setEditingStage(null);
                      }}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] -mt-1 -mr-1 rounded-xl hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Tutup Modal"
                      aria-label="Tutup Modal"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Stage progress bars */}
                  {timelineStages.length > 0 && (
                    <div
                      className="relative z-10 grid gap-2 mt-4"
                      style={{ gridTemplateColumns: `repeat(${timelineStages.length}, minmax(0, 1fr))` }}
                    >
                      {timelineStages.map((st, idx) => {
                        const isActive = st.id === editingStage.id;
                        const isDone = st.status === 'selesai';
                        return (
                          <div key={st.id} className="min-w-0">
                            <span
                              className={`block h-1 rounded-full ${isActive
                                ? 'bg-[#E5A93B]'
                                : isDone
                                  ? 'bg-emerald-400/80'
                                  : 'bg-white/25'
                                }`}
                            />
                            <span
                              className={`block text-[10px] sm:text-[11px] mt-1.5 truncate ${isActive ? 'text-white font-bold' : 'text-white/65 font-medium'
                                }`}
                            >
                              {shortStageLabel(st.nama_tahap, idx)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Scrollable Form Body */}
                <form onSubmit={handleUpdateTimelineStage} className="flex flex-col flex-1 overflow-hidden min-h-0">
                  <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 scrollbar-thin">
                    {editStageError && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{editStageError}</span>
                      </div>
                    )}

                    {/* Nama tahapan */}
                    <div>
                      <label htmlFor="edit-stage-name" className="block text-xs font-bold text-slate-900 mb-1.5">
                        Nama tahapan
                      </label>
                      <input
                        id="edit-stage-name"
                        type="text"
                        required
                        value={editStageForm.nama_tahap}
                        onChange={(e) => {
                          setEditStageError(null);
                          setEditStageForm({ ...editStageForm, nama_tahap: e.target.value });
                        }}
                        className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-[#0D3050] text-sm text-slate-900"
                      />
                    </div>

                    {/* Status 3-segment + Bobot (%) */}
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-4 items-end">
                      <div>
                        <div className="text-xs font-bold text-slate-900 mb-1.5">Status</div>
                        <div className="grid grid-cols-3 border border-slate-300 rounded-xl overflow-hidden bg-white">
                          {([
                            { key: 'belum_mulai' as const, label: 'Belum mulai' },
                            { key: 'sedang_berjalan' as const, label: 'Berjalan' },
                            { key: 'selesai' as const, label: 'Selesai' },
                          ]).map((opt, idx) => {
                            const isActive = editStageForm.status === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => setEditStageForm({ ...editStageForm, status: opt.key })}
                                className={`min-h-[44px] px-2 text-xs font-bold transition-colors cursor-pointer ${idx > 0 ? 'border-l border-slate-200' : ''
                                  } ${isActive
                                    ? 'bg-[#0D3050] text-white'
                                    : 'bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="edit-stage-bobot" className="block text-xs font-bold text-slate-900 mb-1.5">
                          Bobot (%)
                        </label>
                        <input
                          id="edit-stage-bobot"
                          type="number"
                          min={1}
                          max={100}
                          required
                          value={editStageForm.persentase_bobot}
                          onChange={(e) => {
                            setEditStageError(null);
                            setEditStageForm({ ...editStageForm, persentase_bobot: Number(e.target.value) });
                          }}
                          className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:border-[#0D3050] text-sm font-semibold text-slate-900 tabular-nums"
                        />
                      </div>
                    </div>

                    {/* Rencana & Realisasi Date Matrix */}
                    <div className="bg-[#F4F6F9] rounded-xl p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-[84px_1fr_1fr] gap-2 sm:gap-3 items-center">
                        <span className="hidden sm:block" />
                        <span className="hidden sm:block text-xs font-medium text-slate-500">Mulai</span>
                        <span className="hidden sm:block text-xs font-medium text-slate-500">Selesai</span>

                        <span className="text-xs font-bold text-slate-900">Rencana</span>
                        <input
                          type="date"
                          aria-label="Rencana mulai"
                          value={editStageForm.target_mulai}
                          onChange={(e) => {
                            setEditStageError(null);
                            setEditStageForm({ ...editStageForm, target_mulai: e.target.value });
                          }}
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:border-[#0D3050] text-xs sm:text-sm text-slate-800"
                        />
                        <input
                          type="date"
                          aria-label="Rencana selesai"
                          value={editStageForm.target_selesai}
                          onChange={(e) => {
                            setEditStageError(null);
                            setEditStageForm({ ...editStageForm, target_selesai: e.target.value });
                          }}
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:border-[#0D3050] text-xs sm:text-sm text-slate-800"
                        />

                        <span className="text-xs font-bold text-slate-900 mt-1 sm:mt-0">Realisasi</span>
                        <input
                          type="date"
                          aria-label="Realisasi mulai"
                          value={editStageForm.realisasi_mulai}
                          onChange={(e) => {
                            setEditStageError(null);
                            setEditStageForm({ ...editStageForm, realisasi_mulai: e.target.value });
                          }}
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:border-[#0D3050] text-xs sm:text-sm text-slate-800"
                        />
                        <input
                          type="date"
                          aria-label="Realisasi selesai"
                          value={editStageForm.realisasi_selesai}
                          onChange={(e) => {
                            setEditStageError(null);
                            setEditStageForm({ ...editStageForm, realisasi_selesai: e.target.value });
                          }}
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-xl bg-white outline-none focus:border-[#0D3050] text-xs sm:text-sm text-slate-800"
                        />
                      </div>
                    </div>

                    {/* Uraian teknis */}
                    <div>
                      <label htmlFor="edit-stage-desc" className="block text-xs font-bold text-slate-900 mb-1.5">
                        Uraian teknis
                      </label>
                      <textarea
                        id="edit-stage-desc"
                        rows={3}
                        value={editStageForm.deskripsi}
                        onChange={(e) => setEditStageForm({ ...editStageForm, deskripsi: e.target.value })}
                        className="w-full p-3.5 border border-slate-300 rounded-xl outline-none focus:border-[#0D3050] text-sm text-slate-800 leading-relaxed resize-y min-h-[84px]"
                        placeholder="Uraian rincian pekerjaan teknis yang dilaksanakan..."
                      />
                    </div>

                    {/* Catatan pengawas */}
                    <div>
                      <label htmlFor="edit-stage-notes" className="block text-xs font-bold text-slate-900 mb-1.5">
                        Catatan pengawas
                      </label>
                      <textarea
                        id="edit-stage-notes"
                        rows={3}
                        value={editStageForm.catatan_lapangan}
                        onChange={(e) => setEditStageForm({ ...editStageForm, catatan_lapangan: e.target.value })}
                        className="w-full p-3.5 border border-slate-300 rounded-xl outline-none focus:border-[#0D3050] text-sm text-slate-800 leading-relaxed resize-y min-h-[84px]"
                        placeholder="Contoh: Pekerjaan pondasi telah tuntas, siap lanjut ke tahap berikutnya."
                      />
                    </div>
                  </div>

                  {/* Sticky Footer */}
                  <div className="px-5 sm:px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditStageError(null);
                        setEditingStage(null);
                      }}
                      className="min-h-[44px] px-5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="min-h-[44px] px-6 text-sm font-bold text-white bg-[#0D3050] hover:bg-[#0B2540] rounded-xl transition-colors cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL: UNGGAH DOKUMENTASI (2-Kolom Responsif) ── */}
      {isNewDocModalOpen && (() => {
        const availableProjectsForDoc = scopedProjects;
        const selectedDocProject =
          availableProjectsForDoc.find((p) => p.id === Number(newDocForm.proyek_id)) ||
          availableProjectsForDoc[0];
        const stageOptionsForDoc = selectedDocProject
          ? getProjectTimelineStages(selectedDocProject)
          : [];
        const isUrlPreviewValid = (() => {
          const val = newDocForm.foto_url.trim();
          if (!val) return false;
          try {
            const parsed = new URL(val);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
          } catch {
            return false;
          }
        })();

        const closeDocModal = () => {
          if (isSubmittingDoc) return;
          setIsNewDocModalOpen(false);
          setDocFieldErrors({});
          setDocFileError(null);
          setDocUploadProgress(0);
          handleClearDocFile();
        };

        return renderPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-doc-title"
            className="fixed inset-0 z-[9999] overflow-y-auto bg-black/65 backdrop-blur-xs animate-fade-in"
            onClick={closeDocModal}
          >
            <div className="flex min-h-full items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
              <div
                className="relative w-full max-w-[980px] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left border border-slate-200 my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header: #1A4B76 */}
                <div className="bg-[#1A4B76] text-white px-5 sm:px-7 py-4 sm:py-5 flex items-start justify-between gap-4 shrink-0">
                  <div className="min-w-0">
                    <h3
                      id="modal-doc-title"
                      className="font-heading text-lg sm:text-xl font-extrabold leading-tight"
                    >
                      Unggah Dokumentasi
                    </h3>
                    <p className="text-xs sm:text-[13px] text-white/80 mt-1 leading-snug">
                      Foto lapangan atau video drone sebagai bukti progres.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeDocModal}
                    disabled={isSubmittingDoc}
                    className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-white hover:bg-slate-100 text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                    title="Tutup Modal"
                    aria-label="Tutup Modal"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Form */}
                <form
                  onSubmit={handleAddDocumentation}
                  noValidate
                  className="flex flex-col flex-1 overflow-hidden min-h-0"
                >
                  <div className="flex-1 overflow-y-auto p-5 sm:p-7 scrollbar-thin">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* KOLOM KIRI: SUMBER BERKAS */}
                      <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDocUploadMode('file');
                              setDocFileError(null);
                              setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                            }}
                            className={`min-h-[44px] px-3 rounded-xl text-sm font-bold transition-colors cursor-pointer border ${docUploadMode === 'file'
                              ? 'bg-[#1A4B76] text-white border-[#1A4B76]'
                              : 'bg-white text-[#1A4B76] border-slate-300 hover:bg-slate-50'
                              }`}
                          >
                            Dari perangkat
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDocUploadMode('url');
                              setDocFileError(null);
                              setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                            }}
                            className={`min-h-[44px] px-3 rounded-xl text-sm font-bold transition-colors cursor-pointer border ${docUploadMode === 'url'
                              ? 'bg-[#1A4B76] text-white border-[#1A4B76]'
                              : 'bg-white text-[#1A4B76] border-slate-300 hover:bg-slate-50'
                              }`}
                          >
                            Tautan / URL
                          </button>
                        </div>

                        {docUploadMode === 'file' ? (
                          <div className="flex-1 flex flex-col">
                            <input
                              ref={docFileInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                                  handleDocFileSelect(file);
                                }
                              }}
                            />

                            {!docFilePreview ? (
                              <div
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    docFileInputRef.current?.click();
                                  }
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setIsDocDragging(true);
                                }}
                                onDragLeave={() => setIsDocDragging(false)}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  setIsDocDragging(false);
                                  const file = e.dataTransfer.files?.[0];
                                  if (file) {
                                    setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                                    handleDocFileSelect(file);
                                  }
                                }}
                                onClick={() => docFileInputRef.current?.click()}
                                className={`flex-1 min-h-[260px] border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${isDocDragging
                                  ? 'border-[#1A4B76] bg-[#E8F1F8]'
                                  : docFieldErrors.source || docFileError
                                    ? 'border-rose-400 bg-rose-50/40'
                                    : 'border-[#6B9AC4] bg-[#F4F8FB] hover:bg-[#EAF2F8]'
                                  }`}
                              >
                                <div className="font-heading text-base font-bold text-[#1A4B76]">
                                  Tarik foto atau video ke sini
                                </div>
                                <p className="text-sm text-slate-600 mt-1">
                                  atau klik untuk memilih berkas
                                </p>
                                <p className="text-xs text-slate-500 mt-2">
                                  JPG, PNG, WebP, MP4, WebM, MOV. Maks. 50 MB.
                                </p>
                                <span className="mt-4 inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50">
                                  Pilih berkas
                                </span>
                              </div>
                            ) : (
                              <div className="p-3.5 bg-[#F4F8FB] rounded-2xl border border-[#BDD7EE] space-y-3 animate-fade-in">
                                <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center max-h-60">
                                  {newDocForm.tipe_file === 'video' || docFilePreview.startsWith('data:video/') ? (
                                    <video
                                      src={docFilePreview}
                                      controls
                                      className="w-full max-h-60 object-contain"
                                    />
                                  ) : (
                                    <img
                                      src={docFilePreview}
                                      alt="Pratinjau Berkas Dokumentasi"
                                      className="w-full max-h-60 object-contain bg-slate-100"
                                    />
                                  )}
                                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-black/75 text-white">
                                    {newDocForm.tipe_file === 'video' ? (
                                      <>
                                        <Film className="w-3.5 h-3.5 text-cyan-300" />
                                        <span>Video</span>
                                      </>
                                    ) : (
                                      <>
                                        <ImageIcon className="w-3.5 h-3.5 text-emerald-300" />
                                        <span>Foto</span>
                                      </>
                                    )}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="min-w-0 flex-1">
                                    <div className="font-bold text-[#1A4B76] truncate">
                                      {selectedDocFile?.name || 'Berkas Terpilih'}
                                    </div>
                                    <div className="text-[11px] text-slate-500 font-mono">
                                      {selectedDocFile
                                        ? `${(selectedDocFile.size / (1024 * 1024)).toFixed(2)} MB • ${selectedDocFile.type || 'Media'}`
                                        : 'Siap diunggah'}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => docFileInputRef.current?.click()}
                                      className="min-h-[44px] px-3.5 text-xs font-semibold text-[#1A4B76] bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                                    >
                                      Ganti Berkas
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleClearDocFile}
                                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-rose-600 bg-white border border-rose-200 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                                      title="Hapus Berkas"
                                      aria-label="Hapus Berkas"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {(docFieldErrors.source || docFileError) && (
                              <p className="mt-2 text-xs font-semibold text-rose-600 flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{docFieldErrors.source || docFileError}</span>
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-3">
                            <div>
                              <label
                                htmlFor="doc-url-input"
                                className="block text-xs font-bold text-[#1A4B76] mb-1.5"
                              >
                                URL Foto Bukti / Berkas File *
                              </label>
                              <input
                                id="doc-url-input"
                                type="url"
                                placeholder="https://... tautan berkas foto atau video"
                                value={newDocForm.foto_url}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const isVid = /\.(mp4|mov|webm|avi)(\?|$)/i.test(val);
                                  setDocFileError(null);
                                  setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                                  setNewDocForm({
                                    ...newDocForm,
                                    foto_url: val,
                                    tipe_file: isVid ? 'video' : 'foto',
                                  });
                                }}
                                className={`w-full min-h-[44px] px-3.5 py-2.5 border rounded-xl outline-none text-sm bg-white transition-colors ${docFieldErrors.source || docFileError
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-slate-300 focus:border-[#1A4B76]'
                                  }`}
                              />
                              <div className="flex items-center gap-2 mt-2 flex-wrap">
                                <span className="text-xs text-slate-500">Contoh Cepat:</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDocFileError(null);
                                    setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                                    setNewDocForm({
                                      ...newDocForm,
                                      foto_url:
                                        'https://images.unsplash.com/photo-1541888946425-d0fbb18fe111?w=800',
                                      tipe_file: 'foto',
                                    });
                                  }}
                                  className="text-xs font-semibold text-[#1A4B76] hover:underline cursor-pointer"
                                >
                                  [Foto Aspal]
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDocFileError(null);
                                    setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                                    setNewDocForm({
                                      ...newDocForm,
                                      foto_url:
                                        'https://images.unsplash.com/photo-1590496793929-36417d3117de?w=800',
                                      tipe_file: 'foto',
                                    });
                                  }}
                                  className="text-xs font-semibold text-[#1A4B76] hover:underline cursor-pointer"
                                >
                                  [Foto Beton]
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDocFileError(null);
                                    setDocFieldErrors((prev) => ({ ...prev, source: undefined }));
                                    setNewDocForm({
                                      ...newDocForm,
                                      foto_url:
                                        'https://images.unsplash.com/photo-1581094794329-c8112a89af12?w=800',
                                      tipe_file: 'foto',
                                    });
                                  }}
                                  className="text-xs font-semibold text-[#1A4B76] hover:underline cursor-pointer"
                                >
                                  [Foto Drainase]
                                </button>
                              </div>
                            </div>

                            {isUrlPreviewValid && (
                              <div className="rounded-xl overflow-hidden bg-slate-100 border border-slate-200 max-h-48 flex items-center justify-center">
                                {newDocForm.tipe_file === 'video' ? (
                                  <video
                                    src={newDocForm.foto_url.trim()}
                                    controls
                                    className="w-full max-h-48 object-contain bg-slate-900"
                                  />
                                ) : (
                                  <img
                                    src={newDocForm.foto_url.trim()}
                                    alt="Pratinjau URL Dokumentasi"
                                    className="w-full max-h-48 object-cover"
                                  />
                                )}
                              </div>
                            )}

                            {(docFieldErrors.source || docFileError) && (
                              <p className="text-xs font-semibold text-rose-600 flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{docFieldErrors.source || docFileError}</span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* KOLOM KANAN: ISIAN DATA (SEMUA WAJIB) */}
                      <div className="flex flex-col gap-4">
                        <div>
                          <label
                            htmlFor="doc-project-select"
                            className="block text-xs font-bold text-[#1A4B76] mb-1.5"
                          >
                            Proyek terkait *
                          </label>
                          {availableProjectsForDoc.length <= 1 ||
                            (currentUser.role === 'penanggung_jawab' && !!unlockedProject) ? (
                            <div
                              id="doc-project-select"
                              className="w-full min-h-[44px] px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50 text-sm font-medium text-slate-800 flex items-center"
                            >
                              {selectedDocProject
                                ? `[${getProjectEffectiveCode(selectedDocProject)}] ${selectedDocProject.nama_proyek}`
                                : '-'}
                            </div>
                          ) : (
                            <div className="relative">
                              <select
                                id="doc-project-select"
                                value={newDocForm.proyek_id}
                                onChange={(e) => {
                                  const nextId = Number(e.target.value);
                                  setDocFieldErrors((prev) => ({
                                    ...prev,
                                    proyek_id: undefined,
                                    nama_tahap: undefined,
                                  }));
                                  setNewDocForm({
                                    ...newDocForm,
                                    proyek_id: nextId,
                                    nama_tahap: '',
                                  });
                                }}
                                className={`w-full min-h-[44px] pl-3.5 pr-10 py-2.5 border rounded-xl bg-white outline-none text-sm font-medium text-slate-900 appearance-none cursor-pointer ${docFieldErrors.proyek_id
                                  ? 'border-rose-400 focus:border-rose-500'
                                  : 'border-slate-300 focus:border-[#1A4B76]'
                                  }`}
                              >
                                {availableProjectsForDoc.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    [{getProjectEffectiveCode(p)}] {p.nama_proyek}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown
                                className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                                aria-hidden="true"
                              />
                            </div>
                          )}
                          {docFieldErrors.proyek_id && (
                            <p className="mt-1 text-xs font-semibold text-rose-600">
                              {docFieldErrors.proyek_id}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="doc-stage-select"
                            className="block text-xs font-bold text-[#1A4B76] mb-1.5"
                          >
                            Tahapan *
                          </label>
                          <div className="relative">
                            <select
                              id="doc-stage-select"
                              value={newDocForm.nama_tahap}
                              onChange={(e) => {
                                setDocFieldErrors((prev) => ({ ...prev, nama_tahap: undefined }));
                                setNewDocForm({ ...newDocForm, nama_tahap: e.target.value });
                              }}
                              className={`w-full min-h-[44px] pl-3.5 pr-10 py-2.5 border rounded-xl bg-white outline-none text-sm font-medium text-slate-900 appearance-none cursor-pointer ${docFieldErrors.nama_tahap
                                ? 'border-rose-400 focus:border-rose-500'
                                : 'border-slate-300 focus:border-[#1A4B76]'
                                }`}
                            >
                              <option value="">Pilih tahapan</option>
                              {stageOptionsForDoc.map((st) => (
                                <option key={st.id} value={st.nama_tahap}>
                                  Tahap {st.nomor_tahap}: {st.nama_tahap}
                                </option>
                              ))}
                              {newDocForm.nama_tahap &&
                                !stageOptionsForDoc.some((s) => s.nama_tahap === newDocForm.nama_tahap) && (
                                  <option value={newDocForm.nama_tahap}>
                                    {newDocForm.nama_tahap}
                                  </option>
                                )}
                            </select>
                            <ChevronDown
                              className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                          </div>
                          {docFieldErrors.nama_tahap && (
                            <p className="mt-1 text-xs font-semibold text-rose-600">
                              {docFieldErrors.nama_tahap}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="doc-title-input"
                            className="block text-xs font-bold text-[#1A4B76] mb-1.5"
                          >
                            Judul dokumentasi *
                          </label>
                          <input
                            id="doc-title-input"
                            type="text"
                            placeholder="Contoh: Uji kuat tekan beton silinder Sta 2+400"
                            value={newDocForm.judul}
                            onChange={(e) => {
                              setDocFieldErrors((prev) => ({ ...prev, judul: undefined }));
                              setNewDocForm({ ...newDocForm, judul: e.target.value });
                            }}
                            className={`w-full min-h-[44px] px-3.5 py-2.5 border rounded-xl outline-none text-sm text-slate-900 ${docFieldErrors.judul
                              ? 'border-rose-400 focus:border-rose-500'
                              : 'border-slate-300 focus:border-[#1A4B76]'
                              }`}
                          />
                          {docFieldErrors.judul && (
                            <p className="mt-1 text-xs font-semibold text-rose-600">
                              {docFieldErrors.judul}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="doc-notes-input"
                            className="block text-xs font-bold text-[#1A4B76] mb-1.5"
                          >
                            Catatan teknis pengawas *
                          </label>
                          <textarea
                            id="doc-notes-input"
                            rows={4}
                            placeholder="Kondisi visual dan hasil uji laboratorium"
                            value={newDocForm.deskripsi}
                            onChange={(e) => {
                              setDocFieldErrors((prev) => ({ ...prev, deskripsi: undefined }));
                              setNewDocForm({ ...newDocForm, deskripsi: e.target.value });
                            }}
                            className={`w-full px-3.5 py-2.5 border rounded-xl outline-none text-sm text-slate-900 leading-relaxed resize-y min-h-[104px] ${docFieldErrors.deskripsi
                              ? 'border-rose-400 focus:border-rose-500'
                              : 'border-slate-300 focus:border-[#1A4B76]'
                              }`}
                          />
                          {docFieldErrors.deskripsi && (
                            <p className="mt-1 text-xs font-semibold text-rose-600">
                              {docFieldErrors.deskripsi}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Upload Progress Bar */}
                  {isSubmittingDoc && (
                    <div className="px-5 sm:px-7 py-2.5 bg-[#F4F8FB] border-t border-slate-200 shrink-0">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#1A4B76] mb-1.5">
                        <span>Mengunggah dokumentasi...</span>
                        <span className="tabular-nums">{docUploadProgress}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1A4B76] transition-all duration-200 rounded-full"
                          style={{ width: `${docUploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Sticky Footer */}
                  <div className="px-5 sm:px-7 py-4 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                    <span className="text-xs text-slate-500">* Wajib diisi</span>
                    <div className="flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={closeDocModal}
                        disabled={isSubmittingDoc}
                        className="flex-1 sm:flex-none min-h-[44px] px-5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingDoc}
                        className="flex-1 sm:flex-none min-h-[44px] px-6 text-sm font-bold text-white bg-[#1A4B76] hover:bg-[#143B5E] rounded-xl transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {isSubmittingDoc ? 'Mengunggah...' : 'Unggah Sekarang'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL: VERIFIKASI PERBAIKAN FHO ── */}
      {selectedEvalToVerify &&
        renderPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-verify-title"
            className="fixed inset-0 z-[9999] overflow-y-auto bg-black/60 backdrop-blur-xs animate-fade-in"
            onClick={() => setSelectedEvalToVerify(null)}
          >
            <div className="flex min-h-full items-center justify-center p-3 sm:p-4 text-center">
              <div
                className="relative w-full max-w-[520px] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left border border-slate-200 my-auto max-h-[calc(100dvh-1.5rem)] animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="px-6 pt-6 pb-5 flex items-start justify-between gap-4 border-b border-slate-100 relative overflow-hidden shrink-0">
                  <div className="relative z-10 flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#F4F8FB] border border-slate-200/80 flex items-center justify-center text-[#0D3050] shrink-0">
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500">
                        #FHO-{selectedEvalToVerify.id} · Tinjauan mutu
                      </div>
                      <h3
                        id="modal-verify-title"
                        className="font-heading text-lg font-extrabold text-slate-900 leading-tight mt-0.5"
                      >
                        Verifikasi Perbaikan FHO
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEvalToVerify(null)}
                    className="relative z-10 w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title="Tutup Modal"
                    aria-label="Tutup Modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleVerifyDefect} className="flex flex-col flex-1 overflow-hidden min-h-0">
                  <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 scrollbar-thin">
                    {/* Project & Report */}
                    <div className="space-y-1.5 pb-5 border-b border-slate-100">
                      <div className="font-heading font-extrabold text-sm text-slate-900 leading-snug">
                        {selectedEvalToVerify.nama_proyek}
                      </div>
                      <div className="text-xs font-medium text-slate-500">Laporan warga</div>
                      <p className="text-sm text-slate-800 leading-relaxed pt-0.5">
                        “{selectedEvalToVerify.deskripsi}”
                      </p>
                    </div>

                    {/* Riwayat Status */}
                    <div className="space-y-2.5 pb-5 border-b border-slate-100">
                      <div className="text-xs font-bold text-slate-900">Riwayat status</div>
                      <div className="space-y-3 max-h-36 overflow-y-auto pr-1 scrollbar-thin">
                        {evalStatusLogs.length > 0 ? (
                          evalStatusLogs.map((log: any, idx: number) => {
                            const dotColor =
                              String(log.status_baru || '').includes('selesai')
                                ? 'bg-[#0D7A5F]'
                                : String(log.status_baru || '').includes('menunggu')
                                  ? 'bg-[#E5A93B]'
                                  : 'bg-[#0D3050]';
                            const labelStatus = String(log.status_baru || '').replace(/_/g, ' ');
                            return (
                              <div key={idx} className="flex items-start gap-2.5">
                                <span className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${dotColor}`} />
                                <div className="min-w-0 text-xs">
                                  <div className="font-bold text-slate-900 capitalize">
                                    {labelStatus || 'Status diperbarui'}
                                  </div>
                                  <div className="text-slate-600">
                                    {log.nama_pengubah || log.diubah_oleh || 'Sistem'}
                                    {log.catatan ? ` · ${log.catatan}` : ''}
                                  </div>
                                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                                    {log.created_at
                                      ? new Date(log.created_at).toLocaleString('id-ID', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        year: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })
                                      : log.waktu || ''}
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="flex items-start gap-2.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#E5A93B] mt-1 shrink-0" />
                            <div className="text-xs">
                              <div className="font-bold text-slate-900">Menunggu verifikasi</div>
                              <div className="text-slate-600">
                                {selectedEvalToVerify.lokasi_titik || 'Lokasi proyek'}
                              </div>
                              <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                                {selectedEvalToVerify.tanggal_lapor}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Keputusan Verifikasi */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="verify-status-select"
                        className="block text-xs font-bold text-slate-900"
                      >
                        Keputusan verifikasi
                      </label>
                      <div className="relative">
                        <select
                          id="verify-status-select"
                          value={verifyStatus}
                          onChange={(e) => setVerifyStatus(e.target.value as EvaluasiStatusType)}
                          className="w-full min-h-[44px] pl-3.5 pr-10 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:border-[#0D3050] text-sm font-medium text-slate-900 appearance-none cursor-pointer"
                        >
                          <option value="terverifikasi_perlu_tindak_lanjut">
                            Terverifikasi, perlu tindak lanjut
                          </option>
                          <option value="selesai_ditindaklanjuti">
                            Selesai ditindaklanjuti
                          </option>
                          <option value="ditolak_tidak_terbukti">
                            Ditolak, tidak terbukti
                          </option>
                        </select>
                        <ChevronDown
                          className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {verifyStatus === 'terverifikasi_perlu_tindak_lanjut'
                          ? 'Proyek beralih ke masa peninjauan ulang.'
                          : verifyStatus === 'selesai_ditindaklanjuti'
                            ? 'Perbaikan dinyatakan tuntas oleh pengawas dinas.'
                            : 'Laporan ditutup karena tidak terbukti di lapangan.'}
                      </p>
                    </div>

                    {/* Catatan Tindakan */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="verify-notes-textarea"
                        className="block text-xs font-bold text-slate-900"
                      >
                        Catatan tindakan tim lapangan
                      </label>
                      <textarea
                        id="verify-notes-textarea"
                        rows={3}
                        required
                        value={tindakanDinasText}
                        onChange={(e) => setTindakanDinasText(e.target.value)}
                        className="w-full p-3.5 border border-slate-300 rounded-xl outline-none focus:border-[#0D3050] text-sm text-slate-800 leading-relaxed resize-y min-h-[88px]"
                      />
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="px-6 py-4 bg-white border-t border-slate-100 flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedEvalToVerify(null)}
                      className="min-h-[44px] px-6 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-full hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[44px] px-5 text-sm font-bold text-white bg-[#0D3050] hover:bg-[#0B2540] rounded-full transition-colors cursor-pointer"
                    >
                      Konfirmasi penanganan
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

      {/* ── MODAL: PERBARUI TANGGAPAN ADUAN (2-Kolom Split) ── */}
      {selectedAduanToReply &&
        renderPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-reply-aduan-title"
            className="fixed inset-0 z-[9999] overflow-y-auto bg-black/65 backdrop-blur-xs animate-fade-in"
            onClick={() => setSelectedAduanToReply(null)}
          >
            <div className="flex min-h-full items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
              <div
                className="relative w-full max-w-[960px] bg-white rounded-2xl shadow-2xl overflow-y-auto md:overflow-hidden flex flex-col md:grid md:grid-cols-[38%_62%] text-left my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] animate-fade-in"
                onClick={(e) => e.stopPropagation()}
              >
                {/* ── KOLOM KIRI: RINGKASAN ADUAN (NAVY) ── */}
                <div className="bg-[#0D3050] text-white p-6 sm:p-7 flex flex-col md:overflow-y-auto shrink-0 md:shrink scrollbar-thin">
                  <div className="text-xs text-white/70 font-medium">
                    Aduan #{selectedAduanToReply.id}, {selectedAduanToReply.kategori_aduan || 'Pengaduan Umum'}
                  </div>
                  <h3 className="font-heading text-xl sm:text-[22px] font-extrabold leading-snug text-white mt-2.5 break-words">
                    {selectedAduanToReply.judul || 'Aduan Warga'}
                  </h3>
                  <div className="text-xs sm:text-[13px] text-white/80 mt-2 leading-relaxed">
                    {selectedAduanToReply.nama_proyek}
                  </div>

                  <div className="border-t border-white/15 my-6" />

                  {/* Vertical Timeline: Pelapor & Tanggapan Aktif */}
                  <div className="space-y-0">
                    {/* Reporter item */}
                    <div className="relative flex items-start gap-3.5 pb-6">
                      {selectedAduanToReply.tanggapan_dinas && (
                        <span
                          className="absolute left-[5px] top-4 bottom-0 w-px bg-white/20"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className="relative z-10 mt-1 w-3 h-3 rounded-full bg-[#E5A93B] shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-bold text-white leading-tight">
                          {selectedAduanToReply.nama_pelapor || 'Warga Masyarakat'}
                        </div>
                        <div className="text-[11px] text-white/65">
                          {selectedAduanToReply.email_pelapor || 'warga@civictrack.id'}, {selectedAduanToReply.tanggal_lapor}
                        </div>
                        <p className="text-xs sm:text-[13px] text-white/95 leading-relaxed pt-1 whitespace-pre-wrap">
                          “{selectedAduanToReply.isi_laporan}”
                        </p>
                      </div>
                    </div>

                    {/* Chronological process timeline from laporan_status_log */}
                    {isLoadingReplyHistory ? (
                      <div className="text-[11px] text-white/60 pl-6">Memuat riwayat proses...</div>
                    ) : replyHistory.length > 0 ? (
                      replyHistory.map((log, idx) => {
                        const isLast = idx === replyHistory.length - 1;
                        const label = REPLY_STATUS_LABEL[log.status_ke] || log.status_ke;
                        const dotColor =
                          log.status_ke === 'ditanggapi' || log.status_ke === 'selesai'
                            ? 'bg-[#6FCF97]'
                            : log.status_ke === 'diproses'
                              ? 'bg-[#56CCF2]'
                              : 'bg-[#E5A93B]';
                        const logTime = new Date(log.created_at).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                        return (
                          <div key={log.id} className="relative flex items-start gap-3.5 pb-4 last:pb-0">
                            {!isLast && (
                              <span
                                className="absolute left-[5px] top-4 bottom-0 w-px bg-white/20"
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className={`relative z-10 mt-2 w-3 h-3 rounded-full shrink-0 ${dotColor}`}
                              aria-hidden="true"
                            />
                            <div className="flex-1 min-w-0 rounded-xl bg-white/10 p-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white">{label}</span>
                                <span className="text-[10px] text-white/60 tabular-nums">{logTime}</span>
                              </div>
                              <p className="text-xs text-white/90 leading-relaxed whitespace-pre-wrap">
                                {log.catatan_tanggapan}
                              </p>
                              <div className="text-[10px] text-white/55">{log.nama_petugas}</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      selectedAduanToReply.tanggapan_dinas && (
                        <div className="relative flex items-start gap-3.5">
                          <span
                            className="relative z-10 mt-2 w-3 h-3 rounded-full bg-[#6FCF97] shrink-0"
                            aria-hidden="true"
                          />
                          <div className="flex-1 min-w-0 rounded-xl bg-white/10 p-4 space-y-1.5">
                            <div className="text-xs font-bold text-white">
                              Tanggapan dinas yang aktif
                            </div>
                            <div className="text-[11px] text-white/65">
                              {selectedAduanToReply.tanggal_tanggapan || selectedAduanToReply.tanggal_lapor}
                            </div>
                            <p className="text-xs text-white/90 leading-relaxed whitespace-pre-wrap pt-0.5">
                              {selectedAduanToReply.tanggapan_dinas}
                            </p>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>

                {/* ── KOLOM KANAN: FORM PERBARUI TANGGAPAN ── */}
                <form
                  onSubmit={handleSubmitReplyAduan}
                  className="flex flex-col flex-1 overflow-hidden min-h-0 bg-white"
                >
                  {/* Header */}
                  <div className="px-6 sm:px-8 pt-6 pb-4 flex items-center justify-between gap-3 shrink-0">
                    <h4
                      id="modal-reply-aduan-title"
                      className="font-heading text-lg sm:text-xl font-extrabold text-slate-900"
                    >
                      Perbarui tanggapan
                    </h4>
                    <button
                      type="button"
                      onClick={() => setSelectedAduanToReply(null)}
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Tutup Modal"
                      aria-label="Tutup Modal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Body */}
                  <div className="flex-1 overflow-y-auto px-6 sm:px-8 pb-6 space-y-5 scrollbar-thin">
                    {replySuccessMessage && (
                      <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-fade-in">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{replySuccessMessage}</span>
                      </div>
                    )}
                    {replyError && (
                      <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2 animate-fade-in">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{replyError}</span>
                      </div>
                    )}

                    {/* Status tindak lanjut (3-segment control) */}
                    <div>
                      <div className="text-xs font-bold text-slate-800 mb-2">
                        Status tindak lanjut
                      </div>
                      <div className="grid grid-cols-3 bg-[#F1F5F9] p-1 rounded-xl gap-1">
                        {([
                          { key: 'baru' as const, label: 'Diterima', disabled: selectedAduanToReply.status === 'selesai' },
                          { key: 'diproses' as const, label: 'Diproses', disabled: false },
                          { key: 'selesai' as const, label: 'Selesai', disabled: false },
                        ]).map((seg) => {
                          const isActive = replyStatus === seg.key;
                          return (
                            <button
                              key={seg.key}
                              type="button"
                              aria-pressed={isActive}
                              disabled={seg.disabled}
                              onClick={() => {
                                setReplyError(null);
                                setReplyStatus(seg.key);
                              }}
                              className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-all ${seg.disabled
                                ? 'text-slate-400 cursor-not-allowed opacity-60'
                                : isActive
                                  ? 'bg-white text-slate-900 font-bold shadow-xs cursor-pointer'
                                  : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                                }`}
                            >
                              {seg.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        Minimal {REPLY_MIN_LEN[replyStatus]} karakter untuk status{' '}
                        <strong>{REPLY_STATUS_LABEL[replyStatus]}</strong>. Setiap pembaruan tersimpan ke riwayat proses.
                      </p>
                    </div>

                    {/* Isi tanggapan dan tindakan dinas */}
                    <div>
                      <label
                        htmlFor="reply-textarea-aduan"
                        className="block text-xs font-bold text-slate-800 mb-2"
                      >
                        Isi tanggapan dan tindakan dinas
                      </label>
                      <textarea
                        id="reply-textarea-aduan"
                        rows={7}
                        required
                        maxLength={2000}
                        placeholder="Tuliskan tindakan konkret yang telah atau sedang diambil oleh dinas teknis..."
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        className="w-full p-4 border border-slate-200 rounded-xl outline-none focus:border-[#0D3050] leading-relaxed text-sm text-slate-800 resize-y min-h-[160px]"
                      />
                      <div className="text-right text-[11px] text-slate-500 mt-1.5 tabular-nums">
                        {replyText.length} dari 2000 karakter
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="px-6 sm:px-8 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                    <span className="text-xs text-slate-500">
                      Tanggapan ini akan terlihat oleh warga.
                    </span>
                    <div className="flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedAduanToReply(null)}
                        className="flex-1 sm:flex-none min-h-[44px] px-5 text-sm font-semibold rounded-xl text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingReply || !replyText.trim()}
                        className="flex-1 sm:flex-none min-h-[44px] px-6 text-sm font-bold rounded-xl bg-[#0D3050] hover:bg-[#0B2540] text-white transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {isSubmittingReply ? 'Mempublikasikan...' : 'Publikasikan tanggapan'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

      {/* ── KONTEN UTAMA DASHBOARD ── */}
      {!createModalOnly && (
      <div className="space-y-6">
        {/* ── TOP PENANGGUNG JAWAB PROYEK BANNER (hanya di Kelola Data Proyek & Tahapan & Linimasa) ── */}
        {!['dokumentasi', 'aduan', 'evaluasi'].includes(activeTab) && (
          <div className="bg-[#0D3050] rounded-2xl px-6 sm:px-8 py-6 sm:py-8 text-white relative overflow-hidden">
            {/* Decorative subtle curved lines */}
            <svg
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-y-0 right-0 h-full w-2/3 sm:w-1/2"
              viewBox="0 0 600 220"
              fill="none"
              preserveAspectRatio="xMaxYMid slice"
            >
              <path
                d="M40 230 C160 120, 260 175, 360 90 C440 20, 520 55, 620 -10"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="2"
              />
              <path
                d="M120 240 C220 130, 310 150, 410 55 C480 -10, 550 15, 640 -20"
                stroke="rgba(255,255,255,0.10)"
                strokeWidth="2"
              />
              <path
                d="M270 -20 C310 90, 270 155, 340 240"
                stroke="rgba(255,255,255,0.10)"
                strokeWidth="2"
              />
            </svg>

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="min-w-0">
                <h1 className="font-heading text-2xl sm:text-[32px] font-extrabold tracking-tight leading-tight">
                  {currentUser.nama}
                </h1>
                <p className="text-white/90 text-sm sm:text-[15px] font-semibold mt-1.5 leading-snug">
                  {currentUser.role === 'pimpinan_instansi' || currentUser.role === 'aparatur_pemerintah'
                    ? `Pimpinan, ${currentUser.nama_dinas || 'Pemerintah Kabupaten Lamongan'}`
                    : `PPK, ${currentUser.nama_dinas || 'Dinas Pekerjaan Umum'}`}
                </p>
                <p className="text-xs sm:text-sm text-white/75 mt-3 leading-snug">
                  Akses penuh: pengawasan, linimasa, dan aduan
                </p>
              </div>

              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => setIsNewDocModalOpen(true)}
                  className="px-6 py-3.5 bg-white hover:bg-slate-100 text-[#0F172A] font-bold text-sm rounded-xl transition-colors cursor-pointer"
                >
                  Unggah foto &amp; video
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── ACTIVE SECTION VIEW (DRIVEN BY SIDEBAR) ── */}
        {/* ── SECTION 1: DAFTAR PROYEK DINAS / KELOLA DATA PROYEK ── */}
        {(activeTab === 'proyek' || activeTab === 'overview' || !['linimasa', 'dokumentasi', 'aduan', 'evaluasi'].includes(activeTab)) && (
          <div className="space-y-4">
            {/* ── SPATIAL MINIMAP OVERVIEW WIDGET (GIS PREVIEW) - SCOPED KE PROYEK TANGGUNG JAWAB ADMIN ── */}
            {(() => {
              const adminScopedProjects = scopedProjects;
              return (
                <>
                  {onOpenMapExplorer && (
                    <MiniMapOverview
                      projects={adminScopedProjects}
                      onOpenMapExplorer={onOpenMapExplorer}
                      focusedProjectId={focusedMapProjectId}
                      onResetFocus={() => setFocusedMapProjectId(null)}
                    />
                  )}

                  <DelayMonitoringPanel
                    mode="dinas"
                    projects={adminScopedProjects}
                    reports={aduanList}
                    currentUser={currentUser}
                    onSelectProject={(pid) => setFocusedMapProjectId(pid)}
                    unifiedCard={
                      currentUser.role === 'penanggung_jawab' && unlockedProject
                        ? (() => {
                          const rawStatus = getDisplayStatus(unlockedProject.status, unlockedProject.progres_persen);
                          const statusLabel = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).replace(/_/g, ' ');
                          const cleanSummary = (unlockedProject.deskripsi || '')
                            .split(/\n{2,}|\s*---\s*|\s*\[|Sumber Pembiayaan:|Kontraktor:/i)[0]
                            .trim();
                          return {
                            kodeProyek: getProjectEffectiveCode(unlockedProject),
                            statusLabel,
                            deskripsi: cleanSummary,
                            onEdit: () => handleOpenEditModal(unlockedProject),
                            onDetail: () => onOpenProjectDetail(unlockedProject),
                            aduanCount: projectAduanList.length,
                            aduanSub:
                              projectAduanMenungguCount > 0
                                ? `${projectAduanMenungguCount} perlu ditanggapi`
                                : projectAduanList.length > 0
                                  ? 'Sudah ditanggapi'
                                  : 'Belum ada laporan',
                            onOpenAduan: () => onSelectSection?.('aduan'),
                            evalCount: projectEvaluasiList.length,
                            evalSub:
                              projectEvaluasiList.length > 0
                                ? 'Masa pemeliharaan'
                                : 'Nihil temuan kerusakan',
                            onOpenEval: () => onSelectSection?.('evaluasi'),
                          };
                        })()
                        : undefined
                    }
                    onRefresh={() => {
                      if (typeof apiService?.getProjects === 'function') {
                        apiService.getProjects().then((rows) => {
                          if (Array.isArray(rows)) setProjectList(rows);
                        }).catch(() => { });
                      }
                    }}
                    onProjectUpdated={(updated) => {
                      setProjectList((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
                      if (unlockedProject && unlockedProject.id === updated.id) {
                        setUnlockedProject({ ...unlockedProject, ...updated });
                        sessionStorage.setItem('civictrack_pj_unlocked_project', JSON.stringify({ ...unlockedProject, ...updated }));
                      }
                      onProjectUpdated?.(updated);
                      broadcastProjectUpdate(updated);
                    }}
                  />
                </>
              );
            })()}

            {/* ── KELOLA PROYEK: HEADER + UNIFIED 5-KPI STRIP + TABLE ── */}
            {!(currentUser.role === 'penanggung_jawab' && unlockedProject) && (() => {
              const paguM = (totalAnggaran / 1_000_000_000).toFixed(1).replace('.', ',');
              const avgProgress = projectList.length > 0
                ? (projectList.reduce((acc, p) => acc + (Number(p.progres_persen) || 0), 0) / projectList.length).toFixed(1).replace('.', ',')
                : '0,0';
              return (
                <div className="space-y-4">
                  {/* White Header Card with subtle curved lines */}
                  <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 relative overflow-hidden">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 360 120"
                      fill="none"
                      className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-60"
                    >
                      <path d="M80 -20 C 110 50, 190 90, 380 65" stroke="#E2E8F0" strokeWidth="1.5" />
                      <path d="M125 -20 C 155 60, 230 105, 380 90" stroke="#E2E8F0" strokeWidth="1.5" />
                      <path d="M170 -20 C 200 70, 270 115, 380 112" stroke="#E2E8F0" strokeWidth="1.5" />
                    </svg>
                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="font-heading text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
                          Kelola proyek
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
                          {projectList.length} proyek fisik tahun anggaran {new Date().getFullYear()}
                        </p>
                      </div>
                      {currentUser.role !== 'penanggung_jawab' && (
                        <button
                          type="button"
                          onClick={handleOpenNewProjectModal}
                          className="min-h-[42px] px-5 rounded-xl bg-[#0E3A5D] hover:bg-[#0B2C47] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Input Proyek Baru</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Unified 5-KPI Horizontal Strip */}
                  <div className="bg-white rounded-2xl border border-slate-200 grid grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
                    <div className="p-4 sm:p-5">
                      <div className="text-xs font-medium text-slate-500">Total proyek</div>
                      <div className="font-heading text-2xl font-extrabold text-[#0B1220] mt-1 tabular-nums">
                        {projectList.length}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        {berjalanCount} sedang berjalan
                      </div>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="text-xs font-medium text-slate-500">Pagu anggaran</div>
                      <div className="font-heading text-2xl font-extrabold text-[#0B1220] mt-1 tabular-nums">
                        Rp {paguM} M
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        Serapan fisik {avgProgress}%
                      </div>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="text-xs font-medium text-slate-500">Selesai (FHO)</div>
                      <div className="font-heading text-2xl font-extrabold text-[#0B1220] mt-1 tabular-nums">
                        {selesaiCount}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        {tertundaCount} ditangguhkan
                      </div>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="text-xs font-medium text-slate-500">Aduan warga</div>
                      <div className="font-heading text-2xl font-extrabold text-[#0B1220] mt-1 tabular-nums">
                        {aduanList.length}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        {aduanMenungguCount} perlu ditanggapi
                      </div>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="text-xs font-medium text-slate-500">Evaluasi cacat AI</div>
                      <div className="font-heading text-2xl font-extrabold text-[#0B1220] mt-1 tabular-nums">
                        {evaluasiList.length}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Masa pemeliharaan
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {currentUser.role === 'penanggung_jawab' && unlockedProject ? null : (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                {/* Search, Show/Hide Keys & Status Filter */}
                <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 max-w-md">
                    <input
                      type="text"
                      placeholder="Cari nama, wilayah, kode seri, atau kategori"
                      value={searchProj}
                      onChange={(e) => setSearchProj(e.target.value)}
                      className="w-full min-h-[40px] text-xs px-3.5 py-2 border border-slate-200 rounded-xl bg-white outline-none focus:border-[#0E3A5D] focus:ring-1 focus:ring-[#0E3A5D]"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {currentUser.role !== 'penanggung_jawab' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAllKeys((prev) => !prev);
                          setRevealedKeyIds({});
                        }}
                        className="min-h-[40px] px-3.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap transition-colors"
                      >
                        {showAllKeys ? 'Sembunyikan kunci' : 'Tampilkan kunci'}
                      </button>
                    )}
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="min-h-[40px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white text-slate-800 outline-none focus:border-[#0E3A5D]"
                    >
                      <option value="semua">Semua status</option>
                      <option value="rencana">Rencana</option>
                      <option value="berjalan">Berjalan</option>
                      <option value="selesai">Selesai</option>
                      <option value="ditangguhkan">Ditangguhkan</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[820px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                        <th className="py-3 pl-5 pr-3 font-medium">Proyek</th>
                        <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Pagu</th>
                        <th className="py-3 px-3 font-medium min-w-[160px]">Progres fisik</th>
                        <th className="py-3 px-3 font-medium whitespace-nowrap">Status</th>
                        {currentUser.role !== 'penanggung_jawab' && (
                          <th className="py-3 px-3 font-medium whitespace-nowrap">Kunci PJ</th>
                        )}
                        <th className="py-3 pl-3 pr-5 font-medium text-right whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProjects.map((p) => {
                        const normalizedStatus = getDisplayStatus(p.status, p.progres_persen);
                        const effectiveCode = getProjectEffectiveCode(p);
                        const effectivePin = getProjectEffectivePin(p);
                        const isPinVisible = showAllKeys || Boolean(revealedKeyIds[p.id]);
                        const pct = Math.max(0, Math.min(100, Number(p.progres_persen) || 0));
                        const paguFmt = Number(p.anggaran || 0) >= 1_000_000_000
                          ? `Rp ${(Number(p.anggaran) / 1_000_000_000).toFixed(2).replace('.', ',')} M`
                          : `Rp ${(Number(p.anggaran || 0) / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
                        const statusLabel =
                          normalizedStatus === 'rencana'
                            ? 'Rencana'
                            : normalizedStatus === 'selesai'
                              ? 'Selesai'
                              : normalizedStatus === 'ditangguhkan'
                                ? 'Ditangguhkan'
                                : 'Berjalan';
                        const statusTextCls =
                          normalizedStatus === 'selesai'
                            ? 'text-[#0D7A5F]'
                            : normalizedStatus === 'ditangguhkan'
                              ? 'text-[#B91C1C]'
                              : normalizedStatus === 'rencana'
                                ? 'text-slate-500'
                                : 'text-[#0E3A5D]';
                        const barCls =
                          normalizedStatus === 'selesai'
                            ? 'bg-[#0D7A5F]'
                            : normalizedStatus === 'ditangguhkan'
                              ? 'bg-[#B91C1C]'
                              : 'bg-[#0E3A5D]';

                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 pl-5 pr-3 max-w-[320px]">
                              <div className="font-bold text-xs sm:text-[13px] text-slate-900 leading-snug">
                                {p.nama_proyek}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                {effectiveCode} · {p.nama_wilayah || 'Lamongan'}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 text-right font-medium text-slate-800 whitespace-nowrap tabular-nums">
                              {paguFmt}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-3 min-w-[140px]">
                                <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${barCls}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-bold text-slate-900 tabular-nums w-9 text-right">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                            <td className={`py-3.5 px-3 font-semibold whitespace-nowrap ${statusTextCls}`}>
                              {statusLabel}
                            </td>
                            {currentUser.role !== 'penanggung_jawab' && (
                              <td className="py-3.5 px-3 whitespace-nowrap w-[132px]">
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-block w-[84px] font-mono font-bold text-xs text-slate-900 tracking-wider tabular-nums">
                                    {isPinVisible ? effectivePin : '••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedKeyIds((prev) => ({
                                        ...prev,
                                        [p.id]: !isPinVisible,
                                      }))
                                    }
                                    aria-label={isPinVisible ? `Sembunyikan kunci ${effectiveCode}` : `Lihat kunci ${effectiveCode}`}
                                    title={isPinVisible ? 'Sembunyikan kunci akses' : 'Lihat kunci akses'}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#0E3A5D] hover:bg-slate-100 cursor-pointer shrink-0"
                                  >
                                    {isPinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                  </button>
                                </div>
                              </td>
                            )}
                            <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(p)}
                                  className="text-xs font-semibold text-slate-700 hover:text-[#0E3A5D] cursor-pointer"
                                  title="Sunting Data Proyek"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenProjectDetail(p)}
                                  className="text-xs font-semibold text-slate-700 hover:text-[#0E3A5D] cursor-pointer"
                                  title="Lihat Detail Proyek"
                                >
                                  Detail
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedProjectForTimeline(p.id);
                                    if (onSelectSection) onSelectSection('linimasa');
                                  }}
                                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer transition-colors"
                                  title="Kelola Linimasa"
                                >
                                  Linimasa
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 py-3 border-t border-slate-100 text-center text-[11px] text-slate-400 tabular-nums">
                  Menampilkan {filteredProjects.length} dari {projectList.length} proyek
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB CONTENT 2: LINIMASA & TAHAPAN ── */}
        {activeTab === 'linimasa' && (() => {
          const activeTimelineProject =
            (currentUser.role === 'penanggung_jawab' && unlockedProject)
              ? unlockedProject
              : scopedProjects.find((p) => p.id === selectedProjectForTimeline) || scopedProjects[0] || null;
          const fmtTimelineDate = (d?: string | null) => {
            if (!d) return '-';
            const parsed = new Date(d);
            if (Number.isNaN(parsed.getTime())) return d;
            return parsed
              .toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
              .replace(/\./g, '');
          };
          const timelinePct = Math.max(
            0,
            Math.min(100, Math.round(Number(activeTimelineProject?.progres_persen || 0)))
          );
          const completedCount = timelineStages.filter((s) => s.status === 'selesai').length;

          return (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-[280px_1fr] divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              {/* Left Summary Column */}
              <div className="p-6 sm:p-7 flex flex-col justify-between relative overflow-hidden bg-white">
                <svg
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -bottom-10 -left-10 w-44 h-44 text-slate-200/70"
                  viewBox="0 0 200 200"
                  fill="none"
                >
                  <circle cx="0" cy="200" r="60" stroke="currentColor" strokeWidth="1.5" />
                  <circle cx="0" cy="200" r="95" stroke="currentColor" strokeWidth="1.5" />
                  <circle cx="0" cy="200" r="130" stroke="currentColor" strokeWidth="1.5" />
                  <circle cx="0" cy="200" r="165" stroke="currentColor" strokeWidth="1.5" />
                </svg>

                <div className="relative z-10">
                  <div className="text-xs text-slate-500">Tahapan pekerjaan</div>
                  <h3 className="font-heading text-lg sm:text-xl font-extrabold text-slate-900 leading-snug mt-1 break-words">
                    {activeTimelineProject?.nama_proyek || 'Pilih proyek'}
                  </h3>
                  {activeTimelineProject && (
                    <div className="text-xs font-mono text-slate-500 mt-1">
                      {getProjectEffectiveCode(activeTimelineProject)}
                    </div>
                  )}

                  {currentUser.role !== 'penanggung_jawab' && (
                    <div className="mt-4 space-y-2">
                      <select
                        aria-label="Pilih proyek linimasa"
                        value={activeTimelineProject?.id ?? selectedProjectForTimeline}
                        onChange={(e) => setSelectedProjectForTimeline(Number(e.target.value))}
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:border-[#0D3050] font-medium"
                      >
                        {scopedProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{getProjectEffectiveCode(p)}] {p.nama_proyek}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setIsNewStageModalOpen(true)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Tahapan Linimasa</span>
                      </button>
                    </div>
                  )}

                  <div className="border-t border-slate-200 my-5" />

                  <div className="text-5xl font-extrabold text-slate-900 tabular-nums leading-none">
                    {timelinePct}%
                  </div>
                  <div className="text-xs text-slate-500 mt-2">
                    {completedCount} dari {timelineStages.length} tahap selesai
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 mt-3 overflow-hidden">
                    <div
                      className="h-full bg-[#0D3050] rounded-full transition-all duration-300"
                      style={{ width: `${timelinePct}%` }}
                    />
                  </div>

                  {activeTimelineProject && (
                    <div className="mt-6 space-y-3 text-xs">
                      <div>
                        <div className="text-slate-500">Mulai</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {fmtTimelineDate(activeTimelineProject.tanggal_mulai)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Target selesai</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {fmtTimelineDate(activeTimelineProject.estimasi_selesai)}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Stages List Column */}
              <div className="p-5 sm:p-6">
                {timelineStages.length === 0 ? (
                  <div className="p-8 sm:p-12 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 text-[#0D3050] flex items-center justify-center mx-auto">
                      <Clock className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-bold text-sm text-slate-900">Belum Ada Tahapan Linimasa</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                        {currentUser.role === 'penanggung_jawab'
                          ? 'Proyek ini belum memiliki rincian tahapan pengerjaan fisik konstruksi yang ditetapkan oleh dinas pengampu.'
                          : 'Tambahkan tahapan linimasa dan bobot secara manual untuk mulai memantau progres.'}
                      </p>
                    </div>
                    {currentUser.role !== 'penanggung_jawab' && (
                      <button
                        type="button"
                        onClick={() => setIsNewStageModalOpen(true)}
                        className="px-4 py-2 rounded-lg bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Tahapan Linimasa Sekarang</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {timelineStages.map((stage, idx) => {
                      const isDone = stage.status === 'selesai';
                      const isActive = stage.status === 'sedang_berjalan';
                      const statusText = isDone
                        ? 'Selesai'
                        : isActive
                          ? 'Sedang berjalan'
                          : 'Belum mulai';
                      const hasNotes = Boolean(stage.deskripsi || stage.catatan_lapangan);

                      return (
                        <div
                          key={stage.id}
                          className={
                            isActive
                              ? 'bg-[#F4F7FA] rounded-xl px-4 py-4 my-2 border-none'
                              : 'py-4 px-1'
                          }
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3.5 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${isDone
                                  ? 'bg-[#E6F7F1] text-[#0D7A5F]'
                                  : isActive
                                    ? 'bg-[#0D3050] text-white'
                                    : 'bg-slate-100 text-slate-700'
                                  }`}
                              >
                                {isDone ? <Check className="w-4 h-4 stroke-[2.5]" /> : (stage.nomor_tahap || idx + 1)}
                              </div>

                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                                  {stage.nama_tahap}
                                </h4>
                                <p
                                  className={`text-xs mt-0.5 ${isActive ? 'text-amber-700 font-medium' : 'text-slate-500'
                                    }`}
                                >
                                  {statusText} · Bobot {stage.persentase_bobot}%
                                </p>

                                {isActive && hasNotes && (
                                  <details className="mt-2 group">
                                    <summary className="text-xs font-semibold text-slate-600 hover:text-[#0D3050] cursor-pointer select-none list-none inline-flex items-center gap-1">
                                      <span className="transition-transform group-open:rotate-90 inline-block">▸</span>
                                      <span>Lihat catatan</span>
                                    </summary>
                                    <div className="mt-1.5 space-y-1 text-xs text-slate-600 leading-relaxed">
                                      {stage.deskripsi && <p>{stage.deskripsi}</p>}
                                      {stage.catatan_lapangan && (
                                        <p>Catatan pengawas: {stage.catatan_lapangan}</p>
                                      )}
                                    </div>
                                  </details>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isActive ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditStageModal(stage)}
                                  className="px-4 py-2 rounded-lg bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                                >
                                  Perbarui progres
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditStageModal(stage)}
                                  aria-label={`Edit ${stage.nama_tahap}`}
                                  title="Edit"
                                  className="p-2 rounded-lg text-slate-500 hover:text-[#0D3050] hover:bg-slate-100 cursor-pointer transition-colors"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                              {currentUser.role !== 'penanggung_jawab' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTimelineStage(stage.id)}
                                  className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                                  title="Hapus Tahapan Ini"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ── TAB CONTENT 3: DOKUMENTASI LAPANGAN ── */}
        {activeTab === 'dokumentasi' && (() => {
          const currentUserNameLower = (currentUser.nama || '').trim().toLowerCase();
          const uploadedDocsForScope = isPimpinanAccount
            ? dokumentasiList
            : dokumentasiList.filter((doc) => {
              if (
                (doc.foto_url || '').includes('photo-1541888946425') ||
                (doc.judul || '').toLowerCase().includes('whatsapp image')
              ) {
                return false;
              }
              const matchesOwned = matchesScopedProject(doc.proyek_id, doc.nama_proyek);
              const uploadedByMe =
                !!currentUserNameLower &&
                (doc.diunggah_oleh || '').trim().toLowerCase().startsWith(currentUserNameLower);
              return matchesOwned || uploadedByMe;
            });

          const stageDocsForScope: DokumentasiProyek[] = scopedProjects.flatMap((proj) => {
            const imgUrl = REAL_PROJECT_IMAGES[proj.id] || proj.foto_url || '/assets/projects/proj-01.jpg';
            const stages = getProjectTimelineStages(proj);
            const activeOrDoneStages = stages.filter(
              (st) => st.status === 'selesai' || st.status === 'sedang_berjalan'
            );
            const stagesToShow = activeOrDoneStages.length > 0 ? activeOrDoneStages : stages.slice(0, 1);

            return stagesToShow.map((st) => ({
              id: proj.id * 10000 + st.nomor_tahap,
              proyek_id: proj.id,
              nama_proyek: proj.nama_proyek,
              nama_tahap: st.nama_tahap,
              judul: `Tahap ${st.nomor_tahap}: ${st.nama_tahap}`,
              deskripsi:
                st.catatan_lapangan ||
                st.deskripsi ||
                `Dokumentasi progres tahap ${st.nomor_tahap} (${st.status === 'selesai' ? 'Selesai' : 'Sedang berjalan'}) pada proyek ${proj.nama_proyek}.`,
              foto_url: imgUrl,
              tanggal_unggah:
                st.realisasi_selesai ||
                st.realisasi_mulai ||
                st.target_mulai ||
                proj.tanggal_mulai ||
                new Date().toISOString().split('T')[0],
              diunggah_oleh: proj.nama_dinas || currentUser.nama_dinas || 'Tim Pengawas Dinas',
              tipe_file: 'foto' as const,
            }));
          });

          const existingKeys = new Set(
            uploadedDocsForScope.map((d) => `${d.proyek_id}|${(d.nama_tahap || '').trim().toLowerCase()}`)
          );
          const baseDocs = [
            ...uploadedDocsForScope,
            ...stageDocsForScope.filter(
              (d) => !existingKeys.has(`${d.proyek_id}|${(d.nama_tahap || '').trim().toLowerCase()}`)
            ),
          ];

          const proyekOptions = Array.from(
            new Set(baseDocs.map((d) => d.nama_proyek).filter(Boolean))
          );
          const tahapOptions = Array.from(
            new Set(baseDocs.map((d) => d.nama_tahap).filter(Boolean))
          );

          const isVideoDoc = (doc: DokumentasiProyek) =>
            doc.tipe_file === 'video' ||
            (doc.foto_url || '').startsWith('data:video/') ||
            /\.(mp4|mov|webm|avi)(\?|$)/i.test(doc.foto_url || '');

          const filteredDocs = baseDocs.filter((doc) => {
            if (docSearch.trim() && !`${doc.judul} ${doc.deskripsi} ${doc.nama_proyek}`.toLowerCase().includes(docSearch.trim().toLowerCase())) {
              return false;
            }
            if (docFilterProyek !== 'semua' && doc.nama_proyek !== docFilterProyek) {
              return false;
            }
            if (docFilterTahap !== 'semua' && doc.nama_tahap !== docFilterTahap) {
              return false;
            }
            if (docFilterTipe === 'video' && !isVideoDoc(doc)) return false;
            if (docFilterTipe === 'foto' && isVideoDoc(doc)) return false;
            return true;
          });

          const fmtDocDate = (d?: string | null) => {
            if (!d) return '-';
            const parsed = new Date(d);
            if (Number.isNaN(parsed.getTime())) return d;
            return parsed
              .toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
              .replace(/\./g, '');
          };

          return (
            <div className="space-y-4">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                    Galeri Dokumentasi Proyek
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Bukti kemajuan fisik tiap tahapan untuk publik.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsNewDocModalOpen(true)}
                  className="px-5 py-2.5 rounded-full bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs sm:text-sm font-bold shrink-0 cursor-pointer transition-colors self-start sm:self-auto"
                >
                  Unggah Dokumentasi Baru
                </button>
              </div>

              {/* Search & Filters */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Cari judul dokumentasi"
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0D3050]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Filter proyek dokumentasi"
                    value={docFilterProyek}
                    onChange={(e) => setDocFilterProyek(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#0D3050]"
                  >
                    <option value="semua">Semua proyek</option>
                    {proyekOptions.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter tahapan dokumentasi"
                    value={docFilterTahap}
                    onChange={(e) => setDocFilterTahap(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#0D3050]"
                  >
                    <option value="semua">Semua tahapan</option>
                    {tahapOptions.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter tipe media"
                    value={docFilterTipe}
                    onChange={(e) => setDocFilterTipe(e.target.value as 'semua' | 'foto' | 'video')}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#0D3050]"
                  >
                    <option value="semua">Foto &amp; video</option>
                    <option value="foto">Foto</option>
                    <option value="video">Video</option>
                  </select>
                </div>
              </div>

              {/* 3-Column Card Grid + Dashed Add Card */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDocs.map((doc) => {
                  const isVid = isVideoDoc(doc);
                  return (
                    <div
                      key={doc.id}
                      className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="h-48 bg-[#CBD5E1]/60 overflow-hidden flex items-center justify-center relative">
                          {doc.foto_url ? (
                            isVid ? (
                              <video
                                src={doc.foto_url}
                                controls
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <img
                                src={doc.foto_url}
                                alt={doc.judul}
                                className="w-full h-full object-cover"
                              />
                            )
                          ) : (
                            <span className="text-sm font-bold text-slate-700">Foto proyek</span>
                          )}
                        </div>

                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#0D3050] text-[11px] font-semibold truncate max-w-[65%]">
                              {doc.nama_tahap || (isVid ? 'Video' : 'Inspeksi Fisik')}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                              {fmtDocDate(doc.tanggal_unggah)}
                            </span>
                          </div>
                          <h4 className="font-heading font-bold text-sm sm:text-[15px] text-slate-900 leading-snug">
                            {doc.judul}
                          </h4>
                          <div className="text-xs font-semibold text-[#184C78] leading-snug">
                            {doc.nama_proyek}
                          </div>
                          {doc.deskripsi && (
                            <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                              {doc.deskripsi}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-600 truncate">
                          Oleh <strong className="text-slate-900">{doc.diunggah_oleh}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedDocDetail(doc)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 shrink-0 cursor-pointer transition-colors"
                        >
                          Lihat detail
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Dashed Add Documentation Card */}
                <button
                  type="button"
                  onClick={() => setIsNewDocModalOpen(true)}
                  className="min-h-[300px] rounded-xl border-2 border-dashed border-slate-300 hover:border-[#0D3050] bg-transparent hover:bg-slate-50 flex items-center justify-center text-sm font-bold text-slate-700 hover:text-[#0D3050] transition-colors cursor-pointer"
                >
                  + Tambah dokumentasi
                </button>
              </div>

              {/* Split Detail Preview Lightbox Modal */}
              {selectedDocDetail && (() => {
                const currentIdx = filteredDocs.findIndex((d) => d.id === selectedDocDetail.id);
                const hasPrev = currentIdx > 0;
                const hasNext = currentIdx >= 0 && currentIdx < filteredDocs.length - 1;
                const isSelectedVid = isVideoDoc(selectedDocDetail);
                const fmtFullDocDate = (d?: string | null) => {
                  if (!d) return '-';
                  const parsed = new Date(d);
                  if (Number.isNaN(parsed.getTime())) return d;
                  return parsed.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
                };

                return renderPortal(
                  <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-[9999] bg-[#0B1523]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
                    onClick={() => {
                      setIsDocZoomed(false);
                      setSelectedDocDetail(null);
                    }}
                  >
                    <div
                      className="w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-[1fr_340px]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Left Dark Media Stage */}
                      <div className="bg-[#111D2D] flex flex-col justify-between p-4 sm:p-6 min-h-[280px] lg:min-h-[520px]">
                        <div className="flex-1 flex items-center justify-center overflow-auto max-h-[55vh] lg:max-h-[68vh] rounded-lg bg-[#2A3747]/60">
                          {selectedDocDetail.foto_url ? (
                            isSelectedVid ? (
                              <video
                                src={selectedDocDetail.foto_url}
                                controls
                                className="max-w-full max-h-[60vh] object-contain"
                              />
                            ) : (
                              <img
                                src={selectedDocDetail.foto_url}
                                alt={selectedDocDetail.judul}
                                className={`transition-transform duration-200 ${isDocZoomed
                                  ? 'scale-150 cursor-zoom-out'
                                  : 'max-w-full max-h-[60vh] object-contain cursor-zoom-in'
                                  }`}
                                onClick={() => setIsDocZoomed((z) => !z)}
                              />
                            )
                          ) : (
                            <span className="text-sm font-semibold text-white/80">
                              Foto dokumentasi
                            </span>
                          )}
                        </div>

                        <div className="pt-4 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            disabled={!hasPrev}
                            onClick={() => {
                              if (!hasPrev) return;
                              setIsDocZoomed(false);
                              setSelectedDocDetail(filteredDocs[currentIdx - 1]);
                            }}
                            className="px-4 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            Sebelumnya
                          </button>
                          {!isSelectedVid && (
                            <button
                              type="button"
                              onClick={() => setIsDocZoomed((z) => !z)}
                              className="px-4 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                            >
                              {isDocZoomed ? 'Perkecil' : 'Perbesar'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!hasNext}
                            onClick={() => {
                              if (!hasNext) return;
                              setIsDocZoomed(false);
                              setSelectedDocDetail(filteredDocs[currentIdx + 1]);
                            }}
                            className="px-4 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            Berikutnya
                          </button>
                        </div>
                      </div>

                      {/* Right White Metadata Panel */}
                      <div className="bg-white p-5 sm:p-6 flex flex-col justify-between gap-6 max-h-[45vh] lg:max-h-[90vh] overflow-y-auto">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <span className="px-2.5 py-1 rounded-full bg-[#EBF4FB] text-[#0D3050] text-[11px] font-bold">
                              {isSelectedVid ? 'Video' : 'Foto'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsDocZoomed(false);
                                setSelectedDocDetail(null);
                              }}
                              aria-label="Tutup detail dokumentasi"
                              className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0 transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div>
                            <h4 className="font-heading text-lg font-extrabold text-slate-900 leading-snug break-words">
                              {selectedDocDetail.judul}
                            </h4>
                            {selectedDocDetail.deskripsi && (
                              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-2">
                                {selectedDocDetail.deskripsi}
                              </p>
                            )}
                          </div>

                          <div className="border-t border-slate-100 pt-4 space-y-3 text-xs">
                            <div>
                              <div className="text-slate-500">Proyek</div>
                              <div className="font-bold text-slate-900 mt-0.5 leading-snug">
                                {selectedDocDetail.nama_proyek}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500">Tahapan</div>
                              <div className="font-bold text-slate-900 mt-0.5">
                                {selectedDocDetail.nama_tahap || 'Inspeksi Fisik'}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500">Tanggal unggah</div>
                              <div className="font-bold text-slate-900 mt-0.5">
                                {fmtFullDocDate(selectedDocDetail.tanggal_unggah)}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500">Diunggah oleh</div>
                              <div className="font-bold text-slate-900 mt-0.5">
                                {selectedDocDetail.diunggah_oleh}
                              </div>
                            </div>
                          </div>

                          {/* Pemeriksaan Vision AI untuk foto unggahan langsung */}
                          {!isSelectedVid &&
                            (selectedDocDetail.foto_url || '').startsWith('/uploads/') &&
                            selectedDocDetail.id < 1_000_000_000 && (
                              <div className="pt-2">
                                <VisionReview
                                  key={`${selectedDocDetail.proyek_id}-${selectedDocDetail.id}`}
                                  project={selectedDocDetail.proyek_id}
                                  doc={selectedDocDetail.id}
                                />
                              </div>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsDocZoomed(false);
                              setSelectedDocDetail(null);
                            }}
                            className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                          >
                            Tutup
                          </button>
                          <a
                            href={selectedDocDetail.foto_url}
                            download={selectedDocDetail.judul || 'dokumentasi-civictrack'}
                            target="_blank"
                            rel="noreferrer"
                            className="px-4 py-2.5 rounded-lg bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs sm:text-sm font-bold text-center cursor-pointer transition-colors"
                          >
                            Unduh
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })()}

        {/* ── TAB CONTENT 4: RESPON ADUAN WARGA ── */}
        {activeTab === 'aduan' && (
          <div className="space-y-5">
            <div>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                Layanan &amp; Kanal Tanggapan Pengaduan Masyarakat
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Tanggapi masukan warga secara resmi untuk meningkatkan transparansi dan indeks kepuasan publik dinas.
              </p>
            </div>

            {(() => {
              const aduanProyekOptions = Array.from(
                new Set(projectAduanList.map((a) => a.nama_proyek).filter(Boolean))
              );
              const q = aduanSearch.trim().toLowerCase();
              const filteredAduan = projectAduanList.filter((item) => {
                if (aduanFilterStatus !== 'semua' && item.status !== aduanFilterStatus) {
                  return false;
                }
                if (aduanFilterProyek !== 'semua' && item.nama_proyek !== aduanFilterProyek) {
                  return false;
                }
                if (q) {
                  const hay = `${item.nama_proyek || ''} ${item.judul || ''} ${item.isi_laporan || ''}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                return true;
              });
              const hasActiveAduanFilter =
                Boolean(q) || aduanFilterStatus !== 'semua' || aduanFilterProyek !== 'semua';

              return (
                <>
                  {/* Search & Filter Bar */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-2.5">
                    <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
                      <div className="relative flex-1">
                        <Search
                          className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          value={aduanSearch}
                          onChange={(e) => setAduanSearch(e.target.value)}
                          placeholder="Cari nama proyek, judul, atau isi aduan..."
                          className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0D3050]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex items-center gap-2 shrink-0">
                        <div className="relative">
                          <select
                            aria-label="Filter status aduan"
                            value={aduanFilterStatus}
                            onChange={(e) =>
                              setAduanFilterStatus(
                                e.target.value as 'semua' | 'menunggu' | 'diproses' | 'selesai'
                              )
                            }
                            className="w-full min-h-[44px] pl-3.5 pr-9 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#0D3050] appearance-none cursor-pointer"
                          >
                            <option value="semua">Semua status</option>
                            <option value="menunggu">Diterima</option>
                            <option value="diproses">Diproses</option>
                            <option value="selesai">Selesai</option>
                          </select>
                          <ChevronDown
                            className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                            aria-hidden="true"
                          />
                        </div>

                        {aduanProyekOptions.length > 1 && (
                          <div className="relative">
                            <select
                              aria-label="Filter proyek aduan"
                              value={aduanFilterProyek}
                              onChange={(e) => setAduanFilterProyek(e.target.value)}
                              className="w-full lg:max-w-[240px] min-h-[44px] pl-3.5 pr-9 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#0D3050] appearance-none cursor-pointer truncate"
                            >
                              <option value="semua">Semua proyek</option>
                              {aduanProyekOptions.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                          </div>
                        )}

                        {hasActiveAduanFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setAduanSearch('');
                              setAduanFilterStatus('semua');
                              setAduanFilterProyek('semua');
                            }}
                            className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      Menampilkan <strong className="text-slate-700">{filteredAduan.length}</strong> dari{' '}
                      <strong className="text-slate-700">{projectAduanList.length}</strong> aduan
                    </div>
                  </div>

                  {filteredAduan.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-2">
                      <MessageSquare className="w-8 h-8 text-[#0D3050] mx-auto opacity-50" />
                      <h4 className="font-bold text-sm text-slate-900">Tidak Ada Aduan Warga</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        {hasActiveAduanFilter
                          ? 'Tidak ada aduan yang cocok dengan pencarian atau filter yang dipilih.'
                          : currentUser.role === 'penanggung_jawab' && unlockedProject
                            ? `Belum ada laporan atau pengaduan masyarakat untuk proyek ${unlockedProject.nama_proyek}.`
                            : 'Belum ada aduan warga yang masuk untuk kategori ini.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredAduan.map((item) => {
                        const hasDistinctJudul =
                          item.judul &&
                          item.judul !== 'Aduan Warga' &&
                          item.judul !== item.isi_laporan &&
                          !item.isi_laporan.startsWith(item.judul.replace(/\.{3}$/, '').trim());

                        const isDone = item.status === 'selesai';
                        const isProcessing = item.status === 'diproses';
                        const steps = [
                          {
                            key: 'diterima',
                            label: 'Diterima',
                            state: 'done' as const,
                            isCurrent: !isProcessing && !isDone,
                          },
                          {
                            key: 'diproses',
                            label: 'Diproses',
                            state: isDone ? ('done' as const) : isProcessing ? ('active' as const) : ('pending' as const),
                            isCurrent: isProcessing,
                          },
                          {
                            key: 'selesai',
                            label: 'Selesai',
                            state: isDone ? ('done_green' as const) : ('pending' as const),
                            isCurrent: isDone,
                          },
                        ];

                        return (
                          <div
                            key={item.id}
                            onClick={() => handleOpenReplyModal(item)}
                            className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 md:grid-cols-[175px_1fr] divide-y md:divide-y-0 md:divide-x divide-slate-200 hover:border-[#0D3050]/40 transition-colors cursor-pointer"
                          >
                            {/* Kolom Kiri: Vertical 3-Step Status */}
                            <div className="p-5 sm:p-6 flex md:flex-col items-center md:items-start justify-between md:justify-start gap-2 md:gap-0 bg-white">
                              {steps.map((st, idx) => {
                                const isLast = idx === steps.length - 1;
                                const lineColor =
                                  st.state === 'done'
                                    ? 'bg-[#0D3050]'
                                    : 'bg-slate-200';
                                const dotClass =
                                  st.state === 'done'
                                    ? 'bg-[#0D3050] border-[#0D3050]'
                                    : st.state === 'active'
                                      ? 'bg-[#C26B00] border-[#C26B00]'
                                      : st.state === 'done_green'
                                        ? 'bg-[#0D7A5F] border-[#0D7A5F]'
                                        : 'bg-white border-slate-300';
                                const textClass =
                                  st.state === 'active'
                                    ? 'text-[#C26B00] font-bold'
                                    : st.state === 'done_green'
                                      ? 'text-[#0D7A5F] font-bold'
                                      : st.isCurrent
                                        ? 'text-[#0D3050] font-bold'
                                        : st.state === 'done'
                                          ? 'text-slate-700 font-medium'
                                          : 'text-slate-500 font-medium';

                                return (
                                  <div
                                    key={st.key}
                                    className={`relative flex items-center gap-3 ${!isLast ? 'md:pb-6' : ''}`}
                                  >
                                    {!isLast && (
                                      <span
                                        aria-hidden="true"
                                        className={`hidden md:block absolute left-[5px] top-4 bottom-0 w-[1.5px] ${lineColor}`}
                                      />
                                    )}
                                    <span
                                      className={`relative z-10 w-3 h-3 rounded-full border-[1.5px] shrink-0 ${dotClass}`}
                                    />
                                    <span className={`text-xs sm:text-[13px] leading-none ${textClass}`}>
                                      {st.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Kolom Kanan: Nama Proyek, Keluhan, Tombol Detail */}
                            <div className="p-5 sm:p-6 flex flex-col justify-between gap-4 relative overflow-hidden">
                              {/* Subtle decorative curves */}
                              <svg
                                aria-hidden="true"
                                className="pointer-events-none select-none absolute -top-6 -right-8 w-52 h-52 text-slate-200/70"
                                viewBox="0 0 220 220"
                                fill="none"
                              >
                                <circle cx="170" cy="60" r="46" fill="#F6EFE8" />
                                <path
                                  d="M10 180 C60 120, 120 140, 210 90"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                />
                                <path
                                  d="M40 215 C95 160, 150 185, 225 140"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                />
                              </svg>

                              <div className="relative z-10 space-y-3">
                                <h3 className="font-heading text-base sm:text-lg font-extrabold text-[#0D3050] leading-snug">
                                  {item.nama_proyek}
                                </h3>

                                {hasDistinctJudul && (
                                  <h4 className="font-heading font-bold text-sm text-slate-900 -mt-1">
                                    {item.judul}
                                  </h4>
                                )}

                                <div className="bg-[#F4F6F9] rounded-xl px-4 py-3.5 text-sm text-slate-800 leading-relaxed">
                                  “{item.isi_laporan}”
                                </div>
                              </div>

                              <div className="relative z-10 flex justify-end pt-1">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenReplyModal(item);
                                  }}
                                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                                >
                                  {item.tanggapan_dinas ? 'Buka Detail & Riwayat Respon' : 'Buka Halaman Respon Tanggapan'}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* ── TAB CONTENT 5: VERIFIKASI CACAT PASCA PROYEK ── */}
        {activeTab === 'evaluasi' && (
          <div className="space-y-5">
            <div>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
                Tinjauan Cacat Fisik &amp; Masa Pemeliharaan (FHO)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Laporan kerusakan fisik dari warga dengan penilaian prioritas AI. Verifikasi dan instruksikan rekanan pelaksana untuk perbaikan.
              </p>
            </div>

            <div className="space-y-4">
              {projectEvaluasiList.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-2">
                  <Sparkles className="w-8 h-8 text-[#0D3050] mx-auto opacity-50" />
                  <h4 className="font-bold text-sm text-slate-900">Tidak Ada Evaluasi Cacat Fisik AI</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {currentUser.role === 'penanggung_jawab' && unlockedProject
                      ? `Tidak ada temuan anomali atau aduan cacat fisik AI untuk proyek ${unlockedProject.nama_proyek}. Kondisi konstruksi prima.`
                      : 'Belum ada evaluasi cacat fisik pasca konstruksi yang dilaporkan masyarakat.'}
                  </p>
                </div>
              ) : (
                projectEvaluasiList.map((item) => {
                  const score = Math.max(0, Math.min(5, Math.round(Number(item.skor_urgensi_ai) || 0)));
                  const isHigh = score >= 4;
                  const barFill = isHigh ? 'bg-[#B91C1C]' : 'bg-[#C26B00]';
                  const scoreText = isHigh ? 'text-[#B91C1C]' : 'text-[#C26B00]';
                  const isPending = item.status_verifikasi === 'menunggu_verifikasi' || !item.catatan_dinas;
                  const statusLabel = (() => {
                    const raw = (item.status_verifikasi || '').replace(/_/g, ' ').trim();
                    if (!raw) return 'Menunggu verifikasi';
                    return raw.charAt(0).toUpperCase() + raw.slice(1);
                  })();
                  const statusDot =
                    item.status_verifikasi === 'menunggu_verifikasi'
                      ? 'bg-[#D97706]'
                      : item.status_verifikasi === 'selesai_ditindaklanjuti' ||
                        item.status_verifikasi === 'selesai_diperbaiki'
                        ? 'bg-[#0D7A5F]'
                        : 'bg-[#0D3050]';
                  const fmtEvalDate = (d?: string | null) => {
                    if (!d) return '-';
                    const parsed = new Date(d);
                    if (Number.isNaN(parsed.getTime())) return d;
                    return parsed.toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    });
                  };

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-[1fr_290px] divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
                    >
                      {/* Kolom Kiri */}
                      <div className="p-5 sm:p-7 space-y-4 min-w-0">
                        <div>
                          <div className="text-xs font-bold text-[#0D3050]">
                            {item.nama_proyek}
                          </div>
                          <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug mt-1 break-words">
                            {item.kategori_cacat || 'Laporan Cacat Fisik'}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
                            <span>Titik: {item.lokasi_titik || '-'}</span>
                            <span>Dilaporkan {fmtEvalDate(item.tanggal_lapor)}</span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="text-xs font-medium text-slate-500">Keluhan warga</div>
                          <p className="text-sm sm:text-[15px] text-slate-800 leading-relaxed">
                            “{item.deskripsi}”
                          </p>
                        </div>

                        <div className="rounded-xl bg-[#F4F8FB] p-4 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0D3050]">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Rekomendasi AI</span>
                          </div>
                          <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                            {(item.analisis_ai || '').split('\n\n[RAW_AI_DEBUG]:')[0]}
                          </p>
                        </div>

                        {item.status_verifikasi !== 'menunggu_verifikasi' && item.catatan_dinas && (
                          <div className="rounded-xl bg-[#EAF5F1] p-4 space-y-1">
                            <div className="text-xs font-bold text-[#0D7A5F]">
                              Tindakan Verifikasi Dinas
                            </div>
                            <p className="text-xs sm:text-[13px] text-[#0E6243] leading-relaxed">
                              {item.catatan_dinas}
                            </p>
                          </div>
                        )}

                        <FhoWorkflowPanel
                          evaluasiId={item.id}
                          status={item.status_verifikasi}
                          role="admin_dinas"
                          onUpdated={(newStatus) => {
                            setEvaluasiList((prev) =>
                              prev.map((ev) =>
                                ev.id === item.id
                                  ? { ...ev, status_verifikasi: newStatus as EvaluasiStatusType }
                                  : ev
                              )
                            );
                          }}
                        />
                      </div>

                      {/* Kolom Kanan */}
                      <div className="p-5 sm:p-6 flex flex-col justify-between gap-6">
                        <div className="space-y-5">
                          <div>
                            <div className="text-xs font-medium text-slate-500">
                              Urgensi menurut AI
                            </div>
                            <div className="flex items-baseline gap-1.5 mt-1">
                              <span className={`text-3xl font-extrabold tabular-nums leading-none ${scoreText}`}>
                                {score}
                              </span>
                              <span className="text-sm font-semibold text-slate-600">dari 5</span>
                            </div>
                            <div className="grid grid-cols-5 gap-1.5 mt-2.5">
                              {[1, 2, 3, 4, 5].map((bar) => (
                                <span
                                  key={bar}
                                  className={`h-2 rounded-full ${bar <= score ? barFill : 'bg-slate-200'}`}
                                />
                              ))}
                            </div>
                          </div>

                          <div>
                            <div className="text-xs font-medium text-slate-500">Status</div>
                            <div className="flex items-center gap-2 mt-1.5 text-sm font-bold text-slate-900">
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusDot}`} />
                              <span>{statusLabel}</span>
                            </div>
                          </div>
                        </div>

                        {isPending && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEvalToVerify(item);
                              setTindakanDinasText(
                                'Tim Reaksi Cepat PUPR telah menginstruksikan pihak rekanan kontraktor untuk perbaikan masa garansi FHO.'
                              );
                            }}
                            className="w-full min-h-[40px] px-3.5 py-2.5 rounded-lg bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs font-bold sm:whitespace-nowrap cursor-pointer transition-colors"
                          >
                            Verifikasi &amp; Jadwalkan Tim Lapangan
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};

