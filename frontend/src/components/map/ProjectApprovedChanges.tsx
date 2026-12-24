import React, { useEffect, useState } from 'react';
import { Calendar, Banknote } from 'lucide-react';
import { apiService } from '../../services/api';
import type { ApbdRiwayatPublikItem, RevisiJadwalPublikItem } from '../../types';

interface ProjectApprovedChangesProps {
  projectId: number;
}

const formatRupiah = (val: string | number | null | undefined): string => {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
};

const formatDateId = (iso?: string | null): string => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

export const ProjectApprovedChanges: React.FC<ProjectApprovedChangesProps> = ({ projectId }) => {
  const [revisi, setRevisi] = useState<RevisiJadwalPublikItem[]>([]);
  const [apbd, setApbd] = useState<ApbdRiwayatPublikItem[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      typeof apiService.getRevisiJadwalPublic === 'function'
        ? apiService.getRevisiJadwalPublic(projectId)
        : Promise.resolve([]),
      typeof apiService.getApbdPublicHistory === 'function'
        ? apiService.getApbdPublicHistory(projectId)
        : Promise.resolve([]),
    ]).then(([r, a]) => {
      if (!active) return;
      setRevisi(r);
      setApbd(a);
    });
    return () => {
      active = false;
    };
  }, [projectId]);

  if (revisi.length === 0 && apbd.length === 0) return null;

  return (
    <div className="space-y-3 mt-4 pt-4 border-t border-slate-200">
      {revisi.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-[#0F2A47] inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#1A4B76]" />
            Riwayat Revisi Jadwal (Disetujui)
          </h4>
          {revisi.map((item) => (
            <div
              key={`pub-rev-${item.id}`}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs space-y-0.5"
            >
              <p className="font-semibold text-[#0F2A47]">{item.ringkasan}</p>
              <p className="text-slate-600">Alasan: {item.alasan}</p>
            </div>
          ))}
        </div>
      )}

      {apbd.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-[#0F2A47] inline-flex items-center gap-1.5">
            <Banknote className="w-3.5 h-3.5 text-[#1A4B76]" />
            Riwayat Perubahan Anggaran (Disetujui)
          </h4>
          {apbd.map((item) => (
            <div
              key={`pub-apbd-${item.id}`}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-slate-500">
                <span>{item.instansi}</span>
                <span>{formatDateId(item.diputuskan_at)}</span>
              </div>
              {Object.entries(item.perubahan_json || {}).map(([k, d]) => (
                <p key={k} className="text-slate-800">
                  <span className="font-semibold capitalize">{k.replace(/_/g, ' ')}:</span>{' '}
                  <span className="line-through text-slate-500">
                    {k === 'anggaran' ? formatRupiah(d.lama) : String(d.lama ?? '-')}
                  </span>{' '}
                  →{' '}
                  <span className="font-semibold text-[#1A4B76]">
                    {k === 'anggaran' ? formatRupiah(d.baru) : String(d.baru ?? '-')}
                  </span>
                </p>
              ))}
              <p className="text-slate-600">Alasan: {item.alasan}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
