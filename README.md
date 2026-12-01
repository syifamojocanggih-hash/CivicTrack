# CivicTrack — Platform Transparansi & Pengawasan Pembangunan Daerah

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat&logo=vite&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat&logo=fastapi&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1?style=flat&logo=mysql&logoColor=white)
![Leaflet GIS](https://img.shields.io/badge/Leaflet-GIS-199900?style=flat&logo=leaflet&logoColor=white)

**CivicTrack** adalah platform web transparansi dan pengawasan pembangunan infrastruktur publik berbasis **Geospasial (GIS)** dan **Kecerdasan Buatan (AI)** dengan studi kasus **Kabupaten Lamongan (27 Kecamatan)**. CivicTrack menjembatani pemerintah daerah dan masyarakat agar setiap proyek APBD — mulai dari jalan, jembatan, drainase, fasilitas kesehatan, hingga ruang terbuka hijau — dapat dipantau secara terbuka, akuntabel, dan partisipatif.

---

## Fitur Utama

1. **Peta Spasial Interaktif (GIS 27 Kecamatan)**
   - Visualisasi sebaran 35+ proyek infrastruktur di atas batas poligon resmi 27 kecamatan Kabupaten Lamongan (Leaflet + MarkerCluster + GeoJSON).
   - Filter dinamis berdasarkan status proyek (*Berjalan*, *Rencana*, *Selesai*, *Ditangguhkan*), kategori sektor, kecamatan/desa bertingkat, serta rentang pagu anggaran.
2. **Deskripsi Terstruktur & Transparansi Pengadaan LPSE**
   - Informasi proyek ditampilkan secara terstruktur: ringkasan ramah warga, rincian teknis/kubikasi (*collapsible accordion*), serta kartu metadata resmi LPSE (PPK, Kontraktor Pelaksana, Konsultan Pengawas, Kepala Mandor, Nomor Kontrak SiRUP, dan Sumber Pembiayaan).
3. **AI Rute Alternatif (Smart Detour)**
   - Mendeteksi koridor jalan yang sedang ditutup atau terdampak konstruksi, lalu menghitung rekomendasi jalur *bypass* aman berdasarkan jaringan jalan OpenStreetMap (OSM) untuk moda Mobil, Motor, dan Jalan Kaki.
4. **Partisipasi Warga, Aduan Berbasis Foto & Rating Kepuasan**
   - Warga dapat melaporkan kendala lapangan dengan bukti foto/video tervalidasi keamanan (pengecekan *magic bytes* & batas ukuran), memantau status tindak lanjut dinas, serta memberi penilaian kualitas proyek.
5. **Dashboard Multi-Role (RBAC) & Evaluasi Cacat Fisik**
   - **Warga:** Pantau proyek, berlangganan notifikasi progres (Web Push), simpan rute rutin, dan kirim aduan.
   - **Admin Dinas / OPD & Penanggung Jawab Proyek:** Input proyek baru dengan pemetaan koordinat otomatis (*Point-in-Polygon*), manajemen linimasa & bobot fisik, unggah dokumentasi, dan tanggapi aduan.
   - **Pimpinan Daerah / Inspektorat:** Matriks kinerja 5 OPD, realisasi serapan APBD, *Early Warning System* proyek kritis, dan verifikasi evaluasi cacat fisik masa pemeliharaan.
   - **Media / Peneliti (Open Data API):** Akses endpoint data terbuka publik (`/api/v1/open-data/...`).

---

## Arsitektur & Struktur Proyek

```text
CivicTrack/
├── backend/                    # REST API FastAPI + SQLAlchemy + APScheduler
│   ├── app/
│   │   ├── core/               # Konfigurasi, koneksi DB, JWT security, rate limiter
│   │   ├── models/             # Model ORM (Proyek, Wilayah, User, Laporan, Evaluasi, Notifikasi)
│   │   ├── routers/            # Endpoint API v1 (auth, projects, ai_routes, reports, evaluations, open_data, dll.)
│   │   ├── schemas/            # Validasi request/response Pydantic v2
│   │   └── services/           # Layanan OSM routing, Web Push dispatcher, lifecycle scheduler
│   ├── database/
│   │   ├── schema.sql          # Skema tabel MySQL 8.0
│   │   ├── seed.sql            # Data awal 27 kecamatan, 5 OPD, 35+ proyek & 33 akun demo
│   │   └── migrations/         # Skrip migrasi SQL
│   ├── scripts/                # Utilitas inisialisasi & reset database
│   ├── tests/                  # 51 automated tests (Pytest)
│   └── requirements.txt
├── frontend/                   # SPA React 19 + TypeScript + Tailwind CSS v4 + Vite 8
│   ├── public/                 # Aset publik, logo CivicTrack, manifest PWA & service worker
│   ├── src/
│   │   ├── components/         # Komponen UI, Peta GIS, Modal Detail, AI Route, Dashboard Multi-Role
│   │   ├── data/               # GeoJSON 27 kecamatan & fallback mock data
│   │   ├── services/           # Klien HTTP API & sinkronisasi state
│   │   └── utils/              # Parser deskripsi LPSE, perhitungan spasial, Web Push
│   └── package.json
├── scripts/                    # Skrip bantu Docker & generator seed
├── uploads/                    # Direktori penyimpanan media unggahan & cache OSM
├── docker-compose.yml          # Orkestrasi MySQL 8.0 + FastAPI + Vite + phpMyAdmin
└── MASTER_AKUN_CIVICTRACK.md   # Daftar lengkap 33 akun demo pengujian
```

---

## Panduan Instalasi & Menjalankan Aplikasi

### Opsi 1: Menggunakan Docker Compose (Direkomendasikan)

Pastikan **Docker Desktop** sudah berjalan, lalu jalankan perintah berikut dari root repositori:

```bash
docker compose up -d --build
```

> **Catatan:** Di Windows, Anda juga dapat menjalankan skrip [`scripts/start_project.bat`](scripts/start_project.bat). Jika terdapat penambahan paket baru di `requirements.txt` atau `package.json`, selalu jalankan ulang dengan flag `--build`.

Setelah semua container aktif, akses layanan pada alamat berikut:
- **Frontend Web:** `http://localhost:5173`
- **Backend API & Swagger Docs:** `http://localhost:8000/docs`
- **phpMyAdmin (Database GUI):** `http://localhost:8081`
- **MySQL Server:** `localhost:3307` (`civictrack_db`, user: `root`, pass: `root`)

---

### Opsi 2: Instalasi Lokal (Tanpa Docker)

#### Prasyarat
- **Node.js** `>= 20.x` dan `npm`
- **Python** `>= 3.11`
- **MySQL 8.0** (misal melalui Laragon / XAMPP / MySQL Server lokal)

#### 1. Siapkan Database MySQL
Buat database `civictrack_db`, lalu impor skema dan data awal:

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS civictrack_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p civictrack_db < backend/database/schema.sql
mysql -u root -p civictrack_db < backend/database/seed.sql
```

#### 2. Jalankan Backend (FastAPI)
```bash
cd backend
python -m venv venv

# Aktifkan virtual environment:
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# Linux / macOS:
# source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Sesuaikan DATABASE_URL pada backend/.env dengan konfigurasi MySQL lokal Anda

uvicorn app.main:app --reload --port 8000
```

#### 3. Jalankan Frontend (React + Vite)
Buka terminal baru dari root repositori:

```bash
cd frontend
npm install
npm run dev
```

Buka browser dan akses `http://localhost:5173`.

---

## Akun Demo Pengujian

Seluruh akun demo menggunakan kata sandi default: **`password123`**

| Peran (Role) | Email | Instansi / Keterangan |
| :--- | :--- | :--- |
| **Warga Masyarakat** | `budi.santoso@civictrack.demo` | Warga Kec. Sukodadi (Lapor aduan, rating, rute rutin) |
| **Admin Dinas (OPD)** | `admin.binamarga@civictrack.demo` | Dinas PU Bina Marga (Input/edit proyek, linimasa, aduan) |
| **Pimpinan Daerah** | `pimpinan.lamongan@civictrack.demo` | Bappeda / Sekda (Matriks OPD, EWS, audit cacat fisik) |
| **Peneliti / Media** | `rahmat.peneliti@civictrack.demo` | Akses analitik & Open Data REST API |

Daftar lengkap 33 akun pengujian tersedia di [`MASTER_AKUN_CIVICTRACK.md`](MASTER_AKUN_CIVICTRACK.md).

---

## Pengujian Otomatis (Automated Tests)

### Frontend (Vitest — 86 Tests)
```bash
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

### Backend (Pytest — 51 Tests)
```bash
cd backend
pytest tests -q
```

---

## Sumber Data Geospasial
- Batas wilayah administrasi 27 kecamatan Kabupaten Lamongan bersumber dari **Badan Pusat Statistik (BPS) & Badan Informasi Geospasial (BIG)** melalui [UN OCHA HDX (COD-AB)](https://data.humdata.org/dataset/cod-ab-idn) (Lisensi: *Creative Commons Attribution CC BY 4.0 / CC BY-IGO*).
- Data jaringan jalan untuk fitur rute alternatif bersumber dari **OpenStreetMap (OSM)**.

---

## Tim Pengembang
Proyek ini dikembangkan oleh mahasiswa **D3 Teknik Informatika — Politeknik Elektronika Negeri Surabaya (PENS)**:
- **Ahmad Syifa'ul Falakhul Khayyi** (`3125521037`)
- **Aimatus Sholiha** (`3125521045`)
