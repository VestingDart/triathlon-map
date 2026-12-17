// ---------------------------------------------------------------------------
//  Route planner state: waypoints, per-leg routing, undo/redo and persistence.
//  A route is a list of waypoints; between two waypoints lies a leg whose
//  geometry comes from a routing service, a straight line or an import ("fix").
//  Legs are reused as long as their endpoints and mode stay the same, so
//  moving one waypoint only re-routes the two legs that touch it.
// ---------------------------------------------------------------------------

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { LngLat, LngLatEle, RoutingMode, SavedRoute, Sport } from '@/types';
import { routeLeg, retryRouting } from '@/lib/routing';
import { haversine, simplify } from '@/lib/geo';
import { safeStorage } from '@/store/app';

export type LegMode = RoutingMode | 'fix';
export type LegProvider = 'brouter' | 'osrm' | 'gerade' | 'fix' | 'saved' | 'pending';

export interface PlanLeg {
  a: LngLat;
  b: LngLat;
  mode: LegMode;
  provider: LegProvider;
  coords: LngLatEle[];
}

export type DraftSource = 'planner' | 'gpx' | 'course';

export interface Draft {
  /** id of the saved route this draft edits (null = new route) */
  id: string | null;
  name: string;
  sport: Sport;
  /** routing mode for new legs */
  routing: RoutingMode;
  waypoints: LngLat[];
  modes: LegMode[];
  legs: PlanLeg[];
  source: DraftSource;
  notes: string;
  /** changes since the last load or save */
  dirty: boolean;
}

export type LineStyle = 'sport' | 'grade';

export const SPORT_COLOR: Record<Sport, string> = { bike: '#b4ff39', run: '#ff6a3d', swim: '#2ee6ff' };
export const SPORT_LABEL: Record<Sport, string> = { bike: 'Rad', run: 'Laufen', swim: 'Schwimmen' };
export const DEFAULT_ROUTING: Record<Sport, RoutingMode> = { bike: 'road', run: 'foot', swim: 'straight' };
export const ROUTING_LABEL: Record<RoutingMode, string> = {
  road: 'Straße',
  gravel: 'Gravel',
  foot: 'Wege',
  straight: 'Luftlinie',
};

export const EMPTY_DRAFT: Draft = {
  id: null,
  name: '',
  sport: 'bike',
  routing: 'road',
  waypoints: [],
  modes: [],
  legs: [],
  source: 'planner',
  notes: '',
  dirty: false,
};

const r5 = (n: number) => n.toFixed(5);
const endKey = (a: LngLat, b: LngLat) => `${r5(a[0])},${r5(a[1])}>${r5(b[0])},${r5(b[1])}`;
const legKey = (l: Pick<PlanLeg, 'a' | 'b' | 'mode'>) => `${l.mode}|${endKey(l.a, l.b)}`;
const samePoint = (a: LngLat, b: LngLat) => r5(a[0]) === r5(b[0]) && r5(a[1]) === r5(b[1]);

function straightLeg(a: LngLat, b: LngLat, mode: LegMode, provider: LegProvider): PlanLeg {
  return { a, b, mode, provider, coords: [[a[0], a[1]], [b[0], b[1]]] };
}

/** Build the legs for `waypoints` from known legs; unknown routed legs become `pending`. */
function reconcile(waypoints: LngLat[], modes: LegMode[], pool: PlanLeg[], fallback: RoutingMode) {
  const byKey = new Map<string, PlanLeg>();
  for (const l of pool) {
    const k = legKey(l);
    // prefer resolved legs over pending ones with the same key
    if (!byKey.has(k) || byKey.get(k)!.provider === 'pending') byKey.set(k, l);
  }
  const legs: PlanLeg[] = [];
  const outModes: LegMode[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    let mode: LegMode = modes[i] ?? fallback;
    let leg = byKey.get(legKey({ a, b, mode }));
    if (!leg && mode === 'fix') {
      mode = fallback;
      leg = byKey.get(legKey({ a, b, mode }));
    }
    if (!leg) leg = mode === 'straight' ? straightLeg(a, b, mode, 'gerade') : straightLeg(a, b, mode, 'pending');
    legs.push(leg);
    outModes.push(mode);
  }
  return { legs, modes: outModes };
}

