-- Migration 006: Pemantauan Keterlambatan Proyek, Revisi Jadwal, Verifikasi Aduan & Eskalasi Kontraktor (MySQL 8.0 Idempotent)
-- Aman dan non-destruktif terhadap data yang sudah ada.

DROP PROCEDURE IF EXISTS sp_civictrack_mig_006;
DELIMITER $$
CREATE PROCEDURE sp_civictrack_mig_006()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tahapan_progres' AND COLUMN_NAME = 'bobot_persen') THEN
        ALTER TABLE tahapan_progres ADD COLUMN bobot_persen SMALLINT NOT NULL DEFAULT 0 AFTER progres_persen;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tahapan_progres' AND COLUMN_NAME = 'tanggal_rencana_mulai') THEN
        ALTER TABLE tahapan_progres ADD COLUMN tanggal_rencana_mulai DATE NULL AFTER bobot_persen;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tahapan_progres' AND COLUMN_NAME = 'tanggal_rencana_selesai') THEN
        ALTER TABLE tahapan_progres ADD COLUMN tanggal_rencana_selesai DATE NULL AFTER tanggal_rencana_mulai;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tahapan_progres' AND COLUMN_NAME = 'tanggal_realisasi_mulai') THEN
        ALTER TABLE tahapan_progres ADD COLUMN tanggal_realisasi_mulai DATE NULL AFTER tanggal_rencana_selesai;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tahapan_progres' AND COLUMN_NAME = 'tanggal_realisasi_selesai') THEN
        ALTER TABLE tahapan_progres ADD COLUMN tanggal_realisasi_selesai DATE NULL AFTER tanggal_realisasi_mulai;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laporan_masyarakat' AND COLUMN_NAME = 'kategori') THEN
        ALTER TABLE laporan_masyarakat ADD COLUMN kategori ENUM('umum', 'keterlambatan', 'kualitas', 'keselamatan', 'lainnya') NOT NULL DEFAULT 'umum' AFTER user_id;
    END IF;
    ALTER TABLE laporan_masyarakat MODIFY COLUMN status_tindak_lanjut ENUM('baru', 'diproses', 'ditanggapi', 'terverifikasi', 'ditindaklanjuti', 'ditolak') NOT NULL DEFAULT 'baru';
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laporan_masyarakat' AND COLUMN_NAME = 'diverifikasi_oleh') THEN
        ALTER TABLE laporan_masyarakat ADD COLUMN diverifikasi_oleh BIGINT NULL AFTER ditanggapi_oleh;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laporan_masyarakat' AND COLUMN_NAME = 'diverifikasi_at') THEN
        ALTER TABLE laporan_masyarakat ADD COLUMN diverifikasi_at TIMESTAMP NULL AFTER diverifikasi_oleh;
    END IF;
END$$
DELIMITER ;
CALL sp_civictrack_mig_006();
DROP PROCEDURE IF EXISTS sp_civictrack_mig_006;

CREATE TABLE IF NOT EXISTS riwayat_revisi_jadwal (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tahapan_id BIGINT NOT NULL,
    proyek_id BIGINT NOT NULL,
    tanggal_lama VARCHAR(64) NOT NULL,
    tanggal_baru VARCHAR(64) NOT NULL,
    alasan TEXT NOT NULL,
    diubah_oleh BIGINT NOT NULL,
    waktu TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_rev_jadwal_proyek (proyek_id),
    INDEX idx_rev_jadwal_tahapan (tahapan_id),
    CONSTRAINT fk_rev_tahapan FOREIGN KEY (tahapan_id) REFERENCES tahapan_progres (id) ON DELETE CASCADE,
    CONSTRAINT fk_rev_proyek FOREIGN KEY (proyek_id) REFERENCES proyek (id) ON DELETE CASCADE,
    CONSTRAINT fk_rev_user FOREIGN KEY (diubah_oleh) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eskalasi_kontraktor (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    proyek_id BIGINT NOT NULL,
    aduan_id BIGINT NULL,
    dibuat_oleh BIGINT NOT NULL,
    tanggal DATE NOT NULL,
    jenis ENUM('teguran_lisan', 'teguran_tertulis', 'lainnya') NOT NULL DEFAULT 'teguran_lisan',
    catatan TEXT NOT NULL,
    tenggat_respon DATE NULL,
    status ENUM('terkirim', 'direspon', 'selesai') NOT NULL DEFAULT 'terkirim',
    respon_kontraktor TEXT NULL,
    tanggal_respon TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_eskalasi_proyek (proyek_id),
    INDEX idx_eskalasi_status (status),
    CONSTRAINT fk_eskalasi_proyek FOREIGN KEY (proyek_id) REFERENCES proyek (id) ON DELETE CASCADE,
    CONSTRAINT fk_eskalasi_aduan FOREIGN KEY (aduan_id) REFERENCES laporan_masyarakat (id) ON DELETE SET NULL,
    CONSTRAINT fk_eskalasi_user FOREIGN KEY (dibuat_oleh) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
