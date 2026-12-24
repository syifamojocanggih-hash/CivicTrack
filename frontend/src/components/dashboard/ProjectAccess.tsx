import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, FolderOpen, Hash, KeyRound, LoaderCircle, LogOut, MapPin, UserRound } from 'lucide-react';
import { apiService } from '../../services/api';
import type { ProyekItem, UserProfile } from '../../types';
import { getProjectEffectiveCode } from '../../utils/projectTechnicalData';
import { CivicTrackLogo } from '../CivicTrackLogo';
import lamongan from '../../assets/alun_alun_lamongan.jpg';

interface ProjectAccessProps {
  user: UserProfile;
  projects: ProyekItem[];
  onOpen: (project: ProyekItem) => void;
  onLogout: () => void;
}

export function ProjectAccess({ user, projects, onOpen, onLogout }: ProjectAccessProps) {
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const examples = projects.filter(project => project.is_seed).slice(0, 4);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const code = String(fields.get('project_code') ?? '').trim().toUpperCase();
    const key = String(fields.get('project_key') ?? '').trim();
    if (!code || !key) {
      setError('Isi kode proyek dan kunci akses terlebih dahulu.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const result = await apiService.verifyProjectAccess(code, key);
      if (result.success && result.proyek) {
        onOpen(result.proyek);
      } else {
        setError(result.message || 'Periksa kembali kode proyek dan kunci akses Anda.');
      }
    } catch (err) {
      setError(err instanceof Error && !(err instanceof TypeError)
        ? err.message : 'Verifikasi gagal. Periksa koneksi Anda dan coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  const fieldStyle = 'w-full h-12 rounded-xl border border-outline bg-white pl-11 pr-4 placeholder:text-slate-500 focus:outline-2 focus:outline-primary focus:outline-offset-1';
  return (
    <div className="min-h-dvh bg-[#F5F7FA] text-on-surface">
      <header className="border-b border-hairline bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 sm:px-8 [@media(max-height:480px)]:py-1">
          <CivicTrackLogo subtitle="Kabupaten Lamongan" />
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-5 text-sm">
            <div className="hidden items-center gap-3 sm:flex">
              <UserRound aria-hidden className="size-9 rounded-full bg-tint p-2 text-primary" />
              <div>
                <p className="max-w-56 truncate font-bold">{user.nama}</p>
                <p className="text-xs text-on-surface-variant">Penanggung Jawab Proyek</p>
              </div>
            </div>
            <button type="button" onClick={onLogout} className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2 font-semibold text-primary transition-colors hover:bg-tint active:bg-slate-200">
              <LogOut aria-hidden size={17} /> Keluar Akun
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10 [@media(max-height:820px)]:py-4 [@media(max-height:480px)]:pt-2">
        <section className="grid overflow-hidden rounded-3xl border border-hairline bg-white shadow-sm md:grid-cols-[.93fr_1.07fr]">
          <div className="relative isolate flex flex-col justify-end bg-primary-pressed p-6 text-white sm:p-9 lg:p-10">
            <img src={lamongan} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
            <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#08253f] via-[#0b3052]/85 to-[#0b3052]/45 md:to-[#0b3052]/10" />
            <p className="mb-2 text-sm font-semibold text-cyan-100 wrap-anywhere">Selamat datang, {user.nama}!</p>
            <h1 className="font-heading text-3xl font-extrabold tracking-tight lg:text-4xl">Mulai kelola proyek</h1>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-100 sm:text-base">
              Buka lembar kerja untuk memperbarui progres, mengunggah dokumentasi, dan menanggapi aduan warga.
            </p>
          </div>

          <form onSubmit={verify} className="space-y-4 p-5 sm:p-8 lg:px-11 [@media(max-height:820px)]:py-5 [@media(max-height:480px)]:space-y-2 [@media(max-height:480px)]:py-3">
            <div>
              <h2 className="font-heading text-xl font-bold">Akses lembar kerja</h2>
              <p className="mt-1 text-sm text-on-surface-variant">Gunakan kode dan kunci dari pimpinan dinas.</p>
            </div>
            <div>
              <label htmlFor="project-code" className="text-sm font-semibold">Kode registrasi proyek</label>
              <div className="relative mt-1.5">
                <Hash aria-hidden className="absolute top-3.5 left-4 size-5 text-slate-500" />
                <input id="project-code" name="project_code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                  placeholder="Contoh: SKD-SKD-001" required readOnly={busy} className={fieldStyle} />
              </div>
            </div>
            <div>
              <label htmlFor="project-key" className="text-sm font-semibold">Kunci akses proyek</label>
              <div className="relative mt-1.5">
                <KeyRound aria-hidden className="absolute top-3.5 left-4 size-5 text-slate-500" />
                <input id="project-key" name="project_key" type={showKey ? 'text' : 'password'} autoComplete="off"
                  placeholder="Masukkan kunci akses" required readOnly={busy} className={fieldStyle + ' pr-12'} />
                <button type="button" aria-label={showKey ? 'Sembunyikan kunci akses' : 'Tampilkan kunci akses'}
                  onClick={() => setShowKey(value => !value)} className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-xl text-slate-500 hover:text-primary">
                  {showKey ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-xl bg-error-container p-3 text-sm text-error">{error}</p>}
            <button type="submit" disabled={busy} className="flex min-h-13 w-full cursor-pointer items-center justify-center gap-3 rounded-xl bg-primary px-3 py-3 font-bold text-white transition-colors hover:bg-primary-hover active:bg-primary-pressed disabled:cursor-wait disabled:opacity-70">
              {busy ? <>Memverifikasi akses… <LoaderCircle aria-hidden className="size-5 animate-spin" /></>
                : <>Buka Lembar Kerja Proyek <ArrowRight aria-hidden size={20} /></>}
            </button>
          </form>
        </section>

        {examples.length > 0 && (
          <section aria-labelledby="demo-title" className="mt-8 [@media(max-height:820px)]:mt-5">
            <h2 id="demo-title" className="font-heading text-xl font-bold">Pilihan proyek untuk pengujian (mode demo)</h2>
            <p className="mt-1 text-sm text-on-surface-variant">Gunakan data contoh. Kunci akses tidak ditampilkan.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {examples.map(project => (
                <button key={project.id} type="button" disabled={busy} onClick={() => onOpen(project)}
                  className="group flex min-w-0 cursor-pointer flex-col items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 [@media(max-height:820px)]:gap-2 [@media(max-height:820px)]:p-4 text-left shadow-xs transition hover:border-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary active:bg-tint disabled:cursor-wait disabled:opacity-60">
                  <span className="flex items-center gap-2 font-mono text-xs font-semibold text-primary">
                    <FolderOpen aria-hidden size={18} />{getProjectEffectiveCode(project)}
                  </span>
                  <span className="flex-1 text-sm leading-relaxed font-bold wrap-anywhere">{project.nama_proyek}</span>
                  <span className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                    <MapPin aria-hidden size={15} />{project.nama_wilayah || 'Kabupaten Lamongan'}
                  </span>
                  <span className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-tint text-sm font-bold text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                    Buka lembar kerja <ArrowRight aria-hidden size={16} />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
