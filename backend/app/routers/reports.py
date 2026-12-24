from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload
from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles, ensure_dinas_ownership
from app.core.profanity import contains_profanity, sanitize_profanity
from app.core.limiter import limiter
from app.models.user import User, UserRole
from app.models.project import Proyek
from app.models.report import (
    LaporanMasyarakat,
    LaporanStatusLog,
    LaporanStatus,
    LaporanKategori,
    ACTIVE_LAPORAN_STATUSES,
)
from app.schemas.report import (
    LaporanCreate,
    LaporanTanggapi,
    LaporanVerifikasiRequest,
    LaporanResponse,
    LaporanStatusLogResponse,
)

MIN_RESPONSE_LEN_BY_STATUS = {
    LaporanStatus.baru: 10,
    LaporanStatus.diproses: 15,
    LaporanStatus.ditanggapi: 20,
}

router = APIRouter(tags=["Laporan Masyarakat"])

@router.post("/proyek/{id}/laporan", response_model=LaporanResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/10minute")
def submit_report(
    request: Request,
    id: int,
    req: LaporanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Formulir interaktif bagi warga untuk mengirim keluhan/masukan proyek.
    Memvalidasi panjang teks (10-2000 karakter non-spasi), menyaring kata kasar,
    serta menerapkan rate limiting (maksimal 5 laporan per 10 menit per user/IP).
    """
    if current_user.role in (UserRole.admin_dinas, UserRole.pimpinan_instansi):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akun pemerintah/admin dinas tidak diperbolehkan membuat pengaduan warga.",
        )

    proyek = db.query(Proyek).filter(Proyek.id == id).first()
    if not proyek:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyek tidak ditemukan.")

    # Aturan: 1 proyek maksimal 1 pengaduan AKTIF (baru/diproses/terverifikasi) per warga
    existing_laporan = (
        db.query(LaporanMasyarakat)
        .filter(
            LaporanMasyarakat.proyek_id == id,
            LaporanMasyarakat.user_id == current_user.id,
            LaporanMasyarakat.status_tindak_lanjut.in_(ACTIVE_LAPORAN_STATUSES),
        )
        .first()
    )
    if existing_laporan:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Anda sudah memiliki aduan aktif untuk proyek ini. Silakan gunakan fitur edit pengaduan jika belum ditanggapi dinas."
        )

    # Sensor / filter kata kasar di server untuk judul dan uraian
    cleaned_judul = sanitize_profanity(req.judul.strip()) if req.judul else None
    cleaned_content = sanitize_profanity(req.isi_laporan.strip())

    laporan = LaporanMasyarakat(
        proyek_id=id,
        user_id=current_user.id,
        kategori=req.kategori,
        judul=cleaned_judul,
        isi_laporan=cleaned_content,
        status_tindak_lanjut=LaporanStatus.baru
    )
    db.add(laporan)
    try:
        db.flush()
        db.add(
            LaporanStatusLog(
                laporan_id=laporan.id,
                status_dari=None,
                status_ke=LaporanStatus.baru.value,
                catatan_tanggapan="Aduan warga diterima sistem dan menunggu telaah dinas terkait.",
                diubah_oleh=current_user.id,
                nama_petugas=current_user.nama or "Warga",
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Anda sudah memiliki aduan aktif untuk proyek ini. Silakan muat ulang halaman.",
        )
    db.refresh(laporan)

    return laporan

@router.get("/laporan", response_model=List[LaporanResponse])
def get_all_reports(
    proyek_id: Optional[int] = None,
    status_tindak_lanjut: Optional[LaporanStatus] = None,
    db: Session = Depends(get_db),
):
    """
    Mengambil semua laporan/aduan masyarakat lintas proyek untuk dashboard dinas,
    diurutkan dari yang terbaru (created_at DESC).
    """
    query = db.query(LaporanMasyarakat).options(
        joinedload(LaporanMasyarakat.proyek),
        joinedload(LaporanMasyarakat.pelapor),
        joinedload(LaporanMasyarakat.penanggap),
    )
    if proyek_id:
        query = query.filter(LaporanMasyarakat.proyek_id == proyek_id)
    if status_tindak_lanjut:
        query = query.filter(LaporanMasyarakat.status_tindak_lanjut == status_tindak_lanjut)
    return query.order_by(LaporanMasyarakat.created_at.desc()).all()

@router.get("/proyek/{id}/laporan", response_model=List[LaporanResponse])
def get_project_reports(id: int, db: Session = Depends(get_db)):
    """Mengambil daftar laporan masyarakat pada proyek tertentu."""
    return db.query(LaporanMasyarakat).options(
        joinedload(LaporanMasyarakat.proyek),
        joinedload(LaporanMasyarakat.pelapor),
        joinedload(LaporanMasyarakat.penanggap),
    ).filter(
        LaporanMasyarakat.proyek_id == id
    ).order_by(LaporanMasyarakat.created_at.desc()).all()

@router.get("/laporan/saya", response_model=List[LaporanResponse])
def get_my_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mengambil seluruh aduan milik pengguna yang sedang login."""
    return (
        db.query(LaporanMasyarakat)
        .options(
            joinedload(LaporanMasyarakat.proyek),
            joinedload(LaporanMasyarakat.pelapor),
            joinedload(LaporanMasyarakat.penanggap),
        )
        .filter(LaporanMasyarakat.user_id == current_user.id)
        .order_by(LaporanMasyarakat.created_at.desc(), LaporanMasyarakat.id.desc())
        .all()
    )


@router.get("/proyek/{id}/laporan/aktif-saya", response_model=Optional[LaporanResponse])
def get_my_active_report_for_project(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cek apakah pengguna yang sedang login memiliki aduan aktif pada proyek tertentu."""
    return (
        db.query(LaporanMasyarakat)
        .options(
            joinedload(LaporanMasyarakat.proyek),
            joinedload(LaporanMasyarakat.pelapor),
            joinedload(LaporanMasyarakat.penanggap),
        )
        .filter(
            LaporanMasyarakat.proyek_id == id,
            LaporanMasyarakat.user_id == current_user.id,
            LaporanMasyarakat.status_tindak_lanjut.in_(ACTIVE_LAPORAN_STATUSES),
        )
        .order_by(LaporanMasyarakat.created_at.desc(), LaporanMasyarakat.id.desc())
        .first()
    )


@router.get("/laporan/{report_id}", response_model=LaporanResponse)
def get_report_detail(report_id: int, db: Session = Depends(get_db)):
    """Mengambil detail satu laporan/aduan masyarakat beserta respons dinas."""
    laporan = db.query(LaporanMasyarakat).options(
        joinedload(LaporanMasyarakat.proyek),
        joinedload(LaporanMasyarakat.pelapor),
        joinedload(LaporanMasyarakat.penanggap),
    ).filter(LaporanMasyarakat.id == report_id).first()
    if not laporan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan.")
    return laporan

@router.put("/laporan/{report_id}", response_model=LaporanResponse)
def update_report(
    report_id: int,
    req: LaporanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Warga mengedit isi pengaduan miliknya SEBELUM ditanggapi oleh dinas.
    Jika dinas sudah memberikan tanggapan atau status bukan 'baru', pengaduan terkunci.
    """
    laporan = db.query(LaporanMasyarakat).options(
        joinedload(LaporanMasyarakat.proyek),
        joinedload(LaporanMasyarakat.pelapor),
        joinedload(LaporanMasyarakat.penanggap),
    ).filter(LaporanMasyarakat.id == report_id).first()

    if not laporan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan.")

    if laporan.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak memiliki izin untuk mengedit pengaduan ini."
        )

    if laporan.tanggapan_dinas is not None or laporan.status_tindak_lanjut != LaporanStatus.baru:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pengaduan tidak dapat diedit karena sudah ditanggapi atau sedang diproses oleh dinas teknis."
        )

    cleaned_content = sanitize_profanity(req.isi_laporan.strip())
    laporan.isi_laporan = cleaned_content
    if req.judul is not None:
        laporan.judul = sanitize_profanity(req.judul.strip()) if req.judul.strip() else None
    if req.kategori is not None:
        laporan.kategori = req.kategori

    db.commit()
    db.refresh(laporan)
    return laporan

@router.put("/laporan/{report_id}/tanggapi", response_model=LaporanResponse)
def reply_report(
    report_id: int,
    req: LaporanTanggapi,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi]))
):
    """
    Admin dinas menanggapi secara resmi aduan warga
    dan memperbarui status tindak lanjut ('baru', 'diproses', 'ditanggapi', 'ditolak').
    """
    laporan = db.query(LaporanMasyarakat).options(
        joinedload(LaporanMasyarakat.proyek),
        joinedload(LaporanMasyarakat.pelapor),
        joinedload(LaporanMasyarakat.penanggap),
    ).filter(LaporanMasyarakat.id == report_id).first()
    if not laporan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan.")

    if laporan.proyek:
        ensure_dinas_ownership(
            current_user,
            laporan.proyek.dinas_id,
            "Anda tidak memiliki wewenang untuk menanggapi pengaduan proyek milik dinas lain."
        )

    status_lama = laporan.status_tindak_lanjut
    status_baru = req.status_tindak_lanjut
    catatan_bersih = req.tanggapan_dinas.strip()

    # Cegah mundur dari Selesai (ditanggapi) kembali ke Diterima (baru)
    if status_lama == LaporanStatus.ditanggapi and status_baru == LaporanStatus.baru:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Status aduan yang sudah selesai tidak dapat dikembalikan ke Diterima.",
        )

    # Validasi panjang tanggapan minimal per tahap proses
    min_len = MIN_RESPONSE_LEN_BY_STATUS.get(status_baru, 5)
    if len(catatan_bersih) < min_len:
        label_map = {
            LaporanStatus.baru: "Diterima",
            LaporanStatus.diproses: "Diproses",
            LaporanStatus.ditanggapi: "Selesai",
        }
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Tanggapan untuk status '{label_map.get(status_baru, status_baru.value)}' minimal {min_len} karakter.",
        )

    # Cegah entri duplikat tanpa perubahan
    if status_lama == status_baru and (laporan.tanggapan_dinas or "").strip() == catatan_bersih:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tidak ada perubahan status atau isi tanggapan untuk disimpan.",
        )

    laporan.status_tindak_lanjut = status_baru
    laporan.tanggapan_dinas = catatan_bersih
    laporan.ditanggapi_oleh = current_user.id

    db.add(
        LaporanStatusLog(
            laporan_id=laporan.id,
            status_dari=status_lama.value if status_lama else None,
            status_ke=status_baru.value,
            catatan_tanggapan=catatan_bersih,
            diubah_oleh=current_user.id,
            nama_petugas=current_user.nama or "Petugas Dinas",
        )
    )

    db.commit()
    db.refresh(laporan)

    return laporan


