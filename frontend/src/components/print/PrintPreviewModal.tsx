import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';

interface PrintPreviewModalProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Modal pratinjau dokumen cetak. Tombol "Cetak / Simpan PDF" memanggil
 * window.print(); CSS @media print di index.css hanya menampilkan #print-document.
 */
export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  title,
  onClose,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('has-print-modal');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('has-print-modal');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sepIdx = title.indexOf('—') !== -1 ? title.indexOf('—') : title.indexOf(' - ');
  const eyebrow = sepIdx !== -1 ? title.slice(0, sepIdx).trim() : 'Pratinjau dokumen';
  const mainTitle =
    sepIdx !== -1
      ? title.slice(sepIdx + (title[sepIdx] === '—' ? 1 : 3)).trim()
      : title;

  return createPortal(
    <div
      className="print-modal-root print-modal-backdrop fixed inset-0 z-[9999] overflow-y-auto bg-slate-900/60 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="mx-auto max-w-[210mm]">
        <div className="no-print print-toolbar sticky top-0 z-10 mb-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 sm:px-5 sm:py-3 shadow-lg">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">
              {eyebrow}
            </div>
            <div className="text-sm font-extrabold text-slate-900 leading-snug truncate mt-0.5">
              {mainTitle}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0E3A5D] hover:bg-[#0B2C47] px-4 min-h-[40px] text-xs font-bold text-white transition-colors whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak / simpan PDF</span>
            </button>
            <span aria-hidden="true" className="h-5 w-px bg-slate-200" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              title="Tutup"
              className="inline-flex cursor-pointer items-center justify-center rounded-lg min-w-[36px] min-h-[36px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          id="print-document"
          className="print-document mx-auto rounded-xl bg-white px-4 py-5 text-slate-900 shadow-2xl sm:p-10"
          style={{ maxWidth: '210mm', minHeight: '297mm' }}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};
