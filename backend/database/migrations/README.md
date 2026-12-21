# Panduan Migrasi Database MySQL (Idempotent & Non-Destruktif)

Seluruh file migrasi di folder ini menggunakan sintaks **MySQL 8.0** dan dirancang aman untuk dijalankan secara berurutan pada database yang **sudah berisi data** tanpa perlu mengimpor ulang `schema.sql`.

## Urutan Eksekusi Aman
1. `002_notification_dispatcher.sql` — Menambahkan kolom lokasi user, kolom wilayah subscription (idempotent via `INFORMATION_SCHEMA`), dan tabel `notification_logs`.
2. `003_saved_routes.sql` — Membuat tabel `saved_routes` bila belum ada.
3. `004_add_desa_wilayah.sql` — Menambahkan dukungan desa/kelurahan bila belum diterapkan.
4. `005_align_schema_and_indexes.sql` — Menyelaraskan presisi `DECIMAL(10,7)`, `push_subscriptions.user_id NOT NULL`, kolom `priority`, dan `is_published = TRUE`.
5. `006_delay_monitoring_and_escalation.sql` — Menambah pemantauan keterlambatan, revisi jadwal, verifikasi aduan, dan eskalasi.
6. `007_delay_notification_state.sql` — Menambah state notifikasi transisi keterlambatan dan status eskalasi terverifikasi.
7. `008_privacy_acceptance.sql` — Menambah waktu persetujuan kebijakan privasi.
8. `009_proyek_is_seed.sql` — Menambah kolom `proyek.is_seed` dan mengklasifikasikan baris seed yang dikenali dari akun demo atau pola kode proyek.

> Catatan: Jangan jalankan `schema.sql` pada database produksi yang sudah berisi data.
>
> Error `Unknown column 'proyek.is_seed'` berarti aplikasi baru berjalan terhadap database yang belum menerapkan migration 009. Verifikasi dengan `SHOW COLUMNS FROM proyek LIKE 'is_seed';`. Jika hasil kosong, backup dan pastikan target database benar sebelum menerapkan migration 009. Uji migration pada salinan terlebih dahulu; jangan jalankan pada MySQL utama yang dilindungi dari perubahan.
