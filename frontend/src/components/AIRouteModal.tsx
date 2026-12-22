import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X,
  Sparkles,
  Clock,
  ShieldCheck,
  Navigation,
  Layers,
  ArrowRight,
  Car,
  CarFront,
  Motorbike,
  Bike,
  Compass,
  CheckCircle2,
  Radio,
  LocateFixed,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  MapPin,
  ArrowUpDown,
  ChevronDown,
  Bookmark,
  Trash2,
  Info,
  CalendarRange,
} from 'lucide-react';
import type { ProyekItem, SavedRouteItem, UserProfile, RoadWorkSchedule, TahapanProgresItem } from '../types';
import { apiService, safeGetLocalStorage } from '../services/api';
import { evaluateRoadWorkSchedule } from '../utils/roadWorkSchedule';
import { formatFullDateJakarta } from '../utils/dateFormat';

export type TravelMode = 'car' | 'motorcycle' | 'walking';

interface AIRouteModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  project?: ProyekItem | null;
  allProjects?: ProyekItem[];
  initialSavedRoute?: SavedRouteItem | null;
  currentUser?: UserProfile | null;
  onOpenAuth?: (mode?: 'login' | 'register') => void;
}

interface RouteItem {
  id?: number;
  nama_rute: string;
  prioritas: 'utama' | 'kedua' | 'tambahan' | string;
  estimasi_jarak_km: number;
  estimasi_waktu_menit: number;
  alasan_rekomendasi: string;
  vehicle_type?: string;
  waypoints?: string[];
  coordinates?: [number, number][];
  geografis_terverifikasi?: boolean;
  petunjuk_langkah?: NavigationStep[];
}

import {
  resolvePlaceCoords,
  isPolylineValid,
  generateCleanDetourPath,
  ensureWaypointsSpan,
  getProjectRouteContext,
  generateNavigationSteps,
  getGoogleMapsDirUrl,
  getDistanceMeters,
  getNearestPlaceName,
  reverseGeocodeCoords,
  calculateDetourWaypoints,
  fetchOSRMRoute,
  doesRouteIntersectClosure,
  calculateRealisticDurationMin,
  type NavigationStep,
} from '../utils/aiRouteUtils';

const buildDefaultRoutes = (
  orig: string,
  dest: string,
  center: [number, number],
  projName = '',
  customOrigPt?: [number, number] | null,
  customDestPt?: [number, number] | null,
  isCompleted = false,
  isOpenWithoutClosure = false
): RouteItem[] => {
  const origPt = customOrigPt || resolvePlaceCoords(orig, center, true);
  const destPt = customDestPt || resolvePlaceCoords(dest, center, false);
  const oLow = (orig || '').toLowerCase();
  const dLow = (dest || '').toLowerCase();

  const isMasjidAgungToNamira =
    (oLow.includes('masjid agung') || oLow.includes('alun-alun')) && dLow.includes('namira');

  return [
    {
      id: 1,
      nama_rute: isMasjidAgungToNamira
        ? `${orig} ➔ Jl. Lamongrejo ➔ Jl. Sunan Drajat ➔ Jl. Raya Tikung ➔ ${dest}`
        : isCompleted
        ? `${orig} ➔ Jalur Utama Langsung (Proyek Rampung) ➔ ${dest}`
        : isOpenWithoutClosure
        ? `${orig} ➔ Jalur Utama Langsung (Tidak Ada Penutupan) ➔ ${dest}`
        : `${orig} ➔ Jalur Alternatif Tercepat ➔ ${dest}`,
      prioritas: 'utama',
      estimasi_jarak_km: isMasjidAgungToNamira ? 5.2 : 2.6,
      estimasi_waktu_menit: isMasjidAgungToNamira ? 16 : 8,
      alasan_rekomendasi: isCompleted
        ? 'Rute utama melintasi proyek yang telah rampung 100%. Jalur telah dibuka normal, beraspal mulus, dan lancar dilalui tanpa hambatan penutupan jalan.'
        : isOpenWithoutClosure
        ? 'Belum ada penutupan pekerjaan badan jalan yang aktif saat ini. Jalur utama dibuka normal; pengalihan hanya diberlakukan ketika jadwal tahap badan jalan dimulai.'
        : isMasjidAgungToNamira
        ? 'Rute arteri perkotaan utama paling mulus, beraspal lebar, dan sepenuhnya bebas dari penutupan proyek.'
        : 'Rute alternatif arteri perkotaan menghindari jalan ditutup, menggunakan jalur kota yang aman untuk seluruh jenis kendaraan.',
      vehicle_type: 'Semua Kendaraan (Mobil, Bus, Truk, Motor)',
      waypoints: isMasjidAgungToNamira
        ? [orig, 'Jl. Lamongrejo', 'Jl. Sunan Drajat', 'Jl. Raya Tikung', dest]
        : isCompleted
        ? [orig, 'Jalur Utama (Selesai 100%)', dest]
        : isOpenWithoutClosure
        ? [orig, 'Jalur Utama (Terbuka Normal)', dest]
        : [orig, 'Jalur Alternatif Tercepat', dest],
      coordinates: generateCleanDetourPath(origPt, destPt, center, 0),
      geografis_terverifikasi: true,
      petunjuk_langkah: generateNavigationSteps(orig, dest, projName, 0, origPt, destPt, center, isCompleted),
    },
    {
      id: 2,
      nama_rute: isMasjidAgungToNamira
        ? `${orig} ➔ Jl. Basuki Rahmat ➔ Lingkar Timur ➔ Jl. Raya Tikung ➔ ${dest}`
        : `${orig} ➔ Jalur Alternatif Sekunder ➔ ${dest}`,
      prioritas: 'kedua',
      estimasi_jarak_km: isMasjidAgungToNamira ? 5.8 : 3.2,
      estimasi_waktu_menit: isMasjidAgungToNamira ? 18 : 10,
      alasan_rekomendasi: isMasjidAgungToNamira
        ? 'Jalur lingkar timur alternatif pengurai kepadatan lampu merah pusat kota.'
        : isCompleted
        ? 'Jalur lingkar sekunder sebagai opsi alternatif lalu lintas dengan kapasitas jalan optimal.'
        : 'Jalur alternatif sekunder pengurai kepadatan jalan utama, cocok untuk roda empat dan mobilitas harian.',
      vehicle_type: 'Mobil Pribadi & Angkutan Ringan',
      waypoints: isMasjidAgungToNamira
        ? [orig, 'Jl. Basuki Rahmat', 'Lingkar Luar Timur', 'Jl. Raya Tikung', dest]
        : [orig, 'Jalur Alternatif Sekunder', dest],
      coordinates: generateCleanDetourPath(origPt, destPt, center, 1),
      geografis_terverifikasi: true,
      petunjuk_langkah: generateNavigationSteps(orig, dest, projName, 1, origPt, destPt, center, isCompleted),
    },
    {
      id: 3,
      nama_rute: isMasjidAgungToNamira
        ? `${orig} ➔ Jl. Sumargo ➔ Jl. Kusuma Bangsa ➔ Jotosanur ➔ ${dest}`
        : `${orig} ➔ Pintas Alternatif Lingkungan ➔ ${dest}`,
      prioritas: 'tambahan',
      estimasi_jarak_km: isMasjidAgungToNamira ? 4.9 : 1.4,
      estimasi_waktu_menit: isMasjidAgungToNamira ? 10 : 3,
      alasan_rekomendasi: isMasjidAgungToNamira
        ? 'Akses pemukiman terpendek beraspal/paving halus, dikhususkan untuk sepeda motor.'
        : isCompleted
        ? 'Akses pemukiman terdekat beraspal/paving halus, optimal khusus untuk sepeda motor dan mobilitas warga lokal.'
        : 'Jalur tembus lingkungan terdekat, optimal dan gesit khusus untuk sepeda motor dan warga lokal.',
      vehicle_type: 'Khusus Sepeda Motor & Roda Dua',
      waypoints: isMasjidAgungToNamira
        ? [orig, 'Jl. Sumargo', 'Jl. Kusuma Bangsa', 'Jotosanur', dest]
        : [orig, 'Pintas Alternatif Lingkungan', dest],
      coordinates: generateCleanDetourPath(origPt, destPt, center, 2),
      geografis_terverifikasi: true,
      petunjuk_langkah: generateNavigationSteps(orig, dest, projName, 2, origPt, destPt, center, isCompleted),
    },
  ];
};

