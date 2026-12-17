import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import maplibregl, { type ML } from './maplibre';
import { resolveStyle } from './styles';
import type { MapStyleId } from '@/store/app';
import { cx } from '@/components/ui/primitives';

// ---------------------------------------------------------------------------
//  BaseMap – owns one MapLibre instance. Children receive it via context and
//  (re-)install their sources/layers whenever the style changes.
// ---------------------------------------------------------------------------

export interface MapCtx {
  map: ML.Map | null;
  /** increments after every (re)loaded style – custom layers re-install on change */
  styleVersion: number;
  offline: boolean;
}
const Ctx = createContext<MapCtx>({ map: null, styleVersion: 0, offline: false });
export const useMapCtx = () => useContext(Ctx);

export interface MapView {
  center: [number, number];
  zoom: number;
  pitch?: number;
  bearing?: number;
}

export interface BaseMapProps {
  styleId: MapStyleId;
  globe: boolean;
  terrain: boolean;
  hillshade: boolean;
  initialView: MapView;
  className?: string;
  children?: ReactNode;
  onMap?: (map: ML.Map | null) => void;
  onOffline?: (offline: boolean) => void;
  onClickEmpty?: () => void;
  minZoom?: number;
}

export function BaseMap({ styleId, globe, terrain, hillshade, initialView, className, children, onMap, onOffline, onClickEmpty, minZoom = 0.6 }: BaseMapProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [ctx, setCtx] = useState<MapCtx>({ map: null, styleVersion: 0, offline: false });
  const mapRef = useRef<ML.Map | null>(null);
  const opts = useRef({ globe, terrain, hillshade, styleId });
  const offlineRef = useRef(false);
  const clickEmpty = useRef(onClickEmpty);
  clickEmpty.current = onClickEmpty;

  // create once
  useEffect(() => {
    let disposed = false;
    let map: ML.Map | null = null;
    (async () => {
      const { style, offline } = await resolveStyle(opts.current.styleId, opts.current);
      if (disposed || !ref.current) return;
      offlineRef.current = offline;
      onOffline?.(offline);
      map = new maplibregl.Map({
        container: ref.current,
        style,
        center: initialView.center,
        zoom: initialView.zoom,
        pitch: initialView.pitch ?? 0,
        bearing: initialView.bearing ?? 0,
        minZoom,
        maxPitch: 80,
        attributionControl: false,
        fadeDuration: 180,
        dragRotate: true,
        pitchWithRotate: true,
        canvasContextAttributes: { antialias: true },
      });
      mapRef.current = map;
      if (import.meta.env.DEV) (window as unknown as { __triMap?: ML.Map }).__triMap = map;
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-right');
      map.on('style.load', () => {
        setCtx((c) => ({ ...c, styleVersion: c.styleVersion + 1 }));
      });
      map.on('load', () => {
        if (disposed) return;
        setCtx({ map, styleVersion: 1, offline });
        onMap?.(map);
      });
      map.on('click', (e) => {
        const target = e.originalEvent?.target as HTMLElement | null;
        if (target?.closest?.('.tri-marker, .tri-cluster, .maplibregl-marker')) return;
        const hits = map!.queryRenderedFeatures(e.point).filter((f) => String(f.layer.id).startsWith('tri-'));
        if (!hits.length) clickEmpty.current?.();
      });
      map.on('error', (e) => {
        // tile / network errors are expected offline – keep the console quiet
        if (import.meta.env.DEV) console.debug('[map]', e.error?.message);
      });
    })();
    return () => {
      disposed = true;
      onMap?.(null);
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // basemap changes → new style
  useEffect(() => {
    const map = mapRef.current;
    if (!map || opts.current.styleId === styleId) return;
    opts.current.styleId = styleId;
    let cancelled = false;
    resolveStyle(styleId, opts.current).then(({ style, offline }) => {
      if (cancelled || mapRef.current !== map) return;
      offlineRef.current = offline;
      onOffline?.(offline);
      setCtx((c) => ({ ...c, offline }));
      map.setStyle(style, { diff: false });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleId]);

  // projection
  useEffect(() => {
    opts.current.globe = globe;
    const map = mapRef.current;
    if (!map || !ctx.map) return;
    try {
      map.setProjection({ type: globe ? 'globe' : 'mercator' });
    } catch {
      /* style not ready – applied with next style */
    }
  }, [globe, ctx.map]);

  // terrain
  useEffect(() => {
    opts.current.terrain = terrain;
    const map = mapRef.current;
    if (!map || !ctx.map) return;
    try {
      if (terrain && map.getSource('tri-dem')) map.setTerrain({ source: 'tri-dem', exaggeration: 1.35 });
      else map.setTerrain(null);
    } catch {
      /* ignore */
    }
  }, [terrain, ctx.map, ctx.styleVersion]);

  // hillshade
  useEffect(() => {
    opts.current.hillshade = hillshade;
    const map = mapRef.current;
    if (!map || !ctx.map || offlineRef.current) return;
    try {
      if (map.getLayer('tri-hillshade')) map.setLayoutProperty('tri-hillshade', 'visibility', hillshade ? 'visible' : 'none');
      else if (hillshade && map.getSource('tri-dem-shade')) {
        const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
        map.addLayer(
          { id: 'tri-hillshade', type: 'hillshade', source: 'tri-dem-shade', paint: { 'hillshade-exaggeration': 0.4, 'hillshade-shadow-color': '#000' } },
          firstSymbol,
        );
      }
    } catch {
      /* ignore */
    }
  }, [hillshade, ctx.map, ctx.styleVersion]);

  return (
    <div className={cx('relative h-full w-full', className)}>
      {/* inline position: maplibre-gl.css sets .maplibregl-map { position: relative } */}
      <div ref={ref} style={{ position: "absolute", inset: 0 }} />
      <Ctx.Provider value={ctx}>{children}</Ctx.Provider>
    </div>
  );
}

/**
 * Run `install` whenever the map or its style (re)loads. Return a cleanup to remove layers.
 *
 * Installs as soon as the style document is parsed. `isStyleLoaded()` is not used for that: it also
 * waits for every tile, and while a camera flight or an animated layer keeps the map busy the
 * `idle` event can be seconds away – layers would pop in late or, after an unmount, leak.
 */
export function useMapInstall(install: (map: ML.Map) => void | (() => void), deps: unknown[]) {
  const { map, styleVersion } = useMapCtx();
  useEffect(() => {
    if (!map || !styleVersion) return;
    let cleanup: void | (() => void);
    let settled = false;
    const run = () => {
      if (settled) return;
      try {
        cleanup = install(map);
        settled = true;
      } catch (e) {
        // "Style is not done loading" → try again on the next styledata event
        if (/not done loading/i.test(String((e as Error)?.message ?? e))) return;
        settled = true;
        if (import.meta.env.DEV) console.warn('[map install]', e);
      }
      map.off('styledata', run);
    };
    map.on('styledata', run);
    run();
    return () => {
      settled = true;
      map.off('styledata', run);
      try {
        if (typeof cleanup === 'function' && map.getStyle()) cleanup();
      } catch {
        /* map already removed */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, styleVersion, ...deps]);
}

export function removeLayers(map: ML.Map, layers: string[], sources: string[]) {
  for (const l of layers) if (map.getLayer(l)) map.removeLayer(l);
  for (const s of sources) if (map.getSource(s)) map.removeSource(s);
}
