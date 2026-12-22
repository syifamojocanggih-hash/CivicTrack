export function formatRupiah(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function formatPercent(value?: number | null, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return `${Number(value).toFixed(digits).replace('.', ',')}%`;
}

export function formatSignedNumber(value?: number | null, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  const num = Number(value);
  const prefix = num > 0 ? '+' : '';
  return `${prefix}${num.toFixed(digits).replace('.', ',')}`;
}

export function formatHari(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return `${Number(value)} hari`;
}
