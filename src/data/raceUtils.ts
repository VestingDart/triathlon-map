import { useMemo } from 'react';
import type { CourseProfile, DistanceCat, Race, Series, SwimVenue } from '@/types';
import { RACES } from './races';
import { useApp } from '@/store/app';
import { DAY_MS, addDays, daysUntil, parseLocalDate, todayLocal } from '@/lib/dates';
import { haversine } from '@/lib/geo';
import { norm, countryName } from '@/lib/format';
import { CAT_META } from '@/lib/predict';

// ---------------------------------------------------------------------------
//  Labels
// ---------------------------------------------------------------------------
export const VENUE_LABEL: Record<SwimVenue, string> = {
  see: 'See',
  meer: 'Meer',
  fluss: 'Fluss',
  kanal: 'Kanal',
  fjord: 'Fjord',
  hafen: 'Hafen',
  stausee: 'Stausee',
};

export const PROFILE_LABEL: Record<CourseProfile, string> = {
  flach: 'Flach',
  wellig: 'Wellig',
  hügelig: 'Hügelig',
  bergig: 'Bergig',
  alpin: 'Alpin',
};
export const PROFILES: CourseProfile[] = ['flach', 'wellig', 'hügelig', 'bergig', 'alpin'];

export const DIFFICULTY_LABEL: Record<number, string> = {
  1: 'Einsteiger',
  2: 'Moderat',
  3: 'Anspruchsvoll',
  4: 'Hart',
  5: 'Brutal',
};

export const WIND_LABEL: Record<number, string> = { 1: 'schwach', 2: 'mäßig', 3: 'stark' };
export const HUMIDITY_LABEL: Record<number, string> = { 1: 'trocken', 2: 'mittel', 3: 'schwül' };

export const CATS: DistanceCat[] = ['sprint', 'olympic', 'middle', 'long', 'extreme'];
export const SERIES: Series[] = ['IRONMAN', 'IRONMAN 70.3', 'Challenge', 'World Triathlon', 'Xtreme', 'Klassiker'];

export const CAT_DISTANCE_TEXT: Record<DistanceCat, string> = {
  sprint: '0,75 · 20 · 5 km',
  olympic: '1,5 · 40 · 10 km',
  middle: '1,9 · 90 · 21,1 km',
  long: '3,8 · 180 · 42,2 km',
  extreme: 'Langdistanz + Berge',
};

// ---------------------------------------------------------------------------
//  Regions
// ---------------------------------------------------------------------------
export type Region = 'dach' | 'europa' | 'nordamerika' | 'suedamerika' | 'afrika' | 'ozeanien' | 'asien';
export const REGION_LABEL: Record<Region, string> = {
  dach: 'DACH',
  europa: 'Europa',
  nordamerika: 'Nordamerika',
  suedamerika: 'Südamerika',
  afrika: 'Afrika',
  ozeanien: 'Ozeanien',
  asien: 'Asien',
};
const COUNTRY_REGION: Record<string, Region> = {
  DE: 'dach', AT: 'dach', CH: 'dach',
  IT: 'europa', FR: 'europa', ES: 'europa', PT: 'europa', NL: 'europa', BE: 'europa', LU: 'europa', DK: 'europa',
  SE: 'europa', NO: 'europa', FI: 'europa', EE: 'europa', PL: 'europa', CZ: 'europa', GB: 'europa', IE: 'europa',
  SI: 'europa', HR: 'europa', GR: 'europa', TR: 'europa', HU: 'europa', SK: 'europa', IS: 'europa',
  US: 'nordamerika', CA: 'nordamerika', MX: 'nordamerika',
  BR: 'suedamerika', AR: 'suedamerika', CL: 'suedamerika',
  ZA: 'afrika',
  AU: 'ozeanien', NZ: 'ozeanien',
  MY: 'asien', TH: 'asien', JP: 'asien', AE: 'asien', BH: 'asien',
};
export function regionOf(country: string): Region {
  return COUNTRY_REGION[country] ?? 'europa';
}

