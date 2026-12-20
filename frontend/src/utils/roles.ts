import type { UserRole } from '../types';

export type CanonicalRole = 'warga' | 'admin_dinas' | 'pimpinan_instansi';

export const ROLE_ALIAS_MAP: Record<string, CanonicalRole> = {
  warga: 'warga',
  masyarakat: 'warga',
  penanggung_jawab: 'admin_dinas',
  admin_dinas: 'admin_dinas',
  dinas: 'admin_dinas',
  aparatur_pemerintah: 'pimpinan_instansi',
  pimpinan_instansi: 'pimpinan_instansi',
  pimpinan: 'pimpinan_instansi',
};

export const ROLE_DISPLAY_LABELS: Record<CanonicalRole, string> = {
  warga: 'Warga Masyarakat',
  admin_dinas: 'Admin Dinas / Penanggung Jawab Proyek',
  pimpinan_instansi: 'Aparatur Pemerintah / Pimpinan Instansi',
};

/** Memetakan alias role lama/UI ke role kanonik backend/DB secara konsisten. */
export function normalizeUserRole(rawRole?: string | null): CanonicalRole {
  const key = (rawRole || '').trim().toLowerCase();
  return ROLE_ALIAS_MAP[key] || 'warga';
}

/** Mengembalikan label peran ramah pengguna untuk UI. */
export function getRoleDisplayLabel(role?: UserRole | string | null): string {
  return ROLE_DISPLAY_LABELS[normalizeUserRole(role)];
}
