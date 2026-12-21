"""
Script seed jadwal tahapan khusus lingkungan DEVELOPMENT / UJI COBA.
Mengisi jadwal rencana & realisasi beberapa proyek agar tersedia contoh status:
- tepat_waktu
- berisiko
- terlambat
- selesai

PERINGATAN: Script ini HANYA boleh dijalankan di lingkungan non-production
(ENVIRONMENT != "production") dan menghasilkan DATA UJI PENGEMBANGAN.
"""

from datetime import datetime, timedelta
import logging
from pathlib import Path
import sys
from zoneinfo import ZoneInfo

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.project import Proyek, ProyekStatus, TahapanProgres
from app.models.user import User
from app.services.delay_service import evaluate_project_delay

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger("seed_dev_jadwal")


def _upsert_stages(db, proyek: Proyek, fallback_user_id: int, stages_spec: list[dict]) -> None:
    db.query(TahapanProgres).filter(TahapanProgres.proyek_id == proyek.id).delete()
    db.flush()

    author_id = proyek.dibuat_oleh or fallback_user_id
    total_progress = 0.0
    for spec in stages_spec:
        stage = TahapanProgres(
            proyek_id=proyek.id,
            nama_tahap=spec["nama_tahap"],
            bobot_persen=spec["bobot_persen"],
            progres_persen=spec["progres_persen"],
            tanggal_rencana_mulai=spec["rencana_mulai"],
            tanggal_rencana_selesai=spec["rencana_selesai"],
            tanggal_realisasi_mulai=spec.get("realisasi_mulai"),
            tanggal_realisasi_selesai=spec.get("realisasi_selesai"),
            catatan="[DEV SEED] Data jadwal uji pengembangan.",
            dicatat_oleh=author_id,
        )
        db.add(stage)
        total_progress += (spec["bobot_persen"] * spec["progres_persen"]) / 100.0

    proyek.progres_persen = int(round(total_progress))


