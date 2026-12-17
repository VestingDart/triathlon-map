// Snap-to-road routing with graceful fallback. Uses public open routing services
// (BRouter, OSRM by FOSSGIS). If they are unreachable the waypoints are joined by straight lines.

import type { LngLat, LngLatEle, RoutingMode } from '@/types';

export interface RouteLeg {
  coords: LngLatEle[];
  provider: 'brouter' | 'osrm' | 'gerade';
}

const TIMEOUT = 12_000;

async function fetchJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { signal: ctrl.signal, mode: 'cors' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const BROUTER_PROFILE: Record<Exclude<RoutingMode, 'straight'>, string> = {
  road: 'fastbike',
  gravel: 'trekking',
  foot: 'hiking-mountain',
};

const OSRM_PROFILE: Record<Exclude<RoutingMode, 'straight'>, string> = {
  road: 'routed-bike',
  gravel: 'routed-bike',
  foot: 'routed-foot',
};

async function viaBRouter(a: LngLat, b: LngLat, mode: Exclude<RoutingMode, 'straight'>): Promise<LngLatEle[]> {
  const ll = `${a[0].toFixed(6)},${a[1].toFixed(6)}|${b[0].toFixed(6)},${b[1].toFixed(6)}`;
  const url = `https://brouter.de/brouter?lonlats=${encodeURIComponent(ll)}&profile=${BROUTER_PROFILE[mode]}&alternativeidx=0&format=geojson`;
  const json = await fetchJson(url);
  const coords = json?.features?.[0]?.geometry?.coordinates as number[][] | undefined;
  if (!coords?.length) throw new Error('BRouter: leere Antwort');
  return coords.map((c) => [c[0], c[1], typeof c[2] === 'number' ? c[2] : undefined] as LngLatEle);
}

async function viaOsrm(a: LngLat, b: LngLat, mode: Exclude<RoutingMode, 'straight'>): Promise<LngLatEle[]> {
  const url = `https://routing.openstreetmap.de/${OSRM_PROFILE[mode]}/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`;
  const json = await fetchJson(url);
  const coords = json?.routes?.[0]?.geometry?.coordinates as number[][] | undefined;
  if (!coords?.length) throw new Error('OSRM: keine Route');
  return coords.map((c) => [c[0], c[1]] as LngLatEle);
}

const legCache = new Map<string, RouteLeg>();

// When both services fail, further legs are joined straight for a while instead of waiting for
// more failing requests (e.g. offline or blocked by a network policy).
const RETRY_AFTER = 90_000;
let downUntil = 0;
const listeners = new Set<(up: boolean) => void>();

/** false while the routing services are considered unreachable */
export function routingUp(): boolean {
  return Date.now() >= downUntil;
}
function setDown(down: boolean) {
  const was = routingUp();
  downUntil = down ? Date.now() + RETRY_AFTER : 0;
  if (was !== routingUp()) listeners.forEach((l) => l(routingUp()));
}
/** Forget a previous failure so the next leg tries the services again */
export function retryRouting() {
  setDown(false);
}
export function onRoutingStatus(fn: (up: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Route a single leg between two waypoints */
export async function routeLeg(a: LngLat, b: LngLat, mode: RoutingMode): Promise<RouteLeg> {
  const straight: RouteLeg = { coords: [[a[0], a[1]], [b[0], b[1]]], provider: 'gerade' };
  if (mode === 'straight') return straight;
  const key = `${mode}:${a[0].toFixed(5)},${a[1].toFixed(5)}>${b[0].toFixed(5)},${b[1].toFixed(5)}`;
  const cached = legCache.get(key);
  if (cached) return cached;
  if (!routingUp()) return straight;
  let leg: RouteLeg;
  try {
    leg = { coords: await viaBRouter(a, b, mode), provider: 'brouter' };
  } catch {
    try {
      leg = { coords: await viaOsrm(a, b, mode), provider: 'osrm' };
    } catch {
      leg = straight;
    }
  }
  if (leg.provider !== 'gerade') {
    legCache.set(key, leg);
    if (!routingUp()) setDown(false);
  } else setDown(true);
  return leg;
}

/** Concatenate legs into one line (dropping duplicate joint points) */
export function joinLegs(legs: RouteLeg[]): LngLatEle[] {
  const out: LngLatEle[] = [];
  legs.forEach((leg, i) => {
    leg.coords.forEach((c, j) => {
      if (i > 0 && j === 0) return;
      out.push(c);
    });
  });
  return out;
}
