import { useEffect, useMemo, useRef } from 'react';
import Supercluster from 'supercluster';
import type { FeatureCollection, LineString } from 'geojson';
import maplibregl, { type ML } from '@/map/maplibre';
import { removeLayers, useMapCtx, useMapInstall } from '@/map/BaseMap';
import type { CourseDetail, CourseIndexEntry, DistanceCat, LngLat, Race } from '@/types';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { greatCircle, haversine } from '@/lib/geo';
import { useMotionEnabled } from '@/three/SceneCanvas';

export const MARKER_SIZE: Record<DistanceCat, number> = { sprint: 10, olympic: 12, middle: 14, long: 16, extreme: 17 };

// ---------------------------------------------------------------------------
//  Race markers (HTML) with category-aware clusters
// ---------------------------------------------------------------------------
interface ClusterProps {
  sprint: number;
  olympic: number;
  middle: number;
  long: number;
  extreme: number;
}
type PointProps = { id: string; cat: DistanceCat };

export function RaceMarkers({
  races,
  selectedId,
  hoverId,
  seasonIds,
  labels,
  hiddenId = null,
  onSelect,
  onHover,
}: {
  races: Race[];
  selectedId: string | null;
  hoverId: string | null;
  seasonIds: string[];
  labels: boolean;
  /** race whose marker is hidden (e.g. while its course with start/finish markers is shown) */
  hiddenId?: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const { map } = useMapCtx();
  const markers = useRef(new Map<string, { marker: ML.Marker; el: HTMLElement; raceId?: string }>());
  const cb = useRef({ onSelect, onHover });
  cb.current = { onSelect, onHover };
  const byId = useMemo(() => new Map(races.map((r) => [r.id, r])), [races]);

  const index = useMemo(() => {
    const sc = new Supercluster<PointProps, ClusterProps>({
      radius: 44,
      maxZoom: 6,
      map: (p) => ({ sprint: +(p.cat === 'sprint'), olympic: +(p.cat === 'olympic'), middle: +(p.cat === 'middle'), long: +(p.cat === 'long'), extreme: +(p.cat === 'extreme') }),
      reduce: (a, b) => {
        a.sprint += b.sprint;
        a.olympic += b.olympic;
        a.middle += b.middle;
        a.long += b.long;
        a.extreme += b.extreme;
      },
    });
    sc.load(races.map((r) => ({ type: 'Feature', properties: { id: r.id, cat: r.cat }, geometry: { type: 'Point', coordinates: [r.lon, r.lat] } })));
    return sc;
  }, [races]);

  useEffect(() => {
    if (!map) return;
    const current = markers.current;

    const raceEl = (r: Race) => {
      const el = document.createElement('div');
      el.className = 'tri-marker';
      el.style.setProperty('--mc', CAT_HEX[r.cat]);
      el.style.setProperty('--ms', `${MARKER_SIZE[r.cat]}px`);
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.setAttribute('aria-label', `${r.name} – ${CAT_META[r.cat].label}`);
      const halo = document.createElement('span');
      halo.className = 'halo';
      const dot = document.createElement('span');
      dot.className = 'dot';
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = r.name;
      el.append(halo, dot, tag);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        cb.current.onSelect(r.id);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          cb.current.onSelect(r.id);
        }
      });
      el.addEventListener('mouseenter', () => cb.current.onHover(r.id));
      el.addEventListener('mouseleave', () => cb.current.onHover(null));
      return el;
    };

    const clusterEl = (count: number, props: ClusterProps, lngLat: [number, number], clusterId: number) => {
      const el = document.createElement('div');
      el.className = 'tri-cluster';
      const size = Math.round(30 + Math.min(24, Math.sqrt(count) * 6));
      el.style.width = el.style.height = `${size}px`;
      const cats: DistanceCat[] = ['sprint', 'olympic', 'middle', 'long', 'extreme'];
      let acc = 0;
      const stops: string[] = [];
      for (const c of cats) {
        const v = props[c] / count;
        if (!v) continue;
        stops.push(`${CAT_HEX[c]} ${(acc * 360).toFixed(1)}deg ${((acc + v) * 360 - 3).toFixed(1)}deg`, `transparent ${((acc + v) * 360 - 3).toFixed(1)}deg ${((acc + v) * 360).toFixed(1)}deg`);
        acc += v;
      }
      const ring = document.createElement('span');
      ring.className = 'ring';
      ring.style.background = `conic-gradient(${stops.join(',')})`;
      const label = document.createElement('span');
      label.textContent = String(count);
      el.append(ring, label);
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.setAttribute('aria-label', `${count} Rennen – hineinzoomen`);
      const zoomIn = (e: Event) => {
        e.stopPropagation();
        const z = Math.min(index.getClusterExpansionZoom(clusterId) + 0.3, 12);
        map.easeTo({ center: lngLat, zoom: z, duration: 900 });
      };
      el.addEventListener('click', zoomIn);
      el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && zoomIn(e));
      return el;
    };

    const update = () => {
      const zoom = map.getZoom();
      let bbox: [number, number, number, number] = [-180, -85, 180, 85];
      if (zoom > 3.5) {
        const b = map.getBounds();
        bbox = [Math.max(-180, b.getWest() - 2), Math.max(-85, b.getSouth() - 2), Math.min(180, b.getEast() + 2), Math.min(85, b.getNorth() + 2)];
      }
      const items = index.getClusters(bbox, Math.round(zoom));
      const seen = new Set<string>();
      for (const f of items) {
        const [lon, lat] = f.geometry.coordinates as [number, number];
        const p = f.properties as PointProps & Partial<ClusterProps> & { cluster?: boolean; cluster_id?: number; point_count?: number };
        if (p.cluster) {
          const key = `c-${p.cluster_id}-${p.point_count}`;
          seen.add(key);
          if (!current.has(key)) {
            const el = clusterEl(p.point_count!, p as unknown as ClusterProps, [lon, lat], p.cluster_id!);
            const marker = new maplibregl.Marker({ element: el, opacityWhenCovered: '0' }).setLngLat([lon, lat]).addTo(map);
            current.set(key, { marker, el });
          }
        } else {
          const r = byId.get(p.id);
          if (!r) continue;
          const key = `r-${r.id}`;
          seen.add(key);
          if (!current.has(key)) {
            const el = raceEl(r);
            const marker = new maplibregl.Marker({ element: el, opacityWhenCovered: '0' }).setLngLat([r.lon, r.lat]).addTo(map);
            current.set(key, { marker, el, raceId: r.id });
          }
        }
      }
      for (const [key, v] of current) {
        if (!seen.has(key)) {
          v.marker.remove();
          current.delete(key);
        }
      }
      map.fire('tri-markers');
    };

    update();
    map.on('moveend', update);
    map.on('zoomend', update);
    return () => {
      map.off('moveend', update);
      map.off('zoomend', update);
      for (const v of current.values()) v.marker.remove();
      current.clear();
    };
  }, [map, index, byId]);

  // state attributes (selected / hover / season / labels)
  useEffect(() => {
    if (!map) return;
    const apply = () => {
      for (const v of markers.current.values()) {
        if (!v.raceId) continue;
        const sel = v.raceId === selectedId;
        v.el.dataset.selected = String(sel);
        v.el.dataset.hover = String(v.raceId === hoverId);
        v.el.dataset.season = String(seasonIds.includes(v.raceId));
        v.el.dataset.labels = String(labels);
        v.el.style.zIndex = sel ? '30' : v.raceId === hoverId ? '20' : '';
        v.el.style.visibility = v.raceId === hiddenId ? 'hidden' : '';
      }
    };
    apply();
    map.on('tri-markers', apply);
    return () => {
      map.off('tri-markers', apply);
    };
  }, [map, selectedId, hoverId, seasonIds, labels, hiddenId]);

  return null;
}

