import { useEffect, useId, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Award, ChevronDown, Clock, Flag, Lock, MapPin, Medal, Pencil, Plus, Route, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Card, Chip, EmptyState, PageHeader, SectionTitle, Stat, cx, ScrollX } from '@/components/ui/primitives';
import { Segmented } from '@/components/ui/inputs';
import { SplitBar, type SplitPart } from '@/components/charts/SplitBar';
import { useApp } from '@/store/app';
import { toast } from '@/store/ui';
import { fmtDate, fmtDuration, fmtNum, fmtPace, MONTHS_SHORT, plural } from '@/lib/format';
import { CAT_HEX, CAT_META, CHART_HEX } from '@/lib/predict';
import { hrefFor, navigate } from '@/lib/hooks';
import { CAT_DISTANCE_TEXT, getRace } from '@/data/raceUtils';
import { MedalWall, type MedalSpec } from '@/three/MedalWall';
import type { DistanceCat, RaceResult } from '@/types';
import {
  BADGES,
  CAT_ORDER,
  MEDAL_METAL,
  METRIC,
  TIER,
  badgeStates,
  bestsByCat,
  byDateAsc,
  byDateDesc,
  currentBestIds,
  dateOf,
  distOf,
  pacesOf,
  seriesFor,
  totalsOf,
  yearOf,
  type BadgeState,
  type CatBests,
  type Metric,
} from './results';
import { ResultEditor } from './ResultEditor';
import { ProgressChart } from './ProgressChart';

// ---------------------------------------------------------------------------
//  Erfolge: medal wall in 3D, personal bests, progress, all results with
//  splits and the achievement badges.
// ---------------------------------------------------------------------------

