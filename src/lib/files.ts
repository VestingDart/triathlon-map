// GPX parse/export, iCalendar export, downloads and clipboard.

import type { LngLatEle } from '@/types';

export interface ParsedGpx {
  name: string;
  coords: LngLatEle[];
  waypoints: { name: string; lon: number; lat: number }[];
}

export function parseGpx(xml: string): ParsedGpx {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Die Datei ist kein gültiges GPX/XML.');
  const pick = (el: Element, tag: string) => el.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';
  const toCoord = (pt: Element): LngLatEle | null => {
    const lat = Number(pt.getAttribute('lat'));
    const lon = Number(pt.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const eleTxt = pt.getElementsByTagName('ele')[0]?.textContent;
    const ele = eleTxt != null && eleTxt !== '' ? Number(eleTxt) : undefined;
    return [lon, lat, Number.isFinite(ele as number) ? ele : undefined];
  };
  let pts = Array.from(doc.getElementsByTagName('trkpt'));
  if (!pts.length) pts = Array.from(doc.getElementsByTagName('rtept'));
  const coords = pts.map(toCoord).filter((c): c is LngLatEle => c !== null);
  const wpts = Array.from(doc.getElementsByTagName('wpt'))
    .map((w) => ({ name: pick(w, 'name') || 'Wegpunkt', lat: Number(w.getAttribute('lat')), lon: Number(w.getAttribute('lon')) }))
    .filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lon));
  const trk = doc.getElementsByTagName('trk')[0] ?? doc.getElementsByTagName('rte')[0];
  const name = (trk && pick(trk, 'name')) || pick(doc.documentElement, 'name') || 'Importierte Strecke';
  if (coords.length < 2) throw new Error('Keine Trackpunkte in der GPX-Datei gefunden.');
  return { name, coords, waypoints: wpts };
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

export function toGpx(name: string, coords: LngLatEle[], sport = 'cycling'): string {
  const pts = coords
    .map(
      (c) =>
        `      <trkpt lat="${c[1].toFixed(6)}" lon="${c[0].toFixed(6)}">${c[2] != null ? `<ele>${(c[2] as number).toFixed(1)}</ele>` : ''}</trkpt>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="TriAtlas" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(name)}</name><time>${new Date().toISOString()}</time></metadata>
  <trk>
    <name>${esc(name)}</name>
    <type>${esc(sport)}</type>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>
`;
}

export interface IcsEvent {
  uid: string;
  date: Date; // all-day
  title: string;
  location?: string;
  description?: string;
  url?: string;
}

const icsDate = (d: Date) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

export function toIcs(events: IcsEvent[], calName = 'TriAtlas Saison'): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TriAtlas//Saisonplaner//DE',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${icsEsc(calName)}`,
  ];
  for (const e of events) {
    const next = new Date(e.date);
    next.setDate(next.getDate() + 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}@triatlas`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(e.date)}`,
      `DTEND;VALUE=DATE:${icsDate(next)}`,
      `SUMMARY:${icsEsc(e.title)}`,
    );
    if (e.location) lines.push(`LOCATION:${icsEsc(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${icsEsc(e.description)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push('BEGIN:VALARM', 'TRIGGER:-P7D', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(e.title)} in einer Woche`, 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Trigger a file download. Returns false if the browser/frame refuses. */
export function downloadText(filename: string, text: string, mime = 'text/plain'): boolean {
  try {
    const blob = new Blob([text], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error ?? new Error('Datei konnte nicht gelesen werden'));
    r.readAsText(file);
  });
}
