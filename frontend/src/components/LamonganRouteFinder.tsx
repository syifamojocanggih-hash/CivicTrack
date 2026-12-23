import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertCircle,
  ArrowUp,
  ArrowUpFromDot,
  Check,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Loader2,
  Navigation,
  RefreshCcw,
  Search,
  Send,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';

export interface RouteGeoPoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface GeocodeCandidate {
  display_name: string;
  short_name: string;
  lat: number;
  lng: number;
  type?: string | null;
  importance?: number;
}

export interface RouteProjectImpact {
  id: number;
  nama_proyek: string;
  progres_persen: number;
  status: string;
  latitude: number;
  longitude: number;
  radius_dampak_meter: number;
  is_seed: boolean;
  data_label: 'contoh' | 'nyata';
  dampak: 'ditutup' | 'buka-tutup' | 'tidak terlewati';
  jarak_terdekat_meter?: number | null;
}

export interface RouteStepItem {
  instruction_type: string;
  modifier?: string | null;
  road_name: string;
  distance_m: number;
  duration_s: number;
}

export interface RouteOption {
  id: string;
  title: string;
  via_roads: string[];
  distance_km: number;
  duration_min: number;
  coordinates: [number, number][];
  steps: RouteStepItem[];
  is_recommended: boolean;
  avoids_selected_projects: boolean;
  impacted_projects: RouteProjectImpact[];
  description: string;
}

interface RouteSearchApiResponse {
  origin: RouteGeoPoint;
  destination: RouteGeoPoint;
  vehicle: 'jalan_kaki' | 'motor' | 'mobil';
  profile_source: string;
  profile_note?: string | null;
  ai_advice?: string | null;
  routes: RouteOption[];
  projects: RouteProjectImpact[];
  engine_status: 'ok' | 'partial';
}

const LAMONGAN_CENTER: [number, number] = [-7.1191, 112.4167];