export default function TrophiesPage({ param }: { param: string | null }) {
  const results = useApp((s) => s.results);
  const [editing, setEditing] = useState<RaceResult | 'new' | null>(null);
  const [presetRace, setPresetRace] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<'alle' | DistanceCat>('alle');

  // deep links: #erfolge-neu, #erfolge-neu-<raceId>, #erfolge-<resultId>
  useEffect(() => {
    if (!param) return;
    if (param === 'neu' || param.startsWith('neu-')) {
      setPresetRace(param.startsWith('neu-') ? param.slice(4) : null);
      setEditing('new');
      navigate('erfolge');
    } else if (useApp.getState().results.some((r) => r.id === param)) {
      setSelected(param);
      setExpanded(param);
      window.setTimeout(() => document.getElementById(`res-${param}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
    }
  }, [param]);

  const sorted = useMemo(() => [...results].sort(byDateDesc), [results]);
  const bests = useMemo(() => bestsByCat(results), [results]);
  const bestIds = useMemo(() => currentBestIds(results), [results]);
  const totals = useMemo(() => totalsOf(results), [results]);
  const badges = useMemo(() => badgeStates(results), [results]);
  const doneBadges = badges.filter((b) => b.done).length;
  const examples = results.filter((r) => r.example);
  const catsWith = CAT_ORDER.filter((c) => results.some((r) => r.cat === c));
  const shown = filter === 'alle' ? sorted : sorted.filter((r) => r.cat === filter);
  const bestCats = CAT_ORDER.filter((c) => c !== 'extreme' || bests.extreme.count > 0);

  const add = (raceId: string | null = null) => {
    setPresetRace(raceId);
    setEditing('new');
  };
  const openDetails = (id: string) => {
    const r = results.find((x) => x.id === id);
    if (r && filter !== 'alle' && r.cat !== filter) setFilter('alle');
    setExpanded(id);
    setSelected(id);
    window.setTimeout(() => document.getElementById(`res-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };
  const showMedal = (id: string) => {
    setSelected(id);
    document.getElementById('vitrine')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <Page wide>
      <PageHeader
        eyebrow={
          <>
            <Trophy size={15} /> Ich
          </>
        }
        title="Erfolge"
        subtitle="Deine Medaillen, Bestzeiten und Ergebnisse – mit Splits, Platzierungen, Entwicklung und Abzeichen."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => add()}>
            Ergebnis eintragen
          </Button>
        }
      />

      <MedalHero results={results} selected={selected} onSelect={setSelected} onAdd={() => add()} onDetails={openDetails} />

      <div className="card mt-4 grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Zielankünfte" value={fmtNum(totals.count)} icon={Flag} color="#b4ff39" sub={totals.years ? `in ${plural(totals.years, 'Jahr', 'Jahren')}` : 'noch keine'} />
        <Stat label="Wettkampf-Kilometer" value={fmtNum(totals.km)} unit="km" icon={Route} color="#2ee6ff" sub="Schwimmen, Rad und Laufen" />
        <Stat
          label="Zeit im Rennen"
          value={fmtNum(totals.time / 3600, 1)}
          unit="h"
          icon={Clock}
          color="#ff6a3d"
          sub={totals.count ? `Ø ${fmtDuration(totals.time / totals.count, { noSeconds: true })} h pro Rennen` : undefined}
        />
        <Stat label="AK-Podien" value={fmtNum(totals.podiums)} icon={Trophy} color="#facc15" sub="Platz 1 bis 3" />
        <Stat label="Abzeichen" value={`${doneBadges}/${BADGES.length}`} icon={Award} color="#c084fc" sub="freigeschaltet" />
      </div>

      {/* ------------------------------------------------------------ bests */}
      <section className="mt-10">
        <SectionTitle>Bestzeiten</SectionTitle>
        <div className={cx('grid gap-4 sm:grid-cols-2', bestCats.length > 4 ? 'xl:grid-cols-5' : 'xl:grid-cols-4')}>
          {bestCats.map((c) => (
            <BestCard key={c} b={bests[c]} onOpen={openDetails} />
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------ progress */}
      {catsWith.length > 0 && (
        <section className="mt-10">
          <ProgressCard results={results} cats={catsWith} />
        </section>
      )}

      {/* ------------------------------------------------------------ results */}
      <section className="mt-10">
        <SectionTitle
          action={
            examples.length > 0 && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  const st = useApp.getState();
                  examples.forEach((r) => st.removeResult(r.id));
                  setSelected(null);
                  setExpanded(null);
                  toast({
                    kind: 'ok',
                    title: 'Beispiel-Ergebnisse entfernt',
                    action: { label: 'Rückgängig', run: () => examples.forEach((r) => useApp.getState().upsertResult(r)) },
                  });
                }}
              >
                Beispiele entfernen
              </Button>
            )
          }
        >
          Ergebnisse
        </SectionTitle>

        {results.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Medal}
              title="Noch keine Ergebnisse"
              text="Trag dein erstes Rennen ein – mit Splits bekommst du Tempo pro Disziplin, Bestzeiten und deine erste Medaille in der Vitrine."
              action={
                <Button variant="primary" icon={Plus} onClick={() => add()}>
                  Ergebnis eintragen
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {catsWith.length > 1 ? (
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
                  <Chip active={filter === 'alle'} onClick={() => setFilter('alle')}>
                    Alle · {results.length}
                  </Chip>
                  {catsWith.map((c) => (
                    <Chip key={c} active={filter === c} onClick={() => setFilter(c)} color={CAT_HEX[c]}>
                      {CAT_META[c].label} · {results.filter((r) => r.cat === c).length}
                    </Chip>
                  ))}
                </div>
              ) : (
                <span />
              )}
              <SplitLegend />
            </div>
            <motion.div layout className="flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {shown.map((r) => (
                  <ResultRow
                    key={r.id}
                    r={r}
                    bests={bests[r.cat]}
                    isBest={bestIds.has(r.id)}
                    open={expanded === r.id}
                    highlighted={selected === r.id}
                    onToggle={() => setExpanded((e) => (e === r.id ? null : r.id))}
                    onEdit={() => setEditing(r)}
                    onShowMedal={() => showMedal(r.id)}
                  />
                ))}
              </AnimatePresence>
            </motion.div>
          </>
        )}
      </section>

      {/* ------------------------------------------------------------ badges */}
      <section className="mt-10">
        <SectionTitle
          action={
            <span className="text-[12.5px] font-semibold text-ink-400 tabular">
              {doneBadges} von {BADGES.length}
            </span>
          }
        >
          Abzeichen
        </SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {badges.map((b) => (
            <BadgeTile key={b.def.id} b={b} />
          ))}
        </div>
      </section>

      <ResultEditor open={editing !== null} result={editing === 'new' ? null : editing} raceId={presetRace} onClose={() => setEditing(null)} />
    </Page>
  );
}

// ---------------------------------------------------------------------------
//  Medal wall hero
// ---------------------------------------------------------------------------
const kmShort = (km: number) => fmtNum(km, Number.isInteger(km) ? 0 : km < 1 ? 2 : 1);
const kmText = (km: number) => fmtNum(km, km < 30 ? 2 : km < 100 ? 1 : 0).replace(/,0+$/, '');

