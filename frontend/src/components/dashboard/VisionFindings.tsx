import { CheckCircle2, CircleHelp, AlertTriangle, Camera, ClipboardCheck, Clock3 } from 'lucide-react';
import type { VisionDecision, VisionResult } from '../../types';

export const decisionLabels = {
  diterima: 'Bukti diterima',
  minta_foto: 'Minta foto tambahan',
  inspeksi: 'Perlu inspeksi',
  menunggu: 'Belum ditinjau',
};

const positive = 'bg-emerald-50 text-emerald-900 ring-emerald-200';
const caution = 'bg-amber-50 text-amber-950 ring-amber-200';
const neutral = 'bg-slate-100 text-slate-800 ring-slate-200';
const badge = 'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold ring-1 ring-inset';

export function reviewTime(utc: string) {
  const normalized = utc.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(utc) ? utc : `${utc}Z`;
  return (
    new Date(normalized).toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB'
  );
}

export function DecisionBadge({ decision }: { decision?: VisionDecision }) {
  const state = decision?.keputusan ?? 'menunggu';
  const Icon = { diterima: CheckCircle2, minta_foto: Camera, inspeksi: ClipboardCheck, menunggu: Clock3 }[state];
  return (
    <span className={`${badge} ${state === 'diterima' ? positive : state === 'menunggu' ? neutral : caution}`}>
      <Icon size={14} aria-hidden />
      {decisionLabels[state]}
    </span>
  );
}

export function Findings({ result }: { result: VisionResult }) {
  const relevant = result.relevansi === 'sesuai';
  const supported = result.dukungan_tahapan === 'mendukung';
  return (
    <div className="space-y-2 leading-relaxed [overflow-wrap:anywhere]">
      <div className="flex flex-wrap gap-2">
        <span className={`${badge} ${relevant ? positive : 'bg-rose-50 text-rose-900 ring-rose-200'}`}>
          {relevant ? <CheckCircle2 size={14} aria-hidden /> : <AlertTriangle size={14} aria-hidden />}
          {relevant ? 'Foto relevan' : result.relevansi === 'tidak_relevan' ? 'Foto tidak relevan' : 'Foto sulit dinilai'}
        </span>
        <span className={`${badge} ${supported ? positive : caution}`}>
          {supported ? <CheckCircle2 size={14} aria-hidden /> : <CircleHelp size={14} aria-hidden />}
          {supported ? 'Mendukung tahap' : result.dukungan_tahapan === 'perlu_verifikasi' ? 'Perlu verifikasi' : 'Bukti belum cukup'}
        </span>
      </div>
      <p><strong>Tahap yang terlihat</strong> · {result.tahapan_terdeteksi}</p>
      <p>{result.observasi}</p>
      <p><strong>Keterbatasan</strong> · {result.keterbatasan}</p>
      <p><strong>Saran AI</strong> · {result.rekomendasi}</p>
    </div>
  );
}

export function Decisions({ items }: { items: VisionDecision[] }) {
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div key={item.id} className="border-t border-slate-200 pt-2 space-y-1 [overflow-wrap:anywhere]">
          <DecisionBadge decision={item} />
          <p>{item.alasan}</p>
          <p className="text-xs text-slate-600">{item.nama_petugas} · {reviewTime(item.created_at)}</p>
        </div>
      ))}
    </div>
  );
}
