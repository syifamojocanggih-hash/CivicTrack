-- Migration 009: Tambah penanda is_seed pada tabel proyek (Idempoten MySQL 8.0+)
-- Membedakan DATA SEED/CONTOH dari DATA INPUTAN ASLI secara aman.
-- Baris asli tetap is_seed = 0 (FALSE); baris hasil seed (@civictrack.demo / PRJ-LMG-*) ditandai is_seed = 1 (TRUE).

SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'proyek'
      AND COLUMN_NAME = 'is_seed'
);

SET @sql_add_col := IF(
    @col_exists = 0,
    'ALTER TABLE proyek ADD COLUMN is_seed BOOLEAN NOT NULL DEFAULT FALSE AFTER is_published;',
    'SELECT 1;'
);

PREPARE stmt FROM @sql_add_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Tandai baris seed yang sudah ada berdasarkan pembuat akun demo atau pola kode_proyek seed
UPDATE proyek p
LEFT JOIN users u ON p.dibuat_oleh = u.id
SET p.is_seed = TRUE
WHERE (u.email LIKE '%@civictrack.demo' OR p.kode_proyek LIKE 'PRJ-LMG-%')
  AND p.is_seed = FALSE;
