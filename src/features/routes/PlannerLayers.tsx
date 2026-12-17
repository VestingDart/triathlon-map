import { useEffect, useMemo, useRef } from 'react';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import maplibregl, { type ML } from '@/map/maplibre';
import { removeLayers, useMapCtx, useMapInstall } from '@/map/BaseMap';
import type { CourseIndexEntry, LngLat, LngLatEle, Race, SavedRoute } from '@/types';
import { CAT_HEX } from '@/lib/predict';
import { haversine, pointAtKm } from '@/lib/geo';
import { fmtNum } from '@/lib/format';
import { useFlowDots } from '@/map/flow';
import type { PlanLeg } from './planner';
import { kmInterval, nearestKm } from './track';

// ---------------------------------------------------------------------------
//  The planned route: line (sport colour or grade gradient), flow dots,
//  draggable waypoints, drag-to-insert on the line, km ticks and hover dot.
// ---------------------------------------------------------------------------

export interface PlannerLayersProps {
  line: LngLatEle[];
  cum: number[];
  legs: PlanLeg[];
  waypoints: LngLat[];
  color: string;
  gradient: unknown[] | null;
  editable: boolean;
  selected: number | null;
  hoverKm: number | null;
  onHoverKm: (km: number | null) => void;
  onAdd: (p: LngLat) => void;
  onMove: (i: number, p: LngLat) => void;
  onInsert: (i: number, p: LngLat) => void;
  onRemove: (i: number) => void;
  onSelect: (i: number | null) => void;
}

const EMPTY: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
const LAYERS = ['tri-plan-hit', 'tri-plan-preview', 'tri-plan-line', 'tri-plan-casing', 'tri-plan-glow'];
const SOURCES = ['tri-plan', 'tri-plan-legs', 'tri-plan-preview'];

const toLL = (p: { lng: number; lat: number }): LngLat => [p.lng, p.lat];

