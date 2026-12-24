import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { MapPin, Compass, LayoutDashboard, Navigation } from 'lucide-react';
import type { ProyekItem, ProyekKategori, ProyekStatus } from '../types';
import { calculateDistanceKm } from '../utils/spatial';
import { formatTargetStatusLabel } from '../utils/dateFormat';

interface HeroSectionProps {
  searchQuery?: string;
  setSearchQuery?: (q: string) => void;
  onSearchSubmit?: (q: string) => void;
  onSelectChip?: (chip: string) => void;
  onSelectProject: (project: ProyekItem) => void;
  projects: ProyekItem[];
  onOpenNearbyMap?: () => void;
  onOpenDashboard?: () => void;
  onOpenAuth?: (mode?: 'login' | 'register') => void;
}

const DEFAULT_LOCATION = { lat: -7.1197, lng: 112.4150 }; // Pusat Kab. Lamongan

const formatDistanceLabel = (distKm: number): string => {
  if (!Number.isFinite(distKm)) return '';
  if (distKm < 1) {
    return `${Math.max(50, Math.round(distKm * 1000))} m`;
  }
  return `${distKm.toFixed(1)} km`;
};

const getCategoryTag = (kategori: ProyekKategori): string => {
  switch (kategori) {
    case 'taman':
      return 'Taman & RTH';
    case 'jalan':
    case 'jembatan':
      return 'Jalan & Jembatan';
    case 'drainase':
      return 'Drainase & Sanitasi';
    case 'fasilitas':
    case 'gedung_publik':
      return 'Fasilitas Publik';
    default:
      return 'Infrastruktur';
  }
};

const isPlannedStatus = (status?: ProyekStatus): boolean =>
  status === 'rencana' ||
  status === 'direncanakan' ||
  status === 'planned' ||
  status === 'scheduled' ||
  status === 'akan_dimulai';

const isActiveOrPlannedStatus = (status?: ProyekStatus): boolean =>
  status === 'berjalan' || status === 'in_progress' || isPlannedStatus(status);

const getStatusColor = (status?: ProyekStatus): string =>
  isPlannedStatus(status) ? '#2980B9' : '#E67E22';