def run_seed_dev_jadwal(db=None) -> dict[str, str]:
    env_name = (settings.ENVIRONMENT or "development").strip().lower()
    if env_name == "production":
        raise RuntimeError(
            "DITOLAK: seed_dev_jadwal.py hanya untuk lingkungan development/staging (ENVIRONMENT != production)."
        )

    logger.warning(
        "[DEV SEED] Mengisi data jadwal uji pengembangan (bukan data resmi). ENVIRONMENT=%s",
        settings.ENVIRONMENT,
    )

    own_session = db is None
    session = db or SessionLocal()
    try:
        fallback_user = session.query(User).first()
        if not fallback_user:
            raise RuntimeError("Tidak ada user di database. Jalankan seed dasar terlebih dahulu.")

        today = datetime.now(ZoneInfo(settings.APP_TIMEZONE)).date()
        active_projects = (
            session.query(Proyek)
            .filter(Proyek.status.in_([ProyekStatus.berjalan, ProyekStatus.in_progress]))
            .order_by(Proyek.id.asc())
            .limit(3)
            .all()
        )
        done_project = (
            session.query(Proyek)
            .filter(Proyek.status.in_([ProyekStatus.selesai, ProyekStatus.completed]))
            .order_by(Proyek.id.asc())
            .first()
        )

        results: dict[str, str] = {}

        if len(active_projects) >= 1:
            p1 = active_projects[0]
            p1.tanggal_mulai = today - timedelta(days=20)
            p1.estimasi_selesai = today + timedelta(days=20)
            _upsert_stages(
                session,
                p1,
                fallback_user.id,
                [
                    {
                        "nama_tahap": "Persiapan & Mobilisasi",
                        "bobot_persen": 40,
                        "progres_persen": 100,
                        "rencana_mulai": today - timedelta(days=20),
                        "rencana_selesai": today - timedelta(days=5),
                        "realisasi_mulai": today - timedelta(days=20),
                        "realisasi_selesai": today - timedelta(days=6),
                    },
                    {
                        "nama_tahap": "Pekerjaan Konstruksi Utama",
                        "bobot_persen": 60,
                        "progres_persen": 35,
                        "rencana_mulai": today - timedelta(days=5),
                        "rencana_selesai": today + timedelta(days=20),
                        "realisasi_mulai": today - timedelta(days=5),
                    },
                ],
            )
            results[p1.nama_proyek] = "tepat_waktu"

        if len(active_projects) >= 2:
            p2 = active_projects[1]
            p2.tanggal_mulai = today - timedelta(days=20)
            p2.estimasi_selesai = today + timedelta(days=20)
            _upsert_stages(
                session,
                p2,
                fallback_user.id,
                [
                    {
                        "nama_tahap": "Pekerjaan Pondasi",
                        "bobot_persen": 50,
                        "progres_persen": 86,
                        "rencana_mulai": today - timedelta(days=20),
                        "rencana_selesai": today,
                        "realisasi_mulai": today - timedelta(days=20),
                    },
                    {
                        "nama_tahap": "Finishing & Uji Fungsi",
                        "bobot_persen": 50,
                        "progres_persen": 0,
                        "rencana_mulai": today,
                        "rencana_selesai": today + timedelta(days=20),
                    },
                ],
            )
            results[p2.nama_proyek] = "berisiko"

        if len(active_projects) >= 3:
            p3 = active_projects[2]
            p3.tanggal_mulai = today - timedelta(days=30)
            p3.estimasi_selesai = today + timedelta(days=10)
            _upsert_stages(
                session,
                p3,
                fallback_user.id,
                [
                    {
                        "nama_tahap": "Pekerjaan Tanah & Struktur",
                        "bobot_persen": 50,
                        "progres_persen": 50,
                        "rencana_mulai": today - timedelta(days=30),
                        "rencana_selesai": today - timedelta(days=10),
                        "realisasi_mulai": today - timedelta(days=28),
                    },
                    {
                        "nama_tahap": "Perkerasan & Drainase",
                        "bobot_persen": 50,
                        "progres_persen": 10,
                        "rencana_mulai": today - timedelta(days=10),
                        "rencana_selesai": today + timedelta(days=10),
                    },
                ],
            )
            results[p3.nama_proyek] = "terlambat"

        if done_project is not None:
            done_project.tanggal_mulai = today - timedelta(days=45)
            done_project.estimasi_selesai = today - timedelta(days=5)
            _upsert_stages(
                session,
                done_project,
                fallback_user.id,
                [
                    {
                        "nama_tahap": "Pelaksanaan Lapangan",
                        "bobot_persen": 70,
                        "progres_persen": 100,
                        "rencana_mulai": today - timedelta(days=45),
                        "rencana_selesai": today - timedelta(days=15),
                        "realisasi_mulai": today - timedelta(days=45),
                        "realisasi_selesai": today - timedelta(days=16),
                    },
                    {
                        "nama_tahap": "Serah Terima Pekerjaan (PHO)",
                        "bobot_persen": 30,
                        "progres_persen": 100,
                        "rencana_mulai": today - timedelta(days=15),
                        "rencana_selesai": today - timedelta(days=5),
                        "realisasi_mulai": today - timedelta(days=15),
                        "realisasi_selesai": today - timedelta(days=6),
                    },
                ],
            )
            results[done_project.nama_proyek] = "selesai"

        session.commit()
        for proj in active_projects + ([done_project] if done_project else []):
            session.refresh(proj)
            ev = evaluate_project_delay(proj, proj.tahapan_list)
            logger.info(
                "[DEV SEED] Proyek #%s '%s' -> status_keterlambatan=%s (aktual=%s%%, rencana=%s%%)",
                proj.id,
                proj.nama_proyek,
                ev.status_keterlambatan,
                proj.progres_persen,
                ev.progres_rencana,
            )
        return results
    finally:
        if own_session:
            session.close()


if __name__ == "__main__":
    run_seed_dev_jadwal()
