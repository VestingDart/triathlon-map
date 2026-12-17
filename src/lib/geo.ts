import type { LngLat, LngLatEle } from '@/types';

const R = 6_371_008.8; // mean earth radius (m)
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in metres */
export function haversine(a: LngLat | LngLatEle, b: LngLat | LngLatEle): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const la1 = toRad(a[1]);
  const la2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing in degrees (0 = north, clockwise) */
export function bearing(a: LngLat | LngLatEle, b: LngLat | LngLatEle): number {
  const la1 = toRad(a[1]);
  const la2 = toRad(b[1]);
  const dLon = toRad(b[0] - a[0]);
  const y = Math.sin(dLon) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Cumulative distances (km) along a line */
export function cumulativeKm(line: (LngLat | LngLatEle)[]): number[] {
  const out = new Array<number>(line.length);
  let acc = 0;
  for (let i = 0; i < line.length; i++) {
    if (i > 0) acc += haversine(line[i - 1], line[i]) / 1000;
    out[i] = acc;
  }
  return out;
}

export function lineLengthKm(line: (LngLat | LngLatEle)[]): number {
  let acc = 0;
  for (let i = 1; i < line.length; i++) acc += haversine(line[i - 1], line[i]);
  return acc / 1000;
}

/** Interpolate a position at distance `km` along a line with precomputed cumulative distances */
export function pointAtKm(line: (LngLat | LngLatEle)[], cum: number[], km: number): { pos: LngLat; index: number; t: number } {
  if (line.length === 0) return { pos: [0, 0], index: 0, t: 0 };
  if (km <= 0) return { pos: [line[0][0], line[0][1]], index: 0, t: 0 };
  const last = cum[cum.length - 1];
  if (km >= last) return { pos: [line[line.length - 1][0], line[line.length - 1][1]], index: line.length - 1, t: 0 };
  // binary search
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= km) lo = mid;
    else hi = mid;
  }
  const seg = cum[hi] - cum[lo] || 1e-9;
  const t = (km - cum[lo]) / seg;
  const a = line[lo];
  const b = line[hi];
  return { pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], index: lo, t };
}

export function valueAtKm(cum: number[], values: number[], km: number): number {
  if (!values.length) return 0;
  if (km <= cum[0]) return values[0];
  const lastI = cum.length - 1;
  if (km >= cum[lastI]) return values[lastI];
  let lo = 0;
  let hi = lastI;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= km) lo = mid;
    else hi = mid;
  }
  const t = (km - cum[lo]) / (cum[hi] - cum[lo] || 1e-9);
  return values[lo] + (values[hi] - values[lo]) * t;
}

export function bboxOf(points: (LngLat | LngLatEle)[]): [number, number, number, number] {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const p of points) {
    if (p[0] < w) w = p[0];
    if (p[0] > e) e = p[0];
    if (p[1] < s) s = p[1];
    if (p[1] > n) n = p[1];
  }
  return [w, s, e, n];
}

export function padBBox(b: [number, number, number, number], frac: number): [number, number, number, number] {
  const dx = (b[2] - b[0]) * frac;
  const dy = (b[3] - b[1]) * frac;
  return [b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy];
}

/** Insert points so that no segment is longer than `stepM` metres (keeps elevation if present) */
export function densify(line: LngLatEle[], stepM: number): LngLatEle[] {
  if (line.length < 2) return line.slice();
  const out: LngLatEle[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const d = haversine(a, b);
    const n = Math.floor(d / stepM);
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      const ele = a[2] != null && b[2] != null ? a[2] + (b[2] - a[2]) * t : undefined;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ele]);
    }
    out.push(b);
  }
  return out;
}

/** Douglas–Peucker simplification in a local metric projection */
export function simplify<T extends LngLat | LngLatEle>(line: T[], toleranceM: number): T[] {
  if (line.length <= 2) return line.slice();
  const lat0 = toRad(line[0][1]);
  const kx = 111_320 * Math.cos(lat0);
  const ky = 110_540;
  const xs = line.map((p) => p[0] * kx);
  const ys = line.map((p) => p[1] * ky);
  const keep = new Uint8Array(line.length);
  keep[0] = 1;
  keep[line.length - 1] = 1;
  const stack: [number, number][] = [[0, line.length - 1]];
  const tol2 = toleranceM * toleranceM;
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    const ax = xs[s], ay = ys[s], bx = xs[e], by = ys[e];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-9;
    for (let i = s + 1; i < e; i++) {
      let t = ((xs[i] - ax) * dx + (ys[i] - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + t * dx - xs[i];
      const py = ay + t * dy - ys[i];
      const d2 = px * px + py * py;
      if (d2 > maxD) {
        maxD = d2;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > tol2) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

/** Great-circle arc between two points (for season travel arcs) */
export function greatCircle(a: LngLat, b: LngLat, n = 64): LngLat[] {
  const φ1 = toRad(a[1]), λ1 = toRad(a[0]);
  const φ2 = toRad(b[1]), λ2 = toRad(b[0]);
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d < 1e-9) return [a, b];
  const out: LngLat[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    out.push([toDeg(Math.atan2(y, x)), toDeg(Math.atan2(z, Math.sqrt(x * x + y * y)))]);
  }
  // unwrap longitudes to avoid antimeridian jumps
  for (let i = 1; i < out.length; i++) {
    while (out[i][0] - out[i - 1][0] > 180) out[i][0] -= 360;
    while (out[i][0] - out[i - 1][0] < -180) out[i][0] += 360;
  }
  return out;
}

/** lat/lon → unit-sphere vector (three.js convention: y up) */
export function latLonToVec3(lat: number, lon: number, radius = 1): [number, number, number] {
  const phi = toRad(90 - lat);
  const theta = toRad(lon + 180);
  return [-radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta)];
}

export function nearestIndex(line: LngLat[], p: LngLat): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < line.length; i++) {
    const dx = line[i][0] - p[0];
    const dy = line[i][1] - p[1];
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Smooth an array with a distance-weighted moving window */
export function smoothSeries(values: number[], cumKm: number[], windowKm: number): number[] {
  const n = values.length;
  const out = new Array<number>(n);
  let lo = 0;
  let hi = 0;
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    while (hi < n && cumKm[hi] - cumKm[i] <= windowKm / 2) {
      sum += values[hi];
      cnt++;
      hi++;
    }
    while (cumKm[i] - cumKm[lo] > windowKm / 2) {
      sum -= values[lo];
      cnt--;
      lo++;
    }
    out[i] = cnt ? sum / cnt : values[i];
  }
  return out;
}

/** Elevation gain/loss with hysteresis to suppress noise */
export function gainLoss(ele: number[], threshold = 3): { gain: number; loss: number } {
  if (!ele.length) return { gain: 0, loss: 0 };
  let gain = 0;
  let loss = 0;
  let ref = ele[0];
  for (let i = 1; i < ele.length; i++) {
    const d = ele[i] - ref;
    if (d >= threshold) {
      gain += d;
      ref = ele[i];
    } else if (d <= -threshold) {
      loss -= d;
      ref = ele[i];
    }
  }
  return { gain, loss };
}

export function formatCoord(lat: number, lon: number): string {
  const la = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'O' : 'W'}`;
  return `${la}, ${lo}`;
}
