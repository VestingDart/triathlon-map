// Training zone calculators (well-known, published models – no AI involved)

export interface Zone {
  id: string;
  name: string;
  desc: string;
  lo: number; // lower bound in target unit (W, bpm, s/km, s/100m)
  hi: number; // upper bound
  color: string;
}

const ZC = ['#5b6b8c', '#38bdf8', '#34d399', '#facc15', '#fb923c', '#f43f5e', '#c026d3'];

/** Coggan power zones from FTP */
export function powerZones(ftp: number): Zone[] {
  const z = (p: number) => Math.round(ftp * p);
  return [
    { id: 'Z1', name: 'Aktive Erholung', desc: 'Lockeres Kurbeln, Regeneration', lo: 0, hi: z(0.55), color: ZC[0] },
    { id: 'Z2', name: 'Grundlage', desc: 'Lange Ausfahrten, Fettstoffwechsel', lo: z(0.56), hi: z(0.75), color: ZC[1] },
    { id: 'Z3', name: 'Tempo', desc: 'Langdistanz-Renntempo', lo: z(0.76), hi: z(0.9), color: ZC[2] },
    { id: 'Z4', name: 'Schwelle', desc: '70.3- bis OD-Renntempo, Sweet Spot', lo: z(0.91), hi: z(1.05), color: ZC[3] },
    { id: 'Z5', name: 'VO2max', desc: 'Intervalle 3–8 min', lo: z(1.06), hi: z(1.2), color: ZC[4] },
    { id: 'Z6', name: 'Anaerob', desc: 'Kurze, harte Intervalle 30 s–2 min', lo: z(1.21), hi: z(1.5), color: ZC[5] },
    { id: 'Z7', name: 'Neuromuskulär', desc: 'Sprints', lo: z(1.51), hi: z(2.5), color: ZC[6] },
  ];
}

/** Friel heart-rate zones from lactate threshold HR (run or bike) */
export function hrZonesLthr(lthr: number, sport: 'run' | 'bike'): Zone[] {
  const r = (p: number) => Math.round(lthr * p);
  const b = sport === 'run' ? [0.85, 0.9, 0.95, 1.0, 1.03, 1.06] : [0.81, 0.9, 0.94, 1.0, 1.03, 1.06];
  return [
    { id: 'Z1', name: 'Erholung', desc: 'Sehr locker', lo: r(0.6), hi: r(b[0]) - 1, color: ZC[0] },
    { id: 'Z2', name: 'Aerobe Grundlage', desc: 'Lange, ruhige Einheiten', lo: r(b[0]), hi: r(b[1]) - 1, color: ZC[1] },
    { id: 'Z3', name: 'Tempo', desc: 'Zügig, noch kontrolliert', lo: r(b[1]), hi: r(b[2]) - 1, color: ZC[2] },
    { id: 'Z4', name: 'Unter Schwelle', desc: 'Hart, aber nachhaltig', lo: r(b[2]), hi: r(b[3]) - 1, color: ZC[3] },
    { id: 'Z5a', name: 'Schwelle', desc: 'Um die Laktatschwelle', lo: r(b[3]), hi: r(b[4]) - 1, color: ZC[4] },
    { id: 'Z5b', name: 'Aerobe Kapazität', desc: 'VO2max-Intervalle', lo: r(b[4]), hi: r(b[5]) - 1, color: ZC[5] },
    { id: 'Z5c', name: 'Anaerob', desc: 'Kurz & maximal', lo: r(b[5]), hi: r(1.12), color: ZC[6] },
  ];
}

/** Simple 5-zone model from max HR */
export function hrZonesMax(maxHr: number): Zone[] {
  const r = (p: number) => Math.round(maxHr * p);
  return [
    { id: 'Z1', name: 'Regeneration', desc: '50–60 % HFmax', lo: r(0.5), hi: r(0.6), color: ZC[0] },
    { id: 'Z2', name: 'Grundlage', desc: '60–70 % HFmax', lo: r(0.6) + 1, hi: r(0.7), color: ZC[1] },
    { id: 'Z3', name: 'Aerob', desc: '70–80 % HFmax', lo: r(0.7) + 1, hi: r(0.8), color: ZC[2] },
    { id: 'Z4', name: 'Schwelle', desc: '80–90 % HFmax', lo: r(0.8) + 1, hi: r(0.9), color: ZC[3] },
    { id: 'Z5', name: 'Maximal', desc: '90–100 % HFmax', lo: r(0.9) + 1, hi: maxHr, color: ZC[5] },
  ];
}

/** Run pace zones from threshold pace (s/km). lo = faster bound, hi = slower bound */
export function runPaceZones(threshold: number): Zone[] {
  const p = (f: number) => Math.round(threshold * f);
  return [
    { id: 'Z1', name: 'Regeneration', desc: 'Auslaufen, sehr locker', lo: p(1.29), hi: p(1.45), color: ZC[0] },
    { id: 'Z2', name: 'Grundlage', desc: 'Lange Läufe, Plaudertempo', lo: p(1.14), hi: p(1.29), color: ZC[1] },
    { id: 'Z3', name: 'Tempo', desc: 'Marathon- bis HM-Tempo', lo: p(1.06), hi: p(1.13), color: ZC[2] },
    { id: 'Z4', name: 'Schwelle', desc: '10 km- bis HM-Tempo', lo: p(0.99), hi: p(1.05), color: ZC[3] },
    { id: 'Z5', name: 'VO2max', desc: '3–5 km-Tempo, Intervalle', lo: p(0.9), hi: p(0.98), color: ZC[5] },
  ];
}

/** Swim zones from CSS pace (s/100 m) */
export function swimZones(css: number): Zone[] {
  return [
    { id: 'Z1', name: 'Technik / Erholung', desc: 'Einschwimmen, Drills', lo: css + 15, hi: css + 30, color: ZC[0] },
    { id: 'Z2', name: 'Grundlage', desc: 'Lange Serien, Langdistanz-Tempo', lo: css + 8, hi: css + 14, color: ZC[1] },
    { id: 'Z3', name: 'Tempo', desc: 'Mitteldistanz-Tempo', lo: css + 3, hi: css + 7, color: ZC[2] },
    { id: 'Z4', name: 'CSS / Schwelle', desc: 'CSS-Serien 100–400 m', lo: css - 2, hi: css + 2, color: ZC[3] },
    { id: 'Z5', name: 'VO2 / Sprint', desc: 'Kurz & schnell', lo: css - 12, hi: css - 3, color: ZC[5] },
  ];
}

/** Critical Swim Speed from 400 m and 200 m test times (seconds) → s/100 m */
export function cssFromTests(t400: number, t200: number): number {
  if (!(t400 > t200) || t200 <= 0) return NaN;
  const speed = 200 / (t400 - t200); // m/s
  return 100 / speed;
}

/** Tanaka formula for estimated max HR */
export function estimatedMaxHr(age: number): number {
  return Math.round(208 - 0.7 * age);
}
