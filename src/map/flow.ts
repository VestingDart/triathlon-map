import { useEffect, useMemo, useRef } from 'react';
import type { Feature, FeatureCollection, Point } from 'geojson';
import type { ML } from './maplibre';
import { removeLayers, useMapCtx, useMapInstall } from './BaseMap';
import { useMotionEnabled } from '@/lib/motion';

// ---------------------------------------------------------------------------
//  Flow dots: small glowing points travelling along a line to show the
//  direction of travel.
//
//  This replaces "marching ants" made by animating `line-dasharray`. That
//  property is cross-faded, so every change made MapLibre lay out the whole
//  source again in its worker – a dozen times a second for a 180 km course.
//  Tiles of other sources queued behind it and `idle` never fired. Here only
//  a handful of points are sent per frame, and only those in view.
// ---------------------------------------------------------------------------

type Coord = readonly number[] | readonly [number, number, number?];

interface Track {
  pts: readonly Coord[];
  cum: Float64Array; // metres along the line
  total: number;
}

export interface FlowOptions {
  /** Halo and outline colour */
  color?: string;
  /** Show the dots (the layers stay installed either way) */
  visible?: boolean;
  /** Gap between dots on screen, px */
  spacingPx?: number;
  /** Speed on screen, px per second */
  speedPx?: number;
  /** Scales dot and halo radius */
  size?: number;
  /** Insert below this layer if it exists when the layers are installed */
  before?: string;
}

const RAD = Math.PI / 180;
const EMPTY: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] };
const MAX_DOTS = 400;
const FRAME_MS = 33;

function prepare(lines: readonly (readonly Coord[])[]): Track[] {
  const out: Track[] = [];
  for (const pts of lines) {
    if (pts.length < 2) continue;
    const cum = new Float64Array(pts.length);
    for (let i = 1; i < pts.length; i++) {
      const kx = 111_320 * Math.cos(((pts[i][1] + pts[i - 1][1]) / 2) * RAD);
      cum[i] = cum[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * kx, (pts[i][1] - pts[i - 1][1]) * 110_540);
    }
    if (cum[pts.length - 1] > 0) out.push({ pts, cum, total: cum[pts.length - 1] });
  }
  return out;
}

function pointAt(t: Track, d: number): [number, number] {
  let lo = 0;
  let hi = t.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const seg = t.cum[hi] - t.cum[lo];
  const f = seg > 0 ? (d - t.cum[lo]) / seg : 0;
  const a = t.pts[lo];
  const b = t.pts[hi];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

function buildDots(map: ML.Map, tracks: Track[], timeMs: number, spacingPx: number, speedPx: number): FeatureCollection<Point> {
  const zoom = map.getZoom();
  const lat = map.getCenter().lat;
  // metres per CSS pixel at the view centre (512 px tiles)
  const mpp = (40_075_016.686 * Math.cos(lat * RAD)) / (512 * 2 ** zoom);
  const spacing = spacingPx * mpp;
  const phase = ((((timeMs / 1000) * speedPx * mpp) % spacing) + spacing) % spacing;
  const fade = spacing * 0.45;

  let inView = (_p: [number, number]) => true;
  if (zoom >= 6) {
    const b = map.getBounds();
    const padX = (b.getEast() - b.getWest()) * 0.08;
    const padY = (b.getNorth() - b.getSouth()) * 0.08;
    const w = b.getWest() - padX;
    const e = b.getEast() + padX;
    const s = b.getSouth() - padY;
    const n = b.getNorth() + padY;
    inView = (p) => p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n;
  }

  const features: Feature<Point>[] = [];
  for (const t of tracks) {
    // a dot fades in after the start and out before the end, so dots never pop
    const steps = Math.min(4000, Math.floor((t.total - phase) / spacing) + 1);
    for (let k = 0; k < steps && features.length < MAX_DOTS; k++) {
      const d = phase + k * spacing;
      if (d > t.total) break;
      const p = pointAt(t, d);
      if (!inView(p)) continue;
      const o = Math.max(0, Math.min(1, d / fade, (t.total - d) / fade));
      if (o <= 0.02) continue;
      features.push({ type: 'Feature', properties: { o: Math.round(o * 100) / 100 }, geometry: { type: 'Point', coordinates: p } });
    }
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Install flow dots for `lines` under the id `id`. Call it after the hook that installs the line
 * itself, so the dots are drawn on top. Nothing animates with reduced motion.
 */
export function useFlowDots(id: string, lines: readonly (readonly Coord[])[] | null, opts: FlowOptions = {}) {
  const { map } = useMapCtx();
  const motion = useMotionEnabled();
  const tracks = useMemo(() => prepare(lines ?? []), [lines]);
  const { color = '#ffffff', visible = true, spacingPx = 150, speedPx = 46, size = 1, before } = opts;
  const style = useRef({ color, size, before });
  style.current = { color, size, before };

  useMapInstall(
    (m) => {
      const { color: c, size: s, before: b } = style.current;
      const anchor = b && m.getLayer(b) ? b : undefined;
      m.addSource(id, { type: 'geojson', data: EMPTY });
      m.addLayer(
        {
          id: `${id}-halo`,
          type: 'circle',
          source: id,
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5 * s, 14, 10 * s],
            'circle-color': c,
            'circle-blur': 1,
            'circle-opacity': ['*', 0.6, ['get', 'o']],
          },
        },
        anchor,
      );
      m.addLayer(
        {
          id,
          type: 'circle',
          source: id,
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.8 * s, 14, 3.4 * s],
            'circle-color': '#ffffff',
            'circle-opacity': ['get', 'o'],
            'circle-stroke-width': 1.2 * s,
            'circle-stroke-color': c,
            'circle-stroke-opacity': ['get', 'o'],
          },
        },
        anchor,
      );
      return () => removeLayers(m, [id, `${id}-halo`], [id]);
    },
    [id],
  );

  useEffect(() => {
    if (!map || !map.getLayer(id)) return;
    map.setPaintProperty(`${id}-halo`, 'circle-color', color);
    map.setPaintProperty(id, 'circle-stroke-color', color);
  }, [map, id, color]);

  useEffect(() => {
    if (!map) return;
    const source = () => map.getSource(id) as ML.GeoJSONSource | undefined;
    if (!motion || !visible || !tracks.length) {
      source()?.setData(EMPTY);
      return;
    }
    let raf = 0;
    let last = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < FRAME_MS) return;
      last = now;
      source()?.setData(buildDots(map, tracks, now, spacingPx, speedPx));
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      try {
        source()?.setData(EMPTY);
      } catch {
        /* map already removed */
      }
    };
  }, [map, id, tracks, motion, visible, spacingPx, speedPx]);
}