// ---------------------------------------------------------------------------
//  Course overview lines (all pre-computed courses)
// ---------------------------------------------------------------------------
export function CourseLines({
  index,
  races,
  visibleIds,
  show,
  onSelect,
}: {
  index: CourseIndexEntry[] | null;
  races: Race[];
  visibleIds: string[];
  show: boolean;
  onSelect: (raceId: string) => void;
}) {
  const { map } = useMapCtx();
  const data = useMemo<FeatureCollection<LineString>>(() => {
    const cat = new Map(races.map((r) => [r.id, r.cat]));
    return {
      type: 'FeatureCollection',
      features: (index ?? []).map((c) => ({
        type: 'Feature',
        properties: { raceId: c.raceId, color: CAT_HEX[cat.get(c.raceId) ?? 'long'] },
        geometry: { type: 'LineString', coordinates: c.line },
      })),
    };
  }, [index, races]);
  const latest = useRef({ data, visibleIds, show, onSelect });
  latest.current = { data, visibleIds, show, onSelect };

  useMapInstall((m) => {
    m.addSource('tri-courses', { type: 'geojson', data: latest.current.data });
    m.addLayer({
      id: 'tri-courses-glow',
      type: 'line',
      source: 'tri-courses',
      minzoom: 3,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 3, 10, 10], 'line-opacity': 0.22, 'line-blur': 4 },
    });
    m.addLayer({
      id: 'tri-courses',
      type: 'line',
      source: 'tri-courses',
      minzoom: 3,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.2, 8, 2.4, 12, 3.5], 'line-opacity': 0.9 },
    });
    const click = (e: ML.MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.raceId as string | undefined;
      if (id) latest.current.onSelect(id);
    };
    const enter = () => (m.getCanvas().style.cursor = 'pointer');
    const leave = () => (m.getCanvas().style.cursor = '');
    m.on('click', 'tri-courses', click);
    m.on('mouseenter', 'tri-courses', enter);
    m.on('mouseleave', 'tri-courses', leave);
    applyFilter(m);
    return () => {
      m.off('click', 'tri-courses', click);
      m.off('mouseenter', 'tri-courses', enter);
      m.off('mouseleave', 'tri-courses', leave);
      removeLayers(m, ['tri-courses', 'tri-courses-glow'], ['tri-courses']);
    };
  }, []);

  const applyFilter = (m: ML.Map) => {
    const { visibleIds: ids, show: s } = latest.current;
    for (const l of ['tri-courses', 'tri-courses-glow']) {
      if (!m.getLayer(l)) continue;
      m.setFilter(l, ['in', ['get', 'raceId'], ['literal', ids]]);
      m.setLayoutProperty(l, 'visibility', s ? 'visible' : 'none');
    }
  };

  useEffect(() => {
    if (!map) return;
    const src = map.getSource('tri-courses') as ML.GeoJSONSource | undefined;
    src?.setData(data);
  }, [map, data]);

  useEffect(() => {
    if (map) applyFilter(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, visibleIds, show]);

  return null;
}

