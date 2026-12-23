import { useEffect, useState } from 'react';
import { RefreshCw, ScanEye } from 'lucide-react';
import { apiService } from '../../services/api';
import type { VisionFinding } from '../../types';
import { DecisionBadge, Decisions, Findings, decisionLabels, reviewTime } from './VisionFindings';

const filterLabels = { semua: 'Semua foto', ...decisionLabels };
type Filter = keyof typeof filterLabels;

function statusOf(item: VisionFinding) {
  return item.analisis.verifikasi[0]?.keputusan ?? 'menunggu';
}

export function VisionMonitoring() {
  const [rows, setRows] = useState<VisionFinding[]>([]);
  const [filter, setFilter] = useState<Filter>('semua');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    apiService
      .getVisionFindings()
      .then((items) => {
        if (!cancelled) setRows(items);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  const filtered = rows.filter((item) => filter === 'semua' || statusOf(item) === filter);

  return (
    <section
      aria-label="Pemantauan bukti proyek"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 text-sm text-slate-800"
    >
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <div>
          <h3 className="font-heading text-lg font-extrabold text-[#0D3050] flex items-center gap-2">
            <ScanEye size={21} aria-hidden /> Pemantauan Bukti Proyek (Vision AI)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hasil Vision AI yang sesuai dengan tahap dan progres terkini di seluruh kategori proyek.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => setRevision((n) => n + 1)}
          className="inline-flex gap-2 items-center rounded-xl px-4 min-h-[44px] text-[#0D3050] bg-white border border-slate-300 hover:bg-slate-50 font-semibold text-xs cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden />
          <span>Muat ulang temuan</span>
        </button>
      </div>

      {loading ? (
        <p role="status" className="text-xs text-slate-500 py-4">Memuat temuan Vision AI…</p>
      ) : error ? (
        <p role="alert" className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
          Temuan belum dapat dimuat. Silakan coba lagi.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(filterLabels) as Filter[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === filter}
                onClick={() => setFilter(key)}
                className="min-h-[40px] rounded-xl px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 aria-pressed:bg-[#0D3050] aria-pressed:text-white cursor-pointer transition-colors"
              >
                {filterLabels[key]} · {key === 'semua' ? rows.length : rows.filter((r) => statusOf(r) === key).length}
              </button>
            ))}
          </div>

          <p role="status" className="text-xs text-slate-500">
            {filtered.length ? `${filtered.length} foto · ${filterLabels[filter]}` : 'Belum ada foto untuk pilihan ini.'}
          </p>

          <div className="divide-y divide-slate-200">
            {filtered.map(({ analisis: row, nama_proyek, judul, url_file, dinas }) => (
              <details key={row.id} className="py-3.5">
                <summary className="cursor-pointer flex flex-wrap items-center gap-3">
                  <img
                    src={url_file}
                    alt=""
                    loading="lazy"
                    className="w-16 h-14 rounded-lg object-cover bg-slate-100 border border-slate-200"
                  />
                  <span className="flex-1 min-w-36 [overflow-wrap:anywhere]">
                    <strong className="block text-[#0D3050]">{nama_proyek}</strong>
                    <span className="text-xs text-slate-500">
                      {dinas} · {row.nama_tahap ?? 'Tanpa tahap'}
                      {row.progres_persen !== null && ` (${row.progres_persen}%)`}
                    </span>
                    <span className="block text-xs font-semibold text-[#1A4B76] underline mt-0.5">
                      Lihat rincian pemeriksaan
                    </span>
                  </span>
                  <DecisionBadge decision={row.verifikasi[0]} />
                </summary>
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_2fr] rounded-xl p-4 bg-slate-50 border border-slate-200 mt-3">
                  <img
                    src={url_file}
                    alt={judul || nama_proyek}
                    loading="lazy"
                    className="w-full max-h-72 object-contain rounded-lg bg-slate-900/5"
                  />
                  <div className="space-y-3 min-w-0">
                    <p className="text-xs text-slate-500">
                      {judul || 'Dokumentasi proyek'} · {reviewTime(row.created_at)}
                    </p>
                    {row.hasil && <Findings result={row.hasil} />}
                    <Decisions items={row.verifikasi} />
                  </div>
                </div>
              </details>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
