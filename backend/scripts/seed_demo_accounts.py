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
        print(f"\nSelesai. Seluruh akun demo menggunakan password: {DEMO_PASSWORD}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo_accounts()
