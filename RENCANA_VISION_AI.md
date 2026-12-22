# Rencana pemeriksaan foto dokumentasi CivicTrack

**Tujuan demo** — Admin Dinas dapat melihat apakah foto relevan dengan jenis pekerjaan, bagian apa yang terlihat, dan bukti apa yang masih dibutuhkan untuk meninjau klaim tahapan. Keputusan tetap pada petugas. AI tidak mengubah progres, menolak unggahan, atau memberi skor risiko proyek.

## 1. Batas versi pertama

- Gunakan foto unggahan langsung untuk proyek jalan. Video, tautan, dan kategori lain tetap mengikuti alur biasa tanpa analisis. Gunakan foto uji yang diizinkan dan bebas data pribadi.
- Pemeriksaan dimulai lewat tombol **Periksa foto** setelah server menyimpan foto. Jelaskan bahwa salinan foto akan dikirim ke penyedia AI eksternal. Batasi hasil ke petugas berwenang.
- Pisahkan relevansi foto dari kecukupan bukti tahapan. Tanpa tahapan yang dipilih, hanya periksa relevansi. Persentase keseluruhan proyek tidak dapat dibuktikan dari satu sudut pengambilan gambar.

| Contoh | Relevansi | Bukti tahapan | Tindakan |
|---|---|---|---|
| Pengaspalan terlihat, tahap pengaspalan | Relevan | Mendukung | Petugas meninjau hasil |
| Galian terlihat, klaim pengaspalan ruas yang sama sudah selesai | Relevan | Perlu ditinjau | Minta foto permukaan ruas yang dimaksud |
| Galian terlihat, hanya ada progres total 90% | Relevan | Tidak cukup bukti | Minta keterangan tahap dan lokasi |
| Foto makanan | Tidak relevan | Tidak cukup bukti | Sarankan ganti foto |
| Foto gelap atau buram | Tidak dapat dinilai | Tidak cukup bukti | Minta foto lebih jelas |

## 2. Urutan pengerjaan untuk satu pengembang

| Hari | Pekerjaan | Hasil yang harus bisa diuji |
|---|---|---|
| 1 | Uji model dan perbaiki alur unggah | Foto mendapat ID server, terkait tahapan yang benar, dan tetap ada setelah muat ulang. Satu foto uji berhasil dianalisis lewat akun Groq yang akan dipakai. |
| 2 | Buat layanan Vision, migrasi, dan endpoint | Hasil terstruktur tersimpan dan bisa dibaca ulang tanpa memanggil AI lagi. |
| 3 | Hubungkan dashboard, uji skenario utama | Demo dari unggah sampai petugas membaca alasan dan saran. |
| 4–5 | Uji variasi foto, kegagalan, hak akses, dan tinjauan manual | Riwayat keputusan petugas tersimpan, kegagalan dapat dipulihkan, dan hasil pengujian terdokumentasi. |

Estimasi mengasumsikan akses API multimodal tersedia dan foto uji sudah siap. Bila kuota atau akses belum tersedia, lanjutkan pengembangan dengan respons simulasi berlabel. Demo AI langsung tetap menunggu uji API nyata.

## 3. Rincian teknis

### Hari 1 — Pastikan bukti dan klaim terhubung

- Di frontend/src/components/dashboard/AdminDinasDashboard.tsx, ubah formulir agar memilih tahapan proyek dari server. Teruskan tahapan_id melalui frontend/src/services/api.ts ke endpoint unggah di backend/app/routers/documentation.py yang sudah menerima parameter tersebut.
- Jika unggah gagal, pertahankan formulir dan tampilkan coba lagi. Jangan gunakan URL pratinjau atau Date.now() sebagai bukti penyimpanan. Ambil ulang dokumentasi dari server setelah unggah dan saat halaman dibuka.
- Uji input gambar pada akun Groq dengan satu foto non-sensitif. Catat model yang tersedia, batas kuota, dan waktu respons. Pakai GROQ_VISION_MODEL terpisah dari GROQ_MODEL agar layanan rute tidak berubah. Pastikan anggaran demo tidak memicu biaya di luar kuota.

