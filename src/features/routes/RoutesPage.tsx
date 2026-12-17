import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FileUp, Save, Upload } from 'lucide-react';
import type { ML } from '@/map/maplibre';
import { BaseMap, type MapView } from '@/map/BaseMap';
import type { CourseIndexEntry, LngLat, LngLatEle, SavedRoute, Sport } from '@/types';
import { useApp } from '@/store/app';
import { exportFile, toast } from '@/store/ui';
import { loadCourse, useCourseIndex } from '@/data/courses';
import { useRaces } from '@/data/raceUtils';
import { cumulativeKm, haversine, valueAtKm } from '@/lib/geo';
import { detectClimbs } from '@/lib/climbs';
import { parseGpx, readFileText, toGpx } from '@/lib/files';
import { fmtDuration, fmtKm, fmtNum, slugify, uid } from '@/lib/format';
import { navigate, useIsDesktop } from '@/lib/hooks';
import { useMotionEnabled } from '@/lib/motion';
import { Segmented } from '@/components/ui/inputs';
import { Button, cx } from '@/components/ui/primitives';
import { CourseLines } from '@/features/racemap/RaceLayers';
import { FlyoverHud, useFlyover, type FlyTrack } from '@/features/racemap/Flyover';
import { LayerButton, LayerPopover, NavControls, OfflineBadge } from '@/features/racemap/MapControls';
import { CourseStartsLayer, PlannerLayers, SavedRoutesLayer } from './PlannerLayers';
import { SPORT_COLOR, draftFromSaved, draftFromTrack, joinPlanLegs, pendingLegs, usePlanner, type Draft } from './planner';
import { estimateRoute } from './estimate';
import { gradeGradient, lineBounds, trackForExport } from './track';
import { CoursesPanel, PlaceSearch, PlanPanel, ProfileDock, SavedPanel, useTrackProfile, type PlaceHit } from './RoutePanels';

type Tab = 'plan' | 'saved' | 'courses';
type Pad = { top: number; bottom: number; left: number; right: number };

const PANEL_W = 400;
const DOCK_H = 236;
const NO_LINE: LngLatEle[] = [];
const DEFAULT_VIEW: MapView = { center: [10.45, 50.6], zoom: 5.3 };

const GPX_TYPE: Record<Sport, string> = { bike: 'cycling', run: 'running', swim: 'swimming' };

function autoName(sport: Sport, km: number, loop: boolean) {
  const base = sport === 'bike' ? (loop ? 'Radrunde' : 'Radstrecke') : sport === 'run' ? (loop ? 'Laufrunde' : 'Laufstrecke') : 'Schwimmstrecke';
  return sport === 'swim' ? `${base} ${fmtNum(km * 1000)} m` : `${base} ${fmtNum(km, km < 20 ? 1 : 0)} km`;
}

