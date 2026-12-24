import { useEffect, useState } from 'react';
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
          <h3 className="font-heading text-base sm:text-lg font-extrabold text-[#0B1220]">
            Pemantauan bukti proyek
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hasil Vision AI sesuai tahap dan progres terkini
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => setRevision((n) => n + 1)}
          className="inline-flex gap-2 items-center rounded-lg px-4 min-h-[44px] text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 font-semibold text-xs cursor-pointer disabled:opacity-60"
        >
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
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto overflow-y-hidden scrollbar-none py-1">
            {(Object.keys(filterLabels) as Filter[]).map((key) => {
              const count = key === 'semua' ? rows.length : rows.filter((r) => statusOf(r) === key).length;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === filter}
                  onClick={() => setFilter(key)}
                  className="shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border bg-[#F1F5F9] text-slate-700 border-slate-200/80 hover:bg-slate-200/70 hover:text-slate-900 aria-pressed:bg-[#184C78] aria-pressed:text-white aria-pressed:border-[#184C78]"
                >
                  {filterLabels[key]} ({count})
                </button>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div role="status" className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              Belum ada foto untuk pilihan ini.
            </div>
          ) : (
            <p role="status" className="text-xs text-slate-500">
              {filtered.length} foto · {filterLabels[filter]}
            </p>
          )}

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
