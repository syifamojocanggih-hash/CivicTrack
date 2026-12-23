import json
from datetime import datetime, timedelta, timezone
from hashlib import sha256

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import ensure_dinas_ownership, require_roles
from app.core.limiter import limiter
from app.models.project import (
    AnalisisDokumentasi,
    DokumentasiProyek,
    MediaType,
    Proyek,
    VerifikasiDokumentasi,
)
from app.models.user import User, UserRole
from app.schemas.vision import VisionHistory, VisionResult, ReviewInput, Review, VisionFinding
from app.services.vision_service import INSTRUCTIONS, analyze_photo, prepare_photo

router = APIRouter(prefix="/proyek", tags=["Vision AI"])
PATH = "/{id}/dokumentasi/{dok_id}/analisis"
PROMPT_VERSION = sha256(INSTRUCTIONS.encode()).hexdigest()


def authorized_document(
    id: int, dok_id: int, db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
) -> DokumentasiProyek:
    doc = db.query(DokumentasiProyek).filter_by(id=dok_id, proyek_id=id).first()
    if not doc or not doc.proyek:
        raise HTTPException(404, "Dokumentasi tidak ditemukan.")
    ensure_dinas_ownership(current_user, doc.proyek.dinas_id, "Dokumentasi milik dinas lain.")
    if doc.tahapan and doc.tahapan.proyek_id != id:
        raise HTTPException(422, "Tahapan tidak sesuai dengan proyek.")
    return doc


def snapshot(doc: DokumentasiProyek) -> dict:
    stage = doc.tahapan
    fields = dict(
        dokumentasi_id=doc.id, tahapan_id=doc.tahapan_id,
        nama_tahap=stage.nama_tahap if stage else None,
        progres_persen=stage.progres_persen if stage else None,
        model=settings.GROQ_VISION_MODEL, versi_instruksi=PROMPT_VERSION,
    )
    kategori_val = doc.proyek.kategori.value if hasattr(doc.proyek.kategori, "value") else str(doc.proyek.kategori)
    # Each uploaded file has an immutable UUID path.
    context = json.dumps([doc.url_file, kategori_val, fields], sort_keys=True)
    return dict(**fields, kunci=sha256(context.encode()).hexdigest())


@router.get(PATH, response_model=list[VisionHistory])
def history(doc: DokumentasiProyek = Depends(authorized_document), db: Session = Depends(get_db)):
    key = snapshot(doc)["kunci"]
    rows = db.query(AnalisisDokumentasi).options(
        selectinload(AnalisisDokumentasi.verifikasi)
    ).filter_by(dokumentasi_id=doc.id).order_by(
        AnalisisDokumentasi.id.desc()
    ).all()
    return [
        VisionHistory.model_validate(row).model_copy(update={"terkini": row.kunci == key})
        for row in rows
    ]


@router.post(PATH, response_model=VisionResult,
             description="Kirim salinan foto dan konteks tahap ke Groq untuk tinjauan petugas.")
