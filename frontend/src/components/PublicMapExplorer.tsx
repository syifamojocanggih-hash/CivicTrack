import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import {
  Search,
  X,
  Navigation,
  Layers,
  Plus,
  Minus,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  User,
  ShieldCheck,
  RefreshCw,
  Radio,
  Bookmark,
  ChevronDown,
  Building2,
  Check,
  SlidersHorizontal,
  Send,
  Compass,
  Info,
  ChevronLeft,
  ExternalLink,
  Copy,
  Lock,
  Key,
  Calendar,
  Bell,
  Camera,
  Film,
  Edit3,
  MoreHorizontal,
  ChevronUp,
} from 'lucide-react';
import { formatFullDateJakarta, getJakartaYear } from '../utils/dateFormat';
import { canAdminManageProject, canViewApbdTransparency, isAdminDinasRole, isGovUser } from '../utils/adminOwnership';
import { broadcastProjectUpdate } from '../utils/projectConsistency';
import type { ProyekItem, ProyekKategori, UserProfile, WilayahOptionItem, DokumentasiProyek } from '../types';
import { apiService } from '../services/api';
import { CivicTrackLogo } from './CivicTrackLogo';
import { WILAYAH_DATA, BUDGET_RANGES, LAMONGAN_KECAMATAN_GEOJSON, LAMONGAN_DESA_GEOJSON } from '../data/geoWilayahData';
import {
  getRealProjectImage,
  getGoogleStreetViewUrl,
  getAllProjectDocumentation,
  getProjectLocationReference,
} from '../utils/projectImages';
import { generateProjectMilestones } from '../utils/projectConsistency';
import {
  getProjectTechnicalDetails,
  getProjectEffectiveCode,
  getProjectEffectivePin,
} from '../utils/projectTechnicalData';
import { calculateDistanceKm } from '../utils/spatial';

// Bounding box resmi gabungan seluruh 27 Kecamatan di Kab. Lamongan (dihitung dari poligon GeoJSON BPS/BIG)
const ALL_LAMONGAN_BOUNDS: L.LatLngBoundsExpression = [
  [-7.384821, 112.072567],
  [-6.861185, 112.552381]
];

interface PublicMapExplorerProps {
  currentUser: UserProfile | null;
  projects: ProyekItem[];
  onBackToLanding: () => void;
  onOpenDashboard?: () => void;
  onOpenProjectDetail: (project: ProyekItem) => void;
  onOpenAIRoute: (projectName: string, project?: ProyekItem) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  initialProjectId?: number | null;
}

