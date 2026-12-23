CREATE TABLE IF NOT EXISTS verifikasi_dokumentasi (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    analisis_id BIGINT NOT NULL,
    petugas_id BIGINT NOT NULL,
    nama_petugas VARCHAR(200) NOT NULL,
    keputusan VARCHAR(30) NOT NULL,
    alasan VARCHAR(1000) NOT NULL,
    created_at DATETIME NOT NULL,
    CONSTRAINT fk_verifikasi_analisis FOREIGN KEY (analisis_id)
        REFERENCES analisis_dokumentasi(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
