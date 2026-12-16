import type { AthleteProfile, Gender } from '@/types';

/** Age group label – age on 31 December of the race year, 5-year groups */
export function ageGroup(birthYear: number, gender: Gender, raceYear = new Date().getFullYear()) {
  const age = raceYear - birthYear;
  if (age < 18) return { age, label: 'Jugend', ak: `AK Jugend` };
  const lo = age < 25 ? 18 : Math.floor(age / 5) * 5;
  const hi = lo === 18 ? 24 : lo + 4;
  const g = gender === 'w' ? 'W' : gender === 'm' ? 'M' : 'X';
  return { age, label: `${g}${lo}–${hi}`, ak: `AK ${lo === 18 ? 18 : lo}` };
}

/** Wetsuit decision for IRONMAN age-group rules or custom thresholds */
export type WetsuitRuleSet = 'ironman' | 'custom';

export function wetsuitStatus(temp: number, set: WetsuitRuleSet, custom?: { allowedUpTo: number; forbiddenAbove: number; mandatoryBelow: number }) {
  if (set === 'ironman') {
    if (temp <= 24.5) return { status: 'erlaubt' as const, text: 'Neopren erlaubt (bis einschließlich 24,5 °C).' };
    if (temp <= 28.8)
      return {
        status: 'eingeschraenkt' as const,
        text: 'Neopren freiwillig, aber ohne Anspruch auf Platzierung, Awards und WM-Slots (24,6–28,8 °C).',
      };
    return { status: 'verboten' as const, text: 'Neopren verboten (über 28,8 °C).' };
  }
  const c = custom ?? { allowedUpTo: 22, forbiddenAbove: 24.5, mandatoryBelow: 16 };
  if (temp < c.mandatoryBelow) return { status: 'pflicht' as const, text: `Neopren-Pflicht (unter ${c.mandatoryBelow} °C).` };
  if (temp <= c.allowedUpTo) return { status: 'erlaubt' as const, text: `Neopren erlaubt (bis ${c.allowedUpTo} °C).` };
  if (temp <= c.forbiddenAbove) return { status: 'eingeschraenkt' as const, text: 'Grenzbereich – Entscheidung bei der Wettkampfbesprechung.' };
  return { status: 'verboten' as const, text: `Neopren verboten (über ${c.forbiddenAbove} °C).` };
}

export const DEFAULT_PROFILE: AthleteProfile = {
  name: '',
  gender: 'm',
  birthYear: 1992,
  weight: 74,
  height: 180,
  ftp: 250,
  maxHr: 188,
  lthr: 168,
  runThreshold: 4 * 60 + 40,
  css: 1 * 60 + 50,
  bikeWeight: 8.5,
  cda: 0.26,
  crr: 0.004,
  home: null,
  favoriteCat: 'middle',
};

/** Deterministic pseudo random generator (mulberry32) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Is the app running inside a sandboxed frame (e.g. an embedded preview)? */
export const isEmbedded = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();
