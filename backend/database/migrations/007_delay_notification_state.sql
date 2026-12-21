-- Migration 007: State Notifikasi Transisi Keterlambatan & Status Terverifikasi Eskalasi (MySQL 8.0 Idempotent)

DROP PROCEDURE IF EXISTS sp_civictrack_mig_007;
DELIMITER $$
CREATE PROCEDURE sp_civictrack_mig_007()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proyek' AND COLUMN_NAME = 'last_delay_notified_status') THEN
        ALTER TABLE proyek ADD COLUMN last_delay_notified_status VARCHAR(50) NULL AFTER is_published;
    END IF;
    ALTER TABLE eskalasi_kontraktor MODIFY COLUMN status ENUM('terkirim', 'terverifikasi', 'direspon', 'selesai') NOT NULL DEFAULT 'terkirim';
END$$
DELIMITER ;
CALL sp_civictrack_mig_007();
DROP PROCEDURE IF EXISTS sp_civictrack_mig_007;
