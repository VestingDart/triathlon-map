// Build-time course processing:
//  1. smooth waypoint polylines (centripetal Catmull-Rom)
//  2. sample elevation from open terrain tiles (AWS Open Data, Terrarium encoding)
//  3. compute stats (length, gain/loss) + down-sampled profile
//  4. bake a heightmap grid for the 3D terrain model
//  5. (optional, --debug) render hillshade previews with the route for visual checks
//
// Usage: NODE_USE_ENV_PROXY=1 node scripts/precompute-courses.mjs [--debug] [--only id]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { COURSES } from './course-defs.mjs';
import { elevation, prefetch, haversine } from './lib/dem.mjs';
import { terrainPath, chaikin } from './lib/pathfind.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(here, '..', 'src', 'data', 'generated');
const DETAIL_DIR = path.join(OUT_DIR, 'courses');
const DEBUG_DIR = path.join(here, '.cache', 'debug');
const args = process.argv.slice(2);
const DEBUG = args.includes('--debug');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

fs.mkdirSync(DETAIL_DIR, { recursive: true });
if (DEBUG) fs.mkdirSync(DEBUG_DIR, { recursive: true });

const r5 = (v) => Math.round(v * 1e5) / 1e5;
const r1 = (v) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------------------
// geometry
function project(lat0) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  return {
    fwd: (p) => [p[0] * kx, p[1] * ky],
    inv: (q) => [q[0] / kx, q[1] / ky],
  };
}

function centripetal(points, stepM = 25) {
  if (points.length < 2) return points.slice();
  const P = project(points[0][1]);
  const pts = points.map(P.fwd);
  const out = [];
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p0 = i > 0 ? pts[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3 = i + 2 < pts.length ? pts[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const t0 = 0;
    const t1 = t0 + Math.sqrt(dist(p0, p1) || 1e-3);
    const t2 = t1 + Math.sqrt(dist(p1, p2) || 1e-3);
    const t3 = t2 + Math.sqrt(dist(p2, p3) || 1e-3);
    const n = Math.max(1, Math.ceil(dist(p1, p2) / stepM));
    for (let k = 0; k < n; k++) {
      const t = t1 + ((t2 - t1) * k) / n;
      const lerp = (a, b, ta, tb) => [
        ((tb - t) / (tb - ta)) * a[0] + ((t - ta) / (tb - ta)) * b[0],
        ((tb - t) / (tb - ta)) * a[1] + ((t - ta) / (tb - ta)) * b[1],
      ];
      const A1 = lerp(p0, p1, t0, t1);
      const A2 = lerp(p1, p2, t1, t2);
      const A3 = lerp(p2, p3, t2, t3);
      const B1 = lerp(A1, A2, t0, t2);
      const B2 = lerp(A2, A3, t1, t3);
      out.push(P.inv(lerp(B1, B2, t1, t2)));
    }
  }
  out.push(P.inv(pts[pts.length - 1]));
  return out;
}

function cumulative(line) {
  const c = [0];
  for (let i = 1; i < line.length; i++) c.push(c[i - 1] + haversine(line[i - 1], line[i]) / 1000);
  return c;
}

function smooth(values, cum, windowKm) {
  const n = values.length;
  const out = new Array(n);
  let lo = 0;
  let hi = 0;
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    while (hi < n && cum[hi] - cum[i] <= windowKm / 2) {
      sum += values[hi];
      cnt++;
      hi++;
    }
    while (cum[i] - cum[lo] > windowKm / 2) {
      sum -= values[lo];
      cnt--;
      lo++;
    }
    out[i] = sum / cnt;
  }
  return out;
}

function gainLoss(ele, thr = 2.5) {
  let gain = 0;
  let loss = 0;
  let ref = ele[0];
  for (const e of ele) {
    const d = e - ref;
    if (d >= thr) {
      gain += d;
      ref = e;
    } else if (d <= -thr) {
      loss -= d;
      ref = e;
    }
  }
  return { gain, loss };
}

