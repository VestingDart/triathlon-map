import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type {
  AthleteProfile,
  BikeLook,
  GearItem,
  Priority,
  Race,
  RaceResult,
  SavedRoute,
  SeasonEntry,
} from '@/types';
import { DEFAULT_PROFILE } from '@/lib/misc';
import { uid } from '@/lib/format';

export type MapStyleId = 'nacht' | 'hell' | 'satellit' | 'rad' | 'topo';
export type ChecklistTemplate = 'sprint' | 'olympic' | 'middle' | 'long';
export type Quality = 'auto' | 'hoch' | 'niedrig';

export interface Settings {
  mapStyle: MapStyleId;
  terrain: boolean;
  globe: boolean;
  hillshade: boolean;
  showCourses: boolean;
  labels: boolean;
  reducedMotion: boolean;
  quality: Quality;
  intro: boolean;
}

export interface NutritionSettings {
  carbsPerHour: number;
  fluidPerHour: number;
  sodiumPerLiter: number;
  gelCarbs: number;
  bottleCarbs: number;
  bottleMl: number;
  caffeine: boolean;
}

export interface ChecklistState {
  template: ChecklistTemplate;
  checked: Record<string, boolean>;
  custom: { id: string; cat: string; label: string }[];
  hidden: string[];
}

export interface AppState {
  profile: AthleteProfile;
  onboarded: boolean;
  settings: Settings;
  season: SeasonEntry[];
  favorites: string[];
  customRaces: Race[];
  routes: SavedRoute[];
  checklist: ChecklistState;
  gear: GearItem[];
  bikeLook: BikeLook;
  results: RaceResult[];
  raceDay: { raceId: string | null; startTime: string };
  nutrition: NutritionSettings;

  setProfile: (p: Partial<AthleteProfile>) => void;
  completeOnboarding: () => void;
  setSettings: (s: Partial<Settings>) => void;

  addToSeason: (raceId: string, priority?: Priority) => void;
  updateSeason: (raceId: string, patch: Partial<SeasonEntry>) => void;
  removeFromSeason: (raceId: string) => void;
  toggleFavorite: (raceId: string) => void;

  addCustomRace: (r: Race) => void;
  updateCustomRace: (id: string, patch: Partial<Race>) => void;
  removeCustomRace: (id: string) => void;

  saveRoute: (r: SavedRoute) => void;
  deleteRoute: (id: string) => void;

  toggleCheck: (id: string) => void;
  setChecklistTemplate: (t: ChecklistTemplate) => void;
  resetChecklist: () => void;
  addCustomCheck: (cat: string, label: string) => void;
  removeCheck: (id: string) => void;
  restoreChecks: () => void;

  upsertGear: (g: GearItem) => void;
  removeGear: (id: string) => void;
  addGearKm: (id: string, km: number) => void;
  serviceGear: (id: string, maintenanceId: string) => void;
  setBikeLook: (l: Partial<BikeLook>) => void;

  upsertResult: (r: RaceResult) => void;
  removeResult: (id: string) => void;
  clearExamples: () => void;

  setRaceDay: (p: Partial<AppState['raceDay']>) => void;
  setNutrition: (p: Partial<NutritionSettings>) => void;

  importData: (data: Partial<AppState>) => void;
  resetAll: () => void;
}

export const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      /* storage unavailable (private mode / sandbox) – keep working in memory */
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

const SAMPLE_GEAR: GearItem[] = [
  {
    id: 'gear-tt',
    name: 'Zeitfahrrad',
    kind: 'rad',
    brand: 'Mein Tri-Bike',
    since: '2025-03-01',
    km: 4380,
    example: true,
    maintenance: [
      { id: 'chain', label: 'Kette wechseln', everyKm: 3500, lastKm: 1200 },
      { id: 'tires', label: 'Reifen prüfen / wechseln', everyKm: 4000, lastKm: 900 },
      { id: 'service', label: 'Inspektion', everyKm: 5000, lastKm: 0 },
    ],
  },
  { id: 'gear-shoe', name: 'Wettkampf-Laufschuh', kind: 'laufschuh', brand: 'Carbonschuh', since: '2026-04-10', km: 312, maxKm: 450, example: true },
  { id: 'gear-shoe2', name: 'Trainingsschuh', kind: 'laufschuh', brand: 'Daily Trainer', since: '2025-11-02', km: 655, maxKm: 800, example: true },
  { id: 'gear-neo', name: 'Neoprenanzug', kind: 'neo', brand: 'Fullsleeve', since: '2024-05-20', km: 86, example: true },
];