@limiter.limit("5/minute")
def analyze_documentation(
    request: Request, doc: DokumentasiProyek = Depends(authorized_document),
    db: Session = Depends(get_db),
):
    if doc.tipe_media != MediaType.foto:
        raise HTTPException(422, "Analisis hanya tersedia untuk berkas foto.")
    fields = snapshot(doc)
    active = db.query(AnalisisDokumentasi).filter_by(kunci=fields["kunci"])
    previous = active.first()
    if previous and previous.status == "selesai":
        return VisionResult.model_validate(previous.hasil)
    if not settings.VISION_ENABLED or not settings.GROQ_API_KEY.strip():
        raise HTTPException(503, "Vision AI belum diaktifkan atau kunci API belum tersedia.")
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if previous:
        # Release abandoned reservations only, never a successful result.
        expired = active.filter(
            AnalisisDokumentasi.id == previous.id,
            AnalisisDokumentasi.status == "memproses",
            AnalisisDokumentasi.created_at < now - timedelta(minutes=5),
        ).update(dict(kunci=None, status="gagal", kode_error=504), synchronize_session=False)
        if not expired:
            raise HTTPException(409, "Foto sedang diperiksa. Muat ulang riwayat sebentar lagi.")

    photo = prepare_photo(doc.proyek_id, doc.url_file)
    row = AnalisisDokumentasi(**fields, status="memproses", created_at=now)
    db.add(row)
    try:
        # A unique key also prevents duplicate provider calls across workers.
        db.flush()
        row_id = row.id
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Pemeriksaan sudah dimulai. Muat ulang riwayat.") from None

    kategori_val = doc.proyek.kategori.value if hasattr(doc.proyek.kategori, "value") else str(doc.proyek.kategori)
    pending = db.query(AnalisisDokumentasi).filter_by(id=row_id, status="memproses")
    try:
        result = analyze_photo(photo, fields["nama_tahap"], fields["progres_persen"], kategori=kategori_val)
    except HTTPException as error:
        pending.update(dict(kunci=None, status="gagal", kode_error=error.status_code))
        db.commit()
        raise
    if not pending.update(dict(status="selesai", hasil=result.model_dump())):
        raise HTTPException(409, "Pemeriksaan kedaluwarsa. Muat ulang riwayat.")
    db.commit()
    return result


@router.post(PATH + "/{analisis_id}/verifikasi", response_model=Review, status_code=201)
def record_review(
    analisis_id: int, body: ReviewInput, doc: DokumentasiProyek = Depends(authorized_document),
    user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
    db: Session = Depends(get_db),
):
    row = db.query(AnalisisDokumentasi).filter_by(
        id=analisis_id, dokumentasi_id=doc.id
    ).with_for_update().first()
    if not row:
        raise HTTPException(404, "Hasil pemeriksaan tidak ditemukan.")
    if row.status != "selesai" or row.kunci != snapshot(doc)["kunci"]:
        raise HTTPException(409, "Hasil belum selesai atau tahapan berubah. Muat ulang riwayat.")
    latest = db.query(VerifikasiDokumentasi).filter_by(analisis_id=row.id).order_by(
        VerifikasiDokumentasi.id.desc()
    ).with_for_update().first()
    if (latest.id if latest else None) != body.sebelumnya:
        raise HTTPException(409, "Keputusan petugas sudah berubah. Muat ulang riwayat.")
    review = VerifikasiDokumentasi(
        analisis_id=row.id, petugas_id=user.id, nama_petugas=user.nama,
        keputusan=body.keputusan, alasan=body.alasan,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(review)
    db.commit()
    return review


@router.get("/vision/temuan", response_model=list[VisionFinding])
def monitor(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles([UserRole.pimpinan_instansi])),
):
    rows = db.query(AnalisisDokumentasi, DokumentasiProyek).join(
        DokumentasiProyek, AnalisisDokumentasi.dokumentasi_id == DokumentasiProyek.id
    ).options(
        selectinload(AnalisisDokumentasi.verifikasi),
        joinedload(DokumentasiProyek.tahapan),
        joinedload(DokumentasiProyek.proyek).joinedload(Proyek.dinas),
    ).filter(AnalisisDokumentasi.status == "selesai").order_by(AnalisisDokumentasi.id.desc())
    findings = []
    for row, doc in rows:
        if row.kunci != snapshot(doc)["kunci"]:
            continue
        findings.append(VisionFinding(
            proyek_id=doc.proyek_id, nama_proyek=doc.proyek.nama_proyek,
            dinas=doc.proyek.dinas.nama_dinas if doc.proyek.dinas else "Dinas belum tercatat",
            url_file=doc.url_file, judul=doc.judul,
            analisis=VisionHistory.model_validate(row).model_copy(update={"terkini": True}),
        ))
    return findings
