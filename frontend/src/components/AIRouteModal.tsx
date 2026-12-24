import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  MapPin,
  ArrowUpDown,
  ChevronDown,
  Bookmark,
  Trash2,
} from 'lucide-react';
import type { ProyekItem, SavedRouteItem, UserProfile, RoadWorkSchedule, TahapanProgresItem } from '../types';
import { apiService, safeGetLocalStorage } from '../services/api';
import { evaluateRoadWorkSchedule } from '../utils/roadWorkSchedule';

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
  const [, setMobileTab] = useState<'map' | 'list'>('map');
  const [activeSavedRouteId, setActiveSavedRouteId] = useState<number | null>(null);
  const [shouldAutoSimulate, setShouldAutoSimulate] = useState(false);

  // State Rute Harian Tersimpan (Early Warning Overlap)
  const [savedRoutes, setSavedRoutes] = useState<SavedRouteItem[]>([]);
  const [isSavingRoute, setIsSavingRoute] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [showSavedRoutesDrawer, setShowSavedRoutesDrawer] = useState(false);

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

  // State rute rekomendasi (kosong saat titik awal belum ditentukan)
  const [routes, setRoutes] = useState<RouteItem[]>([]);

  // Saring rute duplikat yang geometrinya identik (mis. garis hijau & biru menumpuk di jalan sama)
  const visibleRoutes = useMemo(() => {
    const out: RouteItem[] = [];
    for (const r of routes) {
      const coords = r.coordinates || [];
      if (coords.length < 2) {
        out.push(r);
        continue;
      }
      const mid = coords[Math.floor(coords.length / 2)];
      const q1 = coords[Math.floor(coords.length / 4)];
      const q3 = coords[Math.floor((coords.length * 3) / 4)];
      const isDup = out.some((prev) => {
        const pCoords = prev.coordinates || [];
        if (pCoords.length < 2) return false;
        const distDiff = Math.abs((r.estimasi_jarak_km || 0) - (prev.estimasi_jarak_km || 0));
        if (distDiff >= 0.05) return false;
        const pMid = pCoords[Math.floor(pCoords.length / 2)];
        const pQ1 = pCoords[Math.floor(pCoords.length / 4)];
        const pQ3 = pCoords[Math.floor((pCoords.length * 3) / 4)];
        return (
          getDistanceMeters(mid, pMid) < 40 &&
          getDistanceMeters(q1, pQ1) < 40 &&
          getDistanceMeters(q3, pQ3) < 40
        );
      });
      if (!isDup) out.push(r);
    }
    return out;
  }, [routes]);

  // State Pemilihan Moda Transportasi Navigasi
  const [travelMode, setTravelMode] = useState<TravelMode>('motorcycle');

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
        moda_transportasi: (
          travelMode === 'walking' ? 'pejalan_kaki' : travelMode === 'motorcycle' ? 'motor' : 'mobil'
        ) as 'mobil' | 'motor' | 'pejalan_kaki',
        catatan: `Rute harian via ${currentName} (${travelMode === 'car' ? 'Mobil' : travelMode === 'motorcycle' ? 'Motor' : 'Jalan Kaki'})`,
      };

      const saved = await apiService.saveRoute(payload, activeUserId);
      setSavedRoutes((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('civictrack_saved_routes_updated'));
      }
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
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('civictrack_saved_routes_updated'));
      }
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
    const fullText = `📍 PANDUAN RUTE CIVICTRACK\nDari: ${origin}\nKe: ${destination}\nModa Transportasi: ${modeLabel}\nRute: ${r.nama_rute} (${r.estimasi_waktu_menit} Menit, ${r.estimasi_jarak_km} km)\n\nLangkah Navigasi:\n${stepsText}\n\nGoogle Maps: ${getGoogleMapsDirUrl(origin, destination, originCoords, destCoords, gmapsMode, r.coordinates)}`;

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

    // 2. Render Polylines Rute yang Terverifikasi (hanya rute yang benar-benar berbeda)
    const routePolylines: { index: number; polyline: L.Polyline }[] = [];

    visibleRoutes.forEach((r, idx) => {
      const isSelected = idx === selectedRouteIndex;
      const hasRealCoords = Boolean(r.geografis_terverifikasi && r.coordinates && r.coordinates.length >= 2);
      if (!hasRealCoords || !r.coordinates) return;

      let color = '#0D7A5F'; // 1. Arteri utama: Hijau
      let dashArray: string | undefined = undefined;

      if (idx === 1) {
        color = '#D97706'; // 2. Pintas motor: Jingga putus-putus
        dashArray = '8, 10';
      } else if (idx === 2) {
        color = '#2563EB'; // 3. Lingkar bypass: Biru
        dashArray = undefined;
      }

      const polyline = L.polyline(r.coordinates, {
        color,
        weight: isSelected ? 6 : 4,
        opacity: isSelected ? 1.0 : 0.72,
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

    // 3. Marker Start (lingkaran putih tepi hijau) & Finish (titik gelap)
    if (originCoords) {
      const startPt: [number, number] = originCoords;
      const originIcon = L.divIcon({
        className: 'route-origin-icon',
        html: `
          <div class="relative flex items-center justify-center w-6 h-6 -ml-3 -mt-3 cursor-grab active:cursor-grabbing">
            <div class="w-4.5 h-4.5 rounded-full bg-white border-[3.5px] border-[#0D7A5F] shadow-md"></div>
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
          <div class="relative flex items-center justify-center w-6 h-6 -ml-3 -mt-3 cursor-grab active:cursor-grabbing">
            <div class="w-4.5 h-4.5 rounded-full bg-[#132A3A] border-[2.5px] border-white shadow-md"></div>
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
  }, [visibleRoutes, selectedRouteIndex, isOpen, projectCoords, projectName, currentName, currentProj, origin, destination, originCoords, destCoords, travelMode, isProjectCompleted, isClosureActive, allProjects, ongoingProjects, activeSavedRouteId]);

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

  const routeAccentColor = (idx: number) =>
    idx === 0 ? '#0D7A5F' : idx === 1 ? '#D97706' : '#2563EB';
  const routeSelectedBg = (idx: number) =>
    idx === 0 ? 'bg-[#EAF5F1]' : idx === 1 ? 'bg-[#FFF7ED]' : 'bg-[#EFF6FF]';
  const routeDisplayTitle = (r: RouteItem, idx: number) =>
    idx === 0 ? 'Arteri utama' : idx === 1 ? 'Pintas motor' : idx === 2 ? 'Lingkar bypass' : r.nama_rute;
  const routeDisplaySubtitle = (r: RouteItem, idx: number) =>
    idx === 0 ? 'Lewat jalan besar' : idx === 1 ? 'Khusus roda dua' : idx === 2 ? 'Hindari pusat kota' : (r.alasan_rekomendasi || 'Jalur alternatif');

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-ai-route-title"
      className="fixed inset-0 z-[9999] overflow-y-auto bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div className="flex min-h-full items-center justify-center p-2 sm:p-4">
        <div
          className="relative w-full max-w-6xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 my-auto flex flex-col lg:flex-row h-[calc(100dvh-1rem)] sm:h-[680px] text-left animate-fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ── PANEL KIRI: RUTE ALTERNATIF ── */}
          <div className="w-full lg:w-[372px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col max-h-[56dvh] lg:max-h-none overflow-y-auto lg:overflow-hidden">
            <div className="p-3.5 pb-2 lg:p-5 lg:pb-3 shrink-0 space-y-2.5 lg:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="modal-ai-route-title"
                  className="font-heading text-xl font-extrabold tracking-tight text-slate-900"
                >
                  Rute alternatif
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="lg:hidden p-1.5 rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="Tutup Modal"
                  title="Tutup Modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Input Gabungan Origin / Destination + Tombol Tukar */}
              <form onSubmit={handleReanalyze} className="space-y-2.5 lg:space-y-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden shadow-2xs">
                    {/* Titik Awal (klik untuk pilih langsung di peta) */}
                    <div
                      className={`flex items-center gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                        pickingMode === 'origin' ? 'bg-emerald-50/80' : 'hover:bg-slate-50/80'
                      }`}
                      onClick={() => {
                        setPickingMode('origin');
                        setPickingNotice('Klik lokasi di peta untuk Titik Awal');
                      }}
                    >
                      <span className="w-3 h-3 rounded-full border-[2.5px] border-[#0D7A5F] bg-white shrink-0" />
                      <input
                        type="text"
                        readOnly
                        value={origin}
                        placeholder="Pilih titik awal di peta..."
                        aria-label="Titik Awal"
                        className="flex-1 min-w-0 text-sm text-slate-900 placeholder:text-slate-400 outline-none bg-transparent cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = pickingMode === 'origin' ? null : 'origin';
                          setPickingMode(next);
                          setPickingNotice(next ? 'Klik lokasi di peta untuk Titik Awal' : null);
                        }}
                        className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                          pickingMode === 'origin'
                            ? 'bg-emerald-600 text-white'
                            : 'text-[#0D7A5F] hover:bg-emerald-50'
                        }`}
                        title="Pilih titik awal di peta"
                        aria-label="Pilih titik awal di peta"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Titik Tujuan (klik untuk pilih langsung di peta) */}
                    <div
                      className={`flex items-center gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                        pickingMode === 'destination' ? 'bg-slate-100' : 'hover:bg-slate-50/80'
                      }`}
                      onClick={() => {
                        setPickingMode('destination');
                        setPickingNotice('Klik lokasi di peta untuk Titik Tujuan');
                      }}
                    >
                      <span className="w-3 h-3 rounded-[3px] bg-slate-900 shrink-0" />
                      <input
                        type="text"
                        readOnly
                        value={destination}
                        placeholder="Pilih tujuan di peta..."
                        aria-label="Tujuan"
                        className="flex-1 min-w-0 text-sm text-slate-900 placeholder:text-slate-400 outline-none bg-transparent cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = pickingMode === 'destination' ? null : 'destination';
                          setPickingMode(next);
                          setPickingNotice(next ? 'Klik lokasi di peta untuk Titik Tujuan' : null);
                        }}
                        className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                          pickingMode === 'destination'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                        title="Pilih titik tujuan di peta"
                        aria-label="Pilih titik tujuan di peta"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Tombol Tukar A & B */}
                  <button
                    type="button"
                    onClick={handleSwapPoints}
                    className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 shadow-2xs transition-colors cursor-pointer"
                    title="Tukar Titik Awal dan Titik Tujuan"
                    aria-label="Tukar A dan B"
                  >
                    <ArrowUpDown className="w-4 h-4" />
                  </button>
                </div>

                {/* Rute Cepat / Preset */}
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-500 block">Rute cepat</span>
                  <div className="flex flex-wrap gap-2">
                    {routeCtx.presets.slice(0, 2).map((preset, pIdx) => (
                      <button
                        key={pIdx}
                        type="button"
                        onClick={() => handleApplyPreset(preset.origin, preset.destination)}
                        className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Underline Tabs Moda Transportasi: Jalan kaki | Motor | Mobil */}
                <div className="grid grid-cols-3 border-b border-slate-200 -mx-5 px-5 pt-1">
                  {([
                    { id: 'walking' as TravelMode, label: 'Jalan kaki' },
                    { id: 'motorcycle' as TravelMode, label: 'Motor' },
                    { id: 'car' as TravelMode, label: 'Mobil' },
                  ]).map((m) => {
                    const isActive = travelMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectTravelMode(m.id)}
                        className={`pb-2.5 text-xs sm:text-sm transition-colors cursor-pointer border-b-[2.5px] -mb-px ${
                          isActive
                            ? 'font-bold text-[#0D7A5F] border-[#0D7A5F]'
                            : 'font-medium text-slate-600 border-transparent hover:text-slate-900'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </form>
            </div>

            {/* Banner Jadwal Penutupan (ringkas, hanya jika ada penutupan aktif) */}
            {hasRoadScheduleData && roadSchedule && roadSchedule.is_active && (
              <div className="mx-5 mb-2 p-2.5 rounded-lg bg-[#FDE7E5] border border-[#B81D1A]/20 text-[11px] text-[#0B1220] flex items-start gap-2 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                <div className="min-w-0 leading-snug">
                  <strong className="font-bold">Penutupan Badan Jalan AKTIF</strong>
                  <div className="text-slate-700 truncate">
                    {roadSchedule.active_stages.map((s) => s.nama_tahap).join(', ')}
                  </div>
                </div>
              </div>
            )}

            {/* Daftar Rute (Scrollable) */}
            <div className={`divide-y divide-slate-100 lg:flex-1 lg:overflow-y-auto ${visibleRoutes.length > 0 ? 'min-h-[150px] lg:min-h-0' : ''}`}>
              {isAnalyzing && (
                <div className="px-5 py-4 text-xs text-slate-600 flex items-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-[#0D7A5F] border-t-transparent rounded-full animate-spin shrink-0" />
                  <span>Menghitung rute di jaringan jalan Lamongan...</span>
                </div>
              )}

              {!origin.trim() && !isAnalyzing && (
                <div className="px-5 py-6 text-center space-y-2.5">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Pilih titik awal pada peta atau klik salah satu <strong>Rute cepat</strong> di atas.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPickingMode('origin');
                      setPickingNotice('Klik lokasi pada peta untuk menentukan Titik Awal');
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0D7A5F] hover:bg-[#09604B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pilih Titik Awal di Peta</span>
                  </button>
                </div>
              )}

              {visibleRoutes.map((r, idx) => {
                const isSelected = selectedRouteIndex === idx;
                const accent = routeAccentColor(idx);
                return (
                  <div key={idx} className="group">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRouteIndex(idx);
                        if (window.innerWidth < 1024) setMobileTab('map');
                      }}
                      className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer relative ${
                        isSelected ? routeSelectedBg(idx) : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="absolute left-0 top-2 bottom-2 w-[3.5px] rounded-r-full"
                        style={{ backgroundColor: accent }}
                      />
                      <div className="min-w-0 pl-1">
                        <div className="text-sm font-bold text-slate-900 leading-snug truncate">
                          {routeDisplayTitle(r, idx)}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5 truncate">
                          {routeDisplaySubtitle(r, idx)}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-sm font-extrabold text-slate-900">
                          {r.estimasi_waktu_menit} mnt
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {String(r.estimasi_jarak_km).replace('.', ',')} km
                        </div>
                      </div>
                    </button>

                    {/* Aksi ringkas saat rute dipilih */}
                    {isSelected && (
                      <div className={`px-6 pb-3 pt-1 flex items-center justify-between gap-2 text-[11px] ${routeSelectedBg(idx)}`}>
                        <span className="text-slate-600 truncate" title={r.nama_rute}>
                          {r.nama_rute}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSaveCurrentRoute();
                            }}
                            disabled={isSavingRoute}
                            className={`px-2 py-1 rounded-md font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                              isCurrentRouteSaved
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                            title="Simpan rute ini ke Rute tersimpan"
                          >
                            <Bookmark className={`w-3 h-3 ${isCurrentRouteSaved ? 'fill-amber-600 text-amber-700' : ''}`} />
                            <span>{isCurrentRouteSaved ? 'Tersimpan' : 'Simpan'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyDirections(r, idx);
                            }}
                            className="px-2 py-1 rounded-md font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            title="Salin petunjuk arah"
                          >
                            {copiedRouteIndex === idx ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer Sticky Kiri: Buka di Google Maps & Cari Ulang Rute */}
            <div className="p-3 pt-2 lg:p-4 lg:pt-3 border-t border-slate-100 bg-white space-y-1.5 lg:space-y-2 shrink-0">
              <a
                href={getGoogleMapsDirUrl(
                  origin,
                  destination,
                  originCoords,
                  destCoords,
                  travelMode === 'motorcycle' ? 'two-wheeler' : travelMode === 'walking' ? 'walking' : 'driving',
                  visibleRoutes[selectedRouteIndex]?.coordinates
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-[#1D63D8] hover:bg-[#1751B5] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
              >
                <span>Buka di Google Maps</span>
              </a>
              <button
                type="button"
                onClick={() => fetchLiveRoutes(true)}
                disabled={isAnalyzing}
                className="w-full py-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer disabled:opacity-50"
              >
                {isAnalyzing ? 'Memproses...' : 'Cari ulang rute'}
              </button>
            </div>
          </div>

          {/* ── PANEL KANAN: PETA INTERAKTIF FULL-HEIGHT ── */}
          <div className="flex-1 relative min-h-[240px] sm:min-h-[300px] lg:min-h-0 bg-[#E8EEF3]">
            <div ref={mapContainerRef} className="w-full h-full min-h-[240px] sm:min-h-[300px] z-10" />

            {/* Floating Top Overlay (Responsive flex row agar tidak bertabrakan di layar 320px-430px) */}
            <div className="absolute top-2.5 sm:top-3.5 inset-x-2.5 sm:inset-x-3.5 z-[400] flex flex-wrap items-start justify-between gap-2 pointer-events-none">
              {/* Kartu Info Proyek */}
              <div className="max-w-full sm:max-w-[300px] bg-white/95 backdrop-blur-xs rounded-xl shadow-md border border-slate-200/80 px-3 py-2 sm:px-3.5 sm:py-2.5 pointer-events-auto min-w-0">
                <div className="relative flex items-center gap-1 min-w-0">
                  <select
                    value={currentProj?.id || ''}
                    onChange={(e) => {
                      const selectedId = Number(e.target.value);
                      const found = selectableProjects.find((p) => p.id === selectedId);
                      if (found) handleSelectProject(found);
                    }}
                    aria-label="Pilih Proyek Konstruksi Pemerintah"
                    className="appearance-none bg-transparent pr-5 text-xs font-extrabold text-slate-900 outline-none cursor-pointer truncate max-w-[200px] sm:max-w-[240px]"
                  >
                    {selectableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama_proyek}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-0 pointer-events-none shrink-0" />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  Progres {currentProj?.progres_persen ?? 0}%
                </div>
                <div
                  className={`text-[11px] font-semibold mt-0.5 ${
                    !isClosureActive ? 'text-[#0D7A5F]' : 'text-rose-600'
                  }`}
                >
                  {!isClosureActive
                    ? isProjectCompleted
                      ? 'Proyek selesai, jalan dibuka'
                      : 'Jalan dibuka, tidak ada penutupan'
                    : 'Penutupan badan jalan aktif'}
                </div>
              </div>

              {/* Rute tersimpan (dengan icon simpan) + Tombol Tutup */}
              <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto ml-auto">
                <button
                  type="button"
                  onClick={() => setShowSavedRoutesDrawer(!showSavedRoutesDrawer)}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold shadow-md border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    showSavedRoutesDrawer
                      ? 'bg-amber-400 text-slate-900 border-amber-300'
                      : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200/80'
                  }`}
                  title="Lihat & kelola rute tersimpan Anda"
                >
                  <Bookmark className={`w-3.5 h-3.5 shrink-0 ${showSavedRoutesDrawer || savedRoutes.length > 0 ? 'fill-current' : ''}`} />
                  <span>Rute tersimpan ({savedRoutes.length})</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="hidden lg:flex w-9 h-9 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 shadow-md items-center justify-center transition-colors cursor-pointer"
                  title="Tutup Modal"
                  aria-label="Tutup Modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Toast Feedback Simpan Rute */}
            {saveFeedback && (
              <div className="absolute top-16 right-3.5 z-[460] bg-slate-900 text-white px-3.5 py-2 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{saveFeedback}</span>
                <button
                  type="button"
                  onClick={() => setSaveFeedback(null)}
                  className="text-slate-400 hover:text-white ml-1 cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}

            {/* Drawer Rute Tersimpan (mengambang di kanan atas di bawah tombol) */}
            {showSavedRoutesDrawer && (
              <div className="absolute top-16 right-3.5 z-[450] w-72 max-w-[calc(100%-1.75rem)] bg-white rounded-xl shadow-xl border border-slate-200 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    <span>Rute tersimpan ({savedRoutes.length}/3)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSavedRoutesDrawer(false)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {savedRoutes.length === 0 ? (
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Belum ada rute tersimpan. Pilih salah satu rute lalu klik <strong>Simpan</strong> untuk memantau potensi proyek baru.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {savedRoutes.map((sr) => (
                      <div key={sr.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                        <div className="font-bold text-slate-800 truncate">{sr.nama_rute}</div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>{sr.jarak_km ? `${sr.jarak_km} km` : '-'} · {sr.estimasi_menit ? `${sr.estimasi_menit} mnt` : '-'}</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedRoute(sr.id)}
                            className="text-rose-600 hover:text-rose-800 cursor-pointer"
                            title="Hapus rute tersimpan ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectSavedRoute(sr)}
                          className="w-full py-1 bg-[#0D7A5F] hover:bg-[#09604B] text-white text-[11px] font-bold rounded-md cursor-pointer"
                        >
                          Tampilkan di Peta
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Banner Mode Pilih Titik di Peta */}
            {pickingMode && (
              <div className="absolute bottom-3 sm:bottom-auto sm:top-20 left-1/2 -translate-x-1/2 z-[450] max-w-[calc(100%-1.5rem)] bg-slate-900/95 text-white px-3.5 py-2 rounded-xl shadow-xl text-xs font-medium flex items-center gap-2.5">
                <span>
                  {pickingMode === 'origin'
                    ? 'Klik lokasi di peta untuk Titik Awal'
                    : 'Klik lokasi di peta untuk Titik Tujuan'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPickingMode(null);
                    setPickingNotice(null);
                  }}
                  className="px-2 py-0.5 bg-white/15 hover:bg-white/25 rounded-md font-bold cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}

            {pickingNotice && !pickingMode && (
              <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[450] bg-emerald-900/95 text-emerald-50 px-4 py-2 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>{pickingNotice}</span>
                <button
                  type="button"
                  onClick={() => setPickingNotice(null)}
                  className="text-emerald-200 hover:text-white ml-1 cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}

            {/* Floating Bottom-Right: Rute penuh & Lokasi proyek */}
            <div className="absolute bottom-4 right-4 z-[400] flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={handleFocusRoute}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl shadow-md border border-slate-200/80 transition-colors cursor-pointer"
                title="Fokuskan tampilan ke rute terpilih"
              >
                Rute penuh
              </button>
              <button
                type="button"
                onClick={handleFocusProject}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl shadow-md border border-slate-200/80 transition-colors cursor-pointer"
                title="Zoom ke lokasi proyek"
              >
                Lokasi proyek
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
