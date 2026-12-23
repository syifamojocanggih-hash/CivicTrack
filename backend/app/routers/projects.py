import logging
import secrets
import time
from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List, Optional
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status, BackgroundTasks
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, or_
from app.core.database import get_db
from app.core.dependencies import get_current_user, get_optional_current_user, require_roles, ensure_dinas_ownership
from app.core.limiter import limiter, get_user_or_ip_key
from app.core.security import get_password_hash, verify_password
from app.models.user import User, UserRole, WilayahAdministratif, WilayahLevel, Dinas
from app.models.project import Proyek, TahapanProgres, ProyekKategori, ProyekStatus, RiwayatRevisiJadwal, EskalasiKontraktor, StatusEskalasi
from app.models.report import RatingKepuasan, LaporanMasyarakat, LaporanKategori
from app.schemas.project import (
    ProyekCreate, ProyekUpdate, ProyekResponse, ProyekListItem, PaginatedProyekResponse,
    TahapanCreate, TahapanResponse, TahapanJadwalUpdate, RiwayatRevisiJadwalResponse,
    EskalasiPublicSummary, ProjectVerifyAccessRequest, ProjectVerifyAccessResponse
)
from app.services.delay_service import evaluate_project_delay
from app.services.road_work_service import evaluate_project_road_work
from app.services.notification_service import notify_project_subscribers, send_project_update_notifications
from app.core.spatial import validate_coordinates_in_wilayah

logger = logging.getLogger(__name__)

# Peta singkatan 3 huruf konsisten untuk 27 kecamatan di Kabupaten Lamongan
KECAMATAN_CODE_MAP = {
    2: "SKR",   # Sukorame
    3: "BLK",   # Bluluk
    4: "MDO",   # Modo
    5: "NGB",   # Ngimbang
    6: "BBT",   # Babat
    7: "KDP",   # Kedungpring
    8: "BRD",   # Brondong
    9: "LRN",   # Laren
    10: "SKN",  # Sekaran
    11: "MDR",  # Maduran
    12: "SMB",  # Sambeng
    13: "SGO",  # Sugio
    14: "PCK",  # Pucuk
    15: "PCR",  # Paciran
    16: "SLK",  # Solokuro
    17: "MTP",  # Mantup
    18: "SKD",  # Sukodadi
    19: "KGN",  # Karanggeneng
    20: "KBH",  # Kembangbahu
    21: "KTG",  # Kalitengah
    22: "TUR",  # Turi
    23: "LMG",  # Lamongan Kota
    24: "TKG",  # Tikung
    25: "KBN",  # Karangbinangun
    26: "DKT",  # Deket
    27: "GLG",  # Glagah
    28: "SRJ",  # Sarirejo
}

def abbreviate_desa_name(desa_name: str) -> str:
    cleaned = desa_name.replace("Kelurahan", "").replace("Desa", "").strip().upper()
    consonants = "".join([c for c in cleaned if c in "BCDFGHJKLMNPQRSTVWXYZ"])
    if len(consonants) >= 3:
        return consonants[:3]
    letters = "".join([c for c in cleaned if c.isalpha()])
    return (letters + "XXX")[:3]

def generate_project_code(db: Session, wilayah_id: int, desa_id: Optional[int] = None) -> str:
    kec_code = KECAMATAN_CODE_MAP.get(wilayah_id, "LMG")
    prefix = kec_code
    if desa_id:
        desa = db.query(WilayahAdministratif).filter(WilayahAdministratif.id == desa_id).first()
        if desa:
            desa_code = abbreviate_desa_name(desa.nama_wilayah)
            prefix = f"{kec_code}-{desa_code}"

    # Cari nomor urut berikutnya berdasarkan prefix
    existing_count = db.query(Proyek).filter(Proyek.kode_proyek.like(f"{prefix}-%")).count()
    candidate_num = existing_count + 1
    candidate_code = f"{prefix}-{candidate_num:03d}"

    while db.query(Proyek).filter(Proyek.kode_proyek == candidate_code).first():
        candidate_num += 1
        candidate_code = f"{prefix}-{candidate_num:03d}"

    return candidate_code

def generate_default_access_code() -> str:
    """Menghasilkan kode akses acak minimal 8 karakter (entropi CSPRNG)."""
    return f"PJ-{secrets.token_hex(4).upper()}"

def verify_access_code(plain_code: str, stored_code: Optional[str]) -> bool:
    """Memverifikasi kode akses baik yang sudah di-hash bcrypt maupun legacy plaintext dengan constant-time compare."""
    if not stored_code:
        return False
    stored = stored_code.strip()
    if stored.startswith(("$2a$", "$2b$", "$2y$")):
        return verify_password(plain_code, stored)
    return secrets.compare_digest(stored, plain_code)

# Pelacak lockout sementara per kombinasi (user/IP + kode_proyek): 5 gagal -> kunci 15 menit
VERIFY_ACCESS_MAX_FAILURES = 5
VERIFY_ACCESS_LOCKOUT_SECONDS = 15 * 60
_verify_access_failures: Dict[str, List[float]] = {}
_verify_access_lockouts: Dict[str, float] = {}

def reset_verify_access_lockouts():
    _verify_access_failures.clear()
    _verify_access_lockouts.clear()

router = APIRouter(prefix="/proyek", tags=["Proyek Pembangunan"])

def _extract_end_date_token(raw_range: Optional[str]) -> Optional[str]:
    if not raw_range:
        return None
    part = str(raw_range).split(" s/d ")[-1].strip()
    if not part or part == "-":
        return None
    return part[:10] if len(part) >= 10 else part


def _extract_target_revision_dates(revisions: list, estimasi_selesai) -> tuple[Optional[str], Optional[str]]:
    if not revisions:
        return None, None
    ordered = sorted(revisions, key=lambda r: (getattr(r, "waktu", None) or datetime.min, getattr(r, "id", 0)))
    awal = _extract_end_date_token(getattr(ordered[0], "tanggal_lama", None))
    terkini = _extract_end_date_token(getattr(ordered[-1], "tanggal_baru", None))
    if not terkini and estimasi_selesai is not None:
        terkini = estimasi_selesai.isoformat()
    if not awal:
        return None, None
    return awal, terkini