function medalFor(r: RaceResult): MedalSpec {
  const d = distOf(r);
  const podium = r.placeAk != null && r.placeAk >= 1 && r.placeAk <= 3;
  const ak = [r.ak, r.placeAk ? `Platz ${r.placeAk} AK` : null, r.placeOverall ? `${r.placeOverall}. gesamt` : null].filter(Boolean).join(' · ');
  return {
    id: r.id,
    metal: MEDAL_METAL[r.cat],
    color: CAT_HEX[r.cat],
    big: kmText(d.swim + d.bike + d.run),
    unit: 'Kilometer',
    ringTop: `Finisher · ${CAT_META[r.cat].label}`,
    ringBottom: String(yearOf(r)),
    badge: podium ? `AK-Platz ${r.placeAk}` : undefined,
    back: [r.name.replace(/\s*\(Beispiel\)$/, ''), fmtDate(dateOf(r), 'long'), fmtDuration(r.total), ...(ak ? [ak] : [])],
  };
}

const GHOST: MedalSpec = {
  id: 'ghost',
  metal: 'ghost',
  color: '#334155',
  big: '?',
  unit: 'Dein Rennen',
  ringTop: 'Dein erstes Finish',
  ringBottom: String(new Date().getFullYear()),
  back: ['Hier hängt bald', 'deine erste Medaille'],
};

