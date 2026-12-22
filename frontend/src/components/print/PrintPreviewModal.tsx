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

  return createPortal(
    <div
      className="print-modal-root print-modal-backdrop fixed inset-0 z-[9999] overflow-y-auto bg-slate-900/60 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="mx-auto max-w-[210mm]">
        <div className="no-print print-toolbar sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg">
          <div className="text-sm font-bold text-[#184C78]">{title}</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#184C78] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#12395b]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        <div
          id="print-document"
          className="print-document mx-auto rounded-xl bg-white p-8 text-slate-900 shadow-2xl sm:p-10"
          style={{ maxWidth: '210mm', minHeight: '297mm' }}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};