function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '-';
  if (minutes < 60) return `${minutes} mnt`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} j ${m} mnt` : `${h} jam`;
}

function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km)) return '-';
  return `${km.toFixed(1).replace('.', ',')} km`;
}

function formatStepDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '-';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function getStepActionTitle(step: RouteStepItem): string {
  const modMap: Record<string, string> = {
    left: 'Belok kiri',
    right: 'Belok kanan',
    'slight left': 'Agak ke kiri',
    'slight right': 'Agak ke kanan',
    'sharp left': 'Belok tajam ke kiri',
    'sharp right': 'Belok tajam ke kanan',
    straight: 'Lurus terus',
    uturn: 'Putar balik',
  };
  if (step.instruction_type === 'depart') return 'Mulai';
  if (step.instruction_type === 'arrive') return 'Tiba di tujuan';
  if (step.instruction_type === 'roundabout' || step.instruction_type === 'rotary') {
    return 'Masuk bundaran';
  }
  return (step.modifier && modMap[step.modifier]) || 'Lanjutkan';
}

function renderStepIcon(step: RouteStepItem, isFirst: boolean) {
  if (isFirst || step.instruction_type === 'depart') {
    return <ArrowUpFromDot className="w-4 h-4" />;
  }
  if (step.instruction_type === 'arrive') {
    return <Flag className="w-4 h-4" />;
  }
  if (step.instruction_type === 'roundabout' || step.instruction_type === 'rotary') {
    return <RefreshCcw className="w-4 h-4" />;
  }
  const mod = (step.modifier || '').toLowerCase();
  if (mod.includes('left')) return <CornerUpLeft className="w-4 h-4" />;
  if (mod.includes('right')) return <CornerUpRight className="w-4 h-4" />;
  if (mod === 'uturn') return <Undo2 className="w-4 h-4" />;
  return <ArrowUp className="w-4 h-4" />;
}

export const LamonganRouteFinder: React.FC = () => {
  const [projects, setProjects] = useState<RouteProjectImpact[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const [originQuery, setOriginQuery] = useState('');
  const [originPoint, setOriginPoint] = useState<RouteGeoPoint | null>(null);
  const [originCandidates, setOriginCandidates] = useState<GeocodeCandidate[]>([]);
  const [originSearching, setOriginSearching] = useState(false);
  const [originAmbiguous, setOriginAmbiguous] = useState(false);

  const [destQuery, setDestQuery] = useState('');
  const [destPoint, setDestPoint] = useState<RouteGeoPoint | null>(null);
  const [destCandidates, setDestCandidates] = useState<GeocodeCandidate[]>([]);
  const [destSearching, setDestSearching] = useState(false);
  const [destAmbiguous, setDestAmbiguous] = useState(false);

  const [vehicle, setVehicle] = useState<'jalan_kaki' | 'motor' | 'mobil'>('motor');
  const [avoidProjectIds, setAvoidProjectIds] = useState<number[]>([]);
  const [showAvoidPicker, setShowAvoidPicker] = useState(false);

  const [isRouting, setIsRouting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [routeResponse, setRouteResponse] = useState<RouteSearchApiResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [showDirections, setShowDirections] = useState(false);

  // Assistant / LLM intent parser state (RAG + structured JSON extraction)
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const projectLayerRef = useRef<L.LayerGroup | null>(null);

  // Muat daftar proyek dari GET /api/projects
  useEffect(() => {
    let active = true;
    setProjectsLoading(true);
    fetch('/api/projects')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active && Array.isArray(data)) {
          setProjects(data);
        }
      })
      .catch(() => {
        // Biarkan kosong tanpa data karangan
      })
      .finally(() => {
        if (active) setProjectsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Inisialisasi peta Leaflet (OpenStreetMap)
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: LAMONGAN_CENTER,
      zoom: 12,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    projectLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      routeLayerRef.current = null;
      projectLayerRef.current = null;
    };
  }, []);

  // Render area proyek pada peta
  useEffect(() => {
    const layer = projectLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const listToShow = routeResponse?.projects?.length
      ? routeResponse.projects
      : projects.filter((p) => avoidProjectIds.includes(p.id) || p.status === 'berjalan');

    listToShow.forEach((p) => {
      const isAvoided = avoidProjectIds.includes(p.id);
      const isImpacted = p.dampak !== 'tidak terlewati';
      if (!isAvoided && !isImpacted && routeResponse) return;

      L.circle([p.latitude, p.longitude], {
        radius: Math.max(120, p.radius_dampak_meter || 250),
        color: '#D97706',
        weight: 2.5,
        dashArray: '6 5',
        fillColor: '#FFE2B8',
        fillOpacity: isAvoided || isImpacted ? 0.45 : 0.2,
        className: 'outline-none',
      })
        .bindTooltip(
          `<strong>${p.nama_proyek}</strong><br/>Progres ${p.progres_persen}% · ${p.dampak}`,
          { direction: 'top' }
        )
        .addTo(layer);
    });
  }, [projects, routeResponse, avoidProjectIds]);

  // Render garis rute & marker asal/tujuan
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const allBounds: L.LatLngExpression[] = [];

    if (routeResponse) {
      // Rute alternatif dulu agar rute terpilih berada di atas
      const ordered = [...routeResponse.routes].sort((a, b) =>
        a.id === selectedRouteId ? 1 : b.id === selectedRouteId ? -1 : 0
      );

      ordered.forEach((opt) => {
        if (!opt.coordinates.length) return;
        const isSelected = opt.id === selectedRouteId;
        const line = L.polyline(opt.coordinates, {
          color: isSelected ? '#0B4A6F' : '#94A3B8',
          weight: isSelected ? 6 : 4,
          opacity: isSelected ? 0.96 : 0.72,
          dashArray: isSelected ? undefined : '7 6',
        });
        line.on('click', () => setSelectedRouteId(opt.id));
        line.addTo(layer);
        if (isSelected) {
          opt.coordinates.forEach((c) => allBounds.push(c));
        }
      });

      const o = routeResponse.origin;
      const d = routeResponse.destination;
      L.circleMarker([o.lat, o.lng], {
        radius: 9,
        color: '#0B4A6F',
        weight: 4,
        fillColor: '#FFFFFF',
        fillOpacity: 1,
      })
        .bindTooltip(`Asal: ${o.label || originQuery}`, { permanent: true, direction: 'bottom', offset: [0, 8] })
        .addTo(layer);
      L.circleMarker([d.lat, d.lng], {
        radius: 9,
        color: '#0B4A6F',
        weight: 3,
        fillColor: '#0B4A6F',
        fillOpacity: 1,
      })
        .bindTooltip(`Tujuan: ${d.label || destQuery}`, { permanent: true, direction: 'top', offset: [0, -8] })
        .addTo(layer);

      allBounds.push([o.lat, o.lng], [d.lat, d.lng]);
    } else {
      if (originPoint) {
        L.circleMarker([originPoint.lat, originPoint.lng], {
          radius: 8,
          color: '#0B4A6F',
          weight: 4,
          fillColor: '#FFFFFF',
          fillOpacity: 1,
        })
          .bindTooltip(`Asal: ${originPoint.label || originQuery}`, { direction: 'top' })
          .addTo(layer);
        allBounds.push([originPoint.lat, originPoint.lng]);
      }
      if (destPoint) {
        L.circleMarker([destPoint.lat, destPoint.lng], {
          radius: 8,
          color: '#0B4A6F',
          weight: 3,
          fillColor: '#0B4A6F',
          fillOpacity: 1,
        })
          .bindTooltip(`Tujuan: ${destPoint.label || destQuery}`, { direction: 'top' })
          .addTo(layer);
        allBounds.push([destPoint.lat, destPoint.lng]);
      }
    }

    if (allBounds.length >= 2) {
      map.fitBounds(L.latLngBounds(allBounds), { padding: [48, 48], maxZoom: 15 });
    } else if (allBounds.length === 1) {
      map.setView(allBounds[0], 13);
    }
  }, [routeResponse, selectedRouteId, originPoint, destPoint, originQuery, destQuery]);

  const geocodeLocation = async (
    query: string,
    target: 'origin' | 'dest'
  ): Promise<RouteGeoPoint | null> => {
    const clean = query.trim();
    if (clean.length < 2) {
      setErrorMsg(`Masukkan lokasi ${target === 'origin' ? 'asal' : 'tujuan'} minimal 2 karakter.`);
      return null;
    }
    if (target === 'origin') {
      setOriginSearching(true);
      setOriginAmbiguous(false);
    } else {
      setDestSearching(true);
      setDestAmbiguous(false);
    }

    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.detail || 'Gagal mencari koordinat lokasi.');
        return null;
      }
      const list: GeocodeCandidate[] = Array.isArray(data?.results) ? data.results : [];
      if (list.length === 0) {
        setErrorMsg(data?.message || `Lokasi "${clean}" tidak ditemukan di area Lamongan.`);
        return null;
      }
      if (target === 'origin') {
        setOriginCandidates(list);
      } else {
        setDestCandidates(list);
      }
      if (list.length > 1) {
        if (target === 'origin') setOriginAmbiguous(true);
        else setDestAmbiguous(true);
        setErrorMsg(
          `Ditemukan beberapa titik untuk "${clean}". Pilih titik yang tepat terlebih dahulu.`
        );
        return null;
      }
      const picked: RouteGeoPoint = {
        lat: list[0].lat,
        lng: list[0].lng,
        label: list[0].short_name,
      };
      if (target === 'origin') {
        setOriginPoint(picked);
        setOriginQuery(list[0].display_name);
        setOriginCandidates([]);
      } else {
        setDestPoint(picked);
        setDestQuery(list[0].display_name);
        setDestCandidates([]);
      }
      return picked;
    } catch {
      setErrorMsg('Tidak dapat terhubung ke layanan pencari lokasi backend.');
      return null;
    } finally {
      if (target === 'origin') setOriginSearching(false);
      else setDestSearching(false);
    }
  };

  const executeRouteSearch = async (
    oPoint: RouteGeoPoint,
    dPoint: RouteGeoPoint,
    targetVehicle: 'jalan_kaki' | 'motor' | 'mobil',
    targetAvoidIds: number[]
  ) => {
    setIsRouting(true);
    try {
      const res = await fetch('/api/routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: oPoint,
          destination: dPoint,
          vehicle: targetVehicle,
          avoid_project_ids: targetAvoidIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.detail || 'Gagal menghitung rute.');
        setRouteResponse(null);
        return;
      }
      setRouteResponse(data as RouteSearchApiResponse);
      const firstRec = (data.routes || []).find((r: RouteOption) => r.is_recommended) || data.routes?.[0];
      setSelectedRouteId(firstRec ? firstRec.id : null);
    } catch {
      setErrorMsg('Tidak dapat menghubungi server backend untuk menghitung rute.');
      setRouteResponse(null);
    } finally {
      setIsRouting(false);
    }
  };

  const handleSearchRoutes = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setShowDirections(false);

    let oPoint = originPoint;
    let dPoint = destPoint;

    if (!oPoint) {
      oPoint = await geocodeLocation(originQuery, 'origin');
      if (!oPoint) return;
    }
    if (!dPoint) {
      dPoint = await geocodeLocation(destQuery, 'dest');
      if (!dPoint) return;
    }

    await executeRouteSearch(oPoint, dPoint, vehicle, avoidProjectIds);
  };

  const handleAskAI = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = aiInput.trim();
    if (message.length < 2) {
      setAiReply('Ketik tujuan Anda, misalnya: "Dari Deket ke Turi naik motor".');
      return;
    }
    setErrorMsg(null);
    setShowDirections(false);
    setAiLoading(true);
    setAiReply(null);

    try {
      const res = await fetch('/api/routes/parse-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiReply(data?.detail || 'Asisten AI belum bisa memproses pesan saat ini.');
        return;
      }

      const nextVehicle: 'jalan_kaki' | 'motor' | 'mobil' =
        data.vehicle === 'jalan_kaki' || data.vehicle === 'motor' || data.vehicle === 'mobil'
          ? data.vehicle
          : vehicle;
      const nextAvoidIds: number[] = Array.isArray(data.avoid_project_ids)
        ? data.avoid_project_ids
        : avoidProjectIds;

      if (data.vehicle) setVehicle(nextVehicle);
      if (Array.isArray(data.avoid_project_ids) && data.avoid_project_ids.length > 0) {
        setAvoidProjectIds(nextAvoidIds);
      }
      if (data.reply) setAiReply(data.reply);

      let nextOriginPoint = originPoint;
      let nextDestPoint = destPoint;

      if (data.origin_query) {
        setOriginQuery(data.origin_query);
        setOriginPoint(null);
        nextOriginPoint = await geocodeLocation(data.origin_query, 'origin');
      }
      if (data.destination_query) {
        setDestQuery(data.destination_query);
        setDestPoint(null);
        nextDestPoint = await geocodeLocation(data.destination_query, 'dest');
      }

      if (nextOriginPoint && nextDestPoint && !data.needs_clarification) {
        await executeRouteSearch(nextOriginPoint, nextDestPoint, nextVehicle, nextAvoidIds);
      }
    } catch {
      setAiReply('Gagal terhubung ke asisten AI backend. Silakan isi kolom Dari dan Ke langsung.');
    } finally {
      setAiLoading(false);
    }
  };

  const selectedRoute = useMemo(
    () => routeResponse?.routes.find((r) => r.id === selectedRouteId) || routeResponse?.routes[0] || null,
    [routeResponse, selectedRouteId]
  );

  const primaryProjectImpact = useMemo(() => {
    if (!routeResponse?.projects?.length) return null;
    return (
      routeResponse.projects.find((p) => p.dampak === 'ditutup') ||
      routeResponse.projects.find((p) => p.dampak === 'buka-tutup') ||
      routeResponse.projects[0]
    );
  }, [routeResponse]);

  const googleMapsNavUrl = useMemo(() => {
    if (!routeResponse) return null;
    const o = routeResponse.origin;
    const d = routeResponse.destination;
    const travelMode =
      vehicle === 'jalan_kaki' ? 'walking' : vehicle === 'motor' ? 'two-wheeler' : 'driving';
    const coords = selectedRoute?.coordinates || [];
    let waypointsParam = '';
    if (coords.length >= 4) {
      const pickIdx =
        coords.length >= 8
          ? [Math.floor(coords.length / 3), Math.floor((coords.length * 2) / 3)]
          : [Math.floor(coords.length / 2)];
      const pts = pickIdx
        .map((i) => coords[i])
        .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2)
        .map((pt) => `${pt[0].toFixed(5)},${pt[1].toFixed(5)}`);
      if (pts.length > 0) {
        waypointsParam = `&waypoints=${pts.join('%7C')}`;
      }
    }
    return `https://www.google.com/maps/dir/?api=1&origin=${o.lat},${o.lng}&destination=${d.lat},${d.lng}${waypointsParam}&travelmode=${travelMode}`;
  }, [routeResponse, vehicle, selectedRoute]);

  const toggleAvoidProject = (id: number) => {
    setAvoidProjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div
      className="w-full bg-white border border-[#DCE0E6] rounded-2xl overflow-hidden flex flex-col lg:flex-row text-[#132A3A]"
      style={{ fontFamily: "'Overpass', 'Inter', system-ui, sans-serif" }}
    >
      {/* ── PANEL KIRI (LEBIH RAMPING, TINGGI MENGIKUTI PETA) ── */}
      <div className="w-full lg:w-[360px] lg:max-w-[380px] shrink-0 p-4 sm:p-5 bg-white border-b lg:border-b-0 lg:border-r border-[#E2E8F0] space-y-3 flex flex-col">
        <h2 className="text-lg font-extrabold tracking-[-0.02em] text-[#132A3A]">
          Cari rute di Lamongan
        </h2>

        <form onSubmit={handleSearchRoutes} className="space-y-2.5">
          {/* Input Dari */}
          <div className="space-y-1">
            <label htmlFor="rf-origin" className="block text-[11px] font-bold text-[#132A3A]">
              Dari
            </label>
            <div className="relative">
              <input
                id="rf-origin"
                type="text"
                value={originQuery}
                onChange={(e) => {
                  setOriginQuery(e.target.value);
                  setOriginPoint(null);
                  setOriginAmbiguous(false);
                }}
                placeholder="Contoh: Deket, dekat perbatasan Gresik"
                className="w-full px-3 py-1.5 pr-8 text-xs border border-[#CBD5E1] rounded-lg text-[#132A3A] placeholder:text-[#94A3B8] focus:border-[#0B4A6F] focus:ring-2 focus:ring-[#0B4A6F]/15 outline-none"
              />
              <button
                type="button"
                onClick={() => geocodeLocation(originQuery, 'origin')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0B4A6F] cursor-pointer"
                aria-label="Cari titik asal"
                title="Cari koordinat asal"
              >
                {originSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </button>
            </div>
            {originPoint && (
              <div className="text-[11px] text-[#0B4A6F] flex items-center gap-1 font-medium">
                <Check className="w-3 h-3" />
                <span className="truncate">Titik dipilih: {originPoint.lat.toFixed(4)}, {originPoint.lng.toFixed(4)}</span>
              </div>
            )}
            {originAmbiguous && originCandidates.length > 0 && (
              <div className="border border-[#0B4A6F]/30 bg-[#F8FAFC] rounded-xl p-2 space-y-1 max-h-40 overflow-y-auto">
                <div className="text-[11px] font-bold text-[#0B4A6F] px-1">Pilih titik asal yang tepat:</div>
                {originCandidates.map((c, idx) => (
                  <button
                    key={`${c.lat}-${c.lng}-${idx}`}
                    type="button"
                    onClick={() => {
                      setOriginPoint({ lat: c.lat, lng: c.lng, label: c.short_name });
                      setOriginQuery(c.display_name);
                      setOriginCandidates([]);
                      setOriginAmbiguous(false);
                      setErrorMsg(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] hover:bg-[#EBF4FB] text-[#132A3A] transition-colors cursor-pointer"
                  >
                    <div className="font-bold">{c.short_name}</div>
                    <div className="text-[#64748B] truncate">{c.display_name}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Input Ke */}
          <div className="space-y-1">
            <label htmlFor="rf-dest" className="block text-[11px] font-bold text-[#132A3A]">
              Ke
            </label>
            <div className="relative">
              <input
                id="rf-dest"
                type="text"
                value={destQuery}
                onChange={(e) => {
                  setDestQuery(e.target.value);
                  setDestPoint(null);
                  setDestAmbiguous(false);
                }}
                placeholder="Contoh: Turi"
                className="w-full px-3 py-1.5 pr-8 text-xs border border-[#CBD5E1] rounded-lg text-[#132A3A] placeholder:text-[#94A3B8] focus:border-[#0B4A6F] focus:ring-2 focus:ring-[#0B4A6F]/15 outline-none"
              />
              <button
                type="button"
                onClick={() => geocodeLocation(destQuery, 'dest')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0B4A6F] cursor-pointer"
                aria-label="Cari titik tujuan"
                title="Cari koordinat tujuan"
              >
                {destSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </button>
            </div>
            {destPoint && (
              <div className="text-[11px] text-[#0B4A6F] flex items-center gap-1 font-medium">
                <Check className="w-3 h-3" />
                <span className="truncate">Titik dipilih: {destPoint.lat.toFixed(4)}, {destPoint.lng.toFixed(4)}</span>
              </div>
            )}
            {destAmbiguous && destCandidates.length > 0 && (
              <div className="border border-[#0B4A6F]/30 bg-[#F8FAFC] rounded-xl p-2 space-y-1 max-h-40 overflow-y-auto">
                <div className="text-[11px] font-bold text-[#0B4A6F] px-1">Pilih titik tujuan yang tepat:</div>
                {destCandidates.map((c, idx) => (
                  <button
                    key={`${c.lat}-${c.lng}-${idx}`}
                    type="button"
                    onClick={() => {
                      setDestPoint({ lat: c.lat, lng: c.lng, label: c.short_name });
                      setDestQuery(c.display_name);
                      setDestCandidates([]);
                      setDestAmbiguous(false);
                      setErrorMsg(null);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] hover:bg-[#EBF4FB] text-[#132A3A] transition-colors cursor-pointer"
                  >
                    <div className="font-bold">{c.short_name}</div>
                    <div className="text-[#64748B] truncate">{c.display_name}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Vehicle Selector: Jalan kaki / Motor / Mobil */}
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { id: 'jalan_kaki', label: 'Jalan kaki' },
              { id: 'motor', label: 'Motor' },
              { id: 'mobil', label: 'Mobil' },
            ] as const).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setVehicle(v.id);
                  if (routeResponse) {
                    executeRouteSearch(routeResponse.origin, routeResponse.destination, v.id, avoidProjectIds);
                  } else if (originPoint && destPoint) {
                    executeRouteSearch(originPoint, destPoint, v.id, avoidProjectIds);
                  }
                }}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  vehicle === v.id
                    ? 'bg-[#0B4A6F] text-white border-[#0B4A6F]'
                    : 'bg-white text-[#132A3A] border-[#CBD5E1] hover:border-[#0B4A6F]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          {/* Filter Proyek yang Dihindari (opsional, tidak mengubah asal/tujuan) */}
          <div>
            <button
              type="button"
              onClick={() => setShowAvoidPicker((prev) => !prev)}
              className="text-xs font-semibold text-[#0B4A6F] hover:underline cursor-pointer"
            >
              {showAvoidPicker ? 'Sembunyikan' : 'Pilih'} proyek yang ingin dihindari
              {avoidProjectIds.length > 0 ? ` (${avoidProjectIds.length} dipilih)` : ''}
            </button>
            {showAvoidPicker && (
              <div className="mt-2 border border-[#E2E8F0] rounded-xl p-2 max-h-36 overflow-y-auto space-y-1 bg-[#F8FAFC]">
                {projectsLoading ? (
                  <div className="text-xs text-[#64748B] p-1">Memuat daftar proyek...</div>
                ) : projects.length === 0 ? (
                  <div className="text-xs text-[#64748B] p-1">Belum ada data proyek.</div>
                ) : (
                  projects
                    .filter((p) => p.status === 'berjalan')
                    .map((p) => (
                      <label
                        key={p.id}
                        className="flex items-start gap-2 px-2 py-1 rounded-lg hover:bg-white text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={avoidProjectIds.includes(p.id)}
                          onChange={() => toggleAvoidProject(p.id)}
                          className="mt-0.5 accent-[#0B4A6F]"
                        />
                        <span className="leading-snug">
                          {p.nama_proyek}{' '}
                          <span className="text-[#64748B]">({p.progres_persen}%)</span>
                        </span>
                      </label>
                    ))
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isRouting}
            className="w-full py-2 px-3.5 rounded-lg bg-[#0B4A6F] hover:bg-[#083854] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            {isRouting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isRouting ? 'Mencari rute...' : 'Cari rute'}</span>
          </button>
        </form>

        {/* Error / Status Gagal */}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1">{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Profile Note (OSRM Demo Limitation) */}
        {routeResponse?.profile_note && (
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-[11px] text-[#475569] leading-relaxed">
            {routeResponse.profile_note}
          </div>
        )}

        {/* Kotak Dampak Proyek (#FFE2B8) */}
        {primaryProjectImpact && (
          <div className="rounded-xl bg-[#FFE2B8] p-3.5 text-xs text-[#132A3A] space-y-1">
            <div className="font-bold leading-snug">
              {primaryProjectImpact.nama_proyek}, progres {primaryProjectImpact.progres_persen}%
            </div>
            <div className="text-[#132A3A]/85">
              Dampak ke rute Anda: <strong>{primaryProjectImpact.dampak}</strong>
            </div>
          </div>
        )}

        {/* Saran Perjalanan AI (Grounded LLM berdasarkan data OSRM) */}
        {routeResponse?.ai_advice && (
          <div className="rounded-xl bg-[#F4F8FB] border border-[#0B4A6F]/20 p-3.5 text-xs text-[#132A3A] space-y-1">
            <div className="font-bold text-[#0B4A6F]">Ringkasan &amp; saran AI</div>
            <p className="text-[#334155] leading-relaxed">{routeResponse.ai_advice}</p>
          </div>
        )}

        {/* Kotak Chat / Tanya AI (pengganti empty state kosong) */}
        <form
          onSubmit={handleAskAI}
          className="rounded-lg border border-dashed border-[#0B4A6F]/35 bg-[#F8FAFC] p-2.5 space-y-2"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0B4A6F]">
            <Sparkles className="w-3 h-3" />
            <span>Atau ceritakan mau ke mana (AI)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder='Misal: "Dari Deket ke Turi naik motor"'
              disabled={aiLoading}
              aria-label="Ceritakan tujuan perjalanan ke AI"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] bg-white border border-[#CBD5E1] rounded-lg text-[#132A3A] placeholder:text-[#94A3B8] focus:border-[#0B4A6F] focus:ring-2 focus:ring-[#0B4A6F]/15 outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={aiLoading || aiInput.trim().length < 2}
              aria-label="Kirim pertanyaan rute ke AI"
              className="px-2.5 py-1.5 rounded-lg bg-[#0B4A6F] hover:bg-[#083854] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
            >
              {aiLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              <span>{aiLoading ? '...' : 'Kirim'}</span>
            </button>
          </div>
          {aiReply && (
            <div className="text-[11px] text-[#334155] bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-2 leading-relaxed">
              {aiReply}
            </div>
          )}
        </form>

        {/* Daftar Rute (hanya rute yang benar-benar berbeda) */}
        {routeResponse && routeResponse.routes.length > 0 && (
          <div className="space-y-2">
            {routeResponse.routes.map((opt) => {
              const isSelected = opt.id === selectedRouteId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedRouteId(opt.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EBF4FB] border-[#0B4A6F] border-2'
                      : 'bg-white border-[#E2E8F0] hover:border-[#0B4A6F]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#132A3A] leading-snug">
                        {opt.title}
                      </div>
                      <p className="text-xs text-[#525C6D] mt-1 leading-relaxed">
                        {opt.description}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-sm font-extrabold text-[#132A3A]">
                        {formatDuration(opt.duration_min)}
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        {formatDistanceKm(opt.distance_km)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Tombol Mulai Petunjuk Arah */}
        {selectedRoute && (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowDirections((prev) => !prev)}
              className="w-full py-2.5 px-4 rounded-xl border border-[#0B4A6F] bg-white hover:bg-[#EBF4FB] text-[#0B4A6F] text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Navigation className="w-4 h-4" />
              <span>{showDirections ? 'Tutup petunjuk arah' : 'Mulai petunjuk arah'}</span>
            </button>

            {showDirections && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-[#132A3A]">
                  Langkah perjalanan
                </h3>

                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
                  {selectedRoute.steps.map((s, idx) => {
                    const isFirst = idx === 0 || s.instruction_type === 'depart';
                    return (
                      <div key={idx} className="flex items-center gap-3 py-2.5 first:pt-0.5 last:pb-0.5">
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isFirst
                              ? 'bg-[#0B4A6F] text-white'
                              : 'bg-[#EEF4F8] text-[#0B4A6F]'
                          }`}
                        >
                          {renderStepIcon(s, isFirst)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#132A3A] leading-tight">
                            {getStepActionTitle(s)}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {s.road_name}
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#132A3A] shrink-0 tabular-nums">
                          {formatStepDistance(s.distance_m)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {googleMapsNavUrl && (
                  <a
                    href={googleMapsNavUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl bg-[#0B4A6F] hover:bg-[#083854] text-white text-xs font-bold flex items-center justify-center transition-colors"
                  >
                    Buka di Google Maps
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── PANEL KANAN: PETA INTERAKTIF LEAFLET (PINDAH KE BAWAH DI HP) ── */}
      <div className="flex-1 min-h-[380px] lg:min-h-[600px] relative bg-[#E8EEF3]">
        <div ref={mapContainerRef} className="w-full h-full min-h-[380px] lg:min-h-[600px]" />
      </div>
    </div>
  );
};
