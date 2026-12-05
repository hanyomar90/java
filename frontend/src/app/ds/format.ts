/** Money, rate and time formatting shared by every design-system component. Pure functions, easy to test. */

/** ISO 4217 minor units for currencies that differ from 2. */
const MINOR_UNITS: Record<string, number> = { JPY: 0, KRW: 0, XOF: 0, XAF: 0, RWF: 0, UGX: 0, KWD: 3, BHD: 3, OMR: 3, JOD: 3, TND: 3, LYD: 3, IQD: 3 };

export function minorUnits(ccy: string | null | undefined): number {
  return ccy ? (MINOR_UNITS[ccy.toUpperCase()] ?? 2) : 2;
}

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

/** Turns Arabic-Indic and Persian digits into 0-9, and the Arabic decimal and thousands marks into . and , */
export function toLatinDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

export function toArabicDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => ARABIC_INDIC[+d]);
}

/** Groups thousands with commas and fixes the decimals: 250000 -> "250,000.00". Western digits by default. */
export function formatNumber(value: number, decimals: number): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, frac] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (value < 0 ? '-' : '') + grouped + (frac ? '.' + frac : '');
}

/** "USD 250,000.00": currency code in front, thousands separators, the currency's decimals. */
export function formatAmount(amount: number | null | undefined, ccy: string, digits: 'latn' | 'arab' = 'latn'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '';
  const text = `${ccy} ${formatNumber(amount, minorUnits(ccy))}`;
  return digits === 'arab' ? toArabicDigits(text) : text;
}

/** Rates always have 4 decimals. */
export function formatRate(rate: number | null | undefined, decimals = 4): string {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return '';
  return formatNumber(rate, decimals);
}

/**
 * Reads what a person typed into an amount field. Accepts "250000", "250,000.5", "٢٥٠٬٠٠٠" and "1.5k"/"2m" shortcuts.
 * Returns null for empty or unreadable text. Rounds to the currency's decimals.
 */
export function parseAmount(text: string | null | undefined, ccy?: string): number | null {
  if (text === null || text === undefined) return null;
  let s = toLatinDigits(String(text)).trim().replace(/\s/g, '').replace(/,/g, '');
  if (!s) return null;
  let factor = 1;
  const suffix = s.slice(-1).toLowerCase();
  if (suffix === 'k' || suffix === 'm') {
    factor = suffix === 'k' ? 1_000 : 1_000_000;
    s = s.slice(0, -1);
  }
  if (!/^-?\d*\.?\d*$/.test(s) || s === '.' || s === '-' || s === '') return null;
  const n = Number(s) * factor;
  if (!Number.isFinite(n)) return null;
  const d = minorUnits(ccy);
  return Math.round(n * 10 ** d) / 10 ** d;
}

/** 125 -> "2:05"; negative counts as 0. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 14:32 in 24-hour time. */
export function formatTimeOfDay(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function toMillis(t: number | string | Date | null | undefined): number | null {
  if (t === null || t === undefined || t === '') return null;
  if (t instanceof Date) return t.getTime();
  if (typeof t === 'number') return t;
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? null : ms;
}