// ---------------------------------------------------------------------------
//  Selected course: full resolution line, direction animation, POIs
// ---------------------------------------------------------------------------
export const DASH_SEQ: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
];

export function SelectedCourse({ course, color = '#b4ff39' }: { course: CourseDetail | null; color?: string }) {
  const { map } = useMapCtx();
  const motion = useMotionEnabled();
  const latest = useRef(course);
  latest.current = course;

  const data = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: 'FeatureCollection',
      features: course ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: course.full } }] : [],
    }),
    [course],
  );

  useMapInstall((m) => {
    m.addSource('tri-sel', { type: 'geojson', data, lineMetrics: true });
    m.addLayer({ id: 'tri-sel-casing', type: 'line', source: 'tri-sel', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#04070d', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 5, 14, 11], 'line-opacity': 0.85 } });
    m.addLayer({
      id: 'tri-sel-line',
      type: 'line',
      source: 'tri-sel',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 3, 14, 6.5],
        'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, '#2ee6ff', 0.5, color, 1, '#ff6a3d'],
      },
    });
    m.addLayer({ id: 'tri-sel-dash', type: 'line', source: 'tri-sel', layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.2, 14, 2.4], 'line-opacity': 0.75, 'line-dasharray': DASH_SEQ[0] } });
    return () => removeLayers(m, ['tri-sel-dash', 'tri-sel-line', 'tri-sel-casing'], ['tri-sel']);
  }, []);

  useEffect(() => {
    if (!map) return;
    (map.getSource('tri-sel') as ML.GeoJSONSource | undefined)?.setData(data);
  }, [map, data]);

  // marching ants show the riding direction
  useEffect(() => {
    if (!map || !course || !motion) return;
    let step = 0;
    const id = window.setInterval(() => {
      step = (step + 1) % DASH_SEQ.length;
      if (map.getLayer('tri-sel-dash')) map.setPaintProperty('tri-sel-dash', 'line-dasharray', DASH_SEQ[step]);
    }, 75);
    return () => window.clearInterval(id);
  }, [map, course, motion]);

  // POI markers – points closer than ~1.2 km share one label (e.g. "Swim · T1")
  useEffect(() => {
    if (!map || !course) return;
    const raw: { p: LngLat | null; label: string; cls: string }[] = [
      { p: course.swim, label: 'Swim', cls: 'swim' },
      { p: course.t1, label: 'T1', cls: 't' },
      { p: course.t2, label: 'T2', cls: 't' },
      { p: course.finish, label: 'Ziel', cls: 'finish' },
    ];
    const groups: { p: LngLat; labels: string[]; cls: string }[] = [];
    for (const poi of raw) {
      if (!poi.p) continue;
      const near = groups.find((g) => haversine(g.p, poi.p!) < 1200);
      if (near) {
        near.labels.push(poi.label);
        if (poi.cls === 'finish') near.cls = 'finish';
      } else groups.push({ p: poi.p, labels: [poi.label], cls: poi.cls });
    }
    const list: ML.Marker[] = [];
    for (const g of groups) {
      const el = document.createElement('div');
      el.className = `poi-marker poi-${g.cls}`;
      el.textContent = g.labels.join(' · ');
      list.push(new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -4], opacityWhenCovered: '0.15' }).setLngLat(g.p).addTo(map));
    }
    return () => list.forEach((m) => m.remove());
  }, [map, course]);

  return null;
}