// ---------------------------------------------------------------------------
//  Dates – roll estimated dates forward if the app is used after the edition
// ---------------------------------------------------------------------------
/** Next (estimated) date of a race. Past estimated editions roll forward by whole years, keeping the weekday. */
export function raceDate(r: Race, today: Date = todayLocal()): Date {
  let d = parseLocalDate(r.date);
  if (r.custom || !r.dateEstimated) return d;
  let guard = 0;
  while (d.getTime() < today.getTime() - 2 * DAY_MS && guard++ < 20) {
    const target = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate());
    let next = addDays(d, 364);
    if ((target.getTime() - next.getTime()) / DAY_MS > 3) next = addDays(next, 7);
    d = next;
  }
  return d;
}

export function seasonDate(r: Race, override?: string): Date {
  return override ? parseLocalDate(override) : raceDate(r);
}

// ---------------------------------------------------------------------------
//  Access
// ---------------------------------------------------------------------------
const BY_ID = new Map(RACES.map((r) => [r.id, r]));

export function getRace(id: string | null | undefined, custom: Race[] = useApp.getState().customRaces): Race | undefined {
  if (!id) return undefined;
  return BY_ID.get(id) ?? custom.find((r) => r.id === id);
}

/** All races (database + own races), sorted by next date */
export function useRaces(): Race[] {
  const custom = useApp((s) => s.customRaces);
  return useMemo(() => sortByDate([...RACES, ...custom]), [custom]);
}

export function useRace(id: string | null | undefined): Race | undefined {
  const custom = useApp((s) => s.customRaces);
  return useMemo(() => getRace(id, custom), [id, custom]);
}

export function sortByDate(list: Race[]): Race[] {
  const today = todayLocal();
  return [...list].sort((a, b) => raceDate(a, today).getTime() - raceDate(b, today).getTime());
}

export function totalKm(r: Pick<Race, 'swim' | 'bike' | 'run'>): number {
  return r.swim.km + r.bike.km + r.run.km;
}

export function catsOf(r: Race): DistanceCat[] {
  return [r.cat, ...(r.alsoCats ?? [])];
}

export function catLabel(c: DistanceCat) {
  return CAT_META[c].label;
}

/** Compact race name for tight spots (timeline labels, chips, tooltips) */
export function shortName(name: string): string {
  const s = name
    .replace(/^IRONMAN 70\.3 World Championship/, '70.3 WM')
    .replace(/^IRONMAN World Championship/, 'IRONMAN WM')
    .replace(/^IRONMAN 70\.3 /, '70.3 ')
    .replace(/^IRONMAN /, 'IM ')
    .replace(/ (Extreme Scottish|Xtreme|Extreme) Triathlon$/, ' $1')
    .replace(/ Triathlon( Weekend)?$/, '')
    .replace(/ World Triathlon$/, '');
  return s.length >= 3 ? s : name;
}

export function placeText(r: Race) {
  return `${r.city} · ${countryName(r.country)}`;
}

// ---------------------------------------------------------------------------
//  Filtering
// ---------------------------------------------------------------------------
export interface RaceFilter {
  q: string;
  cats: DistanceCat[];
  months: [number, number];
  regions: Region[];
  profiles: CourseProfile[];
  difficulty: [number, number];
  series: Series[];
  onlyFavorites: boolean;
  onlySeason: boolean;
  wetsuit: boolean;
  withCourse: boolean;
  maxDistanceKm: number | null;
}

export const EMPTY_FILTER: RaceFilter = {
  q: '',
  cats: [],
  months: [0, 11],
  regions: [],
  profiles: [],
  difficulty: [1, 5],
  series: [],
  onlyFavorites: false,
  onlySeason: false,
  wetsuit: false,
  withCourse: false,
  maxDistanceKm: null,
};

export function activeFilterCount(f: RaceFilter): number {
  let n = 0;
  if (f.cats.length) n++;
  if (f.months[0] !== 0 || f.months[1] !== 11) n++;
  if (f.regions.length) n++;
  if (f.profiles.length) n++;
  if (f.difficulty[0] !== 1 || f.difficulty[1] !== 5) n++;
  if (f.series.length) n++;
  if (f.onlyFavorites) n++;
  if (f.onlySeason) n++;
  if (f.wetsuit) n++;
  if (f.withCourse) n++;
  if (f.maxDistanceKm) n++;
  return n;
}

