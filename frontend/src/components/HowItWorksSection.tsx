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
          <div className="w-full max-w-[340px] bg-white border border-[rgba(11,18,32,0.08)] rounded-[20px] p-4">
            <div className="flex items-center gap-2 border border-[rgba(11,18,32,0.08)] rounded-xl px-3 py-2.5 text-[13px] font-medium text-[#0B1220] mb-3">
              <Search className="w-4 h-4 text-[#184C78] shrink-0" />
              <span>Kec. Lamongan (Kota)</span>
            </div>
            <div className="divide-y divide-[rgba(11,18,32,0.08)]">
              <div className="flex items-center gap-2.5 py-2.5 text-[13px] font-medium text-[#0B1220]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#184C78] shrink-0" />
                <span className="truncate">Renovasi Alun-Alun</span>
                <span className="ml-auto text-[#525C6D] font-medium tabular-nums">65%</span>
              </div>
              <div className="flex items-center gap-2.5 py-2.5 text-[13px] font-medium text-[#0B1220]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#8A5300] shrink-0" />
                <span className="truncate">Jalur Pedestrian Pusat Kota</span>
                <span className="ml-auto text-[#525C6D] font-medium tabular-nums">22%</span>
              </div>
              <div className="flex items-center gap-2.5 pt-2.5 pb-1 text-[13px] font-medium text-[#0B1220]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#176B39] shrink-0" />
                <span className="truncate">Taman Bermain Ramah Anak</span>
                <span className="ml-auto text-[#525C6D] font-medium">Selesai</span>
              </div>
            </div>
          </div>
        );
      case 1:
        return (
          <div className="w-full max-w-[340px] bg-white border border-[rgba(11,18,32,0.08)] rounded-[20px] p-4">
            <div className="divide-y divide-[rgba(11,18,32,0.08)] text-[13px]">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[#525C6D]">Nilai kontrak APBD</span>
                <b className="text-[#0B1220] text-right font-semibold tabular-nums">Rp 4,2 miliar</b>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[#525C6D]">Target selesai</span>
                <b className="text-[#0B1220] text-right font-semibold">{formatMonthYearJakarta(offsetJakartaDateISO(45))}</b>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-[#525C6D]">Volume fisik</span>
                <b className="text-[#0B1220] text-right font-semibold tabular-nums">1.200 m&sup2;</b>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2.5 pb-0.5">
                <span className="text-[#525C6D]">Penanggung jawab</span>
                <b className="text-[#0B1220] text-right font-semibold">Dinas PU</b>
              </div>
            </div>
          </div>
        );
      case 2:
        return (
          <div className="w-full max-w-[340px] bg-white border border-[rgba(11,18,32,0.08)] rounded-[20px] p-4">
            <div className="h-[140px] rounded-xl relative mb-2.5 overflow-hidden bg-[#EEF2F8] border border-[rgba(11,18,32,0.08)]">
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
              <span className="absolute left-2 bottom-2 inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-[#0B1220]/85 backdrop-blur-xs px-2.5 py-1 rounded-full tabular-nums">
                <MapPin className="w-3 h-3 text-[#EBF4FB]" />
                -7.1167, 112.4167
              </span>
            </div>
            <div className="text-[13px] leading-[1.5] text-[#525C6D] bg-[#EEF2F8] rounded-xl px-3 py-2.5">
              Saluran drainase belum selesai, pengerjaan terhenti sekitar dua minggu.
            </div>
          </div>
        );
      case 3:
      default:
        return (
          <div className="w-full max-w-[340px] bg-white border border-[rgba(11,18,32,0.08)] rounded-[20px] p-4">
            <ul className="space-y-3.5 text-[13px]">
              <li className="relative pl-7 font-medium text-[#0B1220]">
                <span className="absolute left-[5px] top-[18px] -bottom-3 w-[2px] bg-[#EEF2F8]" />
                <span className="absolute left-0 top-[3px] w-3 h-3 rounded-full bg-[#176B39]" />
                Laporan diterima
                <small className="block text-[#525C6D] font-normal mt-0.5 text-xs">Hari ini, 09.12</small>
              </li>
              <li className="relative pl-7 font-medium text-[#0B1220]">
                <span className="absolute left-[5px] top-[18px] -bottom-3 w-[2px] bg-[#EEF2F8]" />
                <span className="absolute left-0 top-[3px] w-3 h-3 rounded-full bg-[#176B39]" />
                Ditinjau dinas teknis
                <small className="block text-[#525C6D] font-normal mt-0.5 text-xs">Hari ini, 13.40</small>
              </li>
              <li className="relative pl-7 font-medium text-[#0B1220]">
                <span className="absolute left-0 top-[3px] w-3 h-3 rounded-full bg-[#184C78] ring-4 ring-[#EBF4FB]" />
                Klarifikasi resmi diterbitkan
                <small className="block text-[#525C6D] font-normal mt-0.5 text-xs">Sedang diproses</small>
              </li>
            </ul>

            <div className="flex items-center justify-between text-[13px] mt-4 pt-3 border-t border-[rgba(11,18,32,0.08)]">
              <span className="text-[#525C6D]">Realisasi fisik</span>
              <b className="text-[#0B1220] tabular-nums">65%</b>
            </div>
            <div className="h-2 rounded-full bg-[#EEF2F8] mt-2 overflow-hidden">
              <div className="h-full w-[65%] rounded-full bg-[#184C78]" />
            </div>
          </div>
        );
    }
  };

  return (
    <section id="how-it-works" className="w-full bg-[#EEF2F8] border-t border-b border-[rgba(11,18,32,0.08)] py-14 sm:py-16 px-6 sm:px-8">
      <div className="max-w-[1180px] mx-auto">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-9">
          <div className="max-w-[620px]">
            <h2 className="font-heading text-2xl sm:text-[32px] font-extrabold text-[#0B1220] tracking-[-0.02em] leading-[1.2] mb-2">
              Alur Partisipasi dan Pengawasan Proyek
            </h2>
            <p className="text-sm sm:text-[15.5px] text-[#525C6D] leading-[1.6] max-w-[56ch]">
              Mulai memantau proyek, memeriksa serapan anggaran, dan menyampaikan laporan kendala fisik secara terstruktur.
            </p>
          </div>

          {onExploreClick && (
            <button
              type="button"
              onClick={onExploreClick}
              className="px-5 py-2.5 bg-[#184C78] hover:bg-[#12395b] text-white font-semibold text-xs rounded-full transition-colors shrink-0 cursor-pointer self-start md:self-end"
            >
              Buka Peta Proyek
            </button>
          )}
        </div>

        {/* 4-Step Interactive Stepper Bar */}
        <div className="relative grid grid-cols-4 gap-2 mb-6">
          {/* Background Track */}
          <div className="absolute top-[20px] sm:top-[23px] left-[12.5%] right-[12.5%] h-[3px] rounded-full bg-[rgba(11,18,32,0.12)]" />
          {/* Active Progress Track */}
          <div
            className="absolute top-[20px] sm:top-[23px] left-[12.5%] h-[3px] rounded-full bg-[#184C78] transition-all duration-300"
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
                  className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 grid place-items-center font-semibold text-sm sm:text-base transition-colors duration-200 tabular-nums ${
                    isCurrent
                      ? 'bg-[#184C78] border-[#184C78] text-white ring-4 ring-[#EBF4FB]'
                      : isPast
                      ? 'bg-[#184C78] border-[#184C78] text-white'
                      : 'bg-white border-[rgba(11,18,32,0.16)] text-[#525C6D] group-hover:border-[#184C78]/50'
                  }`}
                >
                  {step.num}
                </span>
                <span
                  className={`text-[10px] sm:text-[13.5px] font-medium leading-snug max-w-[16ch] wrap-break-word transition-colors ${
                    isCurrent || isPast ? 'text-[#0B1220]' : 'text-[#525C6D]'
                  }`}
                >
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Interactive Split Panel */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1.05fr] bg-white border border-[rgba(11,18,32,0.08)] rounded-[24px] overflow-hidden">
          {/* Left Side: Description + Prev/Next Controls */}
          <div className="p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
            <div>
              <h3 className="font-heading text-xl sm:text-[24px] font-extrabold text-[#0B1220] leading-[1.2] tracking-[-0.015em] mb-2.5">
                {currentStep.title}
              </h3>
              <p className="text-sm sm:text-[15px] text-[#525C6D] leading-[1.7] max-w-[44ch]">
                {currentStep.desc}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="text-xs sm:text-[13px] font-medium text-[#525C6D] tabular-nums">
                Tahap {activeStep + 1} dari {CIVIC_STEPS.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeStep === 0}
                  onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
                  className="px-4 py-2 rounded-full border border-[rgba(11,18,32,0.12)] bg-white text-[#0B1220] text-xs sm:text-sm font-medium transition-colors hover:bg-[#EEF2F8] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveStep((prev) => (prev === CIVIC_STEPS.length - 1 ? 0 : prev + 1))
                  }
                  className="px-5 py-2 rounded-full border border-[#184C78] bg-[#184C78] hover:bg-[#12395b] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  {activeStep === CIVIC_STEPS.length - 1 ? 'Mulai dari awal' : 'Lanjut'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Side: Interactive Visual Preview */}
          <div
            className="p-6 sm:p-8 flex items-center justify-center min-h-[280px] sm:min-h-[320px] bg-[#FCFCFE] border-t md:border-t-0 md:border-l border-[rgba(11,18,32,0.08)]"
            aria-hidden="true"
          >
            {renderStepVisual(activeStep)}
          </div>
        </div>
      </div>
    </section>
  );
};
