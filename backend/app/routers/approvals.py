import os
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import ensure_dinas_ownership, get_current_user, require_roles
from app.core.file_security import validate_and_process_media_upload
from app.models.approval import (
    ApprovalAuditLog,
    PengajuanPerubahanApbd,
    PengajuanRevisiJadwal,
    StatusPengajuan,
)
from app.models.evaluation import (
    DokumentasiEvaluasi,
    EvaluasiPembangunan,
    EvaluasiStatus,
    EvaluasiStatusLog,
)
from app.models.notification import Notifikasi, SubscriptionNotifikasi
from app.models.project import MediaType, Proyek, TahapanProgres
from app.models.user import User, UserRole
from app.schemas.approval import (
    ApbdPengajuanCreate,
    ApbdPengajuanResponse,
    ApprovalSummaryResponse,
    FhoJadwalRequest,
    FhoKeputusanPimpinanRequest,
    FhoKonfirmasiWargaRequest,
    KeputusanPengajuanRequest,
    RevisiJadwalPengajuanResponse,
    RevisiJadwalPublikItem,
)

router = APIRouter(tags=["Persetujuan & Alur FHO"])


def _now_utc_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _log_audit(
    db: Session,
    *,
    entitas: str,
    entitas_id: int,
    proyek_id: int,
    status_lama: Optional[str],
    status_baru: str,
    alasan: Optional[str],
    actor: User,
) -> None:
    db.add(
        ApprovalAuditLog(
            entitas=entitas,
            entitas_id=entitas_id,
            proyek_id=proyek_id,
            status_lama=status_lama,
            status_baru=status_baru,
            alasan=alasan,
            dilakukan_oleh=actor.id,
            nama_pelaku=actor.nama or actor.email,
            created_at=_now_utc_naive(),
        )
    )


def _notify_users(
    db: Session,
    *,
    user_ids: List[int],
    proyek_id: int,
    pesan: str,
    exclude_user_id: Optional[int] = None,
) -> None:
    clean_msg = (pesan or "").strip()[:255]
    if not clean_msg:
        return
    seen = set()
    for uid in user_ids:
        if uid is None or uid == exclude_user_id or uid in seen:
            continue
        seen.add(uid)
        db.add(
            Notifikasi(
                user_id=uid,
                proyek_id=proyek_id,
                pesan=clean_msg,
                is_read=False,
            )
        )


def _pimpinan_ids(db: Session) -> List[int]:
    rows = db.query(User.id).filter(User.role == UserRole.pimpinan_instansi).all()
    return [r[0] for r in rows]


def _dinas_admin_ids(db: Session, dinas_id: Optional[int]) -> List[int]:
    if dinas_id is None:
        return []
    rows = (
        db.query(User.id)
        .filter(User.role == UserRole.admin_dinas, User.dinas_id == dinas_id)
        .all()
    )
    return [r[0] for r in rows]


def _subscriber_ids(db: Session, proyek_id: int) -> List[int]:
    rows = (
        db.query(SubscriptionNotifikasi.user_id)
        .filter(SubscriptionNotifikasi.proyek_id == proyek_id)
        .all()
    )
    return [r[0] for r in rows]