const SAMPLE_RESULTS: RaceResult[] = [
  {
    id: 'res-sample-1',
    name: 'Stadt-Triathlon (Beispiel)',
    date: '2025-07-13',
    cat: 'olympic',
    swim: 27 * 60 + 40,
    t1: 2 * 60 + 31,
    bike: 68 * 60 + 12,
    t2: 1 * 60 + 18,
    run: 44 * 60 + 5,
    total: 27 * 60 + 40 + 2 * 60 + 31 + 68 * 60 + 12 + 1 * 60 + 18 + 44 * 60 + 5,
    placeAk: 14,
    ak: 'M35',
    example: true,
  },
  {
    id: 'res-sample-2',
    name: 'Mitteldistanz am See (Beispiel)',
    date: '2026-06-07',
    cat: 'middle',
    swim: 36 * 60 + 2,
    t1: 3 * 60 + 50,
    bike: 2 * 3600 + 41 * 60 + 33,
    t2: 2 * 60 + 9,
    run: 1 * 3600 + 42 * 60 + 18,
    total: 36 * 60 + 2 + 3 * 60 + 50 + 2 * 3600 + 41 * 60 + 33 + 2 * 60 + 9 + 1 * 3600 + 42 * 60 + 18,
    placeAk: 23,
    ak: 'M35',
    example: true,
  },
  {
    id: 'res-sample-3',
    name: 'Volkstriathlon am Stausee (Beispiel)',
    date: '2024-05-26',
    cat: 'sprint',
    swim: 14 * 60 + 52,
    t1: 1 * 60 + 58,
    bike: 36 * 60 + 10,
    t2: 1 * 60 + 5,
    run: 23 * 60 + 40,
    total: 14 * 60 + 52 + 1 * 60 + 58 + 36 * 60 + 10 + 1 * 60 + 5 + 23 * 60 + 40,
    placeAk: 6,
    ak: 'M30',
    example: true,
  },
  {
    id: 'res-sample-4',
    name: 'City-Triathlon (Beispiel)',
    date: '2024-08-18',
    cat: 'olympic',
    swim: 29 * 60 + 55,
    t1: 2 * 60 + 48,
    bike: 72 * 60 + 40,
    t2: 1 * 60 + 31,
    run: 47 * 60 + 20,
    total: 29 * 60 + 55 + 2 * 60 + 48 + 72 * 60 + 40 + 1 * 60 + 31 + 47 * 60 + 20,
    placeAk: 19,
    ak: 'M30',
    example: true,
  },
  {
    id: 'res-sample-5',
    name: 'Olympische Distanz im Park (Beispiel)',
    date: '2026-05-17',
    cat: 'olympic',
    swim: 26 * 60 + 58,
    t1: 2 * 60 + 12,
    bike: 66 * 60 + 5,
    t2: 1 * 60 + 9,
    run: 42 * 60 + 51,
    total: 26 * 60 + 58 + 2 * 60 + 12 + 66 * 60 + 5 + 1 * 60 + 9 + 42 * 60 + 51,
    placeAk: 3,
    ak: 'M35',
    notes: 'Erstes AK-Podium! Rad kontrolliert, Lauf negativ gesplittet.',
    example: true,
  },
];

