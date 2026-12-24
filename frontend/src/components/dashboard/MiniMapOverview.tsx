import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { Compass, Maximize2 } from 'lucide-react';
import type { ProyekItem } from '../../types';

interface MiniMapOverviewProps {
  projects: ProyekItem[];
  onOpenMapExplorer: () => void;
  focusedProjectId?: number | null;
  onResetFocus?: () => void;
}

export const MiniMapOverview: React.FC<MiniMapOverviewProps> = ({
  projects,
  onOpenMapExplorer,
  focusedProjectId = null,
  onResetFocus,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const clusterGroupRef = useRef<any>(null);
  const markersRef = useRef<
    Record<number, { marker: L.Marker; project: ProyekItem; color: string; latLng: [number, number] }>
  >({});
  const validBoundsRef = useRef<L.LatLngExpression[]>([]);

  const buildMarkerIcon = (color: string, pct: number, isFocused: boolean, isDimmed: boolean) => {
    const size = isFocused ? 36 : 22;
    const border = isFocused ? '3px solid #0D3050' : '2.5px solid #ffffff';
    const fontSize = isFocused ? 11 : 9;
    const opacity = isDimmed ? 0.45 : 1;
    const shadow = isFocused
      ? '0 0 0 5px rgba(13,48,80,0.22), 0 6px 14px -3px rgba(0,0,0,0.35)'
      : '0 2px 6px rgba(15,23,42,0.28)';
    return L.divIcon({
      className: 'custom-minimap-marker',
      html: `
        <div style="position: relative; width: ${size}px; height: ${size}px; cursor: pointer; opacity: ${opacity}; transition: all 0.2s ease;">
          ${isFocused ? `<div style="position: absolute; inset: -5px; border-radius: 9999px; background-color: ${color}; opacity: 0.32; animation: ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>` : ''}
          <div style="position: relative; width: ${size}px; height: ${size}px; border-radius: 9999px; background-color: ${color}; border: ${border}; box-shadow: ${shadow}; display: flex; align-items: center; justify-content: center; color: white; font-weight: 800; font-size: ${fontSize}px;">
            ${isFocused ? `${pct}%` : ''}
          </div>
        </div>
      `,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Clean up if already exists
    if (mapInstanceRef.current) {
      try {
        mapInstanceRef.current.remove();
      } catch (e) {
        console.warn('MiniMap clean error:', e);
      }
      mapInstanceRef.current = null;
    }

    // Crucial: remove existing leaflet ID and reset inner HTML to prevent "Map container is already initialized"
    if ((mapContainerRef.current as any)._leaflet_id) {
      delete (mapContainerRef.current as any)._leaflet_id;
    }
    const containerEl = mapContainerRef.current;
    containerEl.innerHTML = '';

    try {
      // Default center: Kabupaten Lamongan coordinates
      const defaultCenter: [number, number] = [-7.118, 112.416];
      let initialCenter = defaultCenter;
      if (projects && projects.length > 0) {
        const firstValid = projects.find(
          (p) =>
            !isNaN(Number(p.latitude)) &&
            !isNaN(Number(p.longitude)) &&
            Number(p.latitude) !== 0 &&
            Number(p.longitude) !== 0
        );
        if (firstValid) {
          initialCenter = [Number(firstValid.latitude), Number(firstValid.longitude)];
        }
      }

      const map = L.map(mapContainerRef.current, {
        center: initialCenter,
        zoom: 12,
        zoomControl: true,
        attributionControl: false,
        scrollWheelZoom: false,
        doubleClickZoom: true,
        touchZoom: true,
        dragging: true,
        boxZoom: false,
      });

      mapInstanceRef.current = map;

      // OpenStreetMap tile layer (Free, public, no API key required, no watermark)
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      // Color mapper for project categories
      const getCategoryColor = (kategori?: string) => {
        switch ((kategori || '').toLowerCase()) {
          case 'jalan':
            return '#E67E22';
          case 'taman':
            return '#27AE60';
          case 'drainase':
            return '#2980B9';
          case 'fasilitas':
            return '#8E44AD';
          default:
            return '#184C78';
        }
      };

      const validMarkers: L.LatLngExpression[] = [];
      const markerMap: Record<number, { marker: L.Marker; project: ProyekItem; color: string; latLng: [number, number] }> = {};

      const clusterFactory = (L as any).markerClusterGroup;
      const clusterGroup = typeof clusterFactory === 'function'
        ? clusterFactory({
            showCoverageOnHover: false,
            zoomToBoundsOnClick: true,
            spiderfyOnMaxZoom: true,
            maxClusterRadius: 42,
            iconCreateFunction: (cluster: any) => {
              const count = cluster.getChildCount();
              const size = count >= 20 ? 40 : count >= 10 ? 36 : 32;
              return L.divIcon({
                className: 'custom-minimap-cluster',
                html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#184C78;color:#ffffff;border:2.5px solid #ffffff;box-shadow:0 4px 10px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;">${count}</div>`,
                iconSize: [size, size],
                iconAnchor: [size / 2, size / 2],
              });
            },
          })
        : null;
      clusterGroupRef.current = clusterGroup;

      // Add markers into cluster group (or directly to map if markerClusterGroup unavailable)
      (projects || []).forEach((proj) => {
        const lat = Number(proj.latitude);
        const lng = Number(proj.longitude);
        if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) return;

        const color = getCategoryColor(proj.kategori);
        const latLng: [number, number] = [lat, lng];
        validMarkers.push(latLng);

        const safeNama = proj.nama_proyek || 'Proyek Pembangunan';
        const safeCat = (proj.kategori || 'jalan').toUpperCase();
        const safePct = proj.progres_persen ?? 0;
        const safeLoc = proj.nama_wilayah ? ` • ${proj.nama_wilayah}` : '';
        const infoHtml = `<div style="min-width:160px;max-width:220px;line-height:1.35;"><strong style="color:#0B2540;font-size:12px;">${safeNama}</strong><div style="font-size:11px;color:#475569;margin-top:2px;">${safePct}% progres • ${safeCat}${safeLoc}</div></div>`;

        const customIcon = buildMarkerIcon(color, safePct, false, false);
        const marker = L.marker(latLng, { icon: customIcon });
        marker.bindTooltip(infoHtml, { direction: 'top', offset: [0, -14] });
        marker.bindPopup(infoHtml, { closeButton: true, offset: [0, -10] });

        if (clusterGroup) {
          clusterGroup.addLayer(marker);
        } else {
          marker.addTo(map);
        }
        markerMap[proj.id] = { marker, project: proj, color, latLng };
      });

      if (clusterGroup) {
        clusterGroup.addTo(map);
      }

      markersRef.current = markerMap;
      validBoundsRef.current = validMarkers;

      // Center marker cleanly on desktop & mobile
      if (validMarkers.length === 1) {
        map.setView(validMarkers[0], 14, { animate: false });
      } else if (validMarkers.length > 1) {
        const bounds = L.latLngBounds(validMarkers);
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      }

      const recenter = () => {
        if (!mapInstanceRef.current) return;
        mapInstanceRef.current.invalidateSize({ animate: false });
        if (validMarkers.length === 1) {
          mapInstanceRef.current.setView(validMarkers[0], 14, { animate: false });
        } else if (validMarkers.length > 1) {
          mapInstanceRef.current.fitBounds(L.latLngBounds(validMarkers), { padding: [40, 40], maxZoom: 13 });
        }
      };

      const resizeTimer = window.setTimeout(recenter, 150);
      const observer =
        typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recenter) : null;
      if (observer && mapContainerRef.current) {
        observer.observe(mapContainerRef.current);
      }

      return () => {
        window.clearTimeout(resizeTimer);
        observer?.disconnect();
        if (mapInstanceRef.current) {
          try {
            mapInstanceRef.current.remove();
          } catch (e) {
            console.warn('MiniMap cleanup error:', e);
          }
          mapInstanceRef.current = null;
        }
        if (containerEl && (containerEl as any)._leaflet_id) {
          delete (containerEl as any)._leaflet_id;
        }
      };
    } catch (err) {
      console.warn('MiniMapOverview map render warning:', err);
    }

    return () => {
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch (e) {
          console.warn('MiniMap cleanup error:', e);
        }
        mapInstanceRef.current = null;
      }
      if (containerEl && (containerEl as any)._leaflet_id) {
        delete (containerEl as any)._leaflet_id;
      }
    };
  }, [projects]);

  // Interactively fly to and highlight the focused project marker when user clicks a project card below
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerMap = markersRef.current;
    if (!map) return;

    const entries = Object.values(markerMap);
    if (entries.length === 0) return;

    const targetEntry = focusedProjectId != null ? markerMap[focusedProjectId] : undefined;

    if (targetEntry) {
      entries.forEach((entry) => {
        const isTarget = entry.project.id === targetEntry.project.id;
        entry.marker.setIcon(
          buildMarkerIcon(entry.color, entry.project.progres_persen ?? 0, isTarget, !isTarget)
        );
        entry.marker.setZIndexOffset(isTarget ? 1000 : 0);
        if (!isTarget) {
          entry.marker.closeTooltip();
        }
      });

      if (clusterGroupRef.current && typeof clusterGroupRef.current.zoomToShowLayer === 'function') {
        clusterGroupRef.current.zoomToShowLayer(targetEntry.marker, () => {
          if (mapInstanceRef.current === map) {
            targetEntry.marker.openPopup();
          }
        });
      } else {
        map.flyTo(targetEntry.latLng, 14, { duration: 0.65 });
        window.setTimeout(() => {
          if (mapInstanceRef.current === map) {
            targetEntry.marker.openPopup();
          }
        }, 280);
      }
    } else {
      entries.forEach((entry) => {
        entry.marker.setIcon(
          buildMarkerIcon(entry.color, entry.project.progres_persen ?? 0, false, false)
        );
        entry.marker.setZIndexOffset(0);
        entry.marker.closeTooltip();
      });
      const boundsList = validBoundsRef.current;
      if (boundsList.length === 1) {
        map.flyTo(boundsList[0] as [number, number], 14, { duration: 0.5 });
      } else if (boundsList.length > 1) {
        map.flyToBounds(L.latLngBounds(boundsList), { padding: [40, 40], maxZoom: 13, duration: 0.5 });
      }
    }
  }, [focusedProjectId, projects]);

  const focusedProject =
    focusedProjectId != null ? projects.find((p) => p.id === focusedProjectId) : undefined;

  return (
    <div
      className="bg-white rounded-2xl border border-[#DCE0E6] shadow-xs hover:shadow-md transition-all overflow-hidden group animate-fade-in relative z-0 isolate"
      style={{ isolation: 'isolate' }}
    >
      {/* ── COMPACT CARD HEADER ── */}
      <div
        onClick={onOpenMapExplorer}
        className="px-3.5 py-3 sm:p-5 flex items-center justify-between gap-3 border-b border-[#E9ECEF] bg-gradient-to-r from-[#F8FAFC] via-white to-[#F8FAFC] cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EBF4FB] border border-[#c5def2] text-[#184C78] flex items-center justify-center shrink-0 shadow-2xs group-hover:bg-[#184C78] group-hover:text-white transition-colors">
            <Compass className="w-4 h-4 sm:w-5 sm:h-5 transition-transform group-hover:rotate-45" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading font-extrabold text-sm sm:text-lg text-[#0B2540] group-hover:text-[#184C78] transition-colors leading-tight truncate">
              <span className="sm:hidden">Sebaran Proyek (GIS)</span>
              <span className="hidden sm:inline">Overview Sebaran Spasial Proyek (GIS)</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-[#6C757D] mt-0.5 leading-snug truncate">
              {projects.length} titik proyek infrastruktur aktif
              <span className="hidden sm:inline"> terpetakan di wilayah Anda. Klik untuk tampilan penuh.</span>
            </p>
          </div>
        </div>

        {/* Desktop Expand CTA */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          {focusedProject && onResetFocus && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onResetFocus();
              }}
              className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold rounded-[6px] transition-colors cursor-pointer"
            >
              Tampilkan semua
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMapExplorer();
            }}
            className="min-h-[44px] px-4 py-2 bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs font-bold rounded-[6px] flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Buka peta penuh</span>
          </button>
        </div>
      </div>

      {/* ── INTERACTIVE MINIMAP CONTAINER (Pan, Zoom, Cluster & Marker Tap) ── */}
      <div
        className="relative h-[240px] sm:h-72 w-full overflow-hidden bg-slate-100 z-0 isolate"
        style={{ isolation: 'isolate' }}
      >
        <div ref={mapContainerRef} className="w-full h-full z-0" style={{ isolation: 'isolate' }} />
      </div>

      {/* ── MOBILE BOTTOM CTA FOOTER ── */}
      <div className="sm:hidden p-3 border-t border-[#E9ECEF] bg-white flex items-center gap-2">
        {focusedProject && onResetFocus && (
          <button
            type="button"
            onClick={onResetFocus}
            className="min-h-[42px] px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
          >
            Semua
          </button>
        )}
        <button
          type="button"
          onClick={onOpenMapExplorer}
          className="flex-1 min-h-[42px] px-4 py-2 bg-[#0D3050] hover:bg-[#0B2540] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Buka Peta Lengkap</span>
        </button>
      </div>
    </div>
  );
};
