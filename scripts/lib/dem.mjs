// Shared helpers for build-time terrain processing (AWS Open Data terrain tiles, Terrarium encoding).
// Tiles are cached under scripts/.cache so re-runs are fast and offline.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(here, '..', '.cache', 'terrarium');
const URL_TMPL = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';

const mem = new Map();
const resolved = new Map();

export function lonToTileX(lon, z) {
  return ((lon + 180) / 360) * 2 ** z;
}
export function latToTileY(lat, z) {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
}

async function fetchTile(z, x, y) {
  const file = path.join(CACHE, String(z), String(x), `${y}.png`);
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const url = URL_TMPL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, buf);
      return buf;
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
}

export async function getTile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (mem.has(key)) return mem.get(key);
  const p = (async () => {
    const buf = await fetchTile(z, x, y);
    const png = PNG.sync.read(buf);
    const n = png.width * png.height;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = png.data[i * 4];
      const g = png.data[i * 4 + 1];
      const b = png.data[i * 4 + 2];
      out[i] = r * 256 + g + b / 256 - 32768;
    }
    const tile = { w: png.width, h: png.height, data: out };
    resolved.set(key, tile);
    return tile;
  })();
  mem.set(key, p);
  return p;
}

/** Synchronous bilinear sample – the covering tile must have been prefetched */
export function elevationSync(lon, lat, z) {
  const fx = lonToTileX(lon, z);
  const fy = latToTileY(lat, z);
  const tx = Math.floor(fx);
  const ty = Math.floor(fy);
  const t = resolved.get(`${z}/${tx}/${ty}`);
  if (!t) throw new Error(`tile ${z}/${tx}/${ty} not prefetched`);
  const px = (fx - tx) * t.w - 0.5;
  const py = (fy - ty) * t.h - 0.5;
  const x0 = Math.max(0, Math.min(t.w - 2, Math.floor(px)));
  const y0 = Math.max(0, Math.min(t.h - 2, Math.floor(py)));
  const ax = Math.min(1, Math.max(0, px - x0));
  const ay = Math.min(1, Math.max(0, py - y0));
  const d = t.data;
  const w = t.w;
  return (
    (d[y0 * w + x0] * (1 - ax) + d[y0 * w + x0 + 1] * ax) * (1 - ay) +
    (d[(y0 + 1) * w + x0] * (1 - ax) + d[(y0 + 1) * w + x0 + 1] * ax) * ay
  );
}

/** Prefetch every tile intersecting a bbox [w,s,e,n] */
export async function prefetchBBox(bb, z, concurrency = 10) {
  const x0 = Math.floor(lonToTileX(bb[0], z));
  const x1 = Math.floor(lonToTileX(bb[2], z));
  const y0 = Math.floor(latToTileY(bb[3], z));
  const y1 = Math.floor(latToTileY(bb[1], z));
  const list = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) list.push([x, y]);
  let i = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (i < list.length) {
        const [x, y] = list[i++];
        await getTile(z, x, y);
      }
    }),
  );
  return list.length;
}

/** Prefetch all tiles covering points, limited concurrency */
export async function prefetch(points, z, concurrency = 8) {
  const keys = new Map();
  for (const [lon, lat] of points) {
    const x = Math.floor(lonToTileX(lon, z));
    const y = Math.floor(latToTileY(lat, z));
    keys.set(`${x}/${y}`, [x, y]);
  }
  const list = [...keys.values()];
  let i = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (i < list.length) {
        const [x, y] = list[i++];
        await getTile(z, x, y);
      }
    }),
  );
  return list.length;
}

/** Bilinear elevation sample (tiles must be prefetched) */
export async function elevation(lon, lat, z) {
  const fx = lonToTileX(lon, z);
  const fy = latToTileY(lat, z);
  const tx = Math.floor(fx);
  const ty = Math.floor(fy);
  const t = await getTile(z, tx, ty);
  const px = (fx - tx) * t.w - 0.5;
  const py = (fy - ty) * t.h - 0.5;
  const x0 = Math.max(0, Math.min(t.w - 2, Math.floor(px)));
  const y0 = Math.max(0, Math.min(t.h - 2, Math.floor(py)));
  const ax = Math.min(1, Math.max(0, px - x0));
  const ay = Math.min(1, Math.max(0, py - y0));
  const at = (x, y) => t.data[y * t.w + x];
  return (
    (at(x0, y0) * (1 - ax) + at(x0 + 1, y0) * ax) * (1 - ay) + (at(x0, y0 + 1) * (1 - ax) + at(x0 + 1, y0 + 1) * ax) * ay
  );
}

export function haversine(a, b) {
  const R = 6371008.8;
  const toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(b[1] - a[1]);
  const dLon = toR(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[1])) * Math.cos(toR(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
