import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Bike,
  Box,
  ChevronDown,
  Clapperboard,
  Copy,
  Download,
  Flag,
  FolderOpen,
  Footprints,
  Globe2,
  Home,
  Loader2,
  MapPin,
  Mountain,
  MousePointerClick,
  Redo2,
  RefreshCw,
  Repeat,
  Route as RouteIcon,
  Save,
  Search,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
  Waves,
  X,
} from 'lucide-react';
import type { CourseIndexEntry, ElevationProfile, LngLat, LngLatEle, Race, RoutingMode, SavedRoute, Sport } from '@/types';
import { useApp } from '@/store/app';
import { useUi } from '@/store/ui';
import { buildProfile } from '@/lib/elevation';
import { lineLengthKm } from '@/lib/geo';
import { CAT_COLORS, type Climb } from '@/lib/climbs';
import { CAT_HEX } from '@/lib/predict';
import { countryName, fmtDate, fmtDuration, fmtKm, fmtNum, fmtPace, norm } from '@/lib/format';
import { CITIES } from '@/data/cities';
import { useRaces } from '@/data/raceUtils';
import { ElevationChart, Sparkline } from '@/components/charts/ElevationChart';
import { Badge, Button, IconButton, cx } from '@/components/ui/primitives';
import { Segmented, Slider, Switch } from '@/components/ui/inputs';
import { ROUTING_LABEL, SPORT_COLOR, SPORT_LABEL, failedLegs, pendingLegs, usePlanner, type LineStyle, type PlanLeg } from './planner';
import { BIKE_KIND_LABEL, RUN_EFFORT, SWIM_EFFORT, terrainLabel, type BikeKind, type RouteEstimate, type RunEffort, type SwimEffort } from './estimate';
import { sparkFromCoords } from './track';

