import React from 'react';
import type { RaporProyekData } from '../../types';
import { formatFullDateJakarta } from '../../utils/dateFormat';
import { formatHari, formatPercent, formatRupiah, formatSignedNumber } from '../../utils/printFormat';

interface RaporEvaluasiDocumentProps {
  data: RaporProyekData;
}

const formatTanggal = (value?: string | null) => formatFullDateJakarta(value, '-');

const statusBadgeClass = (code: string): string => {
  if (code === 'terlambat') return 'bg-rose-100 text-rose-800 border-rose-300';
  if (code === 'lebih_cepat') return 'bg-sky-100 text-sky-800 border-sky-300';
  if (code === 'sesuai_jadwal') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (code === 'selesai') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (code === 'belum_mulai') return 'bg-slate-100 text-slate-700 border-slate-300';
  return 'bg-amber-100 text-amber-800 border-amber-300';
};

/**
 * Dokumen Rapor Evaluasi Proyek. Seluruh teks bebas dirender sebagai React
 * text node (auto-escape); tidak menggunakan dangerouslySetInnerHTML.
 */
export const RaporEvaluasiDocument: React.FC<RaporEvaluasiDocumentProps> = ({ data }) => {
  const { instansi, proyek, anggaran, progres, tahapan, eskalasi, aduan_warga, ringkasan_aduan } = data;

  return (
    <article className="space-y-5 text-[11.5px] leading-relaxed text-slate-900">
      {/* KOP */}
      <header className="border-b-4 border-double border-slate-800 pb-3 text-center">
        <div className="text-[15px] font-black uppercase tracking-wide">{instansi.pemerintah}</div>
        <div className="text-[14px] font-bold uppercase">{instansi.opd}</div>
        <div className="text-[10px] text-slate-600">{instansi.wilayah}</div>
      </header>

      <div className="text-center">
        <h1 className="text-[15px] font-black uppercase underline decoration-2 underline-offset-4">
          Rapor Evaluasi Proyek
        </h1>
        <div className="mt-1 text-[11px]">
          Tanggal Evaluasi: {formatTanggal(progres.tanggal_evaluasi)}
        </div>
      </div>

      {/* A. PROFIL PROYEK */}
      <section className="print-no-break">
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          A. Profil Proyek
        </h2>
        <table className="w-full border-collapse text-[11px]">
          <tbody>
            {[
              ['Nama Proyek', proyek.nama_proyek],
              ['Kode Proyek', proyek.kode_proyek],
              ['Kategori', proyek.kategori || '-'],
              ['Status Proyek', proyek.status || '-'],
              ['Lokasi', `${proyek.lokasi.kecamatan}, ${proyek.lokasi.desa}`],
              ['Kontraktor Pelaksana', proyek.kontraktor_pelaksana],
              ['Pejabat Pembuat Komitmen (PPK)', proyek.pejabat_pembuat_komitmen],
              ['Konsultan Pengawas', proyek.konsultan_pengawas],
              ['Kepala Mandor', proyek.kepala_mandor],
              ['Nomor Kontrak LPSE', proyek.nomor_kontrak_lpse],
              ['Sumber Dana', proyek.sumber_dana],
              ['Pagu Anggaran', formatRupiah(anggaran.pagu)],
              ['Tanggal Mulai', formatTanggal(proyek.tanggal_mulai)],
              ['Estimasi Selesai', formatTanggal(proyek.estimasi_selesai)],
              ['Deskripsi', proyek.deskripsi],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-slate-200 align-top">
                <td className="w-[32%] py-1 pr-3 font-semibold text-slate-700">{label}</td>
                <td className="py-1">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* B. PROGRES */}
      <section className="print-no-break">
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          B. Progres Rencana vs Realisasi
        </h2>
        <table className="w-full border-collapse text-[11px]">
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="w-[32%] py-1 pr-3 font-semibold text-slate-700">Progres Fisik Aktual</td>
              <td className="py-1 font-bold">{formatPercent(progres.progres_aktual)}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Progres Rencana</td>
              <td className="py-1">{formatPercent(progres.progres_rencana)}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Selisih (Rencana − Aktual)</td>
              <td className="py-1">{formatSignedNumber(progres.selisih_progres)} poin</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Hari Terlambat</td>
              <td className="py-1">{formatHari(progres.hari_terlambat)}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Status Keterlambatan</td>
              <td className="py-1 font-bold">{progres.status_label}</td>
            </tr>
          </tbody>
        </table>
        {progres.catatan_aturan && (
          <p className="mt-1 text-[10px] italic text-slate-500">{progres.catatan_aturan}</p>
        )}
      </section>

      {/* C. TABEL TAHAPAN */}
      <section>
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          C. Rincian Tahapan dan Status Deviasi
        </h2>
        {tahapan.length === 0 ? (
          <p className="italic text-slate-500">Belum ada data tahapan pekerjaan pada proyek ini.</p>
        ) : (
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="border border-slate-300 px-1.5 py-1">No</th>
                <th className="border border-slate-300 px-1.5 py-1">Nama Tahapan</th>
                <th className="border border-slate-300 px-1.5 py-1 text-right">Bobot</th>
                <th className="border border-slate-300 px-1.5 py-1 text-right">Aktual</th>
                <th className="border border-slate-300 px-1.5 py-1 text-right">Rencana</th>
                <th className="border border-slate-300 px-1.5 py-1 text-right">Selisih (R−A)</th>
                <th className="border border-slate-300 px-1.5 py-1">Status Deviasi</th>
                <th className="border border-slate-300 px-1.5 py-1">Jadwal Rencana</th>
              </tr>
            </thead>
            <tbody>
              {tahapan.map((row, idx) => (
                <tr key={row.id} className="align-top">
                  <td className="border border-slate-300 px-1.5 py-1 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 px-1.5 py-1 font-semibold">{row.nama_tahap}</td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right">{row.bobot_persen}%</td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right">{row.progres_persen}%</td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right">
                    {formatPercent(row.progres_rencana)}
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right">
                    {formatSignedNumber(row.selisih_progres)}
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1">
                    <span className={`inline-block rounded border px-1.5 py-0.5 text-[9px] font-bold ${statusBadgeClass(row.status_deviasi)}`}>
                      {row.status_deviasi_label}
                    </span>
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1">
                    {formatTanggal(row.tanggal_rencana_mulai)} s.d. {formatTanggal(row.tanggal_rencana_selesai)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* D. RIWAYAT ESKALASI */}
      <section>
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          D. Riwayat Eskalasi Kontraktor
        </h2>
        {eskalasi.length === 0 ? (
          <p className="italic text-slate-500">Belum ada eskalasi kontraktor yang tercatat.</p>
        ) : (
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="border border-slate-300 px-1.5 py-1">No</th>
                <th className="border border-slate-300 px-1.5 py-1">Tanggal</th>
                <th className="border border-slate-300 px-1.5 py-1">Jenis</th>
                <th className="border border-slate-300 px-1.5 py-1">Status</th>
                <th className="border border-slate-300 px-1.5 py-1">Catatan</th>
                <th className="border border-slate-300 px-1.5 py-1">Tenggat</th>
                <th className="border border-slate-300 px-1.5 py-1">Respon Kontraktor</th>
              </tr>
            </thead>
            <tbody>
              {eskalasi.map((row, idx) => (
                <tr key={row.id} className="align-top">
                  <td className="border border-slate-300 px-1.5 py-1 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 px-1.5 py-1">{formatTanggal(row.tanggal)}</td>
                  <td className="border border-slate-300 px-1.5 py-1">{row.jenis || '-'}</td>
                  <td className="border border-slate-300 px-1.5 py-1">{row.status || '-'}</td>
                  <td className="border border-slate-300 px-1.5 py-1 whitespace-pre-line">{row.catatan}</td>
                  <td className="border border-slate-300 px-1.5 py-1">{formatTanggal(row.tenggat_respon)}</td>
                  <td className="border border-slate-300 px-1.5 py-1 whitespace-pre-line">
                    {row.respon_kontraktor || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* E. RIWAYAT ADUAN WARGA */}
      <section>
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          E. Riwayat Aduan Warga
        </h2>
        <p className="mb-1.5 text-[10px] text-slate-600">
          Total aduan: {ringkasan_aduan.total} • Belum selesai: {ringkasan_aduan.belum_selesai}
        </p>
        {aduan_warga.length === 0 ? (
          <p className="italic text-slate-500">Belum ada aduan warga yang tercatat pada proyek ini.</p>
        ) : (
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="border border-slate-300 px-1.5 py-1">No</th>
                <th className="border border-slate-300 px-1.5 py-1">Tanggal</th>
                <th className="border border-slate-300 px-1.5 py-1">Kategori</th>
                <th className="border border-slate-300 px-1.5 py-1">Isi Aduan</th>
                <th className="border border-slate-300 px-1.5 py-1">Status</th>
                <th className="border border-slate-300 px-1.5 py-1">Tanggapan Dinas</th>
              </tr>
            </thead>
            <tbody>
              {aduan_warga.map((row, idx) => (
                <tr key={row.id} className="align-top">
                  <td className="border border-slate-300 px-1.5 py-1 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 px-1.5 py-1">{formatTanggal(row.tanggal)}</td>
                  <td className="border border-slate-300 px-1.5 py-1">{row.kategori || '-'}</td>
                  <td className="border border-slate-300 px-1.5 py-1 whitespace-pre-line">{row.isi_laporan}</td>
                  <td className="border border-slate-300 px-1.5 py-1">{row.status_tindak_lanjut || '-'}</td>
                  <td className="border border-slate-300 px-1.5 py-1 whitespace-pre-line">
                    {row.tanggapan_dinas || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* F. KESIMPULAN */}
      <section className="print-no-break">
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          F. Kesimpulan dan Tindak Lanjut
        </h2>
        <ol className="list-decimal space-y-1 pl-5">
          {data.kesimpulan_tindak_lanjut.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ol>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-2 text-[9px] text-slate-500">
        <span>
          Dicetak oleh {data.dicetak_oleh.nama} ({data.dicetak_oleh.peran})
        </span>
        <span>Dicetak pada {formatFullDateJakarta(data.dicetak_pada, '-')}</span>
      </footer>
    </article>
  );
};
