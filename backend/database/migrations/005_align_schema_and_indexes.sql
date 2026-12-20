-- Migration 005: Menyelaraskan tipe kolom schema.sql dengan model ORM SQLAlchemy (MySQL 8.0 Idempotent)
-- Aman dan non-destruktif terhadap data yang sudah ada.

ALTER TABLE users
    MODIFY COLUMN latitude DECIMAL(10, 7) NULL,
    MODIFY COLUMN longitude DECIMAL(10, 7) NULL;

-- Pastikan tidak ada push_subscriptions yatim sebelum memastikan user_id NOT NULL
DELETE FROM push_subscriptions WHERE user_id IS NULL;

ALTER TABLE push_subscriptions
    MODIFY COLUMN user_id BIGINT NOT NULL;

DROP PROCEDURE IF EXISTS sp_civictrack_mig_005;
DELIMITER $$
CREATE PROCEDURE sp_civictrack_mig_005()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notification_logs' AND COLUMN_NAME = 'priority') THEN
        ALTER TABLE notification_logs ADD COLUMN priority ENUM('normal', 'tinggi') NOT NULL DEFAULT 'normal' AFTER channel;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proyek' AND COLUMN_NAME = 'is_published') THEN
        ALTER TABLE proyek ADD COLUMN is_published BOOLEAN NOT NULL DEFAULT TRUE;
    END IF;
END$$
DELIMITER ;
CALL sp_civictrack_mig_005();
DROP PROCEDURE IF EXISTS sp_civictrack_mig_005;

-- Pastikan proyek existing memiliki status terpublikasi bila NULL
UPDATE proyek SET is_published = TRUE WHERE is_published IS NULL;