def _to_apbd_response(row: PengajuanPerubahanApbd) -> ApbdPengajuanResponse:
    return ApbdPengajuanResponse(
        id=row.id,
        proyek_id=row.proyek_id,
        nama_proyek=row.proyek.nama_proyek if row.proyek else None,
        diajukan_oleh=row.diajukan_oleh,
        nama_pengaju=row.pengaju.nama if row.pengaju else None,
        perubahan_json=row.perubahan_json or {},
        alasan=row.alasan,
        status=row.status.value if hasattr(row.status, "value") else str(row.status),
        diputuskan_oleh=row.diputuskan_oleh,
        nama_pemutus=row.pemutus.nama if row.pemutus else None,
        alasan_keputusan=row.alasan_keputusan,
        diputuskan_at=row.diputuskan_at,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _to_revisi_response(row: PengajuanRevisiJadwal) -> RevisiJadwalPengajuanResponse:
    return RevisiJadwalPengajuanResponse(
        id=row.id,
        proyek_id=row.proyek_id,
        nama_proyek=row.proyek.nama_proyek if row.proyek else None,
        diajukan_oleh=row.diajukan_oleh,
        nama_pengaju=row.pengaju.nama if row.pengaju else None,
        target_lama=row.target_lama,
        target_baru=row.target_baru,
        alasan=row.alasan,
        lampiran_url=row.lampiran_url,
        status=row.status.value if hasattr(row.status, "value") else str(row.status),
        diputuskan_oleh=row.diputuskan_oleh,
        nama_pemutus=row.pemutus.nama if row.pemutus else None,
        alasan_keputusan=row.alasan_keputusan,
        diputuskan_at=row.diputuskan_at,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _save_upload_file(prefix: str, entity_id: int, file: UploadFile) -> tuple[MediaType, str]:
    tipe_media, content, ext, _ = validate_and_process_media_upload(file)
    upload_dir = os.path.join(os.getcwd(), settings.UPLOAD_DIR)
    os.makedirs(upload_dir, exist_ok=True)
    unique_name = f"{prefix}_{entity_id}_{uuid.uuid4().hex}.{ext}"
    target_path = os.path.join(upload_dir, unique_name)
    try:
        with open(target_path, "wb") as buf:
            buf.write(content)
    except Exception as exc:
        if os.path.exists(target_path):
            os.remove(target_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Gagal menyimpan berkas: {exc}",
        )
    return tipe_media, f"/uploads/{unique_name}"


# ==============================================================================
# RINGKASAN ANTREAN PERSETUJUAN (PIMPINAN)
# ==============================================================================

@router.get("/persetujuan/ringkasan", response_model=ApprovalSummaryResponse)
def get_approval_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.pimpinan_instansi, UserRole.admin_dinas])),
):
    apbd_q = db.query(PengajuanPerubahanApbd).filter(
        PengajuanPerubahanApbd.status == StatusPengajuan.menunggu
    )
    rev_q = db.query(PengajuanRevisiJadwal).filter(
        PengajuanRevisiJadwal.status == StatusPengajuan.menunggu
    )
    fho_q = db.query(EvaluasiPembangunan).filter(
        EvaluasiPembangunan.status == EvaluasiStatus.perbaikan_selesai
    )
    if current_user.role == UserRole.admin_dinas:
        if current_user.dinas_id is None:
            return ApprovalSummaryResponse(
                apbd_menunggu=0,
                revisi_jadwal_menunggu=0,
                fho_menunggu_pimpinan=0,
                total_menunggu=0,
            )
        apbd_q = apbd_q.join(Proyek, PengajuanPerubahanApbd.proyek_id == Proyek.id).filter(
            Proyek.dinas_id == current_user.dinas_id
        )
        rev_q = rev_q.join(Proyek, PengajuanRevisiJadwal.proyek_id == Proyek.id).filter(
            Proyek.dinas_id == current_user.dinas_id
        )
        fho_q = fho_q.join(Proyek, EvaluasiPembangunan.proyek_id == Proyek.id).filter(
            Proyek.dinas_id == current_user.dinas_id
        )

    apbd_cnt = apbd_q.count()
    rev_cnt = rev_q.count()
    fho_cnt = fho_q.count()
    return ApprovalSummaryResponse(
        apbd_menunggu=apbd_cnt,
        revisi_jadwal_menunggu=rev_cnt,
        fho_menunggu_pimpinan=fho_cnt,
        total_menunggu=apbd_cnt + rev_cnt,
    )


# ==============================================================================
# ALUR B: PERSETUJUAN PERUBAHAN APBD
# ==============================================================================

@router.post(
    "/proyek/{id}/apbd/pengajuan",
    response_model=ApbdPengajuanResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_apbd_change_request(
    id: int,
    req: ApbdPengajuanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas])),
):
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Hanya Admin Dinas pemilik proyek yang dapat mengajukan perubahan APBD.",
    )

    # Susun diff perubahan (tidak langsung mengubah proyek!)
    changes: dict = {}
    if req.anggaran is not None:
        old_val = float(proyek.anggaran) if proyek.anggaran is not None else 0.0
        new_val = float(req.anggaran)
        if abs(new_val - old_val) > 0.01:
            changes["anggaran"] = {
                "lama": old_val,
                "baru": new_val,
                "selisih": new_val - old_val,
            }
    if req.sumber_dana is not None and req.sumber_dana.strip():
        old_sd = (proyek.sumber_dana or "").strip() if hasattr(proyek, "sumber_dana") else ""
        new_sd = req.sumber_dana.strip()
        if new_sd != old_sd:
            changes["sumber_dana"] = {"lama": old_sd, "baru": new_sd}
    if req.nomor_kontrak_lpse is not None and req.nomor_kontrak_lpse.strip():
        old_nk = (proyek.nomor_kontrak_lpse or "").strip() if hasattr(proyek, "nomor_kontrak_lpse") else ""
        new_nk = req.nomor_kontrak_lpse.strip()
        if new_nk != old_nk:
            changes["nomor_kontrak_lpse"] = {"lama": old_nk, "baru": new_nk}

    if not changes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tidak ada nilai APBD yang berubah untuk diajukan.",
        )

    existing_pending = (
        db.query(PengajuanPerubahanApbd)
        .filter(
            PengajuanPerubahanApbd.proyek_id == id,
            PengajuanPerubahanApbd.status == StatusPengajuan.menunggu,
        )
        .first()
    )
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Sudah ada 1 pengajuan perubahan APBD yang menunggu persetujuan pada proyek ini.",
        )

    row = PengajuanPerubahanApbd(
        proyek_id=id,
        pending_key=id,
        diajukan_oleh=current_user.id,
        perubahan_json=changes,
        alasan=req.alasan,
        status=StatusPengajuan.menunggu,
    )
    db.add(row)
    try:
        db.flush()
        _log_audit(
            db,
            entitas="apbd",
            entitas_id=row.id,
            proyek_id=id,
            status_lama=None,
            status_baru="menunggu",
            alasan=req.alasan,
            actor=current_user,
        )
        _notify_users(
            db,
            user_ids=_pimpinan_ids(db),
            proyek_id=id,
            pesan=f"Pengajuan perubahan APBD menunggu persetujuan pada proyek '{proyek.nama_proyek}'.",
            exclude_user_id=current_user.id,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Sudah ada 1 pengajuan perubahan APBD yang menunggu persetujuan pada proyek ini.",
        ) from None

    loaded = (
        db.query(PengajuanPerubahanApbd)
        .options(
            joinedload(PengajuanPerubahanApbd.proyek),
            joinedload(PengajuanPerubahanApbd.pengaju),
            joinedload(PengajuanPerubahanApbd.pemutus),
        )
        .filter(PengajuanPerubahanApbd.id == row.id)
        .first()
    )
    return _to_apbd_response(loaded)


