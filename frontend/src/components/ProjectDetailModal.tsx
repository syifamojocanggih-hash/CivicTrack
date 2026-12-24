import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ArrowLeft,
  Star,
  CheckCircle,
  Send,
  Copy,
  Lock,
  Key,
  Clock,
  Camera,
  Film,
  Compass,
  Edit3,
} from 'lucide-react';
import { formatFullDateJakarta, formatTargetStatusLabel } from '../utils/dateFormat';
import { canAdminManageProject, canViewApbdTransparency, isAdminDinasRole, isGovUser } from '../utils/adminOwnership';
import type { ProyekItem, TahapanProgresItem, UserProfile } from '../types';
import { apiService } from '../services/api';
import {
  getProjectPhotoGallery,
  getGoogleStreetViewUrl,
  getAllProjectDocumentation,
} from '../utils/projectImages';
import {
  getProjectEffectiveCode,
  getProjectEffectivePin,
  getProjectTechnicalDetails,
} from '../utils/projectTechnicalData';
import { getProjectTimelineStages } from '../utils/projectConsistency';
import { ProjectLocationMiniMap } from './ProjectLocationMiniMap';
import { ProjectSCurveCard } from './ProjectSCurveCard';
import { ProjectApprovedChanges } from './map/ProjectApprovedChanges';

