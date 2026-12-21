"""
Script penyegar tanggal untuk BARIS SEED (is_seed = True) di database CivicTrack.
Tidak pernah menyentuh baris inputan asli (is_seed = False).

Mode:
- --dry-run (default): menampilkan rencana perubahan (before -> after) tanpa menulis ke DB.
- --apply: menyimpan perubahan ke DB.

Ditolak otomatis jika ENVIRONMENT=production.
"""

import argparse
from datetime import date, datetime, timedelta
from pathlib import Path
import sys
from zoneinfo import ZoneInfo

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.project import Proyek, ProyekStatus, TahapanProgres
from app.services.delay_service import evaluate_project_delay


def get_jakarta_today() -> date:
    return datetime.now(ZoneInfo(settings.APP_TIMEZONE)).date()


def compute_seed_project_dates(
    idx: int,
    status_val: str,
    progres_persen: int,
    ref_date: date,
) -> tuple[date, date, date, date]:
    """
    Menghasilkan (tanggal_mulai, estimasi_selesai, tanggal_kontrak_terbit, tanggal_mulai_rencana)
    relatif terhadap ref_date (Asia/Jakarta) dengan variasi status:
    tepat_waktu, berisiko, terlambat, selesai.
    """
    st = (status_val or "").lower()
    if st in ("selesai", "completed") or progres_persen >= 100:
        t_mulai = ref_date - timedelta(days=150)
        t_selesai = ref_date - timedelta(days=15)
    elif st in ("planned", "direncanakan", "rencana", "scheduled"):
        t_mulai = ref_date + timedelta(days=20)
        t_selesai = ref_date + timedelta(days=140)
    else:
        # Variasi proyek berjalan agar mencerminkan kondisi lapangan yang realistis
        bucket = idx % 4
        if bucket in (0, 1):  # tepat_waktu
            t_mulai = ref_date - timedelta(days=50)
            t_selesai = ref_date + timedelta(days=60)
        elif bucket == 2:  # berisiko (atau tepat_waktu tergantung progres)
            t_mulai = ref_date - timedelta(days=65)
            t_selesai = ref_date + timedelta(days=35)
        else:  # terlambat (sebagian kecil tetap terlewat untuk menguji EWS)
            t_mulai = ref_date - timedelta(days=95)
            t_selesai = ref_date - timedelta(days=5) if idx % 8 == 7 else ref_date + timedelta(days=10)

    t_kontrak = t_mulai - timedelta(days=14)
    t_rencana_mulai = t_mulai
    return t_mulai, t_selesai, t_kontrak, t_rencana_mulai


