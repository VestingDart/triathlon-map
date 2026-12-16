// ---------------------------------------------------------------------------
//  Chart scales & colour classes
//  Grade colours: neutral grey for flat, one cool hue for descents and a
//  validated dark-mode heat ramp (monotone lightness, ≥ 0.06 ΔL per step) for
//  climbs. Multi-hue heat is always shown together with its scale legend.
// ---------------------------------------------------------------------------

export interface GradeClass {
  id: string;
  label: string;
  min: number;
  color: string;
}

export const GRADE_CLASSES: GradeClass[] = [
  { id: 'down', label: 'Abfahrt', min: -Infinity, color: '#3d74c9' },
  { id: 'flat', label: 'Flach', min: -2, color: '#56637e' },
  { id: 'g2', label: '2–4 %', min: 2, color: '#7d5e00' },
  { id: 'g4', label: '4–6 %', min: 4, color: '#ac6700' },
  { id: 'g6', label: '6–8 %', min: 6, color: '#de6907' },
  { id: 'g8', label: '8–10 %', min: 8, color: '#ff7663' },
  { id: 'g10', label: '> 10 %', min: 10, color: '#ff9cb1' },
];

export function gradeClassIndex(gradePct: number): number {
  for (let i = GRADE_CLASSES.length - 1; i >= 0; i--) if (gradePct >= GRADE_CLASSES[i].min) return i;
  return 0;
}

export function gradeColor(gradePct: number): string {
  return GRADE_CLASSES[gradeClassIndex(gradePct)].color;
}

/** "Nice" tick values for an axis */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (max - min < 1e-9) return [min];
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const start = Math.ceil(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 1e-6; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

export function niceDomain(min: number, max: number, count = 4): [number, number] {
  if (max - min < 1e-9) return [min - 1, max + 1];
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step];
}

/** Largest-triangle-ish down-sampling by min/max per bucket (keeps peaks) */
export function downsample(xs: number[], ys: number[], maxPoints: number): { x: number[]; y: number[]; idx: number[] } {
  const n = xs.length;
  if (n <= maxPoints) return { x: xs, y: ys, idx: xs.map((_, i) => i) };
  const buckets = Math.floor(maxPoints / 2);
  const per = n / buckets;
  const ox: number[] = [];
  const oy: number[] = [];
  const oi: number[] = [];
  for (let b = 0; b < buckets; b++) {
    const s = Math.floor(b * per);
    const e = Math.min(n, Math.floor((b + 1) * per));
    let mi = s;
    let ma = s;
    for (let i = s; i < e; i++) {
      if (ys[i] < ys[mi]) mi = i;
      if (ys[i] > ys[ma]) ma = i;
    }
    const [a, c] = mi < ma ? [mi, ma] : [ma, mi];
    ox.push(xs[a]);
    oy.push(ys[a]);
    oi.push(a);
    if (c !== a) {
      ox.push(xs[c]);
      oy.push(ys[c]);
      oi.push(c);
    }
  }
  if (oi[oi.length - 1] !== n - 1) {
    ox.push(xs[n - 1]);
    oy.push(ys[n - 1]);
    oi.push(n - 1);
  }
  return { x: ox, y: oy, idx: oi };
}

/** Binary search: index of the last x <= v */
export function bisect(xs: number[], v: number): number {
  let lo = 0;
  let hi = xs.length - 1;
  if (v <= xs[0]) return 0;
  if (v >= xs[hi]) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= v) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Smoothed grade (%) at each point using a centred window */
export function gradeSeries(dist: number[], ele: number[], windowKm = 0.4): number[] {
  const n = dist.length;
  const out = new Array<number>(n).fill(0);
  let a = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    while (a < i && dist[i] - dist[a] > windowKm / 2) a++;
    if (b < i) b = i;
    while (b < n - 1 && dist[b + 1] - dist[i] <= windowKm / 2) b++;
    const dk = dist[b] - dist[a];
    out[i] = dk > 0.01 ? ((ele[b] - ele[a]) / (dk * 1000)) * 100 : 0;
  }
  return out;
}