// ---------------------------------------------------------------------------
//  Elevation profile of the planned line (debounced, network tiles)
// ---------------------------------------------------------------------------
export function useTrackProfile(line: LngLatEle[], wait: boolean) {
  const [st, setSt] = useState<{ line: LngLatEle[] | null; profile: ElevationProfile | null; loading: boolean; failed: boolean }>({
    line: null,
    profile: null,
    loading: false,
    failed: false,
  });
  useEffect(() => {
    if (line.length < 2) {
      setSt({ line, profile: null, loading: false, failed: false });
      return;
    }
    setSt((s) => (s.loading ? s : { ...s, loading: true }));
    if (wait) return;
    let alive = true;
    const t = window.setTimeout(() => {
      buildProfile(line)
        .then((p) => alive && setSt({ line, profile: p, loading: false, failed: !p }))
        .catch(() => alive && setSt({ line, profile: null, loading: false, failed: true }));
    }, 220);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [line, wait]);
  const fresh = st.line === line;
  return { profile: fresh ? st.profile : null, shown: st.profile, loading: st.loading || !fresh, failed: fresh && st.failed };
}

// ---------------------------------------------------------------------------
//  Place search: home, cities, races, coordinates and (online) OpenStreetMap places
// ---------------------------------------------------------------------------
export interface PlaceHit {
  id: string;
  kind: 'home' | 'city' | 'race' | 'coord' | 'online';
  label: string;
  sub: string;
  center: LngLat;
  zoom: number;
  color?: string;
}

const PHOTON_ZOOM: Record<string, number> = { country: 5, state: 7, county: 9, city: 11.5, district: 13, locality: 13, street: 15, house: 16 };

export function PlaceSearch({ onPick, className, bare }: { onPick: (h: PlaceHit) => void; className?: string; bare?: boolean }) {
  const races = useRaces();
  const home = useApp((s) => s.profile.home);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [online, setOnline] = useState<{ q: string; hits: PlaceHit[]; loading: boolean }>({ q: '', hits: [], loading: false });
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const local = useMemo<PlaceHit[]>(() => {
    const raw = q.trim();
    const n = norm(raw);
    if (!n) return home ? [{ id: 'home', kind: 'home', label: 'Zuhause', sub: home.name, center: [home.lon, home.lat], zoom: 11 }] : [];
    const out: PlaceHit[] = [];
    const m = raw.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (m) {
      const lat = Number(m[1]);
      const lon = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180)
        out.push({ id: 'coord', kind: 'coord', label: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, sub: 'Koordinaten (Breite, Länge)', center: [lon, lat], zoom: 13 });
    }
    if (home && norm(`zuhause ${home.name}`).includes(n)) out.push({ id: 'home', kind: 'home', label: 'Zuhause', sub: home.name, center: [home.lon, home.lat], zoom: 11 });
    for (const c of CITIES) if (norm(c.name).includes(n)) out.push({ id: `c-${c.name}`, kind: 'city', label: c.name, sub: 'Stadt', center: [c.lon, c.lat], zoom: 11 });
    for (const r of races)
      if (norm(r.name).includes(n) || norm(r.city).includes(n))
        out.push({ id: `r-${r.id}`, kind: 'race', label: r.name, sub: `Rennen · ${r.city}, ${countryName(r.country)}`, center: [r.lon, r.lat], zoom: 11.5, color: CAT_HEX[r.cat] });
    return out.slice(0, 7);
  }, [q, races, home]);

  // Photon (komoot) is an OpenStreetMap geocoder made for search-as-you-type
  useEffect(() => {
    const raw = q.trim();
    if (raw.length < 3 || /^-?\d/.test(raw)) {
      setOnline({ q: raw, hits: [], loading: false });
      return;
    }
    let alive = true;
    setOnline((o) => ({ ...o, loading: true }));
    const t = window.setTimeout(async () => {
      try {
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(raw)}&limit=5&lang=de`, { signal: ctrl.signal });
        window.clearTimeout(timer);
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as {
          features?: { geometry: { coordinates: [number, number] }; properties: Record<string, string | number | undefined> }[];
        };
        const hits: PlaceHit[] = (json.features ?? []).map((f, i) => {
          const p = f.properties;
          const label = String(p.name ?? p.street ?? raw);
          const sub = [p.city, p.state, p.country].filter((x) => x && x !== label).join(' · ');
          return { id: `o-${p.osm_id ?? i}`, kind: 'online', label, sub: sub || 'Ort', center: f.geometry.coordinates, zoom: PHOTON_ZOOM[String(p.type)] ?? 12 };
        });
        if (alive) setOnline({ q: raw, hits, loading: false });
      } catch {
        if (alive) setOnline({ q: raw, hits: [], loading: false });
      }
    }, 380);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [q]);

  const results = useMemo(() => {
    const seen = new Set(local.map((h) => norm(h.label)));
    return [...local, ...online.hits.filter((h) => !seen.has(norm(h.label)))];
  }, [local, online.hits]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  const pick = (h: PlaceHit) => {
    onPick(h);
    setOpen(false);
    setQ(h.kind === 'home' ? '' : h.label);
    inputRef.current?.blur();
  };

  const KIND_ICON = { home: Home, city: MapPin, race: Flag, coord: MousePointerClick, online: Globe2 } as const;

  return (
    <div ref={boxRef} className={cx('relative', className)}>
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-400" />
      <input
        ref={inputRef}
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && results[active]) {
            e.preventDefault();
            pick(results[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        placeholder="Ort, Rennen oder Koordinaten …"
        aria-label="Ort suchen"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-autocomplete="list"
        className={cx('field !h-11 !pr-10 !pl-10', bare && '!border-transparent !bg-transparent')}
      />
      {q && (
        <button
          type="button"
          onClick={() => {
            setQ('');
            inputRef.current?.focus();
          }}
          aria-label="Suche leeren"
          className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-ink-400 hover:bg-white/10 hover:text-white"
        >
          <X size={15} />
        </button>
      )}
      <AnimatePresence>
        {open && (results.length > 0 || online.loading) && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="glass-strong absolute inset-x-0 top-[calc(100%+6px)] z-40 max-h-[60vh] overflow-y-auto rounded-2xl p-1.5"
          >
            {results.map((h, i) => {
              const Icon = KIND_ICON[h.kind];
              return (
                <li key={h.id + i} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(h)}
                    className={cx('flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left', i === active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]')}
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.06]" style={h.color ? { color: h.color } : undefined}>
                      <Icon size={15} className={h.color ? undefined : 'text-ink-300'} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-semibold text-white">{h.label}</span>
                      <span className="block truncate text-[11.5px] text-ink-400">{h.sub}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {online.loading && (
              <li className="flex items-center gap-2 px-3 py-2 text-[12px] text-ink-400">
                <Loader2 size={13} className="animate-spin" /> Suche online …
              </li>
            )}
            {online.hits.length > 0 && <li className="px-3 pt-1 pb-1 text-[10.5px] text-ink-500">Orte: Photon · © OpenStreetMap-Mitwirkende</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Stats
// ---------------------------------------------------------------------------
function Tile({ label, value, unit, sub, dim }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; dim?: boolean }) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.035] px-3 py-2.5">
      <div className="truncate text-[10.5px] font-bold tracking-[0.06em] text-ink-400 uppercase">{label}</div>
      <div className={cx('mt-0.5 flex items-baseline gap-1 transition-opacity', dim && 'opacity-50')}>
        <span className="font-display text-[21px] leading-none font-bold text-white tabular">{value}</span>
        {unit && <span className="text-[11.5px] font-semibold text-ink-400">{unit}</span>}
      </div>
      {sub && <div className="mt-1 truncate text-[11px] text-ink-400">{sub}</div>}
    </div>
  );
}

export function RouteStats({
  sport,
  total,
  profile,
  estimate,
  loading,
  waypoints,
}: {
  sport: Sport;
  total: number;
  profile: ElevationProfile | null;
  estimate: RouteEstimate | null;
  loading: boolean;
  waypoints: number;
}) {
  const time = estimate ? fmtDuration(estimate.time, { noSeconds: estimate.time >= 3600 }) : '–';
  const timeUnit = estimate && estimate.time >= 3600 ? 'h' : 'min';
  if (sport === 'swim') {
    return (
      <div className="grid grid-cols-3 gap-2">
        <Tile label="Distanz" value={fmtNum(total * 1000)} unit="m" />
        <Tile label="Zeit" value={time} unit={timeUnit} />
        <Tile label="Pace" value={estimate ? fmtPace(estimate.speed) : '–'} unit="/100 m" />
        <Tile label="Bojen" value={Math.max(0, waypoints - 2)} sub="Wendepunkte" />
        <Tile label="50-m-Bahnen" value={fmtNum(total / 0.05, 0)} sub="zum Vergleich" />
        <Tile label="Energie" value={estimate ? fmtNum(estimate.kcal) : '–'} unit="kcal" />
      </div>
    );
  }
  const gain = profile?.gain;
  return (
    <div className="grid grid-cols-3 gap-2">
      <Tile label="Distanz" value={fmtNum(total, total < 100 ? 1 : 0)} unit="km" />
      <Tile label="Anstieg" value={gain != null ? fmtNum(gain) : '–'} unit="m" dim={loading} sub={gain != null ? terrainLabel(total, gain) : loading ? 'lädt …' : 'offline'} />
      <Tile label="Abstieg" value={profile ? fmtNum(profile.loss) : '–'} unit="m" dim={loading} sub={profile ? `${fmtNum(profile.min)}–${fmtNum(profile.max)} m` : undefined} />
      <Tile label={sport === 'bike' ? 'Fahrzeit' : 'Laufzeit'} value={time} unit={timeUnit} dim={loading} />
      <Tile
        label={sport === 'bike' ? 'Ø Tempo' : 'Ø Pace'}
        value={estimate ? (sport === 'bike' ? fmtNum(estimate.speed, 1) : fmtPace(estimate.speed)) : '–'}
        unit={sport === 'bike' ? 'km/h' : '/km'}
        dim={loading}
        sub={estimate?.power ? `Ø ${fmtNum(estimate.power)} W` : undefined}
      />
      <Tile label="Energie" value={estimate ? fmtNum(estimate.kcal) : '–'} unit="kcal" dim={loading} />
    </div>
  );
}

export function EstimateSettings({ sport, note }: { sport: Sport; note?: string }) {
  const p = usePlanner();
  const profile = useApp((s) => s.profile);
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-white/[0.06]">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left">
        <span className="min-w-0">
          <span className="block text-[12.5px] font-bold text-ink-100">Annahmen der Zeitschätzung</span>
          {note && <span className="block truncate text-[11.5px] text-ink-400">{note}</span>}
        </span>
        <ChevronDown size={16} className={cx('shrink-0 text-ink-400 transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3 border-t border-white/[0.06] px-3.5 pt-3 pb-3.5">
              {sport === 'bike' && (
                <>
                  <Segmented<BikeKind>
                    full
                    size="sm"
                    value={p.bikeKind}
                    onChange={(v) => p.setPrefs({ bikeKind: v })}
                    options={(Object.keys(BIKE_KIND_LABEL) as BikeKind[]).map((k) => ({ value: k, label: BIKE_KIND_LABEL[k] }))}
                  />
                  <Slider
                    label="Intensität"
                    value={p.bikeIntensity}
                    min={45}
                    max={100}
                    onChange={(v) => p.setPrefs({ bikeIntensity: v })}
                    color="var(--color-bike)"
                    format={(v) => `${v} % FTP · ${Math.round((profile.ftp * v) / 100)} W`}
                  />
                </>
              )}
              {sport === 'run' && (
                <Segmented<RunEffort>
                  full
                  size="sm"
                  value={p.runEffort}
                  onChange={(v) => p.setPrefs({ runEffort: v })}
                  options={(Object.keys(RUN_EFFORT) as RunEffort[]).map((k) => ({ value: k, label: RUN_EFFORT[k].label }))}
                />
              )}
              {sport === 'swim' && (
                <Segmented<SwimEffort>
                  full
                  size="sm"
                  value={p.swimEffort}
                  onChange={(v) => p.setPrefs({ swimEffort: v })}
                  options={(Object.keys(SWIM_EFFORT) as SwimEffort[]).map((k) => ({ value: k, label: SWIM_EFFORT[k].label }))}
                />
              )}
              <p className="text-[11.5px] leading-snug text-ink-400">
                Grundlage sind deine Profilwerte (FTP {profile.ftp} W, Laufschwelle {fmtPace(profile.runThreshold)}/km, CSS {fmtPace(profile.css)}/100 m) – Wind, Ampeln und Pausen
                sind nicht enthalten.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Climbs
// ---------------------------------------------------------------------------
export function ClimbList({ climbs, onHover }: { climbs: Climb[]; onHover: (km: number | null) => void }) {
  if (!climbs.length) return null;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[12px] font-bold tracking-[0.06em] text-ink-300 uppercase">Anstiege</h3>
        <span className="text-[11.5px] text-ink-400">{climbs.length} kategorisiert</span>
      </div>
      <ul className="space-y-1.5">
        {climbs.map((c) => (
          <li
            key={c.startKm}
            onMouseEnter={() => onHover((c.startKm + c.endKm) / 2)}
            onMouseLeave={() => onHover(null)}
            className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.025] px-3 py-2 transition-colors hover:bg-white/[0.06]"
          >
            <Badge color={CAT_COLORS[c.category ?? '4']} className="w-[52px] justify-center">
              {c.category === 'HC' ? 'HC' : `Kat. ${c.category}`}
            </Badge>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold text-white tabular">
                km {fmtNum(c.startKm, 1)}–{fmtNum(c.endKm, 1)}
              </div>
              <div className="truncate text-[11.5px] text-ink-400 tabular">
                {fmtKm(c.lengthKm)} · Ø {fmtNum(c.avgGrade, 1)} % · max {fmtNum(c.maxGrade, 0)} %
              </div>
            </div>
            <span className="shrink-0 text-[12.5px] font-bold text-ink-100 tabular">+{fmtNum(c.gain)} m</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Waypoints & legs
// ---------------------------------------------------------------------------
const MODE_OPTIONS: RoutingMode[] = ['road', 'gravel', 'foot', 'straight'];

export function WaypointList({
  waypoints,
  legs,
  selected,
  editable,
  onSelect,
  onRemove,
  onLegMode,
}: {
  waypoints: LngLat[];
  legs: PlanLeg[];
  selected: number | null;
  editable: boolean;
  onSelect: (i: number) => void;
  onRemove: (i: number) => void;
  onLegMode: (i: number, m: RoutingMode) => void;
}) {
  const legKm = useMemo(() => legs.map((l) => lineLengthKm(l.coords)), [legs]);
  const atKm = useMemo(() => {
    const out = [0];
    for (const k of legKm) out.push(out[out.length - 1] + k);
    return out;
  }, [legKm]);
  const n = waypoints.length;
  return (
    <ol className="relative">
      {waypoints.map((p, i) => {
        const kind = i === 0 ? 'start' : i === n - 1 ? 'end' : 'via';
        const leg = legs[i];
        return (
          <li key={i}>
            <div className={cx('group flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors', selected === i ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]')}>
              <button type="button" onClick={() => onSelect(i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span
                  className={cx(
                    'grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 font-mono text-[10.5px] font-extrabold',
                    kind === 'start' && 'border-white bg-[#22c55e] text-ink-900',
                    kind === 'end' && 'border-white bg-[repeating-conic-gradient(#fff_0_25%,#04070d_0_50%)] bg-[length:8px_8px]',
                    kind === 'via' && 'border-white/70 bg-white text-ink-900',
                  )}
                  aria-hidden
                >
                  {kind === 'via' ? i : ''}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-white">{kind === 'start' ? 'Start' : kind === 'end' ? 'Ziel' : `Wegpunkt ${i}`}</span>
                  <span className="block truncate font-mono text-[10.5px] text-ink-400">
                    {p[1].toFixed(4)}, {p[0].toFixed(4)}
                  </span>
                </span>
              </button>
              <span className="shrink-0 text-[12px] font-semibold text-ink-300 tabular">{fmtKm(atKm[i] ?? 0)}</span>
              {editable && (
                <button
                  type="button"
                  onClick={() => onRemove(i)}
                  aria-label={`${kind === 'start' ? 'Start' : kind === 'end' ? 'Ziel' : `Wegpunkt ${i}`} entfernen`}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {leg && i < n - 1 && (
              <div className="ml-[21px] flex items-center gap-2 border-l-2 border-dashed border-white/15 py-1 pl-5 text-[11.5px] text-ink-400">
                <span className="tabular">{fmtKm(legKm[i])}</span>
                <span>·</span>
                {leg.mode === 'fix' ? (
                  <span className="font-semibold text-ink-300">importiert</span>
                ) : editable ? (
                  <label className="relative inline-flex items-center">
                    <span className="sr-only">Routing für Abschnitt {i + 1}</span>
                    <select
                      value={leg.mode}
                      onChange={(e) => onLegMode(i, e.target.value as RoutingMode)}
                      className="appearance-none rounded-md bg-transparent pr-4 font-semibold text-ink-200 outline-none hover:text-white focus-visible:text-white"
                    >
                      {MODE_OPTIONS.map((m) => (
                        <option key={m} value={m} className="bg-ink-850">
                          {ROUTING_LABEL[m]}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={11} className="pointer-events-none absolute right-0" />
                  </label>
                ) : (
                  <span className="font-semibold text-ink-300">{ROUTING_LABEL[leg.mode]}</span>
                )}
                {leg.provider === 'pending' && <Loader2 size={12} className="animate-spin text-ink-300" aria-label="wird berechnet" />}
                {leg.provider === 'gerade' && leg.mode !== 'straight' && (
                  <span className="inline-flex items-center gap-1 text-warn" title="Routing-Dienst nicht erreichbar – als Luftlinie verbunden">
                    <TriangleAlert size={12} /> Luftlinie
                  </span>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------------
//  Plan tab
// ---------------------------------------------------------------------------
export interface PlanPanelProps {
  total: number;
  profile: ElevationProfile | null;
  profileLoading: boolean;
  estimate: RouteEstimate | null;
  climbs: Climb[];
  showProfile: boolean;
  hoverKm: number | null;
  onHoverKm: (km: number | null) => void;
  onSave: (asCopy?: boolean) => void;
  onExport: () => void;
  onImport: () => void;
  onFly: () => void;
  onFocusWaypoint: (i: number) => void;
  onOpenCourses: () => void;
  canFly: boolean;
  dockProfile: boolean;
}

export function PlanPanel(props: PlanPanelProps) {
  const { total, profile, profileLoading, estimate, climbs, showProfile, hoverKm, onHoverKm } = props;
  const draft = usePlanner((s) => s.draft);
  const selected = usePlanner((s) => s.selected);
  const canUndo = usePlanner((s) => s.past.length > 0);
  const canRedo = usePlanner((s) => s.future.length > 0);
  const lineStyle = usePlanner((s) => s.lineStyle);
  const a = usePlanner.getState();
  const home = useApp((s) => s.profile.home);
  const failed = failedLegs(draft);
  const pending = pendingLegs(draft);
  const n = draft.waypoints.length;
  const sport = draft.sport;
  const color = SPORT_COLOR[sport];
  const mixedModes = draft.modes.some((m) => m !== 'fix' && m !== draft.routing);

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pt-3 pb-4">
        {/* name + sport */}
        <div className="space-y-2.5">
          <input
            value={draft.name}
            onChange={(e) => a.setMeta({ name: e.target.value })}
            placeholder={n ? 'Name der Strecke' : 'Neue Strecke'}
            aria-label="Name der Strecke"
            className="w-full truncate rounded-xl border border-transparent bg-transparent px-1 py-0.5 font-display text-[22px] font-bold text-white outline-none placeholder:text-ink-500 hover:border-white/10 focus:border-white/20 focus:bg-white/[0.04]"
          />
          <Segmented<Sport>
            full
            size="sm"
            value={sport}
            onChange={(v) => a.setSport(v)}
            options={[
              {
                value: 'bike',
                label: (
                  <>
                    <Bike size={14} /> Rad
                  </>
                ),
                color: SPORT_COLOR.bike,
              },
              {
                value: 'run',
                label: (
                  <>
                    <Footprints size={14} /> Laufen
                  </>
                ),
                color: SPORT_COLOR.run,
              },
              {
                value: 'swim',
                label: (
                  <>
                    <Waves size={14} /> Schwimmen
                  </>
                ),
                color: SPORT_COLOR.swim,
              },
            ]}
          />
          {sport !== 'swim' ? (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-ink-400">Routing für neue Abschnitte</span>
                {mixedModes && (
                  <button type="button" onClick={a.rerouteAll} className="text-[11.5px] font-semibold text-ink-300 underline-offset-2 hover:text-white hover:underline">
                    Alle so routen
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {MODE_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => a.setRouting(m)}
                    aria-pressed={draft.routing === m}
                    className={cx(
                      'h-8 rounded-xl border text-[12px] font-bold transition-colors',
                      draft.routing === m ? 'border-transparent text-ink-900' : 'border-white/[0.08] bg-white/[0.03] text-ink-300 hover:border-white/20 hover:text-white',
                    )}
                    style={draft.routing === m ? { background: color } : undefined}
                  >
                    {ROUTING_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-white/[0.04] px-3 py-2 text-[12px] leading-snug text-ink-300">Freiwasser: Bojen per Klick setzen – die Abschnitte sind gerade Linien.</p>
          )}
          {(failed > 0 || pending > 0) && (
            <div
              className={cx('flex items-center gap-2 rounded-xl px-3 py-2 text-[12px]', failed ? 'border border-warn/25 bg-warn/10 text-ink-100' : 'bg-white/[0.04] text-ink-300')}
            >
              {pending > 0 ? <Loader2 size={14} className="shrink-0 animate-spin" /> : <TriangleAlert size={14} className="shrink-0 text-warn" />}
              <span className="min-w-0 flex-1">
                {pending > 0
                  ? `Berechne ${pending} ${pending === 1 ? 'Abschnitt' : 'Abschnitte'} …`
                  : `${failed} ${failed === 1 ? 'Abschnitt' : 'Abschnitte'} als Luftlinie – Routing-Dienst nicht erreichbar.`}
              </span>
              {failed > 0 && pending === 0 && (
                <button type="button" onClick={a.retryFailed} className="inline-flex shrink-0 items-center gap-1 font-bold text-white hover:underline">
                  <RefreshCw size={12} /> Erneut
                </button>
              )}
            </div>
          )}
        </div>

        {n === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/12 px-4 py-6 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color }}>
              <MousePointerClick size={26} />
            </div>
            <h3 className="mt-3 font-display text-[19px] font-bold text-white">Klick in die Karte</h3>
            <p className="mx-auto mt-1 max-w-[290px] text-[12.5px] leading-relaxed text-ink-300">
              Der erste Klick setzt den Start, jeder weitere hängt einen Abschnitt an. Punkte lassen sich ziehen – ziehst du an der Linie, entsteht ein Zwischenpunkt.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {home && (
                <Button size="sm" variant="secondary" icon={Home} onClick={() => a.addWaypoint([home.lon, home.lat])}>
                  Start zuhause
                </Button>
              )}
              <Button size="sm" variant="secondary" icon={Upload} onClick={props.onImport}>
                GPX importieren
              </Button>
              <Button size="sm" variant="secondary" icon={Mountain} onClick={props.onOpenCourses}>
                Rennstrecke laden
              </Button>
            </div>
          </div>
        ) : (
          <>
            <RouteStats sport={sport} total={total} profile={profile} estimate={estimate} loading={profileLoading} waypoints={n} />
            {n >= 2 && <EstimateSettings sport={sport} note={estimate?.note} />}

            {showProfile && sport !== 'swim' && n >= 2 && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-[12px] font-bold tracking-[0.06em] text-ink-300 uppercase">Höhenprofil</h3>
                  {profileLoading && <Loader2 size={13} className="animate-spin text-ink-400" />}
                </div>
                {profile ? (
                  <ElevationChart dist={profile.dist} ele={profile.ele} height={150} climbs={climbs} hoverKm={hoverKm} onHover={onHoverKm} />
                ) : profileLoading ? (
                  <div className="skeleton h-[150px] rounded-2xl" />
                ) : (
                  <p className="rounded-xl bg-white/[0.04] px-3 py-3 text-[12px] text-ink-400">Höhendaten sind gerade nicht erreichbar.</p>
                )}
                <div className="mt-2">
                  <Switch checked={lineStyle === 'grade'} onChange={(v) => a.setPrefs({ lineStyle: v ? 'grade' : 'sport' })} label="Linie nach Steigung färben" />
                </div>
              </div>
            )}

            {sport !== 'swim' && <ClimbList climbs={climbs} onHover={onHoverKm} />}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-[12px] font-bold tracking-[0.06em] text-ink-300 uppercase">Wegpunkte</h3>
                <span className="text-[11.5px] text-ink-400">Doppelklick auf einen Punkt entfernt ihn</span>
              </div>
              <WaypointList
                waypoints={draft.waypoints}
                legs={draft.legs}
                selected={selected}
                editable
                onSelect={(i) => {
                  a.select(i);
                  props.onFocusWaypoint(i);
                }}
                onRemove={a.removeWaypoint}
                onLegMode={a.setLegMode}
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <ToolBtn icon={ArrowLeftRight} label="Umkehren" onClick={a.reverse} disabled={n < 2} />
              <ToolBtn icon={Repeat} label="Hin & zurück" onClick={a.outAndBack} disabled={n < 2} />
              <ToolBtn icon={RouteIcon} label="Rundkurs" onClick={a.closeLoop} disabled={n < 2} />
              <ToolBtn icon={Clapperboard} label="3D-Flug" onClick={props.onFly} disabled={!props.canFly} />
              <ToolBtn icon={Copy} label="Als Kopie" onClick={() => props.onSave(true)} disabled={n < 2 || !draft.id} />
              <ToolBtn icon={Trash2} label="Neu" onClick={a.newRoute} />
            </div>
          </>
        )}
      </div>

      {/* footer */}
      <div className="shrink-0 border-t border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2">
          <IconButton icon={Undo2} label="Rückgängig (Strg+Z)" size="sm" onClick={a.undo} disabled={!canUndo} className="disabled:opacity-35" />
          <IconButton icon={Redo2} label="Wiederholen (Strg+Y)" size="sm" onClick={a.redo} disabled={!canRedo} className="disabled:opacity-35" />
          <IconButton icon={Upload} label="GPX importieren" size="sm" onClick={props.onImport} />
          <IconButton icon={Download} label="Als GPX exportieren" size="sm" onClick={props.onExport} disabled={n < 2} className="disabled:opacity-35" />
          <Button variant="primary" size="sm" icon={Save} className="ml-auto" onClick={() => props.onSave()} disabled={n < 2}>
            {draft.id ? (draft.dirty ? 'Aktualisieren' : 'Gespeichert') : 'Speichern'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ToolBtn({ icon: Icon, label, onClick, disabled }: { icon: typeof Save; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-[52px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] text-[11px] font-semibold text-ink-300 transition-colors hover:border-white/15 hover:bg-white/[0.07] hover:text-white disabled:pointer-events-none disabled:opacity-35"
    >
      <Icon size={16} />
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
//  Saved routes tab
// ---------------------------------------------------------------------------
const SPORT_ICON = { bike: Bike, run: Footprints, swim: Waves } as const;

export function SavedPanel({
  routes,
  activeId,
  hoverId,
  onHover,
  onLoad,
  onExport,
  onDelete,
  onPlan,
}: {
  routes: SavedRoute[];
  activeId: string | null;
  hoverId: string | null;
  onHover: (id: string | null) => void;
  onLoad: (r: SavedRoute) => void;
  onExport: (r: SavedRoute) => void;
  onDelete: (r: SavedRoute) => void;
  onPlan: () => void;
}) {
  const [filter, setFilter] = useState<'all' | Sport>('all');
  const list = useMemo(() => routes.filter((r) => filter === 'all' || r.sport === filter).sort((x, y) => y.updatedAt - x.updatedAt), [routes, filter]);
  const sparks = useMemo(() => new Map(routes.map((r) => [r.id, sparkFromCoords(r.coords)])), [routes]);
  const totals = useMemo(() => {
    const km = routes.reduce((s, r) => s + r.length, 0);
    const hm = routes.reduce((s, r) => s + r.gain, 0);
    return { km, hm };
  }, [routes]);

  if (!routes.length)
    return (
      <div className="px-4 py-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.05] text-ink-300">
          <FolderOpen size={26} />
        </div>
        <h3 className="mt-3 font-display text-[19px] font-bold text-white">Noch keine Strecken</h3>
        <p className="mx-auto mt-1 max-w-[280px] text-[12.5px] leading-relaxed text-ink-300">
          Plane eine Runde oder importiere eine GPX-Datei – gespeicherte Strecken bleiben lokal auf deinem Gerät.
        </p>
        <Button size="sm" variant="primary" className="mt-4" icon={RouteIcon} onClick={onPlan}>
          Strecke planen
        </Button>
      </div>
    );

  return (
    <div className="space-y-3 px-4 pt-3 pb-4">
      <div className="flex items-center justify-between gap-2">
        <Segmented<'all' | Sport>
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Alle' },
            { value: 'bike', label: 'Rad', color: SPORT_COLOR.bike },
            { value: 'run', label: 'Lauf', color: SPORT_COLOR.run },
            { value: 'swim', label: 'Swim', color: SPORT_COLOR.swim },
          ]}
        />
        <span className="text-right text-[11.5px] leading-tight text-ink-400 tabular">
          {fmtNum(totals.km, 0)} km
          <br />+{fmtNum(totals.hm)} m
        </span>
      </div>
      {list.length === 0 && <p className="py-6 text-center text-[12.5px] text-ink-400">Keine Strecken in dieser Sportart.</p>}
      <ul className="space-y-2">
        {list.map((r) => {
          const Icon = SPORT_ICON[r.sport];
          const spark = sparks.get(r.id) ?? [];
          return (
            <li key={r.id} onMouseEnter={() => onHover(r.id)} onMouseLeave={() => onHover(null)}>
              <div
                className={cx(
                  'group relative overflow-hidden rounded-2xl border transition-colors',
                  r.id === activeId ? 'border-white/25 bg-white/[0.07]' : hoverId === r.id ? 'border-white/15 bg-white/[0.05]' : 'border-white/[0.06] bg-white/[0.03]',
                )}
              >
                <button type="button" onClick={() => onLoad(r)} className="block w-full px-3.5 pt-3 pb-2 text-left">
                  <div className="flex items-start gap-3">
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                      style={{ background: `color-mix(in oklab, ${r.color} 16%, transparent)`, color: r.color }}
                    >
                      <Icon size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold text-white">{r.name}</span>
                      <span className="block text-[11.5px] text-ink-400">
                        {r.source === 'gpx' ? 'GPX-Import' : r.source === 'course' ? 'Rennstrecke' : 'Geplant'} · {fmtDate(new Date(r.updatedAt), 'medium')}
                      </span>
                    </span>
                    {r.id === activeId && <Badge color={r.color}>Im Planer</Badge>}
                  </div>
                  <div className="mt-2 flex items-end gap-3">
                    <div className="flex shrink-0 gap-3 text-[12.5px] text-ink-200 tabular">
                      <span>
                        <b className="text-white">{r.sport === 'swim' ? fmtNum(r.length * 1000) : fmtNum(r.length, 1)}</b> {r.sport === 'swim' ? 'm' : 'km'}
                      </span>
                      {r.sport !== 'swim' && (
                        <span>
                          <b className="text-white">+{fmtNum(r.gain)}</b> m
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">{spark.length > 1 && <Sparkline profile={spark} color={r.color} height={30} />}</div>
                  </div>
                </button>
                <div className="flex border-t border-white/[0.05] text-[11.5px] font-semibold">
                  <button
                    type="button"
                    onClick={() => onExport(r)}
                    className="flex flex-1 items-center justify-center gap-1.5 py-2 text-ink-300 hover:bg-white/[0.05] hover:text-white"
                  >
                    <Download size={13} /> GPX
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(r)}
                    className="flex flex-1 items-center justify-center gap-1.5 border-l border-white/[0.05] py-2 text-ink-300 hover:bg-white/[0.05] hover:text-[#ff8a8a]"
                  >
                    <Trash2 size={13} /> Löschen
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Race courses as templates
// ---------------------------------------------------------------------------
export function CoursesPanel({
  index,
  races,
  hoverId,
  onHover,
  onLoad,
  loadingId,
}: {
  index: CourseIndexEntry[] | null;
  races: Map<string, Race>;
  hoverId: string | null;
  onHover: (raceId: string | null) => void;
  onLoad: (c: CourseIndexEntry) => void;
  loadingId: string | null;
}) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = norm(q.trim());
    return (index ?? [])
      .filter((c) => {
        if (!n) return true;
        const r = races.get(c.raceId);
        return norm(`${c.name} ${r?.name ?? ''} ${r?.city ?? ''} ${r ? countryName(r.country) : ''}`).includes(n);
      })
      .sort((x, y) => (races.get(x.raceId)?.name ?? x.name).localeCompare(races.get(y.raceId)?.name ?? y.name, 'de'));
  }, [index, races, q]);

  return (
    <div className="space-y-3 px-4 pt-3 pb-4">
      <p className="text-[12.5px] leading-relaxed text-ink-300">Lade eine Radstrecke als Vorlage: als Trainingsrunde verlängern, mit Profil auswerten oder als GPX aufs Navi.</p>
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Rennen oder Ort …" aria-label="Rennstrecken durchsuchen" className="field !h-10 !pl-9" />
      </div>
      {!index && <div className="skeleton h-40 rounded-2xl" />}
      <ul className="space-y-2">
        {list.map((c) => {
          const r = races.get(c.raceId);
          const col = r ? CAT_HEX[r.cat] : '#b4ff39';
          return (
            <li key={c.id} className="relative" onMouseEnter={() => onHover(c.raceId)} onMouseLeave={() => onHover(null)}>
              <button
                type="button"
                onClick={() => onLoad(c)}
                className={cx(
                  'block w-full rounded-2xl border px-3.5 py-3 text-left transition-colors',
                  hoverId === c.raceId ? 'border-white/15 bg-white/[0.06]' : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.05]',
                )}
              >
                <div className="flex items-start gap-3">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: col, boxShadow: `0 0 8px ${col}` }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold text-white">{r?.name ?? c.name}</span>
                    <span className="block truncate text-[11.5px] text-ink-400">{r ? `${r.city}, ${countryName(r.country)}` : c.name}</span>
                  </span>
                  {loadingId === c.id ? (
                    <Loader2 size={15} className="mt-0.5 shrink-0 animate-spin text-ink-300" />
                  ) : (
                    <span className="shrink-0 text-right text-[12px] leading-tight text-ink-200 tabular">
                      <b className="text-white">{fmtNum(c.length, 0)}</b> km
                      <br />+{fmtNum(c.gain)} m
                    </span>
                  )}
                </div>
                <div className="mt-2 pr-11">
                  <Sparkline profile={c.profile} color={col} height={26} />
                </div>
              </button>
              <IconButton
                icon={Box}
                label={`${r?.name ?? c.name}: Radstrecke in 3D`}
                size="sm"
                className="absolute right-2.5 bottom-2.5"
                onClick={() => useUi.getState().openTerrain(c.id)}
              />
            </li>
          );
        })}
      </ul>
      {index && list.length === 0 && <p className="py-6 text-center text-[12.5px] text-ink-400">Keine Strecke gefunden.</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Desktop profile dock
// ---------------------------------------------------------------------------
export function ProfileDock({
  profile,
  loading,
  failed,
  climbs,
  hoverKm,
  onHover,
  lineStyle,
  onLineStyle,
  onFly,
  canFly,
}: {
  profile: ElevationProfile | null;
  loading: boolean;
  failed: boolean;
  climbs: Climb[];
  hoverKm: number | null;
  onHover: (km: number | null) => void;
  lineStyle: LineStyle;
  onLineStyle: (s: LineStyle) => void;
  onFly: () => void;
  canFly: boolean;
}) {
  return (
    <div className="glass-strong rounded-[24px] px-4 pt-3 pb-2">
      <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="font-display text-[15px] font-bold tracking-wide text-white uppercase italic">Höhenprofil</h3>
        {profile && (
          <span className="text-[12px] text-ink-300 tabular">
            ↑ {fmtNum(profile.gain)} m · ↓ {fmtNum(profile.loss)} m · {fmtNum(profile.min)}–{fmtNum(profile.max)} m ü. NN
          </span>
        )}
        {loading && <Loader2 size={14} className="animate-spin text-ink-400" />}
        <div className="ml-auto flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-ink-300">
            <input type="checkbox" className="peer sr-only" checked={lineStyle === 'grade'} onChange={(e) => onLineStyle(e.target.checked ? 'grade' : 'sport')} />
            <span className="relative h-5 w-9 rounded-full bg-white/15 transition-colors peer-checked:bg-white/80 peer-focus-visible:ring-2 peer-focus-visible:ring-swim after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-ink-900 after:transition-transform peer-checked:after:translate-x-4" />
            Karte nach Steigung
          </label>
          <Button size="xs" variant="secondary" icon={Clapperboard} onClick={onFly} disabled={!canFly}>
            3D-Flug
          </Button>
        </div>
      </div>
      {profile ? (
        <div className={cx('transition-opacity', loading && 'opacity-60')}>
          <ElevationChart dist={profile.dist} ele={profile.ele} height={150} climbs={climbs} hoverKm={hoverKm} onHover={onHover} />
        </div>
      ) : failed ? (
        <p className="flex h-[150px] items-center justify-center text-[12.5px] text-ink-400">Höhendaten sind gerade nicht erreichbar (offline?).</p>
      ) : (
        <div className="skeleton my-2 h-[150px] rounded-2xl" />
      )}
    </div>
  );
}

export { SPORT_LABEL };
