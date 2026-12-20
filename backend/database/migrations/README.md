# Panduan Migrasi Database MySQL (Idempotent & Non-Destruktif)

Seluruh file migrasi di folder ini menggunakan sintaks **MySQL 8.0** dan dirancang aman untuk dijalankan secara berurutan pada database yang **sudah berisi data** tanpa perlu mengimpor ulang `schema.sql`.

## Urutan Eksekusi Aman
1. `002_notification_dispatcher.sql` — Menambahkan kolom lokasi user, kolom wilayah subscription (idempotent via `INFORMATION_SCHEMA`), dan tabel `notification_logs`.
2. `003_saved_routes.sql` — Membuat tabel `saved_routes` bila belum ada.
3. `004_add_desa_wilayah.sql` — Menambahkan dukungan desa/kelurahan bila belum diterapkan.
4. `005_align_schema_and_indexes.sql` — Menyelaraskan presisi `DECIMAL(10,7)`, `push_subscriptions.user_id NOT NULL`, kolom `priority`, dan `is_published = TRUE`.

> Catatan: Jangan jalankan `schema.sql` pada database produksi yang sudah berisi data.
