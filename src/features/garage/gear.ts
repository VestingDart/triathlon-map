import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, Bike, CheckCircle2, CircleDot, Footprints, HardHat, Package, Shirt, Watch, Waves, XCircle, Zap } from 'lucide-react';
import type { BikeLook, GearItem, GearKind } from '@/types';

export const GEAR_KIND: Record<GearKind, { label: string; plural: string; icon: LucideIcon; color: string; lifeKm?: number; unit: string }> = {
  rad: { label: 'Rad', plural: 'Räder', icon: Bike, color: '#b4ff39', unit: 'km' },
  laufrad: { label: 'Laufradsatz', plural: 'Laufräder', icon: CircleDot, color: '#b4ff39', lifeKm: 15000, unit: 'km' },
  laufschuh: { label: 'Laufschuh', plural: 'Laufschuhe', icon: Footprints, color: '#ff6a3d', lifeKm: 700, unit: 'km' },
  radschuh: { label: 'Radschuh', plural: 'Radschuhe', icon: Zap, color: '#b4ff39', unit: 'km' },
  neo: { label: 'Neoprenanzug', plural: 'Neoprenanzüge', icon: Waves, color: '#2ee6ff', lifeKm: 500, unit: 'km' },
  helm: { label: 'Helm', plural: 'Helme', icon: HardHat, color: '#c084fc', unit: 'km' },
  einteiler: { label: 'Einteiler', plural: 'Einteiler', icon: Shirt, color: '#facc15', unit: 'km' },
  uhr: { label: 'Uhr & Sensoren', plural: 'Uhren & Sensoren', icon: Watch, color: '#7dd3fc', unit: 'km' },
  sonstiges: { label: 'Sonstiges', plural: 'Sonstiges', icon: Package, color: '#94a3b8', unit: 'km' },
};

export const GEAR_KIND_ORDER: GearKind[] = ['rad', 'laufrad', 'laufschuh', 'radschuh', 'neo', 'helm', 'einteiler', 'uhr', 'sonstiges'];

/** Typical service intervals – starting points, every bike and rider differs */
export const MAINTENANCE_SUGGESTIONS: Record<'rad' | 'laufrad', { label: string; everyKm: number }[]> = {
  rad: [
    { label: 'Kette wechseln', everyKm: 3500 },
    { label: 'Reifen prüfen / wechseln', everyKm: 4000 },
    { label: 'Inspektion', everyKm: 5000 },
    { label: 'Lenkerband', everyKm: 6000 },
    { label: 'Schaltzüge', everyKm: 8000 },
    { label: 'Kassette', everyKm: 10000 },
  ],
  laufrad: [
    { label: 'Lager prüfen', everyKm: 5000 },
    { label: 'Felgen / Bremsflanken prüfen', everyKm: 4000 },
  ],
};

export type WearStatus = 'ok' | 'soon' | 'over';
export const WEAR: Record<WearStatus, { label: string; color: string; icon: LucideIcon }> = {
  ok: { label: 'Im grünen Bereich', color: '#4ade80', icon: CheckCircle2 },
  soon: { label: 'Bald fällig', color: '#fbbf24', icon: AlertTriangle },
  over: { label: 'Fällig', color: '#f87171', icon: XCircle },
};

export const wearStatus = (ratio: number): WearStatus => (ratio >= 1 ? 'over' : ratio >= 0.8 ? 'soon' : 'ok');

/** Worst wear of an item: lifetime and every service interval */
export function itemStatus(g: GearItem): { status: WearStatus; ratio: number } {
  let ratio = g.maxKm ? g.km / g.maxKm : 0;
  for (const m of g.maintenance ?? []) ratio = Math.max(ratio, (g.km - m.lastKm) / Math.max(1, m.everyKm));
  return { status: wearStatus(ratio), ratio };
}

export const LOOK_PRESETS: { name: string; look: Pick<BikeLook, 'frame' | 'accent' | 'rim' | 'tape'> }[] = [
  { name: 'Nachtflug', look: { frame: '#0d0f14', accent: '#b4ff39', rim: '#15171c', tape: '#2ee6ff' } },
  { name: 'Gletscher', look: { frame: '#e8edf4', accent: '#2ee6ff', rim: '#1a1d23', tape: '#0d0f14' } },
  { name: 'Lava', look: { frame: '#1b0f0d', accent: '#ff6a3d', rim: '#121316', tape: '#ff6a3d' } },
  { name: 'Polarlicht', look: { frame: '#0b2a33', accent: '#6dffd8', rim: '#0f1418', tape: '#c084fc' } },
  { name: 'Morgenrot', look: { frame: '#f6b73c', accent: '#ff3d6e', rim: '#16181c', tape: '#111317' } },
  { name: 'Kobalt', look: { frame: '#1d3fbf', accent: '#ffffff', rim: '#101216', tape: '#ffffff' } },
];

export const SWATCHES: Record<'frame' | 'accent' | 'rim' | 'tape', string[]> = {
  frame: ['#0d0f14', '#e8edf4', '#4a4f5a', '#1d3fbf', '#0b2a33', '#b3122e', '#f6b73c', '#6a2bd8'],
  accent: ['#b4ff39', '#2ee6ff', '#ff6a3d', '#ff3d6e', '#facc15', '#c084fc', '#6dffd8', '#ffffff'],
  rim: ['#15171c', '#2a2e36', '#e8edf4', '#5b4636', '#1d3fbf', '#b3122e'],
  tape: ['#2ee6ff', '#b4ff39', '#ff6a3d', '#ff3d6e', '#facc15', '#c084fc', '#ffffff', '#0d0f14'],
};

/** A random but tasteful look: dark or light frame, accent that is not the frame colour */
export function randomLook(rand = Math.random): Pick<BikeLook, 'frame' | 'accent' | 'rim' | 'tape'> {
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const frame = pick(SWATCHES.frame);
  const accent = pick(SWATCHES.accent.filter((c) => c !== frame));
  const rim = rand() < 0.75 ? pick(['#15171c', '#2a2e36']) : pick(SWATCHES.rim);
  const tape = rand() < 0.5 ? accent : pick(SWATCHES.tape.filter((c) => c !== frame));
  return { frame, accent, rim, tape };
}
