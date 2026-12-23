import { useState, type FormEvent } from 'react';
import { apiService } from '../../services/api';
import type { VisionDecision, VisionDecisionChoice, VisionHistory, VisionResult } from '../../types';
import { DecisionBadge, Decisions, Findings, decisionLabels, reviewTime } from './VisionFindings';

function ReviewForm({
  project,
  doc,
  row,
  saved,
}: {
  project: number;
  doc: number;
  row: VisionHistory;
  saved: (review: VisionDecision) => void;
}) {
  const [choice, setChoice] = useState<VisionDecisionChoice | ''>('');
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!choice || !reason.trim() || pending) return;
    setPending(true);
    setError('');
    try {
      const review = await apiService.recordVisionReview(project, doc, row.id, {
        keputusan: choice,
        alasan: reason.trim(),
        sebelumnya: row.verifikasi[0]?.id ?? null,
      });
      saved(review);
      setChoice('');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan keputusan.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2.5 pt-2">
      <label className="block font-semibold text-slate-800">
        Keputusan petugas
        <select
          required
          value={choice}
          onChange={(e) => setChoice(e.target.value as VisionDecisionChoice)}
          className="block mt-1 w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl bg-white font-normal text-xs"
        >
          <option value="">Pilih keputusan</option>
          <option value="diterima">{decisionLabels.diterima}</option>
          <option value="minta_foto">{decisionLabels.minta_foto}</option>
          <option value="inspeksi">{decisionLabels.inspeksi}</option>
        </select>
      </label>
      <label className="block font-semibold text-slate-800">
        Alasan
        <textarea
          required
          maxLength={1000}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="block mt-1 w-full p-2.5 border border-slate-300 rounded-xl font-normal text-xs bg-white"
        />
      </label>
      <p className="text-[11px] text-slate-500">
        Keputusan dicatat tanpa mengirim pemberitahuan atau mengubah progres proyek.
      </p>
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-700">
          {error}
        </p>
      )}
      <button
        disabled={pending || !choice || !reason.trim()}
        className="w-full rounded-xl bg-[#0D3050] hover:bg-[#0B2540] text-white font-semibold min-h-[44px] cursor-pointer disabled:opacity-60"
      >
        {pending ? 'Menyimpan…' : 'Simpan keputusan'}
      </button>
    </form>
  );
}

export function VisionReview({ project, doc }: { project: number; doc: number }) {
  const [message, setMessage] = useState('');
  const [rows, setRows] = useState<VisionHistory[]>([]);
  const [task, setTask] = useState<'history' | 'analyze' | null>(null);
  const busy = task !== null;
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [latest, setLatest] = useState<VisionResult | null>(null);
  const active = rows.find((row) => row.terkini && row.hasil);

  const processing = rows.find((row) => row.terkini && row.status === 'memproses');
  const pending = processing && Date.now() - Date.parse(processing.created_at + 'Z') < 300_000;

  async function load(analyze = false) {
    if (busy) return;
    setTask(analyze ? 'analyze' : 'history');
    setMessage('');
    setError('');
    setLatest(null);
    try {
      if (analyze) setLatest(await apiService.analyzePhoto(project, doc));
      const history = await apiService.getVisionHistory(project, doc);
      setRows(history);
      setLoaded(true);
      setLatest(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Gagal memuat pemeriksaan.');
    } finally {
      setTask(null);
    }
  }

  return (
    <details
      className="rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 p-3.5"
      onToggle={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.open && !loaded && !busy) {
          void load();
        }
      }}
    >
      <summary className="font-bold text-[#0D3050] cursor-pointer min-h-[28px] flex items-center">
        Pemeriksaan Vision AI
      </summary>
      {active && (
        <div className="mt-2">
          <DecisionBadge decision={active.verifikasi[0]} />
        </div>
      )}
      {message && (
        <p role="status" className="mt-2 font-semibold text-emerald-800">
          {message}
        </p>
      )}
      <div className="pt-3 space-y-3">
        {busy && (
          <p role="status" className="text-slate-600">
            {task === 'analyze' ? 'AI sedang memeriksa foto…' : 'Memuat riwayat…'}
          </p>
        )}
        {!busy && pending && (
          <p role="status" className="text-slate-600">
            Pemeriksaan sedang berlangsung. Muat ulang riwayat untuk melihat hasilnya.
          </p>
        )}
        {!busy && loaded && !error && !rows.length && !latest && (
          <p className="text-slate-500">Foto ini belum diperiksa.</p>
        )}
        {error && (
          <p role="alert" className="font-semibold text-rose-700">
            {error}
          </p>
        )}
        {latest && <Findings result={latest} />}
        {rows.map((row) => (
          <details key={row.id} open={row.terkini} className="border-b border-slate-200 pb-2.5">
            <summary className="cursor-pointer font-semibold text-slate-800">
              {row.terkini ? 'Saat ini' : 'Riwayat'} · {row.nama_tahap ?? 'Tanpa tahap'}
              {row.progres_persen !== null && ` (${row.progres_persen}%)`} · {row.status}
            </summary>
            <p className="my-1 text-slate-500">{reviewTime(row.created_at)}</p>
            {row.hasil && <Findings result={row.hasil} />}
            <Decisions items={row.verifikasi} />
            {row.terkini && row.hasil && !busy && (
              <details key={row.verifikasi[0]?.id ?? 0} className="my-2">
                <summary className="cursor-pointer text-[#1A4B76] font-semibold py-1.5">
                  {row.verifikasi.length ? 'Catat tindak lanjut' : 'Verifikasi bukti'}
                </summary>
                <ReviewForm
                  project={project}
                  doc={doc}
                  row={row}
                  saved={(review) => {
                    setRows((list) =>
                      list.map((item) =>
                        item.id === row.id ? { ...item, verifikasi: [review, ...item.verifikasi] } : item
                      )
                    );
                    setMessage('Keputusan tersimpan dalam riwayat.');
                  }}
                />
              </details>
            )}
            {row.kode_error && (
              <p className="text-rose-700">
                Pemeriksaan gagal ({row.kode_error}). Foto tetap tersimpan.
                {row.kode_error === 429 && ' Batas penggunaan tercapai.'}
              </p>
            )}
          </details>
        ))}
        {loaded && !pending && !active && !latest && (
          <div className="space-y-2">
            <p className="text-[11px] text-slate-500">
              Salinan foto, kategori, nama tahap, dan progres akan dikirim ke Groq. Pastikan foto boleh dibagikan dan bebas data pribadi.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void load(true)}
              className="bg-[#0D3050] hover:bg-[#0B2540] text-white px-4 min-h-[44px] rounded-xl font-semibold cursor-pointer disabled:opacity-60"
            >
              Periksa dengan AI
            </button>
          </div>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          className="block text-[#1A4B76] font-semibold underline cursor-pointer"
        >
          Muat ulang riwayat
        </button>
        <p className="text-[11px] text-slate-500">Hasil perlu ditinjau petugas. Progres resmi tidak berubah.</p>
      </div>
    </details>
  );
}
