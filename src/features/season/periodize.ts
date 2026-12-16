import type { DistanceCat, Priority } from '@/types';
import { DAY_MS, addDays } from '@/lib/dates';

// ---------------------------------------------------------------------------
//  Rule-based periodisation: phases are derived backwards from every A race
//  (and a short taper for B races). Deterministic, no AI involved.
// ---------------------------------------------------------------------------

export type PhaseId = 'grundlage' | 'aufbau' | 'spezifisch' | 'taper' | 'rennen' | 'erholung';

export const PHASES: Record<PhaseId, { label: string; mid?: string; short: string; color: string; text: string; desc: string }> = {
  grundlage: { label: 'Grundlage', short: 'GL', color: '#155e75', text: '#d5f6ff', desc: 'Viel ruhiger Umfang, Technik, Kraft – das Fundament.' },
  aufbau: { label: 'Aufbau', short: 'AB', color: '#3f6212', text: '#ecffc9', desc: 'Mehr Intensität: Schwelle, längere Koppeleinheiten.' },
  spezifisch: { label: 'Wettkampfspezifisch', mid: 'Spezifisch', short: 'WS', color: '#854d0e', text: '#fff3c4', desc: 'Renntempo, Generalproben, Ernährung im Rennmodus testen.' },
  taper: { label: 'Tapering', mid: 'Taper', short: 'TP', color: '#9a3412', text: '#ffe4d6', desc: 'Umfang runter, Intensität kurz halten – frisch an den Start.' },
  rennen: { label: 'Rennen', short: '★', color: '#f8fafc', text: '#04070d', desc: 'Renntag.' },
  erholung: { label: 'Erholung', mid: 'Erh.', short: 'ER', color: '#334155', text: '#e2e8f0', desc: 'Locker bewegen, Schlaf, Ernährung – der Körper repariert.' },
};

/** precedence when phases of different races overlap */
const RANK: Record<PhaseId, number> = { rennen: 6, taper: 5, spezifisch: 4, erholung: 3, aufbau: 2, grundlage: 1 };

const TAPER_DAYS: Record<DistanceCat, number> = { sprint: 6, olympic: 8, middle: 11, long: 16, extreme: 18 };
const RECOVERY_DAYS: Record<DistanceCat, number> = { sprint: 4, olympic: 6, middle: 12, long: 24, extreme: 28 };

export interface PlannedRace {
  id: string;
  date: Date;
  cat: DistanceCat;
  priority: Priority;
}

export interface PhaseSegment {
  phase: PhaseId;
  start: Date;
  end: Date; // exclusive
  raceId: string;
}

export function periodize(races: PlannedRace[], rangeStart: Date, rangeEnd: Date): PhaseSegment[] {
  const days = Math.round((rangeEnd.getTime() - rangeStart.getTime()) / DAY_MS);
  if (days <= 0) return [];
  const slot: ({ phase: PhaseId; raceId: string } | null)[] = new Array(days).fill(null);
  const put = (from: Date, to: Date, phase: PhaseId, raceId: string) => {
    let a = Math.round((from.getTime() - rangeStart.getTime()) / DAY_MS);
    let b = Math.round((to.getTime() - rangeStart.getTime()) / DAY_MS);
    a = Math.max(0, a);
    b = Math.min(days, b);
    for (let i = a; i < b; i++) {
      const cur = slot[i];
      if (!cur || RANK[phase] > RANK[cur.phase]) slot[i] = { phase, raceId };
    }
  };

  for (const r of races) {
    if (r.priority === 'C') continue;
    const d = r.date;
    if (r.priority === 'A') {
      const taperStart = addDays(d, -TAPER_DAYS[r.cat]);
      const specStart = addDays(taperStart, -28);
      const buildStart = addDays(specStart, -56);
      const baseStart = addDays(buildStart, -70);
      put(baseStart, buildStart, 'grundlage', r.id);
      put(buildStart, specStart, 'aufbau', r.id);
      put(specStart, taperStart, 'spezifisch', r.id);
      put(taperStart, d, 'taper', r.id);
    } else {
      put(addDays(d, -5), d, 'taper', r.id);
    }
    put(d, addDays(d, 1), 'rennen', r.id);
    put(addDays(d, 1), addDays(d, 1 + Math.round(RECOVERY_DAYS[r.cat] * (r.priority === 'A' ? 1 : 0.6))), 'erholung', r.id);
  }

  const out: PhaseSegment[] = [];
  for (let i = 0; i < days; i++) {
    const s = slot[i];
    if (!s) continue;
    const last = out[out.length - 1];
    const dayDate = addDays(rangeStart, i);
    if (last && last.phase === s.phase && last.raceId === s.raceId && last.end.getTime() === dayDate.getTime()) {
      last.end = addDays(rangeStart, i + 1);
    } else {
      out.push({ phase: s.phase, start: dayDate, end: addDays(rangeStart, i + 1), raceId: s.raceId });
    }
  }
  return out;
}