function dp(line, tolM) {
  if (line.length < 3) return line.slice();
  const P = project(line[0][1]);
  const pts = line.map(P.fwd);
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0;
    let idx = -1;
    const [ax, ay] = pts[s];
    const [bx, by] = pts[e];
    const dx = bx - ax;
    const dy = by - ay;
    const L = dx * dx + dy * dy || 1e-9;
    for (let i = s + 1; i < e; i++) {
      let t = ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / L;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(ax + t * dx - pts[i][0], ay + t * dy - pts[i][1]);
      if (d > max) {
        max = d;
        idx = i;
      }
    }
    if (max > tolM) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return line.map((p, i) => (keep[i] ? i : -1)).filter((i) => i >= 0);
}

function zoomFor(metersPerPixel, lat) {
  const z = Math.log2((156543.03 * Math.cos((lat * Math.PI) / 180)) / metersPerPixel);
  return Math.max(6, Math.min(13, Math.round(z)));
}

// ---------------------------------------------------------------------------
async function processCourse(def) {
  const waypoints = [...def.start];
  for (let l = 0; l < def.laps; l++) waypoints.push(...def.loop);
  if (def.outAndBack) waypoints.push(...def.loop.slice(0, -1).reverse());
  waypoints.push(...def.end);
  // remove consecutive duplicates
  const wp = waypoints.filter((p, i) => i === 0 || p[0] !== waypoints[i - 1][0] || p[1] !== waypoints[i - 1][1]);

  // terrain-aware legs between waypoints (cached for repeated laps / out-and-back)
  const block = def.water === 'sea' ? 0.5 : null;
  let lakeBlock = null;
  if (def.water === 'lake' && def.swim && def.blockLake) {
    await prefetch([def.swim], 12, 1);
    lakeBlock = (await elevation(def.swim[0], def.swim[1], 12)) + 0.6;
  }
  const legCache = new Map();
  const routed = [];
  for (let i = 0; i < wp.length - 1; i++) {
    const a = wp[i];
    const b = wp[i + 1];
    const key = `${a}|${b}`;
    const rkey = `${b}|${a}`;
    let leg = legCache.get(key);
    if (!leg && legCache.has(rkey)) leg = legCache.get(rkey).slice().reverse();
    if (!leg) {
      leg = def.straight ? [a, b] : await terrainPath(a, b, { blockBelow: lakeBlock ?? block });
      legCache.set(key, leg);
    }
    routed.push(...(i === 0 ? leg : leg.slice(1)));
  }
  // remove raster staircase, then soften corners
  const simp = dp(routed, 18).map((i) => routed[i]);
  const line = centripetal(chaikin(simp, 2), 25);
  const lat0 = line[0][1];

  // elevation along the line (zoom 13 ≈ 10–19 m/px)
  const z = 13;
  await prefetch(line, z, 10);
  const raw = [];
  for (const p of line) raw.push(await elevation(p[0], p[1], z));
  const cum = cumulative(line);
  const ele = smooth(raw, cum, 0.22);
  const { gain, loss } = gainLoss(ele, 2.5);
  const length = cum[cum.length - 1];
  let min = Infinity;
  let max = -Infinity;
  for (const e of ele) {
    min = Math.min(min, e);
    max = Math.max(max, e);
  }

  // full line for detail view: keep ~ every 60 m
  const keepIdx = [];
  let lastKm = -1;
  for (let i = 0; i < line.length; i++) {
    if (i === 0 || i === line.length - 1 || cum[i] - lastKm >= 0.06) {
      keepIdx.push(i);
      lastKm = cum[i];
    }
  }
  const full = keepIdx.map((i) => [r5(line[i][0]), r5(line[i][1])]);
  const fullDist = keepIdx.map((i) => Math.round(cum[i] * 1000) / 1000);
  const fullEle = keepIdx.map((i) => r1(ele[i]));

  // simplified overview line
  const simpIdx = dp(line, 60);
  const overview = simpIdx.map((i) => [r5(line[i][0]), r5(line[i][1])]);

  // profile preview: 160 samples
  const profile = [];
  const N = 160;
  let j = 0;
  for (let k = 0; k <= N; k++) {
    const km = (length * k) / N;
    while (j < cum.length - 2 && cum[j + 1] < km) j++;
    const t = (km - cum[j]) / ((cum[j + 1] ?? cum[j]) - cum[j] || 1);
    profile.push([Math.round(km * 100) / 100, r1(ele[j] + ((ele[j + 1] ?? ele[j]) - ele[j]) * Math.min(1, Math.max(0, t)))]);
  }

  // bbox + terrain grid
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  const pois = [def.swim, def.t1, def.t2, def.finish].filter(Boolean);
  for (const p of [...line, ...pois]) {
    w = Math.min(w, p[0]);
    e = Math.max(e, p[0]);
    s = Math.min(s, p[1]);
    n = Math.max(n, p[1]);
  }
  const bbox = [w, s, e, n];
  const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110.54;
  let wKm = (e - w) * kx;
  let hKm = (n - s) * ky;
  const pad = Math.max(2.5, Math.max(wKm, hKm) * 0.12);
  const tb = [w - pad / kx, s - pad / ky, e + pad / kx, n + pad / ky];
  wKm = (tb[2] - tb[0]) * kx;
  hKm = (tb[3] - tb[1]) * ky;
  const maxCells = 220;
  const cell = Math.max(wKm, hKm) / maxCells; // km
  const cols = Math.max(32, Math.round(wKm / cell));
  const rows = Math.max(32, Math.round(hKm / cell));
  const tz = zoomFor((cell * 1000) / 1.5, lat0);
  const gridPts = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      gridPts.push([tb[0] + ((c + 0.5) / cols) * (tb[2] - tb[0]), tb[3] - ((r + 0.5) / rows) * (tb[3] - tb[1])]);
    }
  }
  await prefetch(gridPts, tz, 10);
  const grid = new Int16Array(cols * rows);
  let gmin = Infinity;
  let gmax = -Infinity;
  for (let i = 0; i < gridPts.length; i++) {
    let v = await elevation(gridPts[i][0], gridPts[i][1], tz);
    v = Math.max(-80, Math.round(v));
    grid[i] = v;
    gmin = Math.min(gmin, v);
    gmax = Math.max(gmax, v);
  }

  let waterLevel = null;
  if (def.water === 'sea') waterLevel = 0;
  if (def.water === 'lake' && def.swim) {
    await prefetch([def.swim], 12, 1);
    waterLevel = Math.round((await elevation(def.swim[0], def.swim[1], 12)) * 10) / 10 + 0.4;
  }

  const base = {
    id: def.id,
    raceId: def.raceId,
    name: def.name,
    bbox: bbox.map(r5),
    length: Math.round(length * 10) / 10,
    gain: Math.round(gain),
    loss: Math.round(loss),
    min: Math.round(min),
    max: Math.round(max),
    line: overview,
    profile,
    swim: def.swim ?? null,
    t1: def.t1 ?? null,
    t2: def.t2 ?? null,
    finish: def.finish ?? null,
  };
  const detail = {
    ...base,
    full,
    dist: fullDist,
    ele: fullEle,
    terrain: {
      bbox: tb.map(r5),
      cols,
      rows,
      data: Buffer.from(grid.buffer).toString('base64'),
      min: gmin,
      max: gmax,
      waterLevel,
    },
  };
  fs.writeFileSync(path.join(DETAIL_DIR, `${def.id}.json`), JSON.stringify(detail));

  if (DEBUG) await renderDebug(def, line, wp, tb, waterLevel);

  console.log(
    `${def.id.padEnd(11)} ${length.toFixed(1).padStart(6)} km  +${Math.round(gain)} m / -${Math.round(loss)} m  ` +
      `ele ${Math.round(min)}–${Math.round(max)} m  grid ${cols}×${rows} z${tz}  water ${waterLevel ?? '–'}`,
  );
  return base;
}