@router.get("/apbd/pengajuan", response_model=List[ApbdPengajuanResponse])
def list_apbd_change_requests(
    status_filter: Optional[StatusPengajuan] = None,
    proyek_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    q = db.query(PengajuanPerubahanApbd).options(
        joinedload(PengajuanPerubahanApbd.proyek),
        joinedload(PengajuanPerubahanApbd.pengaju),
        joinedload(PengajuanPerubahanApbd.pemutus),
    )
    if current_user.role == UserRole.admin_dinas:
        if current_user.dinas_id is None:
            return []
        q = q.join(Proyek, PengajuanPerubahanApbd.proyek_id == Proyek.id).filter(
            Proyek.dinas_id == current_user.dinas_id
        )
    if status_filter is not None:
        q = q.filter(PengajuanPerubahanApbd.status == status_filter)
    if proyek_id is not None:
        q = q.filter(PengajuanPerubahanApbd.proyek_id == proyek_id)
    rows = q.order_by(PengajuanPerubahanApbd.created_at.desc(), PengajuanPerubahanApbd.id.desc()).all()
    return [_to_apbd_response(r) for r in rows]


@router.post("/apbd/pengajuan/{pid}/keputusan", response_model=ApbdPengajuanResponse)
def decide_apbd_change_request(
    pid: int,
    req: KeputusanPengajuanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.pimpinan_instansi])),
):
    alasan_clean = (req.alasan or "").strip()
    if req.keputusan == "tolak" and len(alasan_clean) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Penolakan wajib disertai alasan minimal 10 karakter.",
        )

    row = (
        db.query(PengajuanPerubahanApbd)
        .filter(PengajuanPerubahanApbd.id == pid)
        .with_for_update()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Pengajuan perubahan APBD tidak ditemukan.")

    if row.diajukan_oleh == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak boleh menyetujui atau menolak pengajuan yang Anda buat sendiri.",
        )

    if row.status != StatusPengajuan.menunggu:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Pengajuan ini sudah diproses sebelumnya dengan status '{row.status.value}'.",
        )

    proyek = db.query(Proyek).filter(Proyek.id == row.proyek_id).with_for_update().first()
    if not proyek:
        raise HTTPException(status_code=404, detail="Proyek terkait tidak ditemukan.")

    status_lama = row.status.value
    now = _now_utc_naive()
    row.pending_key = None
    row.diputuskan_oleh = current_user.id
    row.alasan_keputusan = alasan_clean or ("Disetujui oleh Pimpinan." if req.keputusan == "setujui" else "")
    row.diputuskan_at = now

    if req.keputusan == "setujui":
        row.status = StatusPengajuan.disetujui
        changes = row.perubahan_json or {}
        summary_parts = []
        if "anggaran" in changes:
            new_ang = changes["anggaran"]["baru"]
            old_ang = changes["anggaran"]["lama"]
            proyek.anggaran = Decimal(str(new_ang))
            summary_parts.append(f"Pagu Rp {int(old_ang):,} → Rp {int(new_ang):,}".replace(",", "."))
        if "sumber_dana" in changes and hasattr(proyek, "sumber_dana"):
            proyek.sumber_dana = changes["sumber_dana"]["baru"]
            summary_parts.append(f"Sumber dana diperbarui")
        if "nomor_kontrak_lpse" in changes and hasattr(proyek, "nomor_kontrak_lpse"):
            proyek.nomor_kontrak_lpse = changes["nomor_kontrak_lpse"]["baru"]
            summary_parts.append(f"Nomor kontrak diperbarui")

        # Catat ke tahapan_progres agar tetap muncul di riwayat-apbd publik
        catatan_riwayat = f"{'; '.join(summary_parts)}. Alasan: {row.alasan}".strip()
        db.add(
            TahapanProgres(
                proyek_id=proyek.id,
                nama_tahap="Perubahan Data APBD",
                progres_persen=int(proyek.progres_persen or 0),
                bobot_persen=0,
                catatan=catatan_riwayat,
                dicatat_oleh=current_user.id,
                tanggal_pencatatan=now,
            )
        )
        _notify_users(
            db,
            user_ids=[row.diajukan_oleh],
            proyek_id=proyek.id,
            pesan=f"Perubahan APBD proyek '{proyek.nama_proyek}' telah disetujui Pimpinan.",
            exclude_user_id=current_user.id,
        )
        _notify_users(
            db,
            user_ids=_subscriber_ids(db, proyek.id),
            proyek_id=proyek.id,
            pesan=f"Pembaruan APBD disetujui pada proyek '{proyek.nama_proyek}'.",
            exclude_user_id=current_user.id,
        )
    else:
        row.status = StatusPengajuan.ditolak
        _notify_users(
            db,
            user_ids=[row.diajukan_oleh],
            proyek_id=proyek.id,
            pesan=f"Perubahan APBD proyek '{proyek.nama_proyek}' ditolak. Alasan: {alasan_clean[:120]}",
            exclude_user_id=current_user.id,
        )

    _log_audit(
        db,
        entitas="apbd",
        entitas_id=row.id,
        proyek_id=proyek.id,
        status_lama=status_lama,
        status_baru=row.status.value,
        alasan=row.alasan_keputusan,
        actor=current_user,
    )
    db.commit()

    loaded = (
        db.query(PengajuanPerubahanApbd)
        .options(
            joinedload(PengajuanPerubahanApbd.proyek),
            joinedload(PengajuanPerubahanApbd.pengaju),
            joinedload(PengajuanPerubahanApbd.pemutus),
        )
        .filter(PengajuanPerubahanApbd.id == row.id)
        .first()
    )
    return _to_apbd_response(loaded)