@router.get("", response_model=PaginatedProyekResponse)
def get_projects(
    wilayah_id: Optional[int] = Query(None, description="Filter wilayah administratif (hierarkis)"),
    desa_id: Optional[int] = Query(None, description="Filter desa administratif"),
    kategori: Optional[ProyekKategori] = Query(None, description="Filter kategori: jalan, taman, drainase, dll"),
    status_proyek: Optional[ProyekStatus] = Query(None, alias="status", description="Filter status pengerjaan"),
    min_anggaran: Optional[Decimal] = Query(None, description="Filter anggaran minimum"),
    max_anggaran: Optional[Decimal] = Query(None, description="Filter anggaran maksimum"),
    q: Optional[str] = Query(None, description="Pencarian kata kunci nama proyek atau deskripsi"),
    page: int = Query(1, ge=1, description="Nomor halaman"),
    page_size: int = Query(10, ge=1, le=100, description="Jumlah item per halaman"),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user)
):
    """
    Pencarian dan Filter Proyek Berjenjang.
    Menyaring data proyek berdasarkan lokasi wilayah, kategori, status, anggaran, dan kata kunci.
    """
    is_privileged = bool(
        current_user and current_user.role in (UserRole.admin_dinas, UserRole.pimpinan_instansi)
    )
    query = db.query(Proyek)
    if not is_privileged:
        query = query.filter(Proyek.is_published == True)

    if wilayah_id:
        # Menangani hierarki wilayah: jika wilayah adalah kecamatan/kabupaten, ambil juga sub-wilayahnya
        sub_ids = [wilayah_id]
        child_wilayah = db.query(WilayahAdministratif.id).filter(WilayahAdministratif.parent_id == wilayah_id).all()
        for c in child_wilayah:
            sub_ids.append(c[0])
            grand_child = db.query(WilayahAdministratif.id).filter(WilayahAdministratif.parent_id == c[0]).all()
            for gc in grand_child:
                sub_ids.append(gc[0])
        query = query.filter(Proyek.wilayah_id.in_(sub_ids))

    if desa_id:
        query = query.filter(Proyek.desa_id == desa_id)

    if kategori:
        query = query.filter(Proyek.kategori == kategori)
    if status_proyek:
        if status_proyek in (ProyekStatus.berjalan, ProyekStatus.in_progress):
            query = query.filter(Proyek.status.in_([ProyekStatus.berjalan, ProyekStatus.in_progress]))
        elif status_proyek in (ProyekStatus.selesai, ProyekStatus.completed):
            query = query.filter(Proyek.status.in_([ProyekStatus.selesai, ProyekStatus.completed]))
        elif status_proyek in (ProyekStatus.ditangguhkan, ProyekStatus.suspended, ProyekStatus.tertunda):
            query = query.filter(Proyek.status.in_([ProyekStatus.ditangguhkan, ProyekStatus.suspended, ProyekStatus.tertunda]))
        else:
            query = query.filter(Proyek.status == status_proyek)
    if min_anggaran is not None:
        query = query.filter(Proyek.anggaran >= min_anggaran)
    if max_anggaran is not None:
        query = query.filter(Proyek.anggaran <= max_anggaran)
    if q:
        search_pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Proyek.nama_proyek.ilike(search_pattern),
                Proyek.deskripsi.ilike(search_pattern)
            )
        )

    total = query.count()
    offset = (page - 1) * page_size
    projects = query.order_by(Proyek.updated_at.desc()).offset(offset).limit(page_size).all()

    project_ids = [p.id for p in projects]
    rating_map: Dict[int, tuple] = {}
    stages_map: Dict[int, List[TahapanProgres]] = defaultdict(list)
    aduan_delay_map: Dict[int, int] = {}
    if project_ids:
        rating_rows = db.query(
            RatingKepuasan.proyek_id,
            func.avg(RatingKepuasan.skor),
            func.count(RatingKepuasan.id),
        ).filter(RatingKepuasan.proyek_id.in_(project_ids)).group_by(RatingKepuasan.proyek_id).all()
        rating_map = {
            row[0]: (float(row[1]) if row[1] is not None else None, int(row[2] or 0))
            for row in rating_rows
        }
        all_stages = db.query(TahapanProgres).filter(TahapanProgres.proyek_id.in_(project_ids)).all()
        for st in all_stages:
            stages_map[st.proyek_id].append(st)
        aduan_rows = db.query(
            LaporanMasyarakat.proyek_id,
            func.count(LaporanMasyarakat.id),
        ).filter(
            LaporanMasyarakat.proyek_id.in_(project_ids),
            LaporanMasyarakat.kategori == LaporanKategori.keterlambatan,
        ).group_by(LaporanMasyarakat.proyek_id).all()
        aduan_delay_map = {row[0]: int(row[1] or 0) for row in aduan_rows}
        rev_rows = db.query(RiwayatRevisiJadwal).filter(RiwayatRevisiJadwal.proyek_id.in_(project_ids)).all()
        revisi_map: dict[int, list] = defaultdict(list)
        for rv in rev_rows:
            revisi_map[rv.proyek_id].append(rv)
    else:
        revisi_map = {}

    items = []
    for p in projects:
        avg_score, rating_count = rating_map.get(p.id, (None, 0))
        delay_eval = evaluate_project_delay(p, stages_map.get(p.id, []))
        target_awal, target_terkini = _extract_target_revision_dates(revisi_map.get(p.id, []), p.estimasi_selesai)

        item = ProyekListItem(
            id=p.id,
            nama_proyek=p.nama_proyek,
            kategori=p.kategori,
            deskripsi=p.deskripsi,
            latitude=p.latitude,
            longitude=p.longitude,
            wilayah_id=p.wilayah_id,
            desa_id=p.desa_id,
            dinas_id=p.dinas_id,
            anggaran=p.anggaran,
            status=p.status,
            progres_persen=p.progres_persen,
            tanggal_mulai=p.tanggal_mulai,
            estimasi_selesai=p.estimasi_selesai,
            tanggal_kontrak_terbit=p.tanggal_kontrak_terbit,
            tanggal_mulai_rencana=p.tanggal_mulai_rencana,
            tanggal_input_sistem=p.tanggal_input_sistem,
            radius_dampak_meter=p.radius_dampak_meter if p.radius_dampak_meter is not None else 1500,
            jalur_terdampak=p.jalur_terdampak,
            lead_time_hari=p.lead_time_hari,
            kode_proyek=p.kode_proyek,
            kode_akses=p.kode_akses if _can_view_access_code(current_user, p.dinas_id) else None,
            pejabat_pembuat_komitmen=p.pejabat_pembuat_komitmen,
            kontraktor_pelaksana=p.kontraktor_pelaksana,
            konsultan_pengawas=p.konsultan_pengawas,
            kepala_mandor=p.kepala_mandor,
            nomor_kontrak_lpse=p.nomor_kontrak_lpse,
            sumber_dana=p.sumber_dana,
            foto_url=p.foto_url,
            is_published=p.is_published,
            is_seed=bool(getattr(p, "is_seed", False)),
            created_at=p.created_at,
            updated_at=p.updated_at,
            nama_wilayah=p.wilayah.nama_wilayah if p.wilayah else None,
            nama_desa=p.desa.nama_wilayah if p.desa else None,
            nama_dinas=p.dinas.nama_dinas if p.dinas else None,
            rata_rata_rating=avg_score,
            jumlah_rating=rating_count,
            status_keterlambatan=delay_eval.status_keterlambatan,
            progres_rencana=delay_eval.progres_rencana,
            selisih_progres=delay_eval.selisih_progres,
            hari_terlambat=delay_eval.hari_terlambat,
            jumlah_aduan_keterlambatan=aduan_delay_map.get(p.id, 0),
            target_awal=target_awal,
            target_terkini=target_terkini,
        )
        items.append(item)

    return PaginatedProyekResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=items
    )

