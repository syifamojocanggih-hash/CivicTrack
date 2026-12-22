"""
Helper terpusat untuk mengidentifikasi tahapan pekerjaan badan jalan dan
mengevaluasi apakah pengalihan rute / peringatan rute warga boleh aktif.

Skema `tahapan_progres` belum memiliki kolom kategori khusus badan jalan.
Oleh karena itu identifikasi dilakukan dari `nama_tahap` (kolom yang sudah ada)
dengan daftar kata kunci yang terdokumentasi di bawah. Untuk proyek berkategori
`jalan`, nama tahap generik seperti "Pekerjaan Konstruksi Utama" juga dianggap
pekerjaan badan jalan agar data lama tetap terbaca.

Aturan waktu (sama dengan konsep Kurva-S dan early warning H-14):
- Tahap dianggap AKTIF bila tanggal evaluasi berada di dalam rentang
  `tanggal_rencana_mulai` s/d `tanggal_rencana_selesai` (inklusif), ATAU tahap
  sudah mulai dikerjakan secara fisik (ada `tanggal_realisasi_mulai` yang sudah
  lewat, atau `0 < progres_persen < 100`), dan belum selesai.
- Tahap dianggap SELESAI bila `progres_persen >= 100` atau
  `tanggal_realisasi_selesai` sudah lewat.
- Tahap dianggap MENDATANG bila belum mulai dan `tanggal_rencana_mulai` > tanggal
  evaluasi. Tahap mendatang dianggap "segera mulai" bila jaraknya <= 14 hari
  (mengikuti aturan notifikasi H-14 yang sudah ada).
- Proyek yang belum memiliki data tahapan sama sekali tetap memakai perilaku
  default lama (pengalihan aktif selama proyek belum selesai).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Dict, Iterable, List, Optional
from zoneinfo import ZoneInfo

from app.core.config import settings


# Kata kunci nama tahap yang menandakan pekerjaan badan jalan / permukaan jalan.
# Sengaja tidak memakai kata "jalan" sendirian agar tahap seperti "Drainase Jalan"
# atau "Penerangan Jalan" tidak ikut terdeteksi.
ROAD_BODY_KEYWORDS = (
    "badan jalan",
    "perkerasan",
    "lapis pondasi",
    "lapis permukaan",
    "sub-base",
    "subbase",
    "sub base",
    "base course",
    "surface course",
    "pengaspalan",
    "aspal",
    "hotmix",
    "hot mix",
    "hot-mix",
    "rigid",
    "rigid pavement",
    "pengecoran jalan",
    "cor jalan",
    "beton jalan",
    "pelat beton",
    "marka jalan",
    "marka termoplastik",
    "pelebaran jalan",
    "peningkatan jalan",
    "rehabilitasi jalan",
    "rekonstruksi jalan",
    "perbaikan jalan",
    "pembangunan jalan",
    "pekerjaan jalan",
    "pemadatan jalan",
    "galian jalan",
    "timbunan jalan",
)

# Nama tahap generik yang lazim dipakai proyek kategori `jalan` pada data lama.
GENERIC_ROAD_PROJECT_STAGE_KEYWORDS = (
    "konstruksi utama",
    "pekerjaan utama",
    "struktur utama",
)

# Batas hari "segera mulai" untuk notifikasi rute warga (mengikuti H-14).
ROUTE_ALERT_WINDOW_DAYS = 14


def today_wib() -> date:
    """Tanggal hari ini pada zona waktu aplikasi (default Asia/Jakarta)."""
    return datetime.now(ZoneInfo(settings.APP_TIMEZONE)).date()


def _get_attr(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _coerce_date(value: Any) -> Optional[date]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return None
        try:
            return datetime.strptime(raw.split("T")[0].split(" ")[0], "%Y-%m-%d").date()
        except ValueError:
            return None
    return None


def _as_int(value: Any, default: int = 0) -> int:
    try:
        if value is None:
            return default
        return int(value)
    except (TypeError, ValueError):
        return default


def _project_category_value(proyek: Any) -> Optional[str]:
    if proyek is None:
        return None
    kategori = _get_attr(proyek, "kategori", None)
    if kategori is None:
        return None
    return str(getattr(kategori, "value", kategori)).lower()


def is_road_body_stage(stage: Any, kategori_proyek: Optional[str] = None) -> bool:
    """
    Mengembalikan True bila tahap terindikasi pekerjaan badan jalan.

    `stage` boleh berupa objek TahapanProgres atau dict. `kategori_proyek` opsional
    (mis. "jalan") untuk mengenali nama tahap generik pada proyek jalan.
    """
    nama = str(_get_attr(stage, "nama_tahap", "") or "").strip().lower()
    if not nama:
        return False
    if any(keyword in nama for keyword in ROAD_BODY_KEYWORDS):
        return True
    kategori = str(kategori_proyek or "").lower()
    if kategori == "jalan" and any(k in nama for k in GENERIC_ROAD_PROJECT_STAGE_KEYWORDS):
        return True
    return False


def _is_stage_completed(stage: Any, ref_date: date) -> bool:
    progres = _as_int(_get_attr(stage, "progres_persen", 0))
    if progres >= 100:
        return True
    realisasi_selesai = _coerce_date(_get_attr(stage, "tanggal_realisasi_selesai"))
    if realisasi_selesai is not None and realisasi_selesai <= ref_date:
        return True
    return False


def _is_stage_active(stage: Any, ref_date: date) -> bool:
    if _is_stage_completed(stage, ref_date):
        return False

    # Sudah mulai dikerjakan secara fisik
    realisasi_mulai = _coerce_date(_get_attr(stage, "tanggal_realisasi_mulai"))
    if realisasi_mulai is not None and realisasi_mulai <= ref_date:
        return True
    progres = _as_int(_get_attr(stage, "progres_persen", 0))
    if 0 < progres < 100:
        return True

    # Berada di dalam rentang jadwal rencana (inklusif)
    rencana_mulai = _coerce_date(_get_attr(stage, "tanggal_rencana_mulai"))
    rencana_selesai = _coerce_date(_get_attr(stage, "tanggal_rencana_selesai"))
    if rencana_mulai is not None and rencana_selesai is not None:
        return rencana_mulai <= ref_date <= rencana_selesai
    return False


def _stage_to_dict(stage: Any) -> Dict[str, Any]:
    def iso(value: Any) -> Optional[str]:
        parsed = _coerce_date(value)
        return parsed.isoformat() if parsed else None

    return {
        "id": _get_attr(stage, "id", None),
        "nama_tahap": str(_get_attr(stage, "nama_tahap", "") or ""),
        "progres_persen": _as_int(_get_attr(stage, "progres_persen", 0)),
        "tanggal_rencana_mulai": iso(_get_attr(stage, "tanggal_rencana_mulai")),
        "tanggal_rencana_selesai": iso(_get_attr(stage, "tanggal_rencana_selesai")),
        "tanggal_realisasi_mulai": iso(_get_attr(stage, "tanggal_realisasi_mulai")),
        "tanggal_realisasi_selesai": iso(_get_attr(stage, "tanggal_realisasi_selesai")),
    }


@dataclass
class RoadWorkEvaluation:
    status: str  # no_data | no_road_stages | active | upcoming | completed | inactive
    reference_date: date
    has_road_stages: bool
    is_active: bool
    is_upcoming: bool
    is_soon: bool
    active_stages: List[Dict[str, Any]] = field(default_factory=list)
    next_stage: Optional[Dict[str, Any]] = None
    closure_start: Optional[date] = None
    closure_end: Optional[date] = None
    message: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "status": self.status,
            "reference_date": self.reference_date.isoformat(),
            "has_road_stages": self.has_road_stages,
            "is_active": self.is_active,
            "is_upcoming": self.is_upcoming,
            "is_soon": self.is_soon,
            "active_stages": self.active_stages,
            "next_stage": self.next_stage,
            "closure_start": self.closure_start.isoformat() if self.closure_start else None,
            "closure_end": self.closure_end.isoformat() if self.closure_end else None,
            "message": self.message,
        }


def evaluate_road_work_schedule(
    stages: Optional[Iterable[Any]],
    ref_date: Optional[date] = None,
    project_completed: bool = False,
    kategori_proyek: Optional[str] = None,
) -> RoadWorkEvaluation:
    """Menghitung status jadwal pekerjaan badan jalan pada tanggal evaluasi."""
    ref = ref_date or today_wib()
    stage_list = list(stages or [])

    if not stage_list:
        return RoadWorkEvaluation(
            status="no_data",
            reference_date=ref,
            has_road_stages=False,
            is_active=False,
            is_upcoming=False,
            is_soon=False,
            message="Belum ada data tahapan progres untuk proyek ini.",
        )

    road_stages = [s for s in stage_list if is_road_body_stage(s, kategori_proyek)]
    if not road_stages:
        return RoadWorkEvaluation(
            status="no_road_stages",
            reference_date=ref,
            has_road_stages=False,
            is_active=False,
            is_upcoming=False,
            is_soon=False,
            message="Belum ada tahapan pekerjaan badan jalan pada proyek ini.",
        )

    if project_completed:
        return RoadWorkEvaluation(
            status="completed",
            reference_date=ref,
            has_road_stages=True,
            is_active=False,
            is_upcoming=False,
            is_soon=False,
            message="Proyek telah selesai; pekerjaan badan jalan tidak lagi menutup lalu lintas.",
        )

    active: List[Any] = []
    upcoming: List[tuple[date, Any]] = []
    completed_count = 0

    for stage in road_stages:
        if _is_stage_completed(stage, ref):
            completed_count += 1
            continue
        if _is_stage_active(stage, ref):
            active.append(stage)
            continue
        rencana_mulai = _coerce_date(_get_attr(stage, "tanggal_rencana_mulai"))
        if rencana_mulai is not None and rencana_mulai > ref:
            upcoming.append((rencana_mulai, stage))

    if active:
        active_dicts = [_stage_to_dict(s) for s in active]
        starts = [
            d
            for d in (
                _coerce_date(_get_attr(s, "tanggal_rencana_mulai")) for s in active
            )
            if d is not None
        ]
        ends = [
            d
            for d in (
                _coerce_date(_get_attr(s, "tanggal_rencana_selesai")) for s in active
            )
            if d is not None
        ]
        nama = ", ".join(str(_get_attr(s, "nama_tahap", "Tahap badan jalan")) for s in active)
        return RoadWorkEvaluation(
            status="active",
            reference_date=ref,
            has_road_stages=True,
            is_active=True,
            is_upcoming=False,
            is_soon=False,
            active_stages=active_dicts,
            next_stage=None,
            closure_start=min(starts) if starts else None,
            closure_end=max(ends) if ends else None,
            message=f"Pekerjaan badan jalan sedang aktif: {nama}.",
        )

    if upcoming:
        upcoming.sort(key=lambda item: item[0])
        next_start, next_stage = upcoming[0]
        days_until = (next_start - ref).days
        is_soon = 0 <= days_until <= ROUTE_ALERT_WINDOW_DAYS
        next_dict = _stage_to_dict(next_stage)
        nama = str(_get_attr(next_stage, "nama_tahap", "Tahap badan jalan"))
        return RoadWorkEvaluation(
            status="upcoming",
            reference_date=ref,
            has_road_stages=True,
            is_active=False,
            is_upcoming=True,
            is_soon=is_soon,
            active_stages=[],
            next_stage=next_dict,
            closure_start=None,
            closure_end=None,
            message=(
                f"Belum ada penutupan badan jalan aktif. Jadwal berikutnya: "
                f"{nama} mulai {next_start.isoformat()}."
            ),
        )

    if completed_count == len(road_stages):
        return RoadWorkEvaluation(
            status="completed",
            reference_date=ref,
            has_road_stages=True,
            is_active=False,
            is_upcoming=False,
            is_soon=False,
            message="Seluruh tahapan pekerjaan badan jalan telah selesai.",
        )

    return RoadWorkEvaluation(
        status="inactive",
        reference_date=ref,
        has_road_stages=True,
        is_active=False,
        is_upcoming=False,
        is_soon=False,
        message="Tahapan pekerjaan badan jalan belum memiliki jadwal aktif.",
    )


def is_project_completed(proyek: Any) -> bool:
    status = _get_attr(proyek, "status", None)
    status_val = str(getattr(status, "value", status)).lower()
    if status_val in ("selesai", "completed"):
        return True
    try:
        return float(_get_attr(proyek, "progres_persen", 0) or 0) >= 100
    except (TypeError, ValueError):
        return False


def get_project_stages(proyek: Any, db: Any = None) -> List[Any]:
    if db is not None and _get_attr(proyek, "id", None) is not None:
        from app.models.project import TahapanProgres

        return (
            db.query(TahapanProgres)
            .filter(TahapanProgres.proyek_id == _get_attr(proyek, "id"))
            .order_by(TahapanProgres.id.asc())
            .all()
        )
    return list(_get_attr(proyek, "tahapan_list", None) or [])


def evaluate_project_road_work(
    proyek: Any,
    ref_date: Optional[date] = None,
    stages: Optional[Iterable[Any]] = None,
    db: Any = None,
) -> RoadWorkEvaluation:
    stage_list = list(stages) if stages is not None else get_project_stages(proyek, db)
    return evaluate_road_work_schedule(
        stage_list,
        ref_date=ref_date,
        project_completed=is_project_completed(proyek),
        kategori_proyek=_project_category_value(proyek),
    )


def is_route_alert_allowed(
    proyek: Any,
    db: Any = None,
    ref_date: Optional[date] = None,
) -> bool:
    """
    Gerbang notifikasi rute warga:
    - Proyek tanpa data tahapan sama sekali -> pertahankan perilaku default lama
      (notifikasi rute tetap mengikuti aturan proyek/status yang sudah ada).
    - Proyek dengan tahapan tetapi tidak ada tahapan badan jalan -> tidak memicu
      peringatan rute khusus badan jalan.
    - Proyek dengan tahapan badan jalan -> hanya boleh memicu peringatan bila
      tahap sedang aktif atau akan segera mulai (<= 14 hari).
    """
    stages = get_project_stages(proyek, db)
    if not stages:
        return True

    evaluation = evaluate_project_road_work(proyek, ref_date=ref_date, stages=stages)
    if not evaluation.has_road_stages:
        return False
    return evaluation.is_active or (evaluation.is_upcoming and evaluation.is_soon)
