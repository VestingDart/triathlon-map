// ---------------------------------------------------------------------------
//  Shared domain types for TriAtlas
// ---------------------------------------------------------------------------

export type LngLat = [number, number];
export type LngLatEle = [number, number, number?];

export type DistanceCat = 'sprint' | 'olympic' | 'middle' | 'long' | 'extreme';
export type Series =
  | 'IRONMAN'
  | 'IRONMAN 70.3'
  | 'Challenge'
  | 'World Triathlon'
  | 'Xtreme'
  | 'Klassiker';
export type SwimVenue = 'see' | 'meer' | 'fluss' | 'kanal' | 'fjord' | 'hafen' | 'stausee';
export type CourseProfile = 'flach' | 'wellig' | 'hügelig' | 'bergig' | 'alpin';
export type Level = 1 | 2 | 3;

export interface Race {
  id: string;
  name: string;
  series: Series;
  cat: DistanceCat;
  /** Additional distances offered at the same event (e.g. sprint + olympic) */
  alsoCats?: DistanceCat[];
  city: string;
  region?: string;
  country: string; // ISO-3166 alpha-2
  lat: number;
  lon: number;
  /** Estimated date of the next edition (ISO yyyy-mm-dd, local) */
  date: string;
  /** true when the date is only an estimate based on previous editions */
  dateEstimated: boolean;
  swim: { km: number; venue: SwimVenue; water: string; temp: number };
  bike: { km: number; elev: number; profile: CourseProfile; laps?: number };
  run: { km: number; elev: number; profile: CourseProfile; laps?: number };
  climate: { air: number; wind: Level; humidity: Level };
  difficulty: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  highlights: string[];
  description: string;
  website?: string;
  courseId?: string;
  custom?: boolean;
}

export interface CourseIndexEntry {
  id: string;
  raceId: string;
  name: string;
  bbox: [number, number, number, number];
  length: number; // km
  gain: number; // m
  loss: number;
  min: number;
  max: number;
  /** Simplified bike line for overview rendering */
  line: LngLat[];
  /** Down-sampled profile [km, ele] for sparkline previews */
  profile: [number, number][];
  swim: LngLat | null;
  t1: LngLat | null;
  t2: LngLat | null;
  finish: LngLat | null;
}

export interface CourseDetail extends CourseIndexEntry {
  /** Full resolution bike line */
  full: LngLat[];
  /** Cumulative distance in km per full line point */
  dist: number[];
  /** Smoothed elevation per full line point (m) */
  ele: number[];
  terrain: {
    bbox: [number, number, number, number];
    cols: number;
    rows: number;
    /** base64 of Int16 little-endian elevations, row-major from north-west */
    data: string;
    min: number;
    max: number;
    waterLevel: number | null;
  };
}

export interface ElevationProfile {
  dist: number[]; // km cumulative
  ele: number[]; // m
  gain: number;
  loss: number;
  min: number;
  max: number;
  length: number; // km
}

export type Sport = 'bike' | 'run' | 'swim';
export type RoutingMode = 'road' | 'gravel' | 'foot' | 'straight';

export interface SavedRoute {
  id: string;
  name: string;
  sport: Sport;
  color: string;
  waypoints: LngLat[];
  /** Full geometry incl. optional elevation */
  coords: LngLatEle[];
  routing: RoutingMode;
  /** Routing mode per leg ('fix' = imported geometry); falls back to `routing` */
  modes?: (RoutingMode | 'fix')[];
  createdAt: number;
  updatedAt: number;
  length: number; // km
  gain: number;
  loss: number;
  notes?: string;
  source?: 'planner' | 'gpx' | 'course';
}

export type Priority = 'A' | 'B' | 'C';
export type SeasonStatus = 'geplant' | 'angemeldet' | 'gefinisht' | 'abgesagt';

export interface SeasonEntry {
  raceId: string;
  priority: Priority;
  status: SeasonStatus;
  dateOverride?: string;
  goalTime?: number; // seconds
  notes?: string;
  addedAt: number;
}

export type Gender = 'm' | 'w' | 'd';

export interface AthleteProfile {
  name: string;
  gender: Gender;
  birthYear: number;
  weight: number; // kg
  height: number; // cm
  ftp: number; // W
  maxHr: number;
  lthr: number;
  runThreshold: number; // sec per km
  css: number; // sec per 100 m
  bikeWeight: number; // kg
  cda: number; // m²
  crr: number;
  home: { name: string; lat: number; lon: number } | null;
  favoriteCat: DistanceCat;
}

export type GearKind =
  | 'rad'
  | 'laufrad'
  | 'laufschuh'
  | 'radschuh'
  | 'neo'
  | 'helm'
  | 'einteiler'
  | 'uhr'
  | 'sonstiges';

export interface GearItem {
  id: string;
  name: string;
  kind: GearKind;
  brand?: string;
  since?: string;
  km: number;
  maxKm?: number;
  retired?: boolean;
  notes?: string;
  maintenance?: { id: string; label: string; everyKm: number; lastKm: number }[];
  example?: boolean;
}

export interface BikeLook {
  frame: string;
  accent: string;
  rim: string;
  tape: string;
  disc: boolean;
  triSpoke: boolean;
}

export interface RaceResult {
  id: string;
  raceId?: string;
  name: string;
  date: string;
  cat: DistanceCat;
  swim?: number;
  t1?: number;
  bike?: number;
  t2?: number;
  run?: number;
  total: number;
  placeAk?: number;
  placeOverall?: number;
  ak?: string;
  notes?: string;
  example?: boolean;
}