// Menghitung sisa hari hingga tanggal mulai rencana (Early-Warning Lead Time)
export function getDaysUntilStart(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  if (isNaN(target.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const targetMidnight = new Date(target);
  targetMidnight.setHours(0, 0, 0, 0);
  const diffMs = targetMidnight.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

// SVG marker helpers for custom Leaflet DivIcons
function getCategoryIconSvg(category: string): string {
  switch (category) {
    case 'taman':
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 10v12"/><path d="M12 2a5 5 0 0 0-5 5c0 2 1.5 3.5 3 4.5V14h4v-2.5c1.5-1 3-2.5 3-4.5a5 5 0 0 0-5-5Z"/></svg>`;
    case 'drainase':
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a6 6 0 1 0 7.8 0L12 3z"/></svg>`;
    case 'fasilitas':
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/></svg>`;
    case 'jalan':
    default:
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 12-4-4"/><path d="m14 16-4-4"/><path d="M4 22 14.5 4a2 2 0 0 1 3 0L20 7"/></svg>`;
  }
}

// Skema warna visual per kategori infrastruktur (Langkah 3)
function getCategoryTheme(category: string): {
  hex: string;
  bgTailwind: string;
  badgeBg: string;
  badgeText: string;
  borderHex: string;
  label: string;
} {
  switch (category) {
    case 'taman':
      return {
        hex: '#059669', // Emerald
        bgTailwind: 'bg-emerald-600',
        badgeBg: 'bg-emerald-50',
        badgeText: 'text-emerald-700',
        borderHex: '#10B981',
        label: 'Taman & RTH',
      };
    case 'drainase':
      return {
        hex: '#0891B2', // Cyan/Teal
        bgTailwind: 'bg-cyan-600',
        badgeBg: 'bg-cyan-50',
        badgeText: 'text-cyan-700',
        borderHex: '#06B6D4',
        label: 'Drainase Air',
      };
    case 'fasilitas':
      return {
        hex: '#7C3AED', // Violet
        bgTailwind: 'bg-purple-600',
        badgeBg: 'bg-purple-50',
        badgeText: 'text-purple-700',
        borderHex: '#8B5CF6',
        label: 'Fasilitas Umum',
      };
    case 'jalan':
    default:
      return {
        hex: '#2563EB', // Blue
        bgTailwind: 'bg-blue-600',
        badgeBg: 'bg-blue-50',
        badgeText: 'text-blue-700',
        borderHex: '#3B82F6',
        label: 'Jalan & Jembatan',
      };
  }
}

// Skema warna badge progres sesuai 3 rentang nilai (Langkah 3):
// - Merah (<30%): Awal konstruksi / butuh atensi
// - Kuning (30% - 70%): Pekerjaan konstruksi intensif
// - Hijau (>70%): Menuju finishing / selesai
function getProgressBadge(percent: number): {
  badgeBg: string;
  textColor: string;
  borderColor: string;
  indicatorDot: string;
  label: string;
} {
  if (percent < 30) {
    return {
      badgeBg: 'bg-rose-50',
      textColor: 'text-rose-700',
      borderColor: 'border-rose-200',
      indicatorDot: 'bg-rose-500',
      label: 'Tahap Awal (<30%)',
    };
  } else if (percent <= 70) {
    return {
      badgeBg: 'bg-amber-50',
      textColor: 'text-amber-800',
      borderColor: 'border-amber-200',
      indicatorDot: 'bg-amber-500',
      label: 'Konstruksi (30-70%)',
    };
  } else {
    return {
      badgeBg: 'bg-emerald-50',
      textColor: 'text-emerald-700',
      borderColor: 'border-emerald-200',
      indicatorDot: 'bg-emerald-500',
      label: 'Finishing (>70%)',
    };
  }
}

export const PublicMapExplorer: React.FC<PublicMapExplorerProps> = ({
  currentUser,
  projects,
  onBackToLanding,
  onOpenDashboard,
  onOpenAIRoute,
  onOpenAuth,
  initialProjectId,
}) => {
  // Filter & Search states (Matches Image 1)
  const [selectedCategory, setSelectedCategory] = useState<ProyekKategori | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'berjalan' | 'selesai' | 'scheduled' | 'planned'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'progres_desc' | 'progres_asc' | 'anggaran_desc' | 'anggaran_asc' | 'nama_asc'>('default');
  const [isFilterCardOpen, setIsFilterCardOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<number>(initialProjectId || 1);
  const selectedProjectIdRef = useRef<number>(selectedProjectId);
  useEffect(() => {
    selectedProjectIdRef.current = selectedProjectId;
  }, [selectedProjectId]);
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(!!initialProjectId);
  const [subscribedIds, setSubscribedIds] = useState<number[]>([]);
  const [isTogglingFollow, setIsTogglingFollow] = useState<boolean>(false);

  useEffect(() => {
    if (!currentUser) {
      setSubscribedIds([]);
      return;
    }
    let mounted = true;
    apiService
      .getSubscribedProjectIds(currentUser.id)
      .then((ids) => {
        if (mounted) setSubscribedIds(ids);
      })
      .catch(() => { });

    const onSubChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ proyek_id: number; is_subscribed: boolean }>).detail;
      if (!detail) return;
      setSubscribedIds((prev) =>
        detail.is_subscribed
          ? prev.includes(detail.proyek_id)
            ? prev
            : [...prev, detail.proyek_id]
          : prev.filter((id) => id !== detail.proyek_id)
      );
    };
    window.addEventListener('civictrack_subscription_changed', onSubChanged);
    return () => {
      mounted = false;
      window.removeEventListener('civictrack_subscription_changed', onSubChanged);
    };
  }, [currentUser]);

  // UX & Visual states (Legenda peta & Responsivitas Mobile — benar sejak render pertama agar tidak berkedip)
  const getInitialIsMobile = () => {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia('(max-width: 1023px)').matches;
    }
    return window.innerWidth < 1024;
  };
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(getInitialIsMobile);
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(getInitialIsMobile);
  const [detailSheetSnap, setDetailSheetSnap] = useState<'peek' | 'half' | 'full'>('half');
  const [isMobileMoreControlsOpen, setIsMobileMoreControlsOpen] = useState(false);
  const detailDragStartRef = useRef<{ y: number; snap: 'peek' | 'half' | 'full' } | null>(null);
  const filterDragStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const handleChange = (e: MediaQueryListEvent) => {
      setIsMobileViewport(e.matches);
      if (e.matches) {
        setIsSidebarCollapsed(true);
      }
    };
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Pastikan ukuran peta selalu sinkron saat ukuran wadah berubah
  useEffect(() => {
    const map = mapInstanceRef.current;
    const container = map?.getContainer?.();
    if (!map || !container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // Right Detail Drawer Tabs & Citizen Report form
  const [detailTab, setDetailTab] = useState<'ringkasan' | 'transparansi' | 'aduan'>('ringkasan');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [reportCategory, setReportCategory] = useState('keterlambatan');
  const [reportSent, setReportSent] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [isEditingApbd, setIsEditingApbd] = useState(false);
  const [isSavingApbd, setIsSavingApbd] = useState(false);
  const [apbdFeedback, setApbdFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [apbdHistory, setApbdHistory] = useState<{
    last_updated: string | null;
    items: Array<{
      id: string;
      tanggal: string | null;
      field: string;
      nilai_lama: string;
      nilai_baru: string;
      alasan: string;
      instansi: string;
    }>;
  }>({ last_updated: null, items: [] });
  const [apbdForm, setApbdForm] = useState({
    anggaran: 0,
    sumber_dana: '',
    nomor_kontrak_lpse: '',
    kontraktor_pelaksana: '',
    pejabat_pembuat_komitmen: '',
  });
  const drawerBodyRef = useRef<HTMLDivElement>(null);

  const userIsGov = isGovUser(currentUser);
  const userIsAdminDinas = isAdminDinasRole(currentUser);

  useEffect(() => {
    if (userIsGov && detailTab === 'aduan') {
      setDetailTab('ringkasan');
    }
  }, [userIsGov, detailTab]);

  useEffect(() => {
    if (!selectedProjectId || detailTab !== 'transparansi' || typeof apiService?.getApbdHistory !== 'function') {
      return;
    }
    let cancelled = false;
    apiService
      .getApbdHistory(selectedProjectId)
      .then((res) => {
        if (!cancelled && res && Array.isArray(res.items)) {
          setApbdHistory({
            last_updated: res.last_updated || null,
            items: res.items,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setApbdHistory({ last_updated: null, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, detailTab]);

  // Modal Galeri & Cek Keseluruhan Rekap Foto/Video Publik
  const [isGalleryModalOpen, setIsGalleryModalOpen] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState<'semua' | 'foto' | 'video'>('semua');
  const [selectedMediaPreview, setSelectedMediaPreview] = useState<DokumentasiProyek | null>(null);
  const [, setDocUpdateTrigger] = useState(0);

  // Live sync dokumentasi dari tab lain atau dashboard admin/PJ
  useEffect(() => {
    const handleDocSync = () => {
      setDocUpdateTrigger((prev) => prev + 1);
    };
    window.addEventListener('civictrack_documentation_updated', handleDocSync);
    window.addEventListener('storage', handleDocSync);
    return () => {
      window.removeEventListener('civictrack_documentation_updated', handleDocSync);
      window.removeEventListener('storage', handleDocSync);
    };
  }, []);

  // ESC key listener untuk menutup modal galeri dan lightbox
  useEffect(() => {
    if (!isGalleryModalOpen && !selectedMediaPreview) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedMediaPreview) {
          setSelectedMediaPreview(null);
        } else {
          setIsGalleryModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGalleryModalOpen, selectedMediaPreview]);

  const handleCopyText = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopyFeedback(`${label} berhasil disalin!`);
      setTimeout(() => setCopyFeedback(null), 2500);
    } catch { }
  };

  // Hierarchical Wilayah & Budget filter state
  const MIN_BUDGET_LIMIT = 0.1; // Rp 100 Jt
  const MAX_BUDGET_LIMIT = 25; // Rp 25 Miliar
  const [budgetMin, setBudgetMin] = useState<number>(0.1);
  const [budgetMax, setBudgetMax] = useState<number>(25);
  const [selectedBudget, setSelectedBudget] = useState<string>('all');
  const [selectedKecamatan, setSelectedKecamatan] = useState<string>('all');
  const [selectedDesaId, setSelectedDesaId] = useState<string>('all');
  const [desaOptions, setDesaOptions] = useState<WilayahOptionItem[]>([]);
  const [isLoadingDesa, setIsLoadingDesa] = useState<boolean>(false);
  const [desaLoadError, setDesaLoadError] = useState<boolean>(false);
  const [desaRetryCount, setDesaRetryCount] = useState<number>(0);
  const [showBoundaryPolygons, setShowBoundaryPolygons] = useState<boolean>(true);

  const formatBudgetDisplay = (miliar: number): string => {
    if (miliar <= 0.1) return 'Rp 100 Jt';
    if (miliar < 1) return `Rp ${Math.round(miliar * 1000)} Jt`;
    if (miliar >= MAX_BUDGET_LIMIT) return `Rp ${MAX_BUDGET_LIMIT} M`;
    return `Rp ${Number(miliar.toFixed(1)).toString().replace('.0', '')} M`;
  };

  const handleSelectBudgetPreset = (presetId: string) => {
    setSelectedBudget(presetId);
    if (presetId === 'all') {
      setBudgetMin(MIN_BUDGET_LIMIT);
      setBudgetMax(MAX_BUDGET_LIMIT);
    } else if (presetId === 'micro') {
      setBudgetMin(MIN_BUDGET_LIMIT);
      setBudgetMax(1);
    } else if (presetId === 'medium') {
      setBudgetMin(1);
      setBudgetMax(5);
    } else if (presetId === 'large') {
      setBudgetMin(5);
      setBudgetMax(MAX_BUDGET_LIMIT);
    }
  };

  // Real-time GPS & Geolocation state (Default to Pusat Kota Lamongan)
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    isLiveGps: boolean;
    address: string;
  }>({
    lat: -7.1197,
    lng: 112.4150,
    isLiveGps: false,
    address: 'Alun-Alun Lamongan, Jl. Lamongrejo',
  });

  const [activeLayer, setActiveLayer] = useState<'standard' | 'satellite'>('standard');
  const [liveProjects, setLiveProjects] = useState<ProyekItem[]>(() => {
    try {
      const cacheVersion = localStorage.getItem('civictrack_dataset_version');
      const CURRENT_VERSION = 'v2026_35_projects';
      if (cacheVersion !== CURRENT_VERSION) {
        localStorage.removeItem('civictrack_all_projects');
        localStorage.setItem('civictrack_dataset_version', CURRENT_VERSION);
        return projects;
      }
      const localSaved = localStorage.getItem('civictrack_all_projects');
      if (localSaved) {
        const parsed: ProyekItem[] = JSON.parse(localSaved);
        const hasLegacyDummy = parsed.some((p) =>
          (p.nama_proyek && p.nama_proyek.includes('Centennial')) ||
          (p.nama_proyek && p.nama_proyek.includes('Jembatan Gantung')) ||
          (p.id === 9 && p.nama_proyek && p.nama_proyek.includes('Jembatan'))
        );
        if (hasLegacyDummy) {
          localStorage.removeItem('civictrack_all_projects');
          return projects;
        }
        if (Array.isArray(parsed) && parsed.length >= 35) {
          const map = new Map(projects.map((p) => [p.id, p]));
          parsed.forEach((p) => map.set(p.id, { ...(map.get(p.id) || {}), ...p }));
          return Array.from(map.values());
        }
      }
    } catch { }
    return projects;
  });

  // Sync projects from backend on mount or fall back to 35 comprehensive projects
  useEffect(() => {
    apiService.getProjects().then((res) => {
      if (res.isFromBackend && res.projects.length > 0) {
        const existingIds = new Set(res.projects.map((p) => p.id));
        const merged = [...res.projects, ...projects.filter((p) => !existingIds.has(p.id))];
        setLiveProjects(merged);
        try {
          localStorage.setItem('civictrack_all_projects', JSON.stringify(merged));
          localStorage.setItem('civictrack_dataset_version', 'v2026_35_projects');
        } catch { }
      } else {
        setLiveProjects(projects);
      }
    });
  }, [projects]);

  // Listener real-time sinkronisasi proyek tanpa refresh (Live Sync)
  useEffect(() => {
    const handleLiveUpdate = (e: any) => {
      const updated = e.detail as ProyekItem;
      if (!updated || !updated.id) return;

      setLiveProjects((prev) => {
        const exists = prev.some((p) => p.id === updated.id);
        if (exists) {
          return prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p));
        }
        return [updated, ...prev];
      });
    };

    const handleLiveDelete = (e: any) => {
      const deletedId = e.detail?.projectId;
      if (!deletedId) return;
      setLiveProjects((prev) => prev.filter((p) => p.id !== deletedId));
      if (selectedProjectIdRef.current === deletedId) {
        setIsDetailPanelOpen(false);
      }
    };

    window.addEventListener('civictrack_project_updated', handleLiveUpdate as EventListener);
    window.addEventListener('civictrack_project_deleted', handleLiveDelete as EventListener);
    return () => {
      window.removeEventListener('civictrack_project_updated', handleLiveUpdate as EventListener);
      window.removeEventListener('civictrack_project_deleted', handleLiveDelete as EventListener);
    };
  }, []);

  // Polling latar belakang berkala (15 detik) untuk sinkronisasi telemetry & status data
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await apiService.getProjects();
        if (res.isFromBackend && res.projects.length > 0) {
          setLiveProjects((prev) => {
            const map = new Map(prev.map((p) => [p.id, p]));
            res.projects.forEach((p) => map.set(p.id, { ...(map.get(p.id) || {}), ...p }));
            return Array.from(map.values());
          });
        }
      } catch { }
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  // Fetch cascading desa/kelurahan when kecamatan is selected (pure API-driven)
  useEffect(() => {
    if (selectedKecamatan === 'all') {
      setDesaOptions([]);
      setSelectedDesaId('all');
      setDesaLoadError(false);
      return;
    }

    const cleanKec = selectedKecamatan.toLowerCase().replace('kecamatan ', '').trim();
    const feat = LAMONGAN_KECAMATAN_GEOJSON?.features?.find((f: any) => {
      const fNama = (f.properties?.nama || '').toLowerCase().replace('kecamatan ', '').trim();
      const fKec = (f.properties?.kecamatan || '').toLowerCase().trim();
      return fNama === cleanKec || fKec === cleanKec;
    });

    // Kode kecamatan "35.24.XX" -> id = XX + 1 (Sukorame 01 -> ID 2, Brondong 07 -> ID 8, dsb)
    let kecId: number | null = null;
    if (feat?.properties?.id) {
      const parts = feat.properties.id.split('.');
      if (parts.length >= 3) {
        const kecNum = parseInt(parts[2], 10);
        if (!isNaN(kecNum)) {
          kecId = kecNum + 1;
        }
      }
    }

    if (!kecId) {
      setDesaOptions([]);
      return;
    }

    let isCancelled = false;
    setIsLoadingDesa(true);
    setDesaLoadError(false);

    apiService
      .getWilayah('desa', kecId)
      .then((res) => {
        if (!isCancelled) {
          if (Array.isArray(res) && res.length > 0) {
            setDesaOptions(res);
            setDesaLoadError(false);
          } else {
            const fallbackDesas = LAMONGAN_DESA_GEOJSON?.features
              ?.filter((f: any) => f.properties?.kecamatan_id === kecId)
              ?.map((f: any) => ({
                id: f.properties.id,
                kode_wilayah: f.properties.kode_wilayah,
                nama_wilayah: f.properties.nama_wilayah,
                level: 'desa' as const,
                parent_id: kecId!,
              })) || [];
            setDesaOptions(fallbackDesas);
            setDesaLoadError(false);
          }
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.warn('Backend API tidak merespons, memuat daftar desa dari dataset spasial lokal:', err);
          const fallbackDesas = LAMONGAN_DESA_GEOJSON?.features
            ?.filter((f: any) => f.properties?.kecamatan_id === kecId)
            ?.map((f: any) => ({
              id: f.properties.id,
              kode_wilayah: f.properties.kode_wilayah,
              nama_wilayah: f.properties.nama_wilayah,
              level: 'desa' as const,
              parent_id: kecId!,
            })) || [];
          if (fallbackDesas.length > 0) {
            setDesaOptions(fallbackDesas);
            setDesaLoadError(false);
          } else {
            setDesaLoadError(true);
            setDesaOptions([]);
          }
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingDesa(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedKecamatan, desaRetryCount]);

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<any | null>(null);
  const polygonsLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const legendRef = useRef<HTMLDivElement | null>(null);
  const skipNextCameraFitRef = useRef<boolean>(false);

  // Auto-hide Legenda popover saat klik di luar area legenda atau menekan tombol Escape
  useEffect(() => {
    if (!isLegendOpen) return;

    const handlePointerDownOutside = (event: MouseEvent | TouchEvent) => {
      if (legendRef.current && !legendRef.current.contains(event.target as Node)) {
        setIsLegendOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsLegendOpen(false);
      }
    };

    // Gunakan capture phase agar tidak terblokir oleh stopPropagation internal Leaflet
    document.addEventListener('pointerdown', handlePointerDownOutside, true);
    document.addEventListener('touchstart', handlePointerDownOutside, true);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside, true);
      document.removeEventListener('touchstart', handlePointerDownOutside, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLegendOpen]);

  // 1. Geolocation Watcher for Real-time GPS
  useEffect(() => {
    if ('geolocation' in navigator) {
      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            isLiveGps: true,
            address: `GPS Aktif (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          });
        },
        (err) => {
          console.info('GPS fallback mode active:', err.message);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
      );

      return () => {
        navigator.geolocation.clearWatch(watchId);
      };
    }
  }, []);

  // Projects with calculated real-time distances
  const enrichedProjects = useMemo(() => {
    return liveProjects.map((p) => {
      const dist = calculateDistanceKm(userLocation.lat, userLocation.lng, p.latitude, p.longitude);
      return {
        ...p,
        liveDistanceKm: dist,
        distanceStr: dist < 1 ? `${Math.max(50, Math.round(dist * 1000))} m` : `${dist.toFixed(1)} km`,
        milestones: generateProjectMilestones(p),
      };
    });
  }, [liveProjects, userLocation.lat, userLocation.lng]);

  // Filtered & sorted projects
  const filteredProjects = useMemo(() => {
    const filtered = enrichedProjects.filter((p) => {
      // Status filter
      if (selectedStatus !== 'all') {
        const rawStat = (p.status || '').toLowerCase().trim();
        const days = getDaysUntilStart(p.tanggal_mulai_rencana || p.tanggal_mulai);
        const isSch = rawStat === 'scheduled' || rawStat === 'akan_dimulai' || ((rawStat === 'planned' || rawStat === 'direncanakan' || rawStat === 'rencana') && days !== null && days <= 14 && days >= 0);
        const isPlan = rawStat === 'planned' || rawStat === 'direncanakan' || rawStat === 'rencana';

        if (selectedStatus === 'berjalan') {
          if (rawStat !== 'berjalan' && rawStat !== 'in_progress') return false;
        } else if (selectedStatus === 'selesai') {
          if (rawStat !== 'selesai' && rawStat !== 'completed') return false;
        } else if (selectedStatus === 'scheduled') {
          if (!isSch) return false;
        } else if (selectedStatus === 'planned') {
          if (!isPlan) return false;
        } else if (p.status !== selectedStatus) {
          return false;
        }
      }

      // Category filter
      if (selectedCategory !== 'all' && p.kategori !== selectedCategory) return false;

      // Hierarchical Kecamatan filter
      if (selectedKecamatan !== 'all') {
        const matchKec = (p.nama_wilayah || '').toLowerCase().includes(selectedKecamatan.toLowerCase().replace('kecamatan ', ''));
        if (!matchKec) return false;
      }

      // Hierarchical Desa filter (Strict relational ID comparison & name fallback)
      if (selectedDesaId !== 'all') {
        const sDesaId = Number(selectedDesaId);
        const matchId = p.desa_id !== undefined && p.desa_id !== null && p.desa_id === sDesaId;
        const selDesaObj = desaOptions.find((d) => d.id === sDesaId);
        const cleanDesaName = selDesaObj ? selDesaObj.nama_wilayah.toLowerCase().replace(/^(desa|kelurahan)\s+/i, '').trim() : '';
        const matchName = Boolean(cleanDesaName && p.nama_desa && p.nama_desa.toLowerCase().includes(cleanDesaName));
        if (!matchId && !matchName) return false;
      }

      // Budget Range filter (Dynamic interactive dual-range in Rupiah)
      const isBudgetFiltered = budgetMin > MIN_BUDGET_LIMIT || budgetMax < MAX_BUDGET_LIMIT;
      if (isBudgetFiltered) {
        const minRupiah = budgetMin * 1_000_000_000;
        const maxRupiah = budgetMax >= MAX_BUDGET_LIMIT ? Infinity : budgetMax * 1_000_000_000;
        if (p.anggaran < minRupiah || p.anggaran > maxRupiah) return false;
      }

      // Search Query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = p.nama_proyek.toLowerCase().includes(q);
        const matchDesc = p.deskripsi.toLowerCase().includes(q);
        const matchLoc = (p.nama_wilayah || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc && !matchLoc) return false;
      }
      return true;
    });

    if (sortBy === 'progres_desc') {
      return [...filtered].sort((a, b) => (Number(b.progres_persen) || 0) - (Number(a.progres_persen) || 0));
    }
    if (sortBy === 'progres_asc') {
      return [...filtered].sort((a, b) => (Number(a.progres_persen) || 0) - (Number(b.progres_persen) || 0));
    }
    if (sortBy === 'anggaran_desc') {
      return [...filtered].sort((a, b) => (Number(b.anggaran) || 0) - (Number(a.anggaran) || 0));
    }
    if (sortBy === 'anggaran_asc') {
      return [...filtered].sort((a, b) => (Number(a.anggaran) || 0) - (Number(b.anggaran) || 0));
    }
    if (sortBy === 'nama_asc') {
      return [...filtered].sort((a, b) => (a.nama_proyek || '').localeCompare(b.nama_proyek || '', 'id'));
    }
    return filtered;
  }, [enrichedProjects, selectedStatus, selectedCategory, selectedKecamatan, selectedDesaId, desaOptions, budgetMin, budgetMax, searchQuery, sortBy]);

  const selectedDesaObj = useMemo(() => {
    if (selectedDesaId === 'all') return null;
    return desaOptions.find((d) => String(d.id) === String(selectedDesaId)) || null;
  }, [selectedDesaId, desaOptions]);

  const selectedDesaFeat = useMemo(() => {
    if (selectedDesaId === 'all') return null;
    return (
      LAMONGAN_DESA_GEOJSON?.features?.find(
        (f: any) => String(f.id) === String(selectedDesaId) || String(f.properties?.id) === String(selectedDesaId)
      ) || null
    );
  }, [selectedDesaId]);

  // Selected project object (prioritas proyek yang di-klik user, fallback ke proyek terdekat dari user)
  const currentProject = useMemo(() => {
    if (selectedProjectId) {
      const found = enrichedProjects.find((p) => p.id === selectedProjectId);
      if (found) return found;
    }
    if (enrichedProjects.length > 0) {
      const sortedByProximity = [...enrichedProjects].sort(
        (a, b) => (a.liveDistanceKm ?? 999) - (b.liveDistanceKm ?? 999)
      );
      return sortedByProximity[0] || enrichedProjects[0];
    }
    return enrichedProjects[0];
  }, [selectedProjectId, enrichedProjects]);

  // Nearby projects calculated by spatial distance (Haversine) from currentProject
  const nearbyProjects = useMemo(() => {
    if (!currentProject) return [];

    const candidates = enrichedProjects
      .filter((p) => p.id !== currentProject.id)
      .map((p) => {
        const distFromCurrent = calculateDistanceKm(
          currentProject.latitude,
          currentProject.longitude,
          p.latitude,
          p.longitude
        );
        return {
          ...p,
          distFromCurrent,
          distFromCurrentStr:
            distFromCurrent < 1
              ? `${Math.round(distFromCurrent * 1000)} m`
              : `${distFromCurrent} km`,
        };
      })
      .sort((a, b) => a.distFromCurrent - b.distFromCurrent);

    // Filter projects within reasonable proximity radius of the current project (max 25 km)
    // Adjacent districts in Lamongan are within 10-25 km
    const withinRadius = candidates.filter((p) => p.distFromCurrent <= 25);
    return withinRadius.slice(0, 5);
  }, [enrichedProjects, currentProject]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== 'all') count++;
    if (selectedStatus !== 'all') count++;
    if (selectedKecamatan !== 'all') count++;
    if (selectedDesaId !== 'all') count++;
    if (budgetMin > MIN_BUDGET_LIMIT || budgetMax < MAX_BUDGET_LIMIT) count++;
    if (searchQuery.trim()) count++;
    if (sortBy !== 'default') count++;
    return count;
  }, [selectedCategory, selectedStatus, selectedKecamatan, selectedDesaId, budgetMin, budgetMax, searchQuery, sortBy]);

  const handleToggleFollow = async (id: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!currentUser) {
      onOpenAuth('login');
      return;
    }
    if (isTogglingFollow) return;
    const isCurrentlyFollowed = subscribedIds.includes(id);
    setIsTogglingFollow(true);
    try {
      if (isCurrentlyFollowed) {
        await apiService.unsubscribeProject(id);
        setSubscribedIds((prev) => prev.filter((item) => item !== id));
      } else {
        await apiService.subscribeProject(id);
        setSubscribedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      }
    } catch {
      // Abaikan jika gagal jaringan; status tetap konsisten dengan server
    } finally {
      setIsTogglingFollow(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth('login');
      return;
    }
    const content = reportDesc.trim();
    if (content.length < 10) {
      alert('Isi laporan minimal harus terdiri dari 10 karakter.');
      return;
    }

    try {
      const fullText = reportTitle.trim() ? `${reportTitle.trim()}: ${content}` : content;
      await apiService.submitLaporan(
        currentProject.id,
        { isi_laporan: fullText },
        {
          nama_proyek: currentProject.nama_proyek,
          nama_pelapor: currentUser?.nama || 'Warga Masyarakat',
          email_pelapor: currentUser?.email || 'warga@civictrack.id',
          judul: reportTitle.trim() || 'Aduan Warga',
          kategori_aduan:
            reportCategory === 'keterlambatan'
              ? 'Keterlambatan Pengerjaan Fisik'
              : reportCategory === 'kerusakan'
                ? 'Jalan Rusak / Kualitas Aspal Buruk'
                : reportCategory === 'lalu_lintas'
                  ? 'Kemacetan / Pengalihan Rute Terganggu'
                  : 'Debu & Dampak Lingkungan Warga',
          user_id: currentUser?.id,
        }
      );

      setReportSent(true);
      setTimeout(() => {
        setReportSent(false);
        setReportTitle('');
        setReportDesc('');
      }, 4000);
    } catch (err: any) {
      alert(err.message || 'Gagal mengirimkan laporan pengaduan.');
    }
  };

  // 3. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Inisialisasi Peta Leaflet dengan Pembatasan Wilayah Kabupaten Lamongan
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const responsiveMinZoom = isMobile ? 8 : 9;

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      minZoom: responsiveMinZoom,
      doubleClickZoom: false, // Nonaktifkan default Leaflet zoom-in agar double-click berfungsi sebagai zoom-out
      zoomSnap: 0.25, // Level zoom pecahan agar penyesuaian kamera halus & proporsional
      zoomDelta: 1, // Tombol +/- dan double-click zoom out tetap melangkah 1 level normal
    });

    // Inisialisasi awal: langsung sesuaikan batas pandang ke seluruh 27 kecamatan Lamongan
    map.fitBounds(ALL_LAMONGAN_BOUNDS, {
      padding: isMobile ? [15, 15] : [30, 30],
      maxZoom: 12,
    });

    // OpenStreetMap HOT tiles
    const standardTile = L.tileLayer(
      'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
      {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
        subdomains: 'abc',
      }
    ).addTo(map);

    tileLayerRef.current = standardTile;

    // Layer group for GeoJSON administrative boundary polygons
    const polygonsGroup = L.layerGroup().addTo(map);
    polygonsLayerRef.current = polygonsGroup;

    // Marker Cluster Group for project markers with custom bubble counter
    const clusterGroup = (L as any).markerClusterGroup({
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      spiderfyOnMaxZoom: true,
      removeOutsideVisibleBounds: true,
      maxClusterRadius: 42,
      iconCreateFunction: (cluster: any) => {
        const count = cluster.getChildCount();
        return L.divIcon({
          html: `
            <div class="relative flex items-center justify-center cursor-pointer group">
              <span class="absolute -inset-1.5 rounded-2xl bg-blue-500/25 animate-ping"></span>
              <div class="relative w-10 h-10 rounded-2xl bg-[#0B2540] border-2 border-white shadow-xl flex flex-col items-center justify-center text-white transition-all group-hover:scale-105 group-hover:bg-[#1E40AF]">
                <span class="text-xs font-black leading-none">${count}</span>
                <span class="text-[7.5px] font-extrabold text-blue-300 uppercase leading-none mt-0.5">Proyek</span>
              </div>
            </div>
          `,
          className: 'custom-cluster-marker',
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        });
      },
    });
    map.addLayer(clusterGroup);
    markersLayerRef.current = clusterGroup;

    // Automatically reset selections when clicking on empty map area outside districts without zooming out
    map.on('click', () => {
      skipNextCameraFitRef.current = true;
      setSelectedKecamatan('all');
      setSelectedDesaId('all');
    });

    // Double-click on map to zoom out (mundur 1 level per double-click)
    map.on('dblclick', (e: any) => {
      if (e && e.originalEvent) {
        L.DomEvent.stopPropagation(e);
      }
      map.zoomOut();
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 3a. Responsive Single Camera Controller (Single Source of Truth)
  // Dynamically offsets camera padding so that the selected district is always
  // centered in the visible map area (never obscured by left filter or right detail drawers).
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (skipNextCameraFitRef.current) {
      skipNextCameraFitRef.current = false;
      return;
    }

    map.invalidateSize();

    const screenW = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const isMobile = screenW < 768;

    // Calculate dynamic padding based on sidebar and drawer states
    const isLeftSidebarVisible = !isSidebarCollapsed;
    const isRightDetailVisible = isDetailPanelOpen;

    let leftPad = 40;
    if (isLeftSidebarVisible) {
      if (isMobile) {
        leftPad = 20;
      } else {
        // sm = 390px, xl = 420px + margin
        const sidebarWidth = screenW >= 1280 ? 420 : 390;
        leftPad = sidebarWidth + 45;
      }
    }

    let rightPad = 70; // Clearance for right floating controls
    if (isRightDetailVisible && !isMobile) {
      const detailWidth = screenW >= 1280 ? 540 : 480;
      rightPad = detailWidth + 45;
    }

    const topPad = 80;
    const bottomPad = 50;

    if (selectedKecamatan === 'all') {
      // Smoothly fit the overall bounding box of all 27 Lamongan districts
      map.fitBounds(ALL_LAMONGAN_BOUNDS, {
        paddingTopLeft: [leftPad, topPad],
        paddingBottomRight: [rightPad, bottomPad],
        maxZoom: 11.5,
        animate: true,
        duration: 0.85,
      });
    } else if (selectedDesaId !== 'all') {
      // Find selected desa feature in GeoJSON
      const desaFeat = LAMONGAN_DESA_GEOJSON?.features?.find(
        (f: any) => String(f.id) === String(selectedDesaId) || String(f.properties?.id) === String(selectedDesaId)
      );
      if (desaFeat) {
        const bounds = desaFeat.properties?.bounds || (L.geoJSON ? L.geoJSON(desaFeat).getBounds() : null);
        if (bounds) {
          // Soft and graceful flyToBounds for selected desa
          map.flyToBounds(bounds, {
            paddingTopLeft: [leftPad, topPad],
            paddingBottomRight: [rightPad, bottomPad],
            maxZoom: isMobile ? 12.8 : 13.2,
            duration: 1.4,
            easeLinearity: 0.25,
          });
        }
      }
    } else {
      // Find selected district feature in GeoJSON
      const cleanKec = selectedKecamatan.trim().toLowerCase();
      const feat = LAMONGAN_KECAMATAN_GEOJSON?.features?.find(
        (f: any) =>
          (f.properties?.nama || '').toLowerCase() === cleanKec ||
          (f.properties?.kecamatan || '').toLowerCase() === cleanKec.replace('kecamatan ', '')
      );
      if (feat) {
        const bounds = feat.properties?.bounds || (L.geoJSON ? L.geoJSON(feat).getBounds() : null);
        if (bounds) {
          // Soft, gentle overview of the kecamatan - not abruptly deep
          map.flyToBounds(bounds, {
            paddingTopLeft: [leftPad, topPad],
            paddingBottomRight: [rightPad, bottomPad],
            maxZoom: isMobile ? 11.8 : 12.2,
            duration: 1.4,
            easeLinearity: 0.25,
          });
        }
      }
    }
  }, [selectedKecamatan, selectedDesaId, isSidebarCollapsed, isDetailPanelOpen]);

  // Window resize observer to ensure Leaflet recalculates dimensions
  useEffect(() => {
    const handleResize = () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 3b. Render Google Maps-style Administrative GeoJSON Boundaries for all 27 Districts
  useEffect(() => {
    const map = mapInstanceRef.current;
    const polyGroup = polygonsLayerRef.current;
    if (!map || !polyGroup) return;

    polyGroup.clearLayers();

    if (!showBoundaryPolygons) return;

    const geoLayer = L.geoJSON(LAMONGAN_KECAMATAN_GEOJSON as any, {
      style: (feature: any) => {
        const isSelected = selectedKecamatan === feature.properties.nama;
        const isAnySelected = selectedKecamatan !== 'all';

        if (isSelected) {
          // If a desa is selected, parent district provides outer context boundary
          if (selectedDesaId !== 'all') {
            return {
              color: '#184C78',
              weight: 2.2,
              opacity: 0.85,
              fillColor: '#184C78',
              fillOpacity: 0.05,
              dashArray: '5, 5',
            };
          }
          // Highlighted district style when no specific desa is selected
          return {
            color: '#184C78',
            weight: 2.8,
            opacity: 0.95,
            fillColor: '#184C78',
            fillOpacity: 0.18,
            dashArray: undefined,
          };
        } else if (isAnySelected) {
          // When a specific kecamatan is selected, others are muted
          return {
            color: '#94A3B8',
            weight: 1,
            opacity: 0.35,
            fillColor: '#94A3B8',
            fillOpacity: 0.02,
            dashArray: '4, 4',
          };
        } else {
          // Mode "Semua Kecamatan": Peningkatan kontras sesuai usulan (weight 1.8, opacity 0.75, color #0369A1)
          return {
            color: '#0369A1',
            weight: 1.8,
            opacity: 0.75,
            fillColor: '#38BDF8',
            fillOpacity: 0.08,
            dashArray: undefined,
          };
        }
      },
      onEachFeature: (feature: any, layer: any) => {
        const props = feature.properties;
        const isSelected = selectedKecamatan === props.nama;

        // Sleek Google Maps style district tooltip
        layer.bindTooltip(
          `<div class="p-2.5 font-heading text-xs min-w-[160px] bg-white rounded-xl shadow-lg border border-slate-100">
            <div class="flex items-center gap-1.5 pb-1.5 mb-1.5 border-b border-slate-100">
              <span class="w-2.5 h-2.5 rounded-full ${isSelected ? 'bg-blue-600' : 'bg-[#0369A1]'}"></span>
              <strong class="text-[#0B2540] font-bold text-xs">${props.nama}</strong>
            </div>
            <div class="space-y-1 text-[11px] text-slate-600">
              <div class="flex justify-between">
                <span>Total Proyek:</span>
                <b class="text-slate-900 font-bold">${props.totalProyek} Proyek</b>
              </div>
              <div class="flex justify-between">
                <span>Alokasi APBD:</span>
                <b class="text-[#0369A1] font-bold">Rp ${(props.anggaranTotal / 1000000000).toFixed(1)} M</b>
              </div>
            </div>
            <div class="mt-1.5 pt-1 border-t border-slate-100 text-[10px] text-blue-600 font-medium">
              👉 Klik untuk fokus kecamatan ini
            </div>
          </div>`,
          { sticky: true, direction: 'top', opacity: 0.98 }
        );

        // Hover & click interaction
        layer.on({
          mouseover: (e: any) => {
            if (selectedKecamatan !== props.nama) {
              const l = e.target;
              l.setStyle({
                weight: 2.4,
                color: '#2563EB',
                fillColor: '#60A5FA',
                fillOpacity: 0.18,
              });
              if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
                l.bringToFront();
              }
            }
          },
          mouseout: (e: any) => {
            if (selectedKecamatan !== props.nama) {
              geoLayer.resetStyle(e.target);
            }
          },
          click: (e: any) => {
            if (e && e.originalEvent) {
              L.DomEvent.stopPropagation(e);
            }
            if (selectedKecamatan === props.nama) {
              if (selectedDesaId !== 'all') {
                setSelectedDesaId('all');
              } else {
                skipNextCameraFitRef.current = true;
                setSelectedKecamatan('all');
              }
            } else {
              if (selectedKecamatan !== 'all') {
                // Clicking outside the currently selected kecamatan resets back to all districts without zooming out
                skipNextCameraFitRef.current = true;
                setSelectedKecamatan('all');
                setSelectedDesaId('all');
              } else {
                setSelectedKecamatan(props.nama);
                setSelectedDesaId('all');
              }
            }
          },
          dblclick: (e: any) => {
            if (e && e.originalEvent) {
              L.DomEvent.stopPropagation(e);
            }
            map.zoomOut();
          },
        });
      },
    });

    polyGroup.addLayer(geoLayer);

    // 3c. Render Dedicated Desa Polygons inside Selected Kecamatan
    if (selectedKecamatan !== 'all') {
      const cleanKec = selectedKecamatan.trim().toLowerCase().replace('kecamatan ', '');
      const desasOfKec = (LAMONGAN_DESA_GEOJSON?.features || []).filter((f: any) => {
        const kNama = (f.properties?.kecamatan_nama || '').toLowerCase().replace('kecamatan ', '').trim();
        return kNama === cleanKec;
      });

      if (desasOfKec.length > 0) {
        let selectedDesaLayerInstance: any = null;

        const desaGeoLayer = L.geoJSON(desasOfKec as any, {
          style: (feature: any) => {
            const fProps = feature.properties;
            const isDesaSelected =
              selectedDesaId !== 'all' &&
              (String(feature.id) === String(selectedDesaId) || String(fProps.id) === String(selectedDesaId));

            if (isDesaSelected) {
              // Highlighted Desa Polygon (indigo theme with high prominence)
              return {
                color: '#4F46E5',
                weight: 3.5,
                opacity: 1,
                fillColor: '#6366F1',
                fillOpacity: 0.38,
                dashArray: undefined,
              };
            } else if (selectedDesaId !== 'all') {
              // Neighbor desas in same kecamatan when one is selected
              return {
                color: '#60A5FA',
                weight: 1.2,
                opacity: 0.65,
                fillColor: '#93C5FD',
                fillOpacity: 0.04,
                dashArray: '3, 3',
              };
            } else {
              // Subdivided desas when only kecamatan is selected
              return {
                color: '#93C5FD',
                weight: 1,
                opacity: 0.45,
                fillColor: '#BFDBFE',
                fillOpacity: 0.03,
                dashArray: '2, 3',
              };
            }
          },
          onEachFeature: (feature: any, layer: any) => {
            const fProps = feature.properties;
            const isDesaSelected =
              selectedDesaId !== 'all' &&
              (String(feature.id) === String(selectedDesaId) || String(fProps.id) === String(selectedDesaId));

            if (isDesaSelected) {
              selectedDesaLayerInstance = layer;
              layer.on({
                click: (e: any) => {
                  if (e && e.originalEvent) {
                    L.DomEvent.stopPropagation(e);
                  }
                  // Clicking the selected desa resets back to kecamatan level
                  setSelectedDesaId('all');
                },
                dblclick: (e: any) => {
                  if (e && e.originalEvent) {
                    L.DomEvent.stopPropagation(e);
                  }
                  map.zoomOut();
                },
              });
              layer.bindTooltip(
                `<div class="p-2.5 font-heading text-xs min-w-[170px] bg-white rounded-xl shadow-xl border-2 border-indigo-400">
                  <div class="flex items-center gap-1.5 pb-1.5 mb-1.5 border-b border-indigo-50">
                    <span class="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-pulse"></span>
                    <strong class="text-[#0B2540] font-bold text-xs">${fProps.nama_wilayah}</strong>
                    <span class="ml-auto px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-indigo-100 text-indigo-700">Terpilih</span>
                  </div>
                  <div class="space-y-1 text-[11px] text-slate-600">
                    <div class="flex justify-between">
                      <span>Kecamatan:</span>
                      <b class="text-slate-800">${fProps.kecamatan_nama}</b>
                    </div>
                    <div class="flex justify-between">
                      <span>Kode Wilayah:</span>
                      <span class="font-mono text-[10px] text-slate-500">${fProps.kode_wilayah}</span>
                    </div>
                  </div>
                </div>`,
                { sticky: true, direction: 'top', opacity: 0.98 }
              );
            } else {
              layer.bindTooltip(
                `<div class="p-2 font-heading text-xs bg-white rounded-xl shadow-md border border-slate-100">
                  <strong class="text-slate-800 font-bold">${fProps.nama_wilayah}</strong>
                  <div class="text-[10px] text-blue-600 mt-0.5 font-medium">👉 Klik untuk pilih desa ini</div>
                </div>`,
                { sticky: true, direction: 'top', opacity: 0.95 }
              );

              layer.on({
                mouseover: (e: any) => {
                  const l = e.target;
                  l.setStyle({
                    weight: 2.2,
                    color: '#4F46E5',
                    fillColor: '#818CF8',
                    fillOpacity: 0.22,
                  });
                  if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
                    l.bringToFront();
                  }
                },
                mouseout: (e: any) => {
                  desaGeoLayer.resetStyle(e.target);
                },
                click: (e: any) => {
                  if (e && e.originalEvent) {
                    L.DomEvent.stopPropagation(e);
                  }
                  setSelectedDesaId(String(fProps.id));
                },
                dblclick: (e: any) => {
                  if (e && e.originalEvent) {
                    L.DomEvent.stopPropagation(e);
                  }
                  map.zoomOut();
                },
              });
            }
          },
        });

        polyGroup.addLayer(desaGeoLayer);
        if (selectedDesaLayerInstance && !L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
          selectedDesaLayerInstance.bringToFront();
        }
      }
    }

    return () => {
      polyGroup.clearLayers();
    };
  }, [showBoundaryPolygons, selectedKecamatan, selectedDesaId]);

  // 4. Update Tile Layer on toggle (Standard vs Satellite)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    if (activeLayer === 'satellite') {
      tileLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Esri &copy; Maxar, Earthstar Geographics',
          maxZoom: 18,
        }
      ).addTo(map);
    } else {
      tileLayerRef.current = L.tileLayer(
        'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
        {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19,
          subdomains: 'abc',
        }
      ).addTo(map);
    }
  }, [activeLayer]);

  // 5. Update User Live GPS Marker on Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      map.removeLayer(userMarkerRef.current);
    }

    const userHtml = `
      <div class="relative flex items-center justify-center w-10 h-10 pointer-events-none">
        <span class="absolute w-10 h-10 bg-blue-500/35 rounded-full animate-ping"></span>
        <span class="absolute w-6 h-6 bg-blue-400/40 rounded-full animate-pulse"></span>
        <span class="relative w-4 h-4 bg-[#2563EB] border-2 border-white rounded-full shadow-lg"></span>
      </div>
    `;

    const userIcon = L.divIcon({
      className: 'user-gps-div-icon',
      html: userHtml,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });

    const marker = L.marker([userLocation.lat, userLocation.lng], {
      icon: userIcon,
      zIndexOffset: 1000,
    }).addTo(map);

    marker.bindTooltip(
      `<div class="text-xs font-bold text-[#184C78] flex items-center gap-1">
        <span class="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
        ${userLocation.isLiveGps ? 'Posisi GPS Anda (Live)' : 'Lokasi Anda (Simulasi)'}
      </div>`,
      { permanent: false, direction: 'top', offset: [0, -18] }
    );

    userMarkerRef.current = marker;
  }, [userLocation]);

  // Center to selected project when changed
  const handleSelectPin = useCallback((id: number) => {
    setSelectedProjectId(id);
    setIsDetailPanelOpen(true);
    setDetailTab('ringkasan');

    // On mobile / small screens (< 1024px), collapse filter sheet & reset detail to half snap
    const mobile = isMobileViewport || (typeof window !== 'undefined' && window.innerWidth < 1024);
    if (mobile) {
      setIsSidebarCollapsed(true);
      setDetailSheetSnap('half');
      setIsMobileMoreControlsOpen(false);
    }

    const proj = enrichedProjects.find((p) => p.id === id);
    const map = mapInstanceRef.current;
    if (proj && map && typeof map.flyTo === 'function') {
      const targetZoom = 13.8;
      // Pada mobile, hitung titik tengah baru agar marker tetap di atas bottom sheet (1x flyTo, tanpa panBy)
      if (mobile && typeof map.project === 'function' && typeof map.unproject === 'function') {
        const sheetOffsetPx = Math.round((window.innerHeight || 700) * 0.27);
        const projected = map.project([proj.latitude, proj.longitude], targetZoom);
        const shifted = L.point(projected.x, projected.y + sheetOffsetPx);
        const centerLatLng = map.unproject(shifted, targetZoom);
        map.flyTo(centerLatLng, targetZoom, {
          animate: true,
          duration: 0.9,
          easeLinearity: 0.25,
        });
      } else {
        map.flyTo([proj.latitude, proj.longitude], targetZoom, {
          animate: true,
          duration: 1.3,
          easeLinearity: 0.25,
        });
      }
    }
  }, [enrichedProjects, isMobileViewport]);

  // Synchronize initial project selection when navigated from external modal/dashboard
  useEffect(() => {
    if (initialProjectId && enrichedProjects.some((p) => p.id === initialProjectId)) {
      handleSelectPin(initialProjectId);
    }
  }, [initialProjectId, enrichedProjects, handleSelectPin]);

  // Open / expand search & filter panel
  const handleOpenSearchPanel = useCallback(() => {
    setIsSidebarCollapsed(false);
    // On mobile / small screens (< 1024px), close detail drawer to prevent overlapping
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsDetailPanelOpen(false);
    }
  }, []);

  // 6. Update Project Markers into Marker Cluster (Langkah 2 & Langkah 3)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersLayerRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();

    filteredProjects.forEach((proj) => {
      const isSelected = proj.id === selectedProjectId && isDetailPanelOpen;
      const rawStatus = (proj.status || '').toLowerCase().trim();
      const daysUntil = getDaysUntilStart(proj.tanggal_mulai_rencana || proj.tanggal_mulai);

      const isExplicitScheduled = rawStatus === 'scheduled' || rawStatus === 'akan_dimulai';
      const isExplicitPlanned = rawStatus === 'planned' || rawStatus === 'direncanakan' || rawStatus === 'rencana';
      const isWithinScheduledWindow = daysUntil !== null && daysUntil <= 14 && daysUntil >= 0;

      const isScheduled = isExplicitScheduled || (isExplicitPlanned && isWithinScheduledWindow);
      const isPlanned = isExplicitPlanned && !isScheduled;

      let markerBg = '';
      let markerBorder = '';
      let iconSvg = '';
      let cornerBadgeHtml = '';
      let selectedTopBubbleHtml = '';
      let tooltipStatusHtml = '';
      let tooltipCategoryTag = '';

      if (isPlanned) {
        // Status planned -> marker biru, ikon kalender, style dashed/transparan
        markerBg = 'rgba(37, 99, 235, 0.88)';
        markerBorder = 'border-2 border-dashed border-white';
        iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
        cornerBadgeHtml = `
          <div class="absolute -top-2.5 -right-3 bg-blue-50 text-blue-700 text-[8.5px] font-black px-1.5 py-0.5 rounded-full shadow-sm border border-blue-300 flex items-center gap-0.5 leading-none">
            <span class="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
            <span>Rencana</span>
          </div>
        `;
        selectedTopBubbleHtml = `
          <span class="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
          <span>📅 Direncanakan • ${proj.nama_wilayah?.split(',')[0] || 'Proyek'}</span>
        `;
        tooltipCategoryTag = `
          <span class="w-2 h-2 rounded-full bg-blue-600"></span>
          <span class="text-[9.5px] font-extrabold uppercase text-blue-600">Direncanakan</span>
        `;
        tooltipStatusHtml = `
          <span>Status: <b class="font-extrabold text-blue-600">Kontrak LPSE Terbit</b></span>
          <span class="text-blue-600 font-bold">Rp ${(proj.anggaran / 1000000000).toFixed(1)} M</span>
        `;
      } else if (isScheduled) {
        // Status scheduled -> marker ungu, ikon lonceng, badge "Dimulai dalam X hari"
        const daysLeftCount = daysUntil !== null && daysUntil >= 0 ? daysUntil : 0;
        markerBg = '#7C3AED';
        markerBorder = 'border-2 border-white shadow-purple-500/40';
        iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
        cornerBadgeHtml = `
          <div class="absolute -top-2.5 -right-4.5 bg-purple-50 text-purple-700 text-[8px] font-black px-1.5 py-0.5 rounded-full shadow-md border border-purple-300 flex items-center gap-0.5 leading-none whitespace-nowrap">
            <span class="w-1.5 h-1.5 rounded-full bg-purple-500 animate-ping shrink-0"></span>
            <span>Dimulai ${daysLeftCount} hr</span>
          </div>
        `;
        selectedTopBubbleHtml = `
          <span class="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping"></span>
          <span>🔔 Dimulai dalam ${daysLeftCount} hari • ${proj.nama_wilayah?.split(',')[0] || 'Proyek'}</span>
        `;
        tooltipCategoryTag = `
          <span class="w-2 h-2 rounded-full bg-purple-600"></span>
          <span class="text-[9.5px] font-extrabold uppercase text-purple-700">Akan Dimulai</span>
        `;
        tooltipStatusHtml = `
          <span>Status: <b class="font-extrabold text-purple-700">Dimulai dalam ${daysLeftCount} hari</b></span>
          <span class="text-blue-600 font-bold">Rp ${(proj.anggaran / 1000000000).toFixed(1)} M</span>
        `;
      } else {
        // Existing statuses (in_progress, completed, suspended)
        const theme = getCategoryTheme(proj.kategori);
        const prog = getProgressBadge(proj.progres_persen);
        markerBg = theme.hex;
        markerBorder = 'border-2 border-white';
        iconSvg = getCategoryIconSvg(proj.kategori);
        cornerBadgeHtml = `
          <div class="absolute -top-2.5 -right-3 ${prog.badgeBg} ${prog.textColor} text-[9px] font-black px-1.5 py-0.5 rounded-full shadow-sm border ${prog.borderColor} flex items-center gap-0.5 leading-none">
            <span class="w-1.5 h-1.5 rounded-full ${prog.indicatorDot} shrink-0"></span>
            <span>${proj.progres_persen}%</span>
          </div>
        `;
        selectedTopBubbleHtml = `
          <span class="w-1.5 h-1.5 rounded-full ${prog.indicatorDot}"></span>
          <span>${proj.progres_persen}% • ${proj.nama_wilayah?.split(',')[0] || 'Proyek'}</span>
        `;
        tooltipCategoryTag = `
          <span class="w-2 h-2 rounded-full" style="background-color: ${theme.hex}"></span>
          <span class="text-[9.5px] font-extrabold uppercase text-slate-500">${theme.label}</span>
        `;
        tooltipStatusHtml = `
          <span>Progres: <b class="font-extrabold ${prog.textColor}">${proj.progres_persen}%</b></span>
          <span class="text-blue-600 font-bold">Rp ${(proj.anggaran / 1000000000).toFixed(1)} M</span>
        `;
      }

      const markerHtml = isSelected
        ? `
          <div class="relative flex flex-col items-center justify-center transition-all scale-110 cursor-pointer group">
            <span class="absolute -inset-2.5 rounded-2xl ${isPlanned ? 'bg-blue-500/35' : isScheduled ? 'bg-purple-500/40' : 'bg-blue-500/35'} animate-ping"></span>
            <div class="relative w-11 h-11 rounded-2xl shadow-2xl flex items-center justify-center text-white ${markerBorder} transition-transform" style="background-color: ${markerBg}">
              ${iconSvg}
            </div>
            <div class="w-2.5 h-2.5 rotate-45 -mt-1 shadow-sm border-r border-b border-white" style="background-color: ${markerBg}"></div>
            <div class="absolute -top-7.5 bg-slate-900/95 backdrop-blur-sm text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-xl whitespace-nowrap pointer-events-none flex items-center gap-1.5 border border-white/20">
              ${selectedTopBubbleHtml}
            </div>
          </div>
        `
        : `
          <div class="relative flex flex-col items-center justify-center transition-all hover:scale-115 cursor-pointer group">
            <div class="w-9 h-9 rounded-xl shadow-lg flex items-center justify-center text-white ${markerBorder} transition-all group-hover:brightness-110" style="background-color: ${markerBg}">
              ${iconSvg}
            </div>
            <div class="w-2.5 h-2.5 rotate-45 -mt-1 shadow-xs border-r border-b border-white transition-all group-hover:brightness-110" style="background-color: ${markerBg}"></div>
            ${cornerBadgeHtml}
          </div>
        `;

      const customIcon = L.divIcon({
        className: 'project-leaflet-marker',
        html: markerHtml,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const marker = L.marker([proj.latitude, proj.longitude], {
        icon: customIcon,
      });

      // Sleek interactive tooltip for project details
      const effCode = getProjectEffectiveCode(proj);
      marker.bindTooltip(
        `<div class="p-2.5 font-heading text-xs min-w-[185px] bg-white rounded-xl shadow-md border border-slate-100">
          <div class="flex items-center justify-between gap-1 pb-1 mb-1 border-b border-slate-100">
            <div class="flex items-center gap-1">
              ${tooltipCategoryTag}
            </div>
            <span class="font-mono text-[9px] font-bold text-[#184C78] bg-[#EBF4FB] px-1.5 py-0.2 rounded border border-[#c5def2]">
              ${effCode}
            </span>
          </div>
          <strong class="text-slate-900 font-bold text-xs block leading-snug mb-1">${proj.nama_proyek}</strong>
          <div class="flex justify-between items-center text-[10px] text-slate-600 pt-0.5">
            ${tooltipStatusHtml}
          </div>
        </div>`,
        { direction: 'top', offset: [0, -22], opacity: 0.98 }
      );

      marker.on('click', (e: any) => {
        if (e && e.originalEvent) {
          L.DomEvent.stopPropagation(e);
        }
        handleSelectPin(proj.id);
      });

      marker.on('dblclick', (e: any) => {
        if (e && e.originalEvent) {
          L.DomEvent.stopPropagation(e);
        }
      });

      markersGroup.addLayer(marker);
    });
  }, [filteredProjects, selectedProjectId, isDetailPanelOpen, handleSelectPin]);

  // Fit map view to cover all 27 Kecamatan in Kabupaten Lamongan (Smooth flyToBounds via single camera effect)
  const handleFitAllLamongan = () => {
    setSelectedKecamatan('all');
    setSelectedDesaId('all');
  };

  const handleCenterUserLocation = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([userLocation.lat, userLocation.lng], 16, {
        animate: true,
        duration: 1,
      });
    }
  };

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#F8FAFC] flex flex-col font-sans text-[#212529] select-none overflow-hidden">
      {/* ── TOP NAV HEADER ── */}
      <header className="h-14 bg-white/95 backdrop-blur-md border-b border-[#DCE4EC] px-4 sm:px-6 flex items-center justify-between shrink-0 z-30 shadow-xs">
        {/* Left: Brand & Back (when guest from landing page) */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {!currentUser && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="p-2 rounded-full text-[#525C6D] hover:text-[#184C78] hover:bg-[#EEF2F8] transition-colors cursor-pointer"
              title="Kembali ke Beranda"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="flex items-center gap-2">
            <CivicTrackLogo size="sm" subtitle="Peta Spasial Proyek" />
          </div>
        </div>

        {/* Right: AI Route & User */}
        <div className="flex items-center gap-2.5">
          {/* Rute Alternatif AI Button (khusus warga & publik, bukan admin pemerintah) */}
          {!userIsGov && (
            <button
              onClick={() => onOpenAIRoute(currentProject?.nama_proyek || 'Pelebaran Jalan Veteran - Lamongan', currentProject)}
              className="px-3 py-1.5 bg-gradient-to-r from-[#6D28D9] to-[#184C78] hover:from-[#5B21B6] hover:to-[#0f3252] text-white text-xs font-bold rounded-xl shadow-xs hover:shadow-sm flex items-center gap-1.5 transition-all cursor-pointer hover:scale-102"
              title="Buka Navigasi Rute Alternatif AI"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Rute Alternatif AI</span>
              <span className="sm:hidden">Rute AI</span>
            </button>
          )}

          {currentUser ? (
            <div className="flex items-center gap-2">
              {onOpenDashboard && (
                <button
                  onClick={onOpenDashboard}
                  className="px-3 py-1.5 bg-[#EBF4FB] hover:bg-[#d8eaf7] text-[#184C78] border border-[#c5def2] text-xs font-bold rounded-lg transition-colors cursor-pointer hidden sm:flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2980B9]" />
                  <span>Dashboard Saya</span>
                </button>
              )}
              <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-full text-xs font-semibold text-[#184C78]">
                <User className="w-3.5 h-3.5 text-slate-500" />
                <span className="max-w-[100px] truncate">{currentUser.nama}</span>
              </div>
            </div>
          ) : (
            <button
              onClick={() => onOpenAuth('login')}
              className="px-3.5 py-1.5 bg-[#184C78] hover:bg-[#0f3252] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              Masuk Akun
            </button>
          )}
        </div>
      </header>

      {/* ── MAIN CONTENT AREA (MAP + TRUE SIDEBAR DRAWERS) ── */}
      <div className="flex-1 relative overflow-hidden">
        {/* FULL-SCREEN LEAFLET MAP CONTAINER */}
        <div
          ref={mapContainerRef}
          id="leaflet-map-explorer"
          className="w-full h-full z-0 outline-none"
        />

        {/* ── TOP-LEFT MAP OVERLAYS: ACTIVE DISTRICT BANNER & LEGENDA PETA ── */}
        <div
          className={`absolute top-4 z-20 flex flex-wrap items-center gap-2.5 transition-all duration-300 ${isSidebarCollapsed
            ? 'left-4 sm:left-[215px]'
            : 'left-4 sm:left-[410px] xl:left-[440px]'
            }`}
        >
          {/* Active District / Desa Banner if selected */}
          {selectedKecamatan !== 'all' && (
            <div
              onClick={() => {
                if (selectedDesaId !== 'all' && selectedDesaFeat && mapInstanceRef.current) {
                  const bounds = selectedDesaFeat.properties?.bounds || (L.geoJSON ? L.geoJSON(selectedDesaFeat).getBounds() : null);
                  if (bounds) {
                    const screenW = typeof window !== 'undefined' ? window.innerWidth : 1200;
                    const isLeftVisible = !isSidebarCollapsed;
                    const leftPad = isLeftVisible ? (screenW >= 1280 ? 465 : 435) : 40;
                    const rightPad = isDetailPanelOpen ? (screenW >= 1280 ? 585 : 525) : 70;
                    mapInstanceRef.current.fitBounds(bounds, {
                      paddingTopLeft: [leftPad, 80],
                      paddingBottomRight: [rightPad, 50],
                      maxZoom: 15,
                      animate: true,
                      duration: 0.8,
                    });
                    return;
                  }
                }
                const cleanKec = selectedKecamatan.trim().toLowerCase();
                const feat = LAMONGAN_KECAMATAN_GEOJSON?.features?.find(
                  (f: any) =>
                    (f.properties?.nama || '').toLowerCase() === cleanKec ||
                    (f.properties?.kecamatan || '').toLowerCase() === cleanKec.replace('kecamatan ', '')
                );
                if (feat && mapInstanceRef.current) {
                  const bounds = feat.properties?.bounds || (L.geoJSON ? L.geoJSON(feat).getBounds() : null);
                  if (bounds) {
                    const screenW = typeof window !== 'undefined' ? window.innerWidth : 1200;
                    const isLeftVisible = !isSidebarCollapsed;
                    const leftPad = isLeftVisible ? (screenW >= 1280 ? 465 : 435) : 40;
                    const rightPad = isDetailPanelOpen ? (screenW >= 1280 ? 585 : 525) : 70;
                    mapInstanceRef.current.fitBounds(bounds, {
                      paddingTopLeft: [leftPad, 80],
                      paddingBottomRight: [rightPad, 50],
                      maxZoom: 14,
                      animate: true,
                      duration: 0.8,
                    });
                  }
                }
              }}
              className="flex items-center gap-2.5 bg-white/95 backdrop-blur-md border border-blue-200/90 shadow-xl rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-800 animate-fade-in cursor-pointer hover:bg-blue-50/70 transition-all hover:scale-102"
              title={selectedDesaId !== 'all' ? 'Klik untuk memusatkan peta ke desa ini' : 'Klik untuk memusatkan peta ke kecamatan ini'}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${selectedDesaId !== 'all' ? 'bg-indigo-600' : 'bg-blue-600'} animate-pulse shrink-0`}></span>
              <div>
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 block -mb-0.5">
                  {selectedDesaId !== 'all' ? 'Batas Desa Terpilih' : 'Batas Wilayah Terpilih'}
                </span>
                <strong className="text-[#184C78] font-bold text-xs">
                  {selectedDesaObj ? `${selectedDesaObj.nama_wilayah}, ${selectedKecamatan.replace('Kecamatan ', '')}` : selectedKecamatan}
                </strong>
              </div>
              <span className="h-4 w-px bg-slate-200" />
              <span className="text-slate-600 text-[11px] font-bold">{filteredProjects.length} Proyek</span>
              {selectedDesaId !== 'all' ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedDesaId('all');
                  }}
                  className="ml-0.5 p-1 hover:bg-indigo-50 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                  title="Kembali ke Tampilan Seluruh Kecamatan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedKecamatan('all');
                    setSelectedDesaId('all');
                  }}
                  className="ml-0.5 p-1 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  title="Hapus Filter & Tampilkan Seluruh Lamongan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Legenda Peta Dropdown Button in Top-Left */}
          <div ref={legendRef} className="relative">
            <button
              onClick={() => setIsLegendOpen(!isLegendOpen)}
              className={`bg-white/95 backdrop-blur-md hover:bg-white border shadow-md rounded-2xl px-3 py-2 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer hover:shadow-lg transition-all ${isLegendOpen ? 'border-blue-400 ring-2 ring-blue-100 text-blue-700' : 'border-slate-200/90'
                }`}
              title={isLegendOpen ? 'Tutup Legenda Peta' : 'Buka Legenda Peta'}
            >
              <Info className="w-3.5 h-3.5 text-blue-600" />
              <span>Legenda</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isLegendOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Legenda Popover Card */}
            {isLegendOpen && (
              <div className="absolute top-full mt-2 left-0 bg-white/98 backdrop-blur-md border border-slate-200/90 shadow-2xl rounded-2xl p-3.5 w-64 animate-fade-in text-xs space-y-2.5 z-30">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                  <span className="font-heading font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-blue-600" />
                    Legenda Peta
                  </span>
                  <button
                    onClick={() => setIsLegendOpen(false)}
                    className="p-0.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    title="Tutup Legenda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Kategori Ikon */}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Kategori Proyek
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-medium text-slate-700">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-md bg-[#2563EB] shrink-0"></span>
                      <span>Jalan</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-md bg-[#059669] shrink-0"></span>
                      <span>Taman</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-md bg-[#0891B2] shrink-0"></span>
                      <span>Drainase</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-md bg-[#7C3AED] shrink-0"></span>
                      <span>Fasilitas</span>
                    </div>
                  </div>
                </div>

                {/* Status Progres & Early-Warning */}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Status Siklus Proyek
                  </span>
                  <div className="space-y-1 text-[11px] font-medium text-slate-700">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 border border-white border-dashed shrink-0"></span>
                      <span>Direncanakan (Kontrak LPSE)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-purple-600 shrink-0"></span>
                      <span>Akan Dimulai (H-14 s/d H-1)</span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
                      <span>&lt; 30% (Tahap Awal)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
                      <span>30% - 70% (Konstruksi)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                      <span>&gt; 70% (Finishing / Siap)</span>
                    </div>
                  </div>
                </div>

                {/* Batas Wilayah */}
                <div className="pt-1.5 border-t border-slate-100 space-y-1.5 text-[10px] text-slate-500 font-medium">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 bg-[#0369A1] shrink-0"></span>
                      <span>27 Kecamatan</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-0.5 bg-[#1D4ED8] ring-1 ring-blue-300 shrink-0"></span>
                      <span>Kecamatan</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3.5 h-1.5 bg-[#4F46E5] rounded-xs shrink-0"></span>
                    <span className="text-indigo-700 font-bold">Batas Poligon Desa Terpilih</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── FLOATING REOPEN SEARCH BUTTON (When Sidebar Collapsed) ── */}
        {isSidebarCollapsed && (
          <button
            onClick={handleOpenSearchPanel}
            className="absolute top-4 left-4 z-20 min-h-[44px] px-4 py-2.5 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl shadow-xl text-xs font-bold text-[#184C78] hover:bg-slate-50 flex items-center gap-2 transition-all cursor-pointer hover:scale-105 active:scale-95 animate-fade-in"
            title="Buka Panel Pencarian & Filter"
          >
            <Search className="w-4 h-4 text-[#2563EB]" />
            <span>Pencarian & Filter</span>
            <span className="bg-blue-50 text-[#2563EB] font-extrabold px-1.5 py-0.5 rounded-full text-[10px]">
              {filteredProjects.length}
            </span>
          </button>
        )}

        {/* ── 1. LEFT SEARCH & FILTER SIDEBAR (Desktop: Left Edge, Mobile: Bottom Sheet) ── */}
        <aside
          className={`fixed lg:absolute inset-x-0 bottom-0 lg:inset-x-auto lg:top-0 lg:left-0 lg:bottom-0 max-h-[88dvh] lg:max-h-none lg:h-full w-full lg:w-[390px] xl:w-[420px] bg-white rounded-t-2xl lg:rounded-none border-t lg:border-t-0 lg:border-r border-slate-200/90 shadow-2xl z-40 lg:z-20 flex flex-col overflow-hidden transition-transform duration-300 lg:duration-500 pb-[env(safe-area-inset-bottom)] lg:pb-0 ${
            isSidebarCollapsed
              ? 'translate-y-full lg:translate-y-0 lg:-translate-x-full pointer-events-none lg:pointer-events-auto'
              : 'translate-y-0 lg:translate-x-0'
          }`}
        >
          {/* Mobile Drag Handle (touch-action: none hanya pada gagang) */}
          <div
            className="lg:hidden min-h-[44px] flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none bg-white"
            onPointerDown={(e) => {
              filterDragStartYRef.current = e.clientY;
              (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            }}
            onPointerUp={(e) => {
              const startY = filterDragStartYRef.current;
              filterDragStartYRef.current = null;
              if (startY != null && e.clientY - startY > 60) {
                setIsSidebarCollapsed(true);
              }
            }}
          >
            <span className="w-10 h-1.5 rounded-full bg-slate-300" />
          </div>
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 shrink-0 bg-white">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-heading text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Cari Proyek Pembangunan
                </h1>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  {filteredProjects.length} proyek infrastruktur ditemukan
                </p>
              </div>
              <button
                onClick={() => setIsSidebarCollapsed(true)}
                className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
                title="Sembunyikan Panel Filter"
                aria-label="Sembunyikan Panel Filter"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            {/* Segmented Status Pills */}
            <div className="mt-3.5 bg-slate-100/90 p-1 rounded-xl sm:rounded-2xl grid grid-cols-5 gap-1 border border-slate-200/70 w-full shadow-inner">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'berjalan', label: 'Berjalan' },
                { id: 'scheduled', label: 'H-14' },
                { id: 'planned', label: 'Rencana' },
                { id: 'selesai', label: 'Selesai' },
              ].map((tab) => {
                const isActive = selectedStatus === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSelectedStatus(tab.id as 'all' | 'berjalan' | 'selesai' | 'scheduled' | 'planned')}
                    className={`w-full py-1.5 sm:py-2 px-1 rounded-lg sm:rounded-xl text-[10.5px] font-bold transition-all duration-200 text-center cursor-pointer select-none flex items-center justify-center ${isActive
                      ? 'bg-[#2563EB] text-white shadow-xs ring-1 ring-blue-500/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 active:scale-98'
                      }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Filters & Results List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 scrollbar-thin">
            {/* Search Input Box */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama proyek, lokasi, jalan..."
                className="w-full pl-9.5 pr-8 py-2.5 text-xs bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 focus:border-[#2563EB] rounded-2xl outline-none transition-all shadow-inner font-medium"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Kategori Proyek - 2x2 Grid with Radio */}
            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-2">
                Kategori Pembangunan
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'jalan', label: 'Jalan & Jembatan' },
                  { id: 'drainase', label: 'Drainase Air' },
                  { id: 'taman', label: 'Taman & RTH' },
                  { id: 'fasilitas', label: 'Fasilitas Umum' },
                ].map((cat) => {
                  const isCatSelected = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(isCatSelected ? 'all' : (cat.id as any))}
                      className={`p-2.5 rounded-2xl border transition-all flex items-center gap-2 text-left cursor-pointer ${isCatSelected
                        ? 'border-[#2563EB] bg-blue-50/70 text-[#184C78] shadow-xs'
                        : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${isCatSelected ? 'border-[#2563EB]' : 'border-slate-300'
                          }`}
                      >
                        {isCatSelected && <span className="w-2 h-2 rounded-full bg-[#2563EB]" />}
                      </span>
                      <span className="text-xs font-semibold truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Kecamatan / Wilayah Dropdown */}
            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
                Wilayah / Kecamatan
              </label>
              <div className="relative">
                <select
                  value={selectedKecamatan}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedKecamatan(val);
                    setSelectedDesaId('all');
                    if (typeof window !== 'undefined' && window.innerWidth < 768 && val !== 'all') {
                      setIsSidebarCollapsed(true);
                    }
                  }}
                  className="w-full appearance-none bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none cursor-pointer pr-9 focus:border-[#2563EB]"
                >
                  <option value="all">Semua Kecamatan (Kab. Lamongan • 27 Kecamatan)</option>
                  {WILAYAH_DATA.kecamatanList.map((kec) => (
                    <option key={kec.nama} value={kec.nama}>
                      {kec.nama}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Cascading Desa / Kelurahan Selector */}
            {selectedKecamatan !== 'all' && (
              <div className="animate-fade-in">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                    Desa / Kelurahan
                  </label>
                  {isLoadingDesa && (
                    <span className="text-[10px] text-blue-600 font-medium flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Memuat...
                    </span>
                  )}
                </div>
                {desaLoadError ? (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-between text-xs text-rose-700">
                    <span className="font-medium text-[11px]">Gagal memuat daftar desa</span>
                    <button
                      type="button"
                      onClick={() => setDesaRetryCount((c) => c + 1)}
                      className="px-2 py-1 bg-white hover:bg-rose-100/60 border border-rose-300 rounded-lg text-[11px] font-bold text-rose-700 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" /> Coba Lagi
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <select
                      value={selectedDesaId}
                      onChange={(e) => setSelectedDesaId(e.target.value)}
                      disabled={isLoadingDesa}
                      className="w-full appearance-none bg-blue-50/50 hover:bg-blue-50 border border-blue-200 rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none cursor-pointer pr-9 disabled:opacity-60"
                    >
                      <option value="all">Semua Desa / Kelurahan</option>
                      {desaOptions.map((desa) => (
                        <option key={desa.id} value={String(desa.id)}>
                          {desa.nama_wilayah}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                )}
              </div>
            )}

            {/* Rentang Anggaran */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Alokasi Anggaran
                </label>
                <span className="text-[10px] text-slate-400 font-medium">Miliar Rupiah</span>
              </div>

              {/* Min - Max Indicator Boxes */}
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-center">
                  <span className="text-[10px] text-slate-400 block font-medium">Min</span>
                  <span className="text-xs font-bold text-[#184C78]">
                    {formatBudgetDisplay(budgetMin)}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-center">
                  <span className="text-[10px] text-slate-400 block font-medium">Max</span>
                  <span className="text-xs font-bold text-[#184C78]">
                    {formatBudgetDisplay(budgetMax)}
                  </span>
                </div>
              </div>

              {/* Dual-Handle Range Slider Graphic & Interactive Inputs */}
              <div className="relative py-2.5 px-1 mb-2">
                <div className="h-1.5 w-full bg-slate-200/80 rounded-full relative">
                  <div
                    className="absolute top-0 bottom-0 bg-[#6366F1] rounded-full pointer-events-none transition-all duration-75"
                    style={{
                      left: `${Math.max(0, Math.min(100, ((budgetMin - MIN_BUDGET_LIMIT) / (MAX_BUDGET_LIMIT - MIN_BUDGET_LIMIT)) * 100))}%`,
                      width: `${Math.max(0, Math.min(100, ((budgetMax - budgetMin) / (MAX_BUDGET_LIMIT - MIN_BUDGET_LIMIT)) * 100))}%`,
                    }}
                  />
                </div>
                <input
                  type="range"
                  min={MIN_BUDGET_LIMIT}
                  max={MAX_BUDGET_LIMIT}
                  step={0.1}
                  value={budgetMin}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const newMin = Math.min(val, budgetMax - 0.2);
                    setBudgetMin(Number(newMin.toFixed(1)));
                    setSelectedBudget('custom');
                  }}
                  className={`dual-range-input ${budgetMin > MAX_BUDGET_LIMIT - 3 ? 'z-30' : 'z-10'}`}
                  aria-label="Filter Anggaran Minimum"
                />
                <input
                  type="range"
                  min={MIN_BUDGET_LIMIT}
                  max={MAX_BUDGET_LIMIT}
                  step={0.1}
                  value={budgetMax}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const newMax = Math.max(val, budgetMin + 0.2);
                    setBudgetMax(Number(newMax.toFixed(1)));
                    setSelectedBudget('custom');
                  }}
                  className="dual-range-input z-20"
                  aria-label="Filter Anggaran Maksimum"
                />
              </div>

              {/* Budget Range Presets */}
              <div className="flex flex-wrap gap-1.5">
                {BUDGET_RANGES.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => handleSelectBudgetPreset(b.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${selectedBudget === b.id
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200/70 text-slate-700'
                      }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Filter Chips */}
            {(selectedCategory !== 'all' || selectedKecamatan !== 'all' || selectedBudget !== 'all' || budgetMin > MIN_BUDGET_LIMIT || budgetMax < MAX_BUDGET_LIMIT || selectedStatus !== 'all' || searchQuery) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                {selectedCategory !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-[#184C78] border border-blue-200">
                    <span>Kat: {selectedCategory}</span>
                    <button onClick={() => setSelectedCategory('all')} className="hover:text-blue-900 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedStatus !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span>Status: {selectedStatus}</span>
                    <button onClick={() => setSelectedStatus('all')} className="hover:text-emerald-950 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedKecamatan !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
                    <span>{selectedKecamatan}</span>
                    <button onClick={() => { setSelectedKecamatan('all'); setSelectedDesaId('all'); }} className="hover:text-purple-950 cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedDesaId !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                    <span>Desa: {selectedDesaObj?.nama_wilayah || selectedDesaId}</span>
                    <button onClick={() => setSelectedDesaId('all')} className="hover:text-indigo-950 cursor-pointer" title="Hapus Filter Desa">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {(selectedBudget !== 'all' || budgetMin > MIN_BUDGET_LIMIT || budgetMax < MAX_BUDGET_LIMIT) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    <span>Anggaran: {formatBudgetDisplay(budgetMin)} - {formatBudgetDisplay(budgetMax)}</span>
                    <button
                      onClick={() => {
                        setSelectedBudget('all');
                        setBudgetMin(MIN_BUDGET_LIMIT);
                        setBudgetMax(MAX_BUDGET_LIMIT);
                      }}
                      className="hover:text-amber-950 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                <button
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedStatus('all');
                    setSelectedKecamatan('all');
                    setSelectedDesaId('all');
                    setSelectedBudget('all');
                    setBudgetMin(MIN_BUDGET_LIMIT);
                    setBudgetMax(MAX_BUDGET_LIMIT);
                    setSearchQuery('');
                  }}
                  className="text-[11px] text-rose-600 font-bold hover:underline cursor-pointer ml-1"
                >
                  Reset Semua
                </button>
              </div>
            )}

            {/* Matching Projects List */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-2.5">
                <span>Daftar Proyek Sesuai Filter</span>
                <span className="text-[#2563EB]">{filteredProjects.length} Proyek</span>
              </div>

              <div className="space-y-2">
                {filteredProjects.map((p) => {
                  const isFollowed = subscribedIds.includes(p.id);
                  const isOwnedByAdmin = userIsAdminDinas && canAdminManageProject(currentUser, p);

                  return (
                    <div
                      key={p.id}
                      onClick={() => handleSelectPin(p.id)}
                      className={`group p-3 rounded-2xl transition-all shadow-xs hover:shadow-md cursor-pointer flex flex-col gap-2 border ${
                        p.id === selectedProjectId && isDetailPanelOpen
                          ? isOwnedByAdmin
                            ? 'bg-[#E6F7F1] border-[#0D7A5F] ring-2 ring-[#0D7A5F]/25'
                            : 'bg-blue-50/80 border-[#2563EB] ring-2 ring-[#2563EB]/30'
                          : isOwnedByAdmin
                            ? 'bg-[#F0FAF6] hover:bg-[#E6F7F1] border-[#0D7A5F]/45 hover:border-[#0D7A5F]'
                            : 'bg-white hover:bg-blue-50/40 border-slate-200/80 hover:border-[#2563EB]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className={`font-heading text-xs font-bold line-clamp-1 transition-colors ${isOwnedByAdmin ? 'text-[#0D7A5F]' : 'text-slate-900 group-hover:text-[#184C78]'}`}>
                              {p.nama_proyek}
                            </h4>
                            {isOwnedByAdmin && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-[#0D7A5F] text-white text-[9px] font-bold">
                                Dikelola
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {p.nama_wilayah || 'Kabupaten Lamongan'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => handleToggleFollow(p.id, e)}
                          className={`p-1.5 rounded-full transition-colors cursor-pointer shrink-0 ${isFollowed
                            ? 'bg-[#DFF5E4] text-[#176B39]'
                            : 'text-[#525C6D] hover:text-[#184C78] hover:bg-[#EEF2F8]'
                            }`}
                          title={isFollowed ? 'Mengikuti proyek (Klik untuk berhenti)' : 'Ikuti / Simpan Proyek'}
                          aria-label={isFollowed ? 'Mengikuti' : 'Ikuti'}
                        >
                          <Bookmark className={`w-4 h-4 ${isFollowed ? 'fill-[#176B39]' : ''}`} />
                        </button>
                      </div>

                      {/* Progress and Budget strip */}
                      <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-slate-100">
                        <span className="font-bold text-[#184C78]">
                          Rp {(p.anggaran / 1000000000).toFixed(1)}M
                        </span>
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-[#2563EB] h-full rounded-full"
                              style={{ width: `${p.progres_persen}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-extrabold text-emerald-600">
                            {p.progres_persen}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Action (Filters + Show) */}
          <div className="p-4 border-t border-slate-100 shrink-0 bg-white flex items-center gap-2 relative">
            {isFilterCardOpen && (
              <div
                role="dialog"
                aria-label="Filter dan Urutkan Proyek"
                className="absolute bottom-full left-3 right-3 mb-2 bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 space-y-3.5 z-50 text-left animate-fade-in"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#184C78]" />
                    <span>Filter &amp; Urutkan Proyek</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsFilterCardOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    aria-label="Tutup panel filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Urutkan Proyek */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600">Urutkan proyek</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'default', label: 'Urutan awal' },
                      { id: 'progres_desc', label: 'Progres tertinggi' },
                      { id: 'progres_asc', label: 'Progres terendah' },
                      { id: 'anggaran_desc', label: 'Anggaran terbesar' },
                      { id: 'anggaran_asc', label: 'Anggaran terkecil' },
                      { id: 'nama_asc', label: 'Nama A–Z' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortBy(opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer text-left truncate ${
                          sortBy === opt.id
                            ? 'bg-[#184C78] text-white border-[#184C78]'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter Status */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600">Status proyek</div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      { id: 'all', label: 'Semua' },
                      { id: 'berjalan', label: 'Berjalan' },
                      { id: 'selesai', label: 'Selesai' },
                      { id: 'scheduled', label: 'Terjadwal' },
                      { id: 'planned', label: 'Rencana' },
                    ] as const).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedStatus(st.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          selectedStatus === st.id
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter Kategori */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600">Kategori</div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      { id: 'all', label: 'Semua' },
                      { id: 'jalan', label: 'Jalan' },
                      { id: 'jembatan', label: 'Jembatan' },
                      { id: 'taman', label: 'Taman' },
                      { id: 'drainase', label: 'Drainase' },
                      { id: 'gedung', label: 'Gedung' },
                      { id: 'air', label: 'Air' },
                      { id: 'lainnya', label: 'Lainnya' },
                    ] as const).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id as ProyekKategori | 'all')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          selectedCategory === cat.id
                            ? 'bg-[#184C78] text-white border-[#184C78]'
                            : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedStatus('all');
                      setSelectedKecamatan('all');
                      setSelectedDesaId('all');
                      setSelectedBudget('all');
                      setBudgetMin(MIN_BUDGET_LIMIT);
                      setBudgetMax(MAX_BUDGET_LIMIT);
                      setSearchQuery('');
                      setSortBy('default');
                    }}
                    className="px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    Reset semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFilterCardOpen(false)}
                    className="px-3.5 py-1.5 text-[11px] font-bold bg-[#111827] hover:bg-black text-white rounded-lg transition-colors cursor-pointer"
                  >
                    Terapkan ({filteredProjects.length})
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsFilterCardOpen((prev) => !prev)}
              aria-expanded={isFilterCardOpen}
              className={`py-3 px-3.5 border text-xs font-bold rounded-2xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-98 ${
                isFilterCardOpen
                  ? 'bg-[#184C78] border-[#184C78] text-white'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200/90 text-slate-800'
              }`}
              title="Buka pilihan filter dan urutan proyek"
            >
              <SlidersHorizontal className={`w-3.5 h-3.5 ${isFilterCardOpen ? 'text-white' : 'text-slate-600'}`} />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${
                  isFilterCardOpen ? 'bg-white text-[#184C78]' : 'bg-[#6366F1] text-white'
                }`}>
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(true)}
              className="lg:hidden flex-1 min-h-[44px] py-3 bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs font-bold rounded-2xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
              aria-label={`Tampilkan (${filteredProjects.length})`}
            >
              <span>Tampilkan ({filteredProjects.length})</span>
            </button>

            <button
              onClick={() => {
                if (filteredProjects.length > 0) {
                  const targetProject = filteredProjects.reduce(
                    (latest, current) => (current.id > latest.id ? current : latest),
                    filteredProjects[0]
                  );
                  if (targetProject) {
                    handleSelectPin(targetProject.id);
                  }
                }
                setIsSidebarCollapsed(true);
              }}
              className="hidden lg:flex flex-1 min-h-[44px] py-3 bg-[#111827] hover:bg-black text-white text-xs font-bold rounded-2xl shadow-md items-center justify-center gap-2 transition-all cursor-pointer active:scale-98"
              title={`Show (${filteredProjects.length})`}
              aria-label={`Show (${filteredProjects.length})`}
            >
              <span>Show ({filteredProjects.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* ── 2. RIGHT DETAIL SIDEBAR (Desktop: Right Edge, Mobile: 3-Snap Bottom Sheet) ── */}
        <aside
          data-sheet-snap={isMobileViewport ? detailSheetSnap : 'desktop'}
          className={`fixed lg:absolute inset-x-0 bottom-0 lg:inset-x-auto lg:top-0 lg:right-0 lg:bottom-0 w-full lg:w-[480px] xl:w-[540px] bg-white rounded-t-2xl lg:rounded-none border-t lg:border-t-0 lg:border-l border-slate-200/90 shadow-2xl z-40 lg:z-30 flex flex-col overflow-hidden transition-[transform,height] duration-300 lg:duration-500 pb-[env(safe-area-inset-bottom)] lg:pb-0 ${
            detailSheetSnap === 'peek'
              ? 'h-[max(180px,26dvh)] lg:h-full'
              : detailSheetSnap === 'full'
                ? 'h-[90dvh] lg:h-full'
                : 'h-[55dvh] lg:h-full'
          } ${
            isDetailPanelOpen
              ? 'translate-y-0 lg:translate-x-0'
              : 'translate-y-full lg:translate-y-0 lg:translate-x-full pointer-events-none lg:pointer-events-auto'
          }`}
        >
          {/* Mobile Drag Handle & Snap Switcher (touch-action: none hanya di gagang) */}
          <div className="lg:hidden shrink-0 bg-slate-50/70 border-b border-slate-100">
            <div
              className="min-h-[44px] px-4 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none select-none"
              onPointerDown={(e) => {
                detailDragStartRef.current = { y: e.clientY, snap: detailSheetSnap };
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
              }}
              onPointerUp={(e) => {
                const start = detailDragStartRef.current;
                detailDragStartRef.current = null;
                if (!start) return;
                const dy = e.clientY - start.y;
                if (dy < -45) {
                  setDetailSheetSnap(start.snap === 'peek' ? 'half' : 'full');
                } else if (dy > 45) {
                  if (start.snap === 'full') setDetailSheetSnap('half');
                  else if (start.snap === 'half') setDetailSheetSnap('peek');
                  else setIsDetailPanelOpen(false);
                }
              }}
            >
              <button
                type="button"
                onClick={() =>
                  setDetailSheetSnap((prev) =>
                    prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'peek'
                  )
                }
                aria-label="Ubah tinggi panel detail"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 cursor-pointer"
              >
                {detailSheetSnap === 'full' ? (
                  <ChevronDown className="w-5 h-5" />
                ) : (
                  <ChevronUp className="w-5 h-5" />
                )}
              </button>
              <span className="w-10 h-1.5 rounded-full bg-slate-300" />
              <div className="min-w-[44px] min-h-[44px] flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setIsDetailPanelOpen(false)}
                  aria-label="Tutup Panel Info Proyek"
                  className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Posisi Intip ringkas: pastikan nama, status, dan progres selalu terlihat */}
            {detailSheetSnap === 'peek' && (
              <div className="px-4 pb-3 space-y-1.5">
                <div className="font-heading text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                  {currentProject.nama_proyek}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#0D3050] capitalize">
                    {(currentProject.status || 'berjalan').replace(/_/g, ' ')}
                  </span>
                  <span className="font-extrabold text-slate-900 tabular-nums">
                    {currentProject.progres_persen}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#0D3050] rounded-full"
                    style={{ width: `${Math.max(0, Math.min(100, currentProject.progres_persen || 0))}%` }}
                  />
                </div>
              </div>
            )}
          </div>
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 shrink-0 flex items-center justify-between bg-slate-50/70">
            <div>
              <h2 className="font-heading text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-tight">
                {currentProject.nama_wilayah || 'Kabupaten Lamongan'}
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {nearbyProjects.length > 0
                  ? `${nearbyProjects.length} proyek infrastruktur terdekat di sekitar lokasi ini`
                  : 'Proyek infrastruktur di wilayah ini'}
              </p>
            </div>

            {/* Circular Close Button (Sliding Drawer back to the right) */}
            <button
              onClick={() => setIsDetailPanelOpen(false)}
              className="w-9 h-9 rounded-full bg-white hover:bg-purple-50 border-2 border-[#6366F1]/30 hover:border-[#6366F1] flex items-center justify-center text-[#6366F1] transition-all cursor-pointer shadow-xs shrink-0 hover:scale-105 active:scale-95"
              title="Tutup Panel Info Proyek"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Toast Salin Kredensial */}
          {copyFeedback && (
            <div className="mx-4 mt-2.5 p-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-between animate-fade-in shrink-0">
              <div className="flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>{copyFeedback}</span>
              </div>
              <button onClick={() => setCopyFeedback(null)} className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Navigation Tabs directly in this Right Sidebar (Dinamis APBN / APBD) */}
          {(() => {
            const isAPBN = (currentProject.sumber_dana || '').includes('APBN') ||
              (currentProject.deskripsi || '').includes('APBN') ||
              currentProject.id === 4 ||
              currentProject.id === 15 ||
              currentProject.id === 24 ||
              currentProject.id === 35;

            return (
              <div className="flex items-center border-b border-slate-200 bg-slate-50/80 px-4 pt-2 gap-1 overflow-x-auto scrollbar-none shrink-0">
                {[
                  { id: 'ringkasan', label: 'Ringkasan' },
                  { id: 'transparansi', label: isAPBN ? 'Transparansi APBN & APBD' : 'Transparansi APBD' },
                  ...(!userIsGov ? [{ id: 'aduan', label: 'Aduan Warga' }] : []),
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setDetailTab(tab.id as any);
                      if (drawerBodyRef.current) {
                        drawerBodyRef.current.scrollTop = 0;
                      }
                    }}
                    className={`px-3 py-2 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${detailTab === tab.id
                      ? 'border-[#2563EB] text-[#2563EB] bg-white rounded-t-lg shadow-2xs'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            );
          })()}

          {/* Tab 1: Ringkasan Proyek */}
          {detailTab === 'ringkasan' && (() => {
            const effCode = getProjectEffectiveCode(currentProject);
            const effPin = getProjectEffectivePin(currentProject);
            const isAparatur = currentUser && (
              currentUser.role === 'aparatur_pemerintah' ||
              currentUser.role === 'pimpinan_instansi' ||
              currentUser.role === 'admin_dinas'
            );
            const isAPBN = (currentProject.sumber_dana || '').includes('APBN') ||
              (currentProject.deskripsi || '').includes('APBN') ||
              currentProject.id === 4 ||
              currentProject.id === 15 ||
              currentProject.id === 24 ||
              currentProject.id === 35;

            const rawStatus = (currentProject.status || '').toLowerCase().trim();
            const daysUntilCurrent = getDaysUntilStart(currentProject.tanggal_mulai_rencana || currentProject.tanggal_mulai);
            const isCurrentExplicitScheduled = rawStatus === 'scheduled' || rawStatus === 'akan_dimulai';
            const isCurrentExplicitPlanned = rawStatus === 'planned' || rawStatus === 'direncanakan' || rawStatus === 'rencana';
            const isWithinScheduledWindow = daysUntilCurrent !== null && daysUntilCurrent <= 14 && daysUntilCurrent >= 0;
            const isCurrentScheduled = isCurrentExplicitScheduled || (isCurrentExplicitPlanned && isWithinScheduledWindow);
            const isCurrentPlanned = isCurrentExplicitPlanned && !isCurrentScheduled;
            const isEarlyWarningProject = isCurrentPlanned || isCurrentScheduled;

            const tech = getProjectTechnicalDetails(currentProject);
            const projectDocs = getAllProjectDocumentation(currentProject.id, currentProject.nama_proyek, currentProject.foto_url);
            const latestDoc = projectDocs.length > 0 ? projectDocs[0] : null;
            const firstDoc = projectDocs.length > 0 ? projectDocs[projectDocs.length - 1] : null;
            const primaryProjectImage = getRealProjectImage(currentProject) || currentProject.foto_url || '';
            const displayMedia = primaryProjectImage || firstDoc?.foto_url || '';
            const isCoverVideo = !primaryProjectImage && firstDoc?.tipe_file === 'video';
            const streetViewUrl = getGoogleStreetViewUrl(
              Number(currentProject.latitude) || -7.1197,
              Number(currentProject.longitude) || 112.4150
            );
            const statusLabel = isCurrentScheduled
              ? `Dimulai dalam ${daysUntilCurrent !== null ? daysUntilCurrent : 14} hari`
              : isCurrentPlanned
                ? 'Rencana'
                : currentProject.status === 'selesai'
                  ? 'Selesai'
                  : currentProject.status === 'ditangguhkan' || (currentProject.status as any) === 'tertunda'
                    ? 'Ditangguhkan'
                    : 'Sedang dikerjakan';
            const statusColorClass = isCurrentScheduled
              ? 'text-purple-700'
              : isCurrentPlanned
                ? 'text-[#184C78]'
                : currentProject.status === 'selesai'
                  ? 'text-[#176B39]'
                  : currentProject.status === 'ditangguhkan' || (currentProject.status as any) === 'tertunda'
                    ? 'text-[#8A5300]'
                    : 'text-[#B45309]';
            const leadTimeVal = currentProject.lead_time_hari;
            const radiusVal = currentProject.radius_dampak_meter;
            const shortSummary = (currentProject.deskripsi || '')
              .split(/\n+/)
              .map((line) => line.trim())
              .filter((line) => line && !line.startsWith('•') && !line.startsWith('-') && !/^spesifikasi/i.test(line))[0] ||
              currentProject.deskripsi ||
              '';

            return (
              <div ref={drawerBodyRef} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-6 scrollbar-thin animate-fade-in bg-white">
                {/* Photo Showcase (Clean, without bottom overlay pills) */}
                {isEarlyWarningProject && !currentProject.foto_url && !latestDoc ? (
                  <div className="rounded-2xl overflow-hidden border border-indigo-200/80 relative bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 p-5 text-white h-44 flex flex-col justify-between">
                    <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#818cf8_1px,transparent_1px)] [background-size:12px_12px]" />
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="bg-black/60 backdrop-blur-md text-purple-200 text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5">
                        <Radio className="w-3 h-3 text-purple-400 animate-pulse" />
                        <span>Early-Warning Radar</span>
                      </span>
                      <a
                        href={streetViewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-black/60 hover:bg-black/85 backdrop-blur-md text-white text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors"
                        title="Buka titik koordinat proyek langsung di Google Street View 360°"
                      >
                        <Compass className="w-3 h-3 text-cyan-400" />
                        <span>Street View 360°</span>
                        <ExternalLink className="w-2.5 h-2.5 opacity-80" />
                      </a>
                    </div>
                    <div className="relative z-10 space-y-1">
                      <div className="text-[11px] font-mono text-cyan-300 flex items-center gap-1.5">
                        {isCurrentScheduled ? (
                          <>
                            <Bell className="w-3.5 h-3.5 text-purple-400 animate-bounce" />
                            <span>Dimulai dalam {daysUntilCurrent ?? 0} hari (H-{daysUntilCurrent ?? 0})</span>
                          </>
                        ) : (
                          <>
                            <Calendar className="w-3.5 h-3.5 text-blue-400" />
                            <span>Direncanakan &bull; Kontrak LPSE Terbit</span>
                          </>
                        )}
                      </div>
                      <div className="text-xs text-slate-200 font-medium line-clamp-2">
                        {currentProject.nama_proyek}
                      </div>
                    </div>
                  </div>
                ) : displayMedia ? (
                  <div className="space-y-1.5">
                    <div className="rounded-2xl overflow-hidden bg-slate-900 relative h-48 sm:h-52 w-full group">
                      {isCoverVideo ? (
                        <video
                          src={displayMedia}
                          className="w-full h-full object-cover"
                          muted
                          playsInline
                        />
                      ) : (
                        <img
                          src={displayMedia}
                          alt={currentProject.nama_proyek}
                          onError={(e) => {
                            const imgEl = e.currentTarget;
                            if (imgEl.dataset.fallbackApplied) return;
                            imgEl.dataset.fallbackApplied = '1';
                            const fallbackSrc = getRealProjectImage(currentProject);
                            if (fallbackSrc) {
                              imgEl.src = fallbackSrc;
                            }
                          }}
                          className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
                        />
                      )}
                    </div>
                    {(() => {
                      const locRef = getProjectLocationReference(currentProject.id);
                      if (!locRef) return null;
                      return (
                        <div className="flex items-center justify-end px-1 text-[10.5px] text-[#64748B]">
                          <a
                            href={locRef.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#184C78] hover:underline font-semibold"
                            title={locRef.summary}
                          >
                            <span>Referensi: {locRef.sourceLabel}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 flex flex-col items-center justify-center text-center h-40">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 mb-2">
                      <Camera className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-bold text-slate-700">Foto Dokumentasi Belum Diunggah</p>
                  </div>
                )}

                {/* Title, Status & Key Metrics */}
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium mb-1">
                      <span className={`font-semibold ${statusColorClass}`}>{statusLabel}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-[#64748B]">{effCode}</span>
                    </div>
                    <h3 className="font-heading text-xl font-bold text-[#0B1220] leading-snug">
                      {currentProject.nama_proyek}
                    </h3>
                    {shortSummary && (
                      <p className="text-xs text-[#525C6D] leading-relaxed mt-2">
                        {shortSummary}
                      </p>
                    )}
                  </div>

                  {/* Two Clean Callout Numbers */}
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div>
                      <div className="text-xl font-heading font-extrabold text-[#184C78] tabular-nums leading-tight">
                        {leadTimeVal !== undefined && leadTimeVal !== null
                          ? `±${Math.abs(leadTimeVal)} hari`
                          : `Rp ${(currentProject.anggaran / 1000000000).toFixed(1)} M`}
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">
                        {leadTimeVal !== undefined && leadTimeVal !== null
                          ? 'lebih awal dari Google Maps'
                          : isAPBN
                            ? 'APBN & APBD Lamongan'
                            : 'total anggaran APBD'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xl font-heading font-extrabold text-[#184C78] tabular-nums leading-tight">
                        {radiusVal
                          ? `±${radiusVal} m`
                          : `${currentProject.progres_persen}%`}
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">
                        {radiusVal ? 'radius dampak lalu lintas' : 'realisasi fisik saat ini'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dokumentasi Lapangan */}
                <div className="pt-5 border-t border-[#EEF2F8] space-y-3">
                  <div>
                    <h4 className="font-heading text-sm font-bold text-[#0B1220]">
                      Dokumentasi lapangan
                    </h4>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Arsip foto kemajuan fisik dari {tech.instansi_penanggung_jawab}.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Diunggah</div>
                      <div className="text-xs font-bold text-[#0B1220] mt-0.5">
                        {formatFullDateJakarta(latestDoc?.tanggal_unggah || currentProject.tanggal_mulai, 'Belum tersedia')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#64748B]">Oleh</div>
                      <div className="text-xs font-bold text-[#0B1220] mt-0.5 truncate" title={latestDoc?.diunggah_oleh || 'Aparatur Dinas & Tim Teknis Lapangan'}>
                        {latestDoc?.diunggah_oleh || 'Aparatur Dinas & Tim Teknis Lapangan'}
                      </div>
                    </div>
                  </div>

                  {/* Two Action Sub-Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsGalleryModalOpen(true)}
                      aria-label={`Lihat ${projectDocs.length} media`}
                      className="flex items-center gap-2.5 p-3 rounded-2xl border border-[#DCE0E6] bg-white hover:bg-[#F8FAFC] hover:border-[#184C78]/30 transition-colors cursor-pointer text-left"
                    >
                      <div className="w-8 h-8 rounded-xl bg-[#EEF2F8] text-[#184C78] flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#0B1220] truncate">
                          Lihat {projectDocs.length} media
                        </div>
                        <div className="text-[10.5px] text-[#64748B] truncate">
                          Foto pengerjaan
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                    </button>

                    <a
                      href={streetViewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 p-3 rounded-2xl border border-[#DCE0E6] bg-white hover:bg-[#F8FAFC] hover:border-[#184C78]/30 transition-colors text-left"
                    >
                      <div className="w-8 h-8 rounded-xl bg-[#EEF2F8] text-[#184C78] flex items-center justify-center shrink-0">
                        <Compass className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#0B1220] truncate">
                          Street View 360°
                        </div>
                        <div className="text-[10.5px] text-[#64748B] truncate">
                          {currentProject.distanceStr} dari lokasi Anda
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                    </a>
                  </div>
                </div>

                {/* Kontrak & Penanggung Jawab */}
                <div className="pt-5 border-t border-[#EEF2F8] space-y-2.5">
                  <h4 className="font-heading text-sm font-bold text-[#0B1220]">
                    Kontrak &amp; penanggung jawab
                  </h4>

                  <div className="divide-y divide-[#EEF2F8] text-xs">
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0">Sumber dana</span>
                      <span className="font-bold text-[#0B1220] text-right">{tech.sumber_dana}</span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0 inline-flex items-center gap-1">
                        <span>No. kontrak LPSE</span>
                        <Check className="w-3 h-3 text-[#176B39]" />
                      </span>
                      <span className="font-mono font-bold text-[#0B1220] text-right truncate max-w-[60%]" title={tech.nomor_kontrak_lpse}>
                        {tech.nomor_kontrak_lpse}
                      </span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0">Kontrak terbit</span>
                      <span className="font-mono font-bold text-[#0B1220] text-right">
                        {currentProject.tanggal_kontrak_terbit || '-'}
                      </span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0">Mobilisasi fisik</span>
                      <span className="font-mono font-bold text-[#0B1220] text-right">
                        {currentProject.tanggal_mulai_rencana || currentProject.tanggal_mulai || '-'}
                      </span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0">Kontraktor</span>
                      <span className="font-bold text-[#0B1220] text-right">{tech.kontraktor_pelaksana}</span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0">Pengawas</span>
                      <span className="font-bold text-[#0B1220] text-right">{tech.konsultan_pengawas}</span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0">PPK</span>
                      <span className="font-bold text-[#0B1220] text-right">{tech.pejabat_pembuat_komitmen}</span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-[#64748B] shrink-0">Site manager</span>
                      <span className="font-bold text-[#0B1220] text-right">{tech.kepala_mandor}</span>
                    </div>
                  </div>
                </div>

                {/* Kredensial Khusus Akses Penanggung Jawab (Khusus Aparatur & Pimpinan) */}
                {isAparatur && (
                  <div className="p-3.5 bg-[#F8FAFC] border border-[#DCE0E6] rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-[#184C78] text-xs">
                        <Key className="w-3.5 h-3.5 text-amber-600" />
                        <span>Kredensial Akses Lapangan</span>
                      </div>
                      <span className="text-[9.5px] bg-[#EBF4FB] text-[#184C78] px-2 py-0.5 rounded-full font-semibold">
                        Khusus Aparatur
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="flex items-center justify-between p-2 bg-white rounded-xl border border-slate-200">
                        <div>
                          <div className="text-[9.5px] text-slate-400 font-bold uppercase">Kode Proyek</div>
                          <div className="font-mono font-bold text-xs text-[#184C78] mt-0.5">{effCode}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(effCode, `Kode Proyek ${effCode}`)}
                          className="px-2 py-1 text-[10px] font-semibold text-[#184C78] bg-[#EBF4FB] hover:bg-[#d8eaf7] rounded-md flex items-center gap-1 cursor-pointer"
                          title="Salin Kode Proyek"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </button>
                      </div>
                      <div className="flex items-center justify-between p-2 bg-white rounded-xl border border-amber-200">
                        <div>
                          <div className="text-[9.5px] text-amber-700 font-bold uppercase flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>PIN Mandor</span>
                          </div>
                          <div className="font-mono font-bold text-xs text-amber-900 mt-0.5">{effPin}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(effPin, `Password PJ ${effPin}`)}
                          className="px-2 py-1 text-[10px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-md flex items-center gap-1 cursor-pointer"
                          title="Salin Password Akses Lapangan"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Progres Proyek */}
                <div className="pt-5 border-t border-[#EEF2F8] space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="font-heading text-sm font-bold text-[#0B1220]">
                      Progres proyek
                    </h4>
                    <span className="text-lg font-heading font-extrabold text-[#184C78] tabular-nums">
                      {currentProject.progres_persen}%
                    </span>
                  </div>

                  <div className="h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#184C78] rounded-full transition-all duration-500"
                      style={{ width: `${currentProject.progres_persen}%` }}
                    />
                  </div>

                  {currentProject.milestones && currentProject.milestones.length > 0 && (
                    <div className="divide-y divide-[#EEF2F8] pt-1">
                      {currentProject.milestones.map((step, idx) => (
                        <div key={idx} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${step.status === 'completed'
                                ? 'bg-[#176B39]'
                                : step.status === 'current'
                                  ? 'bg-[#184C78]'
                                  : 'bg-[#CBD5E1]'
                                }`}
                            />
                            <span
                              className={`truncate ${step.status === 'current'
                                ? 'font-bold text-[#0B1220]'
                                : step.status === 'completed'
                                  ? 'font-semibold text-[#1E293B]'
                                  : 'text-[#64748B]'
                                }`}
                            >
                              {step.title}
                            </span>
                          </span>
                          <span className="text-[11px] text-[#64748B] shrink-0 tabular-nums">
                            {step.status === 'completed'
                              ? `selesai · ${step.date}`
                              : step.status === 'current'
                                ? 'sedang berjalan'
                                : step.date}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer Action Buttons */}
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => alert(`Hotline Pengawas Proyek: +62 (322) 321-450 (Dinas Bina Marga & Cipta Karya Lamongan)`)}
                      className="flex-1 py-2.5 px-4 bg-[#184C78] hover:bg-[#12395b] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>Hubungi PPK</span>
                    </button>

                    <button
                      type="button"
                      disabled={isTogglingFollow}
                      onClick={(e) => handleToggleFollow(currentProject.id, e)}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${subscribedIds.includes(currentProject.id)
                        ? 'border-[#176B39]/30 bg-[#DFF5E4] text-[#176B39]'
                        : 'border-[#DCE0E6] bg-white text-[#0B1220] hover:bg-[#F8FAFC]'
                        } ${isTogglingFollow ? 'opacity-60 cursor-wait' : ''}`}
                      title={subscribedIds.includes(currentProject.id) ? 'Berhenti mengikuti proyek ini' : 'Ikuti & simpan proyek ini'}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${subscribedIds.includes(currentProject.id) ? 'fill-[#176B39]' : ''}`}
                      />
                      <span>{subscribedIds.includes(currentProject.id) ? 'Mengikuti' : 'Ikuti'}</span>
                    </button>
                  </div>

                  {!userIsGov && (
                    <button
                      type="button"
                      onClick={() => onOpenAIRoute(currentProject.nama_proyek, currentProject)}
                      className="w-full py-2.5 px-3 bg-white hover:bg-[#F8FAFC] text-[#184C78] border border-[#DCE0E6] rounded-xl text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>Cari rute alternatif</span>
                    </button>
                  )}

                  <p className="text-[11px] text-[#64748B] pt-1">
                    Telepon PPK: +62 (322) 321-450
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Tab 2: Transparansi APBD & Kontrak (Dinamis APBN / APBD) */}
          {detailTab === 'transparansi' && (() => {
            const canViewApbd = canViewApbdTransparency(currentUser, currentProject);
            const canEditApbd = userIsGov && canAdminManageProject(currentUser, currentProject);
            const isProjectLocked = currentProject.status === 'selesai';

            if (!canViewApbd) {
              return (
                <div ref={drawerBodyRef} className="flex-1 overflow-y-auto px-4 sm:px-5 py-6 bg-white">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center space-y-2">
                    <div className="w-10 h-10 mx-auto rounded-full bg-slate-200/70 flex items-center justify-center text-slate-600">
                      <Lock className="w-5 h-5" />
                    </div>
                    <h4 className="font-heading text-sm font-bold text-slate-900">
                      Akses Transparansi Dibatasi
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Sebagai admin dinas/OPD, Anda hanya dapat memeriksa dan mengelola rincian APBD untuk proyek di bawah instansi/PT Anda sendiri.
                    </p>
                  </div>
                </div>
              );
            }

            const isAPBN = (currentProject.sumber_dana || '').includes('APBN') ||
              (currentProject.deskripsi || '').includes('APBN') ||
              currentProject.id === 4 ||
              currentProject.id === 15 ||
              currentProject.id === 24 ||
              currentProject.id === 35;
            const tech = getProjectTechnicalDetails(currentProject);
            const paguMiliar = (currentProject.anggaran / 1000000000).toFixed(2);
            const kontrakMiliar = ((currentProject.anggaran * 0.94) / 1000000000).toFixed(2);
            const realisasiMiliar = (((currentProject.anggaran * currentProject.progres_persen) / 100) / 1000000000).toFixed(2);

            const handleStartEditApbd = () => {
              setApbdFeedback(null);
              setApbdForm({
                anggaran: Number(currentProject.anggaran) || 0,
                sumber_dana: currentProject.sumber_dana || tech.sumber_dana || '',
                nomor_kontrak_lpse: currentProject.nomor_kontrak_lpse || tech.nomor_kontrak_lpse || '',
                kontraktor_pelaksana: currentProject.kontraktor_pelaksana || tech.kontraktor_pelaksana || '',
                pejabat_pembuat_komitmen: currentProject.pejabat_pembuat_komitmen || tech.pejabat_pembuat_komitmen || '',
              });
              setIsEditingApbd(true);
            };

            const handleSaveApbd = async (e: React.FormEvent) => {
              e.preventDefault();
              setIsSavingApbd(true);
              setApbdFeedback(null);
              try {
                const updated = await apiService.updateProject(currentProject.id, {
                  anggaran: Number(apbdForm.anggaran),
                  sumber_dana: apbdForm.sumber_dana.trim() || undefined,
                  nomor_kontrak_lpse: apbdForm.nomor_kontrak_lpse.trim() || undefined,
                  kontraktor_pelaksana: apbdForm.kontraktor_pelaksana.trim() || undefined,
                  pejabat_pembuat_komitmen: apbdForm.pejabat_pembuat_komitmen.trim() || undefined,
                });
                broadcastProjectUpdate(updated);
                setIsEditingApbd(false);
                setApbdFeedback({ type: 'ok', text: 'Data APBD berhasil diperbarui.' });
              } catch (err: any) {
                setApbdFeedback({ type: 'err', text: err?.message || 'Gagal memperbarui data APBD.' });
              } finally {
                setIsSavingApbd(false);
              }
            };

            return (
              <div ref={drawerBodyRef} className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-6 scrollbar-thin animate-fade-in text-xs bg-white">
                {/* Section 1: Rincian Anggaran & Efisiensi LPSE */}
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-heading text-base font-bold text-[#0B1220] leading-snug">
                        Rincian Anggaran &amp; Efisiensi LPSE ({isAPBN ? 'APBN & APBD' : 'APBD'})
                      </h4>
                      <p className="text-[11px] text-[#64748B] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                          {isAPBN
                            ? `APBN Kementerian PUPR & APBD Kab. Lamongan · Tahun Anggaran ${getJakartaYear()}`
                            : `APBD Kabupaten Lamongan · Tahun Anggaran ${getJakartaYear()}`}
                        </span>
                        {apbdHistory.last_updated && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            Diperbarui {formatFullDateJakarta(apbdHistory.last_updated)}
                          </span>
                        )}
                      </p>
                    </div>
                    {canEditApbd && !isEditingApbd && (
                      isProjectLocked ? (
                        <span className="shrink-0 px-2 py-1 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-bold">
                          Terkunci (FHO)
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStartEditApbd}
                          className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0D7A5F] hover:bg-[#09614b] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit APBD</span>
                        </button>
                      )
                    )}
                  </div>

                  {apbdFeedback && (
                    <div className={`p-2.5 rounded-xl text-[11px] font-semibold ${apbdFeedback.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
                      {apbdFeedback.text}
                    </div>
                  )}

                  {isEditingApbd && (
                    <form onSubmit={handleSaveApbd} className="p-3.5 rounded-xl bg-[#F0FAF6] border border-[#0D7A5F]/30 space-y-2.5">
                      <div className="text-[11px] font-bold text-[#0D7A5F]">
                        Ubah Data APBD Proyek Ini
                      </div>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-semibold text-slate-600">Pagu Anggaran (Rp)</span>
                        <input
                          type="number"
                          min={0}
                          required
                          value={apbdForm.anggaran}
                          onChange={(e) => setApbdForm((prev) => ({ ...prev, anggaran: Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-semibold text-slate-600">Sumber Dana</span>
                        <input
                          type="text"
                          value={apbdForm.sumber_dana}
                          onChange={(e) => setApbdForm((prev) => ({ ...prev, sumber_dana: e.target.value }))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-semibold text-slate-600">Nomor Kontrak LPSE</span>
                        <input
                          type="text"
                          value={apbdForm.nomor_kontrak_lpse}
                          onChange={(e) => setApbdForm((prev) => ({ ...prev, nomor_kontrak_lpse: e.target.value }))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-semibold text-slate-600">Kontraktor Pelaksana</span>
                        <input
                          type="text"
                          value={apbdForm.kontraktor_pelaksana}
                          onChange={(e) => setApbdForm((prev) => ({ ...prev, kontraktor_pelaksana: e.target.value }))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-semibold text-slate-600">PPK</span>
                        <input
                          type="text"
                          value={apbdForm.pejabat_pembuat_komitmen}
                          onChange={(e) => setApbdForm((prev) => ({ ...prev, pejabat_pembuat_komitmen: e.target.value }))}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </label>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsEditingApbd(false)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingApbd}
                          className="px-3 py-1.5 rounded-lg bg-[#0D7A5F] hover:bg-[#09614b] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          {isSavingApbd ? 'Menyimpan...' : 'Simpan APBD'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-3.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#525C6D]">Pagu anggaran awal</span>
                        <span className="font-bold text-[#0B1220] tabular-nums">Rp {paguMiliar} Miliar</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div className="h-full rounded-full bg-[#CBD5E1]" style={{ width: '100%' }} />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#525C6D]">Nilai kontrak terkoreksi</span>
                        <span className="font-bold text-[#0B1220] tabular-nums">Rp {kontrakMiliar} Miliar</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div className="h-full rounded-full bg-[#184C78]" style={{ width: '94%' }} />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#525C6D]">Realisasi pembayaran tahap ini ({currentProject.progres_persen}%)</span>
                        <span className="font-bold text-[#0B1220] tabular-nums">Rp {realisasiMiliar} Miliar</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#176B39] transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, currentProject.progres_persen))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EEF2F8] flex items-center justify-between gap-2">
                    <span className="text-[#525C6D]">Efisiensi lewat tender terbuka</span>
                    <span className="font-bold text-[#176B39]">Hemat 6.0%</span>
                  </div>
                </div>

                {/* Section 2: Penyedia jasa & tim teknis */}
                <div className="pt-5 border-t border-[#EEF2F8] space-y-3">
                  <h4 className="font-heading text-sm font-bold text-[#0B1220]">
                    Penyedia jasa &amp; tim teknis
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Kontraktor pelaksana</span>
                      <span className="font-bold text-[#0B1220] mt-0.5 block">{tech.kontraktor_pelaksana}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Konsultan pengawas</span>
                      <span className="font-bold text-[#0B1220] mt-0.5 block">{tech.konsultan_pengawas}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Kepala mandor / site manager</span>
                      <span className="font-bold text-[#0B1220] mt-0.5 block">{tech.kepala_mandor}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Pejabat Pembuat Komitmen (PPK)</span>
                      <span className="font-bold text-[#0B1220] mt-0.5 block">{tech.pejabat_pembuat_komitmen}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Instansi penanggung jawab</span>
                      <span className="font-bold text-[#0B1220] mt-0.5 block">{tech.instansi_penanggung_jawab}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#64748B] block">Nomor kontrak LPSE</span>
                      <span className="font-mono font-bold text-[#0B1220] mt-0.5 block break-all">{tech.nomor_kontrak_lpse}</span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[11px] text-[#64748B] block">Sumber pembiayaan</span>
                      <span className="font-bold text-[#0B1220] mt-0.5 block">{tech.sumber_dana}</span>
                    </div>
                  </div>
                </div>

                {/* Section 3: Riwayat perubahan anggaran (publik, hanya baca) */}
                <div className="pt-5 border-t border-[#EEF2F8] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-heading text-sm font-bold text-[#0B1220]">
                      Riwayat perubahan anggaran
                    </h4>
                    <span className="text-[10px] font-semibold text-[#64748B]">
                      Hanya baca
                    </span>
                  </div>
                  {apbdHistory.items.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      Belum ada perubahan anggaran atau kontrak yang tercatat.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EEF2F8] border border-[#E2E8F0] rounded-xl overflow-hidden">
                      {apbdHistory.items.map((item) => (
                        <div key={item.id} className="p-3 bg-white space-y-1 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-bold text-[#0B1220]">{item.field}</span>
                            <span className="text-[10px] text-[#64748B] tabular-nums">
                              {item.tanggal ? formatFullDateJakarta(item.tanggal) : '-'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#334155] tabular-nums break-words">
                            <span className="text-[#64748B]">{item.nilai_lama}</span>
                            <span className="mx-1.5 text-[#94A3B8]">→</span>
                            <span className="font-bold text-[#0B1220]">{item.nilai_baru}</span>
                          </div>
                          <div className="text-[11px] text-[#475569] leading-relaxed">
                            Alasan: {item.alasan}
                          </div>
                          <div className="text-[10px] text-[#64748B]">
                            Instansi: {item.instansi}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section 4: Legalitas & sertifikasi teknis */}
                <div className="pt-5 border-t border-[#EEF2F8] space-y-2.5">
                  <h4 className="font-heading text-sm font-bold text-[#0B1220]">
                    Legalitas &amp; sertifikasi teknis
                  </h4>
                  <div className="divide-y divide-[#EEF2F8] text-xs">
                    <div className="py-2 flex items-center justify-between gap-3">
                      <span className="text-[#525C6D]">Dokumen Amdal / UKL-UPL</span>
                      <span className="text-[#176B39] font-semibold inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Terverifikasi DLH</span>
                      </span>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-3">
                      <span className="text-[#525C6D]">Surat Perintah Mulai Kerja (SPMK)</span>
                      <span className="text-[#0B1220] font-bold shrink-0">
                        {formatFullDateJakarta(currentProject.tanggal_mulai, 'Belum ditetapkan')}
                      </span>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-3">
                      <span className="text-[#525C6D]">Uji tekan mutu beton / aspal</span>
                      <span className="text-[#176B39] font-semibold inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Lolos Lab PU</span>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDetailTab('ringkasan');
                    if (drawerBodyRef.current) {
                      drawerBodyRef.current.scrollTop = 0;
                    }
                  }}
                  className="w-full py-2.5 bg-[#184C78] hover:bg-[#12395b] text-white font-bold rounded-full text-xs transition-colors cursor-pointer"
                >
                  ← Kembali ke Ringkasan Proyek
                </button>
              </div>
            );
          })()}

          {/* Tab 3: Form Aduan Warga (Lapor Langsung dari Sidebar) */}
          {detailTab === 'aduan' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 scrollbar-thin animate-fade-in text-xs bg-white">
              {reportSent ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-2 animate-fade-in">
                  <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto">
                    <Check className="w-5 h-5" />
                  </div>
                  <h4 className="font-bold text-emerald-800 text-sm">Aduan Berhasil Terkirim!</h4>
                  <p className="text-emerald-700 text-[11px]">
                    Laporan telah dicatat ke sistem dan tiket pelacakan telah diterbitkan untuk tim pengawas lapangan.
                  </p>
                </div>
              ) : (() => {
                let existingReportInMap: any = null;
                try {
                  const saved = localStorage.getItem('civictrack_submitted_reports');
                  if (saved) {
                    const list = JSON.parse(saved);
                    existingReportInMap = list.find((item: any) => item.proyek_id === currentProject.id) || null;
                  }
                } catch { }

                if (existingReportInMap) {
                  const repStatus = String(existingReportInMap.status || 'menunggu').toLowerCase();
                  const isDone = repStatus === 'selesai' || repStatus === 'ditanggapi' || Boolean(existingReportInMap.tanggapan_dinas);
                  const isProcessing = repStatus === 'diproses';
                  const canEdit = !isDone && !isProcessing;

                  return (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                      <div>
                        <p className="text-xs text-[#64748B]">Aduan Anda untuk proyek ini</p>
                        <h4 className="font-heading text-xl font-bold text-[#0B1220] leading-snug mt-0.5">
                          {existingReportInMap.judul}
                        </h4>
                        <p className="text-xs text-[#525C6D] mt-0.5">
                          {isDone
                            ? 'Sudah ditanggapi dinas'
                            : isProcessing
                              ? 'Sedang diproses dinas'
                              : 'Menunggu tanggapan dinas'}
                        </p>
                      </div>

                      {/* 3-Step Horizontal Bar Stepper */}
                      <div className="grid grid-cols-3 gap-2.5 pt-1">
                        <div className="space-y-1.5">
                          <div className="h-1 rounded-full bg-[#7C3A06]" />
                          <div className="text-[11px] font-bold text-[#0B1220]">1. Terkirim</div>
                          <div className="text-[10.5px] text-[#64748B] leading-snug">Diteruskan ke PPK dinas</div>
                        </div>
                        <div className="space-y-1.5">
                          <div
                            className={`h-1 rounded-full ${
                              isDone ? 'bg-[#176B39]' : 'bg-[#E59400]'
                            }`}
                          />
                          <div className="text-[11px] font-bold text-[#0B1220]">
                            {isDone ? '2. Ditelaah' : isProcessing ? '2. Diproses' : '2. Menunggu'}
                          </div>
                          <div className="text-[10.5px] text-[#64748B] leading-snug">
                            {canEdit ? 'Aduan masih bisa diedit' : 'Sedang ditindaklanjuti'}
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div
                            className={`h-1 rounded-full ${
                              isDone ? 'bg-[#176B39]' : 'bg-[#E2E8F0]'
                            }`}
                          />
                          <div className={`text-[11px] font-bold ${isDone ? 'text-[#0B1220]' : 'text-[#525C6D]'}`}>
                            3. Ditanggapi
                          </div>
                          <div className="text-[10.5px] text-[#64748B] leading-snug">Tindak lanjut dari dinas</div>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenDashboard) {
                              onOpenDashboard();
                            } else {
                              onOpenAuth('login');
                            }
                          }}
                          className="px-4 py-2.5 rounded-xl bg-[#7C3A06] hover:bg-[#632e05] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          Lihat tindak lanjut
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenDashboard) {
                                onOpenDashboard();
                              } else {
                                onOpenAuth('login');
                              }
                            }}
                            className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#F8FAFC] text-[#0B1220] border border-[#DCE0E6] text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Edit aduan
                          </button>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#EEF2F8] text-[11px] text-[#64748B] leading-relaxed">
                        Setiap warga hanya bisa memiliki <strong className="text-[#0B1220]">1 aduan aktif per proyek</strong>. Anda juga bisa memantaunya di Dashboard Warga.
                      </div>
                    </div>
                  );
                }

                return (
                                                      <form onSubmit={handleReportSubmit} className="space-y-3">
                                                        <div>
                                                          <label className="font-bold text-slate-700 block mb-1">Kategori Aduan</label>
                                                          <select
                                                            value={reportCategory}
                                                            onChange={(e) => setReportCategory(e.target.value)}
                                                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
                                                          >
                                                            <option value="keterlambatan">Keterlambatan Pengerjaan Fisik</option>
                                                            <option value="kerusakan">Jalan Rusak / Kualitas Aspal Buruk</option>
                                                            <option value="lalu_lintas">Kemacetan / Pengalihan Rute Terganggu</option>
                                                            <option value="debu">Debu &amp; Dampak Lingkungan Warga</option>
                                                          </select>
                                                        </div>

                                                        <div>
                                                          <label className="font-bold text-slate-700 block mb-1">Judul Laporan</label>
                                                          <input
                                                            type="text"
                                                            required
                                                            value={reportTitle}
                                                            onChange={(e) => setReportTitle(e.target.value)}
                                                            placeholder="Contoh: Aspal bergelombang di km 2"
                                                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-[#2563EB]"
                                                          />
                                                        </div>

                                                        <div>
                                                          <label className="font-bold text-slate-700 block mb-1">Detail Keterangan</label>
                                                          <textarea
                                                            required
                                                            rows={4}
                                                            value={reportDesc}
                                                            onChange={(e) => setReportDesc(e.target.value)}
                                                            placeholder="Jelaskan kondisi riil lapangan secara singkat dan jelas..."
                                                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-[#2563EB]"
                                                          />
                                                        </div>

                                                        <button
                                                          type="submit"
                                                          className="w-full py-2.5 bg-[#184C78] hover:bg-[#0f3252] text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                                                        >
                                                          <Send className="w-3.5 h-3.5" />
                                                          <span>Kirimkan Aduan ke Dinas</span>
                                                        </button>
                                                      </form>
                                                    );
                                                  })()}

              <div className="flex items-start gap-2 pt-1 text-[11px] text-[#64748B] leading-relaxed">
                <Info className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                <p>
                  Kanal aduan ini untuk kendala lapangan, keterlambatan fisik, atau gangguan akses lalu lintas. Laporan langsung diteruskan ke PPK dinas terkait.
                </p>
              </div>
                                                </div>
                                              )}
                                            </aside>

                                            {/* ── FLOATING MAP CONTROLS (Desktop: Right Corner, Mobile: Above Sheet & Compact) ── */}
                                            {!(isMobileViewport && ((isDetailPanelOpen && detailSheetSnap === 'full') || !isSidebarCollapsed)) && (
                                              <div
                                                className={`absolute z-[1000] flex flex-col gap-2 transition-all duration-300 lg:duration-500 right-4 ${
                                                  isMobileViewport
                                                    ? isDetailPanelOpen
                                                      ? detailSheetSnap === 'peek'
                                                        ? 'bottom-[max(196px,calc(26dvh+16px))]'
                                                        : 'bottom-[calc(55dvh+16px)]'
                                                      : 'bottom-8'
                                                    : isDetailPanelOpen
                                                      ? 'bottom-5 lg:right-[500px] xl:right-[560px]'
                                                      : 'bottom-5 lg:right-4'
                                                }`}
                                              >
                                                {/* Mobile compact menu "Lainnya" untuk kontrol sekunder */}
                                                {isMobileViewport && isMobileMoreControlsOpen && (
                                                  <div className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xl p-1.5 flex flex-col gap-1.5 mb-1">
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        handleFitAllLamongan();
                                                        setIsMobileMoreControlsOpen(false);
                                                      }}
                                                      className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#184C78] hover:bg-slate-100 flex items-center gap-2 whitespace-nowrap cursor-pointer"
                                                    >
                                                      <Compass className="w-4 h-4 shrink-0" />
                                                      <span>Seluruh Lamongan</span>
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setShowBoundaryPolygons(!showBoundaryPolygons);
                                                        setIsMobileMoreControlsOpen(false);
                                                      }}
                                                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                                                        showBoundaryPolygons
                                                          ? 'bg-[#2563EB] text-white'
                                                          : 'text-slate-700 hover:bg-slate-100'
                                                      }`}
                                                    >
                                                      <Building2 className="w-4 h-4 shrink-0" />
                                                      <span>Batas Kecamatan</span>
                                                    </button>
                                                  </div>
                                                )}

                                                {/* Fokus Seluruh Wilayah Kab. Lamongan (Desktop) */}
                                                <button
                                                  onClick={handleFitAllLamongan}
                                                  className="hidden lg:flex w-10 h-10 bg-white/95 backdrop-blur-md hover:bg-[#184C78] hover:text-white border border-slate-200/90 rounded-2xl shadow-md items-center justify-center text-[#184C78] transition-all active:scale-95 cursor-pointer group"
                                                  title="Tampilkan Seluruh Wilayah Kab. Lamongan (27 Kecamatan)"
                                                >
                                                  <Compass className="w-4 h-4 group-hover:rotate-45 transition-transform" />
                                                </button>

                                                {/* Toggle Satellite / Standard Layer (Desktop & Mobile) */}
                                                <button
                                                  onClick={() => setActiveLayer(activeLayer === 'standard' ? 'satellite' : 'standard')}
                                                  className={`min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:w-10 lg:h-10 rounded-2xl shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer border ${activeLayer === 'satellite'
                                                    ? 'bg-[#184C78] text-white border-[#184C78]'
                                                    : 'bg-white/95 backdrop-blur-md hover:bg-white text-[#184C78] border-slate-200/90'
                                                    }`}
                                                  title="Ganti Layer Peta (Standard / Satelit)"
                                                  aria-label="Ganti Layer Peta"
                                                >
                                                  <Layers className="w-4 h-4" />
                                                </button>

                                                {/* Toggle District Boundary Polygons (Desktop) */}
                                                <button
                                                  onClick={() => setShowBoundaryPolygons(!showBoundaryPolygons)}
                                                  className={`hidden lg:flex w-10 h-10 rounded-2xl shadow-md items-center justify-center transition-transform active:scale-95 cursor-pointer border ${showBoundaryPolygons
                                                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                                    : 'bg-white/95 backdrop-blur-md hover:bg-white text-slate-700 border-slate-200/90'
                                                    }`}
                                                  title="Tampilkan / Sembunyikan Poligon Batas Kecamatan"
                                                >
                                                  <Building2 className="w-4 h-4" />
                                                </button>

                                                {/* My Location GPS (Desktop & Mobile) */}
                                                <button
                                                  onClick={handleCenterUserLocation}
                                                  className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:w-10 lg:h-10 bg-white/95 backdrop-blur-md hover:bg-white border border-slate-200/90 rounded-2xl shadow-md flex items-center justify-center text-[#184C78] transition-transform active:scale-95 cursor-pointer"
                                                  title="Pusatkan ke Lokasi Saya (GPS)"
                                                  aria-label="Pusatkan ke Lokasi Saya"
                                                >
                                                  <Navigation className="w-4 h-4 text-[#2563EB]" />
                                                </button>

                                                {/* Lainnya button (Mobile only) */}
                                                <button
                                                  type="button"
                                                  onClick={() => setIsMobileMoreControlsOpen((v) => !v)}
                                                  className="lg:hidden min-w-[44px] min-h-[44px] bg-white/95 backdrop-blur-md hover:bg-white border border-slate-200/90 rounded-2xl shadow-md flex items-center justify-center text-[#184C78] cursor-pointer"
                                                  title="Kontrol peta lainnya"
                                                  aria-label="Kontrol peta lainnya"
                                                >
                                                  <MoreHorizontal className="w-4 h-4" />
                                                </button>

                                                {/* Zoom In & Out (Desktop only; mobile uses pinch zoom) */}
                                                <div className="hidden lg:flex bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl shadow-md flex-col overflow-hidden">
                                                  <button
                                                    onClick={handleZoomIn}
                                                    className="w-10 h-9 flex items-center justify-center text-[#184C78] hover:bg-slate-100 transition-colors border-b border-slate-100 cursor-pointer"
                                                    title="Perbesar Peta"
                                                  >
                                                    <Plus className="w-4 h-4" />
                                                  </button>
                                                  <button
                                                    onClick={handleZoomOut}
                                                    className="w-10 h-9 flex items-center justify-center text-[#184C78] hover:bg-slate-100 transition-colors cursor-pointer"
                                                    title="Perkecil Peta"
                                                  >
                                                    <Minus className="w-4 h-4" />
                                                  </button>
                                                </div>
                                              </div>
                                            )}
                                          </div>

                                          {/* MODAL GALERI & REKAP KESELURUHAN DOKUMENTASI PUBLIK (FOTO & VIDEO) */}
                                          {isGalleryModalOpen && currentProject && (() => {
                                            const allDocs = getAllProjectDocumentation(currentProject.id, currentProject.nama_proyek, currentProject.foto_url);
                                            const filteredDocs = allDocs.filter((doc) => {
                                              if (galleryFilter === 'foto') return doc.tipe_file !== 'video';
                                              if (galleryFilter === 'video') return doc.tipe_file === 'video';
                                              return true;
                                            });
                                            const photoCount = allDocs.filter((d) => d.tipe_file !== 'video').length;
                                            const videoCount = allDocs.filter((d) => d.tipe_file === 'video').length;

                                            return (
                                              <div
                                                className="fixed inset-0 z-[9999] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-fade-in"
                                                onClick={() => setIsGalleryModalOpen(false)}
                                              >
                                                <div
                                                  className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
                                                  onClick={(e) => e.stopPropagation()}
                                                >
                                                  {/* Modal Header */}
                                                  <div className="bg-gradient-to-r from-[#184C78] via-[#1f5f96] to-[#2980B9] text-white p-4 sm:p-5 flex items-start justify-between gap-4">
                                                    <div className="space-y-1">
                                                      <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="bg-white/20 backdrop-blur-md text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex items-center gap-1 border border-white/20">
                                                          <Radio className="w-2.5 h-2.5 text-emerald-300 animate-pulse" />
                                                          Rekap Publik Transparan
                                                        </span>
                                                        <span className="text-[11px] text-blue-100 font-medium">
                                                          Total {allDocs.length} Media Terarsip
                                                        </span>
                                                      </div>
                                                      <h3 className="font-heading font-bold text-base sm:text-lg text-white leading-snug">
                                                        {currentProject.nama_proyek}
                                                      </h3>
                                                      <p className="text-xs text-blue-100/90 flex items-center gap-1.5">
                                                        <span>Arsip Keseluruhan Dokumentasi Lapangan (Foto & Video)</span>
                                                        <span>&bull;</span>
                                                        <span>{currentProject.nama_wilayah || 'Kabupaten Lamongan'}</span>
                                                      </p>
                                                    </div>
                                                    <button
                                                      type="button"
                                                      onClick={() => setIsGalleryModalOpen(false)}
                                                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                                                      title="Tutup (Esc)"
                                                    >
                                                      <X className="w-5 h-5" />
                                                    </button>
                                                  </div>

                                                  {/* Filter Tabs & Quick Actions */}
                                                  <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                                                    <div className="flex items-center gap-1.5">
                                                      <button
                                                        type="button"
                                                        onClick={() => setGalleryFilter('semua')}
                                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${galleryFilter === 'semua'
                                                          ? 'bg-[#184C78] text-white shadow-xs'
                                                          : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                                                          }`}
                                                      >
                                                        <Layers className="w-3.5 h-3.5" />
                                                        <span>Semua ({allDocs.length})</span>
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => setGalleryFilter('foto')}
                                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${galleryFilter === 'foto'
                                                          ? 'bg-[#184C78] text-white shadow-xs'
                                                          : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                                                          }`}
                                                      >
                                                        <Camera className="w-3.5 h-3.5" />
                                                        <span>Foto ({photoCount})</span>
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => setGalleryFilter('video')}
                                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${galleryFilter === 'video'
                                                          ? 'bg-[#184C78] text-white shadow-xs'
                                                          : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                                                          }`}
                                                      >
                                                        <Film className="w-3.5 h-3.5" />
                                                        <span>Video ({videoCount})</span>
                                                      </button>
                                                    </div>

                                                    <a
                                                      href={getGoogleStreetViewUrl(Number(currentProject.latitude) || -7.1197, Number(currentProject.longitude) || 112.4150)}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      className="text-xs font-semibold text-[#184C78] hover:text-[#0f3252] flex items-center gap-1 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200 transition-colors"
                                                    >
                                                      <Compass className="w-3.5 h-3.5 text-[#2980B9]" />
                                                      <span>Buka Street View 360°</span>
                                                      <ExternalLink className="w-3 h-3 opacity-70" />
                                                    </a>
                                                  </div>

                                                  {/* Media Grid Scrollable */}
                                                  <div className="flex-1 overflow-y-auto p-4 sm:p-6 scrollbar-thin">
                                                    {filteredDocs.length === 0 ? (
                                                      <div className="text-center py-12 flex flex-col items-center justify-center">
                                                        <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                                                          {galleryFilter === 'video' ? <Film className="w-7 h-7" /> : <Camera className="w-7 h-7" />}
                                                        </div>
                                                        <p className="font-bold text-slate-700 text-sm">
                                                          {galleryFilter === 'video'
                                                            ? 'Belum ada video dokumentasi untuk proyek ini'
                                                            : 'Belum ada foto dokumentasi untuk proyek ini'}
                                                        </p>
                                                        <p className="text-xs text-slate-500 mt-1 max-w-sm">
                                                          Pihak pengawas lapangan dapat mengunggah berkas video & foto baru melalui dashboard penanggung jawab.
                                                        </p>
                                                      </div>
                                                    ) : (
                                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                                        {filteredDocs.map((doc) => {
                                                          const isVideo = doc.tipe_file === 'video';
                                                          return (
                                                            <div
                                                              key={doc.id}
                                                              className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs hover:shadow-md transition-shadow flex flex-col"
                                                            >
                                                              {/* Visual Media Container */}
                                                              <div className="relative h-44 bg-slate-900 overflow-hidden group">
                                                                {isVideo ? (
                                                                  <video
                                                                    src={doc.foto_url}
                                                                    controls
                                                                    preload="metadata"
                                                                    className="w-full h-full object-cover"
                                                                  />
                                                                ) : (
                                                                  <div
                                                                    className="w-full h-full cursor-zoom-in relative"
                                                                    onClick={() => setSelectedMediaPreview(doc)}
                                                                    title="Klik untuk memperbesar foto"
                                                                  >
                                                                    <img
                                                                      src={doc.foto_url}
                                                                      alt={doc.judul}
                                                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                                    />
                                                                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-semibold">
                                                                      <span>Perbesar Foto 🔍</span>
                                                                    </div>
                                                                  </div>
                                                                )}

                                                                {/* Floating Media Tag */}
                                                                <div className="absolute top-2.5 left-2.5 pointer-events-none">
                                                                  <span className="bg-black/75 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-md border border-white/10">
                                                                    {isVideo ? (
                                                                      <>
                                                                        <Film className="w-3 h-3 text-amber-400" />
                                                                        <span>Video Dokumentasi</span>
                                                                      </>
                                                                    ) : (
                                                                      <>
                                                                        <Camera className="w-3 h-3 text-cyan-400" />
                                                                        <span>Foto Lapangan</span>
                                                                      </>
                                                                    )}
                                                                  </span>
                                                                </div>

                                                                <div className="absolute top-2.5 right-2.5 pointer-events-none">
                                                                  <span className="bg-black/70 backdrop-blur-md text-slate-200 text-[9.5px] font-mono px-2 py-0.5 rounded-full">
                                                                    {doc.tanggal_unggah}
                                                                  </span>
                                                                </div>
                                                              </div>

                                                              {/* Media Details */}
                                                              <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5 bg-white">
                                                                <div className="space-y-1">
                                                                  <span className="inline-block text-[10px] font-bold text-[#184C78] bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200/60">
                                                                    {doc.nama_tahap || 'Pekerjaan Lapangan'}
                                                                  </span>
                                                                  <h4 className="font-heading font-bold text-xs text-slate-900 line-clamp-2 leading-snug">
                                                                    {doc.judul}
                                                                  </h4>
                                                                  {doc.deskripsi && (
                                                                    <p className="text-[11px] text-slate-600 line-clamp-3 leading-relaxed italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                                                                      "{doc.deskripsi}"
                                                                    </p>
                                                                  )}
                                                                </div>

                                                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                                                                  <span className="truncate max-w-[170px]" title={doc.diunggah_oleh}>
                                                                    Pengunggah: <strong className="text-slate-700">{doc.diunggah_oleh}</strong>
                                                                  </span>
                                                                  {!isVideo && (
                                                                    <button
                                                                      type="button"
                                                                      onClick={() => setSelectedMediaPreview(doc)}
                                                                      className="text-[#184C78] hover:text-[#0f3252] font-bold text-[10.5px] underline cursor-pointer"
                                                                    >
                                                                      Perbesar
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

                                                  {/* Modal Footer */}
                                                  <div className="bg-slate-50 border-t border-slate-200 p-4 px-6 flex items-center justify-between flex-wrap gap-2">
                                                    <p className="text-xs text-slate-500">
                                                      Transparansi Dokumentasi Fisik & Spasial &bull; Pemerintah Kabupaten Lamongan
                                                    </p>
                                                    <button
                                                      type="button"
                                                      onClick={() => setIsGalleryModalOpen(false)}
                                                      className="px-5 py-2 bg-[#184C78] hover:bg-[#0f3252] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-sm"
                                                    >
                                                      Tutup Rekap
                                                    </button>
                                                  </div>
                                                </div>
                                              </div>
                                            );
                                          })()}

                                          {/* LIGHTBOX PREVIEW MODAL FOR ZOOMED PHOTO */}
                                          {selectedMediaPreview && (
                                            <div
                                              className="fixed inset-0 z-[10000] bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in"
                                              onClick={() => setSelectedMediaPreview(null)}
                                            >
                                              <div
                                                className="max-w-4xl w-full flex flex-col items-center gap-3"
                                                onClick={(e) => e.stopPropagation()}
                                              >
                                                <div className="w-full flex items-center justify-between text-white px-1">
                                                  <div className="space-y-0.5">
                                                    <span className="text-[11px] font-bold text-cyan-300">
                                                      {selectedMediaPreview.nama_tahap || 'Dokumentasi Lapangan'}
                                                    </span>
                                                    <h4 className="font-bold text-sm sm:text-base leading-snug">
                                                      {selectedMediaPreview.judul}
                                                    </h4>
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={() => setSelectedMediaPreview(null)}
                                                    className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
                                                    title="Tutup (Esc)"
                                                  >
                                                    <X className="w-5 h-5" />
                                                  </button>
                                                </div>

                                                <div className="w-full max-h-[75vh] flex items-center justify-center overflow-hidden rounded-2xl bg-black border border-white/20 shadow-2xl">
                                                  <img
                                                    src={selectedMediaPreview.foto_url}
                                                    alt={selectedMediaPreview.judul}
                                                    className="max-w-full max-h-[75vh] object-contain"
                                                  />
                                                </div>

                                                <div className="w-full bg-white/10 backdrop-blur-md text-white p-3 rounded-xl border border-white/15 text-xs flex items-center justify-between flex-wrap gap-2">
                                                  <span className="italic text-slate-200">
                                                    "{selectedMediaPreview.deskripsi || 'Dokumentasi terverifikasi pengawas dinas.'}"
                                                  </span>
                                                  <span className="text-slate-300 font-mono text-[11px]">
                                                    {selectedMediaPreview.tanggal_unggah} &bull; {selectedMediaPreview.diunggah_oleh}
                                                  </span>
                                                </div>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                        );
};