// ---------------------------------------------------------------------------
async function renderDebug(def, line, wp, bb, waterLevel) {
  const lat0 = (bb[1] + bb[3]) / 2;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const W0 = (bb[2] - bb[0]) * kx;
  const H0 = bb[3] - bb[1];
  const maxPx = 1100;
  const W = Math.round(W0 >= H0 ? maxPx : (maxPx * W0) / H0);
  const H = Math.round(W0 >= H0 ? (maxPx * H0) / W0 : maxPx);
  const mpp = (((bb[2] - bb[0]) * 111320 * kx) / W) * 1.2;
  const z = zoomFor(mpp, lat0);
  const pts = [];
  for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) pts.push([bb[0] + (x / W) * (bb[2] - bb[0]), bb[3] - (y / H) * (bb[3] - bb[1])]);
  await prefetch(pts, z, 10);
  const dem = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      dem[y * W + x] = await elevation(bb[0] + ((x + 0.5) / W) * (bb[2] - bb[0]), bb[3] - ((y + 0.5) / H) * (bb[3] - bb[1]), z);
    }
  }
  const png = new PNG({ width: W, height: H });
  const cellM = ((bb[2] - bb[0]) * 111320 * kx) / W;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const e = dem[i];
      const ex = dem[y * W + Math.min(W - 1, x + 1)] - dem[y * W + Math.max(0, x - 1)];
      const ey = dem[Math.min(H - 1, y + 1) * W + x] - dem[Math.max(0, y - 1) * W + x];
      const nx = -ex / (2 * cellM);
      const ny = ey / (2 * cellM);
      const len = Math.hypot(nx, ny, 1);
      const shade = Math.max(0, (nx * -0.6 + ny * 0.6 + 1 * 0.55) / len);
      let r = 120 + shade * 110;
      let g = 125 + shade * 105;
      let b = 115 + shade * 95;
      const isWater = e <= 0.5 || (waterLevel != null && waterLevel > 1 && e <= waterLevel + 0.2);
      if (isWater) {
        r = 40;
        g = 90;
        b = 170;
      }
      png.data[i * 4] = r;
      png.data[i * 4 + 1] = g;
      png.data[i * 4 + 2] = b;
      png.data[i * 4 + 3] = 255;
    }
  }
  const toPx = (p) => [((p[0] - bb[0]) / (bb[2] - bb[0])) * W, ((bb[3] - p[1]) / (bb[3] - bb[1])) * H];
  const dot = (x, y, rad, col) => {
    for (let dy = -rad; dy <= rad; dy++)
      for (let dx = -rad; dx <= rad; dx++) {
        if (dx * dx + dy * dy > rad * rad) continue;
        const px = Math.round(x + dx);
        const py = Math.round(y + dy);
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const k = (py * W + px) * 4;
        png.data[k] = col[0];
        png.data[k + 1] = col[1];
        png.data[k + 2] = col[2];
      }
  };
  for (const p of line) {
    const [x, y] = toPx(p);
    dot(x, y, 1.6, [255, 40, 40]);
  }
  wp.forEach((p, idx) => {
    const [x, y] = toPx(p);
    dot(x, y, 4, idx === 0 ? [60, 255, 60] : [255, 220, 0]);
  });
  for (const p of [def.swim, def.t1, def.t2, def.finish].filter(Boolean)) {
    const [x, y] = toPx(p);
    dot(x, y, 5, [0, 255, 255]);
  }
  fs.writeFileSync(path.join(DEBUG_DIR, `${def.id}.png`), PNG.sync.write(png));
}

// ---------------------------------------------------------------------------
const list = ONLY ? COURSES.filter((c) => c.id === ONLY) : COURSES;
const indexPath = path.join(OUT_DIR, 'course-index.json');
const prev = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : [];
const results = [];
for (const def of list) results.push(await processCourse(def));
const merged = COURSES.map((c) => results.find((r) => r.id === c.id) ?? prev.find((p) => p.id === c.id)).filter(Boolean);
fs.writeFileSync(indexPath, JSON.stringify(merged));
console.log(`\n✓ ${results.length} Strecken berechnet → src/data/generated/`);
