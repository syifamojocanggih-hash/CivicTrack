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
2. **Deskripsi Terstruktur & Ringkasan Informasi Kontrak**
   - Informasi proyek ditampilkan secara terstruktur: ringkasan ramah warga, rincian teknis/kubikasi (*collapsible accordion*), serta kartu informasi pengadaan yang **diekstrak dari deskripsi kontrak** (PPK, Kontraktor Pelaksana, Konsultan Pengawas, Kepala Mandor, Nomor Kontrak, dan Sumber Pembiayaan).
3. **AI Rute Alternatif (Smart Detour)**
   - Mendeteksi koridor jalan yang sedang ditutup atau terdampak konstruksi, lalu menghitung rekomendasi jalur *bypass* aman berdasarkan jaringan jalan OpenStreetMap (OSM) untuk moda Mobil, Motor, dan Jalan Kaki.
4. **Partisipasi Warga, Aduan Berbasis Foto & Rating Kepuasan**
   - Warga dapat melaporkan kendala lapangan dengan bukti foto/video yang melalui validasi ekstensi, *magic bytes*, pemeriksaan integritas gambar (Pillow) dengan batas piksel anti-*decompression bomb*, penghapusan metadata EXIF/GPS, dan penamaan berkas UUID acak, serta memantau status tindak lanjut dinas dan memberi penilaian kualitas proyek.
5. **Dashboard Multi-Role (RBAC) & Evaluasi Cacat Fisik**
   - **Warga:** Pantau proyek, berlangganan notifikasi progres (Web Push), simpan rute rutin, dan kirim aduan.
   - **Admin Dinas / OPD & Penanggung Jawab Proyek:** Input proyek baru dengan pemetaan koordinat otomatis (*Point-in-Polygon*), manajemen linimasa & bobot fisik, unggah dokumentasi, dan tanggapi aduan.
   - **Pimpinan Daerah / Inspektorat:** Matriks kinerja 5 OPD, realisasi serapan APBD, *Early Warning System* proyek kritis, dan verifikasi evaluasi cacat fisik masa pemeliharaan.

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
│   │   ├── seed.sql            # Data awal 27 kecamatan, 5 OPD, 35+ proyek & 31 akun demo
│   │   └── migrations/         # Skrip migrasi SQL
│   ├── scripts/                # Utilitas inisialisasi & reset database
│   ├── backend/tests/            # Automated tests (Pytest)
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
└── MASTER_AKUN_CIVICTRACK.md   # Daftar lengkap 31 akun demo pengujian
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
- **Frontend Web (Docker):** `http://localhost:5173` (untuk `npm run dev` lokal via `start.ps1`: `http://localhost:5175`)
- **Backend API & Swagger Docs:** `http://localhost:8000/docs`
- **phpMyAdmin (Database GUI):** `http://localhost:8081`
- **MySQL Server:** `localhost:3307` (Docker) / `localhost:3306` (Laragon/lokal) (`civictrack_db`, user: `root`)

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

Buka browser dan akses `http://localhost:5175` (atau `http://localhost:5173` bila port berbeda). Anda juga dapat menjalankan backend, frontend, dan MySQL sekaligus dari root repositori dengan `npm run dev`.

---

## Akun Demo

Akun demo dapat dibuat atau disinkronkan ulang menggunakan skrip seed dengan hash password `bcrypt` asli:

```bash
cd backend
python scripts/seed_demo_accounts.py
```

Seluruh akun demo standar di bawah ini menggunakan kata sandi: **`password123`**

| Peran (Role) | Email | Instansi / Keterangan |
| :--- | :--- | :--- |
| **Warga Masyarakat** (`warga`) | `budi.santoso@civictrack.demo` | Warga Kec. Sukodadi (Lapor aduan, rating, rute rutin) |
| **Admin Dinas / OPD** (`admin_dinas`) | `admin.binamarga@civictrack.demo` | Dinas PU Bina Marga (Input/edit proyek, linimasa, aduan) |
| **Penanggung Jawab Proyek** (`admin_dinas`) | `pj.proyek@civictrack.demo` | Penanggung jawab proyek lapangan (Verifikasi kode akses proyek) |
| **Pimpinan Instansi** (`pimpinan_instansi`) | `pimpinan.lamongan@civictrack.demo` | Bappeda / Sekda (Matriks OPD, EWS, audit cacat fisik) |

> **Catatan Keamanan & Alias Peran:** Registrasi publik (`POST /api/v1/auth/register`) selalu menetapkan peran `warga`. Akun berprivilese (`admin_dinas`, `pimpinan_instansi`) hanya dibuat melalui skrip seed/CLI. Di UI/dokumentasi lama, istilah `penanggung_jawab` dipetakan ke peran kanonik `admin_dinas`, dan `aparatur_pemerintah` dipetakan ke `pimpinan_instansi`. Untuk merotasi kode akses proyek penanggung jawab menjadi hash `bcrypt` acak minimal 8 karakter, jalankan `python backend/scripts/rotate_project_access_codes.py`.