@router.post("/verify-access", response_model=ProjectVerifyAccessResponse)
@limiter.limit("5/15minute")
def verify_project_access(
    request: Request,
    req: ProjectVerifyAccessRequest,
    db: Session = Depends(get_db)
):
    """
    Verifikasi Kunci Akses Khusus Penanggung Jawab Proyek.
    Dilengkapi rate limiting (5/15 menit), lockout 15 menit per kombinasi user+proyek
    setelah 5 kali gagal berturut-turut, pencatatan log kegagalan, dan verifikasi hash bcrypt.
    """
    clean_kode_proyek = req.kode_proyek.strip().upper()
    clean_kode_akses = req.kode_akses.strip()
    actor_key = get_user_or_ip_key(request)
    lock_key = f"{actor_key}:{clean_kode_proyek}"
    now = time.time()

    # Cek apakah kombinasi user/IP + proyek sedang terkena lockout
    locked_until = _verify_access_lockouts.get(lock_key)
    if locked_until and now < locked_until:
        remaining = int(locked_until - now)
        logger.warning(
            f"Verify-access DITOLAK (LOCKOUT) untuk proyek={clean_kode_proyek} oleh {actor_key}, sisa {remaining}s."
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Terlalu banyak percobaan gagal untuk proyek ini. Akses dikunci sementara selama 15 menit."
        )

    proyek = db.query(Proyek).filter(
        func.upper(Proyek.kode_proyek) == clean_kode_proyek
    ).first()

    if not proyek or not verify_access_code(clean_kode_akses, proyek.kode_akses):
        # Catat kegagalan dalam jendela 15 menit
        recent = [ts for ts in _verify_access_failures.get(lock_key, []) if now - ts < VERIFY_ACCESS_LOCKOUT_SECONDS]
        recent.append(now)
        _verify_access_failures[lock_key] = recent
        logger.warning(
            f"Verify-access GAGAL ({len(recent)}/{VERIFY_ACCESS_MAX_FAILURES}) "
            f"untuk proyek={clean_kode_proyek} oleh {actor_key}."
        )
        if len(recent) >= VERIFY_ACCESS_MAX_FAILURES:
            _verify_access_lockouts[lock_key] = now + VERIFY_ACCESS_LOCKOUT_SECONDS
            logger.warning(
                f"Verify-access LOCKOUT 15 menit diaktifkan untuk proyek={clean_kode_proyek} oleh {actor_key}."
            )
        if not proyek:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Proyek dengan kode seri '{clean_kode_proyek}' tidak ditemukan."
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Kunci akses / password khusus penanggung jawab tidak valid."
        )

    # Berhasil: bersihkan catatan gagal untuk kombinasi ini
    _verify_access_failures.pop(lock_key, None)
    _verify_access_lockouts.pop(lock_key, None)

    proyek_detail = _build_project_detail(
        proyek.id,
        db,
        is_privileged=True,
        can_view_access_code=True,
    )
    return ProjectVerifyAccessResponse(
        success=True,
        message="Otorisasi berhasil. Lembar kerja penanggung jawab proyek dibuka.",
        proyek=proyek_detail
    )

def _can_view_access_code(current_user: Optional[User], target_dinas_id: Optional[int]) -> bool:
    """kode_akses hanya boleh dilihat pimpinan_instansi atau admin_dinas pemilik proyek tersebut."""
    if not current_user:
        return False
    if current_user.role == UserRole.pimpinan_instansi:
        return True
    if current_user.role == UserRole.admin_dinas and current_user.dinas_id is not None:
        return current_user.dinas_id == target_dinas_id
    return False


def _build_project_detail(
    id: int,
    db: Session,
    is_privileged: bool = False,
    can_view_access_code: bool = False,
) -> ProyekResponse:
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    if not proyek.is_published and not is_privileged:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    rating_stats = db.query(
        func.avg(RatingKepuasan.skor),
        func.count(RatingKepuasan.id)
    ).filter(RatingKepuasan.proyek_id == proyek.id).first()

    response = ProyekResponse.model_validate(proyek)
    if not can_view_access_code:
        response.kode_akses = None
    response.rata_rata_rating = float(rating_stats[0]) if rating_stats[0] is not None else None
    response.jumlah_rating = int(rating_stats[1]) if rating_stats[1] is not None else 0
    delay_eval = evaluate_project_delay(proyek, proyek.tahapan_list)
    response.status_keterlambatan = delay_eval.status_keterlambatan
    response.progres_rencana = delay_eval.progres_rencana
    response.selisih_progres = delay_eval.selisih_progres
    response.hari_terlambat = delay_eval.hari_terlambat
    response.jumlah_aduan_keterlambatan = db.query(LaporanMasyarakat).filter(
        LaporanMasyarakat.proyek_id == proyek.id,
        LaporanMasyarakat.kategori == LaporanKategori.keterlambatan,
    ).count()
    rev_rows = db.query(RiwayatRevisiJadwal).filter(RiwayatRevisiJadwal.proyek_id == proyek.id).all()
    target_awal, target_terkini = _extract_target_revision_dates(rev_rows, proyek.estimasi_selesai)
    response.target_awal = target_awal
    response.target_terkini = target_terkini
    esc_rows = db.query(EskalasiKontraktor).filter(
        EskalasiKontraktor.proyek_id == proyek.id,
        EskalasiKontraktor.status.in_([StatusEskalasi.terverifikasi, StatusEskalasi.direspon, StatusEskalasi.selesai]),
    ).order_by(EskalasiKontraktor.created_at.desc()).limit(10).all()
    response.eskalasi_ringkasan = [EskalasiPublicSummary.model_validate(e) for e in esc_rows]
    return response