/** Concatenate legs into one line, dropping duplicate joints */
export function joinPlanLegs(legs: PlanLeg[]): LngLatEle[] {
  const out: LngLatEle[] = [];
  legs.forEach((leg, i) => {
    leg.coords.forEach((c, j) => {
      if (i > 0 && j === 0 && out.length) {
        const prev = out[out.length - 1];
        if (Math.abs(prev[0] - c[0]) < 1e-7 && Math.abs(prev[1] - c[1]) < 1e-7) return;
      }
      out.push(c);
    });
  });
  return out;
}

const reverseLeg = (l: PlanLeg): PlanLeg => ({ ...l, a: l.b, b: l.a, coords: [...l.coords].reverse() });

// ---------------------------------------------------------------------------
//  Store
// ---------------------------------------------------------------------------
type Change = Partial<Omit<Draft, 'legs'>> & { pool?: PlanLeg[] };

interface PlannerState {
  draft: Draft;
  past: Draft[];
  future: Draft[];
  selected: number | null;
  lineStyle: LineStyle;
  /** % FTP for the bike time estimate */
  bikeIntensity: number;
  runEffort: 'locker' | 'mittel' | 'zuegig' | 'schwelle';
  swimEffort: 'locker' | 'ausdauer' | 'wettkampf';
  bikeKind: 'tt' | 'road' | 'gravel';

  addWaypoint: (p: LngLat) => void;
  insertWaypoint: (index: number, p: LngLat) => void;
  moveWaypoint: (index: number, p: LngLat) => void;
  removeWaypoint: (index: number) => void;
  reverse: () => void;
  outAndBack: () => void;
  closeLoop: () => void;
  clearWaypoints: () => void;
  rerouteAll: () => void;
  setLegMode: (index: number, mode: RoutingMode) => void;
  retryFailed: () => void;
  newRoute: () => void;
  load: (draft: Draft) => void;
  setRouting: (mode: RoutingMode) => void;
  setSport: (sport: Sport) => void;
  setMeta: (patch: Partial<Pick<Draft, 'name' | 'notes'>>) => void;
  markSaved: (id: string, name?: string) => void;
  /** forget the link to a saved route (e.g. after it was deleted) */
  detach: () => void;
  undo: () => void;
  redo: () => void;
  select: (i: number | null) => void;
  setPrefs: (p: Partial<Pick<PlannerState, 'lineStyle' | 'bikeIntensity' | 'runEffort' | 'swimEffort' | 'bikeKind'>>) => void;
}

const HISTORY = 80;