const initial = {
  profile: DEFAULT_PROFILE,
  onboarded: false,
  settings: {
    mapStyle: 'nacht',
    terrain: true,
    globe: true,
    hillshade: true,
    showCourses: true,
    labels: false,
    reducedMotion: false,
    quality: 'auto',
    intro: true,
  } as Settings,
  season: [] as SeasonEntry[],
  favorites: [] as string[],
  customRaces: [] as Race[],
  routes: [] as SavedRoute[],
  checklist: { template: 'middle', checked: {}, custom: [], hidden: [] } as ChecklistState,
  gear: SAMPLE_GEAR,
  bikeLook: { frame: '#0d0f14', accent: '#b4ff39', rim: '#15171c', tape: '#2ee6ff', disc: true, triSpoke: true } as BikeLook,
  results: SAMPLE_RESULTS,
  raceDay: { raceId: null as string | null, startTime: '07:00' },
  nutrition: {
    carbsPerHour: 80,
    fluidPerHour: 700,
    sodiumPerLiter: 700,
    gelCarbs: 25,
    bottleCarbs: 60,
    bottleMl: 750,
    caffeine: true,
  } as NutritionSettings,
};

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      ...initial,

      setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),
      completeOnboarding: () => set({ onboarded: true }),
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),

      addToSeason: (raceId, priority) =>
        set((s) => {
          if (s.season.some((e) => e.raceId === raceId)) return s;
          const hasA = s.season.some((e) => e.priority === 'A');
          const prio: Priority = priority ?? (hasA ? 'B' : 'A');
          return { season: [...s.season, { raceId, priority: prio, status: 'geplant', addedAt: Date.now() }] };
        }),
      updateSeason: (raceId, patch) =>
        set((s) => ({ season: s.season.map((e) => (e.raceId === raceId ? { ...e, ...patch } : e)) })),
      removeFromSeason: (raceId) => set((s) => ({ season: s.season.filter((e) => e.raceId !== raceId) })),
      toggleFavorite: (raceId) =>
        set((s) => ({
          favorites: s.favorites.includes(raceId) ? s.favorites.filter((f) => f !== raceId) : [...s.favorites, raceId],
        })),

      addCustomRace: (r) => set((s) => ({ customRaces: [...s.customRaces, { ...r, custom: true }] })),
      updateCustomRace: (id, patch) =>
        set((s) => ({ customRaces: s.customRaces.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
      removeCustomRace: (id) =>
        set((s) => ({
          customRaces: s.customRaces.filter((r) => r.id !== id),
          season: s.season.filter((e) => e.raceId !== id),
        })),

      saveRoute: (r) =>
        set((s) => {
          const exists = s.routes.some((x) => x.id === r.id);
          return { routes: exists ? s.routes.map((x) => (x.id === r.id ? r : x)) : [r, ...s.routes] };
        }),
      deleteRoute: (id) => set((s) => ({ routes: s.routes.filter((r) => r.id !== id) })),

      toggleCheck: (id) =>
        set((s) => ({ checklist: { ...s.checklist, checked: { ...s.checklist.checked, [id]: !s.checklist.checked[id] } } })),
      setChecklistTemplate: (t) => set((s) => ({ checklist: { ...s.checklist, template: t } })),
      resetChecklist: () => set((s) => ({ checklist: { ...s.checklist, checked: {} } })),
      addCustomCheck: (cat, label) =>
        set((s) => ({ checklist: { ...s.checklist, custom: [...s.checklist.custom, { id: uid('chk'), cat, label }] } })),
      removeCheck: (id) =>
        set((s) => ({
          checklist: {
            ...s.checklist,
            custom: s.checklist.custom.filter((c) => c.id !== id),
            hidden: s.checklist.custom.some((c) => c.id === id) ? s.checklist.hidden : [...s.checklist.hidden, id],
          },
        })),
      restoreChecks: () => set((s) => ({ checklist: { ...s.checklist, hidden: [] } })),

      upsertGear: (g) =>
        set((s) => ({ gear: s.gear.some((x) => x.id === g.id) ? s.gear.map((x) => (x.id === g.id ? g : x)) : [...s.gear, g] })),
      removeGear: (id) => set((s) => ({ gear: s.gear.filter((g) => g.id !== id) })),
      addGearKm: (id, km) =>
        set((s) => ({ gear: s.gear.map((g) => (g.id === id ? { ...g, km: Math.max(0, Math.round((g.km + km) * 10) / 10) } : g)) })),
      serviceGear: (id, mid) =>
        set((s) => ({
          gear: s.gear.map((g) =>
            g.id === id ? { ...g, maintenance: g.maintenance?.map((m) => (m.id === mid ? { ...m, lastKm: g.km } : m)) } : g,
          ),
        })),
      setBikeLook: (l) => set((s) => ({ bikeLook: { ...s.bikeLook, ...l } })),

      upsertResult: (r) =>
        set((s) => ({
          results: s.results.some((x) => x.id === r.id) ? s.results.map((x) => (x.id === r.id ? r : x)) : [...s.results, r],
        })),
      removeResult: (id) => set((s) => ({ results: s.results.filter((r) => r.id !== id) })),
      clearExamples: () =>
        set((s) => ({ results: s.results.filter((r) => !r.example), gear: s.gear.filter((g) => !g.example) })),

      setRaceDay: (p) => set((s) => ({ raceDay: { ...s.raceDay, ...p } })),
      setNutrition: (p) => set((s) => ({ nutrition: { ...s.nutrition, ...p } })),

      importData: (data) =>
        set((s) => ({
          ...s,
          ...pickPersisted(data),
          profile: { ...s.profile, ...(data.profile ?? {}) },
          settings: { ...s.settings, ...(data.settings ?? {}) },
        })),
      resetAll: () => set({ ...initial, gear: [], results: [] }),
    }),
    {
      name: 'triatlas-v1',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => pickPersisted(s),
    },
  ),
);

const PERSIST_KEYS = [
  'profile', 'onboarded', 'settings', 'season', 'favorites', 'customRaces', 'routes', 'checklist', 'gear', 'bikeLook',
  'results', 'raceDay', 'nutrition',
] as const;

function pickPersisted(s: Partial<AppState>) {
  const out: Record<string, unknown> = {};
  for (const k of PERSIST_KEYS) if (s[k] !== undefined) out[k] = s[k];
  return out as Partial<AppState>;
}

export function exportData(): string {
  const s = useApp.getState();
  return JSON.stringify({ app: 'TriAtlas', version: 1, exportedAt: new Date().toISOString(), data: pickPersisted(s) }, null, 2);
}