@router.get("/proyek/{id}/apbd/riwayat-publik", response_model=List[dict])
def get_public_approved_apbd_history(id: int, db: Session = Depends(get_db)):
    """Publik: hanya mengembalikan perubahan APBD yang SUDAH disetujui."""
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan.")

    rows = (
        db.query(PengajuanPerubahanApbd)
        .filter(
            PengajuanPerubahanApbd.proyek_id == id,
            PengajuanPerubahanApbd.status == StatusPengajuan.disetujui,
        )
        .order_by(PengajuanPerubahanApbd.diputuskan_at.desc(), PengajuanPerubahanApbd.id.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "proyek_id": r.proyek_id,
            "perubahan": r.perubahan_json or {},
            "alasan": r.alasan,
            "diputuskan_at": r.diputuskan_at,
        }
        for r in rows
    ]


# ==============================================================================
# ALUR A: ESKALASI & REVISI JADWAL
# ==============================================================================

@router.post(
    "/proyek/{id}/revisi-jadwal/pengajuan",
    response_model=RevisiJadwalPengajuanResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_schedule_revision_request(
    id: int,
    target_baru: date = Form(...),
    alasan: str = Form(...),
    lampiran: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas])),
):
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan.")

    ensure_dinas_ownership(
        current_user,
        proyek.dinas_id,
        "Hanya Admin Dinas pemilik proyek yang dapat mengajukan revisi jadwal.",
    )

    alasan_clean = alasan.strip()
    if len(alasan_clean) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Alasan revisi jadwal wajib diisi minimal 10 karakter.",
        )

    if proyek.tanggal_mulai and target_baru < proyek.tanggal_mulai:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Target selesai baru tidak boleh lebih awal dari tanggal mulai proyek.",
        )

    if proyek.estimasi_selesai == target_baru:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Target selesai baru sama dengan jadwal saat ini.",
        )

    existing_pending = (
        db.query(PengajuanRevisiJadwal)
        .filter(
            PengajuanRevisiJadwal.proyek_id == id,
            PengajuanRevisiJadwal.status == StatusPengajuan.menunggu,
        )
        .first()
    )
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Sudah ada 1 pengajuan revisi jadwal yang menunggu persetujuan pada proyek ini.",
        )

    lampiran_url = None
    if lampiran is not None and lampiran.filename:
        _, lampiran_url = _save_upload_file("revisi", id, lampiran)

    row = PengajuanRevisiJadwal(
        proyek_id=id,
        pending_key=id,
        diajukan_oleh=current_user.id,
        target_lama=proyek.estimasi_selesai,
        target_baru=target_baru,
        alasan=alasan_clean,
        lampiran_url=lampiran_url,
        status=StatusPengajuan.menunggu,
    )
    db.add(row)
    try:
        db.flush()
        _log_audit(
            db,
            entitas="revisi_jadwal",
            entitas_id=row.id,
            proyek_id=id,
            status_lama=None,
            status_baru="menunggu",
            alasan=alasan_clean,
            actor=current_user,
        )
        _notify_users(
            db,
            user_ids=_pimpinan_ids(db),
            proyek_id=id,
            pesan=f"Pengajuan revisi jadwal menunggu persetujuan pada proyek '{proyek.nama_proyek}'.",
            exclude_user_id=current_user.id,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Sudah ada 1 pengajuan revisi jadwal yang menunggu persetujuan pada proyek ini.",
        ) from None

    loaded = (
        db.query(PengajuanRevisiJadwal)
        .options(
            joinedload(PengajuanRevisiJadwal.proyek),
            joinedload(PengajuanRevisiJadwal.pengaju),
            joinedload(PengajuanRevisiJadwal.pemutus),
        )
        .filter(PengajuanRevisiJadwal.id == row.id)
        .first()
    )
    return _to_revisi_response(loaded)


