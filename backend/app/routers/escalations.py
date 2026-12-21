from datetime import datetime, timezone
from typing import List, Union
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import ensure_dinas_ownership, get_optional_current_user, require_roles
from app.models.project import EskalasiKontraktor, Proyek, StatusEskalasi
from app.models.report import LaporanMasyarakat
from app.models.user import User, UserRole
from app.routers.projects import send_project_update_notifications
from app.schemas.project import EskalasiCreate, EskalasiPublicSummary, EskalasiResponse, EskalasiUpdate
from app.services.delay_service import today_wib

router = APIRouter(tags=["Eskalasi Kontraktor"])


def _to_eskalasi_response(esc: EskalasiKontraktor) -> EskalasiResponse:
    return EskalasiResponse(
        id=esc.id,
        proyek_id=esc.proyek_id,
        nama_proyek=esc.proyek.nama_proyek if esc.proyek else None,
        kontraktor_pelaksana=esc.proyek.kontraktor_pelaksana if esc.proyek else None,
        aduan_id=esc.aduan_id,
        dibuat_oleh=esc.dibuat_oleh,
        nama_pembuat=esc.pembuat.nama if esc.pembuat else None,
        tanggal=esc.tanggal,
        jenis=esc.jenis,
        catatan=esc.catatan,
        tenggat_respon=esc.tenggat_respon,
        status=esc.status,
        respon_kontraktor=esc.respon_kontraktor,
        tanggal_respon=esc.tanggal_respon,
        created_at=esc.created_at,
        updated_at=esc.updated_at,
    )


@router.get("/proyek/{id}/eskalasi", response_model=List[Union[EskalasiResponse, EskalasiPublicSummary]])
def list_project_escalations(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_optional_current_user),
):
    """Riwayat eskalasi kontraktor untuk proyek tertentu (ringkasan publik untuk warga, lengkap untuk dinas pemilik/pimpinan)."""
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    rows = (
        db.query(EskalasiKontraktor)
        .options(joinedload(EskalasiKontraktor.proyek), joinedload(EskalasiKontraktor.pembuat))
        .filter(EskalasiKontraktor.proyek_id == id)
        .order_by(EskalasiKontraktor.created_at.desc())
        .all()
    )

    is_owner_or_pimpinan = bool(
        current_user
        and (
            current_user.role == UserRole.pimpinan_instansi
            or (
                current_user.role == UserRole.admin_dinas
                and current_user.dinas_id is not None
                and current_user.dinas_id == proyek.dinas_id
            )
        )
    )
    if is_owner_or_pimpinan:
        return [_to_eskalasi_response(r) for r in rows]
    public_rows = [
        r for r in rows
        if r.status in (StatusEskalasi.terverifikasi, StatusEskalasi.direspon, StatusEskalasi.selesai)
    ]
    return [EskalasiPublicSummary.model_validate(r) for r in public_rows]


@router.get("/eskalasi", response_model=List[EskalasiResponse])
def list_all_escalations(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    """Daftar eskalasi kontraktor untuk dashboard dinas (milik dinas terkait) dan pimpinan."""
    query = db.query(EskalasiKontraktor).options(
        joinedload(EskalasiKontraktor.proyek),
        joinedload(EskalasiKontraktor.pembuat),
    )
    if current_user.role == UserRole.admin_dinas:
        if current_user.dinas_id is None:
            return []
        query = query.join(Proyek, EskalasiKontraktor.proyek_id == Proyek.id).filter(
            Proyek.dinas_id == current_user.dinas_id
        )
    rows = query.order_by(EskalasiKontraktor.created_at.desc()).all()
    return [_to_eskalasi_response(r) for r in rows]


@router.post("/proyek/{id}/eskalasi", response_model=EskalasiResponse, status_code=status.HTTP_201_CREATED)
def create_project_escalation(
    id: int,
    req: EskalasiCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    """Membuat eskalasi teguran ke kontraktor pelaksana proyek."""
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Hanya admin dinas pemilik proyek atau pimpinan yang berwenang membuat eskalasi kontraktor.",
    )

    if req.aduan_id is not None:
        aduan = db.query(LaporanMasyarakat).filter(
            LaporanMasyarakat.id == req.aduan_id,
            LaporanMasyarakat.proyek_id == proyek.id,
        ).first()
        if not aduan:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="aduan_id tidak ditemukan pada proyek ini.",
            )

    esc = EskalasiKontraktor(
        proyek_id=proyek.id,
        aduan_id=req.aduan_id,
        dibuat_oleh=current_user.id,
        tanggal=req.tanggal or today_wib(),
        jenis=req.jenis,
        catatan=req.catatan.strip(),
        tenggat_respon=req.tenggat_respon,
    )
    db.add(esc)
    db.commit()
    db.refresh(esc)

    # Notifikasi warga subscriber melalui dispatcher yang sudah ada
    pesan_notif = (
        f"Tindak Lanjut Proyek: Dinas menerbitkan {req.jenis.value.replace('_', ' ')} "
        f"kepada kontraktor pada proyek '{proyek.nama_proyek}'."
    )
    background_tasks.add_task(
        send_project_update_notifications,
        proyek_id=proyek.id,
        pesan=pesan_notif,
        exclude_user_id=current_user.id,
    )

    esc_loaded = (
        db.query(EskalasiKontraktor)
        .options(joinedload(EskalasiKontraktor.proyek), joinedload(EskalasiKontraktor.pembuat))
        .filter(EskalasiKontraktor.id == esc.id)
        .first()
    )
    return _to_eskalasi_response(esc_loaded)


@router.patch("/eskalasi/{eskalasi_id}", response_model=EskalasiResponse)
def update_escalation_status(
    eskalasi_id: int,
    req: EskalasiUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    """Memperbarui status tindak lanjut dan respon kontraktor atas eskalasi."""
    esc = (
        db.query(EskalasiKontraktor)
        .options(joinedload(EskalasiKontraktor.proyek), joinedload(EskalasiKontraktor.pembuat))
        .filter(EskalasiKontraktor.id == eskalasi_id)
        .first()
    )
    if not esc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Data eskalasi tidak ditemukan.")

    if esc.proyek:
        ensure_dinas_ownership(
            current_user,
            esc.proyek.dinas_id,
            "Hanya admin dinas pemilik proyek atau pimpinan yang berwenang memperbarui eskalasi ini.",
        )

    esc.status = req.status
    if req.respon_kontraktor is not None:
        esc.respon_kontraktor = req.respon_kontraktor.strip()
    if req.tanggal_respon is not None:
        esc.tanggal_respon = req.tanggal_respon
    elif req.status.value in ("direspon", "selesai") and esc.tanggal_respon is None:
        esc.tanggal_respon = datetime.now(timezone.utc)

    db.commit()
    db.refresh(esc)
    return _to_eskalasi_response(esc)
