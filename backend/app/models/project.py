import enum
from sqlalchemy import (
    Column, BigInteger, String, Integer, SmallInteger, Numeric,
    Date, DateTime, Enum, ForeignKey, Text, Boolean, JSON, TypeDecorator
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base, PK_BIGINT

class ProyekKategori(str, enum.Enum):
    jalan = "jalan"
    taman = "taman"
    drainase = "drainase"
    jembatan = "jembatan"
    gedung_publik = "gedung_publik"
    lainnya = "lainnya"

    @classmethod
    def _missing_(cls, value):
        val_str = str(value).lower().strip()
        if val_str in ("fasilitas", "fasilitas_publik", "gedung", "gedung publik", "fasilitas publik"):
            return cls.gedung_publik
        if val_str in ("jembatan", "bridge"):
            return cls.jembatan
        return super()._missing_(value)

class ProyekStatus(str, enum.Enum):
    planned = "planned"
    scheduled = "scheduled"
    berjalan = "berjalan"
    in_progress = "in_progress"
    selesai = "selesai"
    completed = "completed"
    tertunda = "tertunda"
    dalam_peninjauan_ulang = "dalam_peninjauan_ulang"
    ditangguhkan = "ditangguhkan"
    suspended = "suspended"

    # Aliases
    direncanakan = "planned"
    rencana = "planned"
    akan_dimulai = "scheduled"

    @classmethod
    def _missing_(cls, value):
        val_str = str(value).lower().strip()
        if val_str in ("direncanakan", "rencana", "plan", "planned"):
            return cls.planned
        if val_str in ("akan_dimulai", "akan dimulai", "schedule", "scheduled", "terjadwal"):
            return cls.scheduled
        if val_str in ("in_progress", "inprogress", "sedang_berjalan", "berjalan"):
            return cls.berjalan
        if val_str in ("completed", "selesai", "done", "finish"):
            return cls.selesai
        if val_str in ("suspended", "ditangguhkan", "pause", "hold"):
            return cls.ditangguhkan
        if val_str in ("pending", "review", "peninjauan"):
            return cls.dalam_peninjauan_ulang

        import logging
        logger = logging.getLogger(__name__)
        logger.warning(
            f"[ProyekStatus Validation Warning] Nilai status '{value}' tidak dikenali. "
            f"Daftar status resmi yang diizinkan: {[s.value for s in cls]}"
        )
        raise ValueError(
            f"Status proyek '{value}' tidak valid. Pilihan status resmi: "
            f"{[s.value for s in cls]}"
        )

class ProyekStatusType(TypeDecorator):
    """Map DB enum values (including legacy aliases like 'rencana') to ProyekStatus."""

    impl = Enum(
        "rencana",
        "direncanakan",
        "planned",
        "scheduled",
        "berjalan",
        "in_progress",
        "selesai",
        "completed",
        "tertunda",
        "dalam_peninjauan_ulang",
        "ditangguhkan",
        "suspended",
        name="proyekstatus",
    )
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, ProyekStatus):
            return value.value
        return ProyekStatus(str(value)).value

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return ProyekStatus(value)


class MediaType(str, enum.Enum):
    foto = "foto"
    video = "video"

