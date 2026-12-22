import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  MapPin,
  Building,
  DollarSign,
  Star,
  CheckCircle,
  Bell,
  Sparkles,
  Send,
  Check,
  AlertCircle,
  Compass,
  Copy,
  Lock,
  Key,
  Clock,
  Camera,
  Film,
  LineChart,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { formatFullDateJakarta, formatTargetStatusLabel } from '../utils/dateFormat';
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
} from '../utils/projectTechnicalData';
import { getProjectTimelineStages } from '../utils/projectConsistency';
import { ProjectLocationMiniMap } from './ProjectLocationMiniMap';
import { ProjectStructuredDescription } from './ProjectStructuredDescription';
import { ProjectSCurveCard } from './ProjectSCurveCard';
import { DelayProgressComparison } from './DelayStatusBadge';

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
  const [showSCurve, setShowSCurve] = useState(true);
  const [detailStages, setDetailStages] = useState<TahapanProgresItem[] | null>(null);

  const handleCopyText = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopyFeedback(`${label} berhasil disalin!`);
      setTimeout(() => setCopyFeedback(null), 2500);
    } catch {}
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
      }).catch(() => {});
    } else if (typeof apiService?.getProjectDetail === 'function') {
      apiService.getProjectDetail(projectId).then((detail) => {
        if (!isCancelled && Array.isArray(detail?.tahapan_list)) {
          setDetailStages(detail.tahapan_list);
        }
      }).catch(() => {});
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
      }).catch(() => {});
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
      }).catch(() => {});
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
      }).catch(() => {});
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
    } catch {}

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
        }).catch(() => {});
      }
    } catch (err: any) {
      setRatingError(err.message || 'Gagal mengirimkan penilaian.');
    } finally {
      setRatingSubmitting(false);
    }
  };

  const isCompleted = project.status === 'selesai' || project.progres_persen >= 100;
  const timelineStages = getProjectTimelineStages(project);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-project-detail-title"
      className="fixed inset-0 z-[9999] overflow-y-auto bg-black/65 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div className="flex min-h-full items-center justify-center p-2.5 sm:p-4 md:p-6 text-center">
        <div
          className="relative w-full max-w-3xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col text-left border border-[#DCE0E6] my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] animate-fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-[#184C78] text-white p-4 sm:p-6 relative shrink-0">
            <button
              onClick={onClose}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 text-white/70 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Tutup Detail Proyek"
              title="Tutup Detail Proyek"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-wrap items-center gap-2 mb-2 pr-8 sm:pr-0">
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                project.status === 'selesai'
                  ? 'bg-[#E6F7F1] text-[#1A9E6E]'
                  : project.status === 'ditangguhkan'
                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                  : project.status === 'rencana' || project.status === 'direncanakan' || project.status === 'planned'
                  ? 'bg-blue-100 text-blue-800 border border-blue-200'
                  : 'bg-[#FEF3E7] text-[#E67E22]'
              }`}>
                {project.status === 'selesai'
                  ? 'Selesai'
                  : project.status === 'ditangguhkan'
                  ? 'Ditangguhkan'
                  : project.status === 'rencana' || project.status === 'direncanakan' || project.status === 'planned'
                  ? 'Rencana'
                  : 'Sedang Berjalan'}
              </span>
              <span className="font-mono text-xs font-bold bg-white/20 px-2 py-0.5 rounded border border-white/30 text-white">
                {getProjectEffectiveCode(project)}
              </span>
            </div>

            <h2 id="modal-project-detail-title" className="font-heading text-lg sm:text-2xl font-bold tracking-tight mb-2 pr-8 sm:pr-0">
              {project.nama_proyek}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-white/80 pt-2 border-t border-white/15">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#2980B9]" />
              <span className="truncate">{project.nama_wilayah || 'Kota Malang'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-[#2980B9]" />
              <span className="truncate">{project.nama_dinas || 'Dinas PUPR'}</span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <DollarSign className="w-3.5 h-3.5" />
              <span>{formatRupiah(project.anggaran)}</span>
            </div>
          </div>
        </div>

        {/* Toast Salin Kredensial */}
        {copyFeedback && (
          <div className="mx-4 sm:mx-6 mt-3 p-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-between animate-fade-in shrink-0">
            <div className="flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              <span>{copyFeedback}</span>
            </div>
            <button onClick={() => setCopyFeedback(null)} className="text-white/80 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Action quick bar */}
        <div className="bg-[#F5F7FA] border-b border-[#DCE0E6] px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between flex-wrap gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
            <span className="text-xs font-semibold text-[#184C78]">Progres Fisik:</span>
            <div className="w-28 sm:w-44 h-2 bg-[#DCE0E6] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#2980B9] to-[#184C78] rounded-full"
                style={{ width: `${project.progres_persen}%` }}
              />
            </div>
            <span className="text-xs font-bold text-[#184C78]">{project.progres_persen}%</span>
            <button
              type="button"
              onClick={() => setShowSCurve((prev) => !prev)}
              aria-expanded={showSCurve}
              aria-controls="scurve-panel"
              className={`text-[11px] px-2 py-1 rounded-lg font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                showSCurve
                  ? 'bg-[#EBF4FB] text-[#184C78] border-[#c5def2]'
                  : 'bg-white text-[#6C757D] border-[#DCE0E6] hover:text-[#184C78]'
              }`}
              title={showSCurve ? 'Sembunyikan grafik Kurva-S' : 'Tampilkan grafik Kurva-S'}
            >
              <LineChart className="w-3.5 h-3.5" />
              <span>Kurva-S</span>
              {showSCurve ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onNavigateToMap && (
              <button
                onClick={() => onNavigateToMap(project)}
                className="text-xs px-2.5 sm:px-3 py-1.5 rounded-lg font-semibold bg-[#184C78] hover:bg-[#0f3252] text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                title="Buka lokasi proyek di Peta Eksplorasi Spasial"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Lihat di Peta</span>
              </button>
            )}

            <button
              onClick={handleToggleSubscribe}
              disabled={isSubscribing}
              className={`text-xs px-2.5 sm:px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isSubscribed
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200'
                  : 'bg-white text-[#184C78] border border-[#DCE0E6] hover:bg-[#EBF4FB]'
              } ${isSubscribing ? 'opacity-70 cursor-wait' : ''}`}
              title={isSubscribed ? 'Berhenti mengikuti notifikasi proyek ini' : 'Ikuti notifikasi pembaruan progres proyek ini'}
            >
              <Bell className={`w-3.5 h-3.5 ${isSubscribed ? 'fill-emerald-700' : ''}`} />
              {isSubscribing ? 'Memproses...' : isSubscribed ? 'Mengikuti' : 'Ikuti Notifikasi'}
            </button>

            <button
              onClick={() => onOpenAIRoute(project.nama_proyek)}
              className="text-xs px-2.5 sm:px-3 py-1.5 rounded-lg font-semibold bg-[#7C3AED] hover:bg-[#6D28D9] text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
              title="Cek & Generate Rute AI Alternatif"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Rute AI</span>
            </button>

            <button
              onClick={() => {
                setReportCategory('keterlambatan');
                setActiveTab('report');
              }}
              className="text-xs px-2.5 sm:px-3 py-1.5 rounded-lg font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Laporkan indikasi keterlambatan proyek melalui kanal aduan resmi"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Laporkan keterlambatan</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#DCE0E6] bg-white px-3 sm:px-6 shrink-0 overflow-x-auto scrollbar-thin whitespace-nowrap">
          <button
            onClick={() => setActiveTab('timeline')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 text-xs font-bold font-heading transition-colors border-b-2 cursor-pointer ${
              activeTab === 'timeline'
                ? 'border-[#184C78] text-[#184C78]'
                : 'border-transparent text-[#6C757D] hover:text-[#184C78]'
            }`}
          >
            Linimasa &amp; Progres
          </button>
          <button
            onClick={() => setActiveTab('gallery')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 text-xs font-bold font-heading transition-colors border-b-2 cursor-pointer ${
              activeTab === 'gallery'
                ? 'border-[#184C78] text-[#184C78]'
                : 'border-transparent text-[#6C757D] hover:text-[#184C78]'
            }`}
          >
            Dokumentasi Foto
          </button>
          <button
            onClick={() => setActiveTab('report')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 text-xs font-bold font-heading transition-colors border-b-2 cursor-pointer ${
              activeTab === 'report'
                ? 'border-[#184C78] text-[#184C78]'
                : 'border-transparent text-[#6C757D] hover:text-[#184C78]'
            }`}
          >
            Laporan Warga
          </button>
          <button
            onClick={() => setActiveTab('rating')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 text-xs font-bold font-heading transition-colors border-b-2 cursor-pointer ${
              activeTab === 'rating'
                ? 'border-[#184C78] text-[#184C78]'
                : 'border-transparent text-[#6C757D] hover:text-[#184C78]'
            }`}
          >
            Rating Kepuasan ⭐
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-5 sm:space-y-6 scrollbar-thin">
          {showSCurve && (
            <div id="scurve-panel">
              <ProjectSCurveCard stages={detailStages ?? project.tahapan_list ?? []} />
            </div>
          )}

          {/* TAB 1: LINIMASA TIMELINE */}
          {activeTab === 'timeline' && (
            <div className="space-y-4">
              {/* Ringkasan Narasi Ramah Warga, Spesifikasi Teknis & Metadata Admin */}
              <ProjectStructuredDescription
                deskripsi={project.deskripsi}
                project={project}
              />

              {/* Kredensial Khusus Akses Penanggung Jawab (Khusus Aparatur & Pimpinan - Poin 3) */}
              {(() => {
                const isAparatur = currentUser && (
                  currentUser.role === 'aparatur_pemerintah' ||
                  currentUser.role === 'pimpinan_instansi' ||
                  currentUser.role === 'admin_dinas'
                );
                if (!isAparatur) return null;
                const effCode = getProjectEffectiveCode(project);
                const effPin = getProjectEffectivePin(project);

                return (
                  <div className="p-3.5 bg-gradient-to-r from-[#184C78]/5 via-[#184C78]/10 to-amber-500/10 border border-[#184C78]/25 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-[#184C78] text-xs">
                        <Key className="w-3.5 h-3.5 text-amber-600" />
                        <span>Kredensial Akses Lapangan (Otorisasi Resmi)</span>
                      </div>
                      <span className="text-[9.5px] bg-[#EBF4FB] text-[#184C78] px-2 py-0.5 rounded-full font-bold border border-[#c5def2]">
                        Khusus Aparatur &amp; Pimpinan
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-600">
                      Gunakan kode proyek dan password PIN mandor ini untuk otorisasi dan koordinasi resmi pelaporan progres lapangan.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                      <div className="flex items-center justify-between p-2 bg-white rounded-xl border border-slate-200 shadow-2xs">
                        <div>
                          <div className="text-[9.5px] text-slate-400 font-bold uppercase">Kode Proyek</div>
                          <div className="font-mono font-bold text-xs text-[#184C78] mt-0.5">{effCode}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(effCode, `Kode Proyek ${effCode}`)}
                          className="px-2 py-1 text-[10px] font-semibold text-[#184C78] bg-[#EBF4FB] hover:bg-[#d8eaf7] rounded-md border border-[#c5def2] flex items-center gap-1 transition-colors cursor-pointer"
                          title="Salin Kode Proyek"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </button>
                      </div>
                      <div className="flex items-center justify-between p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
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
                          className="px-2 py-1 text-[10px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-md border border-amber-300 flex items-center gap-1 transition-colors cursor-pointer"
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

              <DelayProgressComparison
                progresRencana={project.progres_rencana}
                progresAktual={project.progres_persen}
                selisihProgres={project.selisih_progres}
                statusKeterlambatan={project.status_keterlambatan}
                hariTerlambat={project.hari_terlambat}
              />

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-[#184C78]">
                  {formatTargetStatusLabel({
                    estimasiSelesai: project.estimasi_selesai,
                    status: project.status,
                    statusKeterlambatan: project.status_keterlambatan,
                    hariTerlambat: project.hari_terlambat,
                  })}
                </div>
                <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-3">
                  {project.target_awal && project.target_terkini ? (
                    <>
                      <span>
                        Target terkini: <strong className="text-slate-800">{formatFullDateJakarta(project.target_terkini)}</strong>
                      </span>
                      <span>
                        Target awal: <strong className="text-slate-700">{formatFullDateJakarta(project.target_awal)}</strong>
                      </span>
                    </>
                  ) : (
                    <span>
                      Estimasi selesai:{' '}
                      <strong className="text-slate-800">
                        {formatFullDateJakarta(project.estimasi_selesai, 'Target belum ditetapkan')}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              {project.eskalasi_ringkasan && project.eskalasi_ringkasan.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
                  <div className="text-xs font-bold text-amber-900">Ringkasan Tindak Lanjut ke Kontraktor</div>
                  <div className="space-y-1.5">
                    {project.eskalasi_ringkasan.map((esc) => (
                      <div key={esc.id} className="text-[11px] text-amber-900 flex items-center justify-between bg-white/80 px-2.5 py-1.5 rounded-lg border border-amber-100">
                        <span className="font-semibold capitalize">{esc.jenis.replace('_', ' ')} ({esc.tanggal})</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold uppercase text-[10px]">{esc.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <h4 className="font-heading text-sm font-bold text-[#184C78]">Tahapan Pengerjaan Lapangan:</h4>

              {timelineStages.length === 0 ? (
                <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center space-y-2">
                  <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">Tahapan Linimasa Belum Didaftarkan</p>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Rincian tahapan pengerjaan fisik belum dipublikasikan oleh aparatur pemerintah untuk proyek ini.
                  </p>
                </div>
              ) : (
                <div className="relative pl-6 border-l-2 border-[#DCE0E6] ml-3 space-y-6">
                  {timelineStages.map((step, idx) => {
                    const isDone = step.status === 'selesai' || isCompleted;
                    return (
                      <div key={step.id || idx} className="relative">
                        {/* Circle Node */}
                        <div
                          className={`absolute -left-[31px] top-0 w-5 h-5 rounded-full flex items-center justify-center border-2 ${
                            isDone
                              ? 'bg-[#1A9E6E] border-white text-white'
                              : step.status === 'sedang_berjalan'
                              ? 'bg-[#184C78] border-[#EBF4FB] text-white'
                              : 'bg-white border-[#DCE0E6] text-[#6C757D]'
                          }`}
                        >
                          {isDone ? <Check className="w-3 h-3" /> : <div className="w-1.5 h-1.5 rounded-full bg-[#adb5bd]" />}
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#184C78]">
                              Tahap {step.nomor_tahap}: {step.nama_tahap}
                            </span>
                            <span className="text-[11px] text-[#6C757D] font-medium">
                              {step.realisasi_selesai || (step.target_mulai ? `${step.target_mulai} s/d ${step.target_selesai}` : 'Rencana')}
                            </span>
                          </div>
                          <p className="text-xs text-[#6C757D] mt-0.5">{step.catatan_lapangan || step.deskripsi}</p>
                          <span className="inline-block mt-1 text-[10px] font-semibold text-[#2980B9] bg-[#EBF4FB] px-2 py-0.5 rounded">
                            Target Progres: {step.persentase_bobot}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DOKUMENTASI FOTO, VIDEO & SPASIAL */}
          {activeTab === 'gallery' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h4 className="font-heading text-sm font-bold text-[#184C78]">Dokumentasi Fisik Lapangan &amp; Spasial:</h4>
                  <p className="text-[11px] text-[#6C757D]">Foto berkas, video drone, dan integrasi geotagging peta lokasi terverifikasi</p>
                </div>
                <span className="text-[10px] font-bold text-[#184C78] bg-[#EBF4FB] px-2.5 py-1 rounded-full border border-[#CBD5E1]">
                  100% Data Riil &amp; Faktual
                </span>
              </div>

              {/* Grid of Photos and Videos */}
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
                    <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center flex flex-col items-center justify-center">
                      <div className="w-14 h-14 rounded-2xl bg-white shadow-xs border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
                        <Camera className="w-7 h-7 text-slate-400" />
                      </div>
                      <h4 className="font-bold text-slate-700 text-sm">Dokumentasi Foto Belum Diunggah</h4>
                      <p className="text-xs text-slate-500 max-w-md mt-1 leading-relaxed">
                        Dokumentasi foto fisik lapangan proyek baru ini belum diunggah. Unggah foto melalui menu <span className="font-semibold text-[#184C78]">Sunting Data Proyek</span> pada dasbor dinas untuk menampilkan foto di banner dan galeri.
                      </p>
                      <div className="mt-4 flex items-center gap-2">
                        <a
                          href={getGoogleStreetViewUrl(Number(project.latitude) || -7.1197, Number(project.longitude) || 112.4150)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-[#184C78] text-xs font-semibold rounded-xl border border-slate-200 shadow-xs flex items-center gap-1.5 transition-colors"
                        >
                          <Compass className="w-3.5 h-3.5 text-cyan-600" />
                          <span>Buka Koordinat di Street View 360°</span>
                        </a>
                      </div>
                    </div>
                  );
                }

                if (uploadedDocs.length > 0) {
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {uploadedDocs.map((doc) => {
                        const isVideo = doc.tipe_file === 'video';
                        return (
                          <div key={doc.id} className="bg-white rounded-xl overflow-hidden border border-[#DCE0E6] shadow-sm flex flex-col">
                            <div className="relative h-44 bg-slate-900 overflow-hidden">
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
                                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                                />
                              )}
                              <div className="absolute top-2 left-2 bg-[#184C78]/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                                {isVideo ? <Film className="w-3 h-3 text-amber-300" /> : <Camera className="w-3 h-3 text-cyan-300" />}
                                <span>{isVideo ? 'Video Dokumentasi' : 'Foto Lapangan'}</span>
                              </div>
                              <a
                                href={getGoogleStreetViewUrl(Number(project.latitude) || -7.1197, Number(project.longitude) || 112.4150)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="absolute top-2 right-2 bg-black/75 hover:bg-black/95 backdrop-blur-md text-white text-[10px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm transition-all hover:scale-105"
                                title="Buka titik koordinat proyek di Google Street View 360°"
                              >
                                <Compass className="w-3 h-3 text-cyan-400" />
                                <span>Street View 360° ↗</span>
                              </a>
                            </div>
                            <div className="p-3 bg-white text-xs flex-1 flex flex-col justify-between">
                              <div>
                                <span className="inline-block text-[10px] font-bold text-[#184C78] bg-blue-50 px-2 py-0.5 rounded-md mb-1 border border-blue-200/60">
                                  {doc.nama_tahap || 'Pekerjaan Lapangan'}
                                </span>
                                <h4 className="font-bold text-[#184C78] block text-xs leading-snug">
                                  {doc.judul}
                                </h4>
                                {doc.deskripsi && (
                                  <p className="text-[11px] text-[#6C757D] mt-1 leading-relaxed italic">
                                    "{doc.deskripsi}"
                                  </p>
                                )}
                              </div>
                              <div className="mt-2 pt-2 border-t border-[#DCE0E6]/60 flex items-center justify-between text-[10px] text-[#6C757D]">
                                <span>Diunggah: {doc.diunggah_oleh}</span>
                                <span className="text-emerald-700 font-semibold">{doc.tanggal_unggah}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Foto Progres Konstruksi & Geotagging */}
                    {galleryPhotos.map((photo) => (
                      <div key={photo.id} className="bg-white rounded-xl overflow-hidden border border-[#DCE0E6] shadow-sm flex flex-col">
                        <div className="relative h-44 bg-slate-100 overflow-hidden">
                          <img
                            src={photo.url}
                            alt={photo.title}
                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute top-2 left-2 bg-[#184C78]/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                            {photo.tag}
                          </div>
                          {photo.googleStreetViewUrl && (
                            <a
                              href={photo.googleStreetViewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="absolute top-2 right-2 bg-black/75 hover:bg-black/95 backdrop-blur-md text-white text-[10px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm transition-all hover:scale-105"
                              title="Buka titik koordinat proyek langsung di Google Street View 360°"
                            >
                              <Compass className="w-3 h-3 text-cyan-400" />
                              <span>Street View 360° ↗</span>
                            </a>
                          )}
                          <div className="absolute bottom-2 left-2 right-2 bg-black/65 backdrop-blur-xs text-white text-[10px] font-mono px-2 py-1 rounded flex items-center justify-between">
                            <span className="truncate">📍 {photo.locationName}</span>
                            <span className="text-emerald-400 font-bold shrink-0">{photo.geotagCoords}</span>
                          </div>
                        </div>
                        <div className="p-3 bg-white text-xs flex-1 flex flex-col justify-between">
                          <div>
                            <span className="font-bold text-[#184C78] block">
                              {photo.title}
                            </span>
                            <p className="text-[11px] text-[#6C757D] mt-1 leading-relaxed">
                              {photo.description}
                            </p>
                          </div>
                          <div className="mt-2 pt-2 border-t border-[#DCE0E6]/60 flex items-center justify-between text-[10px] text-[#6C757D]">
                            <span>Bobot Realisasi: {project?.progres_persen !== undefined ? project.progres_persen : 0}%</span>
                            <span className="text-emerald-700 font-semibold">{photo.date}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Integrated Spatial Leaflet MiniMap (Sync with Maps) */}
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
            <div className="space-y-4">
              <div className="bg-[#FEF3E7] border border-[#fbd7b5] rounded-xl p-4 text-xs text-[#8c4608]">
                <strong>Kanal Pengaduan &amp; Aspirasi Warga:</strong> Laporan Anda akan langsung diteruskan ke dasbor resmi instansi teknis penanggung jawab. Dilengkapi sensor otomatis kata tidak pantas.
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="report-category-select" className="font-semibold text-[11px]">Kategori Aduan:</label>
                  <select
                    id="report-category-select"
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as any)}
                    className="px-2 py-1 rounded border border-amber-300 bg-white text-xs text-slate-800"
                  >
                    <option value="umum">Umum</option>
                    <option value="keterlambatan">Keterlambatan Pekerjaan</option>
                    <option value="kualitas">Kualitas / Mutu Fisik</option>
                    <option value="keselamatan">Keselamatan Kerja</option>
                    <option value="lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              {reportSubmitted ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-xs font-medium">
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <strong className="block font-bold">Laporan Berhasil Terkirim!</strong>
                    Nomor tiket aduan Anda telah dicatat dalam sistem dan menunggu tanggapan resmi dinas.
                  </div>
                </div>
              ) : existingReport ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-xs">
                  <div className="font-bold text-amber-900 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Anda Sudah Memiliki Pengaduan Pada Proyek Ini</span>
                  </div>
                  <p className="text-amber-800">
                    Judul Aduan: <strong>"{existingReport.judul}"</strong>
                  </p>
                  <p className="text-[#6C757D] leading-relaxed">
                    Setiap warga hanya diperkenankan memiliki 1 pengaduan aktif per proyek. Anda dapat melihat perkembangan respon dinas atau mengedit pengaduan melalui Dashboard Warga sebelum ditanggapi oleh dinas.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleReportSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#184C78] mb-1">Judul Laporan</label>
                    <input
                      type="text"
                      required
                      value={reportTitle}
                      onChange={(e) => setReportTitle(e.target.value)}
                      placeholder="Contoh: Rambu penutup jalan kurang terlihat di malam hari"
                      className="w-full px-3 py-2 text-xs border border-[#DCE0E6] rounded-lg focus:border-[#2980B9] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#184C78] mb-1">Rincian Laporan / Pertanyaan</label>
                    <textarea
                      rows={3}
                      required
                      value={reportDesc}
                      onChange={(e) => setReportDesc(e.target.value)}
                      placeholder="Jelaskan kondisi lapangan secara objektif (minimal 10 karakter)..."
                      className="w-full px-3 py-2 text-xs border border-[#DCE0E6] rounded-lg focus:border-[#2980B9] outline-none"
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
                    className="w-full py-2.5 bg-[#184C78] hover:bg-[#0f3252] text-white font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {reportSubmitting ? 'Mengirimkan ke Database...' : 'Kirim Laporan ke Dinas'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB 4: RATING KEPUASAN */}
          {activeTab === 'rating' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-[#F5F7FA] p-4 rounded-xl border border-[#DCE0E6]">
                <div>
                  <div className="text-2xl font-bold font-heading text-[#184C78] flex items-center gap-1.5">
                    {project.rata_rata_rating ?? 0}
                    <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                  </div>
                  <div className="text-xs text-[#6C757D]">Berdasarkan {project.jumlah_rating ?? 0} ulasan warga</div>
                </div>
                <div className="text-right text-xs text-[#6C757D]">
                  Transparansi penilaian publik
                </div>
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
                <form onSubmit={handleRatingSubmit} className="space-y-3 border border-[#DCE0E6] p-4 rounded-xl">
                  <h5 className="text-xs font-bold text-[#184C78]">Beri Penilaian Anda:</h5>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setUserRating(star)}
                        className="p-1 cursor-pointer hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= userRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-semibold text-[#184C78] ml-2">{userRating} dari 5 Bintang</span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#184C78] mb-1">Ulasan / Masukan</label>
                    <textarea
                      rows={2}
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                      placeholder="Bagikan pengalaman atau hasil pengerjaan proyek ini..."
                      className="w-full px-3 py-2 text-xs border border-[#DCE0E6] rounded-lg focus:border-[#2980B9] outline-none"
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
                    className="w-full py-2 bg-[#2980B9] hover:bg-[#1a6fa8] text-white font-bold rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {ratingSubmitting ? 'Menyimpan Penilaian...' : 'Kirim Penilaian'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
