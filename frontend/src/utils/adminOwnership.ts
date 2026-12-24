import type { ProyekItem, UserProfile } from '../types';

export const isAdminDinasRole = (user: UserProfile | null | undefined): boolean =>
  Boolean(
    user &&
      (user.role === 'admin_dinas' ||
        user.role === 'penanggung_jawab' ||
        user.role === 'pemerintah')
  );

export const isPimpinanRole = (user: UserProfile | null | undefined): boolean =>
  Boolean(user && (user.role === 'pimpinan_instansi' || user.role === 'aparatur_pemerintah'));

export const isGovUser = (user: UserProfile | null | undefined): boolean =>
  isAdminDinasRole(user) || isPimpinanRole(user);

const normalize = (value?: string | null): string => (value || '').trim().toLowerCase();

export const readUnlockedProject = (): ProyekItem | null => {
  try {
    const raw = sessionStorage.getItem('civictrack_pj_unlocked_project');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.id === 'number' && parsed.nama_proyek ? parsed : null;
  } catch {
    return null;
  }
};

export const canAdminManageProject = (
  user: UserProfile | null | undefined,
  project: ProyekItem | null | undefined
): boolean => {
  if (!user || !project) return false;
  if (isPimpinanRole(user)) return true;
  if (!isAdminDinasRole(user)) return false;

  if (user.dinas_id != null && project.dinas_id != null && user.dinas_id === project.dinas_id) {
    return true;
  }

  const userDinas = normalize(user.nama_dinas);
  const projectDinas = normalize(project.nama_dinas);
  if (userDinas && projectDinas && (projectDinas.includes(userDinas) || userDinas.includes(projectDinas))) {
    return true;
  }

  const userName = normalize(user.nama);
  const ppkName = normalize(project.pejabat_pembuat_komitmen);
  if (userName && ppkName && ppkName.includes(userName)) {
    return true;
  }

  const unlockedId = readUnlockedProject()?.id;
  if (unlockedId != null && unlockedId === project.id) {
    return true;
  }

  return false;
};

export const canViewApbdTransparency = (
  user: UserProfile | null | undefined,
  project: ProyekItem | null | undefined
): boolean => {
  if (!project) return false;
  // Tamu & warga tetap dapat melihat transparansi publik
  if (!user || !isGovUser(user)) return true;
  if (isPimpinanRole(user)) return true;
  return canAdminManageProject(user, project);
};
