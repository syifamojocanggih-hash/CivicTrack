import enum
from sqlalchemy import (
    Column,
    BigInteger,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base, PK_BIGINT


class StatusPengajuan(str, enum.Enum):
    menunggu = "menunggu"
    disetujui = "disetujui"
    ditolak = "ditolak"


class PengajuanPerubahanApbd(Base):
    __tablename__ = "pengajuan_perubahan_apbd"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    pending_key = Column(BigInteger, unique=True, nullable=True)
    diajukan_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    perubahan_json = Column(JSON, nullable=False)
    alasan = Column(Text, nullable=False)
    status = Column(Enum(StatusPengajuan), nullable=False, default=StatusPengajuan.menunggu, index=True)
    diputuskan_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    alasan_keputusan = Column(Text, nullable=True)
    diputuskan_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    proyek = relationship("Proyek")
    pengaju = relationship("User", foreign_keys=[diajukan_oleh])
    pemutus = relationship("User", foreign_keys=[diputuskan_oleh])


class PengajuanRevisiJadwal(Base):
    __tablename__ = "pengajuan_revisi_jadwal"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    pending_key = Column(BigInteger, unique=True, nullable=True)
    diajukan_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    target_lama = Column(Date, nullable=False)
    target_baru = Column(Date, nullable=False)
    alasan = Column(Text, nullable=False)
    lampiran_url = Column(String(500), nullable=True)
    status = Column(Enum(StatusPengajuan), nullable=False, default=StatusPengajuan.menunggu, index=True)
    diputuskan_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    alasan_keputusan = Column(Text, nullable=True)
    diputuskan_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    proyek = relationship("Proyek")
    pengaju = relationship("User", foreign_keys=[diajukan_oleh])
    pemutus = relationship("User", foreign_keys=[diputuskan_oleh])


class ApprovalAuditLog(Base):
    __tablename__ = "approval_audit_log"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    entitas = Column(String(32), nullable=False, index=True)  # 'apbd' | 'revisi_jadwal' | 'evaluasi_fho'
    entitas_id = Column(BigInteger, nullable=False, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    status_lama = Column(String(40), nullable=True)
    status_baru = Column(String(40), nullable=False)
    alasan = Column(Text, nullable=True)
    dilakukan_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    nama_pelaku = Column(String(200), nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    proyek = relationship("Proyek")
    pelaku = relationship("User", foreign_keys=[dilakukan_oleh])
