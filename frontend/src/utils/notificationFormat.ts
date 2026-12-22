export interface ParsedNotifProgress {
  percent: number;
  deltaText?: string;
}

/**
 * Mengekstrak persentase progres dan selisih (mis. "dari 61% ke 65%" -> 65%, "naik 4%")
 * dari teks pesan notifikasi agar bisa ditampilkan sebagai progress bar bersih.
 */
export function parseNotifProgress(text?: string | null): ParsedNotifProgress | null {
  if (!text) return null;

  // Pola "dari 61% ke 65%" atau "61% -> 65%"
  const rangeMatch = text.match(/(\d{1,3})\s*%\s*(?:ke|menjadi|->|→)\s*(\d{1,3})\s*%/i);
  if (rangeMatch) {
    const from = Math.min(100, Math.max(0, Number(rangeMatch[1])));
    const to = Math.min(100, Math.max(0, Number(rangeMatch[2])));
    const diff = to - from;
    return {
      percent: to,
      deltaText: diff > 0 ? `naik ${diff}%` : diff < 0 ? `turun ${Math.abs(diff)}%` : undefined,
    };
  }

  // Pola tunggal "65%" disertai opsional "naik 4%" / "+4%"
  const singleMatch = text.match(/(\d{1,3})\s*%/);
  if (!singleMatch) return null;
  const percent = Math.min(100, Math.max(0, Number(singleMatch[1])));
  const deltaMatch = text.match(/\b(naik|turun)\s+(\d{1,3})\s*%/i);
  const plusMatch = text.match(/\+\s*(\d{1,3})\s*%/);

  let deltaText: string | undefined;
  if (deltaMatch) {
    deltaText = `${deltaMatch[1].toLowerCase()} ${deltaMatch[2]}%`;
  } else if (plusMatch) {
    deltaText = `naik ${plusMatch[1]}%`;
  }

  return { percent, deltaText };
}
