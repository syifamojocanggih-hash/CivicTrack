# Audit fungsional CivicTrack, 22 Desember 2026

Audit mencakup kode lokal beserta perubahan yang belum di-commit. Lokasi baris mengacu pada versi saat audit. Temuan berasal dari penelusuran kode kecuali jika disertai hasil simulasi. Langkah uji berikut dapat digunakan untuk memeriksa perbaikan.

## Prioritas tinggi

1. **Unggah gagal tetap masuk galeri lokal.** Di frontend/src/services/api.ts baris 2059–2089, kegagalan unggah menghasilkan null. Di frontend/src/components/dashboard/AdminDinasDashboard.tsx baris 1598–1659, formulir menggunakan pratinjau sebagai pengganti URL server, menambah item, lalu menutup dialog. Kesalahan penyimpanan lokal juga diabaikan. Simulasikan respons 500 saat unggah foto. Dialog seharusnya menampilkan kegagalan dan menawarkan coba lagi. Tampilkan status tersimpan hanya setelah server mengembalikan ID dan URL.
2. **Tautan dokumentasi hanya disimpan di browser.** Di komponen yang sama, baris 1616–1655, cabang URL melewati unggahan dan hanya memperbarui daftar lokal serta localStorage. Uji dengan menambahkan URL lalu membuka proyek dari browser lain. Simpan tautan dan metadata melalui API lalu baca ulang dari server.
3. **Daftar kosong masih menampilkan proyek contoh atau data lama.** frontend/src/App.tsx baris 58 dan 76–87 mengawali daftar dengan INITIAL_PROJECTS dan mengabaikan respons sukses berisi nol proyek. Simulasikan respons dengan items kosong saat membuka aplikasi dan setelah proyek terakhir dihapus dari perangkat lain. Kedua kondisi harus mengosongkan daftar serta cache. Pisahkan mode demo dari data publik.
4. **Statistik dapat menyesatkan.** Simulasi pada apiService.getStats dengan nol warga, tujuh laporan, nol dinas dan daftar dinas kosong menghasilkan “7 Laporan” untuk “Warga memantau” serta 5 untuk “Dinas terhubung”. Jika API statistik gagal, aplikasi juga mengembalikan seluruh angka contoh meskipun API proyek berhasil. Pertahankan nilai nol, pisahkan jumlah laporan dari jumlah warga dan tampilkan status gagal memuat jika API bermasalah. Lihat frontend/src/services/api.ts baris 306–334, frontend/src/components/StatStrip.tsx baris 28–37 dan frontend/src/data/mockData.ts baris 9.

## Prioritas menengah

5. **Daftar proyek utama berhenti di 100 entri.** frontend/src/services/api.ts baris 279–290 hanya meminta halaman pertama. backend/app/routers/projects.py baris 146 dan 200–201 membatasi hasil dan mengurutkan dari pembaruan terbaru. Uji dengan 101 proyek lalu cari proyek yang paling lama tidak diperbarui. Ambil halaman berikutnya sampai semua proyek tersedia untuk peta dan filter.

## Fitur terbatas

Tombol “Forget your password?” di frontend/src/components/LoginPage.tsx baris 641–655 hanya menampilkan petunjuk menghubungi admin. Jika pemulihan manual memang direncanakan, jelaskan cara tersebut pada label tombol. Pemulihan mandiri belum tersedia lewat tombol ini.

## Verifikasi

- TypeScript dan build produksi Vite berhasil. Vite memperingatkan ukuran bundel utama sekitar 942 kB setelah minifikasi.
- Vitest meluluskan 160 tes dalam 27 berkas.
- Simulasi statistik menggunakan modul layanan frontend dengan respons API buatan.
- Belum diuji langsung melalui browser dengan MySQL, dua perangkat, maupun layanan rute dan AI eksternal.
- Pytest menggunakan SQLite sementara. Klien uji macet saat inisialisasi sehingga interval tunggu selector dibatasi 2 ms hanya dalam proses uji. Hasilnya 104 lulus dan 1 gagal. backend/tests/test_osm_grounding_and_caching.py baris 141 mengharapkan sumber groq namun menerima osrm_grounded. Uji tunggal lulus saat GROQ_API_KEY diberi nilai dummy dan panggilan Groq disimulasikan oleh tes. Kondisi di backend/app/services/groq_service.py baris 616 memerlukan konfigurasi tersebut. Sebaiknya tes menetapkan sendiri konfigurasi tiruan dan menguji mode tanpa Groq secara terpisah. Koneksi OSRM juga mengalami kegagalan DNS saat pengujian.
