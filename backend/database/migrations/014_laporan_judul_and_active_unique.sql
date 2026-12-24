-- Migrasi 014 (non-destruktif):
-- 1. Menambah kolom `judul` nullable pada `laporan_masyarakat` agar judul & uraian tersimpan terpisah.
-- 2. Menambah generated column VIRTUAL `active_user_proyek` dan UNIQUE INDEX untuk menjamin
--    maksimal 1 aduan aktif (status: baru, diproses, terverifikasi) per warga per proyek di level DB.
-- Catatan:
-- - `ditanggapi`, `ditindaklanjuti`, dan `ditolak` dianggap tidak aktif/selesai sehingga bernilai NULL
--   dan tidak memblokir warga membuat aduan baru di proyek yang sama setelah aduan sebelumnya selesai.
-- - Menggunakan VIRTUAL (bukan STORED) karena kolom proyek_id dan user_id memiliki FK ON DELETE CASCADE.

SET @has_judul := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'laporan_masyarakat'
      AND COLUMN_NAME = 'judul'
);
SET @sql_judul := IF(
    @has_judul = 0,
    'ALTER TABLE laporan_masyarakat ADD COLUMN judul VARCHAR(160) NULL AFTER kategori',
    'SELECT 1'
);
PREPARE stmt_judul FROM @sql_judul;
EXECUTE stmt_judul;
DEALLOCATE PREPARE stmt_judul;

SET @has_active_col := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'laporan_masyarakat'
      AND COLUMN_NAME = 'active_user_proyek'
);
SET @sql_active_col := IF(
    @has_active_col = 0,
    'ALTER TABLE laporan_masyarakat ADD COLUMN active_user_proyek VARCHAR(64) GENERATED ALWAYS AS (IF(status_tindak_lanjut IN (''baru'', ''diproses'', ''terverifikasi''), CONCAT(proyek_id, '':'', user_id), NULL)) VIRTUAL',
    'SELECT 1'
);
PREPARE stmt_active_col FROM @sql_active_col;
EXECUTE stmt_active_col;
DEALLOCATE PREPARE stmt_active_col;

SET @has_uq := (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'laporan_masyarakat'
      AND INDEX_NAME = 'uq_laporan_aktif_user_proyek'
);
SET @sql_uq := IF(
    @has_uq = 0,
    'CREATE UNIQUE INDEX uq_laporan_aktif_user_proyek ON laporan_masyarakat (active_user_proyek)',
    'SELECT 1'
);
PREPARE stmt_uq FROM @sql_uq;
EXECUTE stmt_uq;
DEALLOCATE PREPARE stmt_uq;
