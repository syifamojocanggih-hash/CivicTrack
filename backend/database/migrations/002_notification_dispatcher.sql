-- Migration 002: Notification Dispatcher & Early Warning Logs (MySQL 8.0 Idempotent)
-- CivicTrack Lamongan

DROP PROCEDURE IF EXISTS sp_civictrack_mig_002;
DELIMITER $$
CREATE PROCEDURE sp_civictrack_mig_002()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'latitude') THEN
        ALTER TABLE users ADD COLUMN latitude DECIMAL(10, 7) NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'longitude') THEN
        ALTER TABLE users ADD COLUMN longitude DECIMAL(10, 7) NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'wilayah_id') THEN
        ALTER TABLE users ADD COLUMN wilayah_id BIGINT NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'desa_id') THEN
        ALTER TABLE users ADD COLUMN desa_id BIGINT NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'push_token') THEN
        ALTER TABLE users ADD COLUMN push_token VARCHAR(255) NULL;
    END IF;

    ALTER TABLE subscription_notifikasi MODIFY COLUMN proyek_id BIGINT NULL;

    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscription_notifikasi' AND COLUMN_NAME = 'wilayah_id') THEN
        ALTER TABLE subscription_notifikasi ADD COLUMN wilayah_id BIGINT NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscription_notifikasi' AND COLUMN_NAME = 'desa_id') THEN
        ALTER TABLE subscription_notifikasi ADD COLUMN desa_id BIGINT NULL;
    END IF;
END$$
DELIMITER ;
CALL sp_civictrack_mig_002();
DROP PROCEDURE IF EXISTS sp_civictrack_mig_002;

CREATE TABLE IF NOT EXISTS notification_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    proyek_id BIGINT NULL,
    user_id BIGINT NULL,
    trigger_type VARCHAR(50) NOT NULL,
    channel VARCHAR(30) NOT NULL DEFAULT 'all',
    priority ENUM('normal', 'tinggi') NOT NULL DEFAULT 'normal',
    judul VARCHAR(200) NOT NULL,
    pesan TEXT NOT NULL,
    target_type VARCHAR(50) NOT NULL DEFAULT 'radius',
    radius_meter INT NULL,
    distance_meters DOUBLE NULL,
    is_delivered BOOLEAN NOT NULL DEFAULT TRUE,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notif_logs_proyek (proyek_id),
    INDEX idx_notif_logs_user (user_id),
    INDEX idx_notif_logs_trigger (trigger_type),
    INDEX idx_notif_logs_created (created_at),
    CONSTRAINT fk_notif_logs_proyek FOREIGN KEY (proyek_id) REFERENCES proyek(id) ON DELETE CASCADE,
    CONSTRAINT fk_notif_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
