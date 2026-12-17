import {
  ArrowLeftRight,
  Award,
  CalendarCheck,
  Crown,
  Flag,
  Flame,
  Gem,
  Globe2,
  History,
  Layers,
  Medal,
  Mountain,
  MountainSnow,
  Repeat,
  Rocket,
  Timer,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { CAT_META } from '@/lib/predict';
import { parseLocalDate } from '@/lib/dates';
import { getRace } from '@/data/raceUtils';
import type { DistanceCat, Race, RaceResult } from '@/types';

// ---------------------------------------------------------------------------
//  Derived numbers for race results: distances, paces, bests, progress and
//  the achievement badges. Pure functions – the page only renders them.
// ---------------------------------------------------------------------------

export const CAT_ORDER: DistanceCat[] = ['sprint', 'olympic', 'middle', 'long', 'extreme'];

export interface Dist {
  swim: number;
  bike: number;
  run: number;
}

/** Distances of a result: the linked race's when it is that race's distance, else the standard */
export function distOf(r: RaceResult, race: Race | undefined = getRace(r.raceId)): Dist {
  if (race && race.cat === r.cat) return { swim: race.swim.km, bike: race.bike.km, run: race.run.km };
  const m = CAT_META[r.cat];
  return { swim: m.swim, bike: m.bike, run: m.run };
}

export interface Paces {
  /** seconds per 100 m */
  swim?: number;
  /** km/h */
  bike?: number;
  /** seconds per km */
  run?: number;
}

export function pacesOf(r: RaceResult, d: Dist = distOf(r)): Paces {
  return {
    swim: r.swim && d.swim > 0 ? r.swim / (d.swim * 10) : undefined,
    bike: r.bike && d.bike > 0 ? d.bike / (r.bike / 3600) : undefined,
    run: r.run && d.run > 0 ? r.run / d.run : undefined,
  };
}

export const transitionsOf = (r: RaceResult) => (r.t1 != null || r.t2 != null ? (r.t1 ?? 0) + (r.t2 ?? 0) : undefined);

export const byDateAsc = (a: RaceResult, b: RaceResult) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
export const byDateDesc = (a: RaceResult, b: RaceResult) => -byDateAsc(a, b);

export const yearOf = (r: RaceResult) => Number(r.date.slice(0, 4));
export const dateOf = (r: RaceResult) => parseLocalDate(r.date);

// ---------------------------------------------------------------------------
//  Personal bests
// ---------------------------------------------------------------------------
export interface Best {
  value: number;
  result: RaceResult;
}

export interface CatBests {
  cat: DistanceCat;
  count: number;
  total?: Best;
  swim?: Best;
  bike?: Best;
  run?: Best;
  transitions?: Best;
}

function better(cur: Best | undefined, value: number | undefined, result: RaceResult, higherIsBetter = false): Best | undefined {
  if (value == null || !Number.isFinite(value) || value <= 0) return cur;
  if (!cur || (higherIsBetter ? value > cur.value : value < cur.value)) return { value, result };
  return cur;
}

export function bestsByCat(results: RaceResult[]): Record<DistanceCat, CatBests> {
  const out = Object.fromEntries(CAT_ORDER.map((c) => [c, { cat: c, count: 0 } as CatBests])) as Record<DistanceCat, CatBests>;
  for (const r of [...results].sort(byDateAsc)) {
    const b = out[r.cat];
    const p = pacesOf(r);
    b.count++;
    b.total = better(b.total, r.total, r);
    b.swim = better(b.swim, p.swim, r);
    b.bike = better(b.bike, p.bike, r, true);
    b.run = better(b.run, p.run, r);
    b.transitions = better(b.transitions, transitionsOf(r), r);
  }
  return out;
}

/** Ids of results that are the current best time of their distance */
export function currentBestIds(results: RaceResult[]): Set<string> {
  const ids = new Set<string>();
  for (const b of Object.values(bestsByCat(results))) if (b.total) ids.add(b.total.result.id);
  return ids;
}

// ---------------------------------------------------------------------------
//  Progress series for the chart
// ---------------------------------------------------------------------------
export type Metric = 'total' | 'swim' | 'bike' | 'run';

export const METRIC: Record<Metric, { label: string; unit: string; higherIsBetter: boolean }> = {
  total: { label: 'Gesamt', unit: 'h', higherIsBetter: false },
  swim: { label: 'Schwimmen', unit: '/100 m', higherIsBetter: false },
  bike: { label: 'Rad', unit: 'km/h', higherIsBetter: true },
  run: { label: 'Laufen', unit: '/km', higherIsBetter: false },
};

export interface SeriesPoint {
  result: RaceResult;
  date: Date;
  value: number;
  /** best value so far at this point */
  pb: boolean;
  /** change to the previous point, signed so that negative is always "faster" */
  delta?: number;
}

export function seriesFor(results: RaceResult[], cat: DistanceCat, metric: Metric): SeriesPoint[] {
  const hi = METRIC[metric].higherIsBetter;
  const pts: SeriesPoint[] = [];
  let best: number | undefined;
  for (const r of results.filter((x) => x.cat === cat).sort(byDateAsc)) {
    const v = metric === 'total' ? r.total : pacesOf(r)[metric];
    if (v == null || !Number.isFinite(v) || v <= 0) continue;
    const pb = best == null || (hi ? v > best : v < best);
    if (pb) best = v;
    const prev = pts[pts.length - 1];
    pts.push({ result: r, date: dateOf(r), value: v, pb, delta: prev ? (hi ? prev.value - v : v - prev.value) : undefined });
  }
  return pts;
}

// ---------------------------------------------------------------------------
//  Totals
// ---------------------------------------------------------------------------
export function totalsOf(results: RaceResult[]) {
  let km = 0;
  let time = 0;
  for (const r of results) {
    const d = distOf(r);
    km += d.swim + d.bike + d.run;
    time += r.total;
  }
  return {
    count: results.length,
    km,
    time,
    podiums: results.filter((r) => r.placeAk != null && r.placeAk >= 1 && r.placeAk <= 3).length,
    cats: new Set(results.map((r) => r.cat)).size,
    years: new Set(results.map(yearOf)).size,
  };
}

// ---------------------------------------------------------------------------
//  Achievement badges
// ---------------------------------------------------------------------------
export type Tier = 'bronze' | 'silber' | 'gold';

export const TIER: Record<Tier, { label: string; color: string; deep: string }> = {
  bronze: { label: 'Bronze', color: '#e0a274', deep: '#7a4524' },
  silber: { label: 'Silber', color: '#dbe4f0', deep: '#5c6b80' },
  gold: { label: 'Gold', color: '#fcd34d', deep: '#8a5a00' },
};

export interface BadgeDef {
  id: string;
  title: string;
  text: string;
  icon: LucideIcon;
  tier: Tier;
  goal: number;
  /** progress over results sorted by date (ascending) */
  progress: (sorted: RaceResult[]) => number;
}

const countCat = (cat: DistanceCat) => (rs: RaceResult[]) => rs.filter((r) => r.cat === cat).length;
const under = (cat: DistanceCat, sec: number) => (rs: RaceResult[]) => (rs.some((r) => r.cat === cat && r.total > 0 && r.total < sec) ? 1 : 0);

export const BADGES: BadgeDef[] = [
  { id: 'first', title: 'Erster Zieleinlauf', text: 'Das erste Ergebnis in deiner Vitrine.', icon: Flag, tier: 'bronze', goal: 1, progress: (rs) => rs.length },
  { id: 'sprint', title: 'Sprinter', text: 'Eine Sprintdistanz gefinisht.', icon: Zap, tier: 'bronze', goal: 1, progress: countCat('sprint') },
  { id: 'olympic', title: 'Olympionike', text: 'Eine Olympische Distanz gefinisht.', icon: Medal, tier: 'bronze', goal: 1, progress: countCat('olympic') },
  { id: 'middle', title: 'Halbe Miete', text: 'Eine Mitteldistanz gefinisht.', icon: Flame, tier: 'silber', goal: 1, progress: countCat('middle') },
  { id: 'long', title: 'Langdistanz', text: '3,8 km Schwimmen, 180 km Rad, 42,2 km Laufen.', icon: Crown, tier: 'gold', goal: 1, progress: countCat('long') },
  { id: 'extreme', title: 'Xtreme', text: 'Eine Langdistanz mit Bergen und kaltem Wasser.', icon: MountainSnow, tier: 'gold', goal: 1, progress: countCat('extreme') },
  {
    id: 'allcats',
    title: 'Komplettpaket',
    text: 'Sprint, Olympisch, Mittel- und Langdistanz gefinisht.',
    icon: Layers,
    tier: 'gold',
    goal: 4,
    progress: (rs) => new Set(rs.map((r) => (r.cat === 'extreme' ? 'long' : r.cat))).size,
  },
  { id: 'five', title: 'Serientäter', text: 'Fünf Rennen gefinisht.', icon: Repeat, tier: 'silber', goal: 5, progress: (rs) => rs.length },
  { id: 'ten', title: 'Zehner-Club', text: 'Zehn Rennen gefinisht.', icon: Gem, tier: 'gold', goal: 10, progress: (rs) => rs.length },
  {
    id: 'season',
    title: 'Volle Saison',
    text: 'Drei Rennen in einem Kalenderjahr.',
    icon: CalendarCheck,
    tier: 'silber',
    goal: 3,
    progress: (rs) => {
      const per = new Map<number, number>();
      rs.forEach((r) => per.set(yearOf(r), (per.get(yearOf(r)) ?? 0) + 1));
      return Math.max(0, ...per.values());
    },
  },
  { id: 'years', title: 'Dranbleiber', text: 'In drei verschiedenen Jahren am Start.', icon: History, tier: 'silber', goal: 3, progress: (rs) => new Set(rs.map(yearOf)).size },
  {
    id: 'podium',
    title: 'Treppchen',
    text: 'Platz 1 bis 3 in deiner Altersklasse.',
    icon: Award,
    tier: 'silber',
    goal: 1,
    progress: (rs) => rs.filter((r) => r.placeAk && r.placeAk <= 3).length,
  },
  { id: 'akwin', title: 'AK-Sieg', text: 'Deine Altersklasse gewonnen.', icon: Trophy, tier: 'gold', goal: 1, progress: (rs) => rs.filter((r) => r.placeAk === 1).length },
  {
    id: 'pb',
    title: 'Schneller als je zuvor',
    text: 'Bestzeit auf einer Distanz verbessert.',
    icon: Rocket,
    tier: 'silber',
    goal: 1,
    progress: (rs) => {
      const best = new Map<DistanceCat, number>();
      let n = 0;
      for (const r of rs) {
        const b = best.get(r.cat);
        if (b != null && r.total < b) n++;
        if (b == null || r.total < b) best.set(r.cat, r.total);
      }
      return n;
    },
  },
  { id: 'sub230', title: 'Unter 2:30', text: 'Olympische Distanz unter 2:30 Stunden.', icon: Timer, tier: 'silber', goal: 1, progress: under('olympic', 2.5 * 3600) },
  { id: 'sub5', title: 'Unter 5 Stunden', text: 'Mitteldistanz unter 5:00 Stunden.', icon: Timer, tier: 'gold', goal: 1, progress: under('middle', 5 * 3600) },
  { id: 'sub10', title: 'Unter 10 Stunden', text: 'Langdistanz unter 10:00 Stunden.', icon: Timer, tier: 'gold', goal: 1, progress: under('long', 10 * 3600) },
  {
    id: 'transitions',
    title: 'Wechselprofi',
    text: 'T1 und T2 zusammen unter 3 Minuten, ab Olympischer Distanz.',
    icon: ArrowLeftRight,
    tier: 'silber',
    goal: 1,
    progress: (rs) => rs.filter((r) => r.cat !== 'sprint' && r.t1 != null && r.t2 != null && r.t1 + r.t2 < 180).length,
  },
  {
    id: 'countries',
    title: 'Weltenbummler',
    text: 'Rennen in drei Ländern – verknüpfe Ergebnisse mit Rennen aus der Karte.',
    icon: Globe2,
    tier: 'gold',
    goal: 3,
    progress: (rs) => new Set(rs.map((r) => getRace(r.raceId)?.country).filter(Boolean)).size,
  },
  {
    id: 'mountain',
    title: 'Bergfest',
    text: 'Ein Rennen mit mindestens 1.500 Höhenmetern auf dem Rad.',
    icon: Mountain,
    tier: 'gold',
    goal: 1,
    progress: (rs) => rs.filter((r) => (getRace(r.raceId)?.bike.elev ?? 0) >= 1500).length,
  },
];

export interface BadgeState {
  def: BadgeDef;
  value: number;
  done: boolean;
  /** result with which the badge was earned */
  earnedWith?: RaceResult;
}

export function badgeStates(results: RaceResult[]): BadgeState[] {
  const sorted = [...results].sort(byDateAsc);
  return BADGES.map((def) => {
    const value = def.progress(sorted);
    const done = value >= def.goal;
    let earnedWith: RaceResult | undefined;
    if (done) {
      for (let i = 1; i <= sorted.length; i++) {
        if (def.progress(sorted.slice(0, i)) >= def.goal) {
          earnedWith = sorted[i - 1];
          break;
        }
      }
    }
    return { def, value: Math.min(value, def.goal), done, earnedWith };
  });
}

// ---------------------------------------------------------------------------
//  Medals for the 3D wall
// ---------------------------------------------------------------------------
/** Metal of the finisher medal by distance */
export const MEDAL_METAL: Record<DistanceCat, 'bronze' | 'silber' | 'gold' | 'schwarz' | 'titan'> = {
  sprint: 'bronze',
  olympic: 'silber',
  middle: 'gold',
  long: 'schwarz',
  extreme: 'titan',
};
