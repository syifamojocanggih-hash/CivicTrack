from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]


class VisionResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    relevansi: Literal["sesuai", "tidak_relevan", "tidak_dapat_dinilai"]
    tahapan_terdeteksi: Text
    objek_terdeteksi: list[Text] = Field(max_length=10)
    dukungan_tahapan: Literal["mendukung", "perlu_verifikasi", "tidak_cukup_bukti"]
    observasi: Text
    keterbatasan: Text
    rekomendasi: Text


class ReviewFields(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)
    keputusan: Literal["diterima", "minta_foto", "inspeksi"]
    alasan: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class ReviewInput(ReviewFields):
    sebelumnya: int | None = None


class Review(ReviewFields):
    id: int
    petugas_id: int
    nama_petugas: str
    created_at: datetime


class VisionHistory(BaseModel):
    verifikasi: list[Review] = Field(default_factory=list)
    model_config = ConfigDict(from_attributes=True)

    id: int
    dokumentasi_id: int
    tahapan_id: int | None
    nama_tahap: str | None
    progres_persen: int | None
    model: str
    versi_instruksi: str
    status: Literal["memproses", "selesai", "gagal"]
    hasil: VisionResult | None
    kode_error: int | None
    created_at: datetime
    terkini: bool = False


class VisionFinding(BaseModel):
    proyek_id: int
    nama_proyek: str
    dinas: str
    url_file: str
    judul: str | None
    analisis: VisionHistory
