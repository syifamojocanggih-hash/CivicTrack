import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIRouteModal } from './AIRouteModal';
import { offsetJakartaDateISO } from '../utils/dateFormat';

// Mock Leaflet as it requires browser canvas/DOM APIs
vi.mock('leaflet', () => {
  const mockLayerGroup = {
    addTo: vi.fn().mockReturnThis(),
    clearLayers: vi.fn(),
    removeLayer: vi.fn(),
  };

  const mockPolyline = {
    addTo: vi.fn().mockReturnThis(),
    bindTooltip: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
    bringToFront: vi.fn().mockReturnThis(),
    getBounds: vi.fn().mockReturnValue({
      extend: vi.fn(),
      pad: vi.fn().mockReturnThis(),
    }),
    getLatLngs: vi.fn().mockReturnValue([[-7.1195, 112.4154], [-7.1158, 112.4182]]),
  };

  const mockMarker = {
    addTo: vi.fn().mockReturnThis(),
    bindTooltip: vi.fn().mockReturnThis(),
    setLatLng: vi.fn(),
    on: vi.fn().mockReturnThis(),
    off: vi.fn().mockReturnThis(),
  };

  const mockCircle = {
    addTo: vi.fn().mockReturnThis(),
    bindTooltip: vi.fn().mockReturnThis(),
  };

  const mockMap = {
    setView: vi.fn(),
    fitBounds: vi.fn(),
    flyTo: vi.fn(),
    invalidateSize: vi.fn(),
    remove: vi.fn(),
    on: vi.fn().mockReturnThis(),
    off: vi.fn().mockReturnThis(),
  };

  return {
    default: {
      map: vi.fn().mockReturnValue(mockMap),
      tileLayer: vi.fn().mockReturnValue({ addTo: vi.fn() }),
      layerGroup: vi.fn().mockReturnValue(mockLayerGroup),
      polyline: vi.fn().mockReturnValue(mockPolyline),
      marker: vi.fn().mockReturnValue(mockMarker),
      circle: vi.fn().mockReturnValue(mockCircle),
      divIcon: vi.fn().mockReturnValue({}),
      control: { zoom: vi.fn().mockReturnValue({ addTo: vi.fn() }) },
      latLngBounds: vi.fn().mockReturnValue({ pad: vi.fn().mockReturnThis() }),
    },
  };
});