// ---------------------------------------------------------------------------
//  Season trip: animated great-circle arcs between season races (by date)
// ---------------------------------------------------------------------------
export function SeasonTrip({ points, visible }: { points: LngLat[]; visible: boolean }) {
  const { map } = useMapCtx();
  const motion = useMotionEnabled();
  const data = useMemo<FeatureCollection<LineString>>(() => {
    const features: FeatureCollection<LineString>['features'] = [];
    for (let i = 1; i < points.length; i++) {
      features.push({ type: 'Feature', properties: { i }, geometry: { type: 'LineString', coordinates: greatCircle(points[i - 1], points[i], 96) } });
    }
    return { type: 'FeatureCollection', features };
  }, [points]);
  const latest = useRef({ data, visible });
  latest.current = { data, visible };

  useMapInstall((m) => {
    m.addSource('tri-trip', { type: 'geojson', data: latest.current.data });
    const before = m.getLayer('tri-courses-glow') ? 'tri-courses-glow' : undefined;
    m.addLayer(
      {
        id: 'tri-trip',
        type: 'line',
        source: 'tri-trip',
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility: latest.current.visible ? 'visible' : 'none' },
        paint: { 'line-color': '#ffffff', 'line-width': 1.6, 'line-opacity': 0.55, 'line-dasharray': [0, 2, 2] },
      },
      before,
    );
    return () => removeLayers(m, ['tri-trip'], ['tri-trip']);
  }, []);

  useEffect(() => {
    if (!map) return;
    (map.getSource('tri-trip') as ML.GeoJSONSource | undefined)?.setData(data);
  }, [map, data]);

  useEffect(() => {
    if (!map || !map.getLayer('tri-trip')) return;
    map.setLayoutProperty('tri-trip', 'visibility', visible ? 'visible' : 'none');
  }, [map, visible]);

  useEffect(() => {
    if (!map || !visible || !motion || points.length < 2) return;
    let step = 0;
    const id = window.setInterval(() => {
      step = (step + 1) % DASH_SEQ.length;
      if (map.getLayer('tri-trip')) map.setPaintProperty('tri-trip', 'line-dasharray', DASH_SEQ[step]);
    }, 110);
    return () => window.clearInterval(id);
  }, [map, visible, motion, points.length]);

  return null;
}