export interface FilterContext {
  favorites: string[];
  seasonIds: string[];
  home: { lat: number; lon: number } | null;
}

export function searchText(r: Race): string {
  return norm(
    [r.name, r.city, r.region, countryName(r.country), r.country, r.series, r.swim.water, CAT_META[r.cat].label, ...r.tags].join(' '),
  );
}
const TEXT_CACHE = new WeakMap<Race, string>();

export function matchRace(r: Race, f: RaceFilter, ctx: FilterContext): boolean {
  if (f.q.trim()) {
    let t = TEXT_CACHE.get(r);
    if (!t) {
      t = searchText(r);
      TEXT_CACHE.set(r, t);
    }
    const words = norm(f.q).split(/\s+/).filter(Boolean);
    if (!words.every((w) => t!.includes(w))) return false;
  }
  if (f.cats.length && !catsOf(r).some((c) => f.cats.includes(c))) return false;
  if (f.months[0] !== 0 || f.months[1] !== 11) {
    const m = raceDate(r).getMonth();
    if (m < f.months[0] || m > f.months[1]) return false;
  }
  if (f.regions.length) {
    const reg = regionOf(r.country);
    const inEurope = reg === 'dach' || reg === 'europa';
    const ok = f.regions.some((x) => x === reg || (x === 'europa' && inEurope));
    if (!ok) return false;
  }
  if (f.profiles.length && !f.profiles.includes(r.bike.profile)) return false;
  if (r.difficulty < f.difficulty[0] || r.difficulty > f.difficulty[1]) return false;
  if (f.series.length && !f.series.includes(r.series)) return false;
  if (f.onlyFavorites && !ctx.favorites.includes(r.id)) return false;
  if (f.onlySeason && !ctx.seasonIds.includes(r.id)) return false;
  if (f.wetsuit && r.swim.temp > 24.5) return false;
  if (f.withCourse && !r.courseId) return false;
  if (f.maxDistanceKm && ctx.home) {
    if (haversine([ctx.home.lon, ctx.home.lat], [r.lon, r.lat]) / 1000 > f.maxDistanceKm) return false;
  }
  return true;
}

export type SortKey = 'datum' | 'name' | 'schwierigkeit' | 'entfernung';

export function sortRaces(list: Race[], key: SortKey, home: { lat: number; lon: number } | null): Race[] {
  const today = todayLocal();
  const out = [...list];
  switch (key) {
    case 'name':
      return out.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    case 'schwierigkeit':
      return out.sort((a, b) => b.difficulty - a.difficulty || raceDate(a, today).getTime() - raceDate(b, today).getTime());
    case 'entfernung':
      if (!home) return sortByDate(out);
      return out.sort(
        (a, b) => haversine([home.lon, home.lat], [a.lon, a.lat]) - haversine([home.lon, home.lat], [b.lon, b.lat]),
      );
    default:
      return out.sort((a, b) => raceDate(a, today).getTime() - raceDate(b, today).getTime());
  }
}

export function distanceFromHome(r: Race, home: { lat: number; lon: number } | null): number | null {
  if (!home) return null;
  return haversine([home.lon, home.lat], [r.lon, r.lat]) / 1000;
}

/** Upcoming races of the user's season sorted by date */
export function useSeasonRaces() {
  const season = useApp((s) => s.season);
  const custom = useApp((s) => s.customRaces);
  return useMemo(() => {
    const today = todayLocal();
    return season
      .map((e) => {
        const race = getRace(e.raceId, custom);
        if (!race) return null;
        const date = seasonDate(race, e.dateOverride);
        return { entry: e, race, date, days: daysUntil(date, today) };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [season, custom]);
}

/** Featured races for discovery carousels */
export const FEATURED_IDS = [
  'challenge-roth',
  'ironman-kona',
  'norseman',
  'ironman-austria',
  'ironman-lanzarote',
  'embrunman',
  'ironman-france',
  'escape-from-alcatraz',
  'inferno-triathlon',
  'ironman-frankfurt',
];
