// Runtime elevation sampling from open terrain tiles (AWS Open Data "Terrarium" encoding).
// elevation = (R * 256 + G + B / 256) - 32768

import type { ElevationProfile, LngLatEle } from '@/types';
import { cumulativeKm, densify, gainLoss, smoothSeries } from './geo';

export const TERRAIN_TILE_URL = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';

const tileCache = new Map<string, Promise<Uint8ClampedArray | null>>();

function lonToTileX(lon: number, z: number) {
  return ((lon + 180) / 360) * 2 ** z;
}
function latToTileY(lat: number, z: number) {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
}

async function loadTile(z: number, x: number, y: number): Promise<Uint8ClampedArray | null> {
  const key = `${z}/${x}/${y}`;
  let p = tileCache.get(key);
  if (!p) {
    p = (async () => {
      try {
        const url = TERRAIN_TILE_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 9000);
        const res = await fetch(url, { mode: 'cors', signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) return null;
        const blob = await res.blob();
        const bmp = await createImageBitmap(blob);
        const canvas = new OffscreenCanvas(256, 256);
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, 256, 256).data;
      } catch {
        return null;
      }
    })();
    tileCache.set(key, p);
  }
  return p;
}

function decode(px: Uint8ClampedArray, i: number) {
  return px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768;
}

/** Sample elevations for a list of points. Returns null when tiles are unreachable. */
export async function sampleElevations(points: [number, number][], zoom = 12): Promise<number[] | null> {
  const need = new Map<string, [number, number]>();
  const coords = points.map(([lon, lat]) => {
    const fx = lonToTileX(lon, zoom);
    const fy = latToTileY(lat, zoom);
    const tx = Math.floor(fx);
    const ty = Math.floor(fy);
    need.set(`${tx}/${ty}`, [tx, ty]);
    return { tx, ty, px: (fx - tx) * 256, py: (fy - ty) * 256 };
  });
  if (need.size > 400) zoom = Math.max(8, zoom - 2);
  const tiles = new Map<string, Uint8ClampedArray | null>();
  await Promise.all(
    [...need.entries()].map(async ([k, [tx, ty]]) => {
      tiles.set(k, await loadTile(zoom, tx, ty));
    }),
  );
  if ([...tiles.values()].every((t) => t === null)) return null;
  return coords.map(({ tx, ty, px, py }) => {
    const data = tiles.get(`${tx}/${ty}`);
    if (!data) return 0;
    const x0 = Math.min(254, Math.max(0, Math.floor(px)));
    const y0 = Math.min(254, Math.max(0, Math.floor(py)));
    const fx = px - x0;
    const fy = py - y0;
    const at = (x: number, y: number) => decode(data, (y * 256 + x) * 4);
    const e00 = at(x0, y0);
    const e10 = at(x0 + 1, y0);
    const e01 = at(x0, y0 + 1);
    const e11 = at(x0 + 1, y0 + 1);
    return (e00 * (1 - fx) + e10 * fx) * (1 - fy) + (e01 * (1 - fx) + e11 * fx) * fy;
  });
}

/** Build a smoothed elevation profile for a line. Uses embedded elevation if every point has it. */
export async function buildProfile(line: LngLatEle[]): Promise<ElevationProfile | null> {
  if (line.length < 2) return null;
  const hasEle = line.every((p) => typeof p[2] === 'number' && Number.isFinite(p[2]));
  const dense = densify(line, 40);
  let ele: number[] | null;
  if (hasEle) ele = dense.map((p) => p[2] as number);
  else ele = await sampleElevations(dense.map((p) => [p[0], p[1]]));
  if (!ele) return null;
  const dist = cumulativeKm(dense);
  const sm = smoothSeries(ele, dist, 0.18);
  const { gain, loss } = gainLoss(sm, 2.5);
  let min = Infinity;
  let max = -Infinity;
  for (const e of sm) {
    if (e < min) min = e;
    if (e > max) max = e;
  }
  return { dist, ele: sm, gain, loss, min, max, length: dist[dist.length - 1] };
}

/** Grade (%) colour for elevation profiles */
export function gradeColor(gradePct: number): string {
  const g = gradePct;
  if (g < -4) return '#38bdf8';
  if (g < -1) return '#7dd3fc';
  if (g < 2) return '#b4ff39';
  if (g < 4) return '#facc15';
  if (g < 6) return '#fb923c';
  if (g < 9) return '#f43f5e';
  return '#c026d3';
}
