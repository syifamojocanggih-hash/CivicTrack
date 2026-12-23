import json
import math
import re
from typing import Any, Dict, List, Literal, Optional, Tuple

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_optional_current_user
from app.models.project import Proyek
from app.models.user import User, UserRole

router = APIRouter(prefix="/api", tags=["Pencari Rute Lamongan"])

# Bounding box Kabupaten Lamongan & perbatasan sekitarnya (Gresik barat, Bojonegoro timur, Tuban selatan)
LAMONGAN_VIEWBOX = "112.00,-6.80,112.60,-7.45"


class GeoPoint(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    label: Optional[str] = None


class RouteSearchRequest(BaseModel):
    origin: GeoPoint
    destination: GeoPoint
    vehicle: Literal["jalan_kaki", "motor", "mobil"] = "motor"
    avoid_project_ids: List[int] = Field(default_factory=list)


class GeocodeCandidate(BaseModel):
    display_name: str
    short_name: str
    lat: float
    lng: float
    type: Optional[str] = None
    importance: float = 0.0


class GeocodeResponse(BaseModel):
    query: str
    is_ambiguous: bool
    results: List[GeocodeCandidate]
    message: Optional[str] = None


class ProjectImpactItem(BaseModel):
    id: int
    nama_proyek: str
    progres_persen: int
    status: str
    latitude: float
    longitude: float
    radius_dampak_meter: int
    is_seed: bool
    data_label: Literal["contoh", "nyata"]
    dampak: Literal["ditutup", "buka-tutup", "tidak terlewati"]
    jarak_terdekat_meter: Optional[int] = None


class RouteOptionItem(BaseModel):
    id: str
    title: str
    via_roads: List[str]
    distance_km: float
    duration_min: int
    coordinates: List[List[float]]  # [[lat, lng], ...]
    steps: List[Dict[str, Any]]
    is_recommended: bool
    avoids_selected_projects: bool
    impacted_projects: List[ProjectImpactItem]
    description: str


class RouteSearchResponse(BaseModel):
    origin: GeoPoint
    destination: GeoPoint
    vehicle: Literal["jalan_kaki", "motor", "mobil"]
    profile_source: str
    profile_note: Optional[str] = None
    ai_advice: Optional[str] = None
    routes: List[RouteOptionItem]
    projects: List[ProjectImpactItem]
    engine_status: Literal["ok", "partial"] = "ok"


class RouteIntentRequest(BaseModel):
    message: str = Field(..., min_length=2, max_length=500)


class RouteIntentResponse(BaseModel):
    origin_query: Optional[str] = None
    destination_query: Optional[str] = None
    vehicle: Optional[Literal["jalan_kaki", "motor", "mobil"]] = None
    avoid_project_ids: List[int] = Field(default_factory=list)
    needs_clarification: bool = False
    reply: str
    llm_used: bool = False


def _haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2.0) ** 2
    return r * 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def _point_to_segment_meters(
    plat: float, plng: float,
    alat: float, alng: float,
    blat: float, blng: float,
) -> float:
    """Jarak terdekat titik P ke segmen garis A-B dalam satuan meter (proyeksi lokal equirectangular)."""
    cos_lat = math.cos(math.radians(plat))
    mx = 111320.0 * cos_lat
    my = 110540.0

    ax, ay = (alng - plng) * mx, (alat - plat) * my
    bx, by = (blng - plng) * mx, (blat - plat) * my
    dx, dy = bx - ax, by - ay
    seg_len_sq = dx * dx + dy * dy
    if seg_len_sq <= 1e-9:
        return math.hypot(ax, ay)
    t = max(0.0, min(1.0, -(ax * dx + ay * dy) / seg_len_sq))
    cx, cy = ax + t * dx, ay + t * dy
    return math.hypot(cx, cy)


def _min_distance_to_polyline_meters(
    plat: float, plng: float, coords_latlng: List[List[float]]
) -> float:
    if not coords_latlng:
        return float("inf")
    if len(coords_latlng) == 1:
        return _haversine_meters(plat, plng, coords_latlng[0][0], coords_latlng[0][1])
    best = float("inf")
    for i in range(len(coords_latlng) - 1):
        a = coords_latlng[i]
        b = coords_latlng[i + 1]
        d = _point_to_segment_meters(plat, plng, a[0], a[1], b[0], b[1])
        if d < best:
            best = d
    return best