export function phaseAt(segments: PhaseSegment[], day: Date): PhaseSegment | null {
  const t = day.getTime();
  return segments.find((s) => s.start.getTime() <= t && t < s.end.getTime()) ?? null;
}

// ---------------------------------------------------------------------------
//  Planning hints
// ---------------------------------------------------------------------------
export interface Hint {
  kind: 'ok' | 'warn' | 'info';
  title: string;
  text: string;
}

const WEEK = 7 * DAY_MS;

export function seasonHints(list: (PlannedRace & { name: string; estimated: boolean; past: boolean; finished: boolean })[]): Hint[] {
  const hints: Hint[] = [];
  const active = list.filter((r) => !r.past);
  const aRaces = active.filter((r) => r.priority === 'A');
  if (active.length && !aRaces.length) {
    hints.push({ kind: 'info', title: 'Kein A-Rennen festgelegt', text: 'Markiere dein Saisonhighlight als A-Rennen – die Periodisierung richtet sich danach aus.' });
  }
  for (let i = 1; i < aRaces.length; i++) {
    const gap = (aRaces[i].date.getTime() - aRaces[i - 1].date.getTime()) / WEEK;
    if (gap < 8) {
      hints.push({
        kind: 'warn',
        title: `Zwei A-Rennen in ${Math.max(1, Math.round(gap))} Wochen`,
        text: `${aRaces[i - 1].name} und ${aRaces[i].name} liegen eng beieinander. Eine Formspitze lässt sich selten zweimal so kurz halten – eines davon als B-Rennen planen?`,
      });
    }
  }
  const sorted = [...active].sort((a, b) => a.date.getTime() - b.date.getTime());
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    if (prev.cat !== 'long' && prev.cat !== 'extreme') continue;
    const gap = (sorted[i].date.getTime() - prev.date.getTime()) / WEEK;
    if (gap < 4) {
      hints.push({
        kind: 'warn',
        title: 'Kurze Erholung nach Langdistanz',
        text: `Nur ${Math.max(0, Math.round(gap * 7))} Tage zwischen ${prev.name} und ${sorted[i].name}. Nach einer Langdistanz braucht der Körper meist drei bis vier Wochen.`,
      });
    }
  }
  for (const a of aRaces) {
    const tuneUp = active.find((r) => r.priority === 'B' && a.date.getTime() - r.date.getTime() >= 3 * WEEK && a.date.getTime() - r.date.getTime() <= 9 * WEEK);
    if (tuneUp) {
      hints.push({ kind: 'ok', title: 'Generalprobe eingeplant', text: `${tuneUp.name} liegt ideal vor ${a.name}: Material, Verpflegung und Wechsel unter Rennbedingungen testen.` });
    }
  }
  const estimated = active.filter((r) => r.estimated).length;
  if (estimated) {
    hints.push({ kind: 'info', title: `${estimated} Termin${estimated > 1 ? 'e' : ''} geschätzt`, text: 'Die Daten stammen aus früheren Austragungen. Vor der Anmeldung den offiziellen Termin prüfen und bei Bedarf hier anpassen.' });
  }
  const unfinished = list.filter((r) => r.past && !r.finished).length;
  if (unfinished) {
    hints.push({ kind: 'info', title: 'Ergebnis eintragen', text: `${unfinished} vergangene${unfinished > 1 ? '' : 's'} Rennen ohne Ergebnis – trage deine Zeiten unter „Erfolge“ ein.` });
  }
  return hints;
}