export function PlannerLayers(props: PlannerLayersProps) {
  const { map } = useMapCtx();
  const latest = useRef(props);
  latest.current = props;
  const dragging = useRef(false);
  const suppressClick = useRef(false);
  const previewRef = useRef<(lines: LngLat[][]) => void>(() => undefined);
  const { line, legs, waypoints, color, gradient, editable, selected, hoverKm, cum } = props;

  const lineData = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: 'FeatureCollection',
      features: line.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line.map((c) => [c[0], c[1]]) } }] : [],
    }),
    [line],
  );
  const legData = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: 'FeatureCollection',
      features: legs
        .filter((l) => l.coords.length >= 2)
        .map(
          (l, i): Feature<LineString> => ({
            type: 'Feature',
            properties: { leg: i, fixed: l.mode === 'fix' ? 1 : 0 },
            geometry: { type: 'LineString', coordinates: l.coords.map((c) => [c[0], c[1]]) },
          }),
        ),
    }),
    [legs],
  );
  const data = useRef({ lineData, legData });
  data.current = { lineData, legData };
  const style = useRef({ color, gradient });
  style.current = { color, gradient };

  // ----- sources & layers ------------------------------------------------
  useMapInstall((m) => {
    m.addSource('tri-plan', { type: 'geojson', data: data.current.lineData, lineMetrics: true });
    m.addSource('tri-plan-legs', { type: 'geojson', data: data.current.legData });
    m.addSource('tri-plan-preview', { type: 'geojson', data: EMPTY });
    const cap = { 'line-join': 'round', 'line-cap': 'round' } as const;
    m.addLayer({ id: 'tri-plan-glow', type: 'line', source: 'tri-plan', layout: cap, paint: { 'line-color': style.current.color, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 6, 14, 16], 'line-opacity': 0.25, 'line-blur': 6 } });
    m.addLayer({ id: 'tri-plan-casing', type: 'line', source: 'tri-plan', layout: cap, paint: { 'line-color': '#04070d', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 5, 14, 10.5], 'line-opacity': 0.9 } });
    m.addLayer({ id: 'tri-plan-line', type: 'line', source: 'tri-plan', layout: cap, paint: { 'line-color': style.current.color, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 14, 6.5] } });
    m.addLayer({ id: 'tri-plan-preview', type: 'line', source: 'tri-plan-preview', layout: cap, paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-opacity': 0.9, 'line-dasharray': [1.5, 1.5] } });
    m.addLayer({ id: 'tri-plan-hit', type: 'line', source: 'tri-plan-legs', layout: cap, paint: { 'line-color': '#000000', 'line-width': 22, 'line-opacity': 0.001 } });
    applyStyle(m);
    return () => removeLayers(m, LAYERS, SOURCES);
  }, []);

  const applyStyle = (m: ML.Map) => {
    if (!m.getLayer('tri-plan-line')) return;
    const { color: c, gradient: g } = style.current;
    if (g) {
      // grade colours: wider line on a light casing, no glow (the colours carry the profile)
      m.setPaintProperty('tri-plan-line', 'line-gradient', g as ML.ExpressionSpecification);
      m.setPaintProperty('tri-plan-line', 'line-width', ['interpolate', ['linear'], ['zoom'], 5, 4, 14, 9]);
      m.setPaintProperty('tri-plan-casing', 'line-color', '#eef3fa');
      m.setPaintProperty('tri-plan-casing', 'line-width', ['interpolate', ['linear'], ['zoom'], 5, 6.5, 14, 13]);
      m.setPaintProperty('tri-plan-glow', 'line-opacity', 0);
    } else {
      m.setPaintProperty('tri-plan-line', 'line-gradient', undefined);
      m.setPaintProperty('tri-plan-line', 'line-color', c);
      m.setPaintProperty('tri-plan-line', 'line-width', ['interpolate', ['linear'], ['zoom'], 5, 3, 14, 6.5]);
      m.setPaintProperty('tri-plan-casing', 'line-color', '#04070d');
      m.setPaintProperty('tri-plan-casing', 'line-width', ['interpolate', ['linear'], ['zoom'], 5, 5, 14, 10.5]);
      m.setPaintProperty('tri-plan-glow', 'line-color', c);
      m.setPaintProperty('tri-plan-glow', 'line-opacity', 0.25);
    }
  };

  useEffect(() => {
    if (!map) return;
    (map.getSource('tri-plan') as ML.GeoJSONSource | undefined)?.setData(lineData);
    (map.getSource('tri-plan-legs') as ML.GeoJSONSource | undefined)?.setData(legData);
  }, [map, lineData, legData]);

  useEffect(() => {
    if (map) applyStyle(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, color, gradient]);

  // dots running along the line show the direction of travel (installed after the line → on top)
  const flowLines = useMemo(() => (line.length >= 2 ? [line] : null), [line]);
  useFlowDots('tri-plan-flow', flowLines, { color: gradient ? '#0b1220' : color, spacingPx: 130 });

  // ----- map interactions --------------------------------------------------
  useEffect(() => {
    if (!map) return;
    const setPreview = (lines: LngLat[][]) => {
      (map.getSource('tri-plan-preview') as ML.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: lines.filter((l) => l.length >= 2).map((coordinates) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } })),
      });
    };
    previewRef.current = setPreview;

    const onClick = (e: ML.MapMouseEvent) => {
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      const target = e.originalEvent?.target as HTMLElement | null;
      if (target?.closest?.('.maplibregl-marker')) return;
      const L = latest.current;
      if (map.getLayer('tri-plan-hit') && map.queryRenderedFeatures(e.point, { layers: ['tri-plan-hit'] }).length) return;
      if (!L.editable) return;
      L.onAdd(toLL(e.lngLat));
    };

    const onLineMove = (e: ML.MapLayerMouseEvent) => {
      if (dragging.current) return;
      const L = latest.current;
      if (L.line.length < 2) return;
      L.onHoverKm(nearestKm(L.line, L.cum, toLL(e.lngLat)).km);
      map.getCanvas().style.cursor = L.editable ? 'grab' : 'pointer';
    };
    const onLineLeave = () => {
      if (dragging.current) return;
      latest.current.onHoverKm(null);
      map.getCanvas().style.cursor = '';
    };

    // press on the line and drag → new via point
    const onLineDown = (e: ML.MapLayerMouseEvent) => {
      const L = latest.current;
      if (!L.editable || e.originalEvent.button !== 0) return;
      const f = e.features?.[0];
      if (!f) return;
      const leg = Number(f.properties?.leg);
      if (Number(f.properties?.fixed) === 1) return;
      const a = L.waypoints[leg];
      const b = L.waypoints[leg + 1];
      if (!a || !b) return;
      e.preventDefault();
      const rect = map.getCanvas().getBoundingClientRect();
      const sx = e.originalEvent.clientX;
      const sy = e.originalEvent.clientY;
      let active = false;
      let temp: ML.Marker | null = null;
      const at = (ev: MouseEvent): LngLat => toLL(map.unproject([ev.clientX - rect.left, ev.clientY - rect.top]));
      const move = (ev: MouseEvent) => {
        if (!active && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        const p = at(ev);
        if (!active) {
          active = true;
          dragging.current = true;
          latest.current.onHoverKm(null);
          map.getCanvas().style.cursor = 'grabbing';
          temp = new maplibregl.Marker({ element: waypointEl('via', '+') }).setLngLat(p).addTo(map);
        }
        temp?.setLngLat(p);
        setPreview([[a, p, b]]);
      };
      const up = (ev: MouseEvent) => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        dragging.current = false;
        temp?.remove();
        setPreview([]);
        map.getCanvas().style.cursor = '';
        if (active) {
          suppressClick.current = true;
          window.setTimeout(() => (suppressClick.current = false), 60);
          latest.current.onInsert(leg + 1, at(ev));
        }
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    };

    map.on('click', onClick);
    map.on('mousemove', 'tri-plan-hit', onLineMove);
    map.on('mouseleave', 'tri-plan-hit', onLineLeave);
    map.on('mousedown', 'tri-plan-hit', onLineDown);
    return () => {
      map.off('click', onClick);
      map.off('mousemove', 'tri-plan-hit', onLineMove);
      map.off('mouseleave', 'tri-plan-hit', onLineLeave);
      map.off('mousedown', 'tri-plan-hit', onLineDown);
    };
  }, [map]);

  // double-click adds points while planning instead of zooming
  useEffect(() => {
    if (!map) return;
    if (editable) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    return () => map.doubleClickZoom.enable();
  }, [map, editable]);

  // ----- waypoint markers ----------------------------------------------------
  const markersRef = useRef<{ marker: ML.Marker; el: HTMLElement }[]>([]);
  useEffect(() => {
    if (!map) return;
    const n = waypoints.length;
    const loop = n >= 3 && haversine(waypoints[0], waypoints[n - 1]) < 25;
    const list = waypoints.map((p, i) => {
      const kind = i === 0 ? 'start' : i === n - 1 ? 'end' : 'via';
      const fixedNeighbour = legs[i - 1]?.mode === 'fix' || legs[i]?.mode === 'fix';
      const el = waypointEl(kind, kind === 'via' ? String(i) : '', loop && kind === 'end');
      el.dataset.locked = String(fixedNeighbour);
      el.style.setProperty('--wc', color);
      el.title =
        kind === 'start' ? 'Start' : kind === 'end' ? 'Ziel' : `Wegpunkt ${i}`;
      if (editable && !fixedNeighbour) el.title += ' – ziehen zum Verschieben, Doppelklick entfernt';
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        latest.current.onSelect(i);
      });
      el.addEventListener('dblclick', (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        if (latest.current.editable) latest.current.onRemove(i);
      });
      el.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        if (latest.current.editable) latest.current.onRemove(i);
      });
      const marker = new maplibregl.Marker({ element: el, draggable: editable && !fixedNeighbour }).setLngLat(p).addTo(map);
      marker.on('dragstart', () => {
        dragging.current = true;
        latest.current.onHoverKm(null);
      });
      marker.on('drag', () => {
        const q = toLL(marker.getLngLat());
        const L = latest.current;
        const lines: LngLat[][] = [];
        if (L.waypoints[i - 1]) lines.push([L.waypoints[i - 1], q]);
        if (L.waypoints[i + 1]) lines.push([q, L.waypoints[i + 1]]);
        previewRef.current(lines);
      });
      marker.on('dragend', () => {
        dragging.current = false;
        previewRef.current([]);
        latest.current.onMove(i, toLL(marker.getLngLat()));
      });
      return { marker, el };
    });
    markersRef.current = list;
    return () => {
      list.forEach((m) => m.marker.remove());
      markersRef.current = [];
    };
  }, [map, waypoints, legs, editable, color]);

  useEffect(() => {
    markersRef.current.forEach((m, i) => (m.el.dataset.selected = String(i === selected)));
  }, [selected, waypoints, legs, editable, color]);

  // ----- km ticks ------------------------------------------------------------
  useEffect(() => {
    if (!map || line.length < 2) return;
    const total = cum[cum.length - 1];
    const step = kmInterval(total);
    // ticks right next to a waypoint would hide under its marker
    const minGapM = Math.max(120, total * 1000 * 0.012);
    const list: { marker: ML.Marker; el: HTMLElement; pos: LngLat; half: number }[] = [];
    for (let k = step; k < total - step * 0.35; k += step) {
      const pos = pointAtKm(line, cum, k).pos;
      if (latest.current.waypoints.some((w) => haversine(w, pos) < minGapM)) continue;
      const el = document.createElement('div');
      el.className = 'km-marker';
      el.textContent = fmtNum(k, step < 1 ? 1 : 0);
      const half = el.textContent.length * 3.4 + 7;
      list.push({ marker: new maplibregl.Marker({ element: el, opacityWhenCovered: '0' }).setLngLat(pos).addTo(map), el, pos, half });
    }
    // declutter on screen: zoomed out, laps and out-and-back legs put labels on top of each other
    const declutter = () => {
      const wps = latest.current.waypoints.map((w) => map.project(w));
      const shown: { x: number; y: number; half: number }[] = [];
      for (const t of list) {
        const p = map.project(t.pos);
        const clash =
          wps.some((w) => Math.abs(w.x - p.x) < t.half + 12 && Math.abs(w.y - p.y) < 20) ||
          shown.some((o) => Math.abs(o.x - p.x) < o.half + t.half + 4 && Math.abs(o.y - p.y) < 20);
        t.el.style.visibility = clash ? 'hidden' : '';
        if (!clash) shown.push({ x: p.x, y: p.y, half: t.half });
      }
    };
    declutter();
    map.on('moveend', declutter);
    return () => {
      map.off('moveend', declutter);
      list.forEach((t) => t.marker.remove());
    };
  }, [map, line, cum]);

  // ----- hover dot -----------------------------------------------------------
  const hoverMarker = useRef<ML.Marker | null>(null);
  useEffect(() => {
    if (!map) return;
    if (hoverKm == null || line.length < 2) {
      hoverMarker.current?.remove();
      hoverMarker.current = null;
      return;
    }
    const pos = pointAtKm(line, cum, hoverKm).pos;
    if (!hoverMarker.current) {
      const el = document.createElement('div');
      el.className = 'pos-marker';
      el.style.setProperty('--pc', color);
      el.style.pointerEvents = 'none';
      hoverMarker.current = new maplibregl.Marker({ element: el }).setLngLat(pos).addTo(map);
    } else hoverMarker.current.setLngLat(pos);
  }, [map, hoverKm, line, cum, color]);
  useEffect(
    () => () => {
      hoverMarker.current?.remove();
      hoverMarker.current = null;
    },
    [map],
  );

  return null;
}

