// Terrain-aware least-cost path between two points (A* on a DEM raster).
// Roads avoid steep gradients – so the cost grows steeply with grade. This turns sparse
// waypoints (towns, passes) into plausible road-like lines with realistic climbing.
import { elevationSync, haversine, prefetchBBox } from './dem.mjs';

const MOVES = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
  [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2],
];

function gradeCost(g) {
  // g = absolute grade (0.05 = 5 %)
  let f = 1 + 0.45 * (g / 0.05) ** 2;
  if (g > 0.085) f += 5 * ((g - 0.085) / 0.02) ** 2;
  return f;
}

class Heap {
  constructor(cap) {
    this.idx = new Int32Array(cap);
    this.key = new Float64Array(cap);
    this.n = 0;
  }
  push(i, k) {
    let p = this.n++;
    this.idx[p] = i;
    this.key[p] = k;
    while (p > 0) {
      const q = (p - 1) >> 1;
      if (this.key[q] <= this.key[p]) break;
      this.swap(p, q);
      p = q;
    }
  }
  pop() {
    const top = this.idx[0];
    this.n--;
    if (this.n > 0) {
      this.idx[0] = this.idx[this.n];
      this.key[0] = this.key[this.n];
      let p = 0;
      for (;;) {
        const l = 2 * p + 1;
        const r = l + 1;
        let m = p;
        if (l < this.n && this.key[l] < this.key[m]) m = l;
        if (r < this.n && this.key[r] < this.key[m]) m = r;
        if (m === p) break;
        this.swap(p, m);
        p = m;
      }
    }
    return top;
  }
  swap(a, b) {
    const ti = this.idx[a];
    this.idx[a] = this.idx[b];
    this.idx[b] = ti;
    const tk = this.key[a];
    this.key[a] = this.key[b];
    this.key[b] = tk;
  }
}

/**
 * @param a [lon,lat]
 * @param b [lon,lat]
 * @param opts { blockBelow?: number|null }  cells with elevation <= blockBelow are impassable (water)
 * @returns array of [lon,lat]
 */
export async function terrainPath(a, b, opts = {}) {
  const legM = haversine(a, b);
  if (legM < 120) return [a, b];
  const lat0 = (a[1] + b[1]) / 2;
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const res = Math.min(80, Math.max(28, legM / 260));
  const padM = Math.max(1800, legM * 0.45);
  const bb = [
    Math.min(a[0], b[0]) - padM / kx,
    Math.min(a[1], b[1]) - padM / ky,
    Math.max(a[0], b[0]) + padM / kx,
    Math.max(a[1], b[1]) + padM / ky,
  ];
  const cols = Math.ceil(((bb[2] - bb[0]) * kx) / res);
  const rows = Math.ceil(((bb[3] - bb[1]) * ky) / res);
  const z = Math.max(9, Math.min(12, Math.round(Math.log2((156543.03 * Math.cos((lat0 * Math.PI) / 180)) / res))));
  await prefetchBBox(bb, z);

  const N = cols * rows;
  const ele = new Float32Array(N);
  const dx = (bb[2] - bb[0]) / cols;
  const dy = (bb[3] - bb[1]) / rows;
  for (let r = 0; r < rows; r++) {
    const lat = bb[3] - (r + 0.5) * dy;
    for (let c = 0; c < cols; c++) ele[r * cols + c] = elevationSync(bb[0] + (c + 0.5) * dx, lat, z);
  }
  const cellX = dx * kx;
  const cellY = dy * ky;
  const toCell = (p) => [
    Math.min(cols - 1, Math.max(0, Math.floor((p[0] - bb[0]) / dx))),
    Math.min(rows - 1, Math.max(0, Math.floor((bb[3] - p[1]) / dy))),
  ];
  const [sc, sr] = toCell(a);
  const [ec, er] = toCell(b);
  const start = sr * cols + sc;
  const goal = er * cols + ec;
  const block = opts.blockBelow;
  const nearEnds = (c, r) => (Math.abs(c - sc) <= 3 && Math.abs(r - sr) <= 3) || (Math.abs(c - ec) <= 3 && Math.abs(r - er) <= 3);

  const g = new Float64Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = new Heap(N * 4);
  const h = (i) => {
    const c = i % cols;
    const r = (i / cols) | 0;
    return Math.hypot((c - ec) * cellX, (r - er) * cellY);
  };
  g[start] = 0;
  heap.push(start, h(start));
  let found = false;
  let guard = 0;
  while (heap.n > 0 && guard++ < N * 3) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    if (cur === goal) {
      found = true;
      break;
    }
    closed[cur] = 1;
    const c = cur % cols;
    const r = (cur / cols) | 0;
    const e0 = ele[cur];
    for (const [mx, my] of MOVES) {
      const nc = c + mx;
      const nr = r + my;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ni = nr * cols + nc;
      if (closed[ni]) continue;
      const e1 = ele[ni];
      if (block != null && e1 <= block && !nearEnds(nc, nr)) continue;
      const d = Math.hypot(mx * cellX, my * cellY);
      const grade = Math.abs(e1 - e0) / d;
      const cost = g[cur] + d * gradeCost(grade);
      if (cost < g[ni]) {
        g[ni] = cost;
        came[ni] = cur;
        heap.push(ni, cost + h(ni));
      }
    }
  }
  if (!found) return [a, b];
  const cells = [];
  for (let i = goal; i !== -1; i = came[i]) cells.push(i);
  cells.reverse();
  const pts = cells.map((i) => [bb[0] + ((i % cols) + 0.5) * dx, bb[3] - (((i / cols) | 0) + 0.5) * dy]);
  pts[0] = a;
  pts[pts.length - 1] = b;
  return pts;
}

/** Chaikin corner cutting (keeps endpoints) */
export function chaikin(line, iterations = 2) {
  let pts = line;
  for (let it = 0; it < iterations; it++) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      out.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]]);
      out.push([0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}