describe('AIRouteModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 101,
          proyek_id: 25,
          nama_rute: 'Jalur Arteri Alun-Alun ➔ Jl. Basuki Rahmad ➔ Stasiun Lamongan',
          prioritas: 'utama',
          estimasi_jarak_km: 3.8,
          estimasi_waktu_menit: 11,
          alasan_rekomendasi: 'Jalur arteri beraspal lebar menghindari penutupan proyek.',
          geografis_terverifikasi: true,
          koordinat_rute: [
            [-7.1195, 112.4154],
            [-7.1180, 112.4160],
            [-7.1158, 112.4182],
          ],
        },
        {
          id: 102,
          proyek_id: 25,
          nama_rute: 'Jalan Lingkar Luar Bypass',
          prioritas: 'kedua',
          estimasi_jarak_km: 5.2,
          estimasi_waktu_menit: 15,
          alasan_rekomendasi: 'Jalur lingkar sekunder pengurai kepadatan.',
          geografis_terverifikasi: true,
          koordinat_rute: [
            [-7.1210, 112.4140],
            [-7.1230, 112.4160],
            [-7.1158, 112.4182],
          ],
        },
        {
          id: 103,
          proyek_id: 25,
          nama_rute: 'Jalur Pintas Pemukiman Gang Kenanga',
          prioritas: 'tambahan',
          estimasi_jarak_km: 2.5,
          estimasi_waktu_menit: 7,
          alasan_rekomendasi: 'Akses cepat khusus roda dua.',
          geografis_terverifikasi: true,
          koordinat_rute: [
            [-7.1190, 112.4150],
            [-7.1170, 112.4170],
            [-7.1158, 112.4182],
          ],
        },
      ],
    });
  });

  it('renders modal header and 3 priority route cards with verified OSM badges', async () => {
    const user = userEvent.setup();
    render(
      <AIRouteModal
        isOpen={true}
        onClose={() => {}}
        projectName="Renovasi Alun-Alun & Taman Centennial Lamongan"
        project={{
          id: 25,
          nama_proyek: 'Renovasi Alun-Alun & Taman Centennial Lamongan',
          kategori: 'taman',
          deskripsi: 'Proyek renovasi',
          latitude: -7.1195,
          longitude: 112.4154,
          progres_persen: 60,
          anggaran: 2500000000,
          wilayah_id: 1,
          nama_wilayah: 'Lamongan',
          status: 'berjalan',
        }}
      />
    );

    // Header title
    expect(screen.getByText(/Rute alternatif/i)).toBeInTheDocument();

    // Default origin is empty, prompting user to pick location
    expect(screen.getAllByRole('button', { name: /Pilih Titik Awal di Peta/i }).length).toBeGreaterThanOrEqual(1);

    // Select preset to generate routes
    const presetBtn = screen.getByRole('button', { name: /Alun-Alun ➔ Stasiun/i });
    await user.click(presetBtn);

    // Route list rows matching mockup
    await waitFor(() => {
      expect(screen.getByText(/Arteri utama/i)).toBeInTheDocument();
      expect(screen.getByText(/Pintas motor/i)).toBeInTheDocument();
      expect(screen.getByText(/Lingkar bypass/i)).toBeInTheDocument();
    });

    // Bottom Google Maps & retry buttons
    expect(screen.getByRole('link', { name: /Buka di Google Maps/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cari ulang rute/i })).toBeInTheDocument();
  });

  it('allows clicking presets to change origin and destination', async () => {
    render(
      <AIRouteModal
        isOpen={true}
        onClose={() => {}}
        projectName="Renovasi Alun-Alun Lamongan"
        project={{
          id: 25,
          nama_proyek: 'Renovasi Alun-Alun Lamongan',
          kategori: 'taman',
          deskripsi: 'Proyek renovasi',
          latitude: -7.1195,
          longitude: 112.4154,
          progres_persen: 60,
          anggaran: 2500000000,
          wilayah_id: 1,
          nama_wilayah: 'Lamongan',
          status: 'berjalan',
        }}
      />
    );

    const user = userEvent.setup();
    const presetAlunAlunBtn = screen.getByRole('button', { name: /Alun-Alun ➔ Stasiun/i });
    await user.click(presetAlunAlunBtn);

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    const originInput = inputs[0];
    const destInput = inputs[1];

    expect(originInput.value).toBe('Alun-Alun Lamongan');
    expect(destInput.value).toBe('Stasiun Lamongan');
  });

  it('correctly derives contextual corridor endpoints and presets for regional road projects', async () => {
    render(
      <AIRouteModal
        isOpen={true}
        onClose={() => {}}
        projectName="Peningkatan Jalan Sukodadi - Sumberwudi / Buluadedi (JAMULA)"
        project={{
          id: 1,
          nama_proyek: 'Peningkatan Jalan Sukodadi - Sumberwudi / Buluadedi (JAMULA)',
          kategori: 'jalan',
          deskripsi: 'Proyek pelebaran jalan',
          latitude: -7.1152,
          longitude: 112.3324,
          progres_persen: 45,
          anggaran: 5000000000,
          wilayah_id: 2,
          nama_wilayah: 'Kecamatan Sukodadi',
          status: 'berjalan',
        }}
      />
    );

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    const originInput = inputs[0];
    const destInput = inputs[1];

    expect(originInput.value).toBe('');
    expect(destInput.value).toBe('');

    // Preset button for the road corridor should exist and populate both points
    const user = userEvent.setup();
    const presetBtn = screen.getByRole('button', { name: /Sukodadi ➔ Sumberwudi/i });
    expect(presetBtn).toBeInTheDocument();
    await user.click(presetBtn);

    expect(originInput.value).toBe('Simpang Sukodadi');
    expect(destInput.value).toBe('Simpang Sumberwudi');
  });

  it('renders route controls and links to Google Maps without crashing', async () => {
    const user = userEvent.setup();
    render(
      <AIRouteModal
        isOpen={true}
        onClose={() => {}}
        projectName="Renovasi Alun-Alun Lamongan"
      />
    );

    const presetBtn = screen.getByRole('button', { name: /Alun-Alun ➔ Stasiun/i });
    await user.click(presetBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Rute Penuh/i })).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: /Google Maps/i }).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('correctly resolves landmarks and generates continuous clean detour paths', async () => {
    const { resolvePlaceCoords, isPolylineValid, generateCleanDetourPath, ensureWaypointsSpan } = await import('../utils/aiRouteUtils');

    const projectCenter: [number, number] = [-7.1205, 112.4155];
    const pensCoords = resolvePlaceCoords('PENS Lamongan', projectCenter, true);
    const namiraCoords = resolvePlaceCoords('RS Namira Lamongan', projectCenter, false);

    expect(pensCoords).toEqual([-7.1265, 112.3965]);
    expect(namiraCoords).toEqual([-7.1350, 112.4280]);

    // Test polyline validation
    // 1. Cut through project center should be INVALID
    const cuttingCoords: [number, number][] = [
      pensCoords,
      projectCenter, // right through center
      namiraCoords,
    ];
    expect(isPolylineValid(cuttingCoords, projectCenter, pensCoords, namiraCoords, 240)).toBe(false);

    // 2. Teleport jump (> 450m) should be INVALID
    const jumpingCoords: [number, number][] = [
      [-7.1200, 112.4100],
      [-7.1400, 112.4300], // > 2km jump
    ];
    expect(isPolylineValid(jumpingCoords, projectCenter, pensCoords, namiraCoords, 240)).toBe(false);

    // 3. Clean detour path should be VALID and connect start to end
    const detourPath = generateCleanDetourPath(pensCoords, namiraCoords, projectCenter, 0);
    expect(detourPath.length).toBeGreaterThanOrEqual(6);
    expect(detourPath[0]).toEqual(pensCoords);
    expect(detourPath[detourPath.length - 1]).toEqual(namiraCoords);
    expect(isPolylineValid(detourPath, projectCenter, pensCoords, namiraCoords, 240)).toBe(true);

    // 4. Ensure waypoints span from origin to destination
    const spanned = ensureWaypointsSpan(['Jalan Gatotkaca', 'Jalan Kresna'], 'PENS Lamongan', 'RS Namira Lamongan');
    expect(spanned[0]).toBe('PENS Lamongan');
    expect(spanned[spanned.length - 1]).toBe('RS Namira Lamongan');
    expect(spanned).toContain('Jalan Gatotkaca');
  });

  it('renders "Pilih di Peta" and allows swapping origin and destination via "Tukar A & B"', async () => {
    const user = userEvent.setup();
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Peningkatan Jalan Sukodadi - Sumberwudi (JAMULA)"
        project={{
          id: 1,
          nama_proyek: 'Peningkatan Jalan Sukodadi - Sumberwudi (JAMULA)',
          nama_wilayah: 'Kecamatan Sukodadi',
          latitude: -7.135,
          longitude: 112.33,
        } as any}
      />
    );

    // Verify "Pilih di Peta" buttons exist
    const pickButtons = screen.getAllByRole('button', { name: /Pilih titik (awal|tujuan) di peta/i });
    expect(pickButtons.length).toBeGreaterThanOrEqual(2);

    // Clicking Origin pin button activates map picking banner
    await user.click(pickButtons[0]);
    expect(screen.getByText(/Klik lokasi di peta untuk Titik Awal/i)).toBeInTheDocument();

    // Verify "Tukar A & B" button exists and swaps origin & destination
    const swapBtn = screen.getByRole('button', { name: /Tukar A dan B/i });
    expect(swapBtn).toBeInTheDocument();
    await user.click(swapBtn);
    expect(screen.getByText(/Titik awal dan tujuan berhasil ditukar!/i)).toBeInTheDocument();
  });

  it('resolves nearest landmark names and coordinates using getNearestPlaceName', async () => {
    const { getNearestPlaceName } = await import('../utils/aiRouteUtils');
    const projectCenter: [number, number] = [-7.135, 112.33];

    // Click exactly at Masjid Agung Lamongan
    const masjidAgungName = getNearestPlaceName([-7.1202, 112.4147], projectCenter);
    expect(masjidAgungName.toLowerCase()).toContain('masjid agung');

    // Click exactly at Masjid Namira Lamongan
    const masjidNamiraName = getNearestPlaceName([-7.1585, 112.4124], projectCenter);
    expect(masjidNamiraName.toLowerCase()).toContain('masjid namira');

    // Arbitrary coordinates without landmark returns fallback label
    const arbitraryName = getNearestPlaceName([-7.1400, 112.3800], projectCenter);
    expect(arbitraryName).toBe('Lokasi yang dipilih');
  });

  it('Test A & B: does not replace arbitrary house coordinates with Masjid Agung or Stasiun', async () => {
    const { getNearestPlaceName } = await import('../utils/aiRouteUtils');
    const projectCenter: [number, number] = [-7.135, 112.33];

    // House located ~200m away from Masjid Agung (-7.1202, 112.4147)
    const houseNearMasjid: [number, number] = [-7.1188, 112.4135];
    const originLabel = getNearestPlaceName(houseNearMasjid, projectCenter);
    expect(originLabel).not.toContain('Masjid Agung');
    expect(originLabel).toBe('Lokasi yang dipilih');

    // House located ~250m away from Stasiun (-7.1158, 112.4182)
    const houseNearStation: [number, number] = [-7.1140, 112.4165];
    const destLabel = getNearestPlaceName(houseNearStation, projectCenter);
    expect(destLabel).not.toContain('Stasiun');
    expect(destLabel).toBe('Lokasi yang dipilih');
  });

  it('Test C: provides fallback label and preserves exact coordinate tuple', async () => {
    const { getNearestPlaceName, reverseGeocodeCoords } = await import('../utils/aiRouteUtils');
    const projectCenter: [number, number] = [-7.135, 112.33];
    const unmappedPt: [number, number] = [-7.124567, 112.408123];

    // Synchronous label fallback
    const label = getNearestPlaceName(unmappedPt, projectCenter);
    expect(label).toBe('Lokasi yang dipilih');

    // Async reverse geocoding fallback
    const info = await reverseGeocodeCoords(unmappedPt, projectCenter);
    expect(info.label).toBeDefined();
    expect(info.subLabel).toContain('-7.124567, 112.408123');
  });

  it('Test E: motorcycle detour uses compact local road offsets instead of distant highways', async () => {
    const { calculateDetourWaypoints, getDistanceMeters } = await import('../utils/aiRouteUtils');
    const origin: [number, number] = [-7.1195, 112.4154]; // Alun-Alun Lamongan
    const dest: [number, number] = [-7.1158, 112.4182]; // Stasiun Lamongan
    const projectCenter: [number, number] = [-7.1180, 112.4165]; // Between them

    const detours = calculateDetourWaypoints(origin, dest, projectCenter);
    expect(detours.viaLocal).toBeDefined();

    // Verify motorcycle local waypoint is compact and not a massive 1km detour onto distant ring roads
    const distFromProject = getDistanceMeters(detours.viaLocal, projectCenter);
    expect(distFromProject).toBeLessThan(600);
  });

  it('Test F: correctly detects route intersecting closure zone', async () => {
    const { doesRouteIntersectClosure } = await import('../utils/aiRouteUtils');
    const closureCenter: [number, number] = [-7.1180, 112.4165];

    // A route starting and ending well outside closure zone (~1.3 km away), but cutting directly through closure center
    const directRoute: [number, number][] = [
      [-7.1300, 112.4165],
      [-7.1180, 112.4165],
      [-7.1050, 112.4165],
    ];
    expect(doesRouteIntersectClosure(directRoute, closureCenter, 280)).toBe(true);

    // A detour route safely skirting outside closure radius (> 900m away)
    const detourRoute: [number, number][] = [
      [-7.1300, 112.4165],
      [-7.1300, 112.4260],
      [-7.1050, 112.4260],
      [-7.1050, 112.4165],
    ];
    expect(doesRouteIntersectClosure(detourRoute, closureCenter, 280)).toBe(false);
  });

  it('renders transport mode tabs in order Jalan kaki, Motor, Mobil', async () => {
    const user = userEvent.setup();
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Renovasi Alun-Alun & Taman Centennial Lamongan"
        project={{
          id: 25,
          nama_proyek: 'Renovasi Alun-Alun & Taman Centennial Lamongan',
          nama_wilayah: 'Lamongan',
          latitude: -7.1195,
          longitude: 112.4154,
        } as any}
      />
    );

    const walkBtn = screen.getByRole('button', { name: /^Jalan kaki$/i });
    const motorBtn = screen.getByRole('button', { name: /^Motor$/i });
    const carBtn = screen.getByRole('button', { name: /^Mobil$/i });

    expect(walkBtn).toBeInTheDocument();
    expect(motorBtn).toBeInTheDocument();
    expect(carBtn).toBeInTheDocument();

    // Verify DOM order: Jalan kaki -> Motor -> Mobil
    expect(walkBtn.compareDocumentPosition(motorBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(motorBtn.compareDocumentPosition(carBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Apply a preset to load routes
    const presetBtn = screen.getByRole('button', { name: /Alun-Alun ➔ Stasiun/i });
    await user.click(presetBtn);

    await waitFor(() => {
      expect(screen.getAllByText(/\d+\s*mnt/i).length).toBeGreaterThan(0);
    });

    await user.click(carBtn);
    await user.click(walkBtn);
  });

  it('correctly displays open road UI and does NOT show "JALAN DITUTUP" for 100% completed projects', async () => {
    const L = (await import('leaflet')).default;
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Rekonstruksi Akses Wisata Bahari Lamongan & Sunan Drajat"
        project={{
          id: 30,
          nama_proyek: 'Rekonstruksi Akses Wisata Bahari Lamongan & Sunan Drajat',
          status: 'selesai',
          progres_persen: 100,
          nama_wilayah: 'Paciran',
          latitude: -6.8732,
          longitude: 112.3551,
        } as any}
      />
    );

    // Floating project card indicates completed status
    expect(screen.getByText(/Progres 100%/i)).toBeInTheDocument();
    expect(screen.getByText(/Proyek selesai, jalan dibuka/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lokasi proyek/i })).toBeInTheDocument();

    // Verify Leaflet divIcon call rendered JALUR DIBUKA rather than JALAN DITUTUP for main project
    const divIconCalls = (L.divIcon as any).mock.calls;
    const hasRoadOpenBadge = divIconCalls.some((c: any) =>
      c[0]?.html?.includes('JALUR DIBUKA (SELESAI 100%)')
    );
    const hasRoadClosedBadge = divIconCalls.some((c: any) =>
      c[0]?.html?.includes('JALAN DITUTUP')
    );
    expect(hasRoadOpenBadge).toBe(true);
    expect(hasRoadClosedBadge).toBe(false);
  });

  it('displays "JALAN DITUTUP" and hazard zones for ongoing projects (< 100%)', async () => {
    const L = (await import('leaflet')).default;
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Pelebaran Jalan Veteran"
        project={{
          id: 12,
          nama_proyek: 'Pelebaran Jalan Veteran',
          status: 'berjalan',
          progres_persen: 45,
          nama_wilayah: 'Lamongan',
          latitude: -7.1205,
          longitude: 112.4155,
        } as any}
      />
    );

    expect(screen.getByText(/Progres 45%/i)).toBeInTheDocument();
    expect(screen.getByText(/Penutupan badan jalan aktif/i)).toBeInTheDocument();

    // Verify Leaflet divIcon call rendered JALAN DITUTUP
    const divIconCalls = (L.divIcon as any).mock.calls;
    const hasRoadClosedBadge = divIconCalls.some((c: any) =>
      c[0]?.html?.includes('JALAN DITUTUP')
    );
    expect(hasRoadClosedBadge).toBe(true);
  });

  it('renders saved routes button and allows toggling the daily route drawer', async () => {
    const user = userEvent.setup();
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Rekonstruksi Jalan Lamongan"
        project={{
          id: 1,
          nama_proyek: 'Rekonstruksi Jalan Lamongan',
          status: 'berjalan',
          progres_persen: 50,
          latitude: -7.12,
          longitude: 112.41,
        } as any}
      />
    );

    const savedRoutesBtn = screen.getByRole('button', { name: /Rute tersimpan/i });
    expect(savedRoutesBtn).toBeInTheDocument();

    await user.click(savedRoutesBtn);
    expect(screen.getByText(/Rute tersimpan \(0\/3\)/i)).toBeInTheDocument();
  });

  it('connects to map directly with initialSavedRoute and does not require re-input', async () => {
    const mockSavedRoute = {
      id: 99,
      nama_rute: 'Rute Kantor - Rumah Lamongan',
      jarak_km: 4.2,
      estimasi_menit: 12,
      catatan: 'Rute harian utama via Veteran',
      moda_transportasi: 'mobil' as const,
      koordinat_asal: { lat: -7.1197, lng: 112.415, label: 'Alun-Alun Lamongan' },
      koordinat_tujuan: { lat: -7.123, lng: 112.418, label: 'Jalan Veteran' },
      polyline_data: [[-7.1197, 112.415], [-7.121, 112.4165], [-7.123, 112.418]] as [number, number][],
    };

    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Peningkatan Jalan Veteran"
        initialSavedRoute={mockSavedRoute as any}
      />
    );

    const originInput = screen.getByPlaceholderText(/Pilih titik awal di peta.../i) as HTMLInputElement;
    const destInput = screen.getByPlaceholderText(/Pilih tujuan di peta.../i) as HTMLInputElement;

    expect(originInput.value).toBe('Alun-Alun Lamongan');
    expect(destInput.value).toBe('Jalan Veteran');

    // Verify route controls and Google Maps link are available
    expect(screen.getByRole('button', { name: /Rute penuh/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buka di Google Maps/i })).toBeInTheDocument();
  });
});