// Slot koordinat aman di area tengah peta (terhindar dari pill atas dan kartu bawah)
const FALLBACK_SLOTS = [
  { x: 206, y: 74 },
  { x: 142, y: 70 },
  { x: 74, y: 118 },
  { x: 278, y: 116 },
  { x: 344, y: 118 },
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  onSelectProject,
  projects,
  onOpenNearbyMap,
  onOpenDashboard,
}) => {
  const [mapFilter, setMapFilter] = useState<'all' | 'jalan' | 'taman'>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(DEFAULT_LOCATION);
  const [locationSource, setLocationSource] = useState<'default' | 'detecting' | 'gps'>('default');
  const touchStartXRef = React.useRef<number | null>(null);

  const detectUserLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }
    setLocationSource((prev) => (prev === 'gps' ? 'gps' : 'detecting'));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocationSource('gps');
      },
      () => {
        setLocationSource((prev) => (prev === 'gps' ? 'gps' : 'default'));
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 }
    );
  }, []);

  useEffect(() => {
    detectUserLocation();
  }, [detectUserLocation]);

  const handleCekDisekitar = () => {
    if (onOpenNearbyMap) {
      onOpenNearbyMap();
    } else {
      const mapVisual = document.querySelector('.hero-visual');
      if (mapVisual) {
        mapVisual.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  // Saring hanya proyek berstatus 'berjalan' atau 'rencana', lalu urutkan dari jarak terdekat
  const visibleProjects = useMemo<Array<ProyekItem & { distanceKm: number }>>(() => {
    if (!projects || projects.length === 0) return [];

    const activeOrPlanned = projects.filter((p) => {
      if (!isActiveOrPlannedStatus(p.status)) return false;
      if (mapFilter === 'jalan') {
        return p.kategori === 'jalan' || p.kategori === 'jembatan';
      }
      if (mapFilter === 'taman') {
        return p.kategori === 'taman';
      }
      return true;
    });

    return activeOrPlanned
      .map((p) => ({
        ...p,
        distanceKm: calculateDistanceKm(userCoords.lat, userCoords.lng, p.latitude, p.longitude),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 5);
  }, [projects, mapFilter, userCoords]);

  // Proyeksikan koordinat latitude/longitude nyata ke area aman SVG (420x175) tanpa tumpang tindih
  const mapPins = useMemo(() => {
    if (visibleProjects.length === 0) return [];

    const lats = visibleProjects.map((p) => p.latitude).filter((v) => Number.isFinite(v));
    const lngs = visibleProjects.map((p) => p.longitude).filter((v) => Number.isFinite(v));
    const minLat = lats.length ? Math.min(...lats) : -7.25;
    const maxLat = lats.length ? Math.max(...lats) : -6.95;
    const minLng = lngs.length ? Math.min(...lngs) : 112.15;
    const maxLng = lngs.length ? Math.max(...lngs) : 112.48;
    const latSpan = Math.max(maxLat - minLat, 0.05);
    const lngSpan = Math.max(maxLng - minLng, 0.05);

    const placed: Array<{ project: ProyekItem & { distanceKm: number }; x: number; y: number; color: string }> = [];

    visibleProjects.forEach((project, idx) => {
      let x = FALLBACK_SLOTS[idx % FALLBACK_SLOTS.length].x;
      let y = FALLBACK_SLOTS[idx % FALLBACK_SLOTS.length].y;

      if (Number.isFinite(project.latitude) && Number.isFinite(project.longitude)) {
        const normX = (project.longitude - minLng) / lngSpan;
        const normY = (maxLat - project.latitude) / latSpan;
        x = Math.round(72 + normX * 276); // rentang aman x: 72..348
        y = Math.round(68 + normY * 54);  // rentang aman y: 68..122
      }

      // Hindari pin bertumpuk terlalu dekat (< 40px)
      const overlaps = placed.some((other) => Math.hypot(other.x - x, other.y - y) < 40);
      if (overlaps) {
        const freeSlot =
          FALLBACK_SLOTS.find((slot) => !placed.some((other) => Math.hypot(other.x - slot.x, other.y - slot.y) < 38)) ||
          FALLBACK_SLOTS[idx % FALLBACK_SLOTS.length];
        x = freeSlot.x;
        y = freeSlot.y;
      }

      placed.push({
        project,
        x,
        y,
        color: getStatusColor(project.status),
      });
    });

    return placed;
  }, [visibleProjects]);

  // Saat daftar terdekat atau filter berubah, pastikan proyek terdekat (#1) otomatis terpilih bila pilihan lama tidak ada
  useEffect(() => {
    if (visibleProjects.length === 0) {
      setSelectedProjectId(null);
      return;
    }
    if (!visibleProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(visibleProjects[0].id);
    }
  }, [visibleProjects, selectedProjectId]);

  const firstVisibleProjectId = visibleProjects[0]?.id ?? null;

  // Ketika GPS baru berhasil mendeteksi koordinat user, fokuskan langsung ke proyek terdekat pertama
  useEffect(() => {
    if (locationSource === 'gps' && firstVisibleProjectId !== null) {
      setSelectedProjectId(firstVisibleProjectId);
    }
  }, [locationSource, userCoords.lat, userCoords.lng, firstVisibleProjectId]);

  const currentHighlight =
    visibleProjects.find((p) => p.id === selectedProjectId) || visibleProjects[0] || null;

  const handleMarkerClick = (projectId: number) => {
    setSelectedProjectId(projectId);
  };

  const handleFilterChange = (filterKey: 'all' | 'jalan' | 'taman') => {
    setMapFilter(filterKey);
  };

  const handleOpenDetailFromMap = () => {
    if (currentHighlight) {
      onSelectProject(currentHighlight);
    }
  };

  return (
    <section id="hero" className="relative flex-1 flex items-center bg-[#FCFCFE] border-b border-[rgba(11,18,32,0.08)] overflow-hidden">
      <div className="relative w-full max-w-[1180px] mx-auto px-5 sm:px-8 py-8 sm:py-10 lg:py-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-10 animate-hero-in">
        {/* Left Column: Hero Text & Actions */}
        <div className="lg:col-span-7 flex flex-col justify-center">
          {/* Headline with typographic contrast */}
          <h1 className="font-heading text-3xl sm:text-4xl lg:text-[44px] font-extrabold text-[#0B1220] leading-[1.15] tracking-[-0.025em] mb-4 max-w-[540px]">
            Pantau proyek pembangunan di kotamu{' '}
            <span className="text-[#2980B9]">
              secara langsung
            </span>
          </h1>

          {/* Description paragraph - clean & concise */}
          <p className="text-[15px] sm:text-[16px] text-[#525C6D] leading-[1.65] max-w-[480px] mb-6">
            Akses langsung linimasa progres, serapan anggaran, dan dokumentasi foto/video proyek pembangunan daerah secara transparan dan mudah dipahami.
          </p>

          {/* ── 2 BALANCED ACTION BUTTONS ── */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Button 1: Buka Peta Spasial */}
            <button
              type="button"
              id="btn-buka-peta"
              onClick={handleCekDisekitar}
              className="h-12 px-7 bg-[#184C78] hover:bg-[#12395b] active:bg-[#0f3252] text-white font-semibold text-sm rounded-full flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap group"
            >
              <Compass className="w-4 h-4 text-white/90 transition-transform group-hover:rotate-45" />
              <span>Buka Peta Spasial</span>
            </button>

            {/* Button 2: Buka Dashboard */}
            <button
              type="button"
              id="btn-buka-dashboard"
              onClick={onOpenDashboard}
              className="h-12 px-7 bg-[#EEF2F8] hover:bg-[#EBF4FB] text-[#0B1220] border border-[rgba(11,18,32,0.08)] font-semibold text-sm rounded-full flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap group"
            >
              <LayoutDashboard className="w-4 h-4 text-[#184C78] group-hover:scale-110 transition-transform" />
              <span>Buka Dashboard</span>
            </button>
          </div>
        </div>

        {/* Right Column: Compact Interactive Map Preview matched to left text block height */}
        <div className="lg:col-span-5 hero-visual relative flex justify-center lg:justify-end">
          <div className="w-full max-w-[390px] bg-[#EEF2F8] border border-[rgba(11,18,32,0.08)] rounded-[24px] overflow-hidden transition-colors">
            {/* 1. Peta Spasial Bersih dengan Kontrol Mengambang */}
            <div className="relative bg-[#EEF4EA] select-none">
              {/* Top Floating Controls */}
              <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
                <button
                  type="button"
                  onClick={detectUserLocation}
                  title="Deteksi ulang lokasi terdekat"
                  className="pointer-events-auto bg-white/95 backdrop-blur-sm rounded-full shadow-[0_2px_10px_rgba(15,41,66,0.08)] px-2.5 py-1 flex items-center gap-1.5 border border-white cursor-pointer hover:bg-white transition-colors"
                >
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                      locationSource === 'gps' ? 'bg-[#E6F7F1]' : 'bg-[#EBF4FB]'
                    }`}
                  >
                    <Navigation
                      className={`w-2.5 h-2.5 ${
                        locationSource === 'gps'
                          ? 'text-[#1A9E6E]'
                          : locationSource === 'detecting'
                          ? 'text-[#2980B9] animate-pulse'
                          : 'text-[#184C78]'
                      }`}
                    />
                  </span>
                  <span className="text-[11px] font-bold text-[#0B2540] whitespace-nowrap">
                    {locationSource === 'gps'
                      ? 'Terdekat (GPS)'
                      : locationSource === 'detecting'
                      ? 'Mendeteksi...'
                      : 'Proyek Terdekat'}
                  </span>
                </button>

                <div className="pointer-events-auto bg-white/95 backdrop-blur-sm rounded-full shadow-[0_2px_10px_rgba(15,41,66,0.08)] p-0.5 flex items-center gap-0.5 border border-white">
                  {(['all', 'jalan', 'taman'] as const).map((filterKey) => (
                    <button
                      key={filterKey}
                      type="button"
                      onClick={() => handleFilterChange(filterKey)}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors cursor-pointer capitalize ${
                        mapFilter === filterKey
                          ? 'bg-[#184C78] text-white'
                          : 'text-[#525C6D] hover:text-[#0B1220]'
                      }`}
                    >
                      {filterKey === 'all' ? 'Semua' : filterKey === 'jalan' ? 'Jalan' : 'Taman'}
                    </button>
                  ))}
                </div>
              </div>

              <svg className="w-full h-auto block" viewBox="0 0 420 175" xmlns="http://www.w3.org/2000/svg">
                {/* Base map */}
                <rect fill="#EEF4EA" width="420" height="175" />

                {/* City blocks */}
                <rect x="14" y="10" width="90" height="44" rx="8" fill="#DFECDA" opacity="0.85" />
                <rect x="116" y="10" width="146" height="44" rx="8" fill="#DFECDA" opacity="0.7" />
                <rect x="274" y="10" width="132" height="44" rx="8" fill="#DFECDA" opacity="0.85" />

                <rect x="14" y="66" width="90" height="44" rx="8" fill="#DFECDA" opacity="0.8" />
                <rect x="116" y="66" width="146" height="44" rx="8" fill="#DFECDA" opacity="0.75" />
                <rect x="274" y="66" width="132" height="44" rx="8" fill="#DFECDA" opacity="0.8" />

                <rect x="14" y="122" width="90" height="36" rx="8" fill="#DFECDA" opacity="0.7" />
                <rect x="116" y="122" width="146" height="36" rx="8" fill="#DFECDA" opacity="0.7" />
                <rect x="274" y="122" width="132" height="36" rx="8" fill="#DFECDA" opacity="0.7" />

                {/* Green park accents */}
                <rect x="164" y="28" width="84" height="48" rx="12" fill="#C4DFC0" opacity="0.85" />
                <rect x="34" y="84" width="54" height="40" rx="10" fill="#CCE3C7" opacity="0.8" />
                <rect x="312" y="84" width="58" height="40" rx="10" fill="#CCE3C7" opacity="0.8" />

                {/* Clean White Street Grid */}
                <line x1="0" y1="60" x2="420" y2="60" stroke="#FFFFFF" strokeWidth="9" />
                <line x1="0" y1="60" x2="420" y2="60" stroke="#EAB676" strokeWidth="1.5" strokeDasharray="5 5" opacity="0.85" />
                <line x1="0" y1="116" x2="420" y2="116" stroke="#FFFFFF" strokeWidth="9" />
                <line x1="110" y1="0" x2="110" y2="175" stroke="#FFFFFF" strokeWidth="9" />
                <line x1="268" y1="0" x2="268" y2="175" stroke="#FFFFFF" strokeWidth="9" />

                {/* Subtle River at Bottom */}
                <path
                  d="M0 156 Q95 140 190 153 Q295 166 420 144 L420 175 L0 175 Z"
                  fill="#B2D6F2"
                  opacity="0.75"
                />

                {/* Teardrop Map Markers dari data proyek nyata */}
                {mapPins.map((pin) => {
                  const isSelected = currentHighlight?.id === pin.project.id;
                  return (
                    <g
                      key={pin.project.id}
                      transform={`translate(${pin.x},${pin.y})`}
                      className="cursor-pointer"
                      onClick={() => handleMarkerClick(pin.project.id)}
                    >
                      {isSelected && (
                        <ellipse cx="0" cy="2" rx="10" ry="3" fill="rgba(15,41,66,0.16)" />
                      )}
                      <g
                        transform={isSelected ? 'scale(1.18)' : 'scale(0.92)'}
                        className="transition-transform duration-200 hover:scale-110"
                      >
                        <path
                          d="M0 0 C-7 -8 -11 -14 -11 -20 C-11 -26.075 -6.075 -31 0 -31 C6.075 -31 11 -26.075 11 -20 C11 -14 7 -8 0 0 Z"
                          fill={pin.color}
                          stroke="#FFFFFF"
                          strokeWidth="2.2"
                          filter="drop-shadow(0px 2px 3px rgba(15,41,66,0.22))"
                        />
                        <circle cx="0" cy="-20" r="4" fill="#FFFFFF" />
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* 2. Floating Project Card overlapping bottom of map (supports horizontal swipe) */}
            <div
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = touchStartXRef.current;
                touchStartXRef.current = null;
                const endX = e.changedTouches[0]?.clientX;
                if (startX == null || endX == null || visibleProjects.length <= 1) return;
                const delta = endX - startX;
                if (Math.abs(delta) < 40) return;
                const currentIdx = Math.max(
                  0,
                  visibleProjects.findIndex((p) => p.id === currentHighlight?.id)
                );
                const nextIdx =
                  delta < 0
                    ? (currentIdx + 1) % visibleProjects.length
                    : (currentIdx - 1 + visibleProjects.length) % visibleProjects.length;
                handleMarkerClick(visibleProjects[nextIdx].id);
              }}
              className="relative z-10 -mt-7 mx-2.5 sm:mx-3 bg-white rounded-[20px] p-3.5 border border-[rgba(11,18,32,0.08)]"
            >
              {currentHighlight ? (
                <>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                        isPlannedStatus(currentHighlight.status)
                          ? 'bg-[#EBF4FB] text-[#184C78]'
                          : 'bg-[#FFEFCC] text-[#8A5300]'
                      }`}
                    >
                      {getCategoryTag(currentHighlight.kategori)}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        currentHighlight.status_keterlambatan === 'terlambat' && currentHighlight.status !== 'selesai'
                          ? 'text-[#B81D1A] font-semibold'
                          : 'text-[#525C6D]'
                      }`}
                    >
                      {formatTargetStatusLabel({
                        estimasiSelesai: currentHighlight.estimasi_selesai,
                        status: currentHighlight.status,
                        statusKeterlambatan: currentHighlight.status_keterlambatan,
                        hariTerlambat: currentHighlight.hari_terlambat,
                      })}
                    </span>
                  </div>

                  <h4 className="text-[14px] font-semibold text-[#0B1220] font-heading line-clamp-1 leading-snug">
                    {currentHighlight.nama_proyek}
                  </h4>
                  <p className="text-[11px] text-[#525C6D] mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#525C6D] shrink-0" />
                    <span className="truncate">
                      {currentHighlight.nama_wilayah?.replace(', Kab. Lamongan', '') || 'Kab. Lamongan'}
                    </span>
                    {Number.isFinite(currentHighlight.distanceKm) && (
                      <span className="ml-auto shrink-0 font-medium text-[#525C6D] text-[11px] tabular-nums">
                        {formatDistanceLabel(currentHighlight.distanceKm)}
                      </span>
                    )}
                  </p>

                  {/* Progress Bar + Percentage */}
                  <div className="flex items-center gap-3 my-2.5">
                    <div className="flex-1 h-2 bg-[#EEF2F8] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500 bg-[#184C78]"
                        style={{ width: `${currentHighlight.progres_persen ?? 0}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-[#0B1220] tabular-nums shrink-0">
                      {currentHighlight.progres_persen ?? 0}%
                    </span>
                  </div>

                  {/* Full-Width CTA Button */}
                  <button
                    type="button"
                    onClick={handleOpenDetailFromMap}
                    className="w-full min-h-[42px] py-2.5 bg-[#184C78] hover:bg-[#12395b] text-white text-xs font-semibold rounded-full transition-colors cursor-pointer"
                  >
                    Lihat detail proyek
                  </button>
                </>
              ) : (
                <div className="py-4 text-center text-xs text-[#525C6D]">
                  Belum ada proyek berjalan atau rencana pada kategori ini.
                </div>
              )}
            </div>

            {/* 3. Footer Dots & Legend */}
            <div className="px-4 py-2.5 flex items-center justify-between text-[11px] text-[#525C6D]">
              <div className="flex items-center gap-1.5">
                {visibleProjects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleMarkerClick(p.id)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      currentHighlight?.id === p.id ? 'w-5 bg-[#184C78]' : 'w-1.5 bg-[#7C8799]/40 hover:bg-[#7C8799]'
                    }`}
                    title={p.nama_proyek}
                    aria-label={p.nama_proyek}
                  />
                ))}
              </div>

              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8A5300]" /> Berjalan
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#184C78]" /> Rencana
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