def _extract_major_roads(legs: List[Dict[str, Any]], max_roads: int = 3) -> List[str]:
    """Ambil nama jalan nyata langsung dari OSRM steps tanpa karangan AI."""
    road_dist: Dict[str, float] = {}
    order: List[str] = []
    for leg in legs:
        for step in leg.get("steps", []) or []:
            name = str(step.get("name") or "").strip()
            if not name or name.lower() in {"-", "unknown", "tanpa nama"}:
                continue
            dist = float(step.get("distance") or 0.0)
            if name not in road_dist:
                road_dist[name] = 0.0
                order.append(name)
            road_dist[name] += dist
    if not road_dist:
        return []
    ranked = sorted(order, key=lambda n: road_dist[n], reverse=True)
    return ranked[:max_roads]


def _extract_steps(legs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    result: List[Dict[str, Any]] = []
    for leg in legs:
        for step in leg.get("steps", []) or []:
            maneuver = step.get("maneuver") or {}
            name = str(step.get("name") or "").strip()
            dist_m = float(step.get("distance") or 0.0)
            dur_s = float(step.get("duration") or 0.0)
            if dist_m < 10 and not name:
                continue
            result.append({
                "instruction_type": maneuver.get("type") or "continue",
                "modifier": maneuver.get("modifier"),
                "road_name": name or "Ruas jalan penghubung",
                "distance_m": round(dist_m),
                "duration_s": round(dur_s),
            })
    return result


def _classify_project_impact(
    project: Proyek, min_dist_m: float, radius_m: int
) -> Literal["ditutup", "buka-tutup", "tidak terlewati"]:
    status_raw = str(getattr(project.status, "value", project.status) or "").lower()
    if status_raw in {"selesai", "completed", "dibatalkan", "rencana", "planned"}:
        return "tidak terlewati"
    if min_dist_m > radius_m:
        return "tidak terlewati"
    nama_lower = (project.nama_proyek or "").lower()
    if "flyover" in nama_lower or "jembatan" in nama_lower or (project.kategori and str(getattr(project.kategori, "value", project.kategori)) == "jalan" and (project.progres_persen or 0) >= 60):
        return "buka-tutup"
    if "penutupan" in (project.deskripsi or "").lower() or "ditutup" in (project.deskripsi or "").lower():
        return "ditutup"
    return "buka-tutup"


def _resolve_osrm_profile(vehicle: Literal["jalan_kaki", "motor", "mobil"]) -> Tuple[str, str, str, Optional[str]]:
    """
    Mengembalikan (base_url, profile_path, profile_source, profile_note).
    Server demo OSRM publik hanya menyediakan jaringan mobil; untuk jalan kaki & motor
    estimasi waktu disesuaikan secara realistis terhadap jarak.
    """
    if vehicle == "jalan_kaki":
        return (
            settings.OSRM_CAR_URL.strip().rstrip("/"),
            "foot",
            "osrm_demo_foot_estimated",
            "Estimasi waktu jalan kaki dihitung menggunakan kecepatan rata-rata ~4,5 km/jam di atas jalur peta OSRM demo.",
        )
    if vehicle == "motor":
        if settings.OSRM_MOTOR_URL.strip():
            return settings.OSRM_MOTOR_URL.strip().rstrip("/"), "driving", "osrm_motor_custom", None
        return (
            settings.OSRM_CAR_URL.strip().rstrip("/"),
            "driving",
            "osrm_demo_car_fallback",
            "Profil motor saat ini memakai jaringan mobil OSRM demo (server khusus motor belum dikonfigurasi di .env). Estimasi waktu disesuaikan untuk roda dua; akses gang kecil bisa berbeda.",
        )
    return (
        settings.OSRM_CAR_URL.strip().rstrip("/"),
        "driving",
        "osrm_driving",
        None,
    )


def _estimate_duration_min(
    vehicle: Literal["jalan_kaki", "motor", "mobil"],
    dist_km: float,
    osrm_duration_s: float,
    profile_source: str,
) -> int:
    if vehicle == "jalan_kaki":
        # Kecepatan jalan kaki rata-rata 4.5 km/jam (bukan kecepatan mobil dari OSRM demo)
        return max(1, round((dist_km / 4.5) * 60.0))
    osrm_min = osrm_duration_s / 60.0
    if vehicle == "motor" and profile_source == "osrm_demo_car_fallback":
        # Motor di jalan raya Lamongan (rata-rata ~42 km/jam dengan hambatan lampu merah/persimpangan)
        return max(1, round(max(osrm_min * 1.35, (dist_km / 42.0) * 60.0)))
    # Mobil di jalan raya/kota Lamongan (rata-rata ~35 km/jam; OSRM demo terlalu optimistis ~60-80 km/jam tanpa macet)
    return max(1, round(max(osrm_min * 1.65, (dist_km / 35.0) * 60.0)))


async def _generate_grounded_ai_advice(
    origin_label: str,
    dest_label: str,
    vehicle: str,
    routes: List[RouteOptionItem],
    projects: List[ProjectImpactItem],
) -> Optional[str]:
    """
    Membuat ringkasan & saran perjalanan praktis dari Groq LLM (RAG/grounded prompting).
    Angka jarak, waktu, dan nama jalan WAJIB berasal dari OSRM — LLM hanya memberi saran kontekstual.
    """
    api_key = (settings.GROQ_API_KEY or "").strip()
    if not api_key or not routes:
        return None

    route_summary = "\n".join(
        f"- {r.title}: {r.distance_km:.1f} km, {r.duration_min} menit ({r.description})"
        for r in routes
    )
    proj_summary = (
        "\n".join(
            f"- {p.nama_proyek}: progres {p.progres_persen}%, dampak={p.dampak}"
            for p in projects
        )
        or "Tidak ada proyek aktif yang beririsan dengan rute."
    )
    vehicle_label = "jalan kaki" if vehicle == "jalan_kaki" else vehicle

    prompt = (
        f"Pengguna akan bepergian dengan {vehicle_label} dari '{origin_label}' ke '{dest_label}' di Kabupaten Lamongan.\n"
        f"Data rute asli dari OSRM:\n{route_summary}\n\n"
        f"Data proyek aktif terkait:\n{proj_summary}\n\n"
        "Berikan saran perjalanan praktis maksimal 2-3 kalimat dalam bahasa Indonesia yang ramah dan jelas. "
        "Aturan ketat: JANGAN mengarang nama jalan, jarak, atau waktu baru. Gunakan hanya fakta di atas. "
        "Jangan gunakan kata 'resmi' atau 'terverifikasi'."
    )

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.GROQ_MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": "Anda asisten navigasi lalu lintas Kabupaten Lamongan yang ringkas, jujur, dan hanya merujuk fakta yang diberikan.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.2,
                    "max_tokens": 180,
                },
            )
            if resp.status_code != 200:
                return None
            data = resp.json()
            text = (
                ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
            ).strip()
            return text or None
    except Exception:
        return None


