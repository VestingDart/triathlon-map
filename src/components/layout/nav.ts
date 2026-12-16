import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  CalendarRange,
  Calculator,
  ChartNoAxesCombined,
  Dumbbell,
  FlagTriangleRight,
  Gauge,
  MapPinned,
  Route,
  Trophy,
  UserRound,
  Wrench,
} from 'lucide-react';
import type { PageId } from '@/lib/hooks';

export interface NavItem {
  id: PageId;
  label: string;
  short?: string;
  icon: LucideIcon;
  group: 'start' | 'entdecken' | 'planen' | 'werkzeuge' | 'ich';
  color: string;
  desc: string;
  preview?: boolean;
}

export const NAV: NavItem[] = [
  { id: 'cockpit', label: 'Cockpit', icon: Gauge, group: 'start', color: '#2ee6ff', desc: 'Dein Überblick: Countdown, Saison, Highlights' },
  { id: 'karte', label: 'Rennkarte', short: 'Karte', icon: MapPinned, group: 'entdecken', color: '#2ee6ff', desc: 'Rennen weltweit entdecken, filtern, 3D-Strecken' },
  { id: 'strecken', label: 'Strecken', icon: Route, group: 'entdecken', color: '#b4ff39', desc: 'Routen planen, GPX, Höhenprofil, Fahrzeit' },
  { id: 'saison', label: 'Saison', icon: CalendarRange, group: 'planen', color: '#b4ff39', desc: 'A/B/C-Rennen, Zeitachse, Periodisierung' },
  { id: 'raceday', label: 'Race Day', icon: FlagTriangleRight, group: 'planen', color: '#ff6a3d', desc: 'Checkliste, Zeitplan, Verpflegungsplan' },
  { id: 'training', label: 'Training', icon: Dumbbell, group: 'planen', color: '#c084fc', desc: 'Trainingsplan – Vorschau', preview: true },
  { id: 'tools', label: 'Rechner', short: 'Rechner', icon: Calculator, group: 'werkzeuge', color: '#facc15', desc: 'Splits, Pace, Watt, Zonen, Ernährung …' },
  { id: 'wissen', label: 'Wissen', icon: BookOpen, group: 'werkzeuge', color: '#93c5fd', desc: 'Glossar, Regeln, Tipps, Geschichte' },
  { id: 'garage', label: 'Garage', icon: Wrench, group: 'ich', color: '#b4ff39', desc: '3D-Rad, Material & Wartung' },
  { id: 'erfolge', label: 'Erfolge', icon: Trophy, group: 'ich', color: '#facc15', desc: 'Ergebnisse, Bestzeiten, Medaillen' },
  { id: 'analyse', label: 'Analyse', icon: ChartNoAxesCombined, group: 'ich', color: '#c084fc', desc: 'Leistungsanalyse – Vorschau', preview: true },
  { id: 'profil', label: 'Profil', icon: UserRound, group: 'ich', color: '#9aa7c2', desc: 'Athletendaten, Einstellungen, Backup' },
];

export const NAV_GROUPS: { id: NavItem['group']; label: string }[] = [
  { id: 'start', label: 'Start' },
  { id: 'entdecken', label: 'Entdecken' },
  { id: 'planen', label: 'Planen' },
  { id: 'werkzeuge', label: 'Werkzeuge' },
  { id: 'ich', label: 'Ich' },
];

export const MOBILE_TABS: PageId[] = ['cockpit', 'karte', 'saison', 'tools'];

export const navItem = (id: PageId) => NAV.find((n) => n.id === id)!;