@router.get("/revisi-jadwal/pengajuan", response_model=List[RevisiJadwalPengajuanResponse])
def list_schedule_revision_requests(
    status_filter: Optional[StatusPengajuan] = None,
    proyek_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    q = db.query(PengajuanRevisiJadwal).options(
        joinedload(PengajuanRevisiJadwal.proyek),
        joinedload(PengajuanRevisiJadwal.pengaju),
        joinedload(PengajuanRevisiJadwal.pemutus),
    )
    if current_user.role == UserRole.admin_dinas:
        if current_user.dinas_id is None:
            return []
        q = q.join(Proyek, PengajuanRevisiJadwal.proyek_id == Proyek.id).filter(
            Proyek.dinas_id == current_user.dinas_id
        )
    if status_filter is not None:
        q = q.filter(PengajuanRevisiJadwal.status == status_filter)
    if proyek_id is not None:
        q = q.filter(PengajuanRevisiJadwal.proyek_id == proyek_id)
    rows = q.order_by(PengajuanRevisiJadwal.created_at.desc(), PengajuanRevisiJadwal.id.desc()).all()
    return [_to_revisi_response(r) for r in rows]


@router.post("/revisi-jadwal/pengajuan/{rid}/keputusan", response_model=RevisiJadwalPengajuanResponse)
def decide_schedule_revision_request(
    rid: int,
    req: KeputusanPengajuanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.pimpinan_instansi])),
):
    alasan_clean = (req.alasan or "").strip()
    if req.keputusan == "tolak" and len(alasan_clean) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Penolakan wajib disertai alasan minimal 10 karakter.",
        )

    row = (
        db.query(PengajuanRevisiJadwal)
        .filter(PengajuanRevisiJadwal.id == rid)
        .with_for_update()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Pengajuan revisi jadwal tidak ditemukan.")

    if row.diajukan_oleh == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak boleh menyetujui atau menolak pengajuan yang Anda buat sendiri.",
        )

    if row.status != StatusPengajuan.menunggu:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Pengajuan ini sudah diproses sebelumnya dengan status '{row.status.value}'.",
        )

    proyek = db.query(Proyek).filter(Proyek.id == row.proyek_id).with_for_update().first()
    if not proyek:
        raise HTTPException(status_code=404, detail="Proyek terkait tidak ditemukan.")

    status_lama = row.status.value
    now = _now_utc_naive()
    row.pending_key = None
    row.diputuskan_oleh = current_user.id
    row.alasan_keputusan = alasan_clean or ("Disetujui oleh Pimpinan." if req.keputusan == "setujui" else "")
    row.diputuskan_at = now

    if req.keputusan == "setujui":
        row.status = StatusPengajuan.disetujui
        proyek.estimasi_selesai = row.target_baru
        _notify_users(
            db,
            user_ids=[row.diajukan_oleh],
            proyek_id=proyek.id,
            pesan=f"Revisi jadwal proyek '{proyek.nama_proyek}' disetujui ({row.target_lama} → {row.target_baru}).",
            exclude_user_id=current_user.id,
        )
        _notify_users(
            db,
            user_ids=_subscriber_ids(db, proyek.id),
            proyek_id=proyek.id,
            pesan=f"Target selesai '{proyek.nama_proyek}' diubah dari {row.target_lama} ke {row.target_baru}.",
            exclude_user_id=current_user.id,
        )
    else:
        row.status = StatusPengajuan.ditolak
        _notify_users(
            db,
            user_ids=[row.diajukan_oleh],
            proyek_id=proyek.id,
            pesan=f"Revisi jadwal proyek '{proyek.nama_proyek}' ditolak. Alasan: {alasan_clean[:120]}",
            exclude_user_id=current_user.id,
        )

    _log_audit(
        db,
        entitas="revisi_jadwal",
        entitas_id=row.id,
        proyek_id=proyek.id,
        status_lama=status_lama,
        status_baru=row.status.value,
        alasan=row.alasan_keputusan,
        actor=current_user,
    )
    db.commit()

    loaded = (
        db.query(PengajuanRevisiJadwal)
        .options(
            joinedload(PengajuanRevisiJadwal.proyek),
            joinedload(PengajuanRevisiJadwal.pengaju),
            joinedload(PengajuanRevisiJadwal.pemutus),
        )
        .filter(PengajuanRevisiJadwal.id == row.id)
        .first()
    )
    return _to_revisi_response(loaded)


