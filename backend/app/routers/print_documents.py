from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import ensure_dinas_ownership, require_roles
from app.models.project import EskalasiKontraktor, JenisEskalasi, Proyek
from app.models.user import User, UserRole
from app.services.print_document_service import build_rapor_evaluasi, build_surat_teguran

router = APIRouter(tags=["Dokumen Cetak"])

PRINT_ROLES = [UserRole.admin_dinas, UserRole.pimpinan_instansi]


@router.get("/eskalasi/{eskalasi_id}/surat-teguran")
def get_surat_teguran_kontraktor(
    eskalasi_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(PRINT_ROLES)),
):
    """Data siap cetak Surat Teguran Resmi Kontraktor (hanya eskalasi teguran_tertulis)."""
    esc = (
        db.query(EskalasiKontraktor)
        .options(
            joinedload(EskalasiKontraktor.pembuat),
            joinedload(EskalasiKontraktor.proyek).joinedload(Proyek.dinas),
            joinedload(EskalasiKontraktor.proyek).joinedload(Proyek.wilayah),
            joinedload(EskalasiKontraktor.proyek).joinedload(Proyek.desa),
            joinedload(EskalasiKontraktor.proyek).joinedload(Proyek.tahapan_list),
        )
        .filter(EskalasiKontraktor.id == eskalasi_id)
        .first()
    )
    if not esc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Data eskalasi tidak ditemukan.")
    if esc.proyek is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek terkait eskalasi tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        esc.proyek.dinas_id,
        "Hanya admin dinas pemilik proyek atau pimpinan yang berwenang mencetak surat teguran ini.",
    )
    if esc.jenis != JenisEskalasi.teguran_tertulis:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Surat Teguran Resmi hanya dapat dicetak untuk eskalasi berjenis teguran_tertulis.",
        )

    return build_surat_teguran(esc, current_user=current_user)


@router.get("/proyek/{id}/rapor-evaluasi")
def get_rapor_evaluasi_proyek(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(PRINT_ROLES)),
):
    """Data siap cetak Rapor Evaluasi Proyek untuk rapat OPD/Musrenbang."""
    proyek = (
        db.query(Proyek)
        .options(
            joinedload(Proyek.dinas),
            joinedload(Proyek.wilayah),
            joinedload(Proyek.desa),
            joinedload(Proyek.tahapan_list),
        )
        .filter(Proyek.id == id)
        .first()
    )
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Hanya admin dinas pemilik proyek atau pimpinan yang berwenang mencetak rapor proyek ini.",
    )

    return build_rapor_evaluasi(proyek, current_user=current_user, db=db)
