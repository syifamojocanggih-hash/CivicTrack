import React from 'react';
import type { SuratTeguranData } from '../../types';
import { formatFullDateJakarta } from '../../utils/dateFormat';
import { formatHari, formatPercent, formatRupiah, formatSignedNumber } from '../../utils/printFormat';

interface SuratTeguranDocumentProps {
  data: SuratTeguranData;
}

/**
 * Dokumen Surat Teguran Resmi Kontraktor. Seluruh teks bebas dirender sebagai
 * React text node (auto-escape); tidak menggunakan dangerouslySetInnerHTML.
 */
export const SuratTeguranDocument: React.FC<SuratTeguranDocumentProps> = ({ data }) => {
  const { instansi, proyek, kontraktor, eskalasi, ringkasan_deviasi, tanda_tangan } = data;

  return (
    <article className="space-y-5 text-[12px] leading-relaxed text-slate-900">
      {/* KOP SURAT */}
      <header className="border-b-4 border-double border-slate-800 pb-3 text-center">
        <div className="text-[15px] font-black uppercase tracking-wide">{instansi.pemerintah}</div>
        <div className="text-[14px] font-bold uppercase">{instansi.opd}</div>
        <div className="text-[10px] text-slate-600">{instansi.wilayah}</div>
      </header>

      <div className="text-center">
        <h1 className="text-[15px] font-black uppercase underline decoration-2 underline-offset-4">
          Surat Teguran Resmi Kontraktor
        </h1>
        <div className="mt-1 text-[11px] font-semibold">Nomor: {data.nomor_surat}</div>
      </div>

      <div className="flex justify-end text-[11px]">
        <span>
          {data.tempat_terbit}, {formatFullDateJakarta(data.tanggal_surat, '-')}
        </span>
      </div>

      <section className="space-y-1">
        <div className="font-bold">Kepada Yth.</div>
        <div className="font-bold">{kontraktor.nama}</div>
        <div>Pelaksana Pekerjaan: {proyek.nama_proyek}</div>
        <div>di tempat</div>
      </section>

      <p>
        Yang bertanda tangan di bawah ini, <strong>{tanda_tangan.jabatan}</strong>, dengan ini
        menyampaikan <strong>SURAT TEGURAN</strong> kepada kontraktor pelaksana sehubungan dengan
        pelaksanaan pekerjaan berikut:
      </p>

      {/* IDENTITAS PROYEK & KONTRAKTOR */}
      <section className="print-no-break">
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          Identitas Proyek dan Kontraktor
        </h2>
        <table className="w-full border-collapse text-[11px]">
          <tbody>
            {[
              ['Nama Proyek', proyek.nama_proyek],
              ['Kode Proyek', proyek.kode_proyek],
              ['Lokasi', `${proyek.lokasi.kecamatan}, ${proyek.lokasi.desa}`],
              ['Kontraktor Pelaksana', kontraktor.nama],
              ['Pejabat Pembuat Komitmen (PPK)', kontraktor.ppk],
              ['Konsultan Pengawas', kontraktor.konsultan_pengawas],
              ['Kepala Mandor', kontraktor.kepala_mandor],
              ['Nomor Kontrak', kontraktor.nomor_kontrak],
              ['Sumber Dana', proyek.sumber_dana],
              ['Pagu Anggaran', formatRupiah(proyek.anggaran)],
              ['Tanggal Mulai / Estimasi Selesai', `${formatFullDateJakarta(proyek.tanggal_mulai, '-')} s.d. ${formatFullDateJakarta(proyek.estimasi_selesai, '-')}`],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-slate-200 align-top">
                <td className="w-[38%] py-1 pr-3 font-semibold text-slate-700">{label}</td>
                <td className="py-1">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* DASAR TEGURAN */}
      <section className="print-no-break">
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          Dasar Teguran
        </h2>
        <ol className="list-decimal space-y-1 pl-5">
          {data.dasar_teguran.map((item, idx) => (
            <li key={idx} className="whitespace-pre-line">{item}</li>
          ))}
        </ol>
      </section>

      {/* RINGKASAN DEVIASI */}
      <section className="print-no-break">
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          Ringkasan Deviasi / Keterlambatan
        </h2>
        <table className="w-full border-collapse text-[11px]">
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="w-[38%] py-1 pr-3 font-semibold text-slate-700">Tanggal Evaluasi</td>
              <td className="py-1">{formatFullDateJakarta(ringkasan_deviasi.tanggal_evaluasi, '-')}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Progres Fisik Aktual</td>
              <td className="py-1">{formatPercent(ringkasan_deviasi.progres_aktual)}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Progres Rencana</td>
              <td className="py-1">{formatPercent(ringkasan_deviasi.progres_rencana)}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Selisih (Rencana − Aktual)</td>
              <td className="py-1">{formatSignedNumber(ringkasan_deviasi.selisih_progres)} poin</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Hari Terlambat</td>
              <td className="py-1">{formatHari(ringkasan_deviasi.hari_terlambat)}</td>
            </tr>
            <tr className="border-b border-slate-200">
              <td className="py-1 pr-3 font-semibold text-slate-700">Status Keterlambatan</td>
              <td className="py-1 font-bold">{ringkasan_deviasi.status_label}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* INSTRUKSI TINDAK LANJUT */}
      <section className="print-no-break">
        <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-[12px] font-black uppercase">
          Instruksi Tindak Lanjut
        </h2>
        <ol className="list-decimal space-y-1 pl-5">
          {data.instruksi_tindak_lanjut.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ol>
        <div className="mt-2 rounded border border-slate-400 px-3 py-2 text-[11px]">
          <strong>Batas waktu tindak lanjut:</strong> {data.batas_waktu_label}
        </div>
      </section>

      <p>
        Demikian surat teguran ini disampaikan agar dilaksanakan dengan penuh tanggung jawab dan
        dilaporkan hasil tindak lanjutnya kepada {instansi.opd}.
      </p>

      {/* TANDA TANGAN */}
      <section className="print-no-break flex justify-end pt-2">
        <div className="w-[52%] text-center text-[11px]">
          <div>
            {tanda_tangan.tempat}, {formatFullDateJakarta(tanda_tangan.tanggal, '-')}
          </div>
          <div className="font-semibold">{tanda_tangan.jabatan}</div>
          <div className="h-16" />
          <div className="font-bold underline">{tanda_tangan.nama}</div>
          <div>NIP. {tanda_tangan.nip}</div>
          <div className="mt-1 text-[9px] text-slate-500">
            Diterbitkan melalui CivicTrack oleh {data.diterbitkan_oleh.nama} ({data.diterbitkan_oleh.peran})
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-300 pt-2 text-[9px] text-slate-500">
        Dokumen resmi dicetak dari CivicTrack — Platform Transparansi &amp; Pengawasan Pembangunan Daerah.
        Referensi eskalasi #{eskalasi.id}.
      </footer>
    </article>
  );
};
