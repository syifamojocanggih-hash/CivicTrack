-- 013_approval_workflows.sql
-- Alur (B) Persetujuan Perubahan APBD, (A) Revisi Jadwal & Eskalasi,
-- (C) Bukti Perbaikan Evaluasi Cacat (FHO), dan Approval Audit Log.

CREATE TABLE IF NOT EXISTS pengajuan_perubahan_apbd (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    proyek_id BIGINT NOT NULL,
    pending_key BIGINT NULL UNIQUE,
    diajukan_oleh BIGINT NOT NULL,
    perubahan_json JSON NOT NULL,
    alasan TEXT NOT NULL,
    status ENUM('menunggu', 'disetujui', 'ditolak') NOT NULL DEFAULT 'menunggu',
    diputuskan_oleh BIGINT NULL,
    alasan_keputusan TEXT NULL,
    diputuskan_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_apbd_pengajuan_proyek (proyek_id),
    INDEX idx_apbd_pengajuan_status (status),
    CONSTRAINT fk_apbd_pengajuan_proyek FOREIGN KEY (proyek_id)
        REFERENCES proyek(id) ON DELETE CASCADE,
    CONSTRAINT fk_apbd_pengajuan_pengaju FOREIGN KEY (diajukan_oleh)
        REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_apbd_pengajuan_pemutus FOREIGN KEY (diputuskan_oleh)
        REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pengajuan_revisi_jadwal (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    proyek_id BIGINT NOT NULL,
    pending_key BIGINT NULL UNIQUE,
    diajukan_oleh BIGINT NOT NULL,
    target_lama DATE NOT NULL,
    target_baru DATE NOT NULL,
    alasan TEXT NOT NULL,
    lampiran_url VARCHAR(500) NULL,
    status ENUM('menunggu', 'disetujui', 'ditolak') NOT NULL DEFAULT 'menunggu',
    diputuskan_oleh BIGINT NULL,
    alasan_keputusan TEXT NULL,
    diputuskan_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_revisi_pengajuan_proyek (proyek_id),
    INDEX idx_revisi_pengajuan_status (status),
    CONSTRAINT fk_revisi_pengajuan_proyek FOREIGN KEY (proyek_id)
        REFERENCES proyek(id) ON DELETE CASCADE,
    CONSTRAINT fk_revisi_pengajuan_pengaju FOREIGN KEY (diajukan_oleh)
        REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_revisi_pengajuan_pemutus FOREIGN KEY (diputuskan_oleh)
        REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS approval_audit_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    entitas VARCHAR(32) NOT NULL,
    entitas_id BIGINT NOT NULL,
    proyek_id BIGINT NOT NULL,
    status_lama VARCHAR(40) NULL,
    status_baru VARCHAR(40) NOT NULL,
    alasan TEXT NULL,
    dilakukan_oleh BIGINT NOT NULL,
    nama_pelaku VARCHAR(200) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_approval_audit_entitas (entitas, entitas_id),
    INDEX idx_approval_audit_proyek (proyek_id),
    CONSTRAINT fk_approval_audit_proyek FOREIGN KEY (proyek_id)
        REFERENCES proyek(id) ON DELETE CASCADE,
    CONSTRAINT fk_approval_audit_user FOREIGN KEY (dilakukan_oleh)
        REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Alur C: Kolom tambahan pada dokumentasi_evaluasi
SET @ddl = IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='dokumentasi_evaluasi' AND column_name='jenis_bukti'),
    'SELECT 1',
    'ALTER TABLE dokumentasi_evaluasi ADD COLUMN jenis_bukti VARCHAR(20) NOT NULL DEFAULT ''sebelum'''
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Alur C: Kolom tambahan pada evaluasi_pembangunan
SET @ddl = IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='evaluasi_pembangunan' AND column_name='perbaikan_selesai_at'),
    'SELECT 1',
    'ALTER TABLE evaluasi_pembangunan ADD COLUMN perbaikan_selesai_at DATETIME NULL'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='evaluasi_pembangunan' AND column_name='konfirmasi_warga'),
    'SELECT 1',
    'ALTER TABLE evaluasi_pembangunan ADD COLUMN konfirmasi_warga VARCHAR(20) NULL'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='evaluasi_pembangunan' AND column_name='alasan_warga'),
    'SELECT 1',
    'ALTER TABLE evaluasi_pembangunan ADD COLUMN alasan_warga TEXT NULL'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='evaluasi_pembangunan' AND column_name='konfirmasi_warga_at'),
    'SELECT 1',
    'ALTER TABLE evaluasi_pembangunan ADD COLUMN konfirmasi_warga_at DATETIME NULL'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Perluas ENUM status pada evaluasi_pembangunan agar mendukung alur FHO penuh
ALTER TABLE evaluasi_pembangunan
    MODIFY COLUMN status ENUM(
        'terjadwal',
        'menunggu_verifikasi',
        'dalam_peninjauan_ulang',
        'terverifikasi_perlu_tindak_lanjut',
        'selesai_ditindaklanjuti',
        'ditolak_tidak_terbukti',
        'dilaporkan',
        'dijadwalkan',
        'perbaikan_selesai',
        'ditutup'
    ) NOT NULL DEFAULT 'menunggu_verifikasi';
