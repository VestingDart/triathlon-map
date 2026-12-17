// Geometry helpers for planned tracks: hover projection, km ticks, grade colouring on the map.

import type { ElevationProfile, LngLat, LngLatEle } from '@/types';
import { cumulativeKm, densify, valueAtKm } from '@/lib/geo';
import { gradeColor, gradeSeries } from '@/components/charts/scales';

const RAD = Math.PI / 180;

/** Distance along the line (km) of the point closest to `p` – projects onto segments, not just vertices */
export function nearestKm(line: (LngLat | LngLatEle)[], cum: number[], p: LngLat): { km: number; distM: number } {
  if (line.length === 0) return { km: 0, distM: Infinity };
  if (line.length === 1) return { km: 0, distM: Infinity };
  const kx = 111_320 * Math.cos(p[1] * RAD);
  const ky = 110_540;
  let best = Infinity;
  let bestKm = 0;
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1][0] - p[0]) * kx;
    const ay = (line[i - 1][1] - p[1]) * ky;
    const bx = (line[i][0] - p[0]) * kx;
    const by = (line[i][1] - p[1]) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? -(ax * dx + ay * dy) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d2 = px * px + py * py;
    if (d2 < best) {
      best = d2;
      bestKm = cum[i - 1] + (cum[i] - cum[i - 1]) * t;
    }
  }
  return { km: bestKm, distM: Math.sqrt(best) };
}

/** Sensible spacing of km markers for a route length */
export function kmInterval(totalKm: number): number {
  if (totalKm <= 3) return 0.5;
  if (totalKm <= 12) return 1;
  if (totalKm <= 30) return 5;
  if (totalKm <= 90) return 10;
  if (totalKm <= 220) return 25;
  return 50;
}

/** Cumulative Web-Mercator length – MapLibre's `line-progress` is measured in projected units */
function mercatorCum(line: (LngLat | LngLatEle)[]): number[] {
  const out = new Array<number>(line.length);
  let acc = 0;
  let px = 0;
  let py = 0;
  for (let i = 0; i < line.length; i++) {
    const x = line[i][0] * RAD;
    const y = Math.log(Math.tan(Math.PI / 4 + (line[i][1] * RAD) / 2));
    if (i > 0) acc += Math.hypot(x - px, y - py);
    out[i] = acc;
    px = x;
    py = y;
  }
  return out;
}

/** `line-gradient` expression colouring the route by grade (same classes as the profile chart) */
export function gradeGradient(line: (LngLat | LngLatEle)[], cum: number[], profile: ElevationProfile | null): unknown[] | null {
  if (!profile || line.length < 2 || profile.dist.length < 2) return null;
  const total = cum[cum.length - 1];
  if (total <= 0) return null;
  const mcum = mercatorCum(line);
  const mtotal = mcum[mcum.length - 1] || 1;
  const grades = gradeSeries(profile.dist, profile.ele, Math.max(0.25, total / 400));
  // km → progress via the vertex arrays
  let j = 0;
  const progressAt = (km: number) => {
    while (j < cum.length - 2 && cum[j + 1] < km) j++;
    const seg = cum[j + 1] - cum[j];
    const t = seg > 0 ? Math.min(1, Math.max(0, (km - cum[j]) / seg)) : 0;
    return (mcum[j] + (mcum[j + 1] - mcum[j]) * t) / mtotal;
  };
  const steps = Math.min(600, Math.max(40, Math.round(total / 0.1)));
  const stops: (number | string)[] = [];
  let last = '';
  let lastP = -1;
  for (let s = 0; s < steps; s++) {
    const km = (s / steps) * total;
    const g = valueAtKm(profile.dist, grades, km);
    const c = gradeColor(g);
    if (c === last) continue;
    const p = progressAt(km);
    if (s > 0 && p <= lastP + 1e-6) continue;
    if (s === 0) stops.push(c);
    else stops.push(p, c);
    last = c;
    lastP = p;
  }
  if (stops.length === 1) return ['step', ['line-progress'], stops[0], 1, stops[0]];
  return ['step', ['line-progress'], ...stops];
}

