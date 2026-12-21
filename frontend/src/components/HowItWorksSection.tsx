import React, { useState } from 'react';
import { Search, MapPin, Camera } from 'lucide-react';
import type { StepItem } from '../types';
import sampleFieldPhoto from '../assets/real_projects/jalan_poros_lamongan.jpg';
import { formatMonthYearJakarta, offsetJakartaDateISO } from '../utils/dateFormat';

interface HowItWorksSectionProps {
  steps?: StepItem[];
  onExploreClick?: () => void;
}

const CIVIC_STEPS = [
  {
    num: 1,
    title: 'Pemetaan & Penelusuran',
    desc: 'Cari proyek pembangunan di sekitar lingkungan tempat tinggal melalui peta spasial atau filter per wilayah kecamatan.',
  },
  {
    num: 2,
    title: 'Transparansi Data & Anggaran',
    desc: 'Periksa detail nilai kontrak APBD, target tenggat waktu penyelesaian, volume pekerjaan fisik, dan dinas penanggung jawab.',
  },
  {
    num: 3,
    title: 'Laporan & Bukti Lapangan',
    desc: 'Warga dapat mengunggah foto lapangan ber-geotag dan catatan kendala bila pengerjaan mengalami keterlambatan atau kerusakan.',
  },
  {
    num: 4,
    title: 'Tindak Lanjut & Verifikasi',
    desc: 'Dinas teknis meninjau laporan, memberikan klarifikasi resmi di linimasa proyek, dan memperbarui persentase realisasi fisik.',
  },
];