@router.get("/{id}", response_model=ProyekResponse)
def get_project_detail(
    id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user)
):
    """
    Mengambil detail lengkap proyek beserta linimasa tahapan (timeline)
    dan galeri dokumentasi foto/video secara kronologis.
    """
    is_privileged = bool(
        current_user and current_user.role in (UserRole.admin_dinas, UserRole.pimpinan_instansi)
    )
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    can_view_code = _can_view_access_code(current_user, proyek.dinas_id if proyek else None)
    return _build_project_detail(
        id,
        db,
        is_privileged=is_privileged,
        can_view_access_code=can_view_code,
    )


@router.get("/{id}/jadwal-badan-jalan")
def get_project_road_work_schedule(
    id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Status jadwal pekerjaan badan jalan untuk preview pengalihan rute di AIRouteModal.
    Mengembalikan tahap badan jalan yang sedang aktif, jadwal mendatang, atau status
    selesai berdasarkan rentang tanggal_rencana_mulai s/d tanggal_rencana_selesai.
    Proyek draft (is_published=False) disembunyikan (404) dari pengguna publik/warga.
    """
    is_privileged = bool(
        current_user and current_user.role in (UserRole.admin_dinas, UserRole.pimpinan_instansi)
    )
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek or (not proyek.is_published and not is_privileged):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proyek tidak ditemukan.",
        )
    evaluation = evaluate_project_road_work(proyek, db=db)
    return evaluation.to_dict()

@router.post("", response_model=ProyekResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    req: ProyekCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi]))
):
    """
    Dashboard Pemerintah - Tambah Proyek Baru oleh Admin Dinas / Pimpinan.
    Memvalidasi koordinat spasial, wilayah terdaftar, dan dinas penanggung jawab.
    """
    # Verifikasi wilayah (PRD 10.1: foreign key wilayah_id harus terdaftar di database)
    wilayah = db.query(WilayahAdministratif).filter(WilayahAdministratif.id == req.wilayah_id).first()
    if not wilayah:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Wilayah administratif dengan ID tersebut tidak ditemukan di database."
        )

    # Verifikasi dinas penanggung jawab
    dinas = db.query(Dinas).filter(Dinas.id == req.dinas_id).first()
    if not dinas:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Dinas penanggung jawab dengan ID tersebut tidak ditemukan di database."
        )

    # Validasi Spasial PRD 10.1: Koordinat harus berada di dalam batas poligon wilayah (Point-in-Polygon)
    is_valid_coords, coord_err = validate_coordinates_in_wilayah(
        db=db,
        latitude=float(req.latitude),
        longitude=float(req.longitude),
        wilayah_id=req.wilayah_id
    )
    if not is_valid_coords:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=coord_err)

    # Jika admin dinas, pastikan dinas sesuai dengan instansinya
    ensure_dinas_ownership(
        current_user,
        req.dinas_id,
        "Admin dinas hanya diperkenankan menginput proyek untuk dinas instansinya sendiri."
    )

    # Verifikasi desa (jika diisi): harus terdaftar, level='desa', dan child dari wilayah_id (kecamatan)
    if req.desa_id is not None:
        desa = db.query(WilayahAdministratif).filter(WilayahAdministratif.id == req.desa_id).first()
        if not desa:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Desa/kelurahan dengan ID tersebut tidak ditemukan di database."
            )
        if desa.level != WilayahLevel.desa:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Wilayah administratif yang dipilih untuk desa_id harus bertingkat 'desa'."
            )
        if desa.parent_id != req.wilayah_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Desa '{desa.nama_wilayah}' bukan merupakan bagian dari kecamatan terpilih (wilayah_id {req.wilayah_id})."
            )

    # Kode Proyek: otomatis generate jika kosong atau gunakan input pimpinan
    kode_proyek = req.kode_proyek.strip().upper() if req.kode_proyek else generate_project_code(db, req.wilayah_id, req.desa_id)
    existing_code = db.query(Proyek).filter(Proyek.kode_proyek == kode_proyek).first()
    if existing_code:
        kode_proyek = generate_project_code(db, req.wilayah_id, req.desa_id)

    # Kunci Akses Penanggung Jawab: otomatis generate PIN acak jika kosong
    kode_akses = req.kode_akses.strip() if req.kode_akses else generate_default_access_code()

    # Validasi konsistensi status dan progres
    initial_status = req.status
    initial_progres = req.progres_persen
    if initial_progres >= 100 and initial_status not in (ProyekStatus.selesai, ProyekStatus.completed):
        initial_status = ProyekStatus.selesai
    elif initial_status in (ProyekStatus.selesai, ProyekStatus.completed) and initial_progres < 100:
        initial_progres = 100

    # Validasi keunikan nomor kontrak LPSE jika diisi
    if req.nomor_kontrak_lpse and req.nomor_kontrak_lpse.strip():
        clean_kontrak = req.nomor_kontrak_lpse.strip()
        existing_kontrak = db.query(Proyek).filter(Proyek.nomor_kontrak_lpse == clean_kontrak).first()
        if existing_kontrak:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Nomor kontrak LPSE '{clean_kontrak}' sudah terdaftar pada proyek '{existing_kontrak.nama_proyek}'."
            )

    proyek = Proyek(
        nama_proyek=req.nama_proyek,
        kategori=req.kategori,
        deskripsi=req.deskripsi,
        latitude=req.latitude,
        longitude=req.longitude,
        wilayah_id=req.wilayah_id,
        desa_id=req.desa_id,
        dinas_id=req.dinas_id,
        anggaran=req.anggaran,
        status=initial_status,
        progres_persen=initial_progres,
        tanggal_mulai=req.tanggal_mulai,
        estimasi_selesai=req.estimasi_selesai,
        tanggal_kontrak_terbit=req.tanggal_kontrak_terbit,
        tanggal_mulai_rencana=req.tanggal_mulai_rencana,
        radius_dampak_meter=req.radius_dampak_meter,
        jalur_terdampak=req.jalur_terdampak,
        dibuat_oleh=current_user.id,
        kode_proyek=kode_proyek,
        kode_akses=get_password_hash(kode_akses),
        pejabat_pembuat_komitmen=req.pejabat_pembuat_komitmen,
        kontraktor_pelaksana=req.kontraktor_pelaksana,
        konsultan_pengawas=req.konsultan_pengawas,
        kepala_mandor=req.kepala_mandor,
        nomor_kontrak_lpse=req.nomor_kontrak_lpse.strip() if req.nomor_kontrak_lpse else None,
        sumber_dana=req.sumber_dana,
        foto_url=req.foto_url,
        is_published=req.is_published
    )
    db.add(proyek)
    db.commit()
    db.refresh(proyek)

    # Trigger Notifikasi Early-Warning jika proyek dibuat berstatus 'planned' DAN dipublikasikan (bukan draft)
    if proyek.is_published and proyek.status in (ProyekStatus.planned, "planned", "direncanakan"):
        try:
            from app.services.notification_dispatcher import NotificationDispatcher
            NotificationDispatcher.dispatch_planned_created(proyek, db)
        except Exception as e:
            logger.error(f"Gagal dispatch notifikasi planned_created: {e}")

    detail_resp = _build_project_detail(proyek.id, db, is_privileged=True)
    # Tampilkan kode akses asli SATU KALI saat proyek baru dibuat agar admin dapat mencatatnya
    detail_resp.kode_akses = kode_akses
    return detail_resp

def _format_rupiah_short(value) -> str:
    try:
        num = int(round(float(value)))
        return f"Rp {num:,.0f}".replace(",", ".")
    except Exception:
        return str(value) if value is not None else "-"

def _format_apbd_value(field_key: str, val) -> str:
    if val is None or str(val).strip() == "":
        return "-"
    if field_key == "anggaran":
        return _format_rupiah_short(val)
    return str(val).strip()

def _parse_apbd_audit_note(note: str):
    """Parse structured APBD audit note into (actor_raw, changes_list, reason)."""
    actor_raw = ""
    reason = ""
    changes: List[dict] = []
    if not note:
        return actor_raw, changes, reason
    parts = [p.strip() for p in note.split("|") if p.strip()]
    for part in parts:
        if part.startswith("Diubah oleh "):
            actor_raw = part[len("Diubah oleh "):].strip()
        elif part.startswith("Catatan:"):
            reason = part[len("Catatan:"):].strip()
        elif ":" in part and "->" in part:
            field_part, val_part = part.split(":", 1)
            old_v, new_v = val_part.split("->", 1)
            field_label = field_part.strip()
            old_clean = old_v.strip()
            new_clean = new_v.strip()
            if field_label.lower() == "pagu anggaran":
                old_clean = _format_apbd_value("anggaran", old_clean)
                new_clean = _format_apbd_value("anggaran", new_clean)
            changes.append({
                "field": field_label,
                "nilai_lama": old_clean,
                "nilai_baru": new_clean,
            })
    return actor_raw, changes, reason

@router.get("/{id}/riwayat-apbd")
def get_apbd_change_history(
    id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Riwayat perubahan data APBD (hanya baca, terbaru di atas).
    Untuk warga/publik: TIDAK menampilkan nama akun, email, atau catatan internal.
    Untuk pimpinan/admin dinas pemilik: menampilkan juga nama pengubah.
    """
    proyek = db.query(Proyek).options(joinedload(Proyek.dinas)).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    instansi_name = proyek.dinas.nama_dinas if proyek.dinas else "Instansi Pemerintah Daerah"
    is_privileged = bool(
        current_user
        and (
            current_user.role == UserRole.pimpinan_instansi
            or (current_user.role == UserRole.admin_dinas and current_user.dinas_id == proyek.dinas_id)
        )
    )

    rows = (
        db.query(TahapanProgres)
        .filter(
            TahapanProgres.proyek_id == id,
            TahapanProgres.nama_tahap == "Perubahan Data APBD",
        )
        .order_by(TahapanProgres.tanggal_pencatatan.desc(), TahapanProgres.id.desc())
        .all()
    )

    items = []
    for row in rows:
        actor_raw, changes, reason = _parse_apbd_audit_note(row.catatan or "")
        entry_date = row.tanggal_pencatatan.isoformat() if row.tanggal_pencatatan else None
        for ch in changes:
            item = {
                "id": f"{row.id}-{ch['field']}",
                "tanggal": entry_date,
                "field": ch["field"],
                "nilai_lama": ch["nilai_lama"],
                "nilai_baru": ch["nilai_baru"],
                "alasan": reason or "-",
                "instansi": instansi_name,
            }
            if is_privileged:
                # Hilangkan email agar tetap ringkas namun identitas nama pengubah jelas
                item["pengubah"] = actor_raw.split("(")[0].strip() if actor_raw else "Sistem"
            items.append(item)

    return {
        "proyek_id": id,
        "last_updated": rows[0].tanggal_pencatatan.isoformat() if rows and rows[0].tanggal_pencatatan else None,
        "items": items,
    }

@router.put("/{id}", response_model=ProyekResponse)
def update_project(
    id: int,
    req: ProyekUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi]))
):
    """Sunting data proyek oleh admin dinas / pimpinan."""
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Anda tidak memiliki wewenang untuk mengedit proyek milik dinas lain."
    )

    old_progres = proyek.progres_persen
    old_status = proyek.status
    old_published = proyek.is_published

    update_data = req.model_dump(exclude_unset=True)
    catatan_perubahan = update_data.pop("catatan_perubahan", None)

    # Validasi audit: Proyek selesai (FHO) tidak dapat diubah pagu anggaran, nama, kategori, atau tanggal pengerjaannya
    if proyek.status == ProyekStatus.selesai:
        disallowed_fields = ["anggaran", "nama_proyek", "kategori", "tanggal_mulai", "estimasi_selesai"]
        altered = [
            f for f in disallowed_fields
            if f in update_data and getattr(proyek, f) is not None and getattr(proyek, f) != update_data[f]
        ]
        if altered:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Proyek telah berstatus selesai (FHO). Bidang {', '.join(altered)} telah dikunci demi kepatuhan audit LPSE & BPK RI."
            )

    # Validasi aturan PRD 10.1: Progres tidak boleh menurun tanpa keterangan
    if "progres_persen" in update_data and update_data["progres_persen"] is not None:
        new_progres = update_data["progres_persen"]
        if new_progres < proyek.progres_persen:
            clean_alasan = catatan_perubahan.strip() if catatan_perubahan else ""
            if len(clean_alasan) < 10:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=(
                        f"Progres tidak boleh diturunkan dari {proyek.progres_persen}% ke {new_progres}% tanpa keterangan. "
                        f"Isi kolom catatan dengan alasan (contoh: revisi anggaran, proyek dihentikan sementara)."
                    )
                )
            # Catat entri histori ke tahapan_progres (audit trail linimasa)
            histori_tahap = TahapanProgres(
                proyek_id=proyek.id,
                nama_tahap=f"Penyesuaian Progres ({proyek.progres_persen}% -> {new_progres}%)",
                progres_persen=new_progres,
                catatan=clean_alasan,
                dicatat_oleh=current_user.id
            )
            db.add(histori_tahap)

    # Validasi konsistensi rentang tanggal pengerjaan jika diperbarui
    check_mulai = update_data.get("tanggal_mulai", proyek.tanggal_mulai)
    check_selesai = update_data.get("estimasi_selesai", proyek.estimasi_selesai)
    if check_selesai and check_mulai and check_selesai < check_mulai:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="estimasi_selesai tidak boleh lebih awal dari tanggal_mulai proyek."
        )

    # Validasi keberadaan wilayah jika wilayah_id diperbarui
    if "wilayah_id" in update_data:
        target_wilayah = db.query(WilayahAdministratif).filter(WilayahAdministratif.id == update_data["wilayah_id"]).first()
        if not target_wilayah:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Wilayah administratif dengan ID tersebut tidak ditemukan di database."
            )

    # Validasi desa_id jika diperbarui atau jika wilayah_id diperbarui
    if "desa_id" in update_data or "wilayah_id" in update_data:
        check_desa_id = update_data.get("desa_id", proyek.desa_id)
        check_wilayah_id = update_data.get("wilayah_id", proyek.wilayah_id)
        if check_desa_id is not None:
            desa = db.query(WilayahAdministratif).filter(WilayahAdministratif.id == check_desa_id).first()
            if not desa:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Desa/kelurahan dengan ID tersebut tidak ditemukan di database."
                )
            if desa.level != WilayahLevel.desa:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Wilayah administratif yang dipilih untuk desa_id harus bertingkat 'desa'."
                )
            if desa.parent_id != check_wilayah_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Desa '{desa.nama_wilayah}' bukan merupakan bagian dari kecamatan terpilih (wilayah_id {check_wilayah_id})."
                )

    # Validasi keberadaan dinas jika dinas_id diperbarui
    if "dinas_id" in update_data:
        target_dinas = db.query(Dinas).filter(Dinas.id == update_data["dinas_id"]).first()
        if not target_dinas:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Dinas penanggung jawab dengan ID tersebut tidak ditemukan di database."
            )

    # Validasi Spasial PRD 10.1 jika koordinat atau wilayah diubah (Point-in-Polygon)
    if any(k in update_data for k in ["latitude", "longitude", "wilayah_id"]):
        check_lat = float(update_data.get("latitude") if update_data.get("latitude") is not None else proyek.latitude)
        check_lon = float(update_data.get("longitude") if update_data.get("longitude") is not None else proyek.longitude)
        check_wil_id = int(update_data.get("wilayah_id") if update_data.get("wilayah_id") is not None else proyek.wilayah_id)

        is_valid_coords, coord_err = validate_coordinates_in_wilayah(
            db=db,
            latitude=check_lat,
            longitude=check_lon,
            wilayah_id=check_wil_id
        )
        if not is_valid_coords:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=coord_err)

    # Catat jejak audit perubahan bidang APBD (siapa, kapan, nilai lama, nilai baru)
    apbd_audit_fields = [
        ("anggaran", "Pagu Anggaran"),
        ("sumber_dana", "Sumber Dana"),
        ("nomor_kontrak_lpse", "Nomor Kontrak LPSE"),
        ("kontraktor_pelaksana", "Kontraktor Pelaksana"),
        ("pejabat_pembuat_komitmen", "PPK"),
    ]
    apbd_changes = []
    apbd_summary_readable = []
    for field_key, field_label in apbd_audit_fields:
        if field_key in update_data:
            old_val = getattr(proyek, field_key)
            new_val = update_data[field_key]
            # Normalisasi angka agar 1000000000.00 == 1000000000 tidak dianggap berubah
            if field_key == "anggaran" and old_val is not None and new_val is not None:
                is_changed = float(old_val) != float(new_val)
            else:
                is_changed = str(old_val if old_val is not None else "").strip() != str(new_val if new_val is not None else "").strip()
            if is_changed:
                apbd_changes.append(f"{field_label}: {old_val if old_val is not None else '-'} -> {new_val if new_val is not None else '-'}")
                apbd_summary_readable.append(
                    f"{field_label}: {_format_apbd_value(field_key, old_val)} -> {_format_apbd_value(field_key, new_val)}"
                )

    clean_reason = catatan_perubahan.strip() if catatan_perubahan else ""
    if apbd_changes and len(clean_reason) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Alasan perubahan data APBD wajib diisi minimal 10 karakter untuk jejak audit.",
        )

    for field, value in update_data.items():
        setattr(proyek, field, value)

    if apbd_changes:
        from app.models.notification import Notifikasi, SubscriptionNotifikasi

        audit_note = (
            f"Diubah oleh {current_user.nama} ({current_user.email}) | "
            + " | ".join(apbd_changes)
            + f" | Catatan: {clean_reason}"
        )
        db.add(TahapanProgres(
            proyek_id=proyek.id,
            nama_tahap="Perubahan Data APBD",
            progres_persen=proyek.progres_persen,
            catatan=audit_note[:500],
            dicatat_oleh=current_user.id,
        ))

        # Notifikasi dalam transaksi yang sama untuk pimpinan yang berwenang
        pimpinan_users = (
            db.query(User)
            .filter(
                User.role == UserRole.pimpinan_instansi,
                (User.dinas_id == proyek.dinas_id) | (User.dinas_id.is_(None)),
                User.id != current_user.id,
            )
            .all()
        )
        summary_text = "; ".join(apbd_summary_readable)
        pimpinan_msg = (
            f"[APBD] {proyek.nama_proyek}: {summary_text}. "
            f"Oleh: {current_user.nama}. Alasan: {clean_reason}"
        )[:255]
        for p_user in pimpinan_users:
            db.add(Notifikasi(
                user_id=p_user.id,
                proyek_id=proyek.id,
                pesan=pimpinan_msg,
                is_read=False,
            ))

        # Notifikasi singkat untuk warga yang mengikuti proyek (tanpa nama akun/email internal)
        field_names = ", ".join(c.split(":", 1)[0].strip() for c in apbd_changes)
        warga_subs = (
            db.query(SubscriptionNotifikasi)
            .filter(
                SubscriptionNotifikasi.proyek_id == proyek.id,
                SubscriptionNotifikasi.user_id != current_user.id,
            )
            .all()
        )
        pimpinan_ids = {p.id for p in pimpinan_users}
        warga_msg = (
            f"Pembaruan anggaran/kontrak pada {proyek.nama_proyek} ({field_names}). "
            f"Lihat riwayat perubahan di transparansi proyek."
        )[:255]
        for sub in warga_subs:
            if sub.user_id not in pimpinan_ids:
                db.add(Notifikasi(
                    user_id=sub.user_id,
                    proyek_id=proyek.id,
                    pesan=warga_msg,
                    is_read=False,
                ))

    # Jaminan konsistensi progres dan status proyek
    if proyek.progres_persen >= 100 and proyek.status not in (ProyekStatus.selesai, ProyekStatus.completed):
        proyek.status = ProyekStatus.selesai
    elif proyek.status in (ProyekStatus.selesai, ProyekStatus.completed) and proyek.progres_persen < 100:
        proyek.progres_persen = 100

    try:
        db.commit()
        db.refresh(proyek)
    except Exception:
        db.rollback()
        raise

    # Notifikasi pembaruan data proyek ke subscriber via BackgroundTasks
    progres_changed = (proyek.progres_persen != old_progres)
    status_changed = (proyek.status != old_status)

    if progres_changed or status_changed:
        pesan_parts = []
        if status_changed:
            pesan_parts.append(f"Status proyek '{proyek.nama_proyek}' berubah menjadi '{proyek.status.value}'")
        if progres_changed:
            pesan_parts.append(f"Progres proyek '{proyek.nama_proyek}' diperbarui: {old_progres}% -> {proyek.progres_persen}%")
        pesan_notif = ". ".join(pesan_parts) + "."

        background_tasks.add_task(
            send_project_update_notifications,
            proyek_id=proyek.id,
            pesan=pesan_notif,
            exclude_user_id=current_user.id
        )

        # Dispatch notifikasi sistem & simpan log ke notification_logs
        try:
            from app.services.notification_dispatcher import NotificationDispatcher
            if status_changed:
                old_val = old_status.value if hasattr(old_status, 'value') else str(old_status)
                new_val = proyek.status.value if hasattr(proyek.status, 'value') else str(proyek.status)
                NotificationDispatcher.dispatch_status_change(proyek, old_val, new_val, db, create_in_app=False)
            if progres_changed:
                if old_progres < 50 <= proyek.progres_persen:
                    NotificationDispatcher.dispatch_milestone(proyek, 50, db, create_in_app=False)
                if old_progres < 100 <= proyek.progres_persen:
                    NotificationDispatcher.dispatch_milestone(proyek, 100, db, create_in_app=False)
            if not old_published and proyek.is_published and proyek.status in (ProyekStatus.planned, "planned", "direncanakan"):
                NotificationDispatcher.dispatch_planned_created(proyek, db)
        except Exception as e:
            logger.error(f"Gagal dispatch notification dispatcher: {e}")

    return _build_project_detail(proyek.id, db, is_privileged=True)