def refresh_seed_dates(db=None, apply: bool = False, ref_date: date | None = None) -> dict:
    env_name = (settings.ENVIRONMENT or "development").strip().lower()
    if env_name == "production":
        raise RuntimeError(
            "DITOLAK: refresh_seed_dates.py tidak diizinkan berjalan di ENVIRONMENT=production."
        )

    today = ref_date or get_jakarta_today()
    own_session = db is None
    session = db or SessionLocal()
    try:
        seed_projects = (
            session.query(Proyek)
            .filter(Proyek.is_seed == True)
            .order_by(Proyek.id.asc())
            .all()
        )
        real_projects = (
            session.query(Proyek)
            .filter(Proyek.is_seed == False)
            .order_by(Proyek.id.asc())
            .all()
        )

        real_overdue = [
            {
                "id": p.id,
                "kode_proyek": p.kode_proyek,
                "nama_proyek": p.nama_proyek,
                "estimasi_selesai": p.estimasi_selesai.isoformat() if p.estimasi_selesai else None,
            }
            for p in real_projects
            if p.estimasi_selesai is not None
            and p.estimasi_selesai < today
            and p.status not in (ProyekStatus.selesai, ProyekStatus.completed)
        ]

        changes = []
        changed_projects = 0
        changed_stages = 0

        for idx, p in enumerate(seed_projects):
            status_str = p.status.value if hasattr(p.status, "value") else str(p.status)
            new_mulai, new_selesai, new_kontrak, new_ren_mulai = compute_seed_project_dates(
                idx, status_str, int(p.progres_persen or 0), today
            )
            if p.tanggal_mulai != new_mulai or p.estimasi_selesai != new_selesai:
                changes.append({
                    "id": p.id,
                    "kode_proyek": p.kode_proyek,
                    "before": f"{p.tanggal_mulai} .. {p.estimasi_selesai}",
                    "after": f"{new_mulai} .. {new_selesai}",
                })
                changed_projects += 1

            stages = (
                session.query(TahapanProgres)
                .filter(TahapanProgres.proyek_id == p.id)
                .order_by(TahapanProgres.id.asc())
                .all()
            )
            total_span = max(1, (new_selesai - new_mulai).days)
            n_stages = len(stages)

            if apply:
                p.tanggal_mulai = new_mulai
                p.estimasi_selesai = new_selesai
                p.tanggal_kontrak_terbit = new_kontrak
                p.tanggal_mulai_rencana = new_ren_mulai

            for s_idx, st in enumerate(stages):
                s_start = new_mulai + timedelta(days=(total_span * s_idx) // max(1, n_stages))
                s_end = new_mulai + timedelta(days=(total_span * (s_idx + 1)) // max(1, n_stages))
                if s_end < s_start:
                    s_end = s_start

                real_start = s_start if s_start <= today and (st.progres_persen or 0) > 0 else None
                real_end = (
                    min(s_end, today)
                    if (st.progres_persen or 0) >= 100 or status_str in ("selesai", "completed")
                    else None
                )
                if real_start and real_end and real_end < real_start:
                    real_end = real_start

                if (
                    st.tanggal_rencana_mulai != s_start
                    or st.tanggal_rencana_selesai != s_end
                    or st.tanggal_realisasi_mulai != real_start
                    or st.tanggal_realisasi_selesai != real_end
                ):
                    changed_stages += 1
                    if apply:
                        st.tanggal_rencana_mulai = s_start
                        st.tanggal_rencana_selesai = s_end
                        st.tanggal_realisasi_mulai = real_start
                        st.tanggal_realisasi_selesai = real_end

        if apply:
            session.commit()

        return {
            "mode": "apply" if apply else "dry-run",
            "ref_date": today.isoformat(),
            "seed_projects_total": len(seed_projects),
            "changed_projects": changed_projects,
            "changed_stages": changed_stages,
            "real_projects_total": len(real_projects),
            "real_overdue_untouched": len(real_overdue),
            "real_overdue_list": real_overdue,
            "sample_changes": changes[:10],
        }
    finally:
        if own_session:
            session.close()


def main():
    parser = argparse.ArgumentParser(description="Segarkan tanggal data seed CivicTrack relatif terhadap hari ini.")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--dry-run", action="store_true", help="Tampilkan simulasi perubahan tanpa menulis ke database (default).")
    group.add_argument("--apply", action="store_true", help="Terapkan perubahan ke database.")
    args = parser.parse_args()

    result = refresh_seed_dates(apply=bool(args.apply))
    print(f"[{result['mode'].upper()}] Tanggal acuan (Asia/Jakarta): {result['ref_date']}")
    print(f"Proyek seed ditemukan: {result['seed_projects_total']} | Proyek berubah: {result['changed_projects']} | Tahapan berubah: {result['changed_stages']}")
    print(f"Proyek asli (non-seed): {result['real_projects_total']} | Proyek asli terlewat target (TIDAK diubah): {result['real_overdue_untouched']}")
    for ch in result["sample_changes"]:
        print(f"  - #{ch['id']} ({ch['kode_proyek']}): {ch['before']} -> {ch['after']}")


if __name__ == "__main__":
    main()
