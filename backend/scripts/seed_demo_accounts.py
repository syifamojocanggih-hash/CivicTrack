"""
Script Seed Akun Demo CivicTrack (CLI).
Membuat atau memperbarui akun demo resmi (warga, admin_dinas, penanggung_jawab/mandor, pimpinan_instansi)
dengan hash bcrypt asli sehingga login selalu terverifikasi secara kriptografis.

Jalankan dari direktori backend/:
    python scripts/seed_demo_accounts.py
"""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import func
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.user import User, UserRole
from app.models.project import Proyek
from app.models.notification import SubscriptionNotifikasi
from app.models.report import LaporanMasyarakat, LaporanKategori, LaporanStatus, RatingKepuasan
from app.models.evaluation import EvaluasiPembangunan, EvaluasiStatus
from app.models.ai_route import SavedRoute, ModaTransportasi

DEMO_PASSWORD = os.getenv("DEMO_ACCOUNT_PASSWORD", "password123")

DEMO_ACCOUNTS = [
    {
        "nama": "Budi Santoso",
        "email": "budi.santoso@civictrack.demo",
        "role": UserRole.warga,
        "dinas_id": None,
    },
    {
        "nama": "Bambang Suryono, S.T.",
        "email": "admin.binamarga@civictrack.demo",
        "role": UserRole.admin_dinas,
        "dinas_id": 1,
    },
    {
        "nama": "Ahmad Fauzi (Penanggung Jawab Proyek)",
        "email": "pj.proyek@civictrack.demo",
        "role": UserRole.admin_dinas,
        "dinas_id": 1,
    },
    {
        "nama": "Drs. Joko Prasetyo, M.Si.",
        "email": "pimpinan.lamongan@civictrack.demo",
        "role": UserRole.pimpinan_instansi,
        "dinas_id": None,
    },
]


def seed_demo_accounts():
    if settings.ENVIRONMENT.lower() == "production" or not settings.ENABLE_DEMO_ACCOUNTS:
        raise RuntimeError(
            "Seeding akun demo diblokir saat ENVIRONMENT=production atau ENABLE_DEMO_ACCOUNTS=False."
        )
    db = SessionLocal()
    try:
        for acc in DEMO_ACCOUNTS:
            existing = db.query(User).filter(func.lower(User.email) == acc["email"].lower()).first()
            pwd_hash = get_password_hash(DEMO_PASSWORD)
            if existing:
                existing.nama = acc["nama"]
                existing.role = acc["role"]
                existing.dinas_id = acc["dinas_id"]
                existing.password_hash = pwd_hash
                existing.is_active = True
                print(f"[UPDATED] {acc['email']} ({acc['role'].value})")
            else:
                new_user = User(
                    nama=acc["nama"],
                    email=acc["email"],
                    password_hash=pwd_hash,
                    role=acc["role"],
                    dinas_id=acc["dinas_id"],
                    is_active=True,
                )
                db.add(new_user)
                print(f"[CREATED] {acc['email']} ({acc['role'].value})")
        db.commit()

        # Seed aktivitas contoh untuk akun demo warga agar seluruh fitur dashboard langsung terlihat saat pengujian
        proyek_list = db.query(Proyek).order_by(Proyek.id.asc()).limit(6).all()
        completed_list = [p for p in proyek_list if str(p.status.value if hasattr(p.status, "value") else p.status) == "selesai"]
        admin_user = db.query(User).filter(User.role == UserRole.admin_dinas).first()
        warga_demo_emails = ["budi.santoso@civictrack.demo", "warga@civictrack.demo"]

        if proyek_list:
            for email in warga_demo_emails:
                warga_user = db.query(User).filter(func.lower(User.email) == email).first()
                if not warga_user:
                    continue

                if db.query(SubscriptionNotifikasi).filter(SubscriptionNotifikasi.user_id == warga_user.id).count() == 0:
                    for p in proyek_list[:2]:
                        db.add(SubscriptionNotifikasi(user_id=warga_user.id, proyek_id=p.id))

                if db.query(LaporanMasyarakat).filter(LaporanMasyarakat.user_id == warga_user.id).count() == 0:
                    db.add(
                        LaporanMasyarakat(
                            proyek_id=proyek_list[0].id,
                            user_id=warga_user.id,
                            kategori=LaporanKategori.keselamatan,
                            isi_laporan="Rambu pembatas area kerja kurang jelas: Mohon rambu pembatas di sisi barat diperjelas saat malam hari.",
                            status_tindak_lanjut=LaporanStatus.ditanggapi,
                            tanggapan_dinas="Terima kasih atas masukannya. Tim lapangan telah menambah lampu peringatan dan barikade pengaman.",
                            ditanggapi_oleh=admin_user.id if admin_user else None,
                        )
                    )
                    if len(proyek_list) > 1:
                        db.add(
                            LaporanMasyarakat(
                                proyek_id=proyek_list[1].id,
                                user_id=warga_user.id,
                                kategori=LaporanKategori.umum,
                                isi_laporan="Debu material galian cukup tebal: Mohon penyiraman jalan berkala pada siang hari.",
                                status_tindak_lanjut=LaporanStatus.baru,
                            )
                        )

                if db.query(EvaluasiPembangunan).filter(EvaluasiPembangunan.user_id == warga_user.id).count() == 0:
                    eval_proj = completed_list[0] if completed_list else proyek_list[0]
                    db.add(
                        EvaluasiPembangunan(
                            proyek_id=eval_proj.id,
                            user_id=warga_user.id,
                            kategori_masalah="Drainase / Genangan",
                            deskripsi="Titik Lokasi: Sisi Selatan | Masih terdapat genangan tipis di bahu jalan setelah hujan deras.",
                            skor_urgensi_ai=3,
                            ringkasan_analisis_ai="Prioritas sedang: perlu pembersihan inlet drainase pada masa pemeliharaan FHO.",
                            status=EvaluasiStatus.menunggu_verifikasi,
                        )
                    )

                if db.query(RatingKepuasan).filter(RatingKepuasan.user_id == warga_user.id).count() == 0:
                    rate_targets = completed_list[:2] if len(completed_list) >= 2 else proyek_list[:2]
                    for idx, rp in enumerate(rate_targets):
                        db.add(
                            RatingKepuasan(
                                proyek_id=rp.id,
                                user_id=warga_user.id,
                                skor=5 if idx == 0 else 4,
                                komentar="Pekerjaan rapi dan sangat membantu mobilitas warga sekitar." if idx == 0 else "Progres baik, penerangan malam sudah memadai.",
                            )
                        )

                if db.query(SavedRoute).filter(SavedRoute.user_id == warga_user.id).count() == 0:
                    db.add(
                        SavedRoute(
                            user_id=warga_user.id,
                            nama_rute="Alun-Alun Lamongan → Pasar Sidoharjo",
                            koordinat_asal={"lat": -7.1167, "lng": 112.4167},
                            koordinat_tujuan={"lat": -7.1215, "lng": 112.4235},
                            polyline_data=[[-7.1167, 112.4167], [-7.1190, 112.4200], [-7.1215, 112.4235]],
                            moda_transportasi=ModaTransportasi.motor,
                            jarak_km=1.45,
                            estimasi_menit=5,
                            catatan="Rute harian demo untuk pemantauan early-warning proyek jalan.",
                        )
                    )
                print(f"[SEEDED ACTIVITY] {email}")

        db.commit()
        print(f"\nSelesai. Seluruh akun demo menggunakan password: {DEMO_PASSWORD}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo_accounts()