@router.post("/{id}/tahapan", response_model=TahapanResponse, status_code=status.HTTP_201_CREATED)
def add_project_stage(
    id: int,
    req: TahapanCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi]))
):
    """
    Tambah Riwayat Tahapan Linimasa (Timeline) & Perbarui Progres Proyek.
    Progres tidak boleh turun tanpa catatan/keterangan memadai (>= 10 karakter).
    Memicu notifikasi otomatis ke semua warga yang subscribe via BackgroundTasks.
    """
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Hanya dinas penanggung jawab yang berwenang menambahkan tahapan progres proyek ini."
    )

    # Validasi aturan PRD 10.1: Penurunan progres wajib memiliki catatan memadai (>= 10 karakter)
    if req.progres_persen < proyek.progres_persen:
        clean_catatan = req.catatan.strip() if req.catatan else ""
        if len(clean_catatan) < 10:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Progres tidak boleh diturunkan dari {proyek.progres_persen}% ke {req.progres_persen}% tanpa keterangan. "
                    f"Isi kolom catatan dengan alasan (contoh: revisi anggaran, proyek dihentikan sementara)."
                )
            )

    old_progres_stage = proyek.progres_persen
    prev_delay = evaluate_project_delay(proyek, proyek.tahapan_list)

    # Validasi total bobot tahapan proyek <= 100%
    existing_bobot = sum(int(t.bobot_persen or 0) for t in (proyek.tahapan_list or []))
    if existing_bobot + int(req.bobot_persen or 0) > 100:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Total bobot seluruh tahapan tidak boleh melebihi 100% (saat ini {existing_bobot}% + {req.bobot_persen}%)."
        )

    tahap = TahapanProgres(
        proyek_id=proyek.id,
        nama_tahap=req.nama_tahap,
        progres_persen=req.progres_persen,
        bobot_persen=req.bobot_persen,
        tanggal_rencana_mulai=req.tanggal_rencana_mulai,
        tanggal_rencana_selesai=req.tanggal_rencana_selesai,
        tanggal_realisasi_mulai=req.tanggal_realisasi_mulai,
        tanggal_realisasi_selesai=req.tanggal_realisasi_selesai,
        catatan=req.catatan.strip() if req.catatan else None,
        dicatat_oleh=current_user.id
    )
    db.add(tahap)

    # Sinkronkan persentase progres di proyek utama dengan jaminan konsistensi status
    proyek.progres_persen = req.progres_persen
    if req.progres_persen >= 100 and proyek.status not in (ProyekStatus.selesai, ProyekStatus.completed):
        proyek.status = ProyekStatus.selesai
    elif proyek.status in (ProyekStatus.selesai, ProyekStatus.completed) and req.progres_persen < 100:
        proyek.status = ProyekStatus.berjalan

    db.commit()
    db.refresh(tahap)

    # Pemicu notifikasi pembaruan tahapan via BackgroundTasks & Dispatcher
    pesan_notif = f"Pembaruan Proyek: Tahap '{req.nama_tahap}' dicatat. Progres '{proyek.nama_proyek}' mencapai {req.progres_persen}%."
    background_tasks.add_task(
        send_project_update_notifications,
        proyek_id=proyek.id,
        pesan=pesan_notif,
        exclude_user_id=current_user.id
    )

    try:
        from app.services.notification_dispatcher import NotificationDispatcher
        if old_progres_stage < 50 <= req.progres_persen:
            NotificationDispatcher.dispatch_milestone(proyek, 50, db, create_in_app=False)
        if old_progres_stage < 100 <= req.progres_persen:
            NotificationDispatcher.dispatch_milestone(proyek, 100, db, create_in_app=False)
    except Exception as e:
        logger.error(f"Gagal dispatch milestone notification di tahapan: {e}")

    return tahap