class Proyek(Base):
    __tablename__ = "proyek"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    nama_proyek = Column(String(200), nullable=False, index=True)
    kategori = Column(Enum(ProyekKategori), nullable=False, index=True)
    deskripsi = Column(Text, nullable=True)
    latitude = Column(Numeric(9, 6), nullable=False)
    longitude = Column(Numeric(9, 6), nullable=False)
    wilayah_id = Column(BigInteger, ForeignKey("wilayah_administratif.id", ondelete="RESTRICT"), nullable=False, index=True)
    desa_id = Column(BigInteger, ForeignKey("wilayah_administratif.id", ondelete="SET NULL"), nullable=True, index=True)
    dinas_id = Column(BigInteger, ForeignKey("dinas.id", ondelete="RESTRICT"), nullable=False, index=True)
    anggaran = Column(Numeric(18, 2), nullable=True)
    status = Column(ProyekStatusType(), nullable=False, default=ProyekStatus.berjalan, index=True)
    progres_persen = Column(SmallInteger, nullable=False, default=0)
    tanggal_mulai = Column(Date, nullable=False)
    estimasi_selesai = Column(Date, nullable=False)
    tanggal_kontrak_terbit = Column(Date, nullable=True)
    tanggal_mulai_rencana = Column(Date, nullable=True)
    tanggal_input_sistem = Column(DateTime, server_default=func.now(), nullable=False)
    radius_dampak_meter = Column(Integer, nullable=False, default=1500)
    jalur_terdampak = Column(Text, nullable=True)
    dibuat_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    kode_proyek = Column(String(50), nullable=True, unique=True, index=True)
    kode_akses = Column(String(100), nullable=True)
    pejabat_pembuat_komitmen = Column(String(200), nullable=True)
    kontraktor_pelaksana = Column(String(200), nullable=True)
    konsultan_pengawas = Column(String(200), nullable=True)
    kepala_mandor = Column(String(200), nullable=True)
    nomor_kontrak_lpse = Column(String(150), nullable=True)
    sumber_dana = Column(String(150), nullable=True)
    foto_url = Column(Text, nullable=True)
    is_published = Column(Boolean, default=False, nullable=False, server_default='0', index=True)
    is_seed = Column(Boolean, default=False, nullable=False, server_default='0', index=True)
    last_delay_notified_status = Column(String(50), nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    @property
    def lead_time_hari(self):
        """Lead Time Advantage: tanggal_mulai_rencana - tanggal_input_sistem"""
        if self.tanggal_mulai_rencana and self.tanggal_input_sistem:
            t_input = self.tanggal_input_sistem.date() if hasattr(self.tanggal_input_sistem, 'date') else self.tanggal_input_sistem
            return (self.tanggal_mulai_rencana - t_input).days
        return None

    wilayah = relationship("WilayahAdministratif", foreign_keys=[wilayah_id], back_populates="proyek_list")
    desa = relationship("WilayahAdministratif", foreign_keys=[desa_id])
    dinas = relationship("Dinas", back_populates="proyek_list")
    creator = relationship("User", foreign_keys=[dibuat_oleh])
    tahapan_list = relationship("TahapanProgres", back_populates="proyek", cascade="all, delete-orphan", order_by="TahapanProgres.tanggal_pencatatan.asc()")
    revisi_jadwal_list = relationship("RiwayatRevisiJadwal", back_populates="proyek", cascade="all, delete-orphan", order_by="RiwayatRevisiJadwal.waktu.desc()")
    eskalasi_list = relationship("EskalasiKontraktor", back_populates="proyek", cascade="all, delete-orphan", order_by="EskalasiKontraktor.created_at.desc()")
    dokumentasi_list = relationship("DokumentasiProyek", back_populates="proyek", cascade="all, delete-orphan", order_by="DokumentasiProyek.created_at.desc()")
    laporan_list = relationship("LaporanMasyarakat", back_populates="proyek", cascade="all, delete-orphan")
    subscription_list = relationship("SubscriptionNotifikasi", back_populates="proyek", cascade="all, delete-orphan")
    ratings = relationship("RatingKepuasan", back_populates="proyek", cascade="all, delete-orphan")
    rute_alternatif = relationship("RekomendasiRute", back_populates="proyek", cascade="all, delete-orphan")
    evaluasi_list = relationship("EvaluasiPembangunan", back_populates="proyek", cascade="all, delete-orphan")

class JenisEskalasi(str, enum.Enum):
    teguran_lisan = "teguran_lisan"
    teguran_tertulis = "teguran_tertulis"
    lainnya = "lainnya"


class StatusEskalasi(str, enum.Enum):
    terkirim = "terkirim"
    terverifikasi = "terverifikasi"
    direspon = "direspon"
    selesai = "selesai"


class TahapanProgres(Base):
    __tablename__ = "tahapan_progres"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    nama_tahap = Column(String(150), nullable=False)
    progres_persen = Column(SmallInteger, nullable=False)
    bobot_persen = Column(SmallInteger, nullable=False, default=0, server_default="0")
    tanggal_rencana_mulai = Column(Date, nullable=True)
    tanggal_rencana_selesai = Column(Date, nullable=True)
    tanggal_realisasi_mulai = Column(Date, nullable=True)
    tanggal_realisasi_selesai = Column(Date, nullable=True)
    catatan = Column(Text, nullable=True)
    dicatat_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    tanggal_pencatatan = Column(DateTime, server_default=func.now(), nullable=False)

    proyek = relationship("Proyek", back_populates="tahapan_list")
    pencatat = relationship("User", foreign_keys=[dicatat_oleh])
    dokumentasi_list = relationship("DokumentasiProyek", back_populates="tahapan")
    revisi_jadwal_list = relationship("RiwayatRevisiJadwal", back_populates="tahapan", cascade="all, delete-orphan")


class RiwayatRevisiJadwal(Base):
    __tablename__ = "riwayat_revisi_jadwal"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    tahapan_id = Column(BigInteger, ForeignKey("tahapan_progres.id", ondelete="CASCADE"), nullable=False, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    tanggal_lama = Column(String(64), nullable=False)
    tanggal_baru = Column(String(64), nullable=False)
    alasan = Column(Text, nullable=False)
    diubah_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    waktu = Column(DateTime, server_default=func.now(), nullable=False)

    tahapan = relationship("TahapanProgres", back_populates="revisi_jadwal_list")
    proyek = relationship("Proyek", back_populates="revisi_jadwal_list")
    pengubah = relationship("User", foreign_keys=[diubah_oleh])


class EskalasiKontraktor(Base):
    __tablename__ = "eskalasi_kontraktor"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    aduan_id = Column(BigInteger, ForeignKey("laporan_masyarakat.id", ondelete="SET NULL"), nullable=True, index=True)
    dibuat_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    tanggal = Column(Date, nullable=False)
    jenis = Column(Enum(JenisEskalasi), nullable=False, default=JenisEskalasi.teguran_lisan)
    catatan = Column(Text, nullable=False)
    tenggat_respon = Column(Date, nullable=True)
    status = Column(Enum(StatusEskalasi), nullable=False, default=StatusEskalasi.terkirim, index=True)
    respon_kontraktor = Column(Text, nullable=True)
    tanggal_respon = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    proyek = relationship("Proyek", back_populates="eskalasi_list")
    pembuat = relationship("User", foreign_keys=[dibuat_oleh])
    aduan = relationship("LaporanMasyarakat", foreign_keys=[aduan_id])

class DokumentasiProyek(Base):
    __tablename__ = "dokumentasi_proyek"

    judul = Column(String(200), nullable=True)
    deskripsi = Column(Text, nullable=True)

    @property
    def nama_tahap(self):
        return self.tahapan.nama_tahap if self.tahapan else None

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True, index=True)
    proyek_id = Column(BigInteger, ForeignKey("proyek.id", ondelete="CASCADE"), nullable=False, index=True)
    tahapan_id = Column(BigInteger, ForeignKey("tahapan_progres.id", ondelete="SET NULL"), nullable=True)
    tipe_media = Column(Enum(MediaType), nullable=False)
    url_file = Column(String(500), nullable=False)
    ukuran_file = Column(Integer, nullable=True)
    diunggah_oleh = Column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    proyek = relationship("Proyek", back_populates="dokumentasi_list")
    tahapan = relationship("TahapanProgres", back_populates="dokumentasi_list")
    pengunggah = relationship("User", foreign_keys=[diunggah_oleh])


class AnalisisDokumentasi(Base):
    __tablename__ = "analisis_dokumentasi"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True)
    dokumentasi_id = Column(BigInteger, ForeignKey("dokumentasi_proyek.id", ondelete="CASCADE"), nullable=False)
    kunci = Column(String(64), unique=True)
    tahapan_id = Column(BigInteger)
    nama_tahap = Column(String(150))
    progres_persen = Column(SmallInteger)
    model = Column(String(150), nullable=False)
    versi_instruksi = Column(String(64), nullable=False)
    status = Column(String(16), nullable=False)
    hasil = Column(JSON(none_as_null=True))
    kode_error = Column(SmallInteger)
    created_at = Column(DateTime, nullable=False)
    verifikasi = relationship(
        "VerifikasiDokumentasi",
        order_by="VerifikasiDokumentasi.id.desc()",
        passive_deletes=True,
        cascade="all, delete-orphan",
    )


class VerifikasiDokumentasi(Base):
    __tablename__ = "verifikasi_dokumentasi"

    id = Column(PK_BIGINT, primary_key=True, autoincrement=True)
    analisis_id = Column(BigInteger, ForeignKey("analisis_dokumentasi.id", ondelete="CASCADE"), nullable=False)
    petugas_id = Column(BigInteger, nullable=False)
    nama_petugas = Column(String(200), nullable=False)
    keputusan = Column(String(30), nullable=False)
    alasan = Column(String(1000), nullable=False)
    created_at = Column(DateTime, nullable=False)
