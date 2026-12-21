-- Migration 008: Tambah kolom privacy_accepted_at pada tabel users (Idempoten MySQL 8.0+)
-- Mencatat waktu persetujuan Kebijakan Privasi saat pengguna pertama kali masuk ke sistem.

SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'users'
      AND COLUMN_NAME = 'privacy_accepted_at'
);

SET @sql_add_col := IF(
    @col_exists = 0,
    'ALTER TABLE users ADD COLUMN privacy_accepted_at TIMESTAMP NULL AFTER push_token;',
    'SELECT 1;'
);

PREPARE stmt FROM @sql_add_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