@router.get("/proyek/{id}/revisi-jadwal/publik", response_model=List[RevisiJadwalPublikItem])
def get_public_approved_schedule_revisions(id: int, db: Session = Depends(get_db)):
    """Publik: hanya menampilkan revisi jadwal yang SUDAH disetujui."""
    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=404, detail="Proyek tidak ditemukan.")

    rows = (
        db.query(PengajuanRevisiJadwal)
        .filter(
            PengajuanRevisiJadwal.proyek_id == id,
            PengajuanRevisiJadwal.status == StatusPengajuan.disetujui,
        )
        .order_by(PengajuanRevisiJadwal.diputuskan_at.desc(), PengajuanRevisiJadwal.id.desc())
        .all()
    )
    return [
        RevisiJadwalPublikItem(
            id=r.id,
            proyek_id=r.proyek_id,
            target_lama=r.target_lama,
            target_baru=r.target_baru,
            alasan=r.alasan,
            ringkasan=f"Target selesai diubah dari {r.target_lama.isoformat()} ke {r.target_baru.isoformat()}",
            diputuskan_at=r.diputuskan_at,
        )
        for r in rows
    ]


# ==============================================================================
# ALUR C: BUKTI PERBAIKAN EVALUASI CACAT (FHO)
# Status: dilaporkan/menunggu_verifikasi -> dijadwalkan -> perbaikan_selesai -> ditutup
# Disanggah / dikembalikan -> dijadwalkan
# ==============================================================================

@router.patch("/evaluasi/{eval_id}/jadwal")
def schedule_fho_repair(
    eval_id: int,
    req: FhoJadwalRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas])),
):
    evaluasi = db.query(EvaluasiPembangunan).filter(EvaluasiPembangunan.id == eval_id).with_for_update().first()
    if not evaluasi:
        raise HTTPException(status_code=404, detail="Evaluasi tidak ditemukan.")

    proyek = db.query(Proyek).filter(Proyek.id == evaluasi.proyek_id).first()
    if proyek:
        ensure_dinas_ownership(
            current_user,
            proyek.dinas_id,
            "Hanya Admin Dinas pemilik proyek yang dapat menjadwalkan perbaikan FHO.",
        )

    allowed_from = {EvaluasiStatus.dilaporkan, EvaluasiStatus.menunggu_verifikasi, EvaluasiStatus.terverifikasi_perlu_tindak_lanjut}
    if evaluasi.status not in allowed_from:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Evaluasi dengan status '{evaluasi.status.value}' tidak dapat dijadwalkan ulang dari endpoint ini.",
        )

    status_lama = evaluasi.status.value
    evaluasi.status = EvaluasiStatus.dijadwalkan
    evaluasi.ditinjau_oleh = current_user.id

    db.add(
        EvaluasiStatusLog(
            evaluasi_id=evaluasi.id,
            status_sebelumnya=status_lama,
            status_baru=EvaluasiStatus.dijadwalkan.value,
            diubah_oleh=current_user.id,
            catatan=req.catatan.strip(),
        )
    )
    _log_audit(
        db,
        entitas="evaluasi_fho",
        entitas_id=evaluasi.id,
        proyek_id=evaluasi.proyek_id,
        status_lama=status_lama,
        status_baru=EvaluasiStatus.dijadwalkan.value,
        alasan=req.catatan.strip(),
        actor=current_user,
    )
    db.commit()
    return {"id": evaluasi.id, "status": evaluasi.status.value, "catatan": req.catatan.strip()}


