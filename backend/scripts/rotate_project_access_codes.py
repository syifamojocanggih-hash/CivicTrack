"""
Script Migrasi / Rotasi Kode Akses Penanggung Jawab Proyek (CLI).
Menghasilkan kode akses acak baru (minimal 8 karakter, entropi CSPRNG) untuk seluruh proyek,
menyimpannya sebagai hash bcrypt di database, dan menampilkan kode asli SATU KALI ke terminal admin.

Jalankan dari direktori backend/:
    python scripts/rotate_project_access_codes.py
"""
import os
import sys
import secrets

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.project import Proyek


def generate_strong_code() -> str:
    return f"PJ-{secrets.token_hex(4).upper()}"


def rotate_codes():
    db = SessionLocal()
    try:
        projects = db.query(Proyek).order_by(Proyek.id.asc()).all()
        print("=" * 78)
        print("ROTASI KODE AKSES PENANGGUNG JAWAB PROYEK (SIMPAN SEKALI — DI-HASH BCRYPT DI DB)")
        print("=" * 78)
        print(f"{'ID':<4} | {'KODE PROYEK':<15} | {'KODE AKSES BARU':<14} | NAMA PROYEK")
        print("-" * 78)
        for p in projects:
            plain_code = generate_strong_code()
            p.kode_akses = get_password_hash(plain_code)
            print(f"{p.id:<4} | {(p.kode_proyek or '-'):<15} | {plain_code:<14} | {p.nama_proyek}")
        db.commit()
        print("=" * 78)
        print(f"Total {len(projects)} proyek berhasil dirotasi dan disimpan dalam bentuk hash bcrypt.")
    finally:
        db.close()


if __name__ == "__main__":
    rotate_codes()
