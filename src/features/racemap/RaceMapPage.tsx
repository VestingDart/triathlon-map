import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronLeft, List, MapPinned, Search, SlidersHorizontal, X } from 'lucide-react';
import type { ML } from '@/map/maplibre';
import { BaseMap, type MapView } from '@/map/BaseMap';
import type { DistanceCat, LngLat, Race } from '@/types';
import { useApp } from '@/store/app';
import { toast, useUi } from '@/store/ui';
import { useCourse, useCourseIndex } from '@/data/courses';
import { CATS, activeFilterCount, distanceFromHome, matchRace, raceDate, sortRaces, useRaces, useSeasonRaces, type SortKey } from '@/data/raceUtils';
import { navigate, useIsDesktop } from '@/lib/hooks';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { MONTHS } from '@/lib/format';
import { useMotionEnabled } from '@/lib/motion';
import { Button, EmptyState, IconButton, cx } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/feedback';
import { CourseLines, RaceMarkers, SeasonTrip, SelectedCourse } from './RaceLayers';
import { FlyoverHud, useFlyover } from './Flyover';
import { RaceCard } from './RaceCard';
import { FilterPanel } from './Filters';
import { RaceDetail } from './RaceDetail';
import { LayerButton, LayerPopover, MapLegend, NavControls, OfflineBadge } from './MapControls';
import { useMapUi } from './mapStore';

const PANEL_W = 408;
type Pad = { top: number; bottom: number; left: number; right: number };
const DEFAULT_VIEW: MapView = { center: [9.5, 46.5], zoom: 3.35, pitch: 0, bearing: 0 };

// ---------------------------------------------------------------------------
//  Small pieces
// ---------------------------------------------------------------------------
function SearchBox({ value, onChange, className, autoFocus }: { value: string; onChange: (v: string) => void; className?: string; autoFocus?: boolean }) {
  return (
    <div className={cx('relative', className)}>
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-400" />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Rennen, Ort, Land, Serie …"
        aria-label="Rennen suchen"
        className="field !h-11 !pr-10 !pl-10"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Suche leeren"
          className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-ink-400 hover:bg-white/10 hover:text-white"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

function QuickCats() {
  const cats = useMapUi((s) => s.filter.cats);
  const setFilter = useMapUi((s) => s.setFilter);
  const toggle = (c: DistanceCat) => setFilter({ cats: cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c] });
  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
      {CATS.map((c) => {
        const on = cats.includes(c);
        return (
          <button
            key={c}
            type="button"
            onClick={() => toggle(c)}
            aria-pressed={on}
            className={cx(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-bold transition-colors',
              on ? 'border-transparent text-ink-900' : 'border-white/10 bg-white/[0.04] text-ink-200 hover:border-white/25',
            )}
            style={on ? { background: CAT_HEX[c] } : undefined}
          >
            {!on && <span className="h-2 w-2 rounded-full" style={{ background: CAT_HEX[c] }} />}
            {CAT_META[c].short}
          </button>
        );
      })}
    </div>
  );
}

function SortSelect({ value, onChange, withDistance }: { value: SortKey; onChange: (v: SortKey) => void; withDistance: boolean }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Sortierung</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SortKey)}
        className="h-9 appearance-none rounded-xl border border-white/[0.08] bg-white/[0.04] pr-8 pl-3 text-[13px] font-semibold text-ink-200 outline-none hover:border-white/20 focus-visible:border-swim"
      >
        <option value="datum">Nach Datum</option>
        <option value="name">Nach Name</option>
        <option value="schwierigkeit">Nach Härte</option>
        {withDistance && <option value="entfernung">Nach Entfernung</option>}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-2.5 text-ink-400" />
    </label>
  );
}

