import type { ChecklistTemplate } from '@/store/app';

export interface CheckItem {
  id: string;
  label: string;
  cat: CheckCategory;
  tpl: ChecklistTemplate[];
  note?: string;
}

export type CheckCategory = 'schwimmen' | 'rad' | 'laufen' | 'wechsel' | 'verpflegung' | 'orga' | 'pflege' | 'danach';

export const CHECK_CATEGORIES: { id: CheckCategory; label: string; color: string }[] = [
  { id: 'schwimmen', label: 'Schwimmen', color: '#2ee6ff' },
  { id: 'rad', label: 'Rad', color: '#b4ff39' },
  { id: 'laufen', label: 'Laufen', color: '#ff6a3d' },
  { id: 'wechsel', label: 'Wechselzone', color: '#c084fc' },
  { id: 'verpflegung', label: 'Verpflegung', color: '#facc15' },
  { id: 'orga', label: 'Dokumente & Orga', color: '#93c5fd' },
  { id: 'pflege', label: 'Pflege & Gesundheit', color: '#f9a8d4' },
  { id: 'danach', label: 'Nach dem Rennen', color: '#9aa7c2' },
];

const ALL: ChecklistTemplate[] = ['sprint', 'olympic', 'middle', 'long'];
const OD_UP: ChecklistTemplate[] = ['olympic', 'middle', 'long'];
const MID_UP: ChecklistTemplate[] = ['middle', 'long'];
const LONG: ChecklistTemplate[] = ['long'];

