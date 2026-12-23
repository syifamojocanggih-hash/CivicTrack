SET @ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='dokumentasi_proyek' AND column_name='judul'), 'SELECT 1', 'ALTER TABLE dokumentasi_proyek ADD COLUMN judul VARCHAR(200) NULL');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='dokumentasi_proyek' AND column_name='deskripsi'), 'SELECT 1', 'ALTER TABLE dokumentasi_proyek ADD COLUMN deskripsi TEXT NULL');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS analisis_dokumentasi (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    dokumentasi_id BIGINT NOT NULL,
    kunci CHAR(64) UNIQUE,
    tahapan_id BIGINT NULL,
    nama_tahap VARCHAR(150),
    progres_persen SMALLINT,
    model VARCHAR(150) NOT NULL,
    versi_instruksi CHAR(64) NOT NULL,
    status VARCHAR(16) NOT NULL,
    hasil JSON,
    kode_error SMALLINT,
    created_at DATETIME NOT NULL,
    CONSTRAINT fk_analisis_dok FOREIGN KEY (dokumentasi_id)
        REFERENCES dokumentasi_proyek(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