export const usePlanner = create<PlannerState>()(
  persist(
    (set, get) => {
      /** Apply a change to the draft, rebuild the legs and remember the previous state for undo */
      const edit = (change: (d: Draft) => Change | null, history = true) => {
        const cur = get().draft;
        const ch = change(cur);
        if (!ch) return;
        const { pool = [], ...rest } = ch;
        const waypoints = rest.waypoints ?? cur.waypoints;
        const routing = rest.routing ?? cur.routing;
        const { legs, modes } = reconcile(waypoints, rest.modes ?? cur.modes, [...cur.legs, ...pool], routing);
        const next: Draft = { ...cur, ...rest, waypoints, modes, legs, dirty: true };
        set((s) => ({
          draft: next,
          past: history ? [...s.past, cur].slice(-HISTORY) : s.past,
          future: history ? [] : s.future,
          selected: s.selected != null && s.selected >= waypoints.length ? null : s.selected,
        }));
        resolvePending();
      };

      return {
        draft: EMPTY_DRAFT,
        past: [],
        future: [],
        selected: null,
        lineStyle: 'sport',
        bikeIntensity: 68,
        runEffort: 'locker',
        swimEffort: 'ausdauer',
        bikeKind: 'road',

        addWaypoint: (p) =>
          edit((d) => ({
            waypoints: [...d.waypoints, p],
            modes: d.waypoints.length ? [...d.modes, d.routing] : d.modes,
          })),

        insertWaypoint: (index, p) =>
          edit((d) => {
            if (index <= 0 || index >= d.waypoints.length) return null;
            const m0 = d.modes[index - 1];
            const m: LegMode = !m0 || m0 === 'fix' ? d.routing : m0;
            return {
              waypoints: [...d.waypoints.slice(0, index), p, ...d.waypoints.slice(index)],
              modes: [...d.modes.slice(0, index - 1), m, m, ...d.modes.slice(index)],
            };
          }),

        moveWaypoint: (index, p) =>
          edit((d) => {
            if (!d.waypoints[index] || samePoint(d.waypoints[index], p)) return null;
            const waypoints = d.waypoints.slice();
            waypoints[index] = p;
            const modes = d.modes.map((m, j) => (m === 'fix' && (j === index - 1 || j === index) ? d.routing : m));
            return { waypoints, modes };
          }),

        removeWaypoint: (index) =>
          edit((d) => {
            const n = d.waypoints.length;
            if (index < 0 || index >= n) return null;
            const waypoints = d.waypoints.filter((_, i) => i !== index);
            let modes: LegMode[];
            if (index === 0) modes = d.modes.slice(1);
            else if (index === n - 1) modes = d.modes.slice(0, -1);
            else {
              const merged = [d.modes[index - 1], d.modes[index]].find((m) => m && m !== 'fix') ?? d.routing;
              modes = [...d.modes.slice(0, index - 1), merged as LegMode, ...d.modes.slice(index + 1)];
            }
            return { waypoints, modes };
          }),

        reverse: () =>
          edit((d) => {
            if (d.waypoints.length < 2) return null;
            return {
              waypoints: [...d.waypoints].reverse(),
              modes: [...d.modes].reverse(),
              pool: d.legs.filter((l) => l.provider !== 'pending').map(reverseLeg),
            };
          }),

        outAndBack: () =>
          edit((d) => {
            if (d.waypoints.length < 2) return null;
            const back = d.waypoints.slice(0, -1).reverse();
            return {
              waypoints: [...d.waypoints, ...back],
              modes: [...d.modes, ...[...d.modes].reverse()],
              pool: d.legs.filter((l) => l.provider !== 'pending').map(reverseLeg),
            };
          }),

        closeLoop: () =>
          edit((d) => {
            const n = d.waypoints.length;
            if (n < 2 || samePoint(d.waypoints[0], d.waypoints[n - 1])) return null;
            return { waypoints: [...d.waypoints, d.waypoints[0]], modes: [...d.modes, d.routing] };
          }),

        clearWaypoints: () => edit((d) => (d.waypoints.length ? { waypoints: [], modes: [] } : null)),

        rerouteAll: () =>
          edit((d) => {
            if (!d.modes.some((m) => m !== d.routing)) return null;
            return { modes: d.modes.map(() => d.routing) };
          }),

        setLegMode: (index, mode) =>
          edit((d) => {
            if (index < 0 || index >= d.modes.length || d.modes[index] === mode) return null;
            const modes = d.modes.slice();
            modes[index] = mode;
            return { modes };
          }),

        retryFailed: () => {
          retryRouting();
          const failed = (l: PlanLeg) => l.provider === 'gerade' && l.mode !== 'straight' && l.mode !== 'fix';
          set((s) => ({ draft: { ...s.draft, legs: s.draft.legs.map((l) => (failed(l) ? { ...l, provider: 'pending' } : l)) } }));
          resolvePending();
        },

        newRoute: () => {
          const cur = get().draft;
          if (!cur.waypoints.length && !cur.name && !cur.id) return;
          set((s) => ({
            draft: { ...EMPTY_DRAFT, sport: cur.sport, routing: cur.routing },
            past: [...s.past, cur].slice(-HISTORY),
            future: [],
            selected: null,
          }));
        },

        load: (draft) => {
          const cur = get().draft;
          set((s) => ({ draft: { ...draft, dirty: false }, past: [...s.past, cur].slice(-HISTORY), future: [], selected: null }));
          resolvePending();
        },

        setRouting: (routing) => set((s) => ({ draft: { ...s.draft, routing } })),

        setSport: (sport) =>
          set((s) => ({ draft: { ...s.draft, sport, routing: DEFAULT_ROUTING[sport], dirty: s.draft.waypoints.length > 0 || s.draft.dirty } })),

        setMeta: (patch) => set((s) => ({ draft: { ...s.draft, ...patch, dirty: true } })),

        markSaved: (id, name) => set((s) => ({ draft: { ...s.draft, id, name: name ?? s.draft.name, dirty: false } })),

        detach: () => set((s) => ({ draft: { ...s.draft, id: null, dirty: s.draft.waypoints.length > 1 } })),

        undo: () => {
          const { past, draft, future } = get();
          if (!past.length) return;
          set({ draft: past[past.length - 1], past: past.slice(0, -1), future: [draft, ...future].slice(0, HISTORY), selected: null });
          resolvePending();
        },

        redo: () => {
          const { past, draft, future } = get();
          if (!future.length) return;
          set({ draft: future[0], future: future.slice(1), past: [...past, draft].slice(-HISTORY), selected: null });
          resolvePending();
        },

        select: (selected) => set({ selected }),
        setPrefs: (p) => set(p),
      };
    },
    {
      name: 'triatlas-planner',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        draft: s.draft,
        lineStyle: s.lineStyle,
        bikeIntensity: s.bikeIntensity,
        runEffort: s.runEffort,
        swimEffort: s.swimEffort,
        bikeKind: s.bikeKind,
      }),
      onRehydrateStorage: () => () => window.setTimeout(resolvePending, 0),
    },
  ),
);

