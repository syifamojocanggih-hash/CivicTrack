import os
import uuid
import shutil
from urllib.parse import urlparse
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import require_roles, ensure_dinas_ownership
from app.models.user import User, UserRole
from app.models.project import Proyek, TahapanProgres, DokumentasiProyek, MediaType
from app.schemas.project import DokumentasiResponse

from app.core.file_security import validate_and_process_media_upload

router = APIRouter(prefix="/proyek", tags=["Dokumentasi Proyek"])

VIDEO_URL_EXTS = (".mp4", ".mov", ".webm", ".avi")


def validate_external_media_url(raw_url: str) -> tuple[str, MediaType]:
    cleaned = raw_url.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="URL berkas dokumentasi tidak boleh kosong."
        )
    if len(cleaned) > 500:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="URL berkas dokumentasi terlalu panjang (maksimal 500 karakter)."
        )
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="URL berkas tidak valid. Hanya tautan http:// atau https:// yang diizinkan."
        )
    path_lower = (parsed.path or "").lower()
    tipe_media = MediaType.video if path_lower.endswith(VIDEO_URL_EXTS) else MediaType.foto
    return cleaned, tipe_media


@router.post("/{id}/dokumentasi", response_model=DokumentasiResponse, status_code=status.HTTP_201_CREATED)
def upload_project_media(
    id: int,
    tahapan_id: Optional[int] = Form(None),
    judul: Optional[str] = Form(None),
    deskripsi: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    url_file: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi]))
):
    """
    Pengunggahan foto dan video perkembangan fisik proyek secara kronologis
    pada setiap tahapan linimasa (dari berkas perangkat atau tautan http/https).
    Dilengkapi validasi keamanan biner (magic bytes), ukuran, integritas media, dan validasi URL.
    """
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Anda tidak memiliki wewenang untuk mengunggah dokumentasi ke proyek milik dinas lain."
    )

    if tahapan_id:
        tahap = db.query(TahapanProgres).filter(
            TahapanProgres.id == tahapan_id,
            TahapanProgres.proyek_id == id
        ).first()
        if not tahap:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tahapan progres tidak cocok dengan proyek ini.")

    has_file = file is not None and bool(file.filename)
    has_url = bool(url_file and url_file.strip())

    if not has_file and not has_url:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Harap kirimkan berkas foto/video atau URL dokumentasi yang valid."
        )

    target_path: Optional[str] = None
    size_kb: Optional[int] = None

    if has_file and file is not None:
        # Validasi keamanan mendalam (ekstensi, MIME warning, magic bytes, Pillow verify, ukuran spesifik)
        tipe_media, content, ext, size_kb = validate_and_process_media_upload(file)

        # Simpan file ke direktori uploads
        upload_dir = os.path.join(os.getcwd(), settings.UPLOAD_DIR)
        os.makedirs(upload_dir, exist_ok=True)

        unique_name = f"proyek_{id}_{uuid.uuid4().hex}.{ext}"
        target_path = os.path.join(upload_dir, unique_name)

        try:
            with open(target_path, "wb") as buffer:
                buffer.write(content)
        except Exception as e:
            if os.path.exists(target_path):
                os.remove(target_path)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Gagal menyimpan berkas ke media storage: {str(e)}"
            )

        file_url = f"/uploads/{unique_name}"
    else:
        file_url, tipe_media = validate_external_media_url(url_file or "")

    try:
        dok = DokumentasiProyek(
            proyek_id=id,
            tahapan_id=tahapan_id,
            judul=judul.strip()[:200] if judul and judul.strip() else None,
            deskripsi=deskripsi.strip() if deskripsi and deskripsi.strip() else None,
            tipe_media=tipe_media,
            url_file=file_url,
            ukuran_file=size_kb,
            diunggah_oleh=current_user.id
        )
        db.add(dok)
        db.commit()
        db.refresh(dok)
    except Exception:
        db.rollback()
        if target_path and os.path.exists(target_path):
            os.remove(target_path)
        raise

    return dok

@router.get("/{id}/dokumentasi", response_model=List[DokumentasiResponse])
def get_project_documentation(id: int, db: Session = Depends(get_db)):
    """Mengambil seluruh dokumentasi galeri foto dan video proyek."""
    return db.query(DokumentasiProyek).filter(
        DokumentasiProyek.proyek_id == id
    ).order_by(DokumentasiProyek.created_at.desc()).all()
