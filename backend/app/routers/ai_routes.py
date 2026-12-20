import logging
from datetime import datetime, timezone
from typing import List, Optional, Tuple
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import get_optional_current_user
from app.models.user import User, UserRole
from app.models.project import Proyek
from app.models.ai_route import RekomendasiRute, PrioritasRute
from app.schemas.route import RekomendasiRuteResponse, GenerateRuteRequest
from app.services.groq_service import generate_ai_alternative_routes

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/proyek", tags=["Rekomendasi Rute AI"])

def validate_ai_route(item: dict, allowed_streets: Optional[List[str]] = None) -> Tuple[bool, str]:
    """
    Validasi output AI rekomendasi rute sebelum disajikan ke publik:
    1. nama_rute tidak boleh kosong/placeholder minimalis (min 5 karakter)
    2. prioritas wajib salah satu dari enum ('utama', 'kedua', 'tambahan')
    3. estimasi_jarak_km dan estimasi_waktu_menit bernilai positif dalam batas wajar
    4. alasan_rekomendasi tidak boleh kosong/placeholder
    5. Jika allowed_streets tersedia: nama_rute wajib memuat nama jalan asli OpenStreetMap (anti-hallucination)
    """
    nama_rute = str(item.get("nama_rute", "")).strip()
    if not nama_rute or len(nama_rute) < 5:
        return False, "nama_rute terlalu pendek atau kosong (< 5 karakter)"

    invalid_placeholders = [
        "string", "...", "n/a", "unknown", "tidak ada", "nama rute",
        "nama jalan atau urutan simpang jalan", "jalur alternatif", "jalan alternatif"
    ]
    if nama_rute.lower() in invalid_placeholders:
        return False, f"nama_rute terindikasi placeholder: '{nama_rute}'"

    prioritas_str = str(item.get("prioritas", "")).strip().lower()
    if prioritas_str not in ["utama", "kedua", "tambahan"]:
        return False, f"prioritas '{prioritas_str}' bukan enum valid ('utama', 'kedua', 'tambahan')"

    try:
        jarak = float(item.get("estimasi_jarak_km", 0))
        if jarak <= 0 or jarak > 100.0:
            return False, f"estimasi_jarak_km tidak realistis: {jarak} km"
    except (ValueError, TypeError):
        return False, "estimasi_jarak_km bukan format numerik valid"

    try:
        waktu = int(item.get("estimasi_waktu_menit", 0))
        if waktu <= 0 or waktu > 300:
            return False, f"estimasi_waktu_menit tidak realistis: {waktu} menit"
    except (ValueError, TypeError):
        return False, "estimasi_waktu_menit bukan integer valid"

    alasan = str(item.get("alasan_rekomendasi", "")).strip()
    if not alasan or len(alasan) < 5 or alasan.lower() in invalid_placeholders:
        return False, "alasan_rekomendasi kosong atau berupa placeholder"

    # Validasi Grounding Geografis terhadap OpenStreetMap
    streets_to_check = allowed_streets or item.get("osm_streets_context")
    if streets_to_check and isinstance(streets_to_check, list) and len(streets_to_check) > 0:
        nama_lower = nama_rute.lower()
        matched = False
        import re
        for st in streets_to_check:
            st_clean = st.lower().strip()
            if len(st_clean) >= 4 and st_clean in nama_lower:
                matched = True
                break
            stripped_st = re.sub(r"^(jalan|jl\.|jl|gang|gg\.)\s+", "", st_clean).strip()
            if len(stripped_st) >= 4 and stripped_st in nama_lower:
                matched = True
                break

        if not matched:
            return False, f"nama_rute '{nama_rute}' tidak memuat jalan terverifikasi OpenStreetMap (indikasi halusinasi AI)"

    return True, "valid"