function MedalHero({
  results,
  selected,
  onSelect,
  onAdd,
  onDetails,
}: {
  results: RaceResult[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onAdd: () => void;
  onDetails: (id: string) => void;
}) {
  const specs = useMemo(() => [...results].sort(byDateAsc).map(medalFor), [results]);
  const [hover, setHover] = useState<string | null>(null);
  const [pannable, setPannable] = useState(false);
  const focusId = hover && hover !== 'ghost' ? hover : selected;
  const focus = focusId ? results.find((r) => r.id === focusId) : undefined;

  return (
    <section id="vitrine" className="card relative h-[440px] scroll-mt-24 overflow-hidden p-0 sm:h-[480px]">
      <MedalWall
        medals={specs.length ? specs : [GHOST]}
        selected={selected}
        onSelect={(id) => (id === 'ghost' ? onAdd() : onSelect(id === selected ? null : id))}
        onHover={setHover}
        onPannable={setPannable}
        insets={{ top: 104, bottom: 72 }}
        className="absolute inset-0"
        fallback={
          <div className="grid h-full place-items-center p-8 text-center text-[14px] text-ink-400">
            <div>
              <Medal size={40} className="mx-auto mb-3 text-ink-300" />
              3D-Vitrine nicht verfügbar – dein Browser unterstützt kein WebGL.
            </div>
          </div>
        }
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-[#070a10]/80 to-transparent p-5 sm:p-6">
        <div className="min-w-0">
          <div className="mb-1 text-[12px] font-semibold tracking-wide text-ink-400 uppercase">Deine Vitrine</div>
          <h2 className="font-display text-[30px] leading-none font-bold text-white italic uppercase sm:text-[36px]">
            {results.length ? plural(results.length, 'Medaille', 'Medaillen') : 'Noch leer'}
          </h2>
          {pannable && <div className="mt-1.5 text-[12.5px] text-ink-400">Seitlich ziehen für ältere Medaillen</div>}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-4 sm:justify-start sm:p-6">
        {focus ? (
          <div className="glass-strong pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl p-3 pl-4">
            <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: CAT_HEX[focus.cat] }} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold text-white">{focus.name}</div>
              <div className="truncate text-[12px] text-ink-400">
                {fmtDate(dateOf(focus), 'medium')} · {CAT_META[focus.cat].label}
                {focus.placeAk ? ` · Platz ${focus.placeAk} AK` : ''}
              </div>
            </div>
            <span className="font-display text-[22px] font-bold text-white tabular">{fmtDuration(focus.total)}</span>
            <Button size="xs" variant="secondary" onClick={() => onDetails(focus.id)}>
              Details
            </Button>
          </div>
        ) : results.length ? (
          <span className="glass rounded-full px-3 py-1.5 text-[12px] text-ink-300">Medaille antippen: auf der Rückseite stehen Zeit und Platz</span>
        ) : (
          <div className="pointer-events-auto">
            <Button variant="primary" icon={Plus} onClick={onAdd}>
              Erstes Ergebnis eintragen
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
//  Personal bests per distance
// ---------------------------------------------------------------------------
function BestCard({ b, onOpen }: { b: CatBests; onOpen: (id: string) => void }) {
  const color = CAT_HEX[b.cat];
  const rows: { label: string; dot: string; value: string; from?: RaceResult }[] = [
    { label: 'Schwimmen', dot: CHART_HEX.swim, value: b.swim ? `${fmtPace(b.swim.value)} /100 m` : '–', from: b.swim?.result },
    { label: 'Rad', dot: CHART_HEX.bike, value: b.bike ? `${fmtNum(b.bike.value, 1)} km/h` : '–', from: b.bike?.result },
    { label: 'Laufen', dot: CHART_HEX.run, value: b.run ? `${fmtPace(b.run.value)} /km` : '–', from: b.run?.result },
    { label: 'Wechsel', dot: CHART_HEX.t, value: b.transitions ? fmtDuration(b.transitions.value) : '–', from: b.transitions?.result },
  ];
  return (
    <article className="card relative flex flex-col overflow-hidden p-5">
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold text-white">{CAT_META[b.cat].label}</h3>
          <p className="text-[11.5px] text-ink-400">{CAT_DISTANCE_TEXT[b.cat]}</p>
        </div>
        {b.count > 0 && <span className="shrink-0 text-[11.5px] font-semibold text-ink-400">{b.count}× gefinisht</span>}
      </div>
      {b.total ? (
        <>
          <button type="button" onClick={() => onOpen(b.total!.result.id)} className="group mt-3 block text-left" title="Ergebnis öffnen">
            <div className="font-display text-[38px] leading-none font-bold text-white tabular">{fmtDuration(b.total.value)}</div>
            <div className="mt-1 truncate text-[12.5px] text-ink-400 group-hover:text-white">
              {b.total.result.name} · {yearOf(b.total.result)}
            </div>
          </button>
          <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-white/[0.06] pt-3">
            {rows.map((r) => (
              <div key={r.label} className="min-w-0" title={r.from ? `${r.from.name} · ${yearOf(r.from)}` : undefined}>
                <dt className="flex items-center gap-1.5 text-[11.5px] text-ink-400">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: r.dot }} />
                  {r.label}
                </dt>
                <dd className="text-[13px] font-semibold text-white tabular">{r.value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <div className="mt-3">
          <div className="font-display text-[38px] leading-none font-bold text-ink-600">–:––</div>
          <a href={hrefFor('karte')} className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-ink-400 hover:text-white">
            <MapPin size={13} /> Rennen auf der Karte finden
          </a>
        </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
//  Progress chart card
// ---------------------------------------------------------------------------
function ProgressCard({ results, cats }: { results: RaceResult[]; cats: DistanceCat[] }) {
  const [catPick, setCat] = useState<DistanceCat>(() => {
    const counts = cats.map((c) => [c, results.filter((r) => r.cat === c).length] as const);
    return [...counts].sort((a, b) => b[1] - a[1])[0][0];
  });
  const cat = cats.includes(catPick) ? catPick : cats[0];
  const [metric, setMetric] = useState<Metric>('total');
  const points = useMemo(() => seriesFor(results, cat, metric), [results, cat, metric]);
  const first = points[0];
  const last = points[points.length - 1];
  const change = first && last && points.length > 1 ? (METRIC[metric].higherIsBetter ? last.value - first.value : first.value - last.value) : 0;

  return (
    <Card
      title="Entwicklung"
      subtitle="Wie sich deine Zeiten auf einer Distanz verändern"
      icon={TrendingUp}
      accent={CAT_HEX[cat]}
      action={
        points.length > 1 && change > 0 ? (
          <Badge color="#4ade80">
            <Sparkles size={12} /> {metric === 'bike' ? `+${fmtNum(change, 1)} km/h` : `${metric === 'total' ? fmtDuration(change) : fmtPace(change)} schneller`}
          </Badge>
        ) : undefined
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={cat} onChange={setCat} options={cats.map((c) => ({ value: c, label: CAT_META[c].short === '70.3' ? 'Mittel' : CAT_META[c].short }))} />
        <Segmented size="sm" value={metric} onChange={setMetric} options={(['total', 'swim', 'bike', 'run'] as Metric[]).map((m) => ({ value: m, label: METRIC[m].label }))} />
      </div>
      {points.length >= 2 ? (
        <ProgressChart points={points} metric={metric} color={CAT_HEX[cat]} />
      ) : (
        <EmptyState
          icon={TrendingUp}
          title={points.length === 1 ? 'Erst ein Ergebnis auf dieser Distanz' : 'Keine Splits für diese Disziplin'}
          text={
            points.length === 1
              ? `Ab dem zweiten Rennen auf der ${CAT_META[cat].label} siehst du hier, wie du schneller wirst.`
              : 'Trag bei deinen Ergebnissen Schwimm-, Rad- und Laufzeiten ein, dann erscheint hier das Tempo pro Disziplin.'
          }
        />
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
//  Result list
// ---------------------------------------------------------------------------
const SPLIT_LABEL = { swim: 'Schwimmen', t1: 'Wechsel 1', bike: 'Rad', t2: 'Wechsel 2', run: 'Laufen' } as const;
const SPLIT_COLOR = { swim: CHART_HEX.swim, t1: CHART_HEX.t, bike: CHART_HEX.bike, t2: CHART_HEX.t, run: CHART_HEX.run } as const;

function splitParts(r: RaceResult): SplitPart[] {
  return (['swim', 't1', 'bike', 't2', 'run'] as const).filter((k) => (r[k] ?? 0) > 0).map((k) => ({ id: k, label: SPLIT_LABEL[k], value: r[k]! }));
}

function SplitLegend() {
  return (
    <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-ink-300" aria-label="Legende der Splits">
      {(['swim', 'bike', 'run'] as const).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: SPLIT_COLOR[k] }} />
          {SPLIT_LABEL[k]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: CHART_HEX.t }} />
        Wechsel
      </span>
    </div>
  );
}

function MiniSplit({ parts, className }: { parts: SplitPart[]; className?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className={cx('flex h-1.5 gap-[2px]', className)} aria-hidden>
      {parts.map((p) => (
        <span key={p.id} className="h-full rounded-[2px]" style={{ width: `${(p.value / total) * 100}%`, background: SPLIT_COLOR[p.id] }} />
      ))}
    </div>
  );
}

function ResultRow({
  r,
  bests,
  isBest,
  open,
  highlighted,
  onToggle,
  onEdit,
  onShowMedal,
}: {
  r: RaceResult;
  bests: CatBests;
  isBest: boolean;
  open: boolean;
  highlighted: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onShowMedal: () => void;
}) {
  const d = dateOf(r);
  const parts = splitParts(r);
  const podium = r.placeAk != null && r.placeAk >= 1 && r.placeAk <= 3;
  const meta = [r.ak, r.placeAk ? `Platz ${r.placeAk} AK` : null, r.placeOverall ? `Platz ${r.placeOverall} gesamt` : null].filter(Boolean).join(' · ');
  return (
    <motion.article
      layout
      id={`res-${r.id}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className={cx('card scroll-mt-24 overflow-hidden transition-shadow', highlighted && 'shadow-[0_0_0_1px_rgb(255_255_255/0.22)]')}
    >
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left sm:gap-4 sm:p-5">
        <div className="relative grid w-12 shrink-0 place-items-center rounded-2xl border border-white/[0.07] bg-white/[0.03] py-2 text-center sm:w-14">
          <span className="absolute inset-x-3 top-0 h-0.5 rounded-full" style={{ background: CAT_HEX[r.cat] }} />
          <span className="font-display text-[22px] leading-none font-bold text-white tabular">{d.getDate()}</span>
          <span className="mt-0.5 text-[10.5px] font-bold tracking-wide text-ink-400 uppercase">{MONTHS_SHORT[d.getMonth()]}</span>
          <span className="text-[10.5px] text-ink-500 tabular">{d.getFullYear()}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-white">{r.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge color={CAT_HEX[r.cat]}>{CAT_META[r.cat].label}</Badge>
            {isBest && (
              <Badge color="#facc15">
                <Sparkles size={11} /> Bestzeit
              </Badge>
            )}
            {podium && (
              <Badge color="#fcd34d">
                <Trophy size={11} /> Podium
              </Badge>
            )}
            {r.example && <Badge>Beispiel</Badge>}
            {meta && <span className="hidden text-[12px] text-ink-400 md:inline">{meta}</span>}
          </div>
          {parts.length > 1 && <MiniSplit parts={parts} className="mt-2.5 max-w-md" />}
        </div>
        <div className="shrink-0 text-right">
          <div className="font-display text-[24px] leading-none font-bold text-white tabular sm:text-[30px]">{fmtDuration(r.total)}</div>
          {r.placeAk ? <div className="mt-1 text-[12px] text-ink-400 md:hidden">Platz {r.placeAk} AK</div> : null}
        </div>
        <ChevronDown size={18} className={cx('hidden shrink-0 text-ink-400 transition-transform sm:block', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <ResultDetail r={r} parts={parts} bests={bests} meta={meta} onEdit={onEdit} onShowMedal={onShowMedal} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

function ResultDetail({
  r,
  parts,
  bests,
  meta,
  onEdit,
  onShowMedal,
}: {
  r: RaceResult;
  parts: SplitPart[];
  bests: CatBests;
  meta: string;
  onEdit: () => void;
  onShowMedal: () => void;
}) {
  const dist = distOf(r);
  const paces = pacesOf(r, dist);
  const race = getRace(r.raceId);
  const vs = (cur: number | undefined, best: { value: number; result: RaceResult } | undefined, kind: 'time' | 'pace' | 'speed', unit = '') => {
    if (cur == null || !best) return null;
    if (best.result.id === r.id) return { text: 'Bestwert', best: true };
    const d = kind === 'speed' ? best.value - cur : cur - best.value;
    if (Math.abs(d) < (kind === 'speed' ? 0.05 : 0.5)) return { text: 'gleich', best: false };
    const text = kind === 'time' ? fmtDuration(d) : kind === 'pace' ? `${fmtPace(d)}${unit}` : `${fmtNum(d, 1)} km/h`;
    return { text: `${kind === 'speed' ? '−' : '+'}${text}`, best: false };
  };
  const rows = [
    { key: 'swim', label: 'Schwimmen', km: dist.swim, time: r.swim, tempo: paces.swim ? `${fmtPace(paces.swim)} /100 m` : '–', cmp: vs(paces.swim, bests.swim, 'pace') },
    { key: 't1', label: 'Wechsel 1', time: r.t1, tempo: '', cmp: null },
    { key: 'bike', label: 'Rad', km: dist.bike, time: r.bike, tempo: paces.bike ? `${fmtNum(paces.bike, 1)} km/h` : '–', cmp: vs(paces.bike, bests.bike, 'speed') },
    { key: 't2', label: 'Wechsel 2', time: r.t2, tempo: '', cmp: null },
    { key: 'run', label: 'Laufen', km: dist.run, time: r.run, tempo: paces.run ? `${fmtPace(paces.run)} /km` : '–', cmp: vs(paces.run, bests.run, 'pace') },
  ] as const;
  const totalCmp = vs(r.total, bests.total, 'time');

  return (
    <div className="border-t border-white/[0.06] px-4 pt-4 pb-5 sm:px-5">
      {parts.length > 1 && <SplitBar parts={parts} className="mb-5" />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ScrollX label="Splits">
          <table className="w-full min-w-[420px] text-[13px]">
            <caption className="sr-only">Splits von {r.name}</caption>
            <thead>
              <tr className="text-left text-[11.5px] text-ink-400">
                <th className="py-1.5 pr-3 font-semibold">Abschnitt</th>
                <th className="py-1.5 pr-3 text-right font-semibold">Zeit</th>
                <th className="py-1.5 pr-3 text-right font-semibold">Tempo</th>
                <th className="py-1.5 text-right font-semibold">zum Bestwert</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-t border-white/[0.05]">
                  <td className="py-2 pr-3">
                    <span className="inline-flex items-center gap-2 text-ink-100">
                      <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: SPLIT_COLOR[row.key] }} />
                      {row.label}
                      {'km' in row && row.km ? <span className="text-ink-500 tabular">{kmShort(row.km)} km</span> : null}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold text-white tabular">{row.time ? fmtDuration(row.time) : '–'}</td>
                  <td className="py-2 pr-3 text-right text-ink-300 tabular">{row.tempo}</td>
                  <td className="py-2 text-right tabular">{row.cmp ? <Cmp {...row.cmp} /> : <span className="text-ink-600">–</span>}</td>
                </tr>
              ))}
              <tr className="border-t border-white/[0.12]">
                <td className="py-2 pr-3 font-semibold text-white">Gesamt</td>
                <td className="py-2 pr-3 text-right font-display text-[18px] font-bold text-white tabular">{fmtDuration(r.total)}</td>
                <td className="py-2 pr-3" />
                <td className="py-2 text-right tabular">{totalCmp ? <Cmp {...totalCmp} /> : null}</td>
              </tr>
            </tbody>
          </table>
        </ScrollX>
        <div className="flex flex-col gap-3">
          {meta && (
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
              <div className="label mb-0.5">Platzierung</div>
              <div className="text-[14px] font-semibold text-white">{meta}</div>
            </div>
          )}
          {race && (
            <a href={hrefFor('karte', race.id)} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 hover:border-white/20">
              <MapPin size={16} className="shrink-0 text-ink-400" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-semibold text-white">{race.name}</span>
                <span className="block truncate text-[12px] text-ink-400">Auf der Karte ansehen</span>
              </span>
            </a>
          )}
          {r.notes && <p className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 text-[13px] leading-relaxed text-ink-200">{r.notes}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={Pencil} onClick={onEdit}>
              Bearbeiten
            </Button>
            <Button size="sm" variant="ghost" icon={Medal} onClick={onShowMedal}>
              Medaille zeigen
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Cmp({ text, best }: { text: string; best: boolean }) {
  if (best)
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink-100">
        <Sparkles size={12} className="text-[#facc15]" /> {text}
      </span>
    );
  return <span className="text-[12px] text-ink-400">{text}</span>;
}

// ---------------------------------------------------------------------------
//  Badges
// ---------------------------------------------------------------------------
function BadgeTile({ b }: { b: BadgeState }) {
  const gid = useId().replace(/:/g, '');
  const tier = TIER[b.def.tier];
  const Icon = b.def.icon;
  return (
    <div className={cx('card flex flex-col items-center gap-2 p-4 text-center', !b.done && 'bg-white/[0.015]')}>
      <div className="relative h-[72px] w-16" style={b.done ? { filter: `drop-shadow(0 8px 18px ${tier.color}40)` } : undefined}>
        <svg viewBox="0 0 64 72" className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={`bg-${gid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={tier.color} />
              <stop offset="100%" stopColor={tier.deep} />
            </linearGradient>
          </defs>
          <path
            d="M32 3 L59 18.5 V53.5 L32 69 L5 53.5 V18.5 Z"
            fill={b.done ? `url(#bg-${gid})` : '#161b24'}
            stroke={b.done ? tier.color : 'rgb(255 255 255 / 0.12)'}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M32 11 L52 22.5 V49.5 L32 61 L12 49.5 V22.5 Z"
            fill={b.done ? 'rgb(0 0 0 / 0.16)' : 'none'}
            stroke={b.done ? 'rgb(255 255 255 / 0.35)' : 'rgb(255 255 255 / 0.06)'}
            strokeWidth="1.2"
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center">
          <Icon size={24} strokeWidth={2.2} style={{ color: b.done ? '#120c02' : '#4b5567' }} />
        </span>
        {!b.done && (
          <span className="absolute -right-1 -bottom-0.5 grid h-6 w-6 place-items-center rounded-full border border-white/10 bg-[#0d1119] text-ink-400">
            <Lock size={12} />
          </span>
        )}
      </div>
      <div className={cx('text-[13.5px] font-semibold', b.done ? 'text-white' : 'text-ink-300')}>{b.def.title}</div>
      <p className="text-[12px] leading-snug text-ink-400">{b.def.text}</p>
      <div className="mt-auto w-full pt-1">
        {b.done ? (
          <div className="text-[11.5px] text-ink-300">
            <span className="font-semibold text-ink-100">{tier.label}</span>
            {b.earnedWith && (
              <>
                {' · '}
                {fmtDate(dateOf(b.earnedWith), 'medium')}
              </>
            )}
          </div>
        ) : b.def.goal > 1 ? (
          <div className="flex items-center gap-2">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={b.def.goal}
              aria-valuenow={b.value}
              aria-label={`${b.value} von ${b.def.goal}`}
            >
              <div className="h-full rounded-full bg-ink-300" style={{ width: `${(b.value / b.def.goal) * 100}%` }} />
            </div>
            <span className="text-[11.5px] font-semibold text-ink-300 tabular">
              {b.value}/{b.def.goal}
            </span>
          </div>
        ) : (
          <div className="text-[11.5px] text-ink-500">Noch offen</div>
        )}
      </div>
    </div>
  );
}