@router.put("/{id}/tahapan/{tahapan_id}/jadwal", response_model=TahapanResponse)
def update_stage_schedule(
    id: int,
    tahapan_id: int,
    req: TahapanJadwalUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    """
    Perbarui jadwal rencana, bobot, atau realisasi tahapan proyek.
    Jika tanggal rencana diubah setelah proyek berjalan, wajib menyertakan alasan >= 10 karakter
    dan mencatat audit trail ke tabel riwayat_revisi_jadwal.
    """
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Hanya admin dinas pemilik proyek yang berwenang mengubah jadwal tahapan ini.",
    )

    tahap = db.query(TahapanProgres).filter(
        TahapanProgres.id == tahapan_id,
        TahapanProgres.proyek_id == proyek.id,
    ).first()
    if not tahap:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tahapan proyek tidak ditemukan.")

    if req.bobot_persen is not None:
        other_bobot = sum(int(t.bobot_persen or 0) for t in (proyek.tahapan_list or []) if t.id != tahap.id)
        if other_bobot + int(req.bobot_persen) > 100:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Total bobot tahapan tidak boleh melebihi 100% (tahap lain {other_bobot}% + {req.bobot_persen}%).",
            )

    new_ren_mulai = req.tanggal_rencana_mulai if req.tanggal_rencana_mulai is not None else tahap.tanggal_rencana_mulai
    new_ren_selesai = req.tanggal_rencana_selesai if req.tanggal_rencana_selesai is not None else tahap.tanggal_rencana_selesai
    if new_ren_mulai and new_ren_selesai and new_ren_selesai < new_ren_mulai:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="tanggal_rencana_selesai tidak boleh lebih awal dari tanggal_rencana_mulai.",
        )

    new_real_mulai = req.tanggal_realisasi_mulai if req.tanggal_realisasi_mulai is not None else tahap.tanggal_realisasi_mulai
    new_real_selesai = req.tanggal_realisasi_selesai if req.tanggal_realisasi_selesai is not None else tahap.tanggal_realisasi_selesai
    if new_real_mulai and new_real_selesai and new_real_selesai < new_real_mulai:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="tanggal_realisasi_selesai tidak boleh lebih awal dari tanggal_realisasi_mulai.",
        )

    rencana_changed = (
        (req.tanggal_rencana_mulai is not None and req.tanggal_rencana_mulai != tahap.tanggal_rencana_mulai)
        or (req.tanggal_rencana_selesai is not None and req.tanggal_rencana_selesai != tahap.tanggal_rencana_selesai)
    )
    if rencana_changed and proyek.status in (ProyekStatus.berjalan, ProyekStatus.in_progress):
        clean_alasan = (req.alasan or "").strip()
        if len(clean_alasan) < 10:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Perubahan tanggal rencana setelah proyek berjalan wajib menyertakan alasan minimal 10 karakter.",
            )
        revisi = RiwayatRevisiJadwal(
            tahapan_id=tahap.id,
            proyek_id=proyek.id,
            tanggal_lama=f"{tahap.tanggal_rencana_mulai or '-'} s/d {tahap.tanggal_rencana_selesai or '-'}",
            tanggal_baru=f"{new_ren_mulai or '-'} s/d {new_ren_selesai or '-'}",
            alasan=clean_alasan,
            diubah_oleh=current_user.id,
            waktu=datetime.now(timezone.utc),
        )
        db.add(revisi)

    prev_delay = evaluate_project_delay(proyek, proyek.tahapan_list)

    if req.bobot_persen is not None:
        tahap.bobot_persen = req.bobot_persen
    tahap.tanggal_rencana_mulai = new_ren_mulai
    tahap.tanggal_rencana_selesai = new_ren_selesai
    tahap.tanggal_realisasi_mulai = new_real_mulai
    tahap.tanggal_realisasi_selesai = new_real_selesai

    db.commit()
    db.refresh(tahap)

    return tahap


