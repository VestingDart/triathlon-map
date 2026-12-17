// Deterministic time estimates for planned routes (physics model for the bike, grade-adjusted
// pace for running, CSS-based pace for swimming). No AI – only published models and rules.

import type { AthleteProfile, ElevationProfile, Sport } from '@/types';
import { rideTime } from '@/lib/physics';
import { bikeParamsFor } from '@/lib/predict';

export type BikeKind = 'tt' | 'road' | 'gravel';
export type RunEffort = 'locker' | 'mittel' | 'zuegig' | 'schwelle';
export type SwimEffort = 'locker' | 'ausdauer' | 'wettkampf';

export const BIKE_KIND_LABEL: Record<BikeKind, string> = { tt: 'Zeitfahrrad', road: 'Rennrad', gravel: 'Gravel' };
export const RUN_EFFORT: Record<RunEffort, { label: string; factor: number }> = {
  locker: { label: 'Locker', factor: 1.3 },
  mittel: { label: 'Mittel', factor: 1.17 },
  zuegig: { label: 'Zügig', factor: 1.07 },
  schwelle: { label: 'Schwelle', factor: 1.0 },
};
export const SWIM_EFFORT: Record<SwimEffort, { label: string; factor: number }> = {
  locker: { label: 'Locker', factor: 1.15 },
  ausdauer: { label: 'Ausdauer', factor: 1.08 },
  wettkampf: { label: 'Wettkampf', factor: 1.02 },
};

export interface RouteEstimate {
  time: number; // s
  /** km/h for the bike, sec/km for running, sec/100 m for swimming */
  speed: number;
  /** mean power on the bike (W) */
  power?: number;
  kcal: number;
  note: string;
}

/** Minetti et al. (2002): energy cost of running on gradients, J/(kg·m) */
function minettiCost(grade: number) {
  const i = Math.max(-0.45, Math.min(0.45, grade));
  return 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
}
/** Relative running time on a gradient compared to flat ground (downhill benefit capped) */
export function runGradeFactor(grade: number) {
  return Math.max(0.86, minettiCost(grade) / 3.6);
}

export function estimateRoute(
  sport: Sport,
  lengthKm: number,
  profile: ElevationProfile | null,
  athlete: AthleteProfile,
  opts: { bikeIntensity: number; bikeKind: BikeKind; runEffort: RunEffort; swimEffort: SwimEffort },
): RouteEstimate | null {
  if (lengthKm <= 0.01) return null;
  const dist = profile?.dist ?? [0, lengthKm];
  const ele = profile?.ele ?? [0, 0];
  const avgAlt = profile ? (profile.min + profile.max) / 2 : 200;

  if (sport === 'bike') {
    const params = bikeParamsFor(athlete, avgAlt, 18);
    if (opts.bikeKind === 'road') params.cda = Math.max(athlete.cda + 0.06, 0.3);
    if (opts.bikeKind === 'gravel') {
      params.cda = Math.max(athlete.cda + 0.1, 0.35);
      params.crr = 0.0075;
      params.mass += 1.5;
    }
    const power = athlete.ftp * (opts.bikeIntensity / 100);
    const res = rideTime(dist, ele, power, params, { vMaxKmh: opts.bikeKind === 'gravel' ? 45 : 65 });
    let work = 0;
    let prevT = 0;
    for (const s of res.segments) {
      work += s.power * (s.time - prevT);
      prevT = s.time;
    }
    const mean = res.time > 0 ? work / res.time : power;
    return {
      time: res.time,
      speed: res.avgSpeed,
      power: mean,
      // ~1 kcal metabolic per kJ of mechanical work (≈ 24 % efficiency)
      kcal: work / 1000,
      note: `${BIKE_KIND_LABEL[opts.bikeKind]} · ${opts.bikeIntensity} % FTP (${Math.round(power)} W), bergab rollen bis ${opts.bikeKind === 'gravel' ? 45 : 65} km/h`,
    };
  }

  if (sport === 'run') {
    const eff = RUN_EFFORT[opts.runEffort];
    const flatPace = athlete.runThreshold * eff.factor;
    let time = 0;
    for (let i = 1; i < dist.length; i++) {
      const dk = dist[i] - dist[i - 1];
      if (dk <= 0) continue;
      const grade = (ele[i] - ele[i - 1]) / (dk * 1000);
      time += dk * flatPace * runGradeFactor(grade);
    }
    const climb = profile?.gain ?? 0;
    return {
      time,
      speed: time / lengthKm,
      kcal: athlete.weight * lengthKm * 1.0 + athlete.weight * climb * 0.0098 / 4.184 * 4,
      note: `${eff.label}: ${formatPace(flatPace)} /km in der Ebene, Steigungen nach Minetti-Energiekosten`,
    };
  }

  const eff = SWIM_EFFORT[opts.swimEffort];
  // open water: sighting and no push-offs cost ~4 %
  const pace = athlete.css * eff.factor * 1.04;
  const time = lengthKm * 10 * pace;
  return {
    time,
    speed: pace,
    kcal: (time / 3600) * (athlete.weight * 7.5),
    note: `${eff.label}: CSS × ${eff.factor.toLocaleString('de-DE')} + 4 % fürs Freiwasser`,
  };
}

function formatPace(sec: number) {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Terrain character from climbing per km (same words as the race database) */
export function terrainLabel(lengthKm: number, gain: number): string {
  if (lengthKm <= 0) return '–';
  const mpk = gain / lengthKm;
  if (mpk < 4) return 'flach';
  if (mpk < 8) return 'wellig';
  if (mpk < 14) return 'hügelig';
  if (mpk < 22) return 'bergig';
  return 'alpin';
}