/** Line with elevations taken from the computed profile (for saving and GPX export) */
export function withElevation(line: LngLatEle[], cum: number[], profile: ElevationProfile | null): LngLatEle[] {
  if (!profile) return line.map((c) => (c[2] != null ? [c[0], c[1], Math.round(c[2] * 10) / 10] : [c[0], c[1]]) as LngLatEle);
  return line.map((c, i) => [c[0], c[1], Math.round(valueAtKm(profile.dist, profile.ele, cum[i]) * 10) / 10] as LngLatEle);
}

/**
 * Douglas–Peucker that also keeps elevation detail: a point stays when it deviates more than
 * `tolH` metres sideways or `tolV` metres vertically from the simplified line.
 */
export function simplifyTrack(line: LngLatEle[], tolH: number, tolV: number): LngLatEle[] {
  const n = line.length;
  if (n <= 2) return line.slice();
  const kx = 111_320 * Math.cos(line[0][1] * RAD);
  const ky = 110_540;
  const xs = line.map((p) => p[0] * kx);
  const ys = line.map((p) => p[1] * ky);
  const zs = line.map((p) => (typeof p[2] === 'number' ? p[2] : NaN));
  const hasZ = zs.every(Number.isFinite);
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const ax = xs[s];
    const ay = ys[s];
    const dx = xs[e] - ax;
    const dy = ys[e] - ay;
    const len2 = dx * dx + dy * dy;
    let worst = 1;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      let t = len2 > 0 ? ((xs[i] - ax) * dx + (ys[i] - ay) * dy) / len2 : (i - s) / (e - s);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const h = Math.hypot(ax + t * dx - xs[i], ay + t * dy - ys[i]) / tolH;
      const v = hasZ ? Math.abs(zs[s] + (zs[e] - zs[s]) * t - zs[i]) / tolV : 0;
      const d = h > v ? h : v;
      if (d > worst) {
        worst = d;
        idx = i;
      }
    }
    if (idx >= 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

/** Geometry for saving and GPX export: densified so straight legs keep their real elevation, then thinned */
export function trackForExport(line: LngLatEle[], profile: ElevationProfile | null): LngLatEle[] {
  if (line.length < 2) return line.slice();
  const dense = densify(line, 25);
  const cum = cumulativeKm(dense);
  const withEle = withElevation(dense, cum, profile);
  return simplifyTrack(withEle, 1.5, 1.5);
}

export function lineBounds(line: (LngLat | LngLatEle)[]): [[number, number], [number, number]] | null {
  if (!line.length) return null;
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const p of line) {
    if (p[0] < w) w = p[0];
    if (p[0] > e) e = p[0];
    if (p[1] < s) s = p[1];
    if (p[1] > n) n = p[1];
  }
  return [
    [w, s],
    [e, n],
  ];
}

/** Profile as [km, ele] pairs, down-sampled for sparklines */
export function sparkProfile(profile: ElevationProfile | null, max = 80): [number, number][] {
  if (!profile) return [];
  const n = profile.dist.length;
  const step = Math.max(1, Math.floor(n / max));
  const out: [number, number][] = [];
  for (let i = 0; i < n; i += step) out.push([profile.dist[i], profile.ele[i]]);
  if (out[out.length - 1]?.[0] !== profile.dist[n - 1]) out.push([profile.dist[n - 1], profile.ele[n - 1]]);
  return out;
}

/** Profile from a line whose points all carry elevation (saved routes) – no network needed */
export function sparkFromCoords(coords: LngLatEle[], max = 80): [number, number][] {
  if (coords.length < 2 || coords.some((c) => c[2] == null)) return [];
  const step = Math.max(1, Math.floor(coords.length / max));
  const out: [number, number][] = [];
  let acc = 0;
  let prev = coords[0];
  for (let i = 0; i < coords.length; i++) {
    const c = coords[i];
    if (i > 0) {
      const dx = (c[0] - prev[0]) * 111.32 * Math.cos(c[1] * RAD);
      const dy = (c[1] - prev[1]) * 110.54;
      acc += Math.hypot(dx, dy);
      prev = c;
    }
    if (i % step === 0 || i === coords.length - 1) out.push([acc, c[2] as number]);
  }
  return out;
}
