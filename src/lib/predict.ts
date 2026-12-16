import type { AthleteProfile, DistanceCat, Race } from '@/types';
import { airDensity, rideTime, syntheticProfile, type BikeParams } from './physics';

export const CAT_META: Record<
  DistanceCat,
  { label: string; short: string; color: string; swim: number; bike: number; run: number; if: number; t1: number; t2: number; runFactor: number; swimFactor: number }
> = {
  sprint: { label: 'Sprint', short: 'Sprint', color: 'var(--color-d-sprint)', swim: 0.75, bike: 20, run: 5, if: 0.95, t1: 100, t2: 70, runFactor: 1.0, swimFactor: 1.02 },
  olympic: { label: 'Olympisch', short: 'OD', color: 'var(--color-d-olympic)', swim: 1.5, bike: 40, run: 10, if: 0.9, t1: 150, t2: 90, runFactor: 1.04, swimFactor: 1.04 },
  middle: { label: 'Mitteldistanz', short: '70.3', color: 'var(--color-d-middle)', swim: 1.9, bike: 90, run: 21.1, if: 0.82, t1: 240, t2: 150, runFactor: 1.12, swimFactor: 1.06 },
  long: { label: 'Langdistanz', short: 'Lang', color: 'var(--color-d-long)', swim: 3.8, bike: 180, run: 42.2, if: 0.72, t1: 360, t2: 240, runFactor: 1.27, swimFactor: 1.08 },
  extreme: { label: 'Xtreme', short: 'Xtreme', color: 'var(--color-d-extreme)', swim: 3.8, bike: 180, run: 42.2, if: 0.68, t1: 480, t2: 300, runFactor: 1.4, swimFactor: 1.1 },
};

export const CAT_HEX: Record<DistanceCat, string> = {
  sprint: '#7dd3fc',
  olympic: '#34d399',
  middle: '#facc15',
  long: '#fb5f7e',
  extreme: '#c084fc',
};

export const DISCIPLINE_HEX = { swim: '#2ee6ff', bike: '#b4ff39', run: '#ff6a3d', t: '#9aa7c2' } as const;
/** Chart steps of the discipline hues – validated for colour-vision deficiencies on the dark surface */
export const CHART_HEX = { swim: '#1aa3c2', bike: '#7cb01b', run: '#ad3510', t: '#3a4a69' } as const;

export function bikeParamsFor(p: AthleteProfile, altitude = 200, tempC = 20): BikeParams {
  return {
    mass: p.weight + p.bikeWeight + 1.5,
    cda: p.cda,
    crr: p.crr,
    rho: airDensity(altitude, tempC),
    eta: 0.975,
    wind: 0,
  };
}

export interface Prediction {
  swim: number;
  t1: number;
  bike: number;
  t2: number;
  run: number;
  total: number;
  bikeSpeed: number;
  bikePower: number;
  runPace: number;
  swimPace: number;
  notes: string[];
}

interface PredictOpts {
  profile?: { dist: number[]; ele: number[] } | null;
  wetsuit?: boolean;
  airTemp?: number;
  altitude?: number;
  intensity?: number; // override IF
}

/** Deterministic race time prediction from the athlete profile. */
export function predictRace(race: Pick<Race, 'cat' | 'swim' | 'bike' | 'run' | 'climate'>, athlete: AthleteProfile, opts: PredictOpts = {}): Prediction {
  const meta = CAT_META[race.cat];
  const notes: string[] = [];

  // --- swim ---------------------------------------------------------------
  const wetsuit = opts.wetsuit ?? race.swim.temp <= 24.5;
  let swimPace = athlete.css * meta.swimFactor; // open water + distance fatigue
  if (race.swim.venue === 'meer' || race.swim.venue === 'fjord') swimPace *= 1.02;
  if (race.swim.venue === 'fluss') swimPace *= 0.97; // usually with current
  if (wetsuit) swimPace *= 0.95;
  const swim = (race.swim.km * 1000 * swimPace) / 100;
  if (wetsuit) notes.push('Neopren eingerechnet (ca. 5 % schneller)');

  // --- bike ---------------------------------------------------------------
  const intensity = opts.intensity ?? meta.if;
  const power = athlete.ftp * intensity;
  const params = bikeParamsFor(athlete, opts.altitude ?? 250, opts.airTemp ?? race.climate.air);
  params.wind = race.climate.wind === 3 ? 1.6 : race.climate.wind === 2 ? 0.8 : 0.2;
  const prof = opts.profile ?? syntheticProfile(race.bike.km, race.bike.elev);
  // scale a measured profile to the official distance when lengths differ slightly
  const profLen = prof.dist[prof.dist.length - 1] || race.bike.km;
  const scale = race.bike.km / profLen;
  const dist = prof.dist.map((d) => d * scale);
  const ride = rideTime(dist, prof.ele, power, params);
  const bike = ride.time;

  // --- run ----------------------------------------------------------------
  let runPace = athlete.runThreshold * meta.runFactor;
  const heat = race.climate.air - 21;
  if (heat > 0) {
    runPace *= 1 + heat * 0.012;
    if (heat > 4) notes.push('Hitze-Zuschlag auf der Laufstrecke');
  }
  if (race.climate.humidity === 3) runPace *= 1.02;
  const runFlat = race.run.km * runPace;
  const runClimb = race.run.elev * 6 * (runPace / 1000) * 0.7; // ~6 m flat-equivalent per m of climbing
  const run = runFlat + runClimb;
  runPace = run / race.run.km;

  const t1 = meta.t1;
  const t2 = meta.t2;
  return {
    swim,
    t1,
    bike,
    t2,
    run,
    total: swim + t1 + bike + t2 + run,
    bikeSpeed: ride.avgSpeed,
    bikePower: power,
    runPace,
    swimPace,
    notes,
  };
}

/** Typical split share of total time per category (age-group averages) */
export const SPLIT_SHARE: Record<DistanceCat, { swim: number; t1: number; bike: number; t2: number; run: number }> = {
  sprint: { swim: 0.16, t1: 0.03, bike: 0.49, t2: 0.02, run: 0.3 },
  olympic: { swim: 0.17, t1: 0.025, bike: 0.49, t2: 0.015, run: 0.3 },
  middle: { swim: 0.12, t1: 0.015, bike: 0.51, t2: 0.01, run: 0.345 },
  long: { swim: 0.11, t1: 0.012, bike: 0.51, t2: 0.008, run: 0.36 },
  extreme: { swim: 0.09, t1: 0.012, bike: 0.5, t2: 0.008, run: 0.39 },
};

export function wetsuitLikely(temp: number): 'ja' | 'wahrscheinlich' | 'grenzwertig' | 'nein' {
  if (temp <= 22) return 'ja';
  if (temp <= 23.8) return 'wahrscheinlich';
  if (temp <= 24.5) return 'grenzwertig';
  return 'nein';
}
