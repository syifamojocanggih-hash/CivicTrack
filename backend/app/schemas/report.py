from typing import Optional
from datetime import datetime
from pydantic import BaseModel, Field, field_validator, ConfigDict
from app.models.report import LaporanStatus, LaporanKategori
from app.schemas.auth import PublicUserBrief

class LaporanCreate(BaseModel):
    kategori: LaporanKategori = LaporanKategori.umum
    judul: Optional[str] = Field(None, max_length=160, description="Judul ringkas laporan (opsional untuk kompatibilitas lama)")
    isi_laporan: str = Field(..., max_length=2000, description="Isi laporan/keluhan masyarakat")

    @field_validator("judul")
    @classmethod
    def validate_judul(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        clean = v.strip()
        if not clean:
            return None
        if len(clean) < 5:
            raise ValueError("Judul laporan minimal harus terdiri dari 5 karakter non-spasi.")
        if len(clean) > 160:
            raise ValueError("Judul laporan tidak boleh melebihi 160 karakter.")
        return clean

    @field_validator("isi_laporan")
    @classmethod
    def validate_isi_laporan(cls, v: str) -> str:
        if v is None:
            raise ValueError("Isi laporan wajib diisi dan tidak boleh null.")
        clean_text = v.strip()
        if len(clean_text) < 10:
            raise ValueError("Isi laporan tidak boleh kosong dan minimal harus terdiri dari 10 karakter non-spasi.")
        if len(clean_text) > 2000:
            raise ValueError("Isi laporan tidak boleh melebihi batas maksimum 2000 karakter.")
        return clean_text

class LaporanTanggapi(BaseModel):
    status_tindak_lanjut: LaporanStatus
    tanggapan_dinas: str = Field(..., max_length=2000, description="Tanggapan resmi dari dinas")

    @field_validator("tanggapan_dinas")
    @classmethod
    def validate_tanggapan_dinas(cls, v: str) -> str:
        if v is None:
            raise ValueError("Tanggapan dinas wajib diisi dan tidak boleh null.")
        clean_text = v.strip()
        if len(clean_text) < 5:
            raise ValueError("Tanggapan dinas minimal harus terdiri dari 5 karakter non-spasi.")
        if len(clean_text) > 2000:
            raise ValueError("Tanggapan dinas tidak boleh melebihi batas maksimum 2000 karakter.")
        return clean_text

class LaporanVerifikasiRequest(BaseModel):
    status_tindak_lanjut: LaporanStatus
    tanggapan_dinas: str = Field(..., min_length=5, max_length=2000)

class LaporanStatusLogResponse(BaseModel):
    id: int
    laporan_id: int
    status_dari: Optional[str] = None
    status_ke: str
    catatan_tanggapan: str
    diubah_oleh: Optional[int] = None
    nama_petugas: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LaporanResponse(BaseModel):
    id: int
    proyek_id: int
    nama_proyek: Optional[str] = None
    user_id: int
    kategori: LaporanKategori = LaporanKategori.umum
    judul: Optional[str] = None
    isi_laporan: str
    status_tindak_lanjut: LaporanStatus
    tanggapan_dinas: Optional[str] = None
    ditanggapi_oleh: Optional[int] = None
    diverifikasi_oleh: Optional[int] = None
    diverifikasi_at: Optional[datetime] = None
    created_at: datetime
    pelapor: Optional[PublicUserBrief] = None
    penanggap: Optional[PublicUserBrief] = None

    model_config = ConfigDict(from_attributes=True)