// ---------------------------------------------------------------------------
//  Background routing of pending legs
// ---------------------------------------------------------------------------
const inflight = new Set<string>();

function resolvePending() {
  const { draft } = usePlanner.getState();
  for (const leg of draft.legs) {
    if (leg.provider !== 'pending' || leg.mode === 'fix') continue;
    const key = legKey(leg);
    if (inflight.has(key)) continue;
    inflight.add(key);
    const mode = leg.mode;
    routeLeg(leg.a, leg.b, mode)
      .then((res) => {
        const patch = (legs: PlanLeg[]) =>
          legs.map((l) => (l.provider === 'pending' && legKey(l) === key ? { ...l, provider: res.provider, coords: res.coords } : l));
        usePlanner.setState((s) => ({
          draft: { ...s.draft, legs: patch(s.draft.legs) },
          past: s.past.map((d) => ({ ...d, legs: patch(d.legs) })),
          future: s.future.map((d) => ({ ...d, legs: patch(d.legs) })),
        }));
      })
      .finally(() => inflight.delete(key));
  }
}

// ---------------------------------------------------------------------------
//  Conversions
// ---------------------------------------------------------------------------

/** A fixed track (GPX import or race course) as a draft with one immutable leg */
export function draftFromTrack(name: string, coords: LngLatEle[], source: DraftSource, sport: Sport = 'bike'): Draft {
  // very dense recordings are thinned (1.5 m tolerance keeps every bend)
  const line = coords.length > 4000 ? simplify(coords, 1.5) : coords;
  const a: LngLat = [line[0][0], line[0][1]];
  const last = line[line.length - 1];
  const b: LngLat = [last[0], last[1]];
  return {
    ...EMPTY_DRAFT,
    name,
    sport,
    routing: DEFAULT_ROUTING[sport],
    waypoints: [a, b],
    modes: ['fix'],
    legs: [{ a, b, mode: 'fix', provider: 'fix', coords: line }],
    source,
  };
}

/** Split a saved route back into legs at its waypoints */
export function draftFromSaved(r: SavedRoute): Draft {
  const wps = r.waypoints;
  const modes: LegMode[] = wps.slice(1).map((_, i) => r.modes?.[i] ?? r.routing);
  const legs: PlanLeg[] = [];
  if (wps.length >= 2 && r.coords.length >= 2) {
    let from = 0;
    for (let i = 1; i < wps.length; i++) {
      let to: number;
      if (i === wps.length - 1) to = r.coords.length - 1;
      else {
        // nearest coordinate to the waypoint, searching forward (routes may pass a point twice)
        to = from;
        let best = Infinity;
        for (let k = from; k < r.coords.length; k++) {
          const d = haversine(r.coords[k], wps[i]);
          if (d < best) {
            best = d;
            to = k;
          }
          if (best < 5 && d > 2000) break;
        }
      }
      const coords = r.coords.slice(from, Math.max(from + 1, to) + 1);
      if (coords.length < 2) coords.push(coords[0]);
      const mode = modes[i - 1];
      legs.push({ a: wps[i - 1], b: wps[i], mode, provider: mode === 'fix' ? 'fix' : 'saved', coords });
      from = to;
    }
  }
  return {
    id: r.id,
    name: r.name,
    sport: r.sport,
    routing: r.routing,
    waypoints: wps,
    modes,
    legs,
    source: r.source ?? 'planner',
    notes: r.notes ?? '',
    dirty: false,
  };
}

/** Number of legs that should have been routed but fell back to a straight line */
export function failedLegs(d: Draft): number {
  return d.legs.filter((l) => l.provider === 'gerade' && l.mode !== 'straight').length;
}
export function pendingLegs(d: Draft): number {
  return d.legs.filter((l) => l.provider === 'pending').length;
}
