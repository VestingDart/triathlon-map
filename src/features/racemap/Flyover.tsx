import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Pause, Play, Square } from 'lucide-react';
import maplibregl, { type ML } from '@/map/maplibre';
import type { CourseDetail } from '@/types';
import { bearing, pointAtKm, valueAtKm } from '@/lib/geo';
import { fmtNum } from '@/lib/format';
import { ElevationChart } from '@/components/charts/ElevationChart';
import { IconButton } from '@/components/ui/primitives';
import { Segmented } from '@/components/ui/inputs';

export interface FlyoverState {
  active: boolean;
  playing: boolean;
  km: number;
  speed: number;
}

/** Anything with a line, cumulative km and elevations can be flown: race courses and planned routes */
export type FlyTrack = Pick<CourseDetail, 'full' | 'dist' | 'ele'>;

/** Base speed: long courses fly faster so a flight lasts roughly 40–110 s at 1× */
const baseKmPerSec = (totalKm: number) => Math.min(1.6, Math.max(0.25, totalKm / 90));

function lerpAngle(a: number, b: number, t: number) {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * t;
}

/** Camera flight along a course with a rider marker. */
export function useFlyover(map: ML.Map | null, course: FlyTrack | null) {
  const [state, setState] = useState<FlyoverState>({ active: false, playing: false, km: 0, speed: 1 });
  const kmRef = useRef(0);
  const speedRef = useRef(1);
  const bearingRef = useRef<number | null>(null);
  const markerRef = useRef<ML.Marker | null>(null);
  const savedView = useRef<{ center: ML.LngLat; zoom: number; pitch: number; bearing: number } | null>(null);

  const place = useCallback(
    (km: number, dt: number) => {
      if (!map || !course) return;
      const total = course.dist[course.dist.length - 1];
      const p = pointAtKm(course.full, course.dist, km).pos;
      const ahead = pointAtKm(course.full, course.dist, Math.min(total, km + 1.1)).pos;
      const target = bearing(p, ahead);
      bearingRef.current = bearingRef.current == null ? target : lerpAngle(bearingRef.current, target, 1 - Math.exp(-dt * 1.8));
      map.jumpTo({ center: p, bearing: bearingRef.current, pitch: 64, zoom: 13.2 });
      markerRef.current?.setLngLat(p);
    },
    [map, course],
  );

  const start = useCallback(() => {
    if (!map || !course) return;
    savedView.current = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    const el = document.createElement('div');
    el.className = 'pos-marker';
    markerRef.current?.remove();
    markerRef.current = new maplibregl.Marker({ element: el }).setLngLat(course.full[0]).addTo(map);
    kmRef.current = 0;
    bearingRef.current = null;
    const first = course.full[0];
    map.flyTo({ center: first, zoom: 13.2, pitch: 64, bearing: bearing(first, course.full[Math.min(20, course.full.length - 1)]), duration: 1800, essential: true });
    window.setTimeout(() => setState((s) => ({ ...s, active: true, playing: true, km: 0 })), 1850);
    setState((s) => ({ ...s, active: true, playing: false, km: 0 }));
  }, [map, course]);

  /** Ends the flight; the page decides where the camera goes next. */
  const stop = useCallback(() => {
    markerRef.current?.remove();
    markerRef.current = null;
    setState((s) => ({ ...s, active: false, playing: false }));
  }, []);

  const toggle = useCallback(() => setState((s) => ({ ...s, playing: !s.playing })), []);
  const setSpeed = useCallback((v: number) => {
    speedRef.current = v;
    setState((s) => ({ ...s, speed: v }));
  }, []);
  const seek = useCallback(
    (km: number) => {
      kmRef.current = km;
      bearingRef.current = null;
      place(km, 1);
      setState((s) => ({ ...s, km }));
    },
    [place],
  );

  // animation loop
  useEffect(() => {
    if (!state.active || !state.playing || !map || !course) return;
    const total = course.dist[course.dist.length - 1];
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      kmRef.current = Math.min(total, kmRef.current + dt * baseKmPerSec(total) * speedRef.current);
      place(kmRef.current, dt);
      if (t - lastUi > 120) {
        lastUi = t;
        setState((s) => ({ ...s, km: kmRef.current }));
      }
      if (kmRef.current >= total) {
        setState((s) => ({ ...s, playing: false, km: total }));
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // user interaction pauses the flight
    const pause = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setState((s) => ({ ...s, playing: false }));
    };
    map.on('dragstart', pause);
    map.on('wheel', pause);
    return () => {
      cancelAnimationFrame(raf);
      map.off('dragstart', pause);
      map.off('wheel', pause);
    };
  }, [state.active, state.playing, map, course, place]);

  // course changes end the flight
  useEffect(() => {
    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
    };
  }, [course]);
  useEffect(() => {
    setState((s) => (s.active ? { ...s, active: false, playing: false } : s));
  }, [course]);

  return { state, start, stop, toggle, setSpeed, seek, savedView };
}

export function FlyoverHud({ fly, course, name }: { fly: ReturnType<typeof useFlyover>; course: FlyTrack; name: string }) {
  const total = course.dist[course.dist.length - 1];
  const km = fly.state.km;
  const ele = valueAtKm(course.dist, course.ele, km);
  const ele2 = valueAtKm(course.dist, course.ele, Math.min(total, km + 0.3));
  const grade = ((ele2 - ele) / 300) * 100;
  return (
    <motion.div
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 30, opacity: 0 }}
      className="glass-strong pointer-events-auto w-full max-w-[640px] rounded-3xl p-4"
    >
      <div className="flex items-center gap-3">
        <IconButton icon={fly.state.playing ? Pause : Play} label={fly.state.playing ? 'Pause' : 'Abspielen'} onClick={fly.toggle} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12px] font-bold tracking-wide text-ink-400 uppercase">Flyover · {name}</div>
          <div className="flex items-baseline gap-4">
            <span className="font-display text-[26px] leading-none font-bold text-white">
              {fmtNum(km, 1)}
              <span className="ml-1 text-[14px] text-ink-400">/ {fmtNum(total, 0)} km</span>
            </span>
            <span className="text-[13px] font-semibold text-ink-200 tabular">{fmtNum(ele)} m</span>
            <span className="text-[13px] font-semibold text-ink-200 tabular">
              {grade >= 0 ? '+' : ''}
              {fmtNum(grade, 1)} %
            </span>
          </div>
        </div>
        <Segmented
          size="sm"
          value={String(fly.state.speed)}
          onChange={(v) => fly.setSpeed(Number(v))}
          options={[
            { value: '1', label: '1×' },
            { value: '2', label: '2×' },
            { value: '4', label: '4×' },
          ]}
        />
        <IconButton icon={Square} label="Flyover beenden" onClick={fly.stop} size="sm" />
      </div>
      <div
        className="relative mt-3 cursor-ew-resize"
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          fly.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total);
        }}
        onPointerMove={(e) => {
          if (!e.buttons) return;
          const r = e.currentTarget.getBoundingClientRect();
          fly.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total);
        }}
        title="Klicken oder ziehen zum Springen"
      >
        <div className="pointer-events-none">
          <ElevationChart dist={course.dist} ele={course.ele} height={64} compact progressKm={km} hoverKm={km} label="Höhenprofil Flyover" />
        </div>
      </div>
    </motion.div>
  );
}
