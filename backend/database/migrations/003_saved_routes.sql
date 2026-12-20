-- Migration 003: Saved Routes & Polyline Overlap Integration (MySQL 8.0 Idempotent)
-- CivicTrack Lamongan

CREATE TABLE IF NOT EXISTS saved_routes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    nama_rute VARCHAR(200) NOT NULL,
    koordinat_asal JSON NULL,
    koordinat_tujuan JSON NULL,
    polyline_data JSON NOT NULL,
    moda_transportasi ENUM('mobil', 'motor', 'jalan_kaki') NOT NULL DEFAULT 'mobil',
    jarak_km DECIMAL(6, 2) NULL,
    estimasi_menit INT NULL,
    catatan VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_saved_routes_user (user_id),
    INDEX idx_saved_routes_created (created_at),
    CONSTRAINT fk_saved_routes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