interface ProjectDetailModalProps {
  project: ProyekItem | null;
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onOpenAIRoute: (projectName: string) => void;
  onOpenAuth: () => void;
  onProjectUpdated?: (project: ProyekItem) => void;
  onNavigateToMap?: (project: ProyekItem) => void;
}

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  project,
  isOpen,
  onClose,
  currentUser,
  onOpenAIRoute,
  onOpenAuth,
  onProjectUpdated,
  onNavigateToMap,
}) => {
  const [activeTab, setActiveTab] = useState<'timeline' | 'gallery' | 'report' | 'rating'>('timeline');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [existingReport, setExistingReport] = useState<any>(null);
  const [remoteDocs, setRemoteDocs] = useState<Array<{ id: number; proyek_id: number; nama_proyek: string; nama_tahap: string; judul: string; deskripsi: string; foto_url: string; tanggal_unggah: string; diunggah_oleh: string; tipe_file: 'foto' | 'video' | 'dokumen_teknis' }>>([]);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [detailStages, setDetailStages] = useState<TahapanProgresItem[] | null>(null);
  const [isEditingApbd, setIsEditingApbd] = useState(false);
  const [isSavingApbd, setIsSavingApbd] = useState(false);
  const [apbdFeedback, setApbdFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [apbdForm, setApbdForm] = useState({
    anggaran: 0,
    sumber_dana: '',
    nomor_kontrak_lpse: '',
    kontraktor_pelaksana: '',
    pejabat_pembuat_komitmen: '',
  });

  const userIsGov = isGovUser(currentUser);
  const userIsAdminDinas = isAdminDinasRole(currentUser);
  const isOwnedByAdmin = userIsAdminDinas && canAdminManageProject(currentUser, project);

  useEffect(() => {
    if (userIsGov && activeTab === 'report') {
      setActiveTab('timeline');
    }
  }, [userIsGov, activeTab]);

  const handleCopyText = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopyFeedback(`${label} berhasil disalin!`);
      setTimeout(() => setCopyFeedback(null), 2500);
    } catch { }
  };

  // Lock body scroll and handle Escape key when modal is open
  useEffect(() => {
    if (!isOpen || !project) return;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, project, onClose]);

  // Sinkronisasi status langganan, dokumentasi, dan laporan yang sudah pernah dikirim dari API / cache
  useEffect(() => {
    let isCancelled = false;
    if (!isOpen || !project) {
      Promise.resolve().then(() => {
        if (!isCancelled) {
          setIsSubscribed(false);
          setExistingReport(null);
          setRemoteDocs([]);
          setDetailStages(null);
        }
      });
      return () => {
        isCancelled = true;
      };
    }

    const projectId = project.id;
    const projectName = project.nama_proyek;

    if (Array.isArray(project.tahapan_list)) {
      Promise.resolve().then(() => {
        if (!isCancelled) setDetailStages(project.tahapan_list ?? []);
      });
    } else if (typeof apiService?.getProjectTahapan === 'function') {
      apiService.getProjectTahapan(projectId).then((stages) => {
        if (!isCancelled) setDetailStages(stages);
      }).catch(() => { });
    } else if (typeof apiService?.getProjectDetail === 'function') {
      apiService.getProjectDetail(projectId).then((detail) => {
        if (!isCancelled && Array.isArray(detail?.tahapan_list)) {
          setDetailStages(detail.tahapan_list);
        }
      }).catch(() => { });
    }

    if (typeof apiService?.getProjectDocumentation === 'function') {
      apiService.getProjectDocumentation(projectId).then((docs) => {
        if (!isCancelled && Array.isArray(docs)) {
          setRemoteDocs(
            docs.map((d) => ({
              id: d.id,
              proyek_id: d.proyek_id,
              nama_proyek: projectName,
              nama_tahap: 'Dokumentasi Lapangan',
              judul: d.tipe_media === 'video' ? 'Video Dokumentasi Lapangan' : 'Foto Dokumentasi Lapangan',
              deskripsi: '',
              foto_url: d.url_file,
              tanggal_unggah: d.created_at ? String(d.created_at).split('T')[0] : new Date().toISOString().split('T')[0],
              diunggah_oleh: 'Tim Pengawas Lapangan',
              tipe_file: d.tipe_media === 'video' ? 'video' : 'foto',
            }))
          );
        }
      }).catch(() => { });
    }

    if (!currentUser) {
      Promise.resolve().then(() => {
        if (!isCancelled) {
          setIsSubscribed(false);
          setExistingReport(null);
        }
      });
      return () => {
        isCancelled = true;
      };
    }

    if (typeof apiService?.checkSubscriptionStatus === 'function') {
      apiService.checkSubscriptionStatus(projectId).then((res) => {
        if (!isCancelled) {
          setIsSubscribed(res.is_subscribed);
        }
      }).catch(() => { });
    }

    if (typeof apiService?.getProjectReports === 'function') {
      apiService.getProjectReports(projectId).then((reports) => {
        if (!isCancelled && Array.isArray(reports)) {
          const own = reports.find((r) => r.user_id === currentUser.id);
          if (own) {
            setExistingReport({
              ...own,
              judul: own.isi_laporan.includes(': ') ? own.isi_laporan.split(': ')[0] : 'Aduan Warga',
            });
          }
        }
      }).catch(() => { });
    }

    try {
      const saved = localStorage.getItem('civictrack_submitted_reports');
      if (saved) {
        const list = JSON.parse(saved);
        const found = list.find(
          (item: any) => item.proyek_id === projectId && (!item.user_id || item.user_id === currentUser.id)
        );
        if (!isCancelled && found) {
          Promise.resolve().then(() => {
            if (!isCancelled) {
              setExistingReport(found);
            }
          });
        }
      }
    } catch { }

    return () => {
      isCancelled = true;
    };
  }, [isOpen, project, currentUser]);

  const handleToggleSubscribe = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!project || isSubscribing) return;

    setIsSubscribing(true);
    try {
      if (isSubscribed) {
        const res = await apiService.unsubscribeProject(project.id);
        setIsSubscribed(res.is_subscribed);
      } else {
        const res = await apiService.subscribeProject(project.id);
        setIsSubscribed(res.is_subscribed);
      }
    } catch (err) {
      console.warn('Gagal mengubah status langganan proyek:', err);
    } finally {
      setIsSubscribing(false);
    }
  };

  // Citizen report state
  const [reportCategory, setReportCategory] = useState<'umum' | 'keterlambatan' | 'kualitas' | 'keselamatan' | 'lainnya'>('umum');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Rating state
  const [userRating, setUserRating] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  if (!isOpen || !project) return null;

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const content = reportDesc.trim();
    if (content.length < 10) {
      setReportError('Isi laporan minimal harus terdiri dari 10 karakter.');
      return;
    }

    setReportSubmitting(true);
    setReportError(null);
    try {
      const fullContent = reportTitle.trim() ? `${reportTitle.trim()}: ${content}` : content;
      await apiService.submitLaporan(
        project.id,
        { kategori: reportCategory, isi_laporan: fullContent },
        {
          nama_proyek: project.nama_proyek,
          nama_pelapor: currentUser?.nama || 'Warga Masyarakat',
          email_pelapor: currentUser?.email || 'warga@civictrack.id',
          judul: reportTitle.trim() || 'Aduan Warga',
          kategori_aduan: reportCategory === 'keterlambatan' ? 'Keterlambatan Proyek' : 'Pengaduan Teknis Lapangan',
          user_id: currentUser?.id,
        }
      );

      setReportSubmitted(true);
      setTimeout(() => {
        setReportSubmitted(false);
        setReportTitle('');
        setReportDesc('');
      }, 4000);
    } catch (err: any) {
      setReportError(err.message || 'Gagal mengirimkan laporan pengaduan.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleRatingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }

    setRatingSubmitting(true);
    setRatingError(null);
    try {
      await apiService.submitRating(project.id, {
        skor: userRating,
        komentar: ratingComment.trim() || undefined,
      });

      setRatingSubmitted(true);
      setTimeout(() => {
        setRatingSubmitted(false);
        setRatingComment('');
      }, 4000);

      if (onProjectUpdated) {
        apiService.getProjectDetail(project.id).then((updated) => {
          onProjectUpdated(updated);
        }).catch(() => { });
      }
    } catch (err: any) {
      setRatingError(err.message || 'Gagal mengirimkan penilaian.');
    } finally {
      setRatingSubmitting(false);
    }
  };

  const isCompleted = project.status === 'selesai' || project.progres_persen >= 100;
  const timelineStages = getProjectTimelineStages(project);

  const tech = getProjectTechnicalDetails(project);
  const completedStagesCount = timelineStages.filter((s) => s.status === 'selesai' || isCompleted).length;
  const effCode = getProjectEffectiveCode(project);
  const statusText =
    project.status === 'selesai'
      ? 'Selesai'
      : project.status === 'rencana'
        ? 'Rencana'
        : project.status === 'ditangguhkan'
          ? 'Ditangguhkan'
          : 'Sedang berjalan';
  const delayText =
    project.status_keterlambatan === 'tepat_waktu'
      ? 'Tepat waktu'
      : project.status_keterlambatan === 'berisiko'
        ? 'Berisiko'
        : project.status_keterlambatan === 'terlambat'
          ? `Terlambat${project.hari_terlambat ? ` ${project.hari_terlambat} hari` : ''}`
          : project.status_keterlambatan === 'selesai_tepat_waktu'
            ? 'Selesai tepat waktu'
            : project.status_keterlambatan === 'selesai_terlambat'
              ? 'Selesai terlambat'
              : null;

  const userInitial = (currentUser?.nama || 'W').trim().charAt(0).toUpperCase();

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-project-detail-title"
      className="fixed inset-0 z-[9999] bg-[#F4F6FA] overflow-y-auto animate-fade-in"
    >
      {/* ── TOP HEADER BAR (FULL-WIDTH CLEAN WHITE) ── */}
      <div className="sticky top-0 z-40 h-[72px] w-full bg-white/95 backdrop-blur-md border-b border-[rgba(11,18,32,0.08)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-medium text-[#525C6D] hidden sm:inline shrink-0">CivicTrack /</span>
            <span className="font-heading font-extrabold text-sm sm:text-lg text-[#0B1220] leading-tight truncate">
              Detail Proyek
            </span>
          </div>
          <p className="text-[11px] text-[#525C6D] hidden md:block leading-tight truncate">
            Sistem Pengawasan &amp; Transparansi Pembangunan Daerah
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <div className="flex items-center gap-2.5 pl-3 border-l border-[#E2E8F0]">
              <div className="w-9 h-9 rounded-full bg-[#184C78] text-white font-heading font-bold text-sm flex items-center justify-center shrink-0">
                {userInitial}
              </div>
              <div className="hidden sm:block text-left leading-tight min-w-0">
                <div className="text-xs font-bold text-[#0B1220] truncate max-w-[160px]">
                  {currentUser.nama}
                </div>
                <div className="text-[11px] text-[#64748B] truncate max-w-[180px]">
                  {currentUser.email}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-1.5 rounded-full bg-[#184C78] hover:bg-[#12395b] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Masuk
            </button>
          )}
        </div>
      </div>

      {/* ── FULL-PAGE PROJECT HEADER (NO SIDEBAR, WITH BACK BUTTON) ── */}
      <header className="bg-white border-b border-[rgba(11,18,32,0.08)]">
        <div className="w-full px-4 sm:px-6 lg:px-8 pt-4">
          {/* Row 1: Back Button */}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#184C78] hover:text-[#12395b] transition-colors cursor-pointer mb-3"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Semua proyek</span>
          </button>

          {/* Row 2: Project Title & Actions */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#64748B] mb-1">
                <span className="font-mono font-semibold text-[#525C6D]">{effCode}</span>
                <span>·</span>
                <span>{statusText}</span>
                {delayText && (
                  <>
                    <span>·</span>
                    <span
                      className={
                        project.status_keterlambatan === 'terlambat'
                          ? 'text-[#B81D1A] font-semibold'
                          : project.status_keterlambatan === 'berisiko'
                            ? 'text-[#8A5300] font-semibold'
                            : 'text-[#176B39] font-semibold'
                      }
                    >
                      {delayText}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <h2
                  id="modal-project-detail-title"
                  className="font-heading text-2xl sm:text-3xl font-extrabold text-[#0B1220] tracking-[-0.02em] leading-tight"
                >
                  {project.nama_proyek}
                </h2>
                {isOwnedByAdmin && (
                  <span className="px-2.5 py-1 rounded-full bg-[#0D7A5F] text-white text-[11px] font-bold">
                    Dikelola Anda
                  </span>
                )}
              </div>

              <p className="text-xs text-[#525C6D] mt-1.5 truncate">
                {project.nama_wilayah || 'Kab. Lamongan'} · {project.nama_dinas || 'Dinas PUPR'} ·{' '}
                <span className="font-semibold text-[#0B1220] tabular-nums">{formatRupiah(project.anggaran)}</span>
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {onNavigateToMap && (
                <button
                  type="button"
                  onClick={() => onNavigateToMap(project)}
                  className="text-xs px-3.5 py-2 rounded-xl font-semibold bg-white hover:bg-[#F8FAFC] text-[#0B1220] border border-[#DCE0E6] transition-colors cursor-pointer"
                  title="Buka lokasi proyek di Peta Eksplorasi Spasial"
                >
                  Lihat di peta
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleSubscribe}
                disabled={isSubscribing}
                className={`text-xs px-3.5 py-2 rounded-xl font-semibold border transition-colors cursor-pointer ${isSubscribed
                    ? 'bg-[#DFF5E4] text-[#176B39] border-[#176B39]/25 hover:bg-[#DFF5E4]/80'
                    : 'bg-white text-[#0B1220] border-[#DCE0E6] hover:bg-[#F8FAFC]'
                  } ${isSubscribing ? 'opacity-70 cursor-wait' : ''}`}
                title={isSubscribed ? 'Berhenti mengikuti notifikasi proyek ini' : 'Ikuti notifikasi pembaruan progres proyek ini'}
              >
                {isSubscribing ? 'Memproses...' : isSubscribed ? 'Mengikuti' : 'Ikuti'}
              </button>

              {!userIsGov && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAIRoute(project.nama_proyek)}
                    className="text-xs px-3.5 py-2 rounded-xl font-semibold bg-white hover:bg-[#F8FAFC] text-[#0B1220] border border-[#DCE0E6] transition-colors cursor-pointer"
                    title="Cek & Generate Rute AI Alternatif"
                  >
                    Rute AI
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReportCategory('keterlambatan');
                      setActiveTab('report');
                    }}
                    className="text-xs px-4 py-2 rounded-xl font-semibold bg-[#184C78] hover:bg-[#12395b] text-white transition-colors cursor-pointer"
                    title="Laporkan indikasi keterlambatan proyek melalui kanal aduan resmi"
                  >
                    Laporkan keterlambatan
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Row 3: Underline Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-thin whitespace-nowrap -mb-px">
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={`py-2.5 px-3 text-xs font-semibold font-heading transition-colors border-b-2 cursor-pointer ${activeTab === 'timeline'
                  ? 'border-[#184C78] text-[#184C78]'
                  : 'border-transparent text-[#525C6D] hover:text-[#0B1220]'
                }`}
            >
              Linimasa &amp; progres
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('gallery')}
              className={`py-2.5 px-3 text-xs font-semibold font-heading transition-colors border-b-2 cursor-pointer ${activeTab === 'gallery'
                  ? 'border-[#184C78] text-[#184C78]'
                  : 'border-transparent text-[#525C6D] hover:text-[#0B1220]'
                }`}
            >
              Dokumentasi
            </button>
            {!userIsGov && (
              <button
                type="button"
                onClick={() => setActiveTab('report')}
                className={`py-2.5 px-3 text-xs font-semibold font-heading transition-colors border-b-2 cursor-pointer ${activeTab === 'report'
                    ? 'border-[#184C78] text-[#184C78]'
                    : 'border-transparent text-[#525C6D] hover:text-[#0B1220]'
                  }`}
              >
                Laporan warga
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('rating')}
              className={`py-2.5 px-3 text-xs font-semibold font-heading transition-colors border-b-2 cursor-pointer ${activeTab === 'rating'
                  ? 'border-[#184C78] text-[#184C78]'
                  : 'border-transparent text-[#525C6D] hover:text-[#0B1220]'
                }`}
            >
              Rating kepuasan
            </button>
          </div>
        </div>
      </header>

      {/* Toast Salin Kredensial */}
      {copyFeedback && (
        <div className="w-full px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-between animate-fade-in">
            <span>{copyFeedback}</span>
            <button onClick={() => setCopyFeedback(null)} className="text-white/80 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ── MAIN PAGE BODY ── */}
      <main className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* TAB 1: LINIMASA & PROGRES (2-COLUMN LAYOUT) */}
        {activeTab === 'timeline' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Kurva-S + Tahapan */}
            <div className="lg:col-span-8 space-y-5 min-w-0">
              <div id="scurve-panel">
                <ProjectSCurveCard stages={detailStages ?? project.tahapan_list ?? []} />
              </div>

              {project.eskalasi_ringkasan && project.eskalasi_ringkasan.length > 0 && (
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <div className="text-xs font-bold text-amber-900">Ringkasan Tindak Lanjut ke Kontraktor</div>
                  <div className="space-y-1.5">
                    {project.eskalasi_ringkasan.map((esc) => (
                      <div key={esc.id} className="text-[11px] text-amber-900 flex items-center justify-between bg-white/80 px-3 py-1.5 rounded-lg border border-amber-100">
                        <span className="font-semibold capitalize">{esc.jenis.replace('_', ' ')} ({esc.tanggal})</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold uppercase text-[10px]">{esc.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tahapan pengerjaan lapangan */}
              <div className="bg-white rounded-2xl border border-[rgba(11,18,32,0.08)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-heading text-sm font-extrabold text-[#0B1220]">
                    Tahapan pengerjaan lapangan
                  </h4>
                  <span className="text-xs text-[#64748B] tabular-nums">
                    {completedStagesCount} dari {timelineStages.length} tahap selesai
                  </span>
                </div>

                {timelineStages.length === 0 ? (
                  <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center space-y-2">
                    <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">Tahapan Linimasa Belum Didaftarkan</p>
                    <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                      Rincian tahapan pengerjaan fisik belum dipublikasikan oleh aparatur pemerintah untuk proyek ini.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EEF2F8]">
                    {timelineStages.map((step, idx) => {
                      const isDone = step.status === 'selesai' || isCompleted;
                      const isActive = step.status === 'sedang_berjalan' && !isDone;
                      return (
                        <div key={step.id || idx} className="py-3.5 first:pt-1 last:pb-1 flex items-start gap-3">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold mt-0.5 ${isDone
                                ? 'bg-[#176B39] text-white'
                                : isActive
                                  ? 'bg-[#184C78] text-white'
                                  : 'bg-white border border-[#CBD5E1] text-[#64748B]'
                              }`}
                          >
                            {step.nomor_tahap || idx + 1}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-[13px] font-bold text-[#0B1220] leading-snug">
                              {step.nama_tahap}
                            </div>
                            {(step.catatan_lapangan || step.deskripsi) && (
                              <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                                {step.catatan_lapangan || step.deskripsi}
                              </p>
                            )}
                            <div className="text-[11px] mt-1 flex flex-wrap items-center gap-1.5 text-[#64748B]">
                              <span>Bobot {step.persentase_bobot}%</span>
                              <span>·</span>
                              <span
                                className={`font-semibold ${isDone
                                    ? 'text-[#176B39]'
                                    : isActive
                                      ? 'text-[#184C78]'
                                      : 'text-[#525C6D]'
                                  }`}
                              >
                                {isDone
                                  ? 'Selesai'
                                  : isActive
                                    ? 'Dikerjakan'
                                    : 'Belum mulai'}
                              </span>
                              {!isDone && (step.realisasi_selesai || step.target_mulai) && (
                                <>
                                  <span>,</span>
                                  <span>
                                    {step.realisasi_selesai
                                      ? formatFullDateJakarta(step.realisasi_selesai)
                                      : `${formatFullDateJakarta(step.target_mulai)} – ${formatFullDateJakarta(step.target_selesai)}`}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Lingkup Pekerjaan + Kontrak & Penanggung Jawab */}
            <div className="lg:col-span-4 space-y-5 min-w-0">
              {/* Lingkup pekerjaan */}
              <div className="bg-white rounded-2xl border border-[rgba(11,18,32,0.08)] p-5 space-y-3">
                <h4 className="font-heading text-sm font-extrabold text-[#0B1220]">
                  Lingkup pekerjaan
                </h4>
                <p className="text-xs text-[#525C6D] leading-relaxed">
                  {project.deskripsi || 'Informasi lingkup pekerjaan belum ditambahkan.'}
                </p>

                <div className="pt-2 border-t border-[#EEF2F8] space-y-1.5 text-xs">
                  <div className="font-semibold text-[#184C78]">
                    {formatTargetStatusLabel({
                      estimasiSelesai: project.estimasi_selesai,
                      status: project.status,
                      statusKeterlambatan: project.status_keterlambatan,
                      hariTerlambat: project.hari_terlambat,
                    })}
                  </div>
                  {project.target_awal && project.target_terkini ? (
                    <div className="space-y-1 text-[11px] text-[#525C6D]">
                      <div>
                        Target terkini:{' '}
                        <strong className="text-[#0B1220]">{formatFullDateJakarta(project.target_terkini)}</strong>
                      </div>
                      <div>
                        Target awal:{' '}
                        <strong className="text-[#525C6D]">{formatFullDateJakarta(project.target_awal)}</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#525C6D]">
                      Estimasi selesai:{' '}
                      <strong className="text-[#0B1220]">
                        {formatFullDateJakarta(project.estimasi_selesai, 'Target belum ditetapkan')}
                      </strong>
                    </div>
                  )}
                </div>
                <ProjectApprovedChanges projectId={project.id} />
              </div>

              {/* Kontrak & penanggung jawab */}
              <div className="bg-white rounded-2xl border border-[rgba(11,18,32,0.08)] p-5 space-y-3">
              {(() => {
                const canViewApbd = canViewApbdTransparency(currentUser, project);
                const canEditApbd = userIsGov && canAdminManageProject(currentUser, project);
                const isProjectLocked = project.status === 'selesai';

                if (!canViewApbd) {
                  return (
                    <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl text-center space-y-2">
                      <Lock className="w-5 h-5 text-slate-500 mx-auto" />
                      <h4 className="font-heading text-xs font-bold text-slate-900">
                        Transparansi APBD Dibatasi
                      </h4>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Admin dinas/OPD hanya dapat melihat dan mengubah rincian APBD proyek milik instansi/PT Anda sendiri.
                      </p>
                    </div>
                  );
                }

                const handleStartEditApbd = () => {
                  setApbdFeedback(null);
                  setApbdForm({
                    anggaran: Number(project.anggaran) || 0,
                    sumber_dana: project.sumber_dana || tech.sumber_dana || '',
                    nomor_kontrak_lpse: project.nomor_kontrak_lpse || tech.nomor_kontrak_lpse || '',
                    kontraktor_pelaksana: project.kontraktor_pelaksana || tech.kontraktor_pelaksana || '',
                    pejabat_pembuat_komitmen: project.pejabat_pembuat_komitmen || tech.pejabat_pembuat_komitmen || '',
                  });
                  setIsEditingApbd(true);
                };

                const handleSaveApbd = async (e: React.FormEvent) => {
                  e.preventDefault();
                  setIsSavingApbd(true);
                  setApbdFeedback(null);
                  try {
                    const updated = await apiService.updateProject(project.id, {
                      anggaran: Number(apbdForm.anggaran),
                      sumber_dana: apbdForm.sumber_dana.trim() || undefined,
                      nomor_kontrak_lpse: apbdForm.nomor_kontrak_lpse.trim() || undefined,
                      kontraktor_pelaksana: apbdForm.kontraktor_pelaksana.trim() || undefined,
                      pejabat_pembuat_komitmen: apbdForm.pejabat_pembuat_komitmen.trim() || undefined,
                    });
                    onProjectUpdated?.(updated);
                    setIsEditingApbd(false);
                    setApbdFeedback({ type: 'ok', text: 'Data APBD berhasil diperbarui.' });
                  } catch (err: any) {
                    setApbdFeedback({ type: 'err', text: err?.message || 'Gagal memperbarui data APBD.' });
                  } finally {
                    setIsSavingApbd(false);
                  }
                };

                return (
                <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-heading text-sm font-extrabold text-[#0B1220]">
                      Kontrak &amp; penanggung jawab
                    </h4>
                    <p className="text-[11px] font-semibold text-[#176B39] mt-0.5">
                      LPSE terverifikasi
                    </p>
                  </div>
                  {canEditApbd && !isEditingApbd && (
                    isProjectLocked ? (
                      <span className="shrink-0 px-2 py-1 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-bold">
                        Terkunci (FHO)
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStartEditApbd}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0D7A5F] hover:bg-[#09614b] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit APBD</span>
                      </button>
                    )
                  )}
                </div>

                {apbdFeedback && (
                  <div className={`p-2.5 rounded-xl text-[11px] font-semibold ${apbdFeedback.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
                    {apbdFeedback.text}
                  </div>
                )}

                {isEditingApbd ? (
                  <form onSubmit={handleSaveApbd} className="space-y-2.5 text-xs">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">Pagu Anggaran (Rp)</span>
                      <input
                        type="number"
                        min={0}
                        required
                        value={apbdForm.anggaran}
                        onChange={(e) => setApbdForm((prev) => ({ ...prev, anggaran: Number(e.target.value) }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">Sumber pembiayaan</span>
                      <input
                        type="text"
                        value={apbdForm.sumber_dana}
                        onChange={(e) => setApbdForm((prev) => ({ ...prev, sumber_dana: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">Nomor kontrak LPSE</span>
                      <input
                        type="text"
                        value={apbdForm.nomor_kontrak_lpse}
                        onChange={(e) => setApbdForm((prev) => ({ ...prev, nomor_kontrak_lpse: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">Kontraktor pelaksana</span>
                      <input
                        type="text"
                        value={apbdForm.kontraktor_pelaksana}
                        onChange={(e) => setApbdForm((prev) => ({ ...prev, kontraktor_pelaksana: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">PPK</span>
                      <input
                        type="text"
                        value={apbdForm.pejabat_pembuat_komitmen}
                        onChange={(e) => setApbdForm((prev) => ({ ...prev, pejabat_pembuat_komitmen: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </label>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEditingApbd(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingApbd}
                        className="px-3 py-1.5 rounded-lg bg-[#0D7A5F] hover:bg-[#09614b] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        {isSavingApbd ? 'Menyimpan...' : 'Simpan APBD'}
                      </button>
                    </div>
                  </form>
                ) : (
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-[11px] text-[#64748B]">Sumber pembiayaan</div>
                    <div className="font-semibold text-[#0B1220] mt-0.5">{tech.sumber_dana}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Nomor kontrak LPSE</div>
                    <div className="font-mono font-semibold text-[#0B1220] mt-0.5 break-all">{tech.nomor_kontrak_lpse}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Kontraktor pelaksana</div>
                    <div className="font-semibold text-[#0B1220] mt-0.5">{tech.kontraktor_pelaksana}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Konsultan pengawas</div>
                    <div className="font-semibold text-[#0B1220] mt-0.5">{tech.konsultan_pengawas}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Pejabat Pembuat Komitmen (PPK)</div>
                    <div className="font-semibold text-[#0B1220] mt-0.5">{tech.pejabat_pembuat_komitmen}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Kepala mandor / site manager</div>
                    <div className="font-semibold text-[#0B1220] mt-0.5">{tech.kepala_mandor}</div>
                  </div>
                </div>
                )}
                </>
                );
              })()}
              </div>

              {/* Kredensial Khusus Akses Penanggung Jawab (Khusus Aparatur & Pimpinan) */}
              {(() => {
                const isAparatur = currentUser && (
                  currentUser.role === 'aparatur_pemerintah' ||
                  currentUser.role === 'pimpinan_instansi' ||
                  currentUser.role === 'admin_dinas'
                );
                if (!isAparatur) return null;
                const effPin = getProjectEffectivePin(project);

                return (
                  <div className="p-4 bg-white border border-[#184C78]/20 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-[#184C78] text-xs">
                        <Key className="w-3.5 h-3.5 text-amber-600" />
                        <span>Kredensial Akses Lapangan</span>
                      </div>
                      <span className="text-[9.5px] bg-[#EBF4FB] text-[#184C78] px-2 py-0.5 rounded-full font-semibold">
                        Khusus Aparatur
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-2.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                        <div>
                          <div className="text-[9.5px] text-slate-400 font-bold uppercase">Kode Proyek</div>
                          <div className="font-mono font-bold text-xs text-[#184C78] mt-0.5">{effCode}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(effCode, `Kode Proyek ${effCode}`)}
                          className="px-2.5 py-1 text-[10px] font-semibold text-[#184C78] bg-[#EBF4FB] hover:bg-[#d8eaf7] rounded-md flex items-center gap-1 cursor-pointer"
                          title="Salin Kode Proyek"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </button>
                      </div>
                      <div className="flex items-center justify-between p-2.5 bg-amber-50/60 rounded-xl border border-amber-200">
                        <div>
                          <div className="text-[9.5px] text-amber-700 font-bold uppercase flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Password / PIN Mandor</span>
                          </div>
                          <div className="font-mono font-bold text-xs text-amber-900 mt-0.5">{effPin}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(effPin, `Password PJ ${effPin}`)}
                          className="px-2.5 py-1 text-[10px] font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-md flex items-center gap-1 cursor-pointer"
                          title="Salin Password Akses Lapangan"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* TAB 2: DOKUMENTASI FOTO, VIDEO & SPASIAL */}
        {activeTab === 'gallery' && (
          <div className="space-y-5">
            <div>
              <h4 className="font-heading text-base font-extrabold text-[#0B1220]">Dokumentasi lapangan</h4>
              <p className="text-xs text-[#64748B] mt-0.5">Foto, video drone, dan geotagging lokasi terverifikasi</p>
            </div>

            {(() => {
              const localDocs = getAllProjectDocumentation(project.id, project.nama_proyek, project.foto_url);
              const seenDocUrls = new Set(localDocs.map((d) => d.foto_url));
              const uploadedDocs = [...localDocs, ...remoteDocs.filter((d) => !seenDocUrls.has(d.foto_url))];
              const galleryPhotos = getProjectPhotoGallery(project);
              const isNewProjectWithoutPhotos =
                ((project as any)?.is_new || Number(project.id) >= 36) &&
                !project.foto_url &&
                uploadedDocs.length === 0 &&
                galleryPhotos.length === 0;

              if (isNewProjectWithoutPhotos) {
                return (
                  <div className="bg-white border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center flex flex-col items-center justify-center">
                    <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
                      <Camera className="w-7 h-7 text-slate-400" />
                    </div>
                    <h4 className="font-bold text-slate-700 text-sm">Dokumentasi Foto Belum Diunggah</h4>
                    <p className="text-xs text-slate-500 max-w-md mt-1 leading-relaxed">
                      Dokumentasi foto fisik lapangan proyek baru ini belum diunggah. Unggah foto melalui menu <span className="font-semibold text-[#184C78]">Sunting Data Proyek</span> pada dasbor dinas untuk menampilkan foto di banner dan galeri.
                    </p>
                    <a
                      href={getGoogleStreetViewUrl(Number(project.latitude) || -7.1197, Number(project.longitude) || 112.4150)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 px-3.5 py-1.5 bg-white hover:bg-slate-50 text-[#184C78] text-xs font-semibold rounded-xl border border-slate-200 flex items-center gap-1.5 transition-colors"
                    >
                      <Compass className="w-3.5 h-3.5 text-cyan-600" />
                      <span>Buka Koordinat di Street View 360°</span>
                    </a>
                  </div>
                );
              }

              if (uploadedDocs.length > 0) {
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {uploadedDocs.map((doc) => {
                      const isVideo = doc.tipe_file === 'video';
                      return (
                        <div key={doc.id} className="bg-white rounded-2xl overflow-hidden border border-[rgba(11,18,32,0.08)] flex flex-col">
                          <div className="relative h-44 bg-[#E9EDF2] overflow-hidden">
                            {isVideo ? (
                              <video
                                src={doc.foto_url}
                                controls
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <img
                                src={doc.foto_url}
                                alt={doc.judul}
                                onError={(e) => {
                                  const imgEl = e.currentTarget;
                                  imgEl.style.display = 'none';
                                }}
                                className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                              />
                            )}
                            {isVideo && (
                              <div className="absolute top-2.5 left-2.5 bg-black/70 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Film className="w-3 h-3 text-amber-300" />
                                <span>Video</span>
                              </div>
                            )}
                          </div>
                          <div className="p-4 text-xs flex-1 flex flex-col justify-between gap-3">
                            <div>
                              <div className="text-[11px] text-[#64748B]">
                                {doc.nama_tahap || 'Dokumentasi lapangan'}
                              </div>
                              <h4 className="font-bold text-[#0B1220] text-sm leading-snug mt-0.5">
                                {doc.judul}
                              </h4>
                              {doc.deskripsi && (
                                <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed line-clamp-2">
                                  {doc.deskripsi}
                                </p>
                              )}
                            </div>
                            <div className="pt-2.5 border-t border-[#EEF2F8] flex items-end justify-between gap-2 text-[11px]">
                              <div className="min-w-0">
                                <div className="text-[#525C6D] truncate">{doc.diunggah_oleh}</div>
                                <div className="text-[#64748B] text-[10.5px] mt-0.5">{formatFullDateJakarta(doc.tanggal_unggah, doc.tanggal_unggah)}</div>
                              </div>
                              <a
                                href={getGoogleStreetViewUrl(Number(project.latitude) || -7.1197, Number(project.longitude) || 112.4150)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#184C78] hover:underline font-semibold shrink-0"
                                title="Buka titik koordinat proyek di Google Street View 360°"
                              >
                                Street View 360°
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {galleryPhotos.map((photo) => (
                    <div key={photo.id} className="bg-white rounded-2xl overflow-hidden border border-[rgba(11,18,32,0.08)] flex flex-col">
                      <div className="relative h-44 bg-[#E9EDF2] overflow-hidden">
                        <img
                          src={photo.url}
                          alt={photo.title}
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="p-4 text-xs flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-[#64748B]">{photo.tag}</div>
                          <h4 className="font-bold text-[#0B1220] text-sm leading-snug mt-0.5">
                            {photo.title}
                          </h4>
                          <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed line-clamp-2">
                            {photo.description}
                          </p>
                        </div>
                        <div className="pt-2.5 border-t border-[#EEF2F8] flex items-end justify-between gap-2 text-[11px]">
                          <div className="min-w-0">
                            <div className="text-[#525C6D] truncate">{photo.locationName}</div>
                            <div className="text-[#64748B] text-[10.5px] mt-0.5">{photo.date}</div>
                          </div>
                          {photo.googleStreetViewUrl && (
                            <a
                              href={photo.googleStreetViewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#184C78] hover:underline font-semibold shrink-0"
                            >
                              Street View 360°
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Integrated Spatial Leaflet MiniMap */}
            <div className="pt-1">
              <ProjectLocationMiniMap
                project={project}
                onNavigateToMap={onNavigateToMap}
              />
            </div>
          </div>
        )}

        {/* TAB 3: LAPORAN WARGA */}
        {activeTab === 'report' && (
          <div className="max-w-3xl mx-auto space-y-4">
            {reportSubmitted ? (
              <div className="bg-white border border-emerald-200 rounded-2xl p-6 flex items-center gap-3 text-emerald-800 text-xs font-medium">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <strong className="block font-bold text-sm">Laporan Berhasil Terkirim!</strong>
                  Nomor tiket aduan Anda telah dicatat dalam sistem dan menunggu tanggapan resmi dinas.
                </div>
              </div>
            ) : existingReport ? (() => {
              const repStatus = String(existingReport.status || existingReport.status_tindak_lanjut || 'menunggu').toLowerCase();
              const isDone = repStatus === 'selesai' || repStatus === 'ditanggapi' || Boolean(existingReport.tanggapan_dinas);
              const isProcessing = repStatus === 'diproses';
              const canEdit = !isDone && !isProcessing;

              return (
                <div className="bg-white rounded-2xl border border-[rgba(11,18,32,0.08)] p-6 space-y-5">
                  <div>
                    <p className="text-xs text-[#64748B]">Aduan Anda untuk proyek ini</p>
                    <h4 className="font-heading text-2xl font-extrabold text-[#0B1220] leading-snug mt-0.5">
                      {existingReport.judul}
                    </h4>
                    <p className="text-xs text-[#525C6D] mt-1">
                      {isDone
                        ? 'Sudah ditanggapi dinas'
                        : isProcessing
                          ? 'Sedang diproses dinas'
                          : 'Menunggu tanggapan dinas'}
                    </p>
                  </div>

                  {/* 3-Step Horizontal Bar Stepper */}
                  <div className="grid grid-cols-3 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <div className="h-1 rounded-full bg-[#184C78]" />
                      <div className="text-xs font-bold text-[#0B1220]">1. Terkirim</div>
                      <div className="text-[11px] text-[#64748B] leading-snug">Masuk ke dasbor instansi teknis</div>
                    </div>
                    <div className="space-y-1.5">
                      <div className={`h-1 rounded-full ${isDone ? 'bg-[#176B39]' : 'bg-[#184C78]'}`} />
                      <div className="text-xs font-bold text-[#0B1220]">
                        {isDone ? '2. Ditelaah' : isProcessing ? '2. Diproses' : '2. Menunggu'}
                      </div>
                      <div className="text-[11px] text-[#64748B] leading-snug">
                        {canEdit ? 'Aduan masih bisa diedit' : 'Sedang ditindaklanjuti'}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className={`h-1 rounded-full ${isDone ? 'bg-[#176B39]' : 'bg-[#E2E8F0]'}`} />
                      <div className={`text-xs font-bold ${isDone ? 'text-[#0B1220]' : 'text-[#525C6D]'}`}>
                        3. Ditanggapi
                      </div>
                      <div className="text-[11px] text-[#64748B] leading-snug">Respon dari dinas</div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-5 py-2.5 rounded-xl bg-[#184C78] hover:bg-[#12395b] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Lihat di Dashboard Warga
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-xl bg-white hover:bg-[#F8FAFC] text-[#0B1220] border border-[#DCE0E6] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Edit aduan
                      </button>
                    )}
                  </div>
                </div>
              );
            })() : (
              <form
                onSubmit={handleReportSubmit}
                className="bg-white rounded-2xl border border-[rgba(11,18,32,0.08)] p-6 space-y-4"
              >
                <div>
                  <h4 className="font-heading text-base font-extrabold text-[#0B1220]">
                    Buat aduan baru
                  </h4>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Sampaikan kendala lapangan, keterlambatan fisik, atau gangguan akses pada proyek ini.
                  </p>
                </div>

                <div>
                  <label htmlFor="report-category-select" className="block text-xs font-semibold text-[#0B1220] mb-1.5">
                    Kategori aduan
                  </label>
                  <select
                    id="report-category-select"
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DCE0E6] bg-white text-xs text-[#0B1220] focus:border-[#184C78] outline-none"
                  >
                    <option value="umum">Umum</option>
                    <option value="keterlambatan">Keterlambatan Pekerjaan</option>
                    <option value="kualitas">Kualitas / Mutu Fisik</option>
                    <option value="keselamatan">Keselamatan Kerja</option>
                    <option value="lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B1220] mb-1.5">Judul laporan</label>
                  <input
                    type="text"
                    required
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    placeholder="Contoh: Rambu penutup jalan kurang terlihat di malam hari"
                    className="w-full px-3 py-2 text-xs border border-[#DCE0E6] rounded-xl focus:border-[#184C78] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B1220] mb-1.5">Rincian laporan atau pertanyaan</label>
                  <textarea
                    rows={3}
                    required
                    value={reportDesc}
                    onChange={(e) => setReportDesc(e.target.value)}
                    placeholder="Jelaskan kondisi lapangan secara objektif (minimal 10 karakter)..."
                    className="w-full px-3 py-2 text-xs border border-[#DCE0E6] rounded-xl focus:border-[#184C78] outline-none"
                  />
                </div>

                {reportError && (
                  <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs">
                    {reportError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="px-5 py-2.5 bg-[#184C78] hover:bg-[#12395b] text-white font-bold rounded-xl text-xs transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{reportSubmitting ? 'Mengirimkan...' : 'Kirim laporan ke dinas'}</span>
                </button>
              </form>
            )}

            <p className="text-[11px] text-[#64748B] leading-relaxed px-1">
              Setiap warga hanya bisa memiliki 1 pengaduan aktif per proyek. Laporan diteruskan langsung ke dasbor resmi instansi teknis penanggung jawab dan disaring otomatis dari kata tidak pantas.
            </p>
          </div>
        )}

        {/* TAB 4: RATING KEPUASAN */}
        {activeTab === 'rating' && (
          <div className="max-w-3xl mx-auto">
            <div className="bg-white rounded-2xl border border-[rgba(11,18,32,0.08)] p-6 space-y-5">
              {/* Summary Score Row */}
              <div className="flex items-baseline gap-2 pb-5 border-b border-[#EEF2F8]">
                <span className="text-3xl sm:text-4xl font-heading font-extrabold text-[#184C78] tabular-nums leading-none">
                  {Number(project.rata_rata_rating ?? 0).toFixed(1).replace('.', ',')}
                </span>
                <span className="text-xs text-[#64748B]">
                  dari 5, berdasarkan {project.jumlah_rating ?? 0} ulasan warga
                </span>
              </div>

              {ratingSubmitted ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-xs font-medium">
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <strong className="block font-bold">Terima kasih atas penilaian Anda!</strong>
                    Ulasan kepuasan warga sangat berarti untuk akuntabilitas pembangunan.
                  </div>
                </div>
              ) : (
                <form onSubmit={handleRatingSubmit} className="space-y-4">
                  <h5 className="text-sm font-bold text-[#0B1220]">Beri penilaian Anda</h5>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setUserRating(star)}
                        className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-6 h-6 ${star <= userRating
                              ? 'fill-[#F59E0B] text-[#F59E0B]'
                              : 'text-slate-300'
                            }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-semibold text-[#0B1220] ml-2">
                      {userRating} dari 5 bintang
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1220] mb-1.5">
                      Ulasan atau masukan
                    </label>
                    <textarea
                      rows={3}
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                      placeholder="Bagikan pengalaman atau hasil pengerjaan proyek ini..."
                      className="w-full px-3 py-2.5 text-xs border border-[#DCE0E6] rounded-xl focus:border-[#184C78] outline-none"
                    />
                  </div>

                  {ratingError && (
                    <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs">
                      {ratingError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={ratingSubmitting}
                    className="px-5 py-2.5 bg-[#184C78] hover:bg-[#12395b] text-white font-bold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {ratingSubmitting ? 'Menyimpan Penilaian...' : 'Kirim penilaian'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