function waypointEl(kind: 'start' | 'end' | 'via', label: string, loop = false): HTMLElement {
  const el = document.createElement('div');
  el.className = 'wp-marker';
  el.dataset.kind = kind;
  if (loop) el.dataset.loop = 'true';
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', kind === 'start' ? 'Start' : kind === 'end' ? 'Ziel' : `Wegpunkt ${label}`);
  const dot = document.createElement('span');
  dot.className = 'wp-dot';
  dot.textContent = label;
  el.append(dot);
  return el;
}

// ---------------------------------------------------------------------------
//  Saved routes overview (all routes, highlighted one on top)
// ---------------------------------------------------------------------------
export function SavedRoutesLayer({ routes, activeId, onSelect }: { routes: SavedRoute[]; activeId: string | null; onSelect: (id: string) => void }) {
  const { map } = useMapCtx();
  const data = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: 'FeatureCollection',
      features: routes
        .filter((r) => r.coords.length >= 2)
        .map((r) => ({
          type: 'Feature',
          properties: { id: r.id, color: r.color },
          geometry: { type: 'LineString', coordinates: r.coords.map((c) => [c[0], c[1]]) },
        })),
    }),
    [routes],
  );
  const latest = useRef({ data, onSelect, activeId });
  latest.current = { data, onSelect, activeId };

  useMapInstall((m) => {
    m.addSource('tri-saved', { type: 'geojson', data: latest.current.data });
    m.addLayer({
      id: 'tri-saved-casing',
      type: 'line',
      source: 'tri-saved',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#04070d', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 4, 14, 9], 'line-opacity': 0.75 },
    });
    m.addLayer({
      id: 'tri-saved',
      type: 'line',
      source: 'tri-saved',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2, 14, 5], 'line-opacity': 0.85 },
    });
    const click = (e: ML.MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (id) latest.current.onSelect(id);
    };
    const enter = () => (m.getCanvas().style.cursor = 'pointer');
    const leave = () => (m.getCanvas().style.cursor = '');
    m.on('click', 'tri-saved', click);
    m.on('mouseenter', 'tri-saved', enter);
    m.on('mouseleave', 'tri-saved', leave);
    highlight(m);
    return () => {
      m.off('click', 'tri-saved', click);
      m.off('mouseenter', 'tri-saved', enter);
      m.off('mouseleave', 'tri-saved', leave);
      removeLayers(m, ['tri-saved', 'tri-saved-casing'], ['tri-saved']);
    };
  }, []);

  const highlight = (m: ML.Map) => {
    if (!m.getLayer('tri-saved')) return;
    const id = latest.current.activeId;
    m.setPaintProperty('tri-saved', 'line-opacity', id ? ['case', ['==', ['get', 'id'], id], 1, 0.35] : 0.85);
    m.setPaintProperty('tri-saved', 'line-width', id ? ['case', ['==', ['get', 'id'], id], 6, 2.5] : ['interpolate', ['linear'], ['zoom'], 5, 2, 14, 5]);
  };

  useEffect(() => {
    if (!map) return;
    (map.getSource('tri-saved') as ML.GeoJSONSource | undefined)?.setData(data);
  }, [map, data]);
  useEffect(() => {
    if (map) highlight(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, activeId]);

  return null;
}

