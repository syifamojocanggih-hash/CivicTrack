"""
Script Ekspor Dataset Tahapan Proyek CivicTrack (CSV) untuk Analisis Masa Depan.
Mengekspor satu baris per tahapan proyek dari database nyata (tanpa ML / tanpa library ML).

Jalankan dari direktori backend/:
    python scripts/export_dataset_tahapan.py --output dataset_tahapan.csv
"""
import argparse
import csv
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.database import SessionLocal
from app.models.project import Proyek, RiwayatRevisiJadwal, TahapanProgres
from app.models.report import LaporanMasyarakat, LaporanStatus
from app.models.user import Dinas


def export_dataset_tahapan(output_path: str) -> int:
    db = SessionLocal()
    try:
        dinas_map = {d.id: d.nama_dinas for d in db.query(Dinas).all()}
        proyek_map = {p.id: p for p in db.query(Proyek).all()}

        # Hitung jumlah aduan terverifikasi per proyek
        verif_aduan_count = defaultdict(int)
        for lap in db.query(LaporanMasyarakat).filter(
            LaporanMasyarakat.status_tindak_lanjut.in_(
                [LaporanStatus.terverifikasi, LaporanStatus.ditindaklanjuti]
            )
        ).all():
            verif_aduan_count[lap.proyek_id] += 1

        # Hitung jumlah revisi jadwal per tahapan
        revisi_count = defaultdict(int)
        for rev in db.query(RiwayatRevisiJadwal).all():
            revisi_count[rev.tahapan_id] += 1

        stages_by_proyek = defaultdict(list)
        for st in db.query(TahapanProgres).order_by(
            TahapanProgres.proyek_id.asc(),
            TahapanProgres.tanggal_pencatatan.asc(),
            TahapanProgres.id.asc(),
        ).all():
            stages_by_proyek[st.proyek_id].append(st)

        fieldnames = [
            "proyek_id",
            "nama_proyek",
            "kategori_proyek",
            "dinas",
            "durasi_rencana_hari",
            "bobot_persen",
            "progres_tahapan_sebelumnya",
            "kontraktor_pelaksana",
            "jumlah_aduan_terverifikasi",
            "jumlah_revisi_jadwal",
            "tahapan_id",
            "nama_tahap",
            "progres_aktual_tahap",
            "tanggal_rencana_mulai",
            "tanggal_rencana_selesai",
            "tanggal_realisasi_mulai",
            "tanggal_realisasi_selesai",
            "selesai_tepat_waktu",
        ]

        rows_written = 0
        with open(output_path, mode="w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()

            for pid, stage_list in stages_by_proyek.items():
                proyek = proyek_map.get(pid)
                if not proyek:
                    continue
                prev_progres = 0
                for st in stage_list:
                    durasi_rencana = ""
                    if st.tanggal_rencana_mulai and st.tanggal_rencana_selesai:
                        durasi_rencana = (st.tanggal_rencana_selesai - st.tanggal_rencana_mulai).days

                    selesai_tepat_waktu = ""
                    if st.tanggal_realisasi_selesai is not None and st.tanggal_rencana_selesai is not None:
                        selesai_tepat_waktu = 1 if st.tanggal_realisasi_selesai <= st.tanggal_rencana_selesai else 0

                    writer.writerow({
                        "proyek_id": proyek.id,
                        "nama_proyek": proyek.nama_proyek,
                        "kategori_proyek": proyek.kategori.value if proyek.kategori else "",
                        "dinas": dinas_map.get(proyek.dinas_id, ""),
                        "durasi_rencana_hari": durasi_rencana,
                        "bobot_persen": st.bobot_persen or 0,
                        "progres_tahapan_sebelumnya": prev_progres,
                        "kontraktor_pelaksana": proyek.kontraktor_pelaksana or "",
                        "jumlah_aduan_terverifikasi": verif_aduan_count.get(proyek.id, 0),
                        "jumlah_revisi_jadwal": revisi_count.get(st.id, 0),
                        "tahapan_id": st.id,
                        "nama_tahap": st.nama_tahap,
                        "progres_aktual_tahap": st.progres_persen,
                        "tanggal_rencana_mulai": st.tanggal_rencana_mulai.isoformat() if st.tanggal_rencana_mulai else "",
                        "tanggal_rencana_selesai": st.tanggal_rencana_selesai.isoformat() if st.tanggal_rencana_selesai else "",
                        "tanggal_realisasi_mulai": st.tanggal_realisasi_mulai.isoformat() if st.tanggal_realisasi_mulai else "",
                        "tanggal_realisasi_selesai": st.tanggal_realisasi_selesai.isoformat() if st.tanggal_realisasi_selesai else "",
                        "selesai_tepat_waktu": selesai_tepat_waktu,
                    })
                    prev_progres = st.progres_persen or prev_progres
                    rows_written += 1
        return rows_written
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Ekspor dataset tahapan proyek CivicTrack ke CSV.")
    parser.add_argument("--output", default="dataset_tahapan.csv", help="Path file CSV keluaran")
    args = parser.parse_args()
    total = export_dataset_tahapan(args.output)
    print(f"Ekspor selesai: {total} baris tahapan ditulis ke {args.output}")
