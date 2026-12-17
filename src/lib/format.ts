// Formatting helpers – everything in German locale.

const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtNum(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return '–';
  // a small negative value that rounds to zero would otherwise print as "-0"
  if (Math.round(Math.abs(n) * 10 ** digits) === 0) n = 0;
  if (digits === 0) return nf0.format(n);
  if (digits === 1) return nf1.format(n);
  if (digits === 2) return nf2.format(n);
  return new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

/** Smart km formatting: 0,75 km · 12,4 km · 180 km */
export function fmtKm(km: number, forceDigits?: number): string {
  if (!Number.isFinite(km)) return '–';
  const d = forceDigits ?? (km < 10 ? (km < 1 ? 2 : 1) : km < 100 ? 1 : 0);
  return `${fmtNum(km, d)} km`;
}

export function fmtDistance(km: number): string {
  if (km < 1) return `${fmtNum(km * 1000)} m`;
  return fmtKm(km);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Seconds → h:mm:ss (or m:ss when below an hour unless forceHours) */
export function fmtDuration(totalSec: number, opts: { forceHours?: boolean; noSeconds?: boolean } = {}): string {
  if (!Number.isFinite(totalSec)) return '–';
  const neg = totalSec < 0;
  let s = Math.round(Math.abs(totalSec));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  let out: string;
  if (opts.noSeconds) out = `${h}:${pad(m)}`;
  else if (h > 0 || opts.forceHours) out = `${h}:${pad(m)}:${pad(sec)}`;
  else out = `${m}:${pad(sec)}`;
  return neg ? `−${out}` : out;
}

/** Human readable: 9 h 42 min · 58 min · 45 s */
export function fmtDurationWords(totalSec: number): string {
  if (!Number.isFinite(totalSec)) return '–';
  const s = Math.round(totalSec);
  const h = Math.floor(s / 3600);
  const m = Math.round((s - h * 3600) / 60);
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}

/** pace (sec per km) → "4:35" */
export function fmtPace(secPerUnit: number): string {
  if (!Number.isFinite(secPerUnit) || secPerUnit <= 0) return '–';
  const s = Math.round(secPerUnit);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

export function fmtSpeed(kmh: number, digits = 1): string {
  return `${fmtNum(kmh, digits)} km/h`;
}

/**
 * Parse user time input. Accepts "1:23:45", "83:20", "45", "1h20", "1.5" (hours if > 24? no → minutes),
 * returns seconds or NaN.
 */
export function parseDuration(input: string, defaultUnit: 'min' | 'sec' | 'hour' = 'min'): number {
  const str = input.trim().toLowerCase().replace(',', '.');
  if (!str) return NaN;
  const hm = str.match(/^(\d+)\s*h\s*(\d+)?\s*(?:m(?:in)?)?$/);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2] ?? 0) * 60;
  if (str.includes(':')) {
    const parts = str.split(':').map((p) => Number(p));
    if (parts.some((p) => !Number.isFinite(p) || p < 0)) return NaN;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return NaN;
  }
  const n = Number(str);
  if (!Number.isFinite(n) || n < 0) return NaN;
  if (defaultUnit === 'sec') return n;
  if (defaultUnit === 'hour') return n * 3600;
  return n * 60;
}

export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const dfLong = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const dfMed = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
const dfShort = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dfDayMonth = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });

export function fmtDate(d: Date, style: 'long' | 'medium' | 'short' | 'daymonth' = 'medium'): string {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '–';
  switch (style) {
    case 'long':
      return dfLong.format(d);
    case 'short':
      return dfShort.format(d);
    case 'daymonth':
      return dfDayMonth.format(d);
    default:
      return dfMed.format(d);
  }
}

export function fmtTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "07:30" → seconds since midnight */
export function parseClock(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 7) * 3600 + (Number.isFinite(m) ? m : 0) * 60;
}

/** seconds since midnight (may exceed one day) → "HH:MM" */
export function fmtClock(sec: number): string {
  const s = ((Math.round(sec) % 86400) + 86400) % 86400;
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}`;
}

export function plural(n: number, one: string, many: string): string {
  return `${fmtNum(n)} ${n === 1 ? one : many}`;
}

export const COUNTRY_NAMES: Record<string, string> = {
  DE: 'Deutschland',
  AT: 'Österreich',
  CH: 'Schweiz',
  IT: 'Italien',
  FR: 'Frankreich',
  ES: 'Spanien',
  PT: 'Portugal',
  NL: 'Niederlande',
  BE: 'Belgien',
  LU: 'Luxemburg',
  DK: 'Dänemark',
  SE: 'Schweden',
  NO: 'Norwegen',
  FI: 'Finnland',
  EE: 'Estland',
  PL: 'Polen',
  CZ: 'Tschechien',
  GB: 'Großbritannien',
  IE: 'Irland',
  US: 'USA',
  CA: 'Kanada',
  MX: 'Mexiko',
  BR: 'Brasilien',
  ZA: 'Südafrika',
  AU: 'Australien',
  NZ: 'Neuseeland',
  AE: 'VAE',
  BH: 'Bahrain',
  TH: 'Thailand',
  MY: 'Malaysia',
  JP: 'Japan',
  SI: 'Slowenien',
  HR: 'Kroatien',
  GR: 'Griechenland',
  TR: 'Türkei',
  HU: 'Ungarn',
  SK: 'Slowakei',
  IS: 'Island',
};

export function countryName(code: string): string {
  return COUNTRY_NAMES[code] ?? code;
}

/** Emoji-free flag substitute: regional indicator letters rendered via font fallback */
export function flag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}
export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Normalised string for search */
export function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
}
