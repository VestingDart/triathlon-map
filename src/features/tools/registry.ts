import type { LucideIcon } from 'lucide-react';
import { Bike, Cog, Droplets, Footprints, Layers, Shirt, Timer, Utensils, Waves } from 'lucide-react';

export type ToolId = 'splits' | 'pace' | 'swim' | 'power' | 'zones' | 'nutrition' | 'sweat' | 'gears' | 'wetsuit';

export interface ToolMeta {
  id: ToolId;
  label: string;
  desc: string;
  icon: LucideIcon;
  color: string;
  keywords: string;
}

export const TOOLS: ToolMeta[] = [
  { id: 'splits', label: 'Renn-Splits', desc: 'Zielzeit aufteilen & Prognose aus deinem Profil', icon: Timer, color: '#ffffff', keywords: 'zielzeit prognose split wechsel gesamtzeit' },
  { id: 'pace', label: 'Pace & VDOT', desc: 'Pace ↔ Tempo, Laufprognosen, Trainingstempi', icon: Footprints, color: '#ff6a3d', keywords: 'lauf pace tempo vdot riegel marathon halbmarathon 10k' },
  { id: 'swim', label: 'Schwimmen & CSS', desc: 'CSS-Test, Pace pro 100 m, Schwimmzeiten', icon: Waves, color: '#2ee6ff', keywords: 'schwimmen css 100m pace schwelle' },
  { id: 'power', label: 'Watt & Aero', desc: 'Leistung ↔ Geschwindigkeit, Aero- und Gewichtsgewinn', icon: Bike, color: '#b4ff39', keywords: 'watt leistung geschwindigkeit cda aero gewicht rad' },
  { id: 'zones', label: 'Trainingszonen', desc: 'Watt-, Puls-, Lauf- und Schwimmzonen', icon: Layers, color: '#c084fc', keywords: 'zonen puls herzfrequenz ftp lthr schwelle' },
  { id: 'nutrition', label: 'Verpflegung', desc: 'Kohlenhydrate, Flüssigkeit & Natrium pro Stunde', icon: Utensils, color: '#facc15', keywords: 'ernährung verpflegung gel kohlenhydrate natrium trinken' },
  { id: 'sweat', label: 'Schweißrate', desc: 'Flüssigkeitsverlust aus Wiegetest berechnen', icon: Droplets, color: '#38bdf8', keywords: 'schweiß schweissrate flüssigkeit trinken gewicht' },
  { id: 'gears', label: 'Übersetzung', desc: 'Gang, Kadenz und Geschwindigkeit', icon: Cog, color: '#a3e635', keywords: 'übersetzung kettenblatt ritzel kadenz gang' },
  { id: 'wetsuit', label: 'Neopren-Check', desc: 'Neo-Regeln nach Wassertemperatur', icon: Shirt, color: '#22d3ee', keywords: 'neopren neo wassertemperatur regel' },
];

export const toolMeta = (id: string | null | undefined) => TOOLS.find((t) => t.id === id);