### Hari 2 — Pemeriksaan di FastAPI

- Tambahkan layanan vision_service.py dan konfigurasi VISION_ENABLED yang secara default mati. Gunakan kunci API hanya di backend. Buat salinan foto berukuran terbatas tanpa metadata. Kirim hanya gambar, kategori, deskripsi pekerjaan yang diperlukan, nama tahap, dan klaim progres terkait. Hindari nama pengguna, alamat lengkap, dan data kontrak.
- Usulan endpoint di bawah router proyek menggunakan POST /proyek/{id}/dokumentasi/{dok_id}/analisis dan GET pada jalur yang sama. Periksa peran, kepemilikan dinas, keterkaitan proyek dan dokumen, serta tipe media pada keduanya. Baca gambar tersimpan berdasarkan ID. Jangan menerima URL bebas.
- Untuk demo, tunggu hasil POST secara terpisah dari proses unggah, dengan batas waktu 20 detik. Cegah permintaan bersamaan untuk foto dan konteks yang sama. Gunakan kembali hasil sukses jika foto, klaim, model, dan versi instruksi sama. Jika klaim berubah, tandai hasil lama dan izinkan pemeriksaan baru.
- Minta keluaran JSON dengan relevansi, dukungan_tahap, observasi, keterbatasan, dan saran. Validasi pilihan status dan panjang teks dengan Pydantic. Perlakukan teks di foto sebagai data. Jangan meminta model menaksir persentase atau menyimpulkan kecurangan.
- Buat migrasi MySQL berikutnya dan model SQLAlchemy untuk riwayat analisis. Simpan ID dokumentasi, salinan klaim saat diperiksa, model, versi instruksi, waktu, status proses, hasil tervalidasi, dan kode kegagalan. Hindari menyimpan salinan gambar kedua di database atau log.
- Pisahkan kegagalan teknis dari penilaian foto. Timeout, respons tidak valid, dan kuota habis tidak boleh menghasilkan label tidak relevan. Jangan mengulang otomatis saat kuota habis.

### Hari 3–5 — Antarmuka, tinjauan, dan pengujian

- Pada kartu dokumentasi tampilkan status belum diperiksa, memeriksa, selesai, atau gagal. Tampilkan observasi, keterbatasan, dan tindakan berikutnya. Saat gagal, foto tetap tersedia. Saat kuota habis, tampilkan waktu coba kembali jika tersedia.
- Tambahkan keputusan petugas melalui endpoint terpisah dengan hak akses yang sama. Pilihan berupa bukti diterima, minta foto tambahan, atau perlu inspeksi. Catat petugas, waktu, dan alasan terpisah dari hasil AI.
- Uji backend dengan penyedia simulasi untuk hak akses lintas dinas, dokumen proyek lain, tipe media, JSON rusak, kuota habis, timeout, klik ganda, dan perubahan klaim. Uji frontend untuk unggahan gagal, muat ulang, serta hasil lama.
- Uji langsung sedikitnya 20 foto berizin yang telah dinilai manusia, empat per skenario pada tabel. Catat hasil AI dan petugas, jumlah peringatan keliru, kasus terlewat, waktu respons, dan konsumsi kuota. Sampel kecil ini untuk evaluasi demo saja.
- Sebelum penggunaan di lapangan, tinjau izin pemrosesan pihak ketiga, kebijakan retensi, penyamaran wajah dan pelat kendaraan, serta validasi hasil bersama pengawas proyek.

## 4. Kriteria demo siap

- Foto yang gagal tersimpan tidak muncul sebagai dokumentasi sah.
- Foto relevan tetap dapat ditandai kurang bukti untuk mendukung klaim pekerjaan tertentu.
- Foto buram, klaim tanpa konteks, dan gangguan API ditampilkan dengan penjelasan berbeda.
- Petugas dinas lain dan pengguna publik tidak dapat mengakses hasil internal.
- Hasil dapat dibuka kembali tanpa biaya panggilan ulang. Progres resmi tetap sama setelah analisis.
- Tunjukkan minimal satu hasil API nyata dan satu kegagalan yang ditangani dengan benar. Jika simulasi dipakai, beri label yang terlihat.