@router.post("/evaluasi/{eval_id}/bukti-sesudah")
def submit_fho_after_proof(
    eval_id: int,
    catatan: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas])),
):
    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Foto sesudah perbaikan wajib diunggah.",
        )
    catatan_clean = catatan.strip()
    if len(catatan_clean) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Catatan penyelesaian perbaikan minimal 10 karakter.",
        )

    evaluasi = db.query(EvaluasiPembangunan).filter(EvaluasiPembangunan.id == eval_id).with_for_update().first()
    if not evaluasi:
        raise HTTPException(status_code=404, detail="Evaluasi tidak ditemukan.")

    proyek = db.query(Proyek).filter(Proyek.id == evaluasi.proyek_id).first()
    if proyek:
        ensure_dinas_ownership(
            current_user,
            proyek.dinas_id,
            "Hanya Admin Dinas pemilik proyek yang dapat mengunggah bukti perbaikan FHO.",
        )

    if evaluasi.status != EvaluasiStatus.dijadwalkan:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Unggah bukti sesudah hanya diperbolehkan saat status evaluasi 'dijadwalkan'.",
        )

    tipe_media, file_url = _save_upload_file("fho_after", eval_id, file)
    if tipe_media != MediaType.foto:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Bukti sesudah perbaikan harus berupa berkas foto (JPG, PNG, atau WebP).",
        )

    status_lama = evaluasi.status.value
    now = _now_utc_naive()

    db.add(
        DokumentasiEvaluasi(
            evaluasi_id=evaluasi.id,
            tipe_media=tipe_media,
            url_file=file_url,
            jenis_bukti="sesudah",
        )
    )
    evaluasi.status = EvaluasiStatus.perbaikan_selesai
    evaluasi.ditinjau_oleh = current_user.id
    evaluasi.perbaikan_selesai_at = now
    evaluasi.konfirmasi_warga = None
    evaluasi.alasan_warga = None
    evaluasi.konfirmasi_warga_at = None

    db.add(
        EvaluasiStatusLog(
            evaluasi_id=evaluasi.id,
            status_sebelumnya=status_lama,
            status_baru=EvaluasiStatus.perbaikan_selesai.value,
            diubah_oleh=current_user.id,
            catatan=catatan_clean,
        )
    )
    _log_audit(
        db,
        entitas="evaluasi_fho",
        entitas_id=evaluasi.id,
        proyek_id=evaluasi.proyek_id,
        status_lama=status_lama,
        status_baru=EvaluasiStatus.perbaikan_selesai.value,
        alasan=catatan_clean,
        actor=current_user,
    )
    nama_proyek = proyek.nama_proyek if proyek else "Proyek"
    _notify_users(
        db,
        user_ids=[evaluasi.user_id] + _pimpinan_ids(db),
        proyek_id=evaluasi.proyek_id,
        pesan=f"Perbaikan evaluasi cacat pada '{nama_proyek}' selesai. Mohon tinjau bukti sebelum & sesudah.",
        exclude_user_id=current_user.id,
    )
    db.commit()
    return {
        "id": evaluasi.id,
        "status": evaluasi.status.value,
        "url_file": file_url,
        "perbaikan_selesai_at": now,
    }