describe('AIRouteModal - jadwal pekerjaan badan jalan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });
  });

  const baseProject = {
    id: 77,
    nama_proyek: 'Rekonstruksi Jalan Poros Lamongan',
    kategori: 'jalan',
    status: 'berjalan',
    progres_persen: 35,
    nama_wilayah: 'Lamongan',
    latitude: -7.1205,
    longitude: 112.4155,
  } as any;

  it('menampilkan penutupan aktif beserta nama tahap dan tanggal saat tahap badan jalan berlangsung', async () => {
    const L = (await import('leaflet')).default;
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Rekonstruksi Jalan Poros Lamongan"
        project={{
          ...baseProject,
          tahapan_list: [
            {
              id: 1,
              proyek_id: 77,
              nama_tahap: 'Pengaspalan Badan Jalan',
              progres_persen: 40,
              tanggal_rencana_mulai: offsetJakartaDateISO(-1),
              tanggal_rencana_selesai: offsetJakartaDateISO(5),
            },
          ],
        }}
      />
    );

    expect(screen.getByText('Penutupan Badan Jalan AKTIF')).toBeInTheDocument();
    expect(screen.getAllByText('Pengaspalan Badan Jalan').length).toBeGreaterThanOrEqual(1);

    const divIconCalls = (L.divIcon as any).mock.calls;
    expect(divIconCalls.some((c: any) => c[0]?.html?.includes('JALAN DITUTUP'))).toBe(true);
  });

  it('menampilkan info jadwal berikutnya tanpa memaksa pengalihan saat tahap belum mulai', async () => {
    const L = (await import('leaflet')).default;
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Rekonstruksi Jalan Poros Lamongan"
        project={{
          ...baseProject,
          tahapan_list: [
            {
              id: 2,
              proyek_id: 77,
              nama_tahap: 'Pengaspalan Badan Jalan',
              progres_persen: 0,
              tanggal_rencana_mulai: offsetJakartaDateISO(20),
              tanggal_rencana_selesai: offsetJakartaDateISO(35),
            },
          ],
        }}
      />
    );

    expect(screen.getByText(/Jalan dibuka, tidak ada penutupan/i)).toBeInTheDocument();
    const divIconCalls = (L.divIcon as any).mock.calls;
    expect(divIconCalls.some((c: any) => c[0]?.html?.includes('JALAN DITUTUP'))).toBe(false);
    expect(
      divIconCalls.some((c: any) => c[0]?.html?.includes('JALUR DIBUKA (TIDAK ADA PENUTUPAN)'))
    ).toBe(true);
  });

  it('tidak mengaktifkan pengalihan saat tahap badan jalan sudah selesai', () => {
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Rekonstruksi Jalan Poros Lamongan"
        project={{
          ...baseProject,
          tahapan_list: [
            {
              id: 3,
              proyek_id: 77,
              nama_tahap: 'Pengaspalan Badan Jalan',
              progres_persen: 100,
              tanggal_rencana_mulai: offsetJakartaDateISO(-30),
              tanggal_rencana_selesai: offsetJakartaDateISO(-5),
            },
          ],
        }}
      />
    );

    expect(screen.getByText(/Jalan dibuka, tidak ada penutupan/i)).toBeInTheDocument();
    expect(screen.queryByText('Penutupan Badan Jalan AKTIF')).not.toBeInTheDocument();
  });

  it('tahapan non-badan jalan tidak memicu pengalihan rute', () => {
    render(
      <AIRouteModal
        isOpen={true}
        onClose={vi.fn()}
        projectName="Rekonstruksi Jalan Poros Lamongan"
        project={{
          ...baseProject,
          tahapan_list: [
            {
              id: 4,
              proyek_id: 77,
              nama_tahap: 'Pekerjaan Drainase & Box Culvert',
              progres_persen: 40,
              tanggal_rencana_mulai: offsetJakartaDateISO(-1),
              tanggal_rencana_selesai: offsetJakartaDateISO(10),
            },
          ],
        }}
      />
    );

    expect(screen.getByText(/Jalan dibuka, tidak ada penutupan/i)).toBeInTheDocument();
    expect(screen.queryByText('Penutupan Badan Jalan AKTIF')).not.toBeInTheDocument();
  });
});