export const HowItWorksSection: React.FC<HowItWorksSectionProps> = ({ steps, onExploreClick }) => {
  const [activeStep, setActiveStep] = useState<number>(0);
  const resolvedSteps =
    steps && steps.length >= 4
      ? steps.map((s, idx) => ({ num: idx + 1, title: s.title, desc: s.description }))
      : CIVIC_STEPS;
  const currentStep = resolvedSteps[activeStep] || resolvedSteps[0];

  const renderStepVisual = (stepIdx: number) => {
    switch (stepIdx) {
      case 0:
        return (
          <div className="w-full max-w-[340px] bg-white border border-[#DDE6EE] rounded-[18px] p-4 shadow-[0_18px_30px_-20px_rgba(15,42,67,0.35)]">
            <div className="flex items-center gap-2 border border-[#DDE6EE] rounded-xl px-3 py-2.5 text-[13px] font-semibold text-[#0F2A43] mb-3">
              <Search className="w-4 h-4 text-[#2A7AB5] shrink-0" />
              <span>Kec. Lamongan (Kota)</span>
            </div>
            <div className="divide-y divide-[#DDE6EE]">
              <div className="flex items-center gap-2.5 py-2.5 text-[13px] font-semibold text-[#0F2A43]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EA7D1E] shrink-0" />
                <span className="truncate">Renovasi Alun-Alun</span>
                <span className="ml-auto text-[#5F7488] font-medium tabular-nums">65%</span>
              </div>
              <div className="flex items-center gap-2.5 py-2.5 text-[13px] font-semibold text-[#0F2A43]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EA7D1E] shrink-0" />
                <span className="truncate">Jalur Pedestrian Pusat Kota</span>
                <span className="ml-auto text-[#5F7488] font-medium tabular-nums">22%</span>
              </div>
              <div className="flex items-center gap-2.5 pt-2.5 pb-1 text-[13px] font-semibold text-[#0F2A43]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#16976B] shrink-0" />
                <span className="truncate">Taman Bermain Ramah Anak</span>
                <span className="ml-auto text-[#5F7488] font-medium">Selesai</span>
              </div>
            </div>
          </div>
        );
      case 1:
        return (
          <div className="w-full max-w-[340px] bg-white border border-[#DDE6EE] rounded-[18px] p-4 shadow-[0_18px_30px_-20px_rgba(15,42,67,0.35)]">
            <div className="divide-y divide-[#DDE6EE] text-[13px]">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[#5F7488]">Nilai kontrak APBD</span>
                <b className="text-[#0F2A43] text-right">Rp 4,2 miliar</b>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[#5F7488]">Target selesai</span>
                <b className="text-[#0F2A43] text-right">{formatMonthYearJakarta(offsetJakartaDateISO(45))}</b>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[#5F7488]">Volume fisik</span>
                <b className="text-[#0F2A43] text-right">1.200 m&sup2;</b>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2.5 pb-0.5">
                <span className="text-[#5F7488]">Penanggung jawab</span>
                <b className="text-[#0F2A43] text-right">Dinas PU</b>
              </div>
            </div>
          </div>
        );
      case 2:
        return (
          <div className="w-full max-w-[340px] bg-white border border-[#DDE6EE] rounded-[18px] p-4 shadow-[0_18px_30px_-20px_rgba(15,42,67,0.35)]">
            <div className="h-[140px] rounded-xl relative mb-2.5 overflow-hidden bg-slate-100 border border-[#E2E8F0]">
              <img
                src={sampleFieldPhoto}
                alt="Contoh foto bukti lapangan saluran drainase"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F2A43]/75 via-transparent to-black/15 pointer-events-none" />
              <span className="absolute top-2 right-2 inline-flex items-center gap-1 text-[10px] font-semibold text-white bg-black/45 backdrop-blur-xs px-2 py-0.5 rounded-full">
                <Camera className="w-2.5 h-2.5" />
                Bukti Foto
              </span>
              <span className="absolute left-2 bottom-2 inline-flex items-center gap-1 text-[11px] font-bold text-white bg-[#0F2A43]/85 backdrop-blur-xs px-2.5 py-1 rounded-full">
                <MapPin className="w-3 h-3 text-[#7CC4F2]" />
                -7.1167, 112.4167
              </span>
            </div>
            <div className="text-[13px] leading-[1.5] text-[#5F7488] bg-[#F5F7FB] rounded-[10px] px-3 py-2.5">
              Saluran drainase belum selesai, pengerjaan terhenti sekitar dua minggu.
            </div>
          </div>
        );
      case 3:
      default:
        return (
          <div className="w-full max-w-[340px] bg-white border border-[#DDE6EE] rounded-[18px] p-4 shadow-[0_18px_30px_-20px_rgba(15,42,67,0.35)]">
            <ul className="space-y-3.5 text-[13px]">
              <li className="relative pl-7 font-semibold text-[#0F2A43]">
                <span className="absolute left-[5px] top-[18px] -bottom-3 w-[2px] bg-[#DDE6EE]" />
                <span className="absolute left-0 top-[3px] w-3 h-3 rounded-full bg-[#16976B]" />
                Laporan diterima
                <small className="block text-[#5F7488] font-medium mt-0.5 text-xs">Hari ini, 09.12</small>
              </li>
              <li className="relative pl-7 font-semibold text-[#0F2A43]">
                <span className="absolute left-[5px] top-[18px] -bottom-3 w-[2px] bg-[#DDE6EE]" />
                <span className="absolute left-0 top-[3px] w-3 h-3 rounded-full bg-[#16976B]" />
                Ditinjau dinas teknis
                <small className="block text-[#5F7488] font-medium mt-0.5 text-xs">Hari ini, 13.40</small>
              </li>
              <li className="relative pl-7 font-semibold text-[#0F2A43]">
                <span className="absolute left-0 top-[3px] w-3 h-3 rounded-full bg-[#EA7D1E] shadow-[0_0_0_4px_rgba(234,125,30,0.2)]" />
                Klarifikasi resmi diterbitkan
                <small className="block text-[#5F7488] font-medium mt-0.5 text-xs">Sedang diproses</small>
              </li>
            </ul>

            <div className="flex items-center justify-between text-[13px] mt-4 pt-3 border-t border-[#F1F5F9]">
              <span className="text-[#5F7488]">Realisasi fisik</span>
              <b className="text-[#0F2A43] tabular-nums">65%</b>
            </div>
            <div className="h-2 rounded-full bg-[#DDE6EE] mt-2 overflow-hidden">
              <div className="h-full w-[65%] rounded-full bg-[#2A7AB5]" />
            </div>
          </div>
        );
    }
  };

  return (
    <section id="how-it-works" className="w-full bg-[#F5F7FA] border-t border-b border-[#DCE0E6] py-14 sm:py-16 px-6 sm:px-8">
      <div className="max-w-[1180px] mx-auto">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-9">
          <div className="max-w-[620px]">
            <h2 className="font-heading text-2xl sm:text-[32px] font-extrabold text-[#184C78] tracking-[-0.5px] leading-[1.2] mb-2">
              Alur Partisipasi dan Pengawasan Proyek
            </h2>
            <p className="text-sm sm:text-[15.5px] text-[#5F7488] leading-[1.6] max-w-[56ch]">
              Mulai memantau proyek, memeriksa serapan anggaran, dan menyampaikan laporan kendala fisik secara terstruktur.
            </p>
          </div>

          {onExploreClick && (
            <button
              type="button"
              onClick={onExploreClick}
              className="px-4 py-2 bg-[#184C78] hover:bg-[#12395b] text-white font-bold text-xs rounded-xl transition-colors shadow-xs shrink-0 cursor-pointer self-start md:self-end"
            >
              Buka Peta Proyek
            </button>
          )}
        </div>

        {/* 4-Step Interactive Stepper Bar */}
        <div className="relative grid grid-cols-4 gap-2 mb-6">
          {/* Background Track */}
          <div className="absolute top-[20px] sm:top-[23px] left-[12.5%] right-[12.5%] h-[4px] rounded-full bg-[#DDE6EE]" />
          {/* Active Progress Track */}
          <div
            className="absolute top-[20px] sm:top-[23px] left-[12.5%] h-[4px] rounded-full bg-[#2A7AB5] transition-all duration-300"
            style={{ width: `${activeStep * 25}%` }}
          />

          {resolvedSteps.map((step, idx) => {
            const isCurrent = idx === activeStep;
            const isPast = idx < activeStep;
            return (
              <button
                key={step.num}
                type="button"
                onClick={() => setActiveStep(idx)}
                aria-current={isCurrent ? 'step' : undefined}
                className="relative z-10 flex flex-col items-center gap-2.5 px-1 text-center cursor-pointer group focus:outline-none"
              >
                <span
                  className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full border-[3px] grid place-items-center font-extrabold text-sm sm:text-base transition-all duration-200 ${
                    isCurrent
                      ? 'bg-[#184C78] border-[#184C78] text-white shadow-[0_0_0_6px_#E9F2FA]'
                      : isPast
                      ? 'bg-[#2A7AB5] border-[#2A7AB5] text-white'
                      : 'bg-white border-[#DDE6EE] text-[#5F7488] group-hover:border-[#2A7AB5]/50'
                  }`}
                >
                  {step.num}
                </span>
                <span
                  className={`text-[11px] sm:text-[13.5px] font-bold leading-snug max-w-[16ch] transition-colors ${
                    isCurrent || isPast ? 'text-[#0F2A43]' : 'text-[#5F7488]'
                  }`}
                >
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Interactive Split Panel */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1.05fr] bg-white border border-[#DDE6EE] rounded-[24px] overflow-hidden shadow-[0_20px_40px_-28px_rgba(15,42,67,0.3)]">
          {/* Left Side: Description + Prev/Next Controls */}
          <div className="p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
            <div>
              <h3 className="font-heading text-xl sm:text-[24px] font-extrabold text-[#0F2A43] leading-[1.2] tracking-[-0.015em] mb-2.5">
                {currentStep.title}
              </h3>
              <p className="text-sm sm:text-[15px] text-[#5F7488] leading-[1.7] max-w-[44ch]">
                {currentStep.desc}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="text-xs sm:text-[13px] font-semibold text-[#5F7488]">
                Tahap {activeStep + 1} dari {CIVIC_STEPS.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeStep === 0}
                  onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
                  className="px-4 py-2 rounded-xl border border-[#DDE6EE] bg-white text-[#0F2A43] text-xs sm:text-sm font-bold transition-colors hover:bg-[#F5F7FA] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveStep((prev) => (prev === CIVIC_STEPS.length - 1 ? 0 : prev + 1))
                  }
                  className="px-4 py-2 rounded-xl border border-[#184C78] bg-[#184C78] hover:bg-[#12395b] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  {activeStep === CIVIC_STEPS.length - 1 ? 'Mulai dari awal' : 'Lanjut'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Side: Interactive Visual Preview */}
          <div
            className="p-6 sm:p-8 flex items-center justify-center min-h-[280px] sm:min-h-[320px]"
            style={{ background: 'linear-gradient(160deg, #E9F2FA, #FFFFFF 140%)' }}
            aria-hidden="true"
          >
            {renderStepVisual(activeStep)}
          </div>
        </div>
      </div>
    </section>
  );
};
