CREATE TABLE IF NOT EXISTS laporan_status_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    laporan_id BIGINT NOT NULL,
    status_dari VARCHAR(32) NULL,
    status_ke VARCHAR(32) NOT NULL,
    catatan_tanggapan TEXT NOT NULL,
    diubah_oleh BIGINT NULL,
    nama_petugas VARCHAR(200) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_laporan_status_log_laporan_id (laporan_id),
    CONSTRAINT fk_laporan_status_log_laporan FOREIGN KEY (laporan_id)
        REFERENCES laporan_masyarakat(id) ON DELETE CASCADE,
    CONSTRAINT fk_laporan_status_log_user FOREIGN KEY (diubah_oleh)
        REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