export const CHECK_ITEMS: CheckItem[] = [
  // Schwimmen
  { id: 'neo', label: 'Neoprenanzug', cat: 'schwimmen', tpl: ALL, note: 'Auf Risse prüfen, ggf. Gleitmittel' },
  { id: 'goggles', label: 'Schwimmbrille (klar + getönt)', cat: 'schwimmen', tpl: ALL },
  { id: 'goggles2', label: 'Ersatz-Schwimmbrille', cat: 'schwimmen', tpl: ALL },
  { id: 'cap', label: 'Badekappe vom Veranstalter', cat: 'schwimmen', tpl: ALL },
  { id: 'antichafe', label: 'Anti-Scheuer-Gel für Nacken & Achseln', cat: 'schwimmen', tpl: ALL },
  { id: 'swimskin', label: 'Swimskin (falls Neoverbot)', cat: 'schwimmen', tpl: MID_UP },
  { id: 'earplugs', label: 'Ohrstöpsel / Nasenklammer', cat: 'schwimmen', tpl: ALL, note: 'optional' },
  { id: 'warmclothes', label: 'Alter Pulli & Flip-Flops für den Weg zum Start', cat: 'schwimmen', tpl: ALL },

  // Rad
  { id: 'bike', label: 'Rad gecheckt (Bremsen, Schaltung, Schrauben)', cat: 'rad', tpl: ALL },
  { id: 'tyres', label: 'Reifendruck eingestellt', cat: 'rad', tpl: ALL },
  { id: 'helmet', label: 'Helm (mit Startnummer-Aufkleber)', cat: 'rad', tpl: ALL },
  { id: 'bikeshoes', label: 'Radschuhe', cat: 'rad', tpl: ALL },
  { id: 'glasses', label: 'Sonnenbrille', cat: 'rad', tpl: ALL },
  { id: 'pump', label: 'Standpumpe', cat: 'rad', tpl: ALL },
  { id: 'repair', label: 'Ersatzschlauch, Reifenheber, CO₂ / Pannenspray', cat: 'rad', tpl: ALL },
  { id: 'multitool', label: 'Multitool', cat: 'rad', tpl: OD_UP },
  { id: 'bottles', label: 'Trinkflaschen gefüllt', cat: 'rad', tpl: ALL },
  { id: 'computer', label: 'Radcomputer / Uhr geladen', cat: 'rad', tpl: ALL },
  { id: 'bento', label: 'Oberrohrtasche / Gels am Rahmen', cat: 'rad', tpl: MID_UP },
  { id: 'gears', label: 'Leichten Gang für den Start eingelegt', cat: 'rad', tpl: ALL },

  // Laufen
  { id: 'runshoes', label: 'Laufschuhe mit Schnellschnürung', cat: 'laufen', tpl: ALL },
  { id: 'socks', label: 'Socken', cat: 'laufen', tpl: OD_UP },
  { id: 'visor', label: 'Kappe / Visor', cat: 'laufen', tpl: ALL },
  { id: 'racebelt', label: 'Startnummernband', cat: 'laufen', tpl: ALL },
  { id: 'runfuel', label: 'Gels & Salz für den Lauf', cat: 'laufen', tpl: MID_UP },

  // Wechselzone
  { id: 'towel', label: 'Kleines Handtuch', cat: 'wechsel', tpl: ALL },
  { id: 'bags', label: 'Wechselbeutel gepackt & beschriftet', cat: 'wechsel', tpl: MID_UP },
  { id: 'specialneeds', label: 'Special-Needs-Beutel (Rad & Lauf)', cat: 'wechsel', tpl: LONG },
  { id: 'sunscreen', label: 'Sonnencreme (wasserfest)', cat: 'wechsel', tpl: ALL },
  { id: 'vaseline', label: 'Vaseline für Füße & Reibestellen', cat: 'wechsel', tpl: MID_UP },
  { id: 'walkthrough', label: 'Wege in der Wechselzone abgelaufen', cat: 'wechsel', tpl: ALL, note: 'Swim in → Rad → Bike out · Bike in → Lauf out' },

  // Verpflegung
  { id: 'breakfast', label: 'Erprobtes Frühstück ~3 h vor dem Start', cat: 'verpflegung', tpl: ALL },
  { id: 'gels', label: 'Gels / Riegel laut Ernährungsplan', cat: 'verpflegung', tpl: OD_UP },
  { id: 'drinkmix', label: 'Kohlenhydrat- / Elektrolytpulver', cat: 'verpflegung', tpl: ALL },
  { id: 'caffeine', label: 'Koffein-Gels (im Training getestet)', cat: 'verpflegung', tpl: MID_UP },
  { id: 'salt', label: 'Salztabletten', cat: 'verpflegung', tpl: MID_UP },
  { id: 'prerace', label: 'Snack & Flasche für die Wartezeit', cat: 'verpflegung', tpl: ALL },

  // Orga
  { id: 'idcard', label: 'Ausweis & Lizenz / Tageslizenz', cat: 'orga', tpl: ALL },
  { id: 'documents', label: 'Startunterlagen & Anmeldebestätigung', cat: 'orga', tpl: ALL },
  { id: 'numbers', label: 'Startnummern angebracht (Rad, Helm, Lauf)', cat: 'orga', tpl: ALL },
  { id: 'chip', label: 'Zeitmess-Chip mit Klettband', cat: 'orga', tpl: ALL },
  { id: 'briefing', label: 'Wettkampfbesprechung & Zeitplan gelesen', cat: 'orga', tpl: ALL },
  { id: 'rules', label: 'Regeln gecheckt (Windschatten, Neo, Müll)', cat: 'orga', tpl: ALL },
  { id: 'money', label: 'Bargeld / Karte', cat: 'orga', tpl: ALL },
  { id: 'phone', label: 'Handy & Ladekabel', cat: 'orga', tpl: ALL },

  // Pflege
  { id: 'meds', label: 'Persönliche Medikamente', cat: 'pflege', tpl: ALL },
  { id: 'blister', label: 'Blasenpflaster & Tape', cat: 'pflege', tpl: ALL },
  { id: 'chamois', label: 'Sitzcreme', cat: 'pflege', tpl: MID_UP },
  { id: 'hair', label: 'Haargummis / Stirnband', cat: 'pflege', tpl: ALL },

  // Danach
  { id: 'dry', label: 'Trockene, warme Kleidung', cat: 'danach', tpl: ALL },
  { id: 'slides', label: 'Badelatschen', cat: 'danach', tpl: ALL },
  { id: 'recovery', label: 'Recovery-Drink & Snack', cat: 'danach', tpl: ALL },
  { id: 'wetbag', label: 'Beutel für nasse Sachen', cat: 'danach', tpl: ALL },
];

export const TEMPLATE_LABEL: Record<ChecklistTemplate, string> = {
  sprint: 'Sprint',
  olympic: 'Olympisch',
  middle: 'Mitteldistanz',
  long: 'Langdistanz',
};