@router.post("/{id}/generate-rute", response_model=List[RekomendasiRuteResponse])
def generate_alternative_routes(
    id: int,
    req: GenerateRuteRequest = GenerateRuteRequest(),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user)
):
    """
    Menghasilkan rekomendasi rute alternatif penutupan jalan menggunakan Groq API dengan grounding data OpenStreetMap.
    Menyajikan rute terstruktur dalam 3 tingkat skala prioritas:
    - 'utama': Jalur pengalihan jalan besar untuk seluruh kendaraan
    - 'kedua': Jalur lingkar sekunder pengurai kepadatan
    - 'tambahan': Rute lingkungan khusus sepeda motor
    Dilengkapi validasi otomatis integritas keluaran AI (is_valid) dan grounding OSM.
    """
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    nama_wilayah = proyek.wilayah.nama_wilayah if proyek.wilayah else "Kota"
    
    # Deteksi apakah pemanggilan merupakan simulasi rute personal warga (custom origin/destination)
    is_personal_simulation = bool(
        req.origin_lat is not None or req.origin_lng is not None or
        req.dest_lat is not None or req.dest_lng is not None or
        req.origin_name or req.dest_name
    )

    # Hanya admin dinas / pimpinan instansi yang boleh menimpa cache rute resmi proyek
    if not is_personal_simulation:
        if not current_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Harap masuk sebagai aparatur/admin dinas untuk memperbarui rute resmi proyek."
            )
        if current_user.role not in (UserRole.admin_dinas, UserRole.pimpinan_instansi):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Hanya admin dinas atau pimpinan instansi yang dapat memperbarui rute resmi proyek."
            )
        db.query(RekomendasiRute).filter(RekomendasiRute.proyek_id == id).delete()
        db.commit()

    # Validasi koordinat jika dikirimkan oleh klien
    origin_coords = None
    if req.origin_lat is not None and req.origin_lng is not None:
        if not (-90.0 <= req.origin_lat <= 90.0 and -180.0 <= req.origin_lng <= 180.0):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Koordinat titik awal tidak valid.")
        origin_coords = (float(req.origin_lat), float(req.origin_lng))

    dest_coords = None
    if req.dest_lat is not None and req.dest_lng is not None:
        if not (-90.0 <= req.dest_lat <= 90.0 and -180.0 <= req.dest_lng <= 180.0):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Koordinat titik tujuan tidak valid.")
        dest_coords = (float(req.dest_lat), float(req.dest_lng))

    # Panggil layanan AI & routing engine
    ai_results = generate_ai_alternative_routes(
        nama_proyek=proyek.nama_proyek,
        kategori=proyek.kategori.value,
        nama_wilayah=nama_wilayah,
        latitude=float(proyek.latitude),
        longitude=float(proyek.longitude),
        catatan_penutupan=req.catatan_penutupan,
        origin_coords=origin_coords,
        dest_coords=dest_coords,
        origin_name=req.origin_name,
        dest_name=req.dest_name,
        jenis_kendaraan=req.jenis_kendaraan,
    )

    created_routes = []
    for idx, item in enumerate(ai_results):
        osm_streets = item.get("osm_streets_context")
        is_valid, validation_msg = validate_ai_route(item, allowed_streets=osm_streets)
        if not is_valid:
            logger.warning(f"Rute AI untuk proyek #{id} gagal validasi: {validation_msg} | payload: {item}")

        prioritas_str = item.get("prioritas", "utama").lower()
        if prioritas_str not in ["utama", "kedua", "tambahan"]:
            prioritas_str = "utama"

        if is_personal_simulation:
            # Simulasi rute personal warga: kembalikan objek respon tanpa menimpa atau menyimpan ke tabel master proyek
            res_obj = RekomendasiRuteResponse(
                id=idx + 1,
                proyek_id=id,
                nama_rute=item.get("nama_rute", "Jalur Alternatif Personal"),
                prioritas=PrioritasRute(prioritas_str),
                estimasi_jarak_km=Decimal(str(item.get("estimasi_jarak_km", 3.0))),
                estimasi_waktu_menit=int(item.get("estimasi_waktu_menit", 10)),
                alasan_rekomendasi=item.get("alasan_rekomendasi", ""),
                geografis_terverifikasi=bool(item.get("geografis_terverifikasi", False)),
                koordinat_rute=item.get("koordinat_rute", []),
                raw_response_ai=item,
                is_valid=is_valid,
                created_at=datetime.now(timezone.utc)
            )
            created_routes.append(res_obj)
        else:
            rute = RekomendasiRute(
                proyek_id=id,
                nama_rute=item.get("nama_rute", "Jalur Alternatif"),
                prioritas=PrioritasRute(prioritas_str),
                estimasi_jarak_km=Decimal(str(item.get("estimasi_jarak_km", 3.0))),
                estimasi_waktu_menit=int(item.get("estimasi_waktu_menit", 10)),
                alasan_rekomendasi=item.get("alasan_rekomendasi", ""),
                raw_response_ai=item,
                is_valid=is_valid
            )
            db.add(rute)
            created_routes.append(rute)

    if not is_personal_simulation:
        db.commit()
        for r in created_routes:
            db.refresh(r)

    return created_routes

@router.get("/{id}/rute-alternatif", response_model=List[RekomendasiRuteResponse])
def get_alternative_routes(id: int, db: Session = Depends(get_db)):
    """
    Mengambil daftar rute alternatif penutupan lalu lintas hasil analisis AI.
    Hanya mengembalikan rekomendasi yang telah lolos validasi integritas (is_valid == True).
    """
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    return db.query(RekomendasiRute).filter(
        RekomendasiRute.proyek_id == id,
        RekomendasiRute.is_valid == True
    ).order_by(RekomendasiRute.prioritas.asc()).all()