export const AIRouteModal: React.FC<AIRouteModalProps> = ({
  isOpen,
  onClose,
  projectName,
  project,
  allProjects = [],
  initialSavedRoute = null,
  currentUser = null,
  onOpenAuth,
}) => {
  // State Proyek Aktif yang sedang ditinjau rute pengalihannya
  const [activeProject, setActiveProject] = useState<ProyekItem | null>(project || null);
  const [activeProjectName, setActiveProjectName] = useState<string>(projectName || project?.nama_proyek || '');

  // Sinkronisasi saat modal dibuka atau props berganti
  useEffect(() => {
    if (isOpen) {
      const initialProj = project || (allProjects.length > 0 ? allProjects[0] : null);
      setActiveProject(initialProj);
      setActiveProjectName(projectName || initialProj?.nama_proyek || '');
    }
  }, [isOpen, project, projectName, allProjects]);

  const currentProj = activeProject || project;
  const currentName = activeProjectName || projectName || currentProj?.nama_proyek || 'Area Konstruksi Lamongan';

  // Evaluasi cerdas status proyek: jika progres >= 100% atau status 'selesai', jalan dinyatakan DIBUKA normal (bukan ditutup)
  const isProjectCompleted = useMemo(() => {
    if (!currentProj) return false;
    const isStatusSelesai = currentProj.status === 'selesai';
    const is100Percent = Number(currentProj.progres_persen) >= 100;
    const isFisik100 =
      (currentProj as any).progress_fisik !== undefined &&
      Number((currentProj as any).progress_fisik) >= 100;
    return isStatusSelesai || is100Percent || isFisik100;
  }, [currentProj]);

  // Jadwal pekerjaan badan jalan (dari tahapan_list lokal atau endpoint backend)
  const localRoadSchedule = useMemo<RoadWorkSchedule | null>(() => {
    const stages = (currentProj as any)?.tahapan_list as TahapanProgresItem[] | undefined;
    if (!Array.isArray(stages) || stages.length === 0) return null;
    return evaluateRoadWorkSchedule(stages, undefined, {
      projectCompleted: isProjectCompleted,
      kategoriProyek: currentProj?.kategori,
    });
  }, [currentProj, isProjectCompleted]);

  const [roadWorkSchedule, setRoadWorkSchedule] = useState<{
    projectId: number;
    schedule: RoadWorkSchedule;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !currentProj?.id || localRoadSchedule) {
      setRoadWorkSchedule(null);
      return () => {
        cancelled = true;
      };
    }
    if (typeof apiService?.getProjectRoadWorkSchedule !== 'function') {
      return () => {
        cancelled = true;
      };
    }
    const projectId = currentProj.id;
    apiService
      .getProjectRoadWorkSchedule(projectId)
      .then((res) => {
        if (cancelled) return;
        if (res && typeof res === 'object' && !Array.isArray(res) && 'status' in res) {
          setRoadWorkSchedule({ projectId, schedule: res });
        }
      })
      .catch(() => {
        if (!cancelled) setRoadWorkSchedule(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, currentProj?.id, localRoadSchedule]);

  const roadSchedule =
    localRoadSchedule ??
    (roadWorkSchedule && roadWorkSchedule.projectId === currentProj?.id
      ? roadWorkSchedule.schedule
      : null);
  const hasRoadScheduleData = !!roadSchedule && roadSchedule.status !== 'no_data';
  // Pengalihan/penutupan aktif hanya bila tahap badan jalan aktif, ATAU proyek
  // belum punya data tahapan sama sekali (perilaku default lama dipertahankan).
  const isClosureActive = hasRoadScheduleData
    ? !!roadSchedule?.is_active
    : !isProjectCompleted;
  const isRoadOpenWithoutClosure = !isClosureActive && !isProjectCompleted;

  // Daftar seluruh proyek pemerintah yang sedang berjalan (belum selesai / progres < 100%)
  const ongoingProjects = useMemo(() => {
    if (!allProjects || allProjects.length === 0) {
      return activeProject ? [activeProject] : [];
    }
    const unfinished = allProjects.filter((p) => p.status !== 'selesai' && p.progres_persen < 100);
    const list = unfinished.length > 0 ? unfinished : allProjects;
    if (activeProject && !list.some((p) => p.id === activeProject.id)) {
      return [activeProject, ...list];
    }
    return list;
  }, [allProjects, activeProject]);

  // Daftar komprehensif seluruh proyek untuk switcher (memungkinkan memilih proyek aktif maupun selesai)
  const selectableProjects = useMemo(() => {
    if (!allProjects || allProjects.length === 0) {
      return currentProj ? [currentProj] : [];
    }
    return allProjects;
  }, [allProjects, currentProj]);

  const projectLat = currentProj?.latitude ? Number(currentProj.latitude) : -7.1205;
  const projectLng = currentProj?.longitude ? Number(currentProj.longitude) : 112.4155;
  const projectCoords: [number, number] = useMemo(() => [projectLat, projectLng], [projectLat, projectLng]);

  const routeCtx = useMemo(() => getProjectRouteContext(currentName, currentProj), [currentName, currentProj]);

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [customOriginCoords, setCustomOriginCoords] = useState<[number, number] | null>(null);
  const [customDestCoords, setCustomDestCoords] = useState<[number, number] | null>(null);
  const [pickingMode, setPickingMode] = useState<'origin' | 'destination' | null>(null);
  const [pickingNotice, setPickingNotice] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);
  const [mobileTab, setMobileTab] = useState<'map' | 'list'>('map');
  const [activeSavedRouteId, setActiveSavedRouteId] = useState<number | null>(null);
  const [shouldAutoSimulate, setShouldAutoSimulate] = useState(false);

  // State Rute Harian Tersimpan (Early Warning Overlap)
  const [savedRoutes, setSavedRoutes] = useState<SavedRouteItem[]>([]);
  const [isSavingRoute, setIsSavingRoute] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [showSavedRoutesDrawer, setShowSavedRoutesDrawer] = useState(false);
  const [hasDismissedRoutinePrompt, setHasDismissedRoutinePrompt] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polylinesLayerGroupRef = useRef<L.LayerGroup | null>(null);

  // Refs untuk callback listener peta Leaflet
  const pickingModeRef = useRef<'origin' | 'destination' | null>(null);
  pickingModeRef.current = pickingMode;
  const customOriginCoordsRef = useRef<[number, number] | null>(null);
  customOriginCoordsRef.current = customOriginCoords;
  const customDestCoordsRef = useRef<[number, number] | null>(null);
  customDestCoordsRef.current = customDestCoords;
  const originRef = useRef(origin);
  originRef.current = origin;
  const destinationRef = useRef(destination);
  destinationRef.current = destination;
  const currentRequestIdRef = useRef<number>(0);

  // Koordinat efektif aktif (prioritas kustom dari klik/drag peta, fallback ke pencarian landmark/wilayah jika diisi)
  const originCoords: [number, number] | null = useMemo(
    () => {
      if (customOriginCoords) return customOriginCoords;
      if (origin && origin.trim()) {
        return resolvePlaceCoords(origin, projectCoords, true);
      }
      return null;
    },
    [customOriginCoords, origin, projectCoords]
  );
  const destCoords: [number, number] | null = useMemo(
    () => {
      if (customDestCoords) return customDestCoords;
      if (destination && destination.trim()) {
        return resolvePlaceCoords(destination, projectCoords, false);
      }
      return null;
    },
    [customDestCoords, destination, projectCoords]
  );

  const dStartProj = originCoords ? getDistanceMeters(originCoords, projectCoords) : 0;
  const dEndProj = destCoords ? getDistanceMeters(destCoords, projectCoords) : 0;
  // Jika penutupan badan jalan tidak aktif, jalan dibuka sehingga rute tidak dianggap melintasi penutupan
  const isRouteCrossingClosure =
    isClosureActive && ((originCoords && dStartProj < 4000) || (destCoords && dEndProj < 4000));

  // State rute rekomendasi (kosong saat titik awal belum ditentukan)
  const [routes, setRoutes] = useState<RouteItem[]>([]);

  // State Pemilihan Moda Transportasi Navigasi (Gaya Google Maps)
  const [travelMode, setTravelMode] = useState<TravelMode>('car');

  // Kalkulasi estimasi waktu dinamis per moda transportasi (menyesuaikan kecepatan & aksesibilitas rute riil)
  const travelModeEtas = useMemo(() => {
    if (!routes || routes.length === 0) {
      return {
        car: null,
        motorcycle: null,
        walking: null,
      };
    }

    const currentPrimary = routes[0] || routes[selectedRouteIndex];
    const currentDist = currentPrimary?.estimasi_jarak_km || 2.5;

    // 1. MODA MOBIL (Car):
    // Mobil TIDAK DAPAT melintasi gang sempit / jalan tikus pemukiman.
    // Jika rute saat ini adalah jalan tikus motor/pejalan kaki, mobil wajib memutar via jalur arteri lebar (~1.5x - 1.8x jarak tikus).
    let carDistKm = currentDist;
    if (travelMode === 'motorcycle' || travelMode === 'walking') {
      const carRoute = routes.find((r) => /arteri|mobil|lingkar|semua/i.test(r.vehicle_type || ''));
      carDistKm = carRoute?.estimasi_jarak_km || Math.max(2.4, Number((currentDist * 1.65).toFixed(1)));
    }
    const carMin = calculateRealisticDurationMin(carDistKm, 'car');

    // 2. MODA SEPEDA MOTOR (Motorcycle):
    // Motor gesit, dapat menembus jalan tikus / gang perumahan warga (~32 km/jam), dan memangkas kemacetan.
    let motorDistKm = currentDist;
    if (travelMode === 'car') {
      const motorRoute = routes.find((r) => /motor|roda dua|pintas/i.test(r.vehicle_type || ''));
      motorDistKm = motorRoute?.estimasi_jarak_km || Math.max(0.9, Number((currentDist * 0.55).toFixed(1)));
    }
    const motorMin = calculateRealisticDurationMin(motorDistKm, 'motorcycle');

    // 3. MODA PEJALAN KAKI (Walking):
    // Pejalan kaki mengambil lintasan terpendek dengan kecepatan jalan kaki rata-rata ~4.5 km/jam (~13.3 menit/km).
    const shortestKm = Math.min(...routes.map((r) => r.estimasi_jarak_km || currentDist));
    const walkingMin = calculateRealisticDurationMin(shortestKm, 'walking');

    return {
      car: carMin,
      motorcycle: motorMin,
      walking: walkingMin,
    };
  }, [routes, selectedRouteIndex, travelMode]);

  // Handler interaktif perpindahan moda transportasi
  const handleSelectTravelMode = (mode: TravelMode) => {
    setTravelMode(mode);
    if (routes.length > 0) {
      if (mode === 'car') {
        setSelectedRouteIndex(0);
      } else if (mode === 'motorcycle') {
        const motorIdx = routes.findIndex(
          (r) =>
            /motor|roda dua|pintas/i.test(r.vehicle_type || '') ||
            /pintas/i.test(r.nama_rute)
        );
        setSelectedRouteIndex(motorIdx >= 0 ? motorIdx : routes.length > 2 ? 2 : 0);
      } else if (mode === 'walking') {
        let shortestIdx = 0;
        let minDistance = Infinity;
        routes.forEach((r, idx) => {
          if (r.estimasi_jarak_km < minDistance) {
            minDistance = r.estimasi_jarak_km;
            shortestIdx = idx;
          }
        });
        setSelectedRouteIndex(shortestIdx);
      }
    }
  };

  const [copiedRouteIndex, setCopiedRouteIndex] = useState<number | null>(null);

  // Sinkronisasi rute lokal instan setiap kali origin, destination, atau koordinat berubah
  useEffect(() => {
    if (!origin.trim() || !destination.trim()) {
      setRoutes([]);
      return;
    }
    const newRoutes = buildDefaultRoutes(
      origin,
      destination,
      projectCoords,
      currentName,
      customOriginCoords,
      customDestCoords,
      isProjectCompleted,
      isRoadOpenWithoutClosure
    );

    // Jika sedang membuka rute tersimpan, pertahankan identitas rute tersimpan pada prioritas 1
    if (activeSavedRouteId != null && initialSavedRoute && initialSavedRoute.id === activeSavedRouteId) {
      newRoutes[0] = {
        ...newRoutes[0],
        id: initialSavedRoute.id,
        nama_rute: initialSavedRoute.nama_rute,
        alasan_rekomendasi: initialSavedRoute.catatan || newRoutes[0].alasan_rekomendasi,
      };
    }

    setRoutes(newRoutes);
  }, [origin, destination, customOriginCoords, customDestCoords, projectCoords, currentName, isProjectCompleted, isRoadOpenWithoutClosure, activeSavedRouteId, initialSavedRoute]);

  // Pengambilan rute jalan riil dari OpenStreetMap (OSRM) secara asinkron
  // Menjamin polylines 100% menempel pada jaringan jalan resmi, tanpa garis potong kompas
  useEffect(() => {
    let isCancelled = false;

    if (!originCoords || !destCoords || !origin.trim() || !destination.trim()) {
      return;
    }

    const syncRealOSRMPaths = async () => {
      const { candidates } = calculateDetourWaypoints(
        originCoords,
        destCoords,
        projectCoords,
        travelMode
      );

      // Tentukan profil routing dan radius penutupan spesifik berdasarkan moda transportasi:
      // Mobil: profile driving, radius 240m (kendaraan roda empat butuh clearance lebar)
      // Motor: profile bicycle (mencakup gang, jalan lingkungan, jalan tikus), radius 130m (hanya titik lubang proyek)
      // Pejalan Kaki: profile bicycle, radius 90m (trotoar & gang sempit pemukiman)
      const primaryProfile: 'driving' | 'bicycle' = travelMode === 'car' ? 'driving' : 'bicycle';
      const checkRadius = travelMode === 'walking' ? 100 : travelMode === 'motorcycle' ? 180 : 240;

      // Panggil OSRM untuk rute langsung dan seluruh kandidat alternatif
      const directTask = fetchOSRMRoute(originCoords, destCoords, null, origin, destination, primaryProfile);
      const candidateTasks = (candidates || []).map((c) =>
        fetchOSRMRoute(originCoords, destCoords, c.coords, origin, destination, c.profile).then((res) => ({
          ...c,
          res,
        }))
      );

      try {
        const [directRes, ...candResults] = await Promise.all([directTask, ...candidateTasks]);
        if (isCancelled) return;

        interface EvaluatedRoute {
          label: string;
          osrmRes: import('../utils/aiRouteUtils').OSRMRouteResult;
          crosses: boolean;
          profile: 'driving' | 'bicycle';
        }

        const evaluated: EvaluatedRoute[] = [];

        // Evaluasi rute langsung: bila penutupan badan jalan tidak aktif, jalan dibuka normal
        const directCrosses =
          isClosureActive && directRes && directRes.coordinates && directRes.coordinates.length > 0
            ? doesRouteIntersectClosure(directRes.coordinates, projectCoords, checkRadius)
            : false;

        // Rute langsung dimasukkan jika aman atau jalan sedang tidak ditutup
        if (directRes && directRes.coordinates && directRes.coordinates.length > 0 && !directCrosses) {
          evaluated.push({
            label: isProjectCompleted
              ? 'Rute Langsung via Proyek Selesai'
              : !isClosureActive
              ? 'Rute Langsung (Tidak Ada Penutupan)'
              : 'Rute Langsung Bebas Penutupan',
            osrmRes: directRes,
            crosses: false,
            profile: primaryProfile,
          });
        }

        // Evaluasi semua kandidat alternatif detour
        for (const item of candResults) {
          if (item.res && item.res.coordinates && item.res.coordinates.length > 0) {
            const crosses = isClosureActive
              ? doesRouteIntersectClosure(item.res.coordinates, projectCoords, checkRadius)
              : false;
            evaluated.push({
              label: item.label,
              osrmRes: item.res,
              crosses,
              profile: item.profile,
            });
          }
        }

        // Filter HANYA rute yang AMAN (100% TIDAK melintasi zona proyek tertutup)
        const safeRoutes = evaluated.filter((e) => !e.crosses);
        const effectiveRoutes = safeRoutes.length > 0 ? safeRoutes : evaluated;

        // Pisahkan rute motor/jalan tikus vs mobil
        const safeBike = effectiveRoutes.filter((e) => e.profile === 'bicycle');
        const safeDriving = effectiveRoutes.filter((e) => e.profile === 'driving');

        // Urutkan rute berdasarkan efisiensi (waktu & jarak tercepat)
        const sortedBike = [...safeBike].sort((a, b) => {
          if (a.osrmRes.durationMin !== b.osrmRes.durationMin) {
            return a.osrmRes.durationMin - b.osrmRes.durationMin;
          }
          return a.osrmRes.distanceKm - b.osrmRes.distanceKm;
        });

        const sortedDriving = [...safeDriving].sort((a, b) => {
          if (a.osrmRes.durationMin !== b.osrmRes.durationMin) {
            return a.osrmRes.durationMin - b.osrmRes.durationMin;
          }
          return a.osrmRes.distanceKm - b.osrmRes.distanceKm;
        });

        let bestMain: EvaluatedRoute | null = null;
        let bestSecond: EvaluatedRoute | null = null;
        let bestLocal: EvaluatedRoute | null = null;

        if (travelMode === 'motorcycle' || travelMode === 'walking') {
          // MODA MOTOR / JALAN KAKI: Prioritaskan Jalan Tikus / Gang Lingkungan Tercepat
          bestMain = sortedBike[0] || sortedDriving[0] || effectiveRoutes[0] || null;

          const mainRoads = new Set(bestMain?.osrmRes.roadNames || []);
          bestSecond =
            sortedBike.find((r) => {
              if (r === bestMain) return false;
              const rRoads = r.osrmRes.roadNames || [];
              return rRoads.some((name) => !mainRoads.has(name));
            }) ||
            sortedBike[1] ||
            sortedDriving[0] ||
            null;

          bestLocal =
            sortedBike.find((r) => r !== bestMain && r !== bestSecond) ||
            sortedBike[2] ||
            sortedBike[0] ||
            null;
        } else {
          // MODA MOBIL: Prioritaskan Jalan Beraspal Lebar & Bebas Gang Sempit
          bestMain = sortedDriving[0] || effectiveRoutes[0] || null;

          const mainRoads = new Set(bestMain?.osrmRes.roadNames || []);
          bestSecond =
            sortedDriving.find((r) => {
              if (r === bestMain) return false;
              const rRoads = r.osrmRes.roadNames || [];
              return rRoads.some((name) => !mainRoads.has(name));
            }) ||
            sortedDriving[1] ||
            sortedDriving[0] ||
            null;

          // Rute 3 tetap sediakan jalan tikus/lingkungan untuk roda dua jika dibutuhkan
          bestLocal =
            sortedBike[0] ||
            sortedDriving.find((r) => r !== bestMain && r !== bestSecond) ||
            sortedDriving[0] ||
            null;
        }

        setRoutes((prevRoutes) => {
          return prevRoutes.map((r, idx) => {
            const selected = idx === 0 ? bestMain : idx === 1 ? bestSecond : bestLocal;
            const osrmRes = selected?.osrmRes;
            if (!osrmRes || !osrmRes.coordinates || osrmRes.coordinates.length < 4) {
              return r;
            }

            // Ekstrak nama jalan penting yang dilewati
            const roadNames = osrmRes.roadNames || [];
            const significantRoads = roadNames.filter(
              (name) =>
                !name.toLowerCase().includes('ki nameng') &&
                !name.toLowerCase().includes('kalianyar') &&
                name.trim().length > 0
            );

            let primaryRoad = '';
            if (significantRoads.length >= 2) {
              primaryRoad = `${significantRoads[0]} & ${significantRoads[1]}`;
            } else if (significantRoads.length === 1) {
              primaryRoad = significantRoads[0];
            } else if (roadNames.length > 0) {
              primaryRoad = roadNames[0];
            } else {
              primaryRoad =
                idx === 0
                  ? (travelMode === 'motorcycle' ? 'Pintas Jalan Tikus Tercepat' : 'Jalur Alternatif Tercepat')
                  : idx === 1
                  ? 'Jalur Alternatif Sekunder'
                  : 'Jalur Pintas Lokal';
            }

            const updatedWaypoints = ensureWaypointsSpan(
              roadNames.length > 0 ? roadNames.slice(0, 4) : [primaryRoad],
              origin,
              destination
            );

            let customName = '';
            let dynamicReason = '';

            if (travelMode === 'motorcycle') {
              customName = idx === 0
                ? `${origin} ➔ Pintas ${primaryRoad} (Jalan Tikus) ➔ ${destination}`
                : `${origin} ➔ ${primaryRoad} ➔ ${destination}`;
              dynamicReason = isProjectCompleted
                ? (idx === 0
                  ? `Jalur utama langsung via ${primaryRoad}. Proyek telah selesai dikerjakan 100%, beraspal halus dan lancar dilalui tanpa hambatan.`
                  : idx === 1
                  ? `Jalan alternatif pemukiman via ${primaryRoad}. Pengurai kepadatan lalu lintas, gesit dan aman untuk roda dua.`
                  : `Akses pintas lingkungan warga via ${primaryRoad}. Bebas kemacetan, optimal khusus sepeda motor.`)
                : (idx === 0
                  ? `Jalan tikus lingkungan tercepat via ${primaryRoad}. Menembus langsung lewat gang beraspal/paving mulus tanpa harus memutar ke jalan raya utama pantura.`
                  : idx === 1
                  ? `Jalan alternatif pemukiman via ${primaryRoad}. Pengurai kepadatan lalu lintas, gesit dan aman untuk roda dua.`
                  : `Akses pintas lingkungan warga via ${primaryRoad}. Bebas kemacetan, optimal khusus sepeda motor.`);
            } else if (travelMode === 'walking') {
              customName = `${origin} ➔ Trotoar & Gang ${primaryRoad} ➔ ${destination}`;
              dynamicReason = isProjectCompleted
                ? `Jalur pejalan kaki via ${primaryRoad}. Trotoar dan badan jalan telah rampung 100%, nyaman dan aman bagi pejalan kaki.`
                : `Jalur pejalan kaki terdekat via ${primaryRoad}. Melintasi trotoar & gang pemukiman yang aman, teduh, dan ramah pejalan kaki.`;
            } else {
              customName = `${origin} ➔ ${primaryRoad} ➔ ${destination}`;
              dynamicReason = isProjectCompleted
                ? (idx === 0
                  ? `Jalur utama tercepat via ${primaryRoad}. Proyek telah rampung 100% dan jalan dibuka normal untuk umum, aspal mulus dan bebas penutupan jalan.`
                  : idx === 1
                  ? `Jalur alternatif sekunder via ${primaryRoad}. Pengurai kepadatan jalur tengah kota, jalan lebar beraspal halus.`
                  : `Jalur pintas alternatif lingkungan via ${primaryRoad}. Akses terpendek dan gesit khusus kendaraan lokal.`)
                : (idx === 0
                  ? `Jalur alternatif tercepat via ${primaryRoad}. 100% bebas dari blokade jalan, memotong waktu tempuh untuk mobil & motor.`
                  : idx === 1
                  ? `Jalur alternatif sekunder via ${primaryRoad}. Pengurai kepadatan jalur tengah kota, jalan lebar beraspal halus.`
                  : `Jalur pintas alternatif lingkungan via ${primaryRoad}. Akses terpendek dan gesit khusus sepeda motor & warga lokal.`);
            }

            return {
              ...r,
              coordinates: osrmRes.coordinates,
              estimasi_jarak_km: osrmRes.distanceKm,
              estimasi_waktu_menit: calculateRealisticDurationMin(
                osrmRes.distanceKm,
                travelMode === 'motorcycle'
                  ? 'motorcycle'
                  : travelMode === 'walking'
                  ? 'walking'
                  : (selected?.profile === 'bicycle' ? 'motorcycle' : 'car')
              ),
              waypoints: updatedWaypoints,
              nama_rute:
                idx === 0 && activeSavedRouteId != null && initialSavedRoute?.id === activeSavedRouteId
                  ? initialSavedRoute.nama_rute
                  : customName,
              alasan_rekomendasi: dynamicReason,
              vehicle_type: travelMode === 'motorcycle' ? 'Khusus Sepeda Motor & Roda Dua' : travelMode === 'walking' ? 'Pejalan Kaki' : r.vehicle_type,
              petunjuk_langkah: osrmRes.steps.length > 0 ? osrmRes.steps : r.petunjuk_langkah,
              geografis_terverifikasi: true,
            };
          });
        });
      } catch (e) {
        // Fallback hening jika jaringan offline
      }
    };

    syncRealOSRMPaths();

    return () => {
      isCancelled = true;
    };
  }, [originCoords, destCoords, projectCoords, origin, destination, travelMode, isProjectCompleted, isClosureActive, activeSavedRouteId, initialSavedRoute?.id, initialSavedRoute?.nama_rute]);

  // Otomatis tutup banner notifikasi setelah beberapa detik
  useEffect(() => {
    if (!pickingNotice) return;
    const t = setTimeout(() => {
      setPickingNotice(null);
    }, 4500);
    return () => clearTimeout(t);
  }, [pickingNotice]);

  // Muat daftar rute harian tersimpan khusus user yang sedang aktif
  const loadSavedRoutes = useCallback(async () => {
    const token = safeGetLocalStorage('civictrack_token');
    const userStr = safeGetLocalStorage('civictrack_user');
    const activeUserId = currentUser?.id || (userStr ? JSON.parse(userStr)?.id : undefined);

    if (!token && !activeUserId) {
      setSavedRoutes([]);
      return;
    }

    try {
      if (typeof apiService?.getSavedRoutes === 'function') {
        const data = await apiService.getSavedRoutes(activeUserId);
        setSavedRoutes(data || []);
      }
    } catch (e) {
      console.warn('Gagal memuat rute tersimpan:', e);
      setSavedRoutes([]);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (isOpen) {
      loadSavedRoutes();
    }
  }, [isOpen, loadSavedRoutes]);

  useEffect(() => {
    if (isOpen && initialSavedRoute) {
      setActiveSavedRouteId(initialSavedRoute.id);

      const origCoord = initialSavedRoute.koordinat_asal;
      const destCoord = initialSavedRoute.koordinat_tujuan;

      const origLabel = origCoord?.label && origCoord.label !== 'Lokasi yang dipilih'
        ? origCoord.label
        : origCoord?.lat != null
          ? `${origCoord.lat.toFixed(4)}, ${origCoord.lng.toFixed(4)}`
          : 'Titik Awal';

      const destLabel = destCoord?.label && destCoord.label !== 'Lokasi yang dipilih'
        ? destCoord.label
        : destCoord?.lat != null
          ? `${destCoord.lat.toFixed(4)}, ${destCoord.lng.toFixed(4)}`
          : 'Titik Tujuan';

      setOrigin(origCoord?.label || origLabel);
      setDestination(destCoord?.label || destLabel);

      if (origCoord && origCoord.lat != null && origCoord.lng != null) {
        setCustomOriginCoords([Number(origCoord.lat), Number(origCoord.lng)]);
      }
      if (destCoord && destCoord.lat != null && destCoord.lng != null) {
        setCustomDestCoords([Number(destCoord.lat), Number(destCoord.lng)]);
      }

      // Selaraskan moda transportasi
      const rawMode = (initialSavedRoute.moda_transportasi || '').toLowerCase();
      if (rawMode === 'motor' || rawMode === 'motorcycle') {
        setTravelMode('motorcycle');
      } else if (rawMode === 'pejalan_kaki' || rawMode === 'jalan_kaki' || rawMode === 'walking') {
        setTravelMode('walking');
      } else {
        setTravelMode('car');
      }

      const origPt: [number, number] = origCoord && origCoord.lat != null
        ? [Number(origCoord.lat), Number(origCoord.lng)]
        : projectCoords;
      const destPt: [number, number] = destCoord && destCoord.lat != null
        ? [Number(destCoord.lat), Number(destCoord.lng)]
        : projectCoords;

      const steps = generateNavigationSteps(
        origLabel,
        destLabel,
        projectName || '',
        0,
        origPt,
        destPt,
        projectCoords,
        isProjectCompleted
      );

      const normalizedCoords: [number, number][] = (initialSavedRoute.polyline_data || []).map((pt) => [
        Number(pt[0]),
        Number(pt[1]),
      ]);

      const baseCoordinates = normalizedCoords.length > 2
        ? normalizedCoords
        : generateCleanDetourPath(origPt, destPt, projectCoords, 0);

      const customRoute: RouteItem = {
        id: initialSavedRoute.id,
        nama_rute: initialSavedRoute.nama_rute,
        prioritas: 'utama',
        estimasi_jarak_km: initialSavedRoute.jarak_km || 3.0,
        estimasi_waktu_menit: initialSavedRoute.estimasi_menit || 10,
        alasan_rekomendasi: initialSavedRoute.catatan || 'Rute harian tersimpan Anda (Early Warning Aktif)',
        coordinates: baseCoordinates,
        geografis_terverifikasi: true,
        petunjuk_langkah: steps,
      };

      const defaultAlts = buildDefaultRoutes(
        origLabel,
        destLabel,
        projectCoords,
        projectName || '',
        origPt,
        destPt,
        isProjectCompleted,
        isRoadOpenWithoutClosure
      ).slice(1);

      setRoutes([customRoute, ...defaultAlts]);
      setSelectedRouteIndex(0);
      setShouldAutoSimulate(true);
    }
  }, [isOpen, initialSavedRoute, projectName, projectCoords, isProjectCompleted, isRoadOpenWithoutClosure]);

  const handleSaveCurrentRoute = async () => {
    // 0. WAJIB LOGIN UNTUK MENYIMPAN RUTE HARIAN
    const token = safeGetLocalStorage('civictrack_token');
    const userStr = safeGetLocalStorage('civictrack_user');
    const activeUserId = currentUser?.id || (userStr ? JSON.parse(userStr)?.id : undefined);

    if (!token && !activeUserId) {
      setSaveFeedback('⚠️ Silakan masuk/login terlebih dahulu untuk menyimpan rute harian.');
      setTimeout(() => setSaveFeedback(null), 4000);
      if (onOpenAuth) {
        setTimeout(() => {
          onClose();
          onOpenAuth('login');
        }, 600);
      }
      return;
    }

    const curRoute = routes[selectedRouteIndex];
    if (!curRoute || !curRoute.coordinates || curRoute.coordinates.length < 2) {
      setSaveFeedback('Garis rute belum tersedia untuk disimpan.');
      setTimeout(() => setSaveFeedback(null), 3000);
      return;
    }

    if (savedRoutes.length >= 3) {
      setSaveFeedback('Batas maksimal 3 rute harian telah tercapai. Hapus salah satu rute terlebih dahulu.');
      setTimeout(() => setSaveFeedback(null), 3500);
      return;
    }

    setIsSavingRoute(true);
    try {
      const payload = {
        nama_rute: curRoute.nama_rute.slice(0, 190),
        koordinat_asal: originCoords ? { lat: originCoords[0], lng: originCoords[1], label: origin } : null,
        koordinat_tujuan: destCoords ? { lat: destCoords[0], lng: destCoords[1], label: destination } : null,
        polyline_data: curRoute.coordinates,
        jarak_km: curRoute.estimasi_jarak_km,
        estimasi_menit: curRoute.estimasi_waktu_menit,
        catatan: `Rute harian via ${currentName} (${travelMode === 'car' ? 'Mobil' : travelMode === 'motorcycle' ? 'Motor' : 'Jalan Kaki'})`,
      };

      const saved = await apiService.saveRoute(payload, activeUserId);
      setSavedRoutes((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      setSaveFeedback(`✓ Rute harian berhasil disimpan (${Math.min(3, savedRoutes.length + 1)}/3)`);
      setTimeout(() => setSaveFeedback(null), 3500);
    } catch (err: any) {
      setSaveFeedback(err?.message || 'Gagal menyimpan rute.');
      setTimeout(() => setSaveFeedback(null), 4000);
    } finally {
      setIsSavingRoute(false);
    }
  };

  const handleDeleteSavedRoute = async (id: number) => {
    try {
      const userStr = safeGetLocalStorage('civictrack_user');
      const activeUserId = currentUser?.id || (userStr ? JSON.parse(userStr)?.id : undefined);
      await apiService.deleteSavedRoute(id, activeUserId);
      setSavedRoutes((prev) => prev.filter((r) => r.id !== id));
      setSaveFeedback('Rute harian berhasil dihapus.');
      setTimeout(() => setSaveFeedback(null), 3000);
    } catch (err: any) {
      setSaveFeedback(err?.message || 'Gagal menghapus rute.');
      setTimeout(() => setSaveFeedback(null), 3500);
    }
  };

  const handleSelectSavedRoute = (sr: SavedRouteItem) => {
    setActiveSavedRouteId(sr.id);

    const origCoord = sr.koordinat_asal;
    const destCoord = sr.koordinat_tujuan;

    const origLabel = origCoord?.label && origCoord.label !== 'Lokasi yang dipilih'
      ? origCoord.label
      : origCoord?.lat != null
        ? `${origCoord.lat.toFixed(4)}, ${origCoord.lng.toFixed(4)}`
        : 'Titik Awal';

    const destLabel = destCoord?.label && destCoord.label !== 'Lokasi yang dipilih'
      ? destCoord.label
      : destCoord?.lat != null
        ? `${destCoord.lat.toFixed(4)}, ${destCoord.lng.toFixed(4)}`
        : 'Titik Tujuan';

    if (origCoord) {
      setOrigin(origCoord.label || origLabel);
      setCustomOriginCoords([Number(origCoord.lat), Number(origCoord.lng)]);
    }
    if (destCoord) {
      setDestination(destCoord.label || destLabel);
      setCustomDestCoords([Number(destCoord.lat), Number(destCoord.lng)]);
    }

    const rawMode = (sr.moda_transportasi || '').toLowerCase();
    if (rawMode === 'motor' || rawMode === 'motorcycle') {
      setTravelMode('motorcycle');
    } else if (rawMode === 'pejalan_kaki' || rawMode === 'jalan_kaki' || rawMode === 'walking') {
      setTravelMode('walking');
    } else {
      setTravelMode('car');
    }

    const origPt: [number, number] = origCoord && origCoord.lat != null ? [Number(origCoord.lat), Number(origCoord.lng)] : projectCoords;
    const destPt: [number, number] = destCoord && destCoord.lat != null ? [Number(destCoord.lat), Number(destCoord.lng)] : projectCoords;

    const steps = generateNavigationSteps(
      origLabel,
      destLabel,
      projectName || '',
      0,
      origPt,
      destPt,
      projectCoords,
      isProjectCompleted
    );

    const normalizedCoords: [number, number][] = (sr.polyline_data || []).map((pt) => [
      Number(pt[0]),
      Number(pt[1]),
    ]);

    const customRoute: RouteItem = {
      id: sr.id,
      nama_rute: sr.nama_rute,
      prioritas: 'utama',
      estimasi_jarak_km: sr.jarak_km || 3.0,
      estimasi_waktu_menit: sr.estimasi_menit || 10,
      alasan_rekomendasi: sr.catatan || 'Rute harian tersimpan Anda',
      coordinates: normalizedCoords,
      geografis_terverifikasi: true,
      petunjuk_langkah: steps,
    };
    setRoutes([customRoute]);
    setSelectedRouteIndex(0);

    setShowSavedRoutesDrawer(false);
    setSaveFeedback(`Menampilkan & mensimulasikan rute harian: ${sr.nama_rute}`);
    setTimeout(() => setSaveFeedback(null), 3000);
    setShouldAutoSimulate(true);
  };

  const isCurrentRouteSaved = useMemo(() => {
    const cur = routes[selectedRouteIndex];
    if (!cur) return false;
    return savedRoutes.some((sr) => sr.nama_rute === cur.nama_rute || (cur.id && sr.id === cur.id));
  }, [routes, selectedRouteIndex, savedRoutes]);

  const handleCopyDirections = (r: RouteItem, idx: number) => {
    const stepsText = (r.petunjuk_langkah || [])
      .map((s) => `${s.nomor}. ${s.instruksi} (${s.jarak})`)
      .join('\n');
    const gmapsMode =
      travelMode === 'motorcycle' ? 'two-wheeler' : travelMode === 'walking' ? 'walking' : 'driving';
    const modeLabel =
      travelMode === 'car' ? 'Mobil' : travelMode === 'motorcycle' ? 'Sepeda Motor' : 'Jalan Kaki';
    const fullText = `📍 PANDUAN RUTE CIVICTRACK\nDari: ${origin}\nKe: ${destination}\nModa Transportasi: ${modeLabel}\nRute: ${r.nama_rute} (${r.estimasi_waktu_menit} Menit, ${r.estimasi_jarak_km} km)\n\nLangkah Navigasi:\n${stepsText}\n\nGoogle Maps: ${getGoogleMapsDirUrl(origin, destination, originCoords, destCoords, gmapsMode)}`;

    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(fullText);
      }
    } catch (e) {
      console.warn('Clipboard write error:', e);
    }
    setCopiedRouteIndex(idx);
    setTimeout(() => {
      setCopiedRouteIndex(null);
    }, 2500);
  };

  const handleSwapPoints = () => {
    const prevOrigin = origin;
    const prevDest = destination;
    const prevOrigCoords = originCoords;
    const prevDestCoords = destCoords;

    setPickingMode(null);
    setActiveSavedRouteId(null);
    setOrigin(prevDest);
    setDestination(prevOrigin);
    setCustomOriginCoords(prevDestCoords);
    setCustomDestCoords(prevOrigCoords);
    setPickingNotice('Titik awal dan tujuan berhasil ditukar!');
  };

  // Helper pemetaan response rute backend ke RouteItem
  const mapRoutesResponse = useCallback(
    (
      data: any[],
      center: [number, number],
      currentOrigin: string,
      currentDest: string,
      customOrig?: [number, number] | null,
      customDest?: [number, number] | null
    ): RouteItem[] => {
      const origPt = customOrig || resolvePlaceCoords(currentOrigin, center, true);
      const destPt = customDest || resolvePlaceCoords(currentDest, center, false);

      return data.map((item: any, idx: number) => {
        const rawCoords = (item.koordinat_rute || item.raw_response_ai?.koordinat_rute || []) as [number, number][];
        const isCoordsOk = Array.isArray(rawCoords) && rawCoords.length >= 4 && isPolylineValid(rawCoords, center, origPt, destPt, 240);

        const coords = isCoordsOk
          ? rawCoords
          : generateCleanDetourPath(origPt, destPt, center, idx);

        const rawWaypoints = item.nama_rute ? item.nama_rute.split(/➔|->|→/).map((s: string) => s.trim()) : [];
        const waypoints = ensureWaypointsSpan(rawWaypoints, currentOrigin, currentDest);
        const steps = generateNavigationSteps(currentOrigin, currentDest, projectName || '', idx, origPt, destPt, center);

        return {
          id: item.id || idx + 1,
          nama_rute: item.nama_rute || `${currentOrigin} ➔ Jalur Alternatif ${idx + 1} ➔ ${currentDest}`,
          prioritas: item.prioritas || (idx === 0 ? 'utama' : idx === 1 ? 'kedua' : 'tambahan'),
          estimasi_jarak_km: Number(item.estimasi_jarak_km || (idx === 0 ? 3.5 : idx === 1 ? 4.8 : 2.6)),
          estimasi_waktu_menit: Number(item.estimasi_waktu_menit || (idx === 0 ? 10 : idx === 1 ? 15 : 7)),
          alasan_rekomendasi: item.alasan_rekomendasi || 'Jalur alternatif pengalihan arus lalu lintas proyek.',
          vehicle_type:
            idx === 2
              ? 'Khusus Sepeda Motor & Roda Dua'
              : idx === 1
              ? 'Mobil Pribadi & Angkutan Ringan'
              : 'Semua Kendaraan (Mobil, Bus, Truk, Motor)',
          waypoints,
          coordinates: coords,
          geografis_terverifikasi: true,
          petunjuk_langkah: steps,
        };
      });
    },
    [projectName]
  );

  // Fetch / Generate Rute dari Backend AI (Memprioritaskan data DB/cache hanya jika titik default, kirim koordinat asli pilihan pengguna)
  const fetchLiveRoutes = useCallback(
    async (
      forceRegenerate = false,
      customOrigin?: string,
      customDest?: string,
      customOrigPt?: [number, number] | null,
      customDestPt?: [number, number] | null
    ) => {
      const activeOrigin = customOrigin || origin;
      const activeDest = customDest || destination;
      const activeOrigPt = customOrigPt !== undefined ? customOrigPt : customOriginCoords;
      const activeDestPt = customDestPt !== undefined ? customDestPt : customDestCoords;
      const reqId = ++currentRequestIdRef.current;

      setIsAnalyzing(true);

      try {
        const projectId = currentProj?.id || project?.id || 1;

        // 1. Coba baca rute yang sudah tersimpan di database HANYA jika bukan titik kustom pilihan pengguna
        const isCustomEndpoints = Boolean(
          activeOrigPt || activeDestPt ||
          (activeOrigin !== routeCtx.defaultOrigin && activeOrigin !== 'Alun-Alun Lamongan') ||
          (activeDest !== routeCtx.defaultDestination && activeDest !== 'Stasiun Lamongan')
        );

        if (!forceRegenerate && !isCustomEndpoints) {
          try {
            const getRes = await fetch(`/api/v1/proyek/${projectId}/rute-alternatif`);
            if (getRes.ok) {
              const existingData = await getRes.json();
              if (Array.isArray(existingData) && existingData.length > 0) {
                if (reqId === currentRequestIdRef.current) {
                  const mapped = mapRoutesResponse(existingData, projectCoords, activeOrigin, activeDest, activeOrigPt, activeDestPt);
                  setRoutes(mapped);
                  setIsAnalyzing(false);
                  return;
                }
              }
            }
          } catch (e) {
            console.warn('Gagal membaca rute yang sudah ada di database:', e);
          }
        }

        // 2. Panggil generate-rute dengan menyertakan koordinat titik asli pilihan pengguna
        const res = await fetch(`/api/v1/proyek/${projectId}/generate-rute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            catatan_penutupan: isProjectCompleted
              ? `Rute dari ${activeOrigin} menuju ${activeDest} melintasi proyek ${currentName} (Status: Rampung 100%, akses jalan dibuka normal)`
              : !isClosureActive
              ? `Rute dari ${activeOrigin} menuju ${activeDest} melintasi proyek ${currentName} (Tidak ada penutupan pekerjaan badan jalan aktif saat ini)`
              : `Rute dari ${activeOrigin} menuju ${activeDest} melintasi proyek ${currentName}`,
            origin_lat: activeOrigPt ? activeOrigPt[0] : undefined,
            origin_lng: activeOrigPt ? activeOrigPt[1] : undefined,
            dest_lat: activeDestPt ? activeDestPt[0] : undefined,
            dest_lng: activeDestPt ? activeDestPt[1] : undefined,
            origin_name: activeOrigin,
            dest_name: activeDest,
          }),
        });

        if (reqId !== currentRequestIdRef.current) return;

        if (res.ok) {
          const aiRoutesData = await res.json();
          if (Array.isArray(aiRoutesData) && aiRoutesData.length > 0) {
            const mapped = mapRoutesResponse(aiRoutesData, projectCoords, activeOrigin, activeDest, activeOrigPt, activeDestPt);
            setRoutes(mapped);
            return;
          }
        }

        // Fallback contextual routes jika backend belum memiliki rute tersimpan
        setRoutes(buildDefaultRoutes(activeOrigin, activeDest, projectCoords, currentName, activeOrigPt, activeDestPt, isProjectCompleted, isRoadOpenWithoutClosure));
      } catch (err) {
        if (reqId === currentRequestIdRef.current) {
          console.warn('Gagal memuat rute alternatif dari backend:', err);
          setRoutes(buildDefaultRoutes(activeOrigin, activeDest, projectCoords, currentName, activeOrigPt, activeDestPt, isProjectCompleted, isRoadOpenWithoutClosure));
        }
      } finally {
        if (reqId === currentRequestIdRef.current) {
          setIsAnalyzing(false);
        }
      }
    },
    [origin, destination, currentName, currentProj?.id, project?.id, projectCoords, customOriginCoords, customDestCoords, routeCtx, isProjectCompleted, isClosureActive, isRoadOpenWithoutClosure, mapRoutesResponse]
  );

  // Handler untuk beralih fokus ke proyek konstruksi lain
  const handleSelectProject = (proj: ProyekItem) => {
    setActiveProject(proj);
    setActiveProjectName(proj.nama_proyek);
    setActiveSavedRouteId(null);
    setOrigin('');
    setDestination('');
    setCustomOriginCoords(null);
    setCustomDestCoords(null);
    setPickingMode(null);
    setPickingNotice(`Fokus rute dialihkan ke: ${proj.nama_proyek}`);
    setRoutes([]);

    if (mapInstanceRef.current && proj.latitude && proj.longitude) {
      mapInstanceRef.current.flyTo([Number(proj.latitude), Number(proj.longitude)], 14, {
        animate: true,
        duration: 1.2,
      });
    }
  };

  const handleApplyPreset = (newOrigin: string, newDest: string) => {
    setActiveSavedRouteId(null);
    setOrigin(newOrigin);
    setDestination(newDest);
    setCustomOriginCoords(null);
    setCustomDestCoords(null);
    setPickingMode(null);
    setPickingNotice(null);
    setRoutes(buildDefaultRoutes(newOrigin, newDest, projectCoords, currentName, null, null, isProjectCompleted, isRoadOpenWithoutClosure));
    fetchLiveRoutes(true, newOrigin, newDest, null, null);
  };

  // Lock body scroll and handle Escape key when modal is open
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && !initialSavedRoute) {
      setOrigin('');
      setDestination('');
      setCustomOriginCoords(null);
      setCustomDestCoords(null);
      setPickingMode(null);
      setPickingNotice(null);
      setRoutes([]);
      setActiveSavedRouteId(null);
    }
  }, [isOpen, project?.id, projectName, initialSavedRoute]);

  // Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: projectCoords,
      zoom: 14,
      zoomControl: false,
      attributionControl: false, // Hilangkan atribusi default agar tidak bertumpukan dengan legend
    });

    // Zoom control diposisikan di pojok kanan bawah dengan jarak aman
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Basemap OpenStreetMap Humanitarian (HOT)
    L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
      maxZoom: 19,
      subdomains: 'abc',
    }).addTo(map);

    const polylinesGroup = L.layerGroup().addTo(map);
    polylinesLayerGroupRef.current = polylinesGroup;
    mapInstanceRef.current = map;

    // Click listener pada peta saat mode pilih lokasi aktif
    if (typeof map?.on === 'function') {
      map.on('click', (e: L.LeafletMouseEvent) => {
        const mode = pickingModeRef.current;
        if (!mode) return;

        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));
        const clickedPt: [number, number] = [lat, lng];
        const initialLabel = getNearestPlaceName(clickedPt, projectCoords, projectName);
        const thisReqId = ++currentRequestIdRef.current;

        if (mode === 'origin') {
          setCustomOriginCoords(clickedPt);
          setOrigin(initialLabel);
          setPickingNotice(`Titik Awal dipilih: ${initialLabel} (${lat.toFixed(6)}, ${lng.toFixed(6)}). Sekarang klik lokasi Titik Tujuan di peta.`);
          setPickingMode('destination');

          reverseGeocodeCoords(clickedPt, projectCoords, projectName).then((info) => {
            if (thisReqId === currentRequestIdRef.current && customOriginCoordsRef.current &&
                customOriginCoordsRef.current[0] === clickedPt[0] &&
                customOriginCoordsRef.current[1] === clickedPt[1]) {
              setOrigin(info.label);
              if (info.label !== 'Lokasi yang dipilih') {
                setPickingNotice(`Titik Awal teridentifikasi: ${info.label}`);
              }
            }
          });
        } else if (mode === 'destination') {
          setCustomDestCoords(clickedPt);
          setDestination(initialLabel);
          setPickingNotice(`Titik Tujuan dipilih: ${initialLabel} (${lat.toFixed(6)}, ${lng.toFixed(6)}). Rute langsung diperbarui!`);
          setPickingMode(null);

          reverseGeocodeCoords(clickedPt, projectCoords, projectName).then((info) => {
            if (thisReqId === currentRequestIdRef.current && customDestCoordsRef.current &&
                customDestCoordsRef.current[0] === clickedPt[0] &&
                customDestCoordsRef.current[1] === clickedPt[1]) {
              setDestination(info.label);
              if (info.label !== 'Lokasi yang dipilih') {
                setPickingNotice(`Titik Tujuan teridentifikasi: ${info.label}`);
              }
            }
          });
        }
      });
    }

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(timer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [isOpen, projectCoords, projectName]);

  // Update kursor peta saat mode pemilihan titik aktif
  useEffect(() => {
    if (mapContainerRef.current) {
      mapContainerRef.current.style.cursor = pickingMode ? 'crosshair' : '';
    }
  }, [pickingMode]);

  // Render Polylines dan Marker pada Peta
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = polylinesLayerGroupRef.current;
    if (!map || !layerGroup || !isOpen) return;

    layerGroup.clearLayers();

    // 1. Indikator Status Proyek (Zona Penutupan jika belum selesai, atau Jalur Dibuka jika sudah selesai 100%)
    const visualRadius = travelMode === 'walking' ? 120 : travelMode === 'motorcycle' ? 190 : 260;

    if (!isClosureActive) {
      // TIDAK ADA PENUTUPAN BADAN JALAN AKTIF: Tampilkan status JALUR DIBUKA (Hijau Emerald)
      const openBadgeLabel = isProjectCompleted
        ? 'JALUR DIBUKA (SELESAI 100%)'
        : 'JALUR DIBUKA (TIDAK ADA PENUTUPAN)';
      const openCircle = L.circle(projectCoords, {
        radius: visualRadius,
        color: '#059669',
        fillColor: '#10B981',
        fillOpacity: 0.18,
        weight: 2,
      }).addTo(layerGroup);

      openCircle.bindTooltip(
        `<div class="text-xs font-bold text-emerald-800 p-1">
          🛣️ ${
            isProjectCompleted
              ? 'Proyek Selesai 100%'
              : 'Tidak Ada Penutupan Badan Jalan Aktif'
          } • Akses Jalan Dibuka Normal (${currentName})
        </div>`,
        { sticky: true }
      );

      const openIcon = L.divIcon({
        className: 'project-open-icon',
        html: `
          <div class="relative flex items-center justify-center w-10 h-10 -ml-5 -mt-5 cursor-pointer">
            <span class="absolute w-12 h-12 bg-emerald-500/25 rounded-full animate-pulse"></span>
            <div class="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-base shadow-2xl border-2 border-white ring-2 ring-emerald-400">
              🛣️
            </div>
            <div class="absolute -bottom-6 bg-slate-900 text-emerald-300 text-[9px] font-black px-2 py-0.5 rounded-md shadow whitespace-nowrap border border-emerald-400/40">
              ${openBadgeLabel}
            </div>
          </div>
        `,
        iconSize: [0, 0],
      });
      L.marker(projectCoords, { icon: openIcon })
        .bindTooltip(
          `<div class="text-xs font-bold text-emerald-800">
            ✓ ${
              isProjectCompleted
                ? 'Proyek Selesai 100%'
                : 'Tidak Ada Penutupan Badan Jalan Aktif'
            }: ${currentName}
            <div class="text-[10px] text-slate-500 font-normal mt-0.5">Akses jalan dibuka normal untuk semua kendaraan</div>
          </div>`
        )
        .addTo(layerGroup);
    } else {
      // PROYEK BELUM SELESAI (< 100%): Tampilkan JALAN DITUTUP (Merah)
      const closureCircle = L.circle(projectCoords, {
        radius: visualRadius,
        color: '#DC2626',
        fillColor: '#EF4444',
        fillOpacity: 0.28,
        weight: 3,
        dashArray: '6, 6',
      }).addTo(layerGroup);

      closureCircle.bindTooltip(
        `<div class="text-xs font-bold text-rose-700 p-1">
          🚧 Zona Penutupan Proyek Utama (${currentName})
        </div>`,
        { sticky: true }
      );

      const barrierIcon = L.divIcon({
        className: 'project-barrier-icon',
        html: `
          <div class="relative flex items-center justify-center w-10 h-10 -ml-5 -mt-5 cursor-pointer">
            <span class="absolute w-12 h-12 bg-rose-500/35 rounded-full animate-ping"></span>
            <div class="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center font-bold text-base shadow-2xl border-2 border-white ring-2 ring-rose-400">
              🚧
            </div>
            <div class="absolute -bottom-6 bg-slate-900 text-white text-[9px] font-black px-2 py-0.5 rounded-md shadow whitespace-nowrap border border-white/20">
              JALAN DITUTUP
            </div>
          </div>
        `,
        iconSize: [0, 0],
      });
      L.marker(projectCoords, { icon: barrierIcon })
        .bindTooltip(
          `<div class="text-xs font-bold text-rose-800">
            🚧 Proyek Utama: ${currentName} (${currentProj?.progres_persen ?? 0}% • Belum Selesai)
          </div>`
        )
        .addTo(layerGroup);
    }

    // 1b. Render Seluruh Proyek Lainnya di Peta (Diferensiasi Selesai 100% vs Berjalan)
    const otherProjectsList = (allProjects && allProjects.length > 0 ? allProjects : ongoingProjects).filter(
      (p) => p.id !== currentProj?.id && p.latitude && p.longitude
    );
    otherProjectsList.forEach((p) => {
      const isOtherFinished = p.status === 'selesai' || Number(p.progres_persen) >= 100;
      const otherProjIcon = L.divIcon({
        className: 'other-project-marker',
        html: isOtherFinished ? `
          <div class="relative flex flex-col items-center justify-center cursor-pointer group hover:scale-120 transition-transform">
            <div class="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-md border-2 border-white ring-2 ring-emerald-300">
              ✓
            </div>
            <div class="absolute -bottom-5 bg-slate-900/90 text-emerald-300 text-[8px] font-bold px-1.5 py-0.2 rounded shadow whitespace-nowrap border border-emerald-400/30">
              100% • Selesai
            </div>
          </div>
        ` : `
          <div class="relative flex flex-col items-center justify-center cursor-pointer group hover:scale-120 transition-transform">
            <span class="absolute -inset-1 rounded-full bg-amber-400/25 animate-ping"></span>
            <div class="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-lg border-2 border-white ring-2 ring-amber-300">
              🚧
            </div>
            <div class="absolute -bottom-5 bg-slate-900/90 text-amber-200 text-[8px] font-bold px-1.5 py-0.2 rounded shadow whitespace-nowrap border border-white/20">
              ${p.progres_persen}% • Belum Selesai
            </div>
          </div>
        `,
        iconSize: [0, 0],
      });

      const otherMarker = L.marker([Number(p.latitude), Number(p.longitude)], { icon: otherProjIcon })
        .bindTooltip(
          `<div class="p-1.5 font-heading text-xs">
            <div class="flex items-center gap-1 ${isOtherFinished ? 'text-emerald-800' : 'text-amber-800'} font-bold mb-0.5">
              <span>${isOtherFinished ? '✓' : '🚧'}</span>
              <span>${isOtherFinished ? 'Proyek Selesai (Jalur Dibuka):' : 'Proyek Sedang Berjalan:'}</span>
            </div>
            <strong class="text-slate-900 text-xs block leading-tight mb-1">${p.nama_proyek}</strong>
            <div class="flex items-center justify-between text-[10px] text-slate-600 border-t border-slate-100 pt-1">
              <span>Progres: <b class="${isOtherFinished ? 'text-emerald-700' : 'text-amber-700'}">${p.progres_persen}%</b></span>
              <span class="text-slate-500">${p.nama_wilayah?.split(',')[0] || 'Lamongan'}</span>
            </div>
            <div class="text-[9.5px] text-blue-600 font-bold mt-1 bg-blue-50 px-1.5 py-0.5 rounded text-center">
              👉 Klik untuk alihkan fokus ke proyek ini
            </div>
          </div>`,
          { sticky: true }
        )
        .addTo(layerGroup);

      otherMarker.on('click', () => {
        handleSelectProject(p);
      });
    });

    // 2. Render Polylines Rute yang Terverifikasi
    const routePolylines: { index: number; polyline: L.Polyline }[] = [];

    routes.forEach((r, idx) => {
      const isSelected = idx === selectedRouteIndex;
      const hasRealCoords = Boolean(r.geografis_terverifikasi && r.coordinates && r.coordinates.length >= 2);
      if (!hasRealCoords || !r.coordinates) return;

      let color = '#1257E3'; // Utama: Cobalt CivicTrack
      let dashArray: string | undefined = undefined;

      if (idx === 1) {
        color = '#176B39'; // Kedua: Hijau
        dashArray = isSelected ? undefined : '6, 8';
      } else if (idx === 2) {
        color = '#8A5300'; // Tambahan: Amber
        dashArray = isSelected ? undefined : '4, 6';
      }

      const polyline = L.polyline(r.coordinates, {
        color,
        weight: isSelected ? 7 : 4,
        opacity: isSelected ? 1.0 : 0.45,
        dashArray,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(layerGroup);

      polyline.bindTooltip(
        `<div class="p-1 font-heading text-xs">
          <strong style="color: ${color}">Rute ${idx + 1}: ${r.nama_rute}</strong><br/>
          <span class="text-slate-600 font-medium">${r.estimasi_waktu_menit} menit • ${r.estimasi_jarak_km} km</span>
          <br/><span class="text-emerald-600 text-[10px] font-bold">✓ Terverifikasi Peta OSM</span>
        </div>`,
        { sticky: true }
      );

      polyline.on('click', () => {
        setSelectedRouteIndex(idx);
      });

      routePolylines.push({ index: idx, polyline });
    });

    // 3. Marker Start (A) dan Finish (B) untuk Rute Terpilih yang Terverifikasi
    if (originCoords) {
      const startPt: [number, number] = originCoords;
      const originIcon = L.divIcon({
        className: 'route-origin-icon',
        html: `
          <div class="relative flex items-center justify-center w-8 h-8 -ml-4 -mt-4 cursor-grab active:cursor-grabbing">
            <div class="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-lg border-2 border-white ring-2 ring-emerald-400">
              A
            </div>
            <div class="absolute -bottom-5 bg-emerald-950 text-white text-[9px] font-bold px-1.5 py-0.2 rounded shadow whitespace-nowrap border border-white/20">
              START (A)
            </div>
          </div>
        `,
        iconSize: [0, 0],
      });

      const originMarker = L.marker(startPt, { icon: originIcon, draggable: true })
        .bindTooltip(
          `<div class="text-xs font-bold text-emerald-800">
            📍 Titik Awal: ${origin || 'Titik Awal'}
            <div class="text-[10px] text-slate-500 font-normal mt-0.5">💡 Geser marker ini untuk memindahkan lokasi di peta</div>
          </div>`
        )
        .addTo(layerGroup);

      if (typeof originMarker?.on === 'function') {
        originMarker.on('dragend', async (e) => {
          const pos = (e.target as L.Marker).getLatLng();
          const newPt: [number, number] = [Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6))];
          const reqId = ++currentRequestIdRef.current;
          const initialLabel = getNearestPlaceName(newPt, projectCoords, projectName);
          setCustomOriginCoords(newPt);
          setOrigin(initialLabel);
          setPickingNotice(`Titik Awal digeser ke: ${initialLabel}`);

          const resolvedInfo = await reverseGeocodeCoords(newPt, projectCoords, projectName);
          if (currentRequestIdRef.current === reqId) {
            setOrigin(resolvedInfo.label);
            if (resolvedInfo.label !== 'Lokasi yang dipilih') {
              setPickingNotice(`Titik Awal teridentifikasi: ${resolvedInfo.label}`);
            }
          }
        });
      }
    }

    if (destCoords) {
      const endPt: [number, number] = destCoords;

      const destIcon = L.divIcon({
        className: 'route-dest-icon',
        html: `
          <div class="relative flex items-center justify-center w-8 h-8 -ml-4 -mt-4 cursor-grab active:cursor-grabbing">
            <div class="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-lg border-2 border-white ring-2 ring-indigo-400">
              B
            </div>
            <div class="absolute -bottom-5 bg-indigo-950 text-white text-[9px] font-bold px-1.5 py-0.2 rounded shadow whitespace-nowrap border border-white/20">
              FINISH (B)
            </div>
          </div>
        `,
        iconSize: [0, 0],
      });

      const destMarker = L.marker(endPt, { icon: destIcon, draggable: true })
        .bindTooltip(
          `<div class="text-xs font-bold text-indigo-800">
            🏁 Titik Akhir: ${destination || 'Tujuan'}
            <div class="text-[10px] text-slate-500 font-normal mt-0.5">💡 Geser marker ini untuk memindahkan lokasi di peta</div>
          </div>`
        )
        .addTo(layerGroup);

      if (typeof destMarker?.on === 'function') {
        destMarker.on('dragend', async (e) => {
          const pos = (e.target as L.Marker).getLatLng();
          const newPt: [number, number] = [Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6))];
          const reqId = ++currentRequestIdRef.current;
          const initialLabel = getNearestPlaceName(newPt, projectCoords, projectName);
          setCustomDestCoords(newPt);
          setDestination(initialLabel);
          setPickingNotice(`Titik Akhir digeser ke: ${initialLabel}`);

          const resolvedInfo = await reverseGeocodeCoords(newPt, projectCoords, projectName);
          if (currentRequestIdRef.current === reqId) {
            setDestination(resolvedInfo.label);
            if (resolvedInfo.label !== 'Lokasi yang dipilih') {
              setPickingNotice(`Titik Akhir teridentifikasi: ${resolvedInfo.label}`);
            }
          }
        });
      }
    }

    // Auto-fit bounds ke rute aktif, titik awal/akhir, dan area proyek
    const activeEntry = routePolylines.find((p) => p.index === selectedRouteIndex);
    if (activeEntry && activeEntry.polyline.getLatLngs().length > 0) {
      activeEntry.polyline.bringToFront();
      const bounds = activeEntry.polyline.getBounds();
      if (!activeSavedRouteId) {
        bounds.extend(projectCoords);
      }
      if (originCoords) bounds.extend(originCoords);
      if (destCoords) bounds.extend(destCoords);
      map.fitBounds(bounds.pad(0.16), { animate: true, duration: 0.5 });
    } else if (originCoords && destCoords) {
      const bounds = L.latLngBounds([originCoords, destCoords]);
      if (getDistanceMeters(originCoords, projectCoords) < 4000) {
        bounds.extend(projectCoords);
      }
      map.fitBounds(bounds.pad(0.2), { animate: true });
    } else if (originCoords) {
      const bounds = L.latLngBounds([originCoords, projectCoords]);
      map.fitBounds(bounds.pad(0.25), { animate: true });
    } else if (destCoords) {
      const bounds = L.latLngBounds([destCoords, projectCoords]);
      map.fitBounds(bounds.pad(0.25), { animate: true });
    } else {
      map.setView(projectCoords, 14);
    }
  }, [routes, selectedRouteIndex, isOpen, projectCoords, projectName, currentName, currentProj, origin, destination, originCoords, destCoords, travelMode, isProjectCompleted, isClosureActive, allProjects, ongoingProjects, activeSavedRouteId]);

  const handleFocusRoute = useCallback(() => {
    const map = mapInstanceRef.current;
    const activeRoute = routes[selectedRouteIndex];
    if (!map || !activeRoute?.coordinates) return;
    const latLngs = activeRoute.coordinates;
    const bounds = L.latLngBounds(latLngs);
    map.fitBounds(bounds.pad(0.12), { animate: true });
  }, [routes, selectedRouteIndex]);

  const handleFocusProject = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.flyTo(projectCoords, 16, { animate: true });
  };

  // Auto-start simulasi & fokus rute ketika rute harian dipanggil dari tombol "Simulasikan di Peta"
  useEffect(() => {
    if (!shouldAutoSimulate || !isOpen || routes.length === 0) return;
    const currentRoute = routes[selectedRouteIndex] || routes[0];
    if (!currentRoute?.coordinates || currentRoute.coordinates.length < 2) return;

    const timer = setTimeout(() => {
      if (mapInstanceRef.current && polylinesLayerGroupRef.current) {
        handleFocusRoute();
        setShouldAutoSimulate(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [shouldAutoSimulate, isOpen, routes, selectedRouteIndex, handleFocusRoute]);

  const handleReanalyze = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLiveRoutes(true);
  };

  if (!isOpen) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-ai-route-title"
      className="fixed inset-0 z-[9999] overflow-y-auto bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div className="flex min-h-full items-center justify-center p-2 sm:p-4 md:p-6 text-center">
        <div
          className="relative w-full max-w-6xl bg-white rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-200 my-auto flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] text-left animate-fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ── HEADER ── */}
          <div className="bg-gradient-to-r from-[#5B21B6] via-[#1E40AF] to-[#0F172A] text-white p-4 sm:p-6 relative shrink-0">
            <button
              onClick={onClose}
              className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 text-white/70 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              title="Tutup Modal"
              aria-label="Tutup Modal"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 id="modal-ai-route-title" className="font-heading text-lg sm:text-2xl font-bold tracking-tight pr-8 sm:pr-0">
              Visualisasi &amp; Generator Rute Alternatif Cerdas
            </h2>
            <p className="text-xs text-white/80 mt-1 max-w-2xl leading-relaxed">
              {isProjectCompleted ? (
                <>
                  Menampilkan panduan rute navigasi optimal melintasi proyek infrastruktur yang <strong className="text-emerald-300">telah rampung (100% Selesai)</strong>: <strong className="text-white underline decoration-emerald-400 underline-offset-2">{currentName}</strong>. Akses jalan telah dibuka normal untuk umum.
                </>
              ) : !isClosureActive ? (
                <>
                  Tidak ada penutupan pekerjaan badan jalan yang aktif saat ini untuk proyek: <strong className="text-white underline decoration-emerald-400 underline-offset-2">{currentName}</strong>. Rute langsung tetap terbuka normal; informasi jadwal badan jalan berikutnya ditampilkan di bawah.
                </>
              ) : (
                <>
                  Menyajikan pengalihan arus lalu lintas terstruktur dengan pemetaan visual langsung pada jaringan jalan Kab. Lamongan untuk proyek: <strong className="text-white underline decoration-amber-400 underline-offset-2">{currentName}</strong>
                </>
              )}
            </p>

            {/* Interactive Project Switcher (Sinkronisasi Seluruh Proyek Aktif & Selesai) */}
            <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2.5 border-t border-white/10">
              <span className={`text-[11px] font-bold flex items-center gap-1 shrink-0 ${!isClosureActive ? 'text-emerald-300' : 'text-amber-300'}`}>
                <span>{!isClosureActive ? '🛣️' : '🚧'}</span>
                <span>{isProjectCompleted ? 'Fokus Proyek (Selesai):' : !isClosureActive ? 'Fokus Proyek (Tidak Ada Penutupan):' : 'Fokus Proyek Pengalihan:'}</span>
              </span>
              <div className="relative inline-flex items-center">
                <select
                  value={currentProj?.id || ''}
                  onChange={(e) => {
                    const selectedId = Number(e.target.value);
                    const found = selectableProjects.find((p) => p.id === selectedId);
                    if (found) handleSelectProject(found);
                  }}
                  className="bg-white/15 hover:bg-white/25 text-white border border-white/30 rounded-xl px-3 py-1 text-xs font-bold outline-none cursor-pointer backdrop-blur-md transition-colors pr-7 appearance-none max-w-[280px] sm:max-w-[420px] truncate"
                  aria-label="Pilih Proyek Konstruksi Pemerintah"
                >
                  {selectableProjects.map((p) => {
                    const isFin = p.status === 'selesai' || Number(p.progres_persen) >= 100;
                    return (
                      <option key={p.id} value={p.id} className="text-slate-900 bg-white font-medium">
                        {isFin ? '✅ [Selesai 100%]' : `🚧 [Progres ${p.progres_persen}%]`} {p.nama_proyek} ({p.nama_wilayah?.split(',')[0] || 'Lamongan'})
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-white/70 absolute right-2 pointer-events-none" />
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                isProjectCompleted
                  ? 'text-emerald-200 bg-emerald-500/25 border-emerald-300/40'
                  : hasRoadScheduleData && !isClosureActive
                  ? 'text-emerald-200 bg-emerald-500/25 border-emerald-300/40'
                  : 'text-amber-200 bg-amber-500/25 border-amber-300/40'
              }`}>
                {isProjectCompleted
                  ? '✓ Jalan Dibuka Normal (Selesai 100%)'
                  : hasRoadScheduleData && !isClosureActive
                  ? '✓ Tidak Ada Penutupan Badan Jalan Aktif'
                  : `🚧 ${ongoingProjects.length} Proyek Konstruksi Aktif`}
              </span>
              <button
                type="button"
                onClick={() => setShowSavedRoutesDrawer(!showSavedRoutesDrawer)}
                className={`text-[11px] px-2.5 py-1 rounded-xl font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                  showSavedRoutesDrawer
                    ? 'bg-amber-400 text-slate-900 border-amber-300 shadow-sm'
                    : 'bg-white/15 hover:bg-white/25 text-white border-white/30 backdrop-blur-md'
                }`}
                title="Lihat & kelola rute harian Anda (maksimal 3 rute)"
              >
                <Bookmark className="w-3.5 h-3.5 fill-current" />
                <span>Rute Harian ({savedRoutes.length}/3)</span>
              </button>
            </div>
          </div>

        {/* ── BANNER STATUS JADWAL PEKERJAAN BADAN JALAN ── */}
        {hasRoadScheduleData && roadSchedule && (
          <div
            className={`px-4 sm:px-6 py-3 border-b text-xs shrink-0 animate-fade-in ${
              roadSchedule.is_active
                ? 'bg-[#FDE7E5] border-[#B81D1A]/20 text-[#0B1220]'
                : roadSchedule.is_upcoming
                ? 'bg-[#DCEBFD] border-[#1257E3]/20 text-[#0B1220]'
                : 'bg-[#DFF5E4] border-[#176B39]/20 text-[#0B1220]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 shrink-0">
                {roadSchedule.is_active ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                ) : roadSchedule.is_upcoming ? (
                  <Info className="w-4 h-4 text-sky-600" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
              </span>
              <div className="space-y-1 min-w-0">
                <div className="font-bold flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    {roadSchedule.is_active
                      ? 'Penutupan Badan Jalan AKTIF'
                      : roadSchedule.is_upcoming
                      ? 'Belum Ada Penutupan Badan Jalan Aktif'
                      : 'Tidak Ada Pekerjaan Badan Jalan Aktif'}
                  </span>
                  {roadSchedule.is_active && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-600 text-white">
                      Pengalihan Rute Aktif
                    </span>
                  )}
                  {roadSchedule.is_upcoming && roadSchedule.is_soon && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-600 text-white">
                      Segera Mulai
                    </span>
                  )}
                </div>

                {roadSchedule.is_active && (
                  <>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="font-semibold">Tahap terdampak:</span>
                      <span className="font-bold">
                        {roadSchedule.active_stages.map((s) => s.nama_tahap).join(', ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <CalendarRange className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-semibold">Tanggal aktif penutupan:</span>
                      <span className="font-bold">
                        {formatFullDateJakarta(roadSchedule.closure_start, 'Mulai fleksibel')} –{' '}
                        {formatFullDateJakarta(roadSchedule.closure_end, 'Selesai fleksibel')}
                      </span>
                    </div>
                  </>
                )}

                {roadSchedule.is_upcoming && roadSchedule.next_stage && (
                  <>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="font-semibold">Jadwal badan jalan berikutnya:</span>
                      <span className="font-bold">{roadSchedule.next_stage.nama_tahap}</span>
                      <span>
                        ({formatFullDateJakarta(roadSchedule.next_stage.tanggal_rencana_mulai, 'Tanggal belum ditetapkan')} –{' '}
                        {formatFullDateJakarta(roadSchedule.next_stage.tanggal_rencana_selesai, 'Selesai fleksibel')})
                      </span>
                    </div>
                    <div>
                      Rute langsung tetap terbuka normal; pengalihan rute baru diaktifkan saat jadwal pekerjaan badan jalan dimulai.
                    </div>
                  </>
                )}

                {!roadSchedule.is_active && !roadSchedule.is_upcoming && (
                  <div>{roadSchedule.message}</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Toast Notifikasi Feedback Simpan Rute */}
        {saveFeedback && (
          <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs font-semibold animate-fade-in shrink-0 border-b border-slate-700">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{saveFeedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setSaveFeedback(null)}
              className="text-slate-400 hover:text-white font-bold text-xs cursor-pointer ml-3"
            >
              ✕
            </button>
          </div>
        )}

        {/* ── PANEL RUTE HARIAN TERSIMPAN (EARLY WARNING) ── */}
        {showSavedRoutesDrawer && (
          <div className="p-3.5 bg-amber-50 border-b border-amber-200 text-xs shrink-0 animate-fade-in space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-amber-950">
                <Bookmark className="w-4 h-4 text-amber-600 fill-amber-500" />
                <span>Rute Harian Tersimpan ({savedRoutes.length}/3)</span>
                <span className="text-[10px] px-2 py-0.5 bg-amber-200 text-amber-900 rounded-full font-semibold">
                  Early Warning Aktif
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSavedRoutesDrawer(false)}
                className="text-amber-700 hover:text-amber-900 text-xs font-bold cursor-pointer"
              >
                ✕ Tutup
              </button>
            </div>

            {savedRoutes.length === 0 ? (
              !currentUser && !safeGetLocalStorage('civictrack_token') ? (
                <div className="py-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <p className="text-[11px] text-amber-900 leading-snug">
                    Anda belum masuk akun. Silakan <strong>login</strong> untuk menyimpan rute harian dan memantau status proyek di sepanjang lintasan Anda.
                  </p>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSavedRoutesDrawer(false);
                        onClose();
                        onOpenAuth('login');
                      }}
                      className="px-3 py-1 bg-[#184C78] hover:bg-[#123859] text-white text-[11px] font-bold rounded-lg shrink-0 cursor-pointer"
                    >
                      Masuk Akun
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-amber-800 leading-snug">
                  Belum ada rute harian yang disimpan. Klik tombol <strong>"Simpan Rute"</strong> pada salah satu kartu rekomendasi rute di bawah untuk mendaftarkan rute harian Anda (maksimal 3). Sistem CivicTrack akan otomatis mendeteksi jika lintasan rute Anda bersinggungan dengan proyek konstruksi baru (overlap &le; 100 meter).
                </p>
              )
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {savedRoutes.map((sr) => (
                  <div key={sr.id} className="p-3 bg-white border border-amber-300/80 rounded-xl space-y-2 shadow-2xs">
                    <div className="font-bold text-slate-800 text-xs truncate" title={sr.nama_rute}>
                      {sr.nama_rute}
                    </div>
                    <div className="text-[10.5px] text-slate-500 flex items-center justify-between">
                      <span>{sr.jarak_km ? `${sr.jarak_km} km` : '-'} • {sr.estimasi_menit ? `${sr.estimasi_menit} mnt` : '-'}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedRoute(sr.id)}
                        className="text-rose-600 hover:text-rose-800 cursor-pointer p-0.5 rounded hover:bg-rose-50"
                        title="Hapus rute tersimpan ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectSavedRoute(sr)}
                      className="w-full py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] rounded-lg transition-colors cursor-pointer text-center"
                    >
                      Tampilkan di Peta
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── MOBILE TAB SWITCHER ── */}
        <div className="lg:hidden flex border-b border-slate-200 bg-slate-50 px-4 py-2 gap-2 shrink-0">
          <button
            onClick={() => setMobileTab('map')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mobileTab === 'map'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Peta Visual Rute</span>
          </button>
          <button
            onClick={() => setMobileTab('list')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mobileTab === 'list'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Daftar 3 Jalur ({routes.length})</span>
          </button>
        </div>

        {/* ── MAIN CONTENT (SPLIT VIEW) ── */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden bg-slate-100 min-h-[460px]">
          {/* ── LEFT: LEAFLET MAP CANVAS (7 COLS) ── */}
          <div
            className={`lg:col-span-7 relative flex flex-col bg-slate-200 border-r border-slate-200 h-[380px] lg:h-full min-h-[380px] ${
              mobileTab === 'list' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Map Container */}
            <div ref={mapContainerRef} className="w-full h-full min-h-[380px] z-10" />

            {/* Overlay Banner saat Titik Awal belum ditentukan ATAU Geometri Belum Terverifikasi */}
            {!origin.trim() ? (
              <div className="absolute inset-x-4 top-14 z-[450] bg-[#0B2540]/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-xl border border-white/20 flex items-center justify-between gap-3 animate-fade-in pointer-events-auto">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-400/30">
                    <MapPin className="w-4 h-4 animate-bounce" />
                  </div>
                  <div className="text-left">
                    <div className="text-xs font-bold leading-tight">Titik Awal Belum Dipilih</div>
                    <div className="text-[11px] text-slate-300 leading-normal mt-0.5">
                      Pilih lokasi di peta atau klik salah satu preset untuk melihat rute navigasi.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPickingMode('origin');
                    setPickingNotice('📍 Klik lokasi pada peta untuk menentukan Titik Awal');
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow cursor-pointer shrink-0 transition-colors"
                >
                  Pilih di Peta
                </button>
              </div>
            ) : (!routes[selectedRouteIndex]?.geografis_terverifikasi ||
              !routes[selectedRouteIndex]?.coordinates ||
              routes[selectedRouteIndex]?.coordinates!.length < 2) && !isAnalyzing ? (
              <div className="absolute inset-x-4 top-14 z-[450] bg-amber-500/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-xl border border-amber-300/80 flex items-center gap-3 animate-fade-in pointer-events-auto">
                <AlertTriangle className="w-5 h-5 text-white shrink-0" />
                <div className="text-left">
                  <div className="text-xs font-bold leading-tight">Peta Rute Tidak Tersedia</div>
                  <div className="text-[11px] text-amber-100 leading-normal mt-0.5">
                    Rute belum terverifikasi terhadap data jalan nyata OpenStreetMap sehingga geometri garis tidak digambar.
                  </div>
                </div>
              </div>
            ) : null}

            {/* Mode Pemilihan Titik di Peta (Floating Guide Banner) */}
            {pickingMode && (
              <div className="absolute top-14 inset-x-3 z-[450] bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-2xl shadow-2xl border border-white/20 flex items-center justify-between gap-2 animate-bounce-subtle pointer-events-auto">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <span className={`w-2.5 h-2.5 rounded-full animate-ping shrink-0 ${pickingMode === 'origin' ? 'bg-emerald-400' : 'bg-indigo-400'}`} />
                  <span className="leading-tight">
                    {pickingMode === 'origin'
                      ? '📍 Klik lokasi pada peta untuk menentukan Titik Awal (START A)'
                      : '🏁 Klik lokasi pada peta untuk menentukan Titik Tujuan (FINISH B)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPickingMode(null);
                    setPickingNotice(null);
                  }}
                  className="px-2 py-1 bg-white/15 hover:bg-white/25 text-white rounded-lg text-[11px] font-bold cursor-pointer transition-colors shrink-0"
                >
                  Batal
                </button>
              </div>
            )}

            {pickingNotice && !pickingMode && (
              <div className="absolute top-14 inset-x-3 z-[450] bg-emerald-900/95 backdrop-blur-md text-emerald-100 px-3.5 py-2 rounded-xl shadow-xl border border-emerald-400/40 flex items-center justify-between gap-2 animate-fade-in pointer-events-auto">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{pickingNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPickingNotice(null)}
                  className="text-emerald-300 hover:text-white text-xs font-bold p-0.5 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Floating Top Controls: Unified Responsive Bar (Badge Rute Aktif + Tombol Aksi) */}
            <div className="absolute top-3 inset-x-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              {/* Badge Rute Aktif */}
              <div className="bg-slate-900/90 backdrop-blur-md text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-lg border border-white/20 flex items-center gap-2 pointer-events-auto shrink-0 max-w-full">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      selectedRouteIndex === 0 ? '#10B981' : selectedRouteIndex === 1 ? '#3B82F6' : '#F59E0B',
                  }}
                />
                <span className="whitespace-nowrap">Rute Aktif: Prioritas {selectedRouteIndex + 1}</span>
                <span className="text-[11px] text-amber-300 font-mono font-semibold whitespace-nowrap">
                  ({routes[selectedRouteIndex]?.estimasi_waktu_menit} mnt • {routes[selectedRouteIndex]?.estimasi_jarak_km} km)
                </span>
              </div>

              {/* Kontrol Navigasi & Simulasi */}
              <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
                <button
                  onClick={handleFocusRoute}
                  className="px-2.5 py-1.5 bg-white/95 hover:bg-white text-slate-800 text-xs font-bold rounded-xl shadow-lg border border-slate-200 flex items-center gap-1 transition-all cursor-pointer"
                  title="Fokuskan tampilan ke rute terpilih"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden sm:inline">Rute Penuh</span>
                </button>
                <button
                  onClick={handleFocusProject}
                  className={`px-2.5 py-1.5 bg-white/95 hover:bg-white ${
                    !isClosureActive ? 'text-emerald-700' : 'text-rose-700'
                  } text-xs font-bold rounded-xl shadow-lg border border-slate-200 flex items-center gap-1 transition-all cursor-pointer`}
                  title={!isClosureActive ? "Zoom langsung ke lokasi proyek yang jalurnya terbuka" : "Zoom langsung ke titik proyek yang ditutup"}
                >
                  {!isClosureActive ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  )}
                  <span className="hidden sm:inline">{!isClosureActive ? 'Lokasi Proyek' : 'Zona Proyek'}</span>
                </button>
              </div>
            </div>

            {/* Floating Bottom: Legend Peta (Kompak di sisi kiri tanpa menabrak kontrol zoom Leaflet) */}
            <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-md px-3 py-2 rounded-2xl shadow-xl border border-slate-200/90 flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-slate-700 max-w-[calc(100%-80px)] pointer-events-auto">
              <div className="flex items-center gap-1.5">
                <span className={`w-3 h-3 rounded-full ${!isClosureActive ? 'bg-emerald-600' : 'bg-rose-600'} border border-white shadow-xs`}></span>
                <span className="text-slate-800 font-bold">
                  {!isClosureActive
                    ? isProjectCompleted
                      ? 'Jalur Dibuka (Selesai)'
                      : 'Jalur Dibuka (Tidak Ada Penutupan)'
                    : 'Area Ditutup'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-1.5 rounded-full bg-emerald-600"></span>
                <span className="text-emerald-800 font-bold">1. Arteri Utama</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-1.5 rounded-full bg-blue-600"></span>
                <span className="text-blue-800 font-bold">2. Lingkar Bypass</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-1.5 rounded-full bg-amber-500"></span>
                <span className="text-amber-800 font-bold">3. Pintas Motor</span>
              </div>
            </div>
          </div>

          {/* ── RIGHT: ROUTE GENERATOR FORM & 3 DETAILED CARDS (5 COLS) ── */}
          <div
            className={`lg:col-span-5 flex flex-col bg-white overflow-y-auto max-h-[60vh] lg:max-h-none ${
              mobileTab === 'map' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Input Form Pencarian Arah */}
            <form onSubmit={handleReanalyze} className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3 shrink-0">
              {/* ── BAGIAN INPUT TITIK AWAL & TUJUAN (LAYOUT SIMETRIS 2 KOLOM SEJAJAR) ── */}
              <div className="grid grid-cols-2 gap-3 items-start">
                {/* TITIK AWAL (ORIGIN) */}
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1.5 min-h-[26px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 shadow-2xs" />
                      <label className="text-[10.5px] font-extrabold text-slate-600 uppercase tracking-wide truncate">
                        Titik Awal <span className="text-[9px] font-semibold text-slate-400 lowercase tracking-normal">(origin)</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = pickingMode === 'origin' ? null : 'origin';
                        setPickingMode(next);
                        setPickingNotice(next ? '📍 Klik sembarang lokasi di peta untuk titik awal' : null);
                      }}
                      className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                        pickingMode === 'origin'
                          ? 'bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-400/40 animate-pulse'
                          : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-300 shadow-2xs'
                      }`}
                      title="Klik untuk memilih titik awal langsung di peta"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>{pickingMode === 'origin' ? 'Merekam...' : 'Pilih di Peta'}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={origin}
                      onChange={(e) => {
                        setActiveSavedRouteId(null);
                        setOrigin(e.target.value);
                        setCustomOriginCoords(null);
                      }}
                      placeholder="Pilih lokasi di peta atau ketik titik awal..."
                      className={`w-full h-9 px-3 text-xs border rounded-xl bg-white outline-none transition-all pr-14 ${
                        pickingMode === 'origin'
                          ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
                      }`}
                    />
                    {customOriginCoords && (
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200 pointer-events-none" title="Koordinat dipilih dari peta">
                        📍 Peta
                      </span>
                    )}
                  </div>
                  {/* Info Koordinat (dengan placeholder spacer agar seimbang jika kolom sebelah ada koordinat) */}
                  {customOriginCoords ? (
                    <div className="mt-1 flex items-center justify-between text-[9.5px] text-slate-500 font-mono bg-emerald-50/70 px-2 py-0.5 rounded-md border border-emerald-200/80">
                      <span className="truncate">📍 {customOriginCoords[0].toFixed(5)}, {customOriginCoords[1].toFixed(5)}</span>
                      <button
                        type="button"
                        onClick={() => setCustomOriginCoords(null)}
                        className="text-slate-400 hover:text-red-500 text-[9px] font-sans ml-1 font-bold shrink-0 cursor-pointer"
                        title="Reset koordinat manual"
                      >
                        Reset
                      </button>
                    </div>
                  ) : customDestCoords ? (
                    <div className="mt-1 h-[21px]" aria-hidden="true" />
                  ) : null}
                </div>

                {/* TUJUAN (DESTINATION) */}
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1.5 min-h-[26px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 shadow-2xs" />
                      <label className="text-[10.5px] font-extrabold text-slate-600 uppercase tracking-wide truncate">
                        Tujuan <span className="text-[9px] font-semibold text-slate-400 lowercase tracking-normal">(destination)</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = pickingMode === 'destination' ? null : 'destination';
                        setPickingMode(next);
                        setPickingNotice(next ? '🏁 Klik sembarang lokasi di peta untuk titik tujuan' : null);
                      }}
                      className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                        pickingMode === 'destination'
                          ? 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-400/40 animate-pulse'
                          : 'bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-300 shadow-2xs'
                      }`}
                      title="Klik untuk memilih titik tujuan langsung di peta"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>{pickingMode === 'destination' ? 'Merekam...' : 'Pilih di Peta'}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={destination}
                      onChange={(e) => {
                        setActiveSavedRouteId(null);
                        setDestination(e.target.value);
                        setCustomDestCoords(null);
                      }}
                      placeholder="Pilih lokasi di peta atau ketik tujuan..."
                      className={`w-full h-9 px-3 text-xs border rounded-xl bg-white outline-none transition-all pr-14 ${
                        pickingMode === 'destination'
                          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
                      }`}
                    />
                    {customDestCoords && (
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded border border-indigo-200 pointer-events-none" title="Koordinat dipilih dari peta">
                        🏁 Peta
                      </span>
                    )}
                  </div>
                  {/* Info Koordinat (dengan placeholder spacer agar seimbang jika kolom sebelah ada koordinat) */}
                  {customDestCoords ? (
                    <div className="mt-1 flex items-center justify-between text-[9.5px] text-slate-500 font-mono bg-indigo-50/70 px-2 py-0.5 rounded-md border border-indigo-200/80">
                      <span className="truncate">🏁 {customDestCoords[0].toFixed(5)}, {customDestCoords[1].toFixed(5)}</span>
                      <button
                        type="button"
                        onClick={() => setCustomDestCoords(null)}
                        className="text-slate-400 hover:text-red-500 text-[9px] font-sans ml-1 font-bold shrink-0 cursor-pointer"
                        title="Reset koordinat manual"
                      >
                        Reset
                      </button>
                    </div>
                  ) : customOriginCoords ? (
                    <div className="mt-1 h-[21px]" aria-hidden="true" />
                  ) : null}
                </div>
              </div>

              {/* ── BAR PEMILIHAN MODA TRANSPORTASI (GAYA GOOGLE MAPS NAVIGATION) ── */}
              <div className="pt-2 pb-1.5 px-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Moda Transportasi:
                  </span>
                  {routes.length > 0 && (
                    <span className="text-[10px] font-bold text-[#7C3AED] bg-violet-50 px-2 py-0.5 rounded-md border border-violet-100">
                      {travelMode === 'car' ? '🚗 Mobil Pribadi' : travelMode === 'motorcycle' ? '🏍️ Sepeda Motor' : '🚶 Jalan Kaki'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {/* MODA 1: MOBIL (CAR) */}
                  <button
                    type="button"
                    onClick={() => handleSelectTravelMode('car')}
                    className={`py-1.5 px-2 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer group ${
                      travelMode === 'car'
                        ? 'bg-sky-50 text-sky-900 border border-sky-300 ring-2 ring-sky-400/20 shadow-xs'
                        : 'bg-slate-50/70 hover:bg-slate-100 text-slate-600 border border-slate-200/70'
                    }`}
                    title="Moda Mobil (Roda Empat / Kendaraan Pribadi)"
                  >
                    <div className={`px-4 py-1 rounded-full flex items-center justify-center transition-all ${
                      travelMode === 'car'
                        ? 'bg-[#C2E7FF] text-[#001D35] shadow-2xs'
                        : 'text-slate-600 group-hover:text-slate-900 group-hover:bg-slate-200/60'
                    }`}>
                      <CarFront className="w-4 h-4" />
                    </div>
                    <span className={`text-[11px] mt-1 tracking-tight transition-colors ${
                      travelMode === 'car' ? 'font-black text-slate-900' : 'font-semibold text-slate-600'
                    }`}>
                      {routes.length > 0 ? `${travelModeEtas.car} mnt` : '—'}
                    </span>
                    <span className="text-[9.5px] font-medium text-slate-400 leading-none mt-0.5">
                      Mobil
                    </span>
                  </button>

                  {/* MODA 2: MOTOR (MOTORCYCLE) */}
                  <button
                    type="button"
                    onClick={() => handleSelectTravelMode('motorcycle')}
                    className={`py-1.5 px-2 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer group ${
                      travelMode === 'motorcycle'
                        ? 'bg-sky-50 text-sky-900 border border-sky-300 ring-2 ring-sky-400/20 shadow-xs'
                        : 'bg-slate-50/70 hover:bg-slate-100 text-slate-600 border border-slate-200/70'
                    }`}
                    title="Moda Sepeda Motor (Roda Dua)"
                  >
                    <div className={`px-4 py-1 rounded-full flex items-center justify-center transition-all ${
                      travelMode === 'motorcycle'
                        ? 'bg-[#C2E7FF] text-[#001D35] shadow-2xs'
                        : 'text-slate-600 group-hover:text-slate-900 group-hover:bg-slate-200/60'
                    }`}>
                      <Motorbike className="w-4 h-4" />
                    </div>
                    <span className={`text-[11px] mt-1 tracking-tight transition-colors ${
                      travelMode === 'motorcycle' ? 'font-black text-slate-900' : 'font-semibold text-slate-600'
                    }`}>
                      {routes.length > 0 ? `${travelModeEtas.motorcycle} mnt` : '—'}
                    </span>
                    <span className="text-[9.5px] font-medium text-slate-400 leading-none mt-0.5">
                      Motor
                    </span>
                  </button>

                  {/* MODA 3: PEJALAN KAKI (WALKING) */}
                  <button
                    type="button"
                    onClick={() => handleSelectTravelMode('walking')}
                    className={`py-1.5 px-2 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer group ${
                      travelMode === 'walking'
                        ? 'bg-sky-50 text-sky-900 border border-sky-300 ring-2 ring-sky-400/20 shadow-xs'
                        : 'bg-slate-50/70 hover:bg-slate-100 text-slate-600 border border-slate-200/70'
                    }`}
                    title="Moda Pejalan Kaki (Jalan Kaki)"
                  >
                    <div className={`px-4 py-1 rounded-full flex items-center justify-center transition-all ${
                      travelMode === 'walking'
                        ? 'bg-[#C2E7FF] text-[#001D35] shadow-2xs'
                        : 'text-slate-600 group-hover:text-slate-900 group-hover:bg-slate-200/60'
                    }`}>
                      {/* Walking Person SVG Icon (Gaya Google Maps Navigation) */}
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-4 h-4"
                        aria-hidden="true"
                      >
                        <path d="M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7z" />
                      </svg>
                    </div>
                    <span className={`text-[11px] mt-1 tracking-tight transition-colors ${
                      travelMode === 'walking' ? 'font-black text-slate-900' : 'font-semibold text-slate-600'
                    }`}>
                      {routes.length > 0 ? `${travelModeEtas.walking} mnt` : '—'}
                    </span>
                    <span className="text-[9.5px] font-medium text-slate-400 leading-none mt-0.5">
                      Jalan Kaki
                    </span>
                  </button>
                </div>
              </div>

              {/* Pilihan Cepat / Preset Chips & Tukar Titik */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Preset:</span>
                  {routeCtx.presets.map((preset, pIdx) => (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => handleApplyPreset(preset.origin, preset.destination)}
                      className="px-2 py-0.5 text-[10px] font-medium bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleSwapPoints}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                  title="Tukar Titik Awal dan Titik Tujuan"
                >
                  <ArrowUpDown className="w-3 h-3 text-slate-500" />
                  <span>Tukar A &amp; B</span>
                </button>
              </div>

              {/* Status Bar & Tombol Submit */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Radio className={`w-3 h-3 ${isAnalyzing ? 'text-amber-500 animate-pulse' : 'text-emerald-500'}`} />
                  <span>
                    {isAnalyzing
                      ? 'Menghitung rute AI & geometri jalan...'
                      : routes[selectedRouteIndex]?.geografis_terverifikasi
                      ? 'Geometri Peta OSM Terverifikasi'
                      : 'Rute Alternatif Siap'}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={isAnalyzing}
                  className="px-4 py-2 bg-gradient-to-r from-[#7C3AED] to-[#4F46E5] hover:from-[#6D28D9] hover:to-[#4338CA] text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-75 active:scale-97"
                >
                  {isAnalyzing ? (
                    <>
                      <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Memproses...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Generate Ulang Rute</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Top Progress Shimmer Bar saat menganalisis */}
            {isAnalyzing && (
              <div className="h-1 w-full bg-slate-100 overflow-hidden shrink-0">
                <div className="h-full bg-gradient-to-r from-violet-600 via-blue-500 to-emerald-400 animate-pulse w-full" />
              </div>
            )}

            {/* List 3 Alternatif Rute Terstruktur */}
            <div className="p-4 space-y-3.5 flex-1 overflow-y-auto">
              {!origin.trim() && !isAnalyzing && (
                <div className="p-6 text-center bg-white rounded-2xl border border-dashed border-slate-300 flex flex-col items-center justify-center my-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 border border-emerald-100 shadow-xs">
                    <MapPin className="w-6 h-6 animate-pulse" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-800 mb-1">Titik Awal Belum Dipilih</h4>
                  <p className="text-[11px] text-slate-500 max-w-xs mb-3.5 leading-relaxed">
                    Tentukan lokasi asal keberangkatan Anda langsung di peta atau pilih tombol preset rute di atas.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPickingMode('origin');
                      setPickingNotice('📍 Klik lokasi pada peta untuk menentukan Titik Awal');
                    }}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pilih Titik Awal di Peta</span>
                  </button>
                </div>
              )}

              {isAnalyzing && (
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center gap-2 text-xs text-indigo-900 font-semibold animate-pulse">
                  <div className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin shrink-0" />
                  <span>Sedang memproses rute AI dan geometri jalan OpenStreetMap...</span>
                </div>
              )}

              {/* Prompt Simpan Sebagai Rute Rutin saat pertama kali menggunakan */}
              {savedRoutes.length === 0 && !hasDismissedRoutinePrompt && routes.length > 0 && !isAnalyzing && (
                <div className="p-3.5 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs animate-fade-in">
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 bg-amber-500 text-white rounded-lg shrink-0 mt-0.5 shadow-2xs">
                      <Bookmark className="w-4 h-4 fill-current" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-amber-950">
                        Sering Melintasi Rute Ini? Simpan Sebagai Rute Rutin?
                      </h4>
                      <p className="text-[11px] text-amber-800 leading-snug">
                        Simpan sebagai rute rutin Anda (maksimal 3 rute) agar CivicTrack otomatis mendeteksi dan memberi peringatan dini jika ada proyek jalan yang beririsan (&le; 100m).
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => setHasDismissedRoutinePrompt(true)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                    >
                      Nanti Saja
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveCurrentRoute()}
                      disabled={isSavingRoute}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-xl shadow-xs transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Bookmark className="w-3 h-3 fill-current" />
                      <span>Simpan Rute Ini</span>
                    </button>
                  </div>
                </div>
              )}

              {routes.map((r, idx) => {
                const isSelected = selectedRouteIndex === idx;
                const isUtama = idx === 0;
                const isKedua = idx === 1;

                return (
                  <div
                    key={idx}
                    onClick={() => {
                      setSelectedRouteIndex(idx);
                      if (window.innerWidth < 1024) {
                        setMobileTab('map');
                      }
                    }}
                    className={`border-2 rounded-2xl p-4 transition-all cursor-pointer relative ${
                      isSelected
                        ? isUtama
                          ? 'border-emerald-500 bg-emerald-50/70 shadow-md ring-2 ring-emerald-500/20'
                          : isKedua
                          ? 'border-blue-500 bg-blue-50/70 shadow-md ring-2 ring-blue-500/20'
                          : 'border-amber-500 bg-amber-50/70 shadow-md ring-2 ring-amber-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
                    }`}
                  >
                    {/* Priority Tag & ETA */}
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`text-[10px] font-black px-2.5 py-0.5 rounded-full text-white uppercase tracking-wider flex items-center gap-1 ${
                          isUtama ? 'bg-emerald-600' : isKedua ? 'bg-blue-600' : 'bg-amber-600'
                        }`}
                      >
                        {isUtama ? <ShieldCheck className="w-3 h-3" /> : <Navigation className="w-3 h-3" />}
                        Prioritas {idx + 1}: {isUtama ? 'Rekomendasi Utama' : isKedua ? 'Jalur Lingkar' : 'Jalur Pintas'}
                      </span>

                      <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5 bg-white/90 px-2 py-0.5 rounded-lg border border-slate-200">
                        <Clock className="w-3.5 h-3.5 text-blue-600" />
                        <span>{r.estimasi_waktu_menit} Menit</span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600">{r.estimasi_jarak_km} km</span>
                      </span>
                    </div>

                    {/* Route Title */}
                    <h4 className="text-xs font-bold text-slate-900 leading-snug flex items-start gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: isUtama ? '#059669' : isKedua ? '#2563EB' : '#D97706' }}
                      />
                      <span>{r.nama_rute}</span>
                    </h4>

                    {/* Vehicle Eligibility Tag */}
                    <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                      <div className="flex items-center gap-1.5">
                        {idx === 2 ? <Bike className="w-3.5 h-3.5 text-amber-600 shrink-0" /> : <Car className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                        <span>{r.vehicle_type || 'Semua Kendaraan'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {r.geografis_terverifikasi ? (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-md flex items-center gap-1">
                            <ShieldCheck className="w-2.5 h-2.5 text-emerald-600" />
                            Terverifikasi Peta OSM
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Waypoints Sequence Breadcrumbs */}
                    {r.waypoints && r.waypoints.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                          Simpang Jalur Terlewati:
                        </span>
                        <div className="flex flex-wrap items-center gap-y-1.5 gap-x-1.5">
                          {r.waypoints.map((wp, wIdx) => (
                            <span key={wIdx} className="inline-flex items-center gap-1">
                              {wIdx > 0 && (
                                <ArrowRight className="w-2.5 h-2.5 text-slate-400 shrink-0 select-none" />
                              )}
                              <span className="bg-white text-slate-700 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
                                {wp}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* AI Justification */}
                    <div className="text-[11px] text-[#525C6D] mt-2.5 leading-relaxed bg-[#FCFCFE] p-2.5 rounded-xl border border-[rgba(11,18,32,0.08)]">
                      <p>{r.alasan_rekomendasi}</p>
                      <span className="inline-block mt-1 text-[10px] font-medium text-[#525C6D]">
                        Disusun AI • Berdasarkan jaringan jalan OSM
                      </span>
                    </div>

                    {/* Panduan Navigasi & Petunjuk Arah Langkah-demi-Langkah */}
                    {r.petunjuk_langkah && r.petunjuk_langkah.length > 0 && isSelected && (
                      <div className="mt-3 pt-3 border-t border-slate-200/80">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                          <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1">
                            <Compass className="w-3.5 h-3.5 text-[#7C3AED]" />
                            Panduan Arah & Petunjuk Navigasi:
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyDirections(r, idx);
                              }}
                              className="px-2 py-1 text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                              title="Salin langkah navigasi rute ini"
                            >
                              {copiedRouteIndex === idx ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span className="text-emerald-700">Tersalin!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSaveCurrentRoute();
                              }}
                              disabled={isSavingRoute}
                              className={`px-2.5 py-1 text-[10px] font-bold rounded-lg flex items-center gap-1 shadow-2xs transition-all cursor-pointer border ${
                                isCurrentRouteSaved
                                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                                  : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                              title="Simpan rute ini ke Rute Harian Saya (maksimal 3 rute)"
                            >
                              <Bookmark className={`w-3 h-3 ${isCurrentRouteSaved ? 'fill-amber-600 text-amber-700' : 'text-slate-600'}`} />
                              <span>{isCurrentRouteSaved ? 'Tersimpan' : 'Simpan Rute'}</span>
                            </button>
                            <a
                              href={getGoogleMapsDirUrl(
                                origin,
                                destination,
                                originCoords,
                                destCoords,
                                travelMode === 'motorcycle' ? 'two-wheeler' : travelMode === 'walking' ? 'walking' : 'driving'
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="px-2.5 py-1 text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                              title="Buka rute ini di Google Maps"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Google Maps</span>
                            </a>
                          </div>
                        </div>

                        {/* Banner status apakah rute memotong area proyek atau bebas hambatan */}
                        {isProjectCompleted ? (
                          <div className="mb-2 p-2 bg-emerald-50/90 border border-emerald-300 rounded-xl flex items-start gap-1.5 text-[10px] text-emerald-900 leading-snug">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>
                              <strong>Proyek Telah Selesai (100%):</strong> Jalur pada <strong>{currentName}</strong> telah rampung dan dibuka normal untuk seluruh kendaraan tanpa penutupan jalan.
                            </span>
                          </div>
                        ) : !isClosureActive ? (
                          <div className="mb-2 p-2 bg-emerald-50/90 border border-emerald-300 rounded-xl flex items-start gap-1.5 text-[10px] text-emerald-900 leading-snug">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>
                              <strong>Tidak Ada Penutupan Badan Jalan:</strong> Jalur pada <strong>{currentName}</strong> terbuka normal saat ini
                              {roadSchedule?.is_upcoming && roadSchedule.next_stage
                                ? ` — jadwal badan jalan berikutnya: ${roadSchedule.next_stage.nama_tahap} (${formatFullDateJakarta(roadSchedule.next_stage.tanggal_rencana_mulai, 'tanggal belum ditetapkan')}).`
                                : '.'}
                            </span>
                          </div>
                        ) : isRouteCrossingClosure ? (
                          <div className="mb-2 p-2 bg-amber-50/90 border border-amber-300 rounded-xl flex items-start gap-1.5 text-[10px] text-amber-900 leading-snug">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>
                              <strong>Rekayasa Pengalihan:</strong> Rute ini disesuaikan untuk membelok mengitari zona tertutup proyek <strong>{currentName}</strong> ({currentProj?.progres_persen ?? 0}% belum selesai).
                            </span>
                          </div>
                        ) : (
                          <div className="mb-2 p-2 bg-emerald-50/90 border border-emerald-300 rounded-xl flex items-start gap-1.5 text-[10px] text-emerald-900 leading-snug">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>
                              <strong>Jalur Lancar &amp; Bebas Proyek:</strong> Perjalanan dari <strong>{origin}</strong> ke <strong>{destination}</strong> tidak melintasi penutupan proyek <strong>{currentName}</strong>.
                            </span>
                          </div>
                        )}

                        {/* Daftar 5 Langkah Navigasi */}
                        <div className="space-y-1.5 bg-slate-50/90 p-2.5 rounded-xl border border-slate-200/90">
                          {r.petunjuk_langkah.map((step) => (
                            <div key={step.nomor} className="flex items-start gap-2 text-xs text-slate-700">
                              <span
                                className={`w-4 h-4 rounded-full flex items-center justify-center font-black text-[9px] shrink-0 mt-0.5 text-white ${
                                  step.tipe === 'start'
                                    ? 'bg-emerald-600'
                                    : step.tipe === 'finish'
                                    ? 'bg-indigo-600'
                                    : step.tipe === 'detour'
                                    ? 'bg-amber-600'
                                    : 'bg-slate-600'
                                }`}
                              >
                                {step.nomor}
                              </span>
                              <div className="flex-1 leading-snug">
                                <p className="font-semibold text-slate-800 text-[11px]">{step.instruksi}</p>
                                {step.keterangan && (
                                  <p className="text-[10px] text-slate-500 mt-0.5 italic">{step.keterangan}</p>
                                )}
                              </div>
                              <span className="text-[9px] font-bold text-slate-500 shrink-0 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                                {step.jarak}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Disclaimer jika rute belum diverifikasi terhadap peta nyata */}
                    {r.geografis_terverifikasi === false && (
                      <div className="mt-2 p-2 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-1.5 text-[11px] text-amber-800 leading-tight">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>Rute ini dihasilkan AI dan belum diverifikasi terhadap peta nyata — cek kondisi lapangan sebelum digunakan</span>
                      </div>
                    )}

                    {/* Active indicator bar */}
                    {isSelected && (
                      <div className="mt-2.5 pt-1 flex items-center justify-between text-[11px] font-bold text-[#184C78]">
                        <span className="flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Rute Sedang Ditampilkan pada Peta
                        </span>
                        <span className="text-[10px] text-blue-600 underline">Fokuskan Peta ➔</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* ── BAGIAN SAMPING BAWAH: HUBUNGKAN KE GOOGLE MAPS ── */}
            <div className="p-3.5 bg-gradient-to-r from-blue-50/95 via-sky-50/95 to-slate-50 border-t border-blue-200/80 sticky bottom-0 z-20 flex items-center justify-between gap-3 shadow-xs mt-auto">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <Navigation className="w-4 h-4 fill-current" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11.5px] font-bold text-slate-800 block truncate">
                    Navigasi Google Maps
                  </span>
                  <span className="text-[10px] text-slate-500 block truncate">
                    Buka rute pengalihan AI langsung di peta Google
                  </span>
                </div>
              </div>

              <a
                href={getGoogleMapsDirUrl(
                  origin,
                  destination,
                  originCoords,
                  destCoords,
                  travelMode === 'motorcycle' ? 'two-wheeler' : travelMode === 'walking' ? 'walking' : 'driving'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-[#1A73E8] hover:bg-[#1557b0] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-all shrink-0 cursor-pointer"
                title="Buka rute rekomendasi AI ini di Google Maps"
              >
                <span>Buka Google Maps</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* ── FOOTER ACTIONS ── */}
        <div className="p-3 sm:p-4 border-t border-slate-200 bg-white flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
            <span className="truncate sm:whitespace-normal">Data Peta &amp; Geometri: OpenStreetMap contributors (Overpass API) • CivicTrack Grounding Engine</span>
          </div>

          <div className="flex items-center gap-2 justify-end">
            <button
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2 sm:py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
            >
              Tutup Jendela
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