Daftar lengkap akun pengujian tersedia di [`MASTER_AKUN_CIVICTRACK.md`](MASTER_AKUN_CIVICTRACK.md).

---

## Pengujian Otomatis (Automated Tests)

### Frontend (Vitest — 100 Tests)
```bash
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

### Backend (Pytest — 65 Tests)
```bash
cd backend
pytest tests -q
```

---

## Ekspor Dataset Tahapan (Untuk Analisis Masa Depan)

CivicTrack menyediakan script ekspor dataset per tahapan ke format CSV (menggunakan data nyata dari tabel `proyek`, `tahapan_progres`, `laporan_masyarakat`, dan `riwayat_revisi_jadwal`):

```bash
cd backend
python scripts/export_dataset_tahapan.py --output dataset_tahapan.csv
```

> **Catatan:** Sistem pemantauan keterlambatan saat ini berjalan sepenuhnya berbasis aturan (*rule-based* melalui `delay_service.py`) tanpa library Machine Learning. Pelatihan model prediktif baru layak dipertimbangkan setelah data historis tahapan proyek nyata terkumpul cukup banyak dan tervalidasi.

### Seed Jadwal Uji Pengembangan (Dev Only)

Untuk mengisi contoh jadwal tahapan pada lingkungan **development** (menghasilkan proyek berstatus `tepat_waktu`, `berisiko`, `terlambat`, dan `selesai`), jalankan:

```bash
cd backend
python scripts/seed_dev_jadwal.py
```

> **Peringatan:** Data yang dihasilkan adalah **data uji pengembangan**, bukan data resmi. Script ini otomatis menolak eksekusi jika `ENVIRONMENT=production`.

---

## Production Hardening Roadmap

### Pemeriksaan keterlambatan dan worker

Scheduler memeriksa transisi keterlambatan sekali sehari pada **00:01 WIB** (APScheduler `CronTrigger` di `backend/app/core/scheduler.py`). Untuk lingkungan multi-worker, jalankan scheduler hanya pada satu proses/worker aplikasi; worker lain boleh melayani request tanpa menjalankan scheduler. Klaim status notifikasi memakai `UPDATE` bersyarat agar hanya worker yang berhasil mengubah baris yang mengirim notifikasi. Bila deployment menjalankan beberapa replika, tetapkan satu replika scheduler khusus.

Sebelum deployment skala produksi penuh di lingkungan pemerintahan, berikut daftar penguatan keamanan yang direncanakan:

1. **Autentikasi & Sesi:** Memindahkan penyimpanan JWT dari `localStorage` ke cookie `HttpOnly` + `Secure` + `SameSite`, disertai *refresh token rotation* dan daftar revokasi saat logout.
2. **Rate Limiting Terdistribusi:** Memindahkan backend SlowAPI dari *in-memory* ke **Redis** agar konsisten di multi-worker, serta mengonfigurasi ekstraksi IP klien berbasis *trusted* `X-Forwarded-For` di belakang reverse proxy (Nginx/Cloudflare).
3. **Pemindaian Antivirus Unggahan:** Mengintegrasikan pemindaian *malware* otomatis (misalnya **ClamAV**) sebelum berkas media dipublikasikan.
4. **Validasi Video Mendalam:** Menggunakan **`ffprobe`** untuk memverifikasi *container*, *codec*, durasi, dan integritas *stream* video secara menyeluruh (tidak hanya header *magic bytes* `ftyp`).
5. **Penyimpanan Objek & Origin Terpisah:** Memindahkan berkas unggahan dari disk lokal (`/uploads`) ke *object storage* terpisah (**S3 / Cloudflare R2**) yang disajikan melalui domain/origin terpisah dengan header `Content-Disposition` dan CSP ketat.

---

## Sumber Data Geospasial
- Batas wilayah administrasi 27 kecamatan Kabupaten Lamongan bersumber dari **Badan Pusat Statistik (BPS) & Badan Informasi Geospasial (BIG)** melalui [UN OCHA HDX (COD-AB)](https://data.humdata.org/dataset/cod-ab-idn) (Lisensi: *Creative Commons Attribution CC BY 4.0 / CC BY-IGO*).
- Data jaringan jalan untuk fitur rute alternatif bersumber dari **OpenStreetMap (OSM)**.

---

## Tim Pengembang
Proyek ini dikembangkan oleh mahasiswa **D3 Teknik Informatika — Politeknik Elektronika Negeri Surabaya (PENS)**:
- **Ahmad Syifa'ul Falakhul Khayyi** (`3125521037`)
- **Aimatus Sholiha** (`3125521045`)
- **Adhitya Ramadhan** (`3125521047`)
