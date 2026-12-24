from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


class ApbdPengajuanCreate(BaseModel):
    anggaran: Optional[float] = Field(None, ge=0)
    sumber_dana: Optional[str] = Field(None, max_length=150)
    nomor_kontrak_lpse: Optional[str] = Field(None, max_length=150)
    alasan: str = Field(..., min_length=10, max_length=2000)

    @field_validator("alasan")
    @classmethod
    def clean_alasan(cls, v: str) -> str:
        c = v.strip()
        if len(c) < 10:
            raise ValueError("Alasan perubahan APBD wajib diisi minimal 10 karakter.")
        return c


class KeputusanPengajuanRequest(BaseModel):
    keputusan: Literal["setujui", "tolak"]
    alasan: Optional[str] = Field(None, max_length=2000)


class ApbdPengajuanResponse(BaseModel):
    id: int
    proyek_id: int
    nama_proyek: Optional[str] = None
    diajukan_oleh: int
    nama_pengaju: Optional[str] = None
    perubahan_json: Dict[str, Any]
    alasan: str
    status: str
    diputuskan_oleh: Optional[int] = None
    nama_pemutus: Optional[str] = None
    alasan_keputusan: Optional[str] = None
    diputuskan_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RevisiJadwalPengajuanResponse(BaseModel):
    id: int
    proyek_id: int
    nama_proyek: Optional[str] = None
    diajukan_oleh: int
    nama_pengaju: Optional[str] = None
    target_lama: date
    target_baru: date
    alasan: str
    lampiran_url: Optional[str] = None
    status: str
    diputuskan_oleh: Optional[int] = None
    nama_pemutus: Optional[str] = None
    alasan_keputusan: Optional[str] = None
    diputuskan_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RevisiJadwalPublikItem(BaseModel):
    id: int
    proyek_id: int
    target_lama: date
    target_baru: date
    alasan: str
    ringkasan: str
    diputuskan_at: Optional[datetime] = None


class FhoJadwalRequest(BaseModel):
    catatan: str = Field(..., min_length=5, max_length=2000)


class FhoKonfirmasiWargaRequest(BaseModel):
    keputusan: Literal["sudah_beres", "belum_beres"]
    alasan: Optional[str] = Field(None, max_length=2000)


class FhoKeputusanPimpinanRequest(BaseModel):
    keputusan: Literal["tutup", "kembalikan"]
    alasan: Optional[str] = Field(None, max_length=2000)


class ApprovalSummaryResponse(BaseModel):
    apbd_menunggu: int
    revisi_jadwal_menunggu: int
    fho_menunggu_pimpinan: int
    total_menunggu: int
