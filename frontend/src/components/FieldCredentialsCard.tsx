import React, { useState } from 'react';

interface FieldCredentialsCardProps {
  kodeProyek: string;
  pinMandor: string;
  onCopy: (text: string, label: string) => void;
}

export const FieldCredentialsCard: React.FC<FieldCredentialsCardProps> = ({
  kodeProyek,
  pinMandor,
  onCopy,
}) => {
  const [showPin, setShowPin] = useState(false);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div>
        <h4 className="font-heading text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
          Kredensial akses lapangan
        </h4>
        <p className="text-xs text-slate-500 mt-0.5">
          Khusus aparatur. Jangan dibagikan ke publik.
        </p>
      </div>

      <div className="divide-y divide-slate-100 border-t border-slate-100">
        {/* Kode proyek */}
        <div className="py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">Kode proyek</div>
            <div className="font-mono font-extrabold text-sm sm:text-base tracking-wider text-slate-900 mt-0.5 truncate">
              {kodeProyek}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCopy(kodeProyek, `Kode Proyek ${kodeProyek}`)}
            title="Salin Kode Proyek"
            className="min-h-[38px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 transition-colors cursor-pointer shrink-0"
          >
            Salin
          </button>
        </div>

        {/* PIN mandor */}
        <div className="pt-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">PIN mandor</div>
            <div className="font-mono font-extrabold text-sm sm:text-base tracking-wider text-slate-900 mt-0.5 truncate">
              {showPin ? pinMandor : '••••••••'}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {showPin ? 'Tutup' : 'Lihat'}
            </button>
            <button
              type="button"
              onClick={() => onCopy(pinMandor, `Password PJ ${pinMandor}`)}
              title="Salin Password Akses Lapangan"
              className="min-h-[38px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 transition-colors cursor-pointer shrink-0"
            >
              Salin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
