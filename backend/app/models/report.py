import enum
from sqlalchemy import Column, BigInteger, String, Text, SmallInteger, DateTime, Enum, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base, PK_BIGINT

class LaporanStatus(str, enum.Enum):
    baru = "baru"
    diproses = "diproses"
    ditanggapi = "ditanggapi"
    terverifikasi = "terverifikasi"
    ditindaklanjuti = "ditindaklanjuti"
    ditolak = "ditolak"

    @classmethod
    def _missing_(cls, value):
        val = str(value).lower().strip()
        if val == "diajukan":
            return cls.baru
        return super()._missing_(value)


class LaporanKategori(str, enum.Enum):
    umum = "umum"
    keterlambatan = "keterlambatan"
    kualitas = "kualitas"
    keselamatan = "keselamatan"
    lainnya = "lainnya"


# Status aduan yang dihitung masih aktif (belum selesai ditanggapi/ditolak dinas).
# `ditanggapi` dan `ditindaklanjuti` merupakan status selesai dalam alur CivicTrack
# (lihat reply_report & mapping frontend), sehingga warga dapat melapor kembali
# setelah aduan sebelumnya selesai atau ditolak.
ACTIVE_LAPORAN_STATUSES = (
    LaporanStatus.baru,
    LaporanStatus.diproses,
    LaporanStatus.terverifikasi,
)


class LaporanMasyarakat(Base):
    __tablename__ = "laporan_masyarakat"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    kategori = Column(Enum(LaporanKategori), nullable=False, default=LaporanKategori.umum, server_default="umum", index=True)
    judul = Column(String(160), nullable=True)
    isi_laporan = Column(Text, nullable=False)
    status_tindak_lanjut = Column(Enum(LaporanStatus), nullable=False, default=LaporanStatus.baru)
    tanggapan_dinas = Column(Text, nullable=True)
    ditanggapi_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    diverifikasi_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    diverifikasi_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    proyek = relationship("Proyek", back_populates="laporan_list")
    pelapor = relationship("User", foreign_keys=[user_id])
    penanggap = relationship("User", foreign_keys=[ditanggapi_oleh])
    verifikator = relationship("User", foreign_keys=[diverifikasi_oleh])
    status_logs = relationship(
        "LaporanStatusLog",
        back_populates="laporan",
        order_by="LaporanStatusLog.created_at.asc(), LaporanStatusLog.id.asc()",
        cascade="all, delete-orphan",
    )

    @property
    def nama_proyek(self) -> str:
        return self.proyek.nama_proyek if self.proyek else "Proyek Daerah"


class LaporanStatusLog(Base):
    __tablename__ = "laporan_status_log"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    laporan_id = Column(BigInteger, ForeignKey("laporan_masyarakat.id", ondelete="CASCADE"), nullable=False, index=True)
    status_dari = Column(String(32), nullable=True)
    status_ke = Column(String(32), nullable=False)
    catatan_tanggapan = Column(Text, nullable=False)
    diubah_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    nama_petugas = Column(String(200), nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    laporan = relationship("LaporanMasyarakat", back_populates="status_logs")
    pengubah = relationship("User", foreign_keys=[diubah_oleh])

class RatingKepuasan(Base):
    __tablename__ = "rating_kepuasan"
    __table_args__ = (
        UniqueConstraint("user_id", "proyek_id", name="uk_user_proyek_rating"),
    )

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    skor = Column(SmallInteger, nullable=False) # 1 - 5
    komentar = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    proyek = relationship("Proyek", back_populates="ratings")
    user = relationship("User", foreign_keys=[user_id])