def _deduplicate_routes(raw_routes: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Saring rute yang duplikat (beda jarak < 50 m & beda jalan utama sama)."""
    unique: List[Dict[str, Any]] = []
    seen_sigs: List[Tuple[Tuple[str, ...], float]] = []
    for r in raw_routes:
        roads = tuple(sorted(_extract_major_roads(r.get("legs", []), max_roads=3)))
        dist = float(r.get("distance") or 0.0)
        is_dup = False
        for prev_roads, prev_dist in seen_sigs:
            if roads and prev_roads and roads == prev_roads and abs(dist - prev_dist) < 120.0:
                is_dup = True
                break
            if not roads and abs(dist - prev_dist) < 50.0:
                is_dup = True
                break
        if not is_dup:
            seen_sigs.append((roads, dist))
            unique.append(r)
    return unique


def _build_factual_description(
    route_dist_km: float,
    route_dur_min: int,
    shortest_dist_km: float,
    fastest_dur_min: int,
    impacted_avoided: List[ProjectImpactItem],
    is_recommended: bool,
) -> str:
    """Bangun deskripsi faktual yang selalu cocok dengan angka jarak & waktu sebenarnya."""
    parts: List[str] = []
    if is_recommended:
        parts.append("Disarankan.")

    if impacted_avoided:
        statuses = sorted({p.dampak for p in impacted_avoided})
        parts.append(f"Melewati area proyek ({', '.join(statuses)}).")
    else:
        parts.append("Menghindari area proyek.")

    diff_km = round(route_dist_km - shortest_dist_km, 1)
    diff_min = route_dur_min - fastest_dur_min
    if diff_km > 0.1:
        parts.append(f"Lebih jauh {diff_km:.1f} km dari rute terpendek.")
    elif abs(diff_km) <= 0.1 and route_dist_km > 0:
        parts.append("Jarak terpendek.")

    if diff_min > 1:
        parts.append(f"Estimasi {diff_min} menit lebih lama.")
    elif diff_min == 0 and route_dur_min > 0:
        parts.append("Estimasi waktu tercepat.")

    return " ".join(parts)


@router.get("/projects", response_model=List[ProjectImpactItem])
def list_route_projects(db: Session = Depends(get_db)):
    """Daftar proyek di database beserta status, progres, dan geometri untuk pengecekan rute."""
    rows = db.query(Proyek).order_by(Proyek.id.asc()).all()
    items: List[ProjectImpactItem] = []
    for p in rows:
        if p.latitude is None or p.longitude is None:
            continue
        status_str = str(getattr(p.status, "value", p.status) or "berjalan")
        is_seed = bool(getattr(p, "is_seed", False))
        radius_m = int(p.radius_dampak_meter or 250)
        dampak: Literal["ditutup", "buka-tutup", "tidak terlewati"] = (
            "buka-tutup" if status_str.lower() in {"berjalan", "in_progress", "ongoing"} else "tidak terlewati"
        )
        items.append(
            ProjectImpactItem(
                id=p.id,
                nama_proyek=p.nama_proyek,
                progres_persen=int(p.progres_persen or 0),
                status=status_str,
                latitude=float(p.latitude),
                longitude=float(p.longitude),
                radius_dampak_meter=radius_m,
                is_seed=is_seed,
                data_label="contoh" if is_seed else "nyata",
                dampak=dampak,
                jarak_terdekat_meter=None,
            )
        )
    return items


@router.get("/geocode", response_model=GeocodeResponse)
async def geocode_lamongan(q: str = Query(..., min_length=2, max_length=150)):
    """Cari koordinat lokasi di Kabupaten Lamongan dan sekitarnya melalui Nominatim."""
    query_clean = q.strip()
    if len(query_clean) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kata kunci lokasi minimal 2 karakter.",
        )

    # Fokuskan pencarian ke Kabupaten Lamongan agar lokasi di kabupaten tetangga (Bojonegoro/Tuban/Gresik) tidak ikut muncul
    search_q = query_clean if "lamongan" in query_clean.lower() else f"{query_clean}, Lamongan"
    url = f"{settings.NOMINATIM_URL.rstrip('/')}/search"
    params = {
        "q": search_q,
        "format": "jsonv2",
        "countrycodes": "id",
        "viewbox": LAMONGAN_VIEWBOX,
        "bounded": "1",
        "limit": "10",
        "addressdetails": "1",
    }
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}

    try:
        async with httpx.AsyncClient(timeout=settings.ROUTE_TIMEOUT_SEC) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Layanan geocoding mengembalikan status HTTP {resp.status_code}.",
                )
            data = resp.json()
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Pencarian lokasi melebihi batas waktu. Silakan coba lagi.",
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gagal menghubungi layanan geocoding: {exc}",
        )

    def _is_in_lamongan(item: Dict[str, Any], display_name: str) -> bool:
        addr = item.get("address") or {}
        fields = [
            addr.get("county"),
            addr.get("city"),
            addr.get("state_district"),
            addr.get("municipality"),
            addr.get("regency"),
            display_name,
        ]
        return any("lamongan" in str(v).lower() for v in fields if v)

    raw_items: List[Tuple[bool, GeocodeCandidate]] = []
    for item in data if isinstance(data, list) else []:
        try:
            lat = float(item["lat"])
            lng = float(item["lon"])
        except (KeyError, ValueError, TypeError):
            continue
        display_name = str(item.get("display_name") or query_clean)
        short_name = str(item.get("name") or display_name.split(",")[0]).strip()
        raw_items.append((
            _is_in_lamongan(item, display_name),
            GeocodeCandidate(
                display_name=display_name,
                short_name=short_name,
                lat=lat,
                lng=lng,
                type=item.get("type"),
                importance=float(item.get("importance") or 0.0),
            ),
        ))

    # Jika ada hasil di Lamongan, buang semua hasil kabupaten tetangga (Bojonegoro/Tuban/Gresik)
    lamongan_only = [cand for in_lmg, cand in raw_items if in_lmg]
    filtered = lamongan_only if lamongan_only else [cand for _, cand in raw_items]

    # Urutkan dari yang paling relevan & deduplikasi titik kembar (< 500 m dengan nama sama)
    filtered.sort(key=lambda c: (c.importance, len(c.display_name)), reverse=True)
    candidates: List[GeocodeCandidate] = []
    for cand in filtered:
        is_dup = any(
            cand.short_name.lower() == prev.short_name.lower()
            and _haversine_meters(cand.lat, cand.lng, prev.lat, prev.lng) < 500.0
            for prev in candidates
        )
        if not is_dup:
            candidates.append(cand)
        if len(candidates) >= 6:
            break

    if not candidates:
        return GeocodeResponse(
            query=query_clean,
            is_ambiguous=False,
            results=[],
            message="Lokasi tidak ditemukan di area Lamongan dan sekitarnya. Coba tambahkan nama kecamatan atau desa.",
        )

    is_ambiguous = len(candidates) > 1
    return GeocodeResponse(
        query=query_clean,
        is_ambiguous=is_ambiguous,
        results=candidates,
        message=(
            f"Ditemukan {len(candidates)} kemungkinan titik lokasi. Pilih titik yang paling sesuai."
            if is_ambiguous
            else None
        ),
    )


@router.post("/routes", response_model=RouteSearchResponse)
async def search_routes(
    payload: RouteSearchRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Hitung rute nyata dari titik asal ke tujuan menggunakan OSRM dan periksa
    apakah rute memotong area proyek di database.
    Titik asal & tujuan TIDAK PERNAH digantikan oleh proyek yang dipilih untuk dihindari.
    """
    if current_user and current_user.role in (UserRole.admin_dinas, UserRole.pimpinan_instansi):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Fitur pencarian rute tidak tersedia untuk akun pemerintah/admin dinas.",
        )
    origin = payload.origin
    destination = payload.destination
    if _haversine_meters(origin.lat, origin.lng, destination.lat, destination.lng) < 50.0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Titik asal dan tujuan terlalu dekat atau sama. Pilih dua lokasi yang berbeda.",
        )

    base_url, profile_path, profile_source, profile_note = _resolve_osrm_profile(payload.vehicle)
    coords_param = f"{origin.lng},{origin.lat};{destination.lng},{destination.lat}"
    url = f"{base_url}/route/v1/{profile_path}/{coords_param}"
    params = {
        "alternatives": "true",
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
    }

    try:
        async with httpx.AsyncClient(timeout=settings.ROUTE_TIMEOUT_SEC) as client:
            resp = await client.get(url, params=params)
            if resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Mesin rute OSRM mengembalikan status HTTP {resp.status_code}.",
                )
            data = resp.json()
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Permintaan ke mesin rute OSRM melebihi batas waktu. Coba beberapa saat lagi.",
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gagal menghubungi mesin rute OSRM: {exc}",
        )

    raw_routes = data.get("routes") if isinstance(data, dict) else None
    if not raw_routes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tidak ditemukan jalur jalan raya yang menghubungkan titik asal dan tujuan tersebut.",
        )

    unique_raw = _deduplicate_routes(raw_routes)
    db_projects = db.query(Proyek).order_by(Proyek.id.asc()).all()
    avoid_set = set(payload.avoid_project_ids or [])

    # Pre-build parsed routes
    parsed: List[Dict[str, Any]] = []
    for idx, r in enumerate(unique_raw):
        geom_coords = (r.get("geometry") or {}).get("coordinates") or []
        coords_latlng = [[float(c[1]), float(c[0])] for c in geom_coords if len(c) >= 2]
        dist_km = round(float(r.get("distance") or 0.0) / 1000.0, 2)
        dur_min = _estimate_duration_min(
            vehicle=payload.vehicle,
            dist_km=dist_km,
            osrm_duration_s=float(r.get("duration") or 0.0),
            profile_source=profile_source,
        )
        legs = r.get("legs") or []
        roads = _extract_major_roads(legs, max_roads=2)
        steps = _extract_steps(legs)

        impacted: List[ProjectImpactItem] = []
        avoids_selected = True
        for p in db_projects:
            if p.latitude is None or p.longitude is None:
                continue
            radius_m = int(p.radius_dampak_meter or 250)
            min_dist_m = _min_distance_to_polyline_meters(float(p.latitude), float(p.longitude), coords_latlng)
            dampak = _classify_project_impact(p, min_dist_m, radius_m)
            if dampak != "tidak terlewati":
                is_seed = bool(getattr(p, "is_seed", False))
                impacted.append(
                    ProjectImpactItem(
                        id=p.id,
                        nama_proyek=p.nama_proyek,
                        progres_persen=int(p.progres_persen or 0),
                        status=str(getattr(p.status, "value", p.status) or "berjalan"),
                        latitude=float(p.latitude),
                        longitude=float(p.longitude),
                        radius_dampak_meter=radius_m,
                        is_seed=is_seed,
                        data_label="contoh" if is_seed else "nyata",
                        dampak=dampak,
                        jarak_terdekat_meter=round(min_dist_m),
                    )
                )
                if p.id in avoid_set:
                    avoids_selected = False

        parsed.append({
            "id": f"route-{idx + 1}",
            "roads": roads,
            "dist_km": dist_km,
            "dur_min": dur_min,
            "coordinates": coords_latlng,
            "steps": steps,
            "impacted": impacted,
            "avoids_selected": avoids_selected,
        })

    # Urutkan: utamakan rute yang menghindari proyek pilihan, lalu durasi tercepat
    parsed.sort(key=lambda item: (0 if item["avoids_selected"] else 1, item["dur_min"], item["dist_km"]))

    shortest_dist_km = min(item["dist_km"] for item in parsed)
    fastest_dur_min = min(item["dur_min"] for item in parsed)

    options: List[RouteOptionItem] = []
    for idx, item in enumerate(parsed):
        is_rec = idx == 0
        via_label = " – ".join(item["roads"]) if item["roads"] else "Jalur jalan utama"
        title = f"Lewat {via_label}"
        desc = _build_factual_description(
            route_dist_km=item["dist_km"],
            route_dur_min=item["dur_min"],
            shortest_dist_km=shortest_dist_km,
            fastest_dur_min=fastest_dur_min,
            impacted_avoided=[p for p in item["impacted"] if p.id in avoid_set] if avoid_set else item["impacted"],
            is_recommended=is_rec,
        )
        options.append(
            RouteOptionItem(
                id=item["id"],
                title=title,
                via_roads=item["roads"],
                distance_km=item["dist_km"],
                duration_min=item["dur_min"],
                coordinates=item["coordinates"],
                steps=item["steps"],
                is_recommended=is_rec,
                avoids_selected_projects=item["avoids_selected"],
                impacted_projects=item["impacted"],
                description=desc,
            )
        )

    # Ringkasan semua proyek yang relevan untuk kotak peringatan dampak
    all_impacted_map: Dict[int, ProjectImpactItem] = {}
    for opt in options:
        for ip in opt.impacted_projects:
            if ip.id not in all_impacted_map:
                all_impacted_map[ip.id] = ip
    # Pastikan proyek yang diminta dihindari selalu muncul (status: tidak terlewati jika tak beririsan)
    for p in db_projects:
        if p.id in avoid_set and p.id not in all_impacted_map and p.latitude is not None and p.longitude is not None:
            is_seed = bool(getattr(p, "is_seed", False))
            all_impacted_map[p.id] = ProjectImpactItem(
                id=p.id,
                nama_proyek=p.nama_proyek,
                progres_persen=int(p.progres_persen or 0),
                status=str(getattr(p.status, "value", p.status) or "berjalan"),
                latitude=float(p.latitude),
                longitude=float(p.longitude),
                radius_dampak_meter=int(p.radius_dampak_meter or 250),
                is_seed=is_seed,
                data_label="contoh" if is_seed else "nyata",
                dampak="tidak terlewati",
                jarak_terdekat_meter=None,
            )

    ai_advice = await _generate_grounded_ai_advice(
        origin_label=origin.label or f"{origin.lat:.4f}, {origin.lng:.4f}",
        dest_label=destination.label or f"{destination.lat:.4f}, {destination.lng:.4f}",
        vehicle=payload.vehicle,
        routes=options,
        projects=list(all_impacted_map.values()),
    )

    return RouteSearchResponse(
        origin=origin,
        destination=destination,
        vehicle=payload.vehicle,
        profile_source=profile_source,
        profile_note=profile_note,
        ai_advice=ai_advice,
        routes=options,
        projects=list(all_impacted_map.values()),
        engine_status="ok",
    )