// ---------------------------------------------------------------------------
//  Start points of the race courses (visible at every zoom, lines need zoom ≥ 3)
// ---------------------------------------------------------------------------
export function CourseStartsLayer({
  index,
  races,
  hoverRaceId,
  onSelect,
}: {
  index: CourseIndexEntry[] | null;
  races: Map<string, Race>;
  hoverRaceId: string | null;
  onSelect: (raceId: string) => void;
}) {
  const { map } = useMapCtx();
  const data = useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: (index ?? [])
        .filter((c) => c.line.length)
        .map((c) => {
          const r = races.get(c.raceId);
          return { type: 'Feature', properties: { raceId: c.raceId, color: r ? CAT_HEX[r.cat] : '#b4ff39' }, geometry: { type: 'Point', coordinates: c.line[0] } };
        }),
    }),
    [index, races],
  );
  const latest = useRef({ data, onSelect, hoverRaceId });
  latest.current = { data, onSelect, hoverRaceId };

  useMapInstall((m) => {
    m.addSource('tri-cstart', { type: 'geojson', data: latest.current.data });
    m.addLayer({
      id: 'tri-cstart-halo',
      type: 'circle',
      source: 'tri-cstart',
      maxzoom: 10,
      paint: { 'circle-radius': 11, 'circle-color': ['get', 'color'], 'circle-opacity': 0.22, 'circle-blur': 0.6 },
    });
    m.addLayer({
      id: 'tri-cstart',
      type: 'circle',
      source: 'tri-cstart',
      maxzoom: 10,
      paint: { 'circle-radius': 5, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#04070d', 'circle-stroke-width': 2 },
    });
    const click = (e: ML.MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.raceId as string | undefined;
      if (id) latest.current.onSelect(id);
    };
    const enter = () => (m.getCanvas().style.cursor = 'pointer');
    const leave = () => (m.getCanvas().style.cursor = '');
    m.on('click', 'tri-cstart', click);
    m.on('mouseenter', 'tri-cstart', enter);
    m.on('mouseleave', 'tri-cstart', leave);
    highlight(m);
    return () => {
      m.off('click', 'tri-cstart', click);
      m.off('mouseenter', 'tri-cstart', enter);
      m.off('mouseleave', 'tri-cstart', leave);
      removeLayers(m, ['tri-cstart', 'tri-cstart-halo'], ['tri-cstart']);
    };
  }, []);

  const highlight = (m: ML.Map) => {
    if (!m.getLayer('tri-cstart')) return;
    const id = latest.current.hoverRaceId ?? '';
    m.setPaintProperty('tri-cstart', 'circle-radius', ['case', ['==', ['get', 'raceId'], id], 8, 5]);
    m.setPaintProperty('tri-cstart', 'circle-stroke-color', ['case', ['==', ['get', 'raceId'], id], '#ffffff', '#04070d']);
    m.setPaintProperty('tri-cstart-halo', 'circle-radius', ['case', ['==', ['get', 'raceId'], id], 20, 11]);
  };

  useEffect(() => {
    if (!map) return;
    (map.getSource('tri-cstart') as ML.GeoJSONSource | undefined)?.setData(data);
  }, [map, data]);
  useEffect(() => {
    if (map) highlight(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, hoverRaceId]);

  return null;
}