export default function RoutesPage({ param }: { param: string | null }) {
  const isDesktop = useIsDesktop();
  const motionOn = useMotionEnabled();
  const settings = useApp((s) => s.settings);
  const athlete = useApp((s) => s.profile);
  const routes = useApp((s) => s.routes);
  const saveRoute = useApp((s) => s.saveRoute);
  const deleteRoute = useApp((s) => s.deleteRoute);
  const races = useRaces();
  const raceMap = useMemo(() => new Map(races.map((r) => [r.id, r])), [races]);
  const courseIndex = useCourseIndex();

  const draft = usePlanner((s) => s.draft);
  const selected = usePlanner((s) => s.selected);
  const lineStyle = usePlanner((s) => s.lineStyle);
  const bikeIntensity = usePlanner((s) => s.bikeIntensity);
  const bikeKind = usePlanner((s) => s.bikeKind);
  const runEffort = usePlanner((s) => s.runEffort);
  const swimEffort = usePlanner((s) => s.swimEffort);

  const [tab, setTab] = useState<Tab>('plan');
  const [map, setMap] = useState<ML.Map | null>(null);
  const [offline, setOffline] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  const [hoverSaved, setHoverSaved] = useState<string | null>(null);
  const [hoverCourse, setHoverCourse] = useState<string | null>(null);
  const [loadingCourse, setLoadingCourse] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetH, setSheetH] = useState(0);
  const sheetObserver = useRef<ResizeObserver | null>(null);
  const sheetRef = useCallback((el: HTMLElement | null) => {
    sheetObserver.current?.disconnect();
    sheetObserver.current = null;
    if (!el) {
      setSheetH(0);
      return;
    }
    const ro = new ResizeObserver(([e]) => setSheetH(Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)));
    ro.observe(el);
    sheetObserver.current = ro;
  }, []);
  const [dropActive, setDropActive] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // ----- derived track data ------------------------------------------------
  const line = useMemo(() => joinPlanLegs(draft.legs), [draft.legs]);
  const cum = useMemo(() => cumulativeKm(line), [line]);
  const total = cum.length ? cum[cum.length - 1] : 0;
  const pending = pendingLegs(draft) > 0;
  const isSwim = draft.sport === 'swim';
  const track = useTrackProfile(isSwim ? NO_LINE : line, pending);
  const profile = track.profile;
  const climbs = useMemo(() => (profile ? detectClimbs(profile.dist, profile.ele, 3, 0.5).filter((c) => c.category) : []), [profile]);
  const color = SPORT_COLOR[draft.sport];
  const gradient = useMemo(() => (lineStyle === 'grade' && !isSwim ? gradeGradient(line, cum, profile) : null), [lineStyle, isSwim, line, cum, profile]);
  const estimate = useMemo(
    () => estimateRoute(draft.sport, total, profile, athlete, { bikeIntensity, bikeKind, runEffort, swimEffort }),
    [draft.sport, total, profile, athlete, bikeIntensity, bikeKind, runEffort, swimEffort],
  );
  const loop = draft.waypoints.length >= 3 && haversine(draft.waypoints[0], draft.waypoints[draft.waypoints.length - 1]) < 25;
  const busy = pending || (!isSwim && track.loading && !track.failed);

  // ----- flyover -------------------------------------------------------------
  const flyTrack = useMemo<FlyTrack | null>(() => {
    if (line.length < 2 || total < 0.2) return null;
    if (!isSwim && !profile && !track.failed) return null;
    const ele = profile ? cum.map((k) => valueAtKm(profile.dist, profile.ele, k)) : cum.map(() => 0);
    return { full: line.map((c) => [c[0], c[1]] as LngLat), dist: cum, ele };
  }, [line, cum, total, profile, isSwim, track.failed]);
  const fly = useFlyover(map, flyTrack);
  const cinematic = fly.state.active;
  const editable = tab === 'plan' && !cinematic;

  // ----- camera --------------------------------------------------------------
  const dockVisible = isDesktop && tab === 'plan' && !cinematic && !isSwim && line.length >= 2;
  const padding = useMemo<Pad>(() => {
    if (isDesktop) return { top: 124, bottom: dockVisible ? DOCK_H + 48 : 64, left: PANEL_W + 64, right: 92 };
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    // top clears the search bar and the offline badge below it
    return { top: 150, bottom: sheetOpen ? Math.round(vh * 0.64) + 100 : 260, left: 32, right: 56 };
  }, [isDesktop, dockVisible, sheetOpen]);
  const offsetFor = (p: Pad): [number, number] => [(p.left - p.right) / 2, (p.top - p.bottom) / 2];
  // camera moves read the padding at call time (panels may have changed since the callback was made)
  const padRef = useRef(padding);
  padRef.current = padding;

  const fitTo = useCallback(
    (coords: (LngLat | LngLatEle)[], animate = true, maxZoom = 15) => {
      if (!map) return;
      const b = lineBounds(coords);
      if (!b) return;
      map.fitBounds(b, { padding: padRef.current, maxZoom, duration: motionOn && animate ? 1300 : 0, essential: true });
    },
    [map, motionOn],
  );

  const initialView = useMemo<MapView>(() => {
    const d = usePlanner.getState().draft;
    const first = d.waypoints[0];
    if (first) return { center: first, zoom: 11 };
    const home = useApp.getState().profile.home;
    if (home) return { center: [home.lon, home.lat], zoom: 10.5 };
    return DEFAULT_VIEW;
  }, []);

  // first frame: show the whole draft
  const framed = useRef(false);
  useEffect(() => {
    if (!map || framed.current) return;
    framed.current = true;
    if (param) return; // handled by the param effect
    if (line.length >= 2) fitTo(line, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  // ----- loading drafts ------------------------------------------------------
  const loadDraft = useCallback(
    (d: Draft, title: string) => {
      const prev = usePlanner.getState().draft;
      usePlanner.getState().load(d);
      setTab('plan');
      setHoverKm(null);
      // on phones the open sheet would leave a sliver of map: fold it so the route gets the screen
      setSheetOpen(false);
      const coords = joinPlanLegs(d.legs);
      window.setTimeout(() => fitTo(coords), 30);
      toast({
        kind: 'ok',
        title,
        text: `${fmtKm(cumulativeKm(coords).at(-1) ?? 0)}`,
        action: prev.dirty && prev.waypoints.length >= 2 ? { label: 'Rückgängig', run: () => usePlanner.getState().undo() } : undefined,
      });
    },
    [fitTo],
  );

  const loadSaved = useCallback((r: SavedRoute) => loadDraft(draftFromSaved(r), `„${r.name}“ geladen`), [loadDraft]);

  const loadCourseEntry = useCallback(
    async (c: CourseIndexEntry) => {
      setLoadingCourse(c.id);
      try {
        const detail = await loadCourse(c.id);
        const race = raceMap.get(c.raceId);
        const coords: LngLatEle[] = detail.full.map((p, i) => [p[0], p[1], detail.ele[i]]);
        const d = draftFromTrack(`${race?.name ?? c.name} – Radstrecke`, coords, 'course', 'bike');
        loadDraft(d, 'Rennstrecke als Vorlage geladen');
      } catch {
        toast({ kind: 'error', title: 'Strecke konnte nicht geladen werden' });
      } finally {
        setLoadingCourse(null);
      }
    },
    [raceMap, loadDraft],
  );

  // #strecken-<id> opens a saved route
  const paramDone = useRef<string | null>(null);
  useEffect(() => {
    if (!map || !param || paramDone.current === param) return;
    paramDone.current = param;
    const r = useApp.getState().routes.find((x) => x.id === param);
    if (r) {
      if (usePlanner.getState().draft.id !== r.id) loadSaved(r);
      else fitTo(joinPlanLegs(usePlanner.getState().draft.legs), false);
    } else toast({ kind: 'warn', title: 'Strecke nicht gefunden', text: 'Sie wurde vielleicht gelöscht.' });
    navigate('strecken');
  }, [map, param, loadSaved, fitTo]);

  // ----- GPX import/export -----------------------------------------------------
  const importFile = useCallback(
    async (file: File) => {
      try {
        if (file.size > 40 * 1024 * 1024) throw new Error('Die Datei ist größer als 40 MB.');
        const gpx = parseGpx(await readFileText(file));
        loadDraft(draftFromTrack(gpx.name, gpx.coords, 'gpx', usePlanner.getState().draft.sport), `„${gpx.name}“ importiert`);
      } catch (e) {
        toast({ kind: 'error', title: 'Import fehlgeschlagen', text: e instanceof Error ? e.message : 'Unbekannter Fehler' });
      }
    },
    [loadDraft],
  );

  const exportGpx = (name: string, coords: LngLatEle[], sport: Sport) =>
    exportFile({
      title: 'GPX exportieren',
      filename: `${slugify(name) || 'strecke'}.gpx`,
      mime: 'application/gpx+xml',
      content: toGpx(name, coords, GPX_TYPE[sport]),
      hint: 'Für Garmin, Wahoo, Komoot, Strava & Co.',
    });

  const exportDraft = () => {
    if (line.length < 2) return;
    exportGpx(draft.name.trim() || autoName(draft.sport, total, loop), trackForExport(line, profile), draft.sport);
  };

  // ----- save ----------------------------------------------------------------
  const save = (asCopy = false) => {
    const d = usePlanner.getState().draft;
    if (d.waypoints.length < 2 || line.length < 2) return;
    if (busy) {
      toast({ kind: 'info', title: 'Einen Moment …', text: 'Strecke und Höhenprofil werden noch berechnet.' });
      return;
    }
    const now = Date.now();
    const existing = d.id && !asCopy ? useApp.getState().routes.find((r) => r.id === d.id) : undefined;
    const baseName = d.name.trim() || autoName(d.sport, total, loop);
    const route: SavedRoute = {
      id: existing?.id ?? uid('route'),
      name: asCopy ? `${baseName} (Kopie)` : baseName,
      sport: d.sport,
      color: SPORT_COLOR[d.sport],
      waypoints: d.waypoints,
      coords: trackForExport(line, profile),
      routing: d.routing,
      modes: d.modes,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      length: total,
      gain: profile?.gain ?? 0,
      loss: profile?.loss ?? 0,
      notes: d.notes || undefined,
      source: d.source,
    };
    saveRoute(route);
    usePlanner.getState().markSaved(route.id, route.name);
    toast({
      kind: 'ok',
      title: existing ? 'Strecke aktualisiert' : asCopy ? 'Kopie gespeichert' : 'Strecke gespeichert',
      text: `${route.name} · ${fmtKm(total)}`,
      action: { label: 'Meine Strecken', run: () => setTab('saved') },
    });
  };

  const removeSaved = (r: SavedRoute) => {
    deleteRoute(r.id);
    if (usePlanner.getState().draft.id === r.id) usePlanner.getState().detach();
    toast({ kind: 'info', title: 'Strecke gelöscht', text: r.name, action: { label: 'Rückgängig', run: () => saveRoute(r) } });
  };

  // ----- navigation helpers ----------------------------------------------------
  const pickPlace = (h: PlaceHit) => {
    if (!map) return;
    map.flyTo({ center: h.center, zoom: h.zoom, offset: offsetFor(padding), duration: motionOn ? 1800 : 0, essential: true });
  };
  const focusWaypoint = (i: number) => {
    const p = usePlanner.getState().draft.waypoints[i];
    if (!map || !p) return;
    map.easeTo({ center: p, zoom: Math.max(map.getZoom(), 12.5), offset: offsetFor(padding), duration: motionOn ? 700 : 0 });
  };
  const fitAll = () => {
    if (tab === 'plan' && line.length >= 2) return fitTo(line);
    if (tab === 'saved' && routes.length) return fitTo(routes.flatMap((r) => r.coords));
    if (tab === 'courses' && courseIndex?.length) {
      // courses around home (or Europe) first – the full list spans the globe
      const home = useApp.getState().profile.home;
      const center: LngLat = home ? [home.lon, home.lat] : [10, 50];
      const near = courseIndex.filter((c) => haversine([(c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2], center) < 1_400_000);
      const pick = near.length >= 3 ? near : courseIndex;
      return fitTo(
        pick.flatMap((c) => [[c.bbox[0], c.bbox[1]] as LngLat, [c.bbox[2], c.bbox[3]] as LngLat]),
        true,
        7,
      );
    }
    const home = useApp.getState().profile.home;
    map?.flyTo({ center: home ? [home.lon, home.lat] : DEFAULT_VIEW.center, zoom: home ? 10.5 : DEFAULT_VIEW.zoom, duration: motionOn ? 1200 : 0 });
  };

  // frame the content of a tab when switching to it
  const lastTab = useRef<Tab>(tab);
  useEffect(() => {
    if (lastTab.current === tab) return;
    lastTab.current = tab;
    setHoverKm(null);
    if (tab === 'saved' && routes.length) fitAll();
    if (tab === 'courses') fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // after a flyover: frame the route again
  const wasFlying = useRef(false);
  useEffect(() => {
    if (cinematic) {
      wasFlying.current = true;
      return;
    }
    if (!wasFlying.current) return;
    wasFlying.current = false;
    map?.easeTo({ pitch: 0, bearing: 0, duration: 0 });
    fitTo(line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cinematic]);

  const startFly = () => {
    if (!flyTrack) return;
    setLayersOpen(false);
    setSheetOpen(false);
    fly.start();
  };

  // ----- keyboard ---------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const P = usePlanner.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) P.redo();
        else P.undo();
      } else if (mod && k === 'y') {
        e.preventDefault();
        P.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && P.selected != null && tab === 'plan') {
        e.preventDefault();
        P.removeWaypoint(P.selected);
      } else if (e.key === 'Escape' && P.selected != null) P.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

  // ----- drag & drop -----------------------------------------------------------
  const onDragOver = (e: DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dropActive) setDropActive(true);
  };
  const onDragLeave = (e: DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropActive(false);
  };
  const onDrop = (e: DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    setDropActive(false);
    const f = e.dataTransfer.files[0];
    if (f) importFile(f);
  };

  // ----- panels ------------------------------------------------------------------
  const courseIds = useMemo(() => (courseIndex ?? []).map((c) => c.raceId), [courseIndex]);
  const canFly = !!flyTrack && !busy;
  const planPanel = (
    <PlanPanel
      total={total}
      profile={profile ?? track.shown}
      profileLoading={busy}
      estimate={estimate}
      climbs={climbs}
      showProfile={!isDesktop}
      hoverKm={hoverKm}
      onHoverKm={setHoverKm}
      onSave={save}
      onExport={exportDraft}
      onImport={() => fileRef.current?.click()}
      onFly={startFly}
      onFocusWaypoint={focusWaypoint}
      onOpenCourses={() => setTab('courses')}
      canFly={canFly}
      dockProfile={dockVisible}
    />
  );
  const savedPanel = (
    <SavedPanel
      routes={routes}
      activeId={draft.id}
      hoverId={hoverSaved}
      onHover={setHoverSaved}
      onLoad={loadSaved}
      onExport={(r) => exportGpx(r.name, r.coords, r.sport)}
      onDelete={removeSaved}
      onPlan={() => setTab('plan')}
    />
  );
  const coursesPanel = <CoursesPanel index={courseIndex} races={raceMap} hoverId={hoverCourse} onHover={setHoverCourse} onLoad={loadCourseEntry} loadingId={loadingCourse} />;
  const tabs = (
    <Segmented<Tab>
      full
      size="sm"
      value={tab}
      onChange={setTab}
      options={[
        { value: 'plan', label: 'Planer' },
        { value: 'saved', label: `Meine${routes.length ? ` · ${routes.length}` : ''}` },
        { value: 'courses', label: 'Rennstrecken' },
      ]}
    />
  );

  // map attribution and scale sit above whatever covers the bottom: the profile dock or the phone sheet
  const mobileSheet = !isDesktop && !cinematic && sheetH > 0;
  const dockOffset = isDesktop ? (dockVisible ? `${DOCK_H + 16}px` : '0px') : mobileSheet ? `calc(${sheetH}px + var(--safe-bottom) + 92px)` : '0px';
  const rootStyle = { ['--dock-h' as string]: dockOffset } as CSSProperties;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-ink-900"
      data-plan-edit={editable}
      data-dock={isDesktop ? dockVisible : mobileSheet}
      style={rootStyle}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <BaseMap
        styleId={settings.mapStyle}
        globe={settings.globe}
        terrain={settings.terrain}
        hillshade={settings.hillshade}
        initialView={initialView}
        onMap={setMap}
        onOffline={setOffline}
        minZoom={1.2}
      >
        {tab === 'courses' && (
          <CourseLines
            index={courseIndex}
            races={races}
            visibleIds={courseIds}
            show
            onSelect={(raceId) => {
              const c = courseIndex?.find((x) => x.raceId === raceId);
              if (c) loadCourseEntry(c);
            }}
          />
        )}
        {tab === 'courses' && (
          <CourseStartsLayer
            index={courseIndex}
            races={raceMap}
            hoverRaceId={hoverCourse}
            onSelect={(raceId) => {
              const c = courseIndex?.find((x) => x.raceId === raceId);
              if (c) loadCourseEntry(c);
            }}
          />
        )}
        {tab === 'saved' && (
          <SavedRoutesLayer
            routes={routes}
            activeId={hoverSaved}
            onSelect={(id) => {
              const r = routes.find((x) => x.id === id);
              if (r) loadSaved(r);
            }}
          />
        )}
        {tab === 'plan' && (
          <PlannerLayers
            line={line}
            cum={cum}
            legs={draft.legs}
            waypoints={draft.waypoints}
            color={color}
            gradient={gradient}
            editable={editable}
            selected={selected}
            hoverKm={hoverKm}
            onHoverKm={setHoverKm}
            onAdd={(p) => usePlanner.getState().addWaypoint(p)}
            onMove={(i, p) => usePlanner.getState().moveWaypoint(i, p)}
            onInsert={(i, p) => usePlanner.getState().insertWaypoint(i, p)}
            onRemove={(i) => usePlanner.getState().removeWaypoint(i)}
            onSelect={(i) => usePlanner.getState().select(i)}
          />
        )}
      </BaseMap>

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_60%,rgb(2_4_10/0.45))]" />

      {!map && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3 text-ink-400">
            <span className="h-10 w-10 animate-spin rounded-full border-2 border-bike/70 border-t-transparent" />
            <span className="text-[13px] font-semibold">Karte wird geladen …</span>
          </div>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".gpx,application/gpx+xml,application/xml,text/xml"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importFile(f);
          e.target.value = '';
        }}
      />

      {/* the visible title lives in the desktop panel; keep one for screen readers elsewhere */}
      {(!isDesktop || cinematic) && <h1 className="sr-only">Strecken</h1>}

      {/* ---------------- desktop ---------------- */}
      {isDesktop && !cinematic && (
        <motion.aside
          aria-label="Streckenplaner"
          initial={{ x: -24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 34 }}
          className="glass-strong absolute top-4 bottom-4 left-4 z-20 flex flex-col overflow-hidden rounded-[28px]"
          style={{ width: PANEL_W }}
        >
          <div className="shrink-0 border-b border-white/[0.06] px-4 pt-4 pb-3">
            <div className="flex items-end justify-between gap-3">
              <h1 className="font-display text-[30px] leading-none font-extrabold text-white uppercase italic">Strecken</h1>
              <span className="pb-0.5 text-[12px] text-ink-400">planen · importieren · exportieren</span>
            </div>
            <div className="mt-3">{tabs}</div>
          </div>
          <div className="min-h-0 flex-1">{tab === 'plan' ? planPanel : <div className="h-full overflow-y-auto">{tab === 'saved' ? savedPanel : coursesPanel}</div>}</div>
        </motion.aside>
      )}

      {isDesktop && !cinematic && (
        <div className="absolute top-4 z-30 w-[min(380px,calc(100%-560px))]" style={{ left: PANEL_W + 32 }}>
          <div className="glass-strong rounded-2xl">
            <PlaceSearch onPick={pickPlace} bare />
          </div>
        </div>
      )}

      <AnimatePresence>
        {dockVisible && (
          <motion.div
            key="dock"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className="absolute right-4 bottom-4 z-20"
            style={{ left: PANEL_W + 32 }}
          >
            <ProfileDock
              profile={profile ?? track.shown}
              loading={busy}
              failed={track.failed}
              climbs={climbs}
              hoverKm={hoverKm}
              onHover={setHoverKm}
              lineStyle={lineStyle}
              onLineStyle={(s) => usePlanner.getState().setPrefs({ lineStyle: s })}
              onFly={startFly}
              canFly={canFly}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------- map controls ---------------- */}
      {!cinematic && (
        <div className={cx('absolute z-20 flex flex-col items-end gap-2', isDesktop ? 'top-4 right-4' : 'top-[calc(var(--safe-top)+70px)] right-3')}>
          {isDesktop && <LayerButton open={layersOpen} onToggle={() => setLayersOpen(!layersOpen)} />}
          <AnimatePresence>{layersOpen && <LayerPopover offline={offline} onClose={() => setLayersOpen(false)} variant="routes" />}</AnimatePresence>
          {!layersOpen && <NavControls map={map} onFitAll={fitAll} fitLabel={tab === 'plan' ? 'Ganze Strecke zeigen' : 'Alle zeigen'} />}
        </div>
      )}

      {offline && !cinematic && (
        <div className={cx('absolute z-20', isDesktop ? 'top-[72px]' : 'top-[calc(var(--safe-top)+70px)] left-3')} style={isDesktop ? { left: PANEL_W + 32 } : undefined}>
          <OfflineBadge />
        </div>
      )}

      {/* ---------------- mobile ---------------- */}
      {!isDesktop && !cinematic && (
        <div className="absolute inset-x-3 top-[calc(var(--safe-top)+10px)] z-30 flex items-center gap-2">
          <div className="glass-strong min-w-0 flex-1 rounded-2xl">
            <PlaceSearch onPick={pickPlace} bare />
          </div>
          <LayerButton open={layersOpen} onToggle={() => setLayersOpen(!layersOpen)} />
        </div>
      )}

      {!isDesktop && !cinematic && (
        <motion.section
          ref={sheetRef}
          aria-label="Streckenplaner"
          className="glass-strong absolute inset-x-2 bottom-[calc(var(--safe-bottom)+84px)] z-30 flex flex-col overflow-hidden rounded-[26px]"
          initial={false}
          animate={{ height: sheetOpen ? '64dvh' : 'auto' }}
          transition={{ type: 'spring', stiffness: 330, damping: 36 }}
        >
          <motion.button
            type="button"
            className="flex h-6 shrink-0 touch-none items-center justify-center"
            onClick={() => setSheetOpen((o) => !o)}
            onPanEnd={(_, info) => {
              if (info.offset.y < -24) setSheetOpen(true);
              else if (info.offset.y > 24) setSheetOpen(false);
            }}
            aria-label={sheetOpen ? 'Einklappen' : 'Ausklappen'}
            aria-expanded={sheetOpen}
          >
            <span className="h-1.5 w-11 rounded-full bg-white/25" />
          </motion.button>
          <div className="shrink-0 px-3 pb-2">{tabs}</div>
          {sheetOpen ? (
            <div className="min-h-0 flex-1">{tab === 'plan' ? planPanel : <div className="h-full overflow-y-auto">{tab === 'saved' ? savedPanel : coursesPanel}</div>}</div>
          ) : (
            <MobileSummary
              tab={tab}
              total={total}
              gain={profile?.gain ?? null}
              time={estimate?.time ?? null}
              sport={draft.sport}
              waypoints={draft.waypoints.length}
              savedCount={routes.length}
              busy={busy}
              onSave={() => save()}
              onImport={() => fileRef.current?.click()}
              onExpand={() => setSheetOpen(true)}
              saved={!!draft.id && !draft.dirty}
            />
          )}
        </motion.section>
      )}

      {/* ---------------- flyover ---------------- */}
      <AnimatePresence>
        {cinematic && flyTrack && (
          <div className={cx('pointer-events-none absolute inset-x-0 z-30 flex justify-center px-3', isDesktop ? 'bottom-6' : 'bottom-[calc(var(--safe-bottom)+92px)]')}>
            <FlyoverHud fly={fly} course={flyTrack} name={draft.name || autoName(draft.sport, total, loop)} />
          </div>
        )}
      </AnimatePresence>

      {/* ---------------- drop overlay ---------------- */}
      <AnimatePresence>
        {dropActive && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-3 z-50 grid place-items-center rounded-[32px] border-2 border-dashed border-bike/70 bg-ink-950/70 backdrop-blur-sm"
          >
            <div className="text-center">
              <FileUp size={44} className="mx-auto text-bike" />
              <p className="mt-3 font-display text-[26px] font-bold text-white uppercase italic">GPX hier ablegen</p>
              <p className="text-[13px] text-ink-300">Die Strecke wird in den Planer geladen</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MobileSummary({
  tab,
  total,
  gain,
  time,
  sport,
  waypoints,
  savedCount,
  busy,
  saved,
  onSave,
  onImport,
  onExpand,
}: {
  tab: Tab;
  total: number;
  gain: number | null;
  time: number | null;
  sport: Sport;
  waypoints: number;
  savedCount: number;
  busy: boolean;
  saved: boolean;
  onSave: () => void;
  onImport: () => void;
  onExpand: () => void;
}) {
  if (tab !== 'plan')
    return (
      <button type="button" onClick={onExpand} className="px-4 pb-3 text-left text-[12.5px] text-ink-300">
        {tab === 'saved' ? `${savedCount} gespeicherte ${savedCount === 1 ? 'Strecke' : 'Strecken'} – zum Öffnen hochziehen` : 'Rennstrecken als Vorlage – zum Öffnen hochziehen'}
      </button>
    );
  if (waypoints === 0)
    return (
      <div className="flex items-center gap-3 px-4 pb-3">
        <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-ink-300">Tippe in die Karte, um den Start zu setzen.</p>
        <Button size="sm" variant="secondary" icon={Upload} onClick={onImport}>
          GPX
        </Button>
      </div>
    );
  return (
    <div className="flex items-center gap-3 px-4 pb-3">
      <button type="button" onClick={onExpand} className="flex min-w-0 flex-1 items-baseline gap-3 text-left tabular">
        <span className="font-display text-[22px] leading-none font-bold text-white">
          {sport === 'swim' ? fmtNum(total * 1000) : fmtNum(total, 1)}
          <span className="ml-0.5 text-[12px] text-ink-400">{sport === 'swim' ? 'm' : 'km'}</span>
        </span>
        {sport !== 'swim' && <span className="text-[13px] font-semibold text-ink-200">↑ {gain != null ? fmtNum(gain) : '–'} m</span>}
        {time != null && <span className="truncate text-[13px] font-semibold text-ink-200">{fmtDuration(time, { noSeconds: time >= 3600 })}</span>}
      </button>
      <Button size="sm" variant="primary" icon={Save} onClick={onSave} disabled={waypoints < 2 || busy || saved}>
        {saved ? 'Gespeichert' : 'Speichern'}
      </Button>
    </div>
  );
}