def _extract_json_object(raw_text: str) -> Optional[Dict[str, Any]]:
    text = (raw_text or "").strip()
    if not text:
        return None
    # Strip markdown code fences if present
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if not match:
            return None
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None


@router.post("/routes/parse-intent", response_model=RouteIntentResponse)
async def parse_route_intent(
    payload: RouteIntentRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Memahami pesan bahasa alami pengguna (mis. 'mau ke Turi dari Deket naik motor')
    menjadi struktur asal, tujuan, moda kendaraan, dan ID proyek yang ingin dihindari
    menggunakan Groq LLM + konteks daftar proyek aktif (RAG ringan, tanpa training ulang).
    """
    if current_user and current_user.role in (UserRole.admin_dinas, UserRole.pimpinan_instansi):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Fitur pencarian rute tidak tersedia untuk akun pemerintah/admin dinas.",
        )
    message = payload.message.strip()
    api_key = (settings.GROQ_API_KEY or "").strip()
    if not api_key:
        return RouteIntentResponse(
            needs_clarification=True,
            reply="Layanan AI sedang tidak dikonfigurasi. Silakan isi kolom Dari dan Ke secara langsung di atas.",
            llm_used=False,
        )

    active_projects = (
        db.query(Proyek)
        .filter(Proyek.latitude.isnot(None), Proyek.longitude.isnot(None))
        .order_by(Proyek.id.asc())
        .limit(40)
        .all()
    )
    proj_context = "\n".join(
        f"- id={p.id}: {p.nama_proyek} (status={getattr(p.status, 'value', p.status)}, progres={p.progres_persen or 0}%)"
        for p in active_projects
    ) or "- (tidak ada proyek aktif)"

    system_prompt = (
        "Anda adalah asisten ekstraksi niat perjalanan untuk Kabupaten Lamongan, Jawa Timur. "
        "Tugas Anda HANYA memahami obrolan pengguna menjadi objek JSON murni tanpa teks tambahan. "
        "Format JSON wajib:\n"
        "{\n"
        '  "origin_query": string atau null,\n'
        '  "destination_query": string atau null,\n'
        '  "vehicle": "jalan_kaki" | "motor" | "mobil" | null,\n'
        '  "avoid_project_ids": [integer ID dari daftar proyek],\n'
        '  "needs_clarification": boolean,\n'
        '  "reply": string (1 kalimat singkat bahasa Indonesia)\n'
        "}\n"
        "Aturan ketat:\n"
        "- Jangan mengarang jarak, waktu tempuh, atau nama jalan rute.\n"
        "- Kata setelah 'dari' / 'berangkat dari' / 'asal', atau lokasi SEBELUM kata 'ke'/'menuju', adalah origin_query.\n"
        "- Kata setelah 'ke' / 'menuju' / 'tujuan' adalah destination_query.\n"
        "- PENTING KHUSUS LAMONGAN: kata 'deket' / 'Deket' adalah nama KECAMATAN DEKET di Kabupaten Lamongan (BUKAN kata sifat 'dekat'). Contoh: 'deket ke mantup' => origin_query='Deket', destination_query='Mantup'.\n"
        "- NORMALISASI LOKASI UNTUK PENCARIAN PETA (Nominatim): buang kata deskriptif seperti 'perbatasan ...', 'dekat ...', 'sekitar ...', 'daerah ...', 'arah ...', 'ujung timur/barat/utara/selatan'. "
        "Contoh: 'deket perbatasan gresik' => 'Deket', 'babat perbatasan bojonegoro' => 'Babat', 'daerah sekitar turi' => 'Turi'. "
        "Jika Anda tahu nama desa/titik spesifik di Lamongan yang berada di perbatasan tersebut (mis. dekat perbatasan Gresik di sisi Deket/Glagah), tetap gunakan nama kecamatan/desa resmi yang ringkas agar ditemukan di peta, bukan kalimat deskriptif.\n"
        "- Contoh urutan terbalik: 'mau ke Turi dari Modo' => origin_query='Modo', destination_query='Turi'.\n"
        "- Jika origin_query dan destination_query SUDAH keduanya ada, set needs_clarification=false dan JANGAN bertanya preferensi kendaraan/hal lain. Cukup tulis reply dengan urutan jelas: 'Baik, saya carikan rute dari <origin> ke <destination>.'\n"
        "- Jika hanya salah satu yang ada, isi yang diketahui saja dan set needs_clarification=true.\n"
        "- Hanya masukkan avoid_project_ids jika pengguna memang menyebut/meminta menghindari proyek yang cocok dengan daftar.\n"
        "- Jika pesan tidak jelas atau bukan soal rute, set needs_clarification=true dan tanyakan asal serta tujuan dengan ramah."
    )

    user_prompt = (
        f"Daftar proyek di database:\n{proj_context}\n\n"
        f"Pesan pengguna: \"{message}\"\n"
        "Kembalikan JSON saja."
    )

    valid_ids = {p.id for p in active_projects}

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.GROQ_MODEL,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": 0.1,
                    "max_tokens": 260,
                },
            )
            if resp.status_code != 200:
                return RouteIntentResponse(
                    needs_clarification=True,
                    reply="Asisten AI belum bisa memproses pesan saat ini. Silakan isi kolom Dari dan Ke langsung.",
                    llm_used=False,
                )
            data = resp.json()
            raw_content = (
                ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
            )
    except Exception:
        return RouteIntentResponse(
            needs_clarification=True,
            reply="Koneksi ke asisten AI sedang terganggu. Silakan isi kolom Dari dan Ke secara langsung.",
            llm_used=False,
        )

    parsed = _extract_json_object(raw_content)
    if not parsed:
        return RouteIntentResponse(
            needs_clarification=True,
            reply="Maaf, saya belum menangkap titik asal dan tujuannya. Contoh: \"Dari Deket ke Turi naik motor\".",
            llm_used=True,
        )

    def _normalize_place_phrase(raw: Optional[str]) -> Optional[str]:
        if not raw:
            return None
        s = str(raw).strip()
        s = re.sub(r"^(?:daerah|sekitar|dekat|area|wilayah|arah)\s+", "", s, flags=re.IGNORECASE)
        s = re.sub(r"^(?:daerah|sekitar|dekat|area|wilayah|arah)\s+", "", s, flags=re.IGNORECASE)
        s = re.sub(
            r"\s*,?\s*\b(?:perbatasan|dekat|sekitar|arah|ujung\s+(?:timur|barat|utara|selatan))\b.*$",
            "",
            s,
            flags=re.IGNORECASE,
        )
        s = re.sub(r"[,.;:\s]+$", "", s).strip()
        return s or str(raw).strip()

    origin_q = _normalize_place_phrase(parsed.get("origin_query")) if parsed.get("origin_query") else None
    dest_q = _normalize_place_phrase(parsed.get("destination_query")) if parsed.get("destination_query") else None

    # Pengaman pola "<asal> ke <tujuan>" (mis. "deket ke mantup" saat LLM salah mengira "deket" = "dekat")
    if (not origin_q or not dest_q) and message:
        simple_match = re.match(
            r"^\s*(?:dari\s+)?([A-Za-z][A-Za-z0-9\s\-]{1,40}?)\s+(?:mau\s+)?(?:ke|menuju)\s+([A-Za-z][A-Za-z0-9\s\-]{1,40}?)(?:\s+(?:naik|pakai|dengan|menggunakan)\s+(?:jalan\s+kaki|motor|mobil).*)?$",
            message,
            flags=re.IGNORECASE,
        )
        if simple_match:
            if not origin_q:
                origin_q = _normalize_place_phrase(simple_match.group(1))
            if not dest_q:
                dest_q = _normalize_place_phrase(simple_match.group(2))
    raw_vehicle = str(parsed.get("vehicle") or "").strip().lower()
    vehicle: Optional[Literal["jalan_kaki", "motor", "mobil"]] = (
        raw_vehicle if raw_vehicle in {"jalan_kaki", "motor", "mobil"} else None  # type: ignore[assignment]
    )
    raw_avoid = parsed.get("avoid_project_ids")
    avoid_ids: List[int] = []
    if isinstance(raw_avoid, list):
        for item in raw_avoid:
            try:
                pid = int(item)
                if pid in valid_ids and pid not in avoid_ids:
                    avoid_ids.append(pid)
            except (TypeError, ValueError):
                continue

    # Jika asal & tujuan sudah sama-sama tertangkap, jangan blokir pencarian rute
    # hanya karena pengguna belum menyebut jenis kendaraan (pakai default UI).
    needs_clar = not origin_q or not dest_q
    vehicle_label = (
        "jalan kaki" if vehicle == "jalan_kaki" else vehicle
    )
    if not needs_clar:
        if vehicle_label:
            reply = f"Baik, saya carikan rute {vehicle_label} dari {origin_q} ke {dest_q}."
        else:
            reply = f"Baik, saya carikan rute dari {origin_q} ke {dest_q}."
    else:
        reply = str(parsed.get("reply") or "").strip()
        if not reply:
            if dest_q:
                reply = f"Tujuan ke {dest_q} sudah saya catat. Mau berangkat dari mana?"
            elif origin_q:
                reply = f"Titik asal dari {origin_q} sudah saya catat. Mau menuju ke mana?"
            else:
                reply = "Boleh sebutkan lokasi asal dan tujuan Anda di area Lamongan?"

    return RouteIntentResponse(
        origin_query=origin_q,
        destination_query=dest_q,
        vehicle=vehicle,
        avoid_project_ids=avoid_ids,
        needs_clarification=needs_clar,
        reply=reply,
        llm_used=True,
    )
