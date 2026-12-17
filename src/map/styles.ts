import type { StyleSpecification, SourceSpecification, LayerSpecification } from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import type { MapStyleId } from '@/store/app';
import { TERRAIN_TILE_URL } from '@/lib/elevation';

// ---------------------------------------------------------------------------
//  Basemaps (all key-free) + an offline fallback built from bundled data
// ---------------------------------------------------------------------------

export interface StyleMeta {
  id: MapStyleId;
  label: string;
  dark: boolean;
  preview: string; // CSS gradient for the switcher thumbnail
  vector?: string;
  raster?: { tiles: string[]; attribution: string; maxzoom: number; tileSize?: number };
}

export const STYLES: StyleMeta[] = [
  {
    id: 'nacht',
    label: 'Nacht',
    dark: true,
    preview: 'linear-gradient(135deg,#0b1220,#1c2a40 60%,#0b1220)',
    vector: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  },
  {
    id: 'hell',
    label: 'Hell',
    dark: false,
    preview: 'linear-gradient(135deg,#f4f4f1,#dfe4ea 60%,#c9d6df)',
    vector: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  },
  {
    id: 'satellit',
    label: 'Satellit',
    dark: true,
    preview: 'linear-gradient(135deg,#1f3a2a,#3d5a3a 40%,#6b6a4b 70%,#22384a)',
    raster: {
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Bilder © Esri, Maxar, Earthstar Geographics, GIS User Community',
      maxzoom: 18,
    },
  },
  {
    id: 'rad',
    label: 'Radkarte',
    dark: false,
    preview: 'linear-gradient(135deg,#f6efe2,#e3eed6 50%,#f2d9c4)',
    raster: {
      tiles: ['a', 'b', 'c'].map((s) => `https://${s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png`),
      attribution: '© OpenStreetMap-Mitwirkende · CyclOSM',
      maxzoom: 18,
    },
  },
  {
    id: 'topo',
    label: 'Topo',
    dark: false,
    preview: 'linear-gradient(135deg,#e9ecd9,#cfdcb8 45%,#bfae8e 75%,#e9ecd9)',
    raster: {
      tiles: ['a', 'b', 'c'].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`),
      attribution: 'Karte: © OpenTopoMap (CC-BY-SA) · Daten: © OpenStreetMap-Mitwirkende, SRTM',
      maxzoom: 17,
    },
  },
];

export const styleMeta = (id: MapStyleId) => STYLES.find((s) => s.id === id) ?? STYLES[0];

export const TERRAIN_ATTRIBUTION = 'Gelände: Mapzen Terrain Tiles (AWS Open Data)';

// --- connectivity probe ------------------------------------------------------
let online: Promise<boolean> | null = null;
/** Can we reach the basemap servers? (Fails in sandboxes / without network.) */
export function probeOnline(): Promise<boolean> {
  online ??= (async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    try {
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(STYLES[0].vector!, { signal: ctrl.signal, mode: 'cors' });
      window.clearTimeout(t);
      return r.ok;
    } catch {
      return false;
    }
  })();
  return online;
}

const styleCache = new Map<string, Promise<StyleSpecification>>();

async function fetchVector(url: string): Promise<StyleSpecification> {
  let p = styleCache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error('style ' + r.status);
      return r.json() as Promise<StyleSpecification>;
    });
    styleCache.set(url, p);
    p.catch(() => styleCache.delete(url));
  }
  // deep clone so callers can mutate safely
  return JSON.parse(JSON.stringify(await p)) as StyleSpecification;
}

export interface StyleOptions {
  globe: boolean;
  terrain: boolean;
  hillshade: boolean;
}

function demSource(): SourceSpecification {
  return {
    type: 'raster-dem',
    tiles: [TERRAIN_TILE_URL],
    tileSize: 256,
    maxzoom: 14,
    encoding: 'terrarium',
    attribution: TERRAIN_ATTRIBUTION,
  };
}

function hillshadeLayer(dark: boolean): LayerSpecification {
  return {
    id: 'tri-hillshade',
    type: 'hillshade',
    source: 'tri-dem-shade',
    paint: dark
      ? {
          'hillshade-exaggeration': 0.45,
          'hillshade-shadow-color': '#000000',
          'hillshade-highlight-color': '#3a5a7a',
          'hillshade-accent-color': '#0b1524',
        }
      : { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#5a5a5a', 'hillshade-highlight-color': '#ffffff' },
  };
}

/** Insert hillshade below the first symbol (label) layer */
function insertBeforeLabels(layers: LayerSpecification[], layer: LayerSpecification) {
  const idx = layers.findIndex((l) => l.type === 'symbol');
  if (idx === -1) layers.push(layer);
  else layers.splice(idx, 0, layer);
}

function decorate(style: StyleSpecification, meta: StyleMeta, opts: StyleOptions): StyleSpecification {
  style.sources = { ...style.sources, 'tri-dem': demSource(), 'tri-dem-shade': demSource() };
  if (opts.hillshade) insertBeforeLabels(style.layers, hillshadeLayer(meta.dark));
  style.projection = { type: opts.globe ? 'globe' : 'mercator' };
  style.sky = {
    'sky-color': meta.dark ? '#0b1a33' : '#bcd6f2',
    'horizon-color': meta.dark ? '#16365f' : '#e8f1fb',
    'fog-color': meta.dark ? '#0a1424' : '#eef3f9',
    'sky-horizon-blend': 0.6,
    'horizon-fog-blend': 0.6,
    'fog-ground-blend': 0.4,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.6, 9, 0],
  };
  if (opts.terrain) style.terrain = { source: 'tri-dem', exaggeration: 1.35 };
  return style;
}

/** Build the full style for an id. Falls back to the offline style when the network is unavailable. */
export async function resolveStyle(id: MapStyleId, opts: StyleOptions): Promise<{ style: StyleSpecification; offline: boolean }> {
  const isOnline = await probeOnline();
  if (!isOnline) return { style: await offlineStyle(opts), offline: true };
  const meta = styleMeta(id);
  try {
    let style: StyleSpecification;
    if (meta.vector) {
      style = await fetchVector(meta.vector);
    } else {
      const r = meta.raster!;
      style = {
        version: 8,
        sources: {
          base: { type: 'raster', tiles: r.tiles, tileSize: r.tileSize ?? 256, maxzoom: r.maxzoom, attribution: r.attribution },
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': meta.dark ? '#0b1220' : '#eef0ec' } },
          { id: 'base', type: 'raster', source: 'base', paint: meta.id === 'satellit' ? { 'raster-saturation': -0.1, 'raster-contrast': 0.05 } : {} },
        ],
      };
    }
    return { style: decorate(style, meta, opts), offline: false };
  } catch {
    return { style: await offlineStyle(opts), offline: true };
  }
}

// --- offline fallback ----------------------------------------------------------
let worldPromise: Promise<{ land: FeatureCollection; borders: Feature }> | null = null;

function graticule(): FeatureCollection {
  const features: Feature[] = [];
  for (let lon = -180; lon <= 180; lon += 15) {
    const coords: [number, number][] = [];
    for (let lat = -80; lat <= 80; lat += 2) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const coords: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 2) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: { eq: lat === 0 }, geometry: { type: 'LineString', coordinates: coords } });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Offline fallback: bundled world outlines plus – when the open terrain tiles are reachable – a
 * dark hypsometric relief (colour by elevation + hillshade), so planning still has a usable base.
 */
export async function offlineStyle(opts: StyleOptions): Promise<StyleSpecification> {
  worldPromise ??= import('@/data/generated/world-110m.json').then((m) => m.default as unknown as { land: FeatureCollection; borders: Feature });
  const world = await worldPromise;
  const style: StyleSpecification = {
    version: 8,
    projection: { type: opts.globe ? 'globe' : 'mercator' },
    sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.5, 9, 0], 'sky-color': '#0b1a33', 'horizon-color': '#16365f' },
    sources: {
      land: { type: 'geojson', data: world.land },
      borders: { type: 'geojson', data: world.borders },
      grat: { type: 'geojson', data: graticule() },
      'tri-dem': demSource(),
      'tri-dem-shade': demSource(),
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#050b16' } },
      { id: 'grat', type: 'line', source: 'grat', paint: { 'line-color': '#12233b', 'line-width': 0.8 } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#0f1d31', 'fill-outline-color': '#1f3555' } },
      {
        id: 'relief',
        type: 'color-relief',
        source: 'tri-dem-shade',
        minzoom: 3,
        paint: {
          'color-relief-color': [
            'interpolate',
            ['linear'],
            ['elevation'],
            // sea blends into the background, land starts a clear step lighter so coastlines read at z4
            -6000, '#03070f',
            -200, '#050b16',
            -1, '#081426',
            0, '#13253b',
            200, '#172b43',
            500, '#1c334e',
            1000, '#233d5b',
            1800, '#2d4a6a',
            2600, '#39597c',
            3500, '#496b8f',
            4500, '#5f82a8',
          ],
          'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0, 4, 1],
        },
      },
      {
        id: 'relief-shade',
        type: 'hillshade',
        source: 'tri-dem-shade',
        minzoom: 3,
        paint: {
          'hillshade-exaggeration': 0.55,
          'hillshade-shadow-color': '#000000',
          'hillshade-highlight-color': '#6f93bd',
          'hillshade-accent-color': '#0b1524',
        },
      },
      // coarse 1:110M outline – drawn above the relief while zoomed out, gone before it visibly misaligns
      {
        id: 'coast',
        type: 'line',
        source: 'land',
        maxzoom: 9,
        paint: { 'line-color': '#2f5480', 'line-width': 1, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.95, 6, 0.6, 8, 0] },
      },
      {
        id: 'borders',
        type: 'line',
        source: 'borders',
        maxzoom: 9,
        paint: { 'line-color': '#5b7aa3', 'line-width': 0.8, 'line-dasharray': [2, 2], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 8, 0.25] },
      },
    ],
  };
  if (opts.terrain) style.terrain = { source: 'tri-dem', exaggeration: 1.35 };
  return style;
}