@router.get("/{id}/revisi-jadwal", response_model=List[RiwayatRevisiJadwalResponse])
def get_schedule_revisions(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    """Riwayat revisi jadwal tahapan proyek (terlihat oleh pimpinan dan admin dinas pemilik)."""
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Anda tidak berwenang melihat riwayat revisi jadwal proyek dinas lain.",
    )

    rows = (
        db.query(RiwayatRevisiJadwal)
        .options(joinedload(RiwayatRevisiJadwal.tahapan), joinedload(RiwayatRevisiJadwal.pengubah))
        .filter(RiwayatRevisiJadwal.proyek_id == id)
        .order_by(RiwayatRevisiJadwal.waktu.desc())
        .all()
    )
    return [
        RiwayatRevisiJadwalResponse(
            id=r.id,
            tahapan_id=r.tahapan_id,
            proyek_id=r.proyek_id,
            nama_tahap=r.tahapan.nama_tahap if r.tahapan else None,
            tanggal_lama=r.tanggal_lama,
            tanggal_baru=r.tanggal_baru,
            alasan=r.alasan,
            diubah_oleh=r.diubah_oleh,
            nama_pengubah=r.pengubah.nama if r.pengubah else None,
            waktu=r.waktu,
        )
        for r in rows
    ]

@router.delete("/{id}", status_code=status.HTTP_200_OK)
def delete_project(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi]))
):
    """
    Hapus proyek pembangunan beserta seluruh data terkait (tahapan linimasa, dokumentasi, aduan, rating).
    Hanya dapat dilakukan oleh Admin Dinas penanggung jawab atau Pimpinan Instansi.
    """
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Anda tidak memiliki wewenang untuk menghapus proyek milik dinas lain."
    )

    nama_proyek = proyek.nama_proyek
    db.delete(proyek)
    db.commit()

    return {
        "success": True,
        "message": f"Proyek '{nama_proyek}' berhasil dihapus.",
        "id": id
    }

@router.post("/cron/lifecycle-scheduler")
def trigger_project_lifecycle_scheduler(
    target_date: Optional[str] = Query(None, description="Opsional tanggal pengujian YYYY-MM-DD"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi]))
):
    """
    Eksekusi cron harian / scheduled job untuk transisi status 'planned' -> 'scheduled'
    dan trigger notifikasi H-14, H-1, H-0 berbasis radius Haversine.
    """
    from datetime import datetime
    from app.services.notification_dispatcher import run_daily_project_lifecycle_scheduler
    parsed_date = None
    if target_date:
        try:
            parsed_date = datetime.strptime(target_date.strip(), "%Y-%m-%d").date()
        except Exception:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Format target_date harus YYYY-MM-DD")
    return run_daily_project_lifecycle_scheduler(db, target_date=parsed_date)