@router.get("/laporan/{report_id}/riwayat", response_model=List[LaporanStatusLogResponse])
def get_report_history(
    report_id: int,
    db: Session = Depends(get_db),
):
    """Mengambil riwayat kronologis tanggapan per proses untuk sebuah aduan."""
    laporan = db.query(LaporanMasyarakat).filter(LaporanMasyarakat.id == report_id).first()
    if not laporan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan.")

    return (
        db.query(LaporanStatusLog)
        .filter(LaporanStatusLog.laporan_id == report_id)
        .order_by(LaporanStatusLog.created_at.asc(), LaporanStatusLog.id.asc())
        .all()
    )


@router.put("/laporan/{report_id}/verifikasi", response_model=LaporanResponse)
def verify_report(
    report_id: int,
    req: LaporanVerifikasiRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles([UserRole.admin_dinas, UserRole.pimpinan_instansi])),
):
    """
    Admin dinas pemilik proyek atau pimpinan memverifikasi aduan warga (terutama aduan keterlambatan).
    Aduan yang belum terverifikasi tidak boleh mengubah status keterlambatan proyek.
    """
    if req.status_tindak_lanjut not in (LaporanStatus.terverifikasi, LaporanStatus.ditindaklanjuti, LaporanStatus.ditolak):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Status verifikasi harus berupa 'terverifikasi', 'ditindaklanjuti', atau 'ditolak'.",
        )

    laporan = db.query(LaporanMasyarakat).options(
        joinedload(LaporanMasyarakat.proyek),
        joinedload(LaporanMasyarakat.pelapor),
        joinedload(LaporanMasyarakat.penanggap),
    ).filter(LaporanMasyarakat.id == report_id).first()
    if not laporan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Laporan tidak ditemukan.")

    if laporan.proyek:
        ensure_dinas_ownership(
            current_user,
            laporan.proyek.dinas_id,
            "Anda tidak memiliki wewenang memverifikasi pengaduan proyek milik dinas lain.",
        )

    laporan.status_tindak_lanjut = req.status_tindak_lanjut
    laporan.tanggapan_dinas = req.tanggapan_dinas.strip()
    laporan.ditanggapi_oleh = current_user.id
    laporan.diverifikasi_oleh = current_user.id
    laporan.diverifikasi_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(laporan)
    return laporan

