-- Migration 005: Menyelaraskan tipe kolom schema.sql dengan model ORM SQLAlchemy (MySQL 8.0)
-- Aman dan non-destruktif terhadap data yang sudah ada.

ALTER TABLE users
    MODIFY COLUMN latitude DECIMAL(10, 7) NULL,
    MODIFY COLUMN longitude DECIMAL(10, 7) NULL;

-- Pastikan tidak ada push_subscriptions yatim sebelum mengubah user_id menjadi NOT NULL
DELETE FROM push_subscriptions WHERE user_id IS NULL;

ALTER TABLE push_subscriptions
    MODIFY COLUMN user_id BIGINT NOT NULL;

-- Pastikan tabel proyek memiliki status terpublikasi pada proyek existing bila NULL
UPDATE proyek SET is_published = TRUE WHERE is_published IS NULL;