function FilterButton({ count, open, onClick, compact }: { count: number; open?: boolean; onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={cx(
        'relative inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold transition-colors',
        open ? 'border-white/30 bg-white/[0.12] text-white' : 'border-white/[0.08] bg-white/[0.04] text-ink-200 hover:border-white/20',
        compact && '!h-11 !w-11 justify-center !rounded-2xl !px-0',
      )}
      aria-label="Filter"
    >
      <SlidersHorizontal size={16} />
      {!compact && 'Filter'}
      {count > 0 && (
        <span className={cx('grid h-5 min-w-5 place-items-center rounded-full bg-swim px-1 text-[11px] font-extrabold text-ink-900', compact && 'absolute -top-1 -right-1')}>
          {count}
        </span>
      )}
    </button>
  );
}

/** Race list with month dividers when sorted by date */
function RaceList({
  races,
  sort,
  selectedId,
  hoverId,
  onSelect,
  onHover,
  profiles,
  favorites,
  seasonIds,
  home,
  empty,
}: {
  races: Race[];
  sort: SortKey;
  selectedId: string | null;
  hoverId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  profiles: Map<string, [number, number][]>;
  favorites: string[];
  seasonIds: string[];
  home: { lat: number; lon: number } | null;
  empty: ReactNode;
}) {
  if (!races.length) return <>{empty}</>;
  let lastKey = '';
  return (
    <div className="space-y-2">
      {races.map((r) => {
        const d = raceDate(r);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        const header = sort === 'datum' && key !== lastKey;
        lastKey = key;
        return (
          <Fragment key={r.id}>
            {header && (
              <div className="sticky top-0 z-10 -mx-1 flex items-center gap-2 bg-gradient-to-b from-ink-850 via-ink-850/95 to-transparent px-1 pt-2 pb-1.5 text-[11.5px] font-bold tracking-[0.08em] text-ink-400 uppercase">
                {MONTHS[d.getMonth()]} {d.getFullYear()}
                <span className="h-px flex-1 bg-white/[0.06]" />
              </div>
            )}
            <div data-race={r.id}>
              <RaceCard
                race={r}
                profile={r.courseId ? profiles.get(r.id) : undefined}
                active={r.id === selectedId || r.id === hoverId}
                favorite={favorites.includes(r.id)}
                inSeason={seasonIds.includes(r.id)}
                distanceKm={distanceFromHome(r, home)}
                onClick={() => onSelect(r.id)}
                onHover={(h) => onHover(h ? r.id : null)}
              />
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/** Mobile bottom sheet with two heights; drag the handle to resize or close */
function MobileSheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!open) setFull(false);
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-label={label}
          className="glass-strong fixed inset-x-0 bottom-0 z-[60] flex flex-col overflow-hidden rounded-t-[28px] lg:hidden"
          initial={{ y: '100%' }}
          animate={{ y: 0, height: full ? '92dvh' : '62dvh' }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 330, damping: 36 }}
        >
          <motion.div
            className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
            onPanEnd={(_, info) => {
              if (info.offset.y < -30) setFull(true);
              else if (info.offset.y > 50) {
                if (full) setFull(false);
                else onClose();
              }
            }}
            onClick={() => setFull((f) => !f)}
            aria-label={full ? 'Verkleinern' : 'Vergrößern'}
            role="button"
          >
            <span className="h-1.5 w-11 rounded-full bg-white/25" />
          </motion.div>
          <div className="min-h-0 flex-1">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
//  Page
// ---------------------------------------------------------------------------
export default function RaceMapPage({ param }: { param: string | null }) {
  const isDesktop = useIsDesktop();
  const motionOn = useMotionEnabled();
  const races = useRaces();
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const favorites = useApp((s) => s.favorites);
  const home = useApp((s) => s.profile.home);
  const seasonList = useSeasonRaces();
  const courseIndex = useCourseIndex();

  const filter = useMapUi((s) => s.filter);
  const setFilter = useMapUi((s) => s.setFilter);
  const resetFilter = useMapUi((s) => s.resetFilter);
  const sort = useMapUi((s) => s.sort);
  const setSort = useMapUi((s) => s.setSort);
  const hoverId = useMapUi((s) => s.hoverId);
  const setHover = useMapUi((s) => s.setHover);
  const listOpen = useMapUi((s) => s.listOpen);
  const setListOpen = useMapUi((s) => s.setListOpen);
  const filtersOpen = useMapUi((s) => s.filtersOpen);
  const setFiltersOpen = useMapUi((s) => s.setFiltersOpen);
  const layersOpen = useMapUi((s) => s.layersOpen);
  const setLayersOpen = useMapUi((s) => s.setLayersOpen);
  const seasonTrip = useMapUi((s) => s.seasonTrip);
  const setView = useMapUi((s) => s.setView);

  const [map, setMap] = useState<ML.Map | null>(null);
  const [offline, setOffline] = useState(false);
  const [mobileList, setMobileList] = useState(false);
  const [mobileFilters, setMobileFilters] = useState(false);

  // ----- selection -------------------------------------------------------
  const selected = useMemo(() => (param ? (races.find((r) => r.id === param) ?? null) : null), [param, races]);
  useEffect(() => {
    if (param && !races.some((r) => r.id === param)) {
      toast({ kind: 'warn', title: 'Rennen nicht gefunden', text: 'Der Link ist veraltet oder das Rennen wurde gelöscht.' });
      navigate('karte');
    }
  }, [param, races]);
  const { data: courseData, loading: courseLoading } = useCourse(selected?.courseId);
  const course = courseData && selected && courseData.raceId === selected.id ? courseData : null;

  const select = useCallback((id: string) => navigate('karte', id), []);
  const close = useCallback(() => navigate('karte'), []);

  // ----- filtering -------------------------------------------------------
  const seasonIds = useMemo(() => seasonList.map((s) => s.race.id), [seasonList]);
  const filtered = useMemo(
    () =>
      sortRaces(
        races.filter((r) => matchRace(r, filter, { favorites, seasonIds, home })),
        sort,
        home,
      ),
    [races, filter, favorites, seasonIds, home, sort],
  );
  const markerRaces = useMemo(() => (selected && !filtered.includes(selected) ? [...filtered, selected] : filtered), [filtered, selected]);
  const visibleCourseIds = useMemo(() => markerRaces.filter((r) => r.courseId).map((r) => r.id), [markerRaces]);
  const filterCount = activeFilterCount(filter);
  const profiles = useMemo(() => new Map((courseIndex ?? []).map((c) => [c.raceId, c.profile])), [courseIndex]);
  const tripPoints = useMemo<LngLat[]>(() => seasonList.filter((s) => s.days >= -1).map((s) => [s.race.lon, s.race.lat]), [seasonList]);

  // ----- flyover ---------------------------------------------------------
  const fly = useFlyover(map, course);
  const cinematic = fly.state.active;
  const autoTerrain = useRef(false);
  const startFlyover = () => {
    if (!course) return;
    if (!settings.terrain && !offline) {
      autoTerrain.current = true;
      setSettings({ terrain: true });
    }
    setLayersOpen(false);
    fly.start();
  };

  // ----- camera ----------------------------------------------------------
  const panelVisible = isDesktop && !cinematic && (listOpen || !!selected);
  // Padding of the floating UI. It is passed to every camera move explicitly (fitBounds padding or a
  // flyTo offset) – a persistent map padding is not used because the globe camera ignores it for zoom.
  const sheetOpen = !isDesktop && !!selected && !cinematic;
  const layoutPadding = useMemo<Pad>(() => {
    if (isDesktop) return { top: 64, bottom: 64, left: panelVisible ? PANEL_W + 56 : 64, right: 96 };
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    return { top: 90, bottom: sheetOpen ? Math.round(vh * 0.62) + 20 : 230, left: 28, right: 28 };
  }, [isDesktop, panelVisible, sheetOpen]);
  const offsetFor = (p: Pad): [number, number] => [(p.left - p.right) / 2, (p.top - p.bottom) / 2];

  const fitRace = useCallback(
    (race: Race) => {
      if (!map) return;
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      const entry = courseIndex?.find((c) => c.raceId === race.id);
      const tilt = settings.terrain && !offline ? 52 : 0;
      if (entry) {
        const [w, s, e, n] = entry.bbox;
        map.fitBounds(
          [
            [w, s],
            [e, n],
          ],
          { padding: layoutPadding, pitch: tilt, bearing: tilt ? -14 : 0, maxZoom: 12.5, duration: motionOn ? 2400 : 0, essential: true },
        );
      } else {
        map.flyTo({
          center: [race.lon, race.lat],
          zoom: 9.2,
          pitch: tilt ? 40 : 0,
          bearing: 0,
          offset: offsetFor(layoutPadding),
          duration: motionOn ? 2400 : 0,
          essential: true,
        });
      }
    },
    [map, courseIndex, settings.terrain, offline, motionOn, layoutPadding],
  );

  const fitted = useRef<string | null>(null);
  useEffect(() => {
    if (!map || !selected) {
      fitted.current = null;
      return;
    }
    if (fitted.current === selected.id) return;
    if (selected.courseId && !courseIndex) return; // wait for course bounds
    fitted.current = selected.id;
    fitRace(selected);
  }, [map, selected, courseIndex, fitRace]);

  // after a flyover: restore an automatically enabled terrain and frame the course again
  const wasFlying = useRef(false);
  useEffect(() => {
    if (fly.state.active) {
      wasFlying.current = true;
      return;
    }
    if (!wasFlying.current) return;
    wasFlying.current = false;
    if (autoTerrain.current) {
      autoTerrain.current = false;
      setSettings({ terrain: false });
    }
    if (selected) fitRace(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fly.state.active]);

  const fitAll = useCallback(() => {
    if (!map || !filtered.length) return;
    if (filtered.length === 1) return fitRace(filtered[0]);
    let w = 180,
      s = 90,
      e = -180,
      n = -90;
    for (const r of filtered) {
      w = Math.min(w, r.lon);
      e = Math.max(e, r.lon);
      s = Math.min(s, r.lat);
      n = Math.max(n, r.lat);
    }
    map.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: layoutPadding, pitch: 0, bearing: 0, maxZoom: 9, duration: motionOn ? 1600 : 0 },
    );
  }, [map, filtered, fitRace, motionOn, layoutPadding]);

  // initial camera: restore last view, otherwise a short swoop onto Europe
  const initialView = useMemo<MapView>(() => {
    const saved = useMapUi.getState().view;
    if (saved) return saved;
    if (selected) return { center: [selected.lon, selected.lat], zoom: 3.2 };
    return { ...DEFAULT_VIEW, center: [2, 28], zoom: 1.25 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const intro = useRef(!useMapUi.getState().view && !param);
  useEffect(() => {
    if (!map || !intro.current) return;
    intro.current = false;
    const target = isDesktop ? DEFAULT_VIEW : { ...DEFAULT_VIEW, zoom: 2.35, center: [10, 44] as [number, number] };
    const offset = offsetFor(layoutPadding);
    if (!motionOn) {
      map.jumpTo(target);
      return;
    }
    map.easeTo({ ...target, offset, duration: 2800, easing: (t) => 1 - Math.pow(1 - t, 3), essential: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, isDesktop, motionOn]);

  // persist the view for the next visit
  useEffect(() => {
    if (!map) return;
    const save = () => {
      if (fly.state.active) return;
      const c = map.getCenter();
      setView({ center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
    };
    map.on('moveend', save);
    return () => {
      map.off('moveend', save);
    };
  }, [map, setView, fly.state.active]);

  // Escape closes the detail (unless a dialog handles it)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !selected || fly.state.active) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, close, fly.state.active]);

  // keep the selected card in view when coming back to the list
  const listRef = useRef<HTMLDivElement>(null);
  const lastSelected = useRef<string | null>(null);
  useEffect(() => {
    if (selected) {
      lastSelected.current = selected.id;
      return;
    }
    const id = lastSelected.current;
    if (!id) return;
    window.setTimeout(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-race="${id}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    }, 50);
  }, [selected]);

  const open3D = () => selected?.courseId && useUi.getState().openTerrain(selected.courseId);

  const emptyState = (
    <EmptyState
      level={2}
      icon={MapPinned}
      title="Keine Treffer"
      text="Kein Rennen passt zu Suche und Filtern."
      action={
        <Button size="sm" variant="outline" onClick={resetFilter}>
          Filter zurücksetzen
        </Button>
      }
    />
  );

  const detail = selected && (
    <RaceDetail key={selected.id} race={selected} course={course} courseLoading={courseLoading} onClose={close} onFlyover={startFlyover} onOpen3D={open3D} />
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-ink-900">
      <BaseMap
        styleId={settings.mapStyle}
        globe={settings.globe}
        terrain={settings.terrain}
        hillshade={settings.hillshade}
        initialView={initialView}
        onMap={setMap}
        onOffline={setOffline}
      >
        <SeasonTrip points={tripPoints} visible={seasonTrip && !cinematic} />
        <CourseLines index={courseIndex} races={races} visibleIds={visibleCourseIds} show={settings.showCourses} onSelect={select} />
        <SelectedCourse course={course} color={selected ? CAT_HEX[selected.cat] : undefined} />
        <RaceMarkers
          races={cinematic ? [] : markerRaces}
          selectedId={selected?.id ?? null}
          hoverId={hoverId}
          seasonIds={seasonIds}
          labels={settings.labels}
          hiddenId={course ? (selected?.id ?? null) : null}
          onSelect={select}
          onHover={setHover}
        />
      </BaseMap>

      {/* soft vignette so floating UI reads well on bright basemaps */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(2_4_10/0.55))]" />

      {!map && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3 text-ink-400">
            <span className="h-10 w-10 animate-spin rounded-full border-2 border-swim/70 border-t-transparent" />
            <span className="text-[13px] font-semibold">Karte wird geladen …</span>
          </div>
        </div>
      )}

      {/* the visible title lives in the desktop panel; keep one for screen readers when it is hidden */}
      {!panelVisible && <h1 className="sr-only">Rennkarte</h1>}

      {/* ---------------- desktop: list / detail panel ---------------- */}
      {isDesktop && (
        <motion.aside
          aria-label="Rennliste"
          className="glass-strong absolute top-4 bottom-4 left-4 z-20 flex flex-col overflow-hidden rounded-[28px]"
          style={{ width: PANEL_W }}
          initial={false}
          animate={{ x: panelVisible ? 0 : -(PANEL_W + 32), opacity: panelVisible ? 1 : 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 34 }}
          aria-hidden={!panelVisible}
          inert={!panelVisible}
        >
          <div className="shrink-0 border-b border-white/[0.06] px-4 pt-4 pb-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-[30px] leading-none font-extrabold text-white italic uppercase">Rennkarte</h1>
                <p className="mt-1 text-[12.5px] text-ink-400">
                  <b className="text-ink-200">{filtered.length}</b> von {races.length} Rennen · Termine geschätzt
                </p>
              </div>
              <IconButton icon={ChevronLeft} label="Liste einklappen" size="sm" onClick={() => setListOpen(false)} />
            </div>
            <SearchBox className="mt-3" value={filter.q} onChange={(q) => setFilter({ q })} />
            <div className="mt-2.5">
              <QuickCats />
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <FilterButton count={filterCount} open={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)} />
              <SortSelect value={sort} onChange={setSort} withDistance={!!home} />
              {filterCount > 0 && (
                <button type="button" onClick={resetFilter} className="ml-auto text-[12.5px] font-semibold text-ink-400 hover:text-white">
                  Zurücksetzen
                </button>
              )}
            </div>
          </div>
          <AnimatePresence initial={false}>
            {filtersOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="shrink-0 overflow-hidden border-b border-white/[0.06]"
              >
                <div className="max-h-[46vh] overflow-y-auto px-4 py-4">
                  <FilterPanel resultCount={filtered.length} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-4">
            <RaceList
              races={filtered}
              sort={sort}
              selectedId={selected?.id ?? null}
              hoverId={hoverId}
              onSelect={select}
              onHover={setHover}
              profiles={profiles}
              favorites={favorites}
              seasonIds={seasonIds}
              home={home}
              empty={emptyState}
            />
          </div>

          <AnimatePresence>
            {selected && (
              <motion.div
                key="detail"
                className="absolute inset-0 z-10 bg-ink-850"
                initial={{ x: 36, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 36, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              >
                {detail}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.aside>
      )}

      {/* collapsed list button */}
      {isDesktop && !panelVisible && !cinematic && (
        <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="absolute top-4 left-4 z-20">
          <Button variant="secondary" icon={List} onClick={() => setListOpen(true)} className="glass-strong !rounded-2xl">
            Rennliste · {filtered.length}
          </Button>
        </motion.div>
      )}

      {/* ---------------- mobile: top bar ---------------- */}
      {!isDesktop && !cinematic && (
        <div className="absolute inset-x-3 top-[calc(var(--safe-top)+10px)] z-20 flex items-center gap-2">
          <div className="glass-strong min-w-0 flex-1 rounded-2xl">
            <SearchBox value={filter.q} onChange={(q) => setFilter({ q })} className="[&_.field]:border-transparent [&_.field]:bg-transparent" />
          </div>
          <div className="glass-strong rounded-2xl">
            <FilterButton compact count={filterCount} onClick={() => setMobileFilters(true)} />
          </div>
        </div>
      )}

      {/* ---------------- map controls ---------------- */}
      {!cinematic && (
        <div className={cx('absolute right-3 z-20 flex flex-col items-end gap-2', isDesktop ? 'top-4 right-4' : 'top-[calc(var(--safe-top)+70px)]')}>
          <LayerButton open={layersOpen} onToggle={() => setLayersOpen(!layersOpen)} />
          <AnimatePresence>{layersOpen && <LayerPopover offline={offline} onClose={() => setLayersOpen(false)} />}</AnimatePresence>
          {!layersOpen && <NavControls map={map} onFitAll={fitAll} />}
        </div>
      )}

      {offline && !cinematic && (
        <div className={cx('absolute z-20', isDesktop ? 'top-4 left-1/2 -translate-x-1/2' : 'top-[calc(var(--safe-top)+70px)] left-3')}>
          <OfflineBadge />
        </div>
      )}

      {isDesktop && !cinematic && <MapLegend collapsed={!!selected} className="absolute right-4 bottom-[68px] z-10 w-[200px]" />}

      {/* ---------------- mobile: carousel + list button ---------------- */}
      {!isDesktop && !cinematic && !selected && (
        <MobileCarousel
          races={filtered}
          total={races.length}
          hoverId={hoverId}
          onHover={setHover}
          onSelect={select}
          onOpenList={() => setMobileList(true)}
          profiles={profiles}
          favorites={favorites}
          seasonIds={seasonIds}
          map={map}
        />
      )}

      {!isDesktop && (
        <MobileSheet open={!!selected && !cinematic} onClose={close} label={selected?.name ?? 'Rennen'}>
          {detail}
        </MobileSheet>
      )}

      {/* ---------------- flyover HUD ---------------- */}
      <AnimatePresence>
        {cinematic && course && selected && (
          <div className={cx('pointer-events-none absolute inset-x-0 z-30 flex justify-center px-3', isDesktop ? 'bottom-6' : 'bottom-[calc(var(--safe-bottom)+92px)]')}>
            <FlyoverHud fly={fly} course={course} name={selected.name} />
          </div>
        )}
      </AnimatePresence>

      {/* mobile dialogs */}
      {!isDesktop && (
        <>
          <Modal open={mobileFilters} onClose={() => setMobileFilters(false)} title="Filter" subtitle={`${filtered.length} Rennen passen`} size="md">
            <FilterPanel resultCount={filtered.length} />
          </Modal>
          <Modal open={mobileList} onClose={() => setMobileList(false)} title="Rennliste" subtitle={`${filtered.length} von ${races.length} Rennen`} size="full">
            <div className="mb-3 flex items-center gap-2">
              <SortSelect value={sort} onChange={setSort} withDistance={!!home} />
            </div>
            <RaceList
              races={filtered}
              sort={sort}
              selectedId={null}
              hoverId={null}
              onSelect={(id) => {
                setMobileList(false);
                select(id);
              }}
              onHover={() => undefined}
              profiles={profiles}
              favorites={favorites}
              seasonIds={seasonIds}
              home={home}
              empty={emptyState}
            />
          </Modal>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Mobile carousel
// ---------------------------------------------------------------------------
function MobileCarousel({
  races,
  total,
  hoverId,
  onHover,
  onSelect,
  onOpenList,
  profiles,
  favorites,
  seasonIds,
  map,
}: {
  races: Race[];
  total: number;
  hoverId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onOpenList: () => void;
  profiles: Map<string, [number, number][]>;
  favorites: string[];
  seasonIds: string[];
  map: ML.Map | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = races.slice(0, 40);
  // the card closest to the centre highlights its marker
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let t = 0;
    const onScroll = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const mid = el.scrollLeft + el.clientWidth / 2;
        let best: string | null = null;
        let bestD = Infinity;
        for (const c of Array.from(el.children) as HTMLElement[]) {
          const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
          if (d < bestD) {
            bestD = d;
            best = c.dataset.race ?? null;
          }
        }
        onHover(best);
      }, 90);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.clearTimeout(t);
    };
  }, [onHover]);

  // centre the highlighted race on the map if it is off-screen
  useEffect(() => {
    if (!map || !hoverId) return;
    const r = races.find((x) => x.id === hoverId);
    if (!r) return;
    const b = map.getBounds();
    if (!b.contains([r.lon, r.lat])) map.easeTo({ center: [r.lon, r.lat], offset: [0, -70], duration: 900 });
  }, [map, hoverId, races]);

  return (
    <div className="absolute inset-x-0 bottom-[calc(var(--safe-bottom)+88px)] z-20">
      <div className="mb-2 flex items-center justify-between px-3">
        <span className="glass rounded-full px-3 py-1.5 text-[12px] font-semibold text-ink-200">
          <b className="text-white">{races.length}</b> / {total} Rennen
        </span>
        <button type="button" onClick={onOpenList} className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold text-white">
          <List size={14} /> Liste
        </button>
      </div>
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-3 pb-1">
        {shown.map((r) => (
          <div key={r.id} data-race={r.id} className="w-[82vw] max-w-[340px] shrink-0 snap-center">
            <RaceCard
              race={r}
              profile={r.courseId ? profiles.get(r.id) : undefined}
              active={r.id === hoverId}
              favorite={favorites.includes(r.id)}
              inSeason={seasonIds.includes(r.id)}
              onClick={() => onSelect(r.id)}
              className="glass-strong !bg-ink-850/85"
            />
          </div>
        ))}
        {races.length > shown.length && (
          <button type="button" onClick={onOpenList} className="glass-strong grid w-40 shrink-0 snap-center place-items-center rounded-2xl text-[13px] font-bold text-white">
            +{races.length - shown.length} weitere
          </button>
        )}
        {!races.length && <div className="glass-strong w-full rounded-2xl p-4 text-center text-[13px] text-ink-300">Keine Treffer – Filter anpassen.</div>}
      </div>
    </div>
  );
}