@router.post("/evaluasi/{eval_id}/konfirmasi-warga")
def confirm_fho_by_reporter(
    eval_id: int,
    req: FhoKonfirmasiWargaRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    evaluasi = db.query(EvaluasiPembangunan).filter(EvaluasiPembangunan.id == eval_id).with_for_update().first()
    if not evaluasi:
        raise HTTPException(status_code=404, detail="Evaluasi tidak ditemukan.")

    if evaluasi.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya warga pelapor yang dapat memberikan konfirmasi hasil perbaikan.",
        )

    if evaluasi.status != EvaluasiStatus.perbaikan_selesai:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Konfirmasi warga hanya tersedia saat status 'perbaikan_selesai'.",
        )

    now = _now_utc_naive()
    if evaluasi.perbaikan_selesai_at and now > evaluasi.perbaikan_selesai_at + timedelta(days=7):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Batas waktu konfirmasi warga (7 hari sejak perbaikan selesai) telah berakhir.",
        )

    alasan_clean = (req.alasan or "").strip()
    if req.keputusan == "belum_beres" and len(alasan_clean) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Sanggahan 'Belum beres' wajib disertai alasan minimal 10 karakter.",
        )

    status_lama = evaluasi.status.value
    evaluasi.konfirmasi_warga = req.keputusan
    evaluasi.alasan_warga = alasan_clean or "Dikonfirmasi sudah beres oleh warga pelapor."
    evaluasi.konfirmasi_warga_at = now

    proyek = db.query(Proyek).filter(Proyek.id == evaluasi.proyek_id).first()
    nama_proyek = proyek.nama_proyek if proyek else "Proyek"

    if req.keputusan == "belum_beres":
        evaluasi.status = EvaluasiStatus.dijadwalkan
        db.add(
            EvaluasiStatusLog(
                evaluasi_id=evaluasi.id,
                status_sebelumnya=status_lama,
                status_baru=EvaluasiStatus.dijadwalkan.value,
                diubah_oleh=current_user.id,
                catatan=f"Disanggah warga pelapor (Belum beres): {alasan_clean}",
            )
        )
        _notify_users(
            db,
            user_ids=_dinas_admin_ids(db, proyek.dinas_id if proyek else None) + _pimpinan_ids(db),
            proyek_id=evaluasi.proyek_id,
            pesan=f"Warga menyanggah hasil perbaikan '{nama_proyek}'. Status kembali ke Dijadwalkan.",
            exclude_user_id=current_user.id,
        )
    else:
        db.add(
            EvaluasiStatusLog(
                evaluasi_id=evaluasi.id,
                status_sebelumnya=status_lama,
                status_baru=status_lama,
                diubah_oleh=current_user.id,
                catatan="Warga pelapor mengonfirmasi perbaikan sudah beres.",
            )
        )
        _notify_users(
            db,
            user_ids=_pimpinan_ids(db),
            proyek_id=evaluasi.proyek_id,
            pesan=f"Warga mengonfirmasi perbaikan '{nama_proyek}' sudah beres. Menunggu penutupan Pimpinan.",
            exclude_user_id=current_user.id,
        )

    _log_audit(
        db,
        entitas="evaluasi_fho",
        entitas_id=evaluasi.id,
        proyek_id=evaluasi.proyek_id,
        status_lama=status_lama,
        status_baru=evaluasi.status.value,
        alasan=evaluasi.alasan_warga,
        actor=current_user,
    )
    db.commit()
    return {
        "id": evaluasi.id,
        "status": evaluasi.status.value,
        "konfirmasi_warga": evaluasi.konfirmasi_warga,
        "alasan_warga": evaluasi.alasan_warga,
    }


@router.post("/evaluasi/{eval_id}/keputusan-pimpinan")
def decide_fho_by_pimpinan(
    eval_id: int,
    req: FhoKeputusanPimpinanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.pimpinan_instansi])),
):
    alasan_clean = (req.alasan or "").strip()
    if req.keputusan == "kembalikan" and len(alasan_clean) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Pengembalian laporan wajib disertai alasan minimal 10 karakter.",
        )

    evaluasi = db.query(EvaluasiPembangunan).filter(EvaluasiPembangunan.id == eval_id).with_for_update().first()
    if not evaluasi:
        raise HTTPException(status_code=404, detail="Evaluasi tidak ditemukan.")

    if evaluasi.status != EvaluasiStatus.perbaikan_selesai:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Keputusan Pimpinan hanya berlaku saat status 'perbaikan_selesai' (saat ini: '{evaluasi.status.value}').",
        )

    status_lama = evaluasi.status.value
    proyek = db.query(Proyek).filter(Proyek.id == evaluasi.proyek_id).first()
    nama_proyek = proyek.nama_proyek if proyek else "Proyek"

    if req.keputusan == "tutup":
        evaluasi.status = EvaluasiStatus.ditutup
        evaluasi.tanggal_verifikasi = date.today()
        note = alasan_clean or "Ditutup oleh Pimpinan setelah verifikasi bukti sebelum & sesudah."
        pesan = f"Laporan evaluasi cacat pada '{nama_proyek}' resmi ditutup oleh Pimpinan."
    else:
        evaluasi.status = EvaluasiStatus.dijadwalkan
        note = alasan_clean
        pesan = f"Perbaikan '{nama_proyek}' dikembalikan ke Dijadwalkan oleh Pimpinan. Alasan: {alasan_clean[:100]}"

    evaluasi.ditinjau_oleh = current_user.id
    db.add(
        EvaluasiStatusLog(
            evaluasi_id=evaluasi.id,
            status_sebelumnya=status_lama,
            status_baru=evaluasi.status.value,
            diubah_oleh=current_user.id,
            catatan=note,
        )
    )
    _log_audit(
        db,
        entitas="evaluasi_fho",
        entitas_id=evaluasi.id,
        proyek_id=evaluasi.proyek_id,
        status_lama=status_lama,
        status_baru=evaluasi.status.value,
        alasan=note,
        actor=current_user,
    )
    _notify_users(
        db,
        user_ids=_dinas_admin_ids(db, proyek.dinas_id if proyek else None) + [evaluasi.user_id],
        proyek_id=evaluasi.proyek_id,
        pesan=pesan,
        exclude_user_id=current_user.id,
    )
    db.commit()
    return {"id": evaluasi.id, "status": evaluasi.status.value, "catatan": note}
