import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Box, CalendarClock, ClipboardCheck, Download, FlagTriangleRight, Gauge, MapPin, Mountain, Thermometer, Utensils, Waves, Wind } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge, Button, EmptyState, PageHeader, cx } from '@/components/ui/primitives';
import { Countdown, ProgressRing } from '@/components/ui/feedback';
import { Segmented } from '@/components/ui/inputs';
import { useApp, type ChecklistTemplate } from '@/store/app';
import { exportFile, useUi } from '@/store/ui';
import { useCourse } from '@/data/courses';
import { WIND_LABEL, getRace, raceDate, useRaces, useSeasonRaces } from '@/data/raceUtils';
import { usePrediction } from '@/lib/usePrediction';
import { buildPlan } from '@/lib/nutrition';
import { CAT_HEX, CAT_META, DISCIPLINE_HEX, wetsuitLikely } from '@/lib/predict';
import { countryName, fmtClock, fmtDate, fmtDuration, fmtNum, fmtPace, parseClock } from '@/lib/format';
import { navigate } from '@/lib/hooks';
import { FuelTimeline, ITEM_META } from '@/features/tools/NutritionTool';
import { RaceWeek, Schedule, buildSchedule } from './Schedule';
import { Pacing } from './Pacing';
import { Checklist, useChecklistRows } from './Checklist';

type Tab = 'ablauf' | 'pacing' | 'verpflegung' | 'checkliste';

const TPL_FOR: Record<string, ChecklistTemplate> = { sprint: 'sprint', olympic: 'olympic', middle: 'middle', long: 'long', extreme: 'long' };

export default function RaceDayPage(_props: { param: string | null }) {
  const raceDay = useApp((s) => s.raceDay);
  const setRaceDay = useApp((s) => s.setRaceDay);
  const setTpl = useApp((s) => s.setChecklistTemplate);
  const favorites = useApp((s) => s.favorites);
  const profile = useApp((s) => s.profile);
  const nutrition = useApp((s) => s.nutrition);
  const season = useSeasonRaces();
  const races = useRaces();
  const [tab, setTab] = useState<Tab>('ablauf');
  const { done, total } = useChecklistRows();

  // default: explicitly chosen race, else the next A race, else the next season race
  const upcoming = season.filter((s) => s.days >= 0);
  const fallback = upcoming.find((s) => s.entry.priority === 'A') ?? upcoming[0];
  const raceId = raceDay.raceId ?? fallback?.race.id ?? null;
  const race = getRace(raceId, undefined) ?? null;
  const seasonEntry = season.find((s) => s.race.id === raceId);
  const date = seasonEntry?.date ?? (race ? raceDate(race) : null);
  const { data: course } = useCourse(race?.courseId);
  const pred = usePrediction(race, course);
  const start = parseClock(raceDay.startTime);

  useEffect(() => {
    if (race) setTpl(TPL_FOR[race.cat]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [race?.id]);

  const plan = useMemo(() => (pred ? buildPlan({ bikeSec: pred.bike, runSec: pred.run, ...nutrition }) : null), [pred, nutrition]);

  const pickOptions = useMemo(() => {
    const seasonIds = new Set(season.map((s) => s.race.id));
    const fav = favorites
      .filter((id) => !seasonIds.has(id))
      .map((id) => races.find((r) => r.id === id))
      .filter((r): r is NonNullable<typeof r> => !!r);
    const rest = races.filter((r) => !seasonIds.has(r.id) && !favorites.includes(r.id)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return { season: season.map((s) => s.race), fav, rest };
  }, [season, favorites, races]);

  const exportPlan = () => {
    if (!race || !pred || !date || !plan) return;
    const lines: string[] = [];
    lines.push(`# Race Day: ${race.name}`, `${fmtDate(date, 'long')} · Start ${raceDay.startTime} Uhr · ${race.city}, ${countryName(race.country)}`, '');
    lines.push('## Ablauf');
    for (const s of buildSchedule(start, race.cat, pred)) lines.push(`- ${fmtClock(s.at)}  ${s.title}: ${s.text}`);
    lines.push('', '## Pacing');
    lines.push(`- Schwimmen: ${fmtPace(pred.swimPace)} /100 m → ${fmtDuration(pred.swim)}`);
    lines.push(`- Rad: ${Math.round(pred.bikePower)} W (${fmtNum(pred.bikeSpeed, 1)} km/h) → ${fmtDuration(pred.bike)}`);
    lines.push(`- Laufen: ${fmtPace(pred.runPace)} /km → ${fmtDuration(pred.run)}`);
    lines.push(`- Gesamt: ${fmtDuration(pred.total)} (Ziel ca. ${fmtClock(start + pred.total)} Uhr)`);
    lines.push('', '## Verpflegung');
    const bikeStart = start + pred.swim + pred.t1;
    for (const e of plan.events) lines.push(`- ${fmtClock(bikeStart + e.at + (e.leg === 'run' ? pred.t2 : 0))}  ${e.label}${e.carbs ? ` (${e.carbs} g KH)` : ''}`);
    lines.push(
      '',
      `Gesamt: ${fmtNum(plan.totalCarbs)} g Kohlenhydrate · ${fmtNum(plan.totalFluid / 1000, 1)} l Flüssigkeit`,
      '',
      'Erstellt mit TriAtlas – regelbasierte Prognose, ohne Gewähr.',
    );
    exportFile({
      title: 'Race-Day-Plan',
      filename: `raceday-${race.id}.md`,
      mime: 'text/markdown',
      content: lines.join('\n'),
      hint: 'Zum Ausdrucken, für die Notizen-App oder zum Teilen mit deiner Crew.',
    });
  };

  const header = (
    <PageHeader
      eyebrow={
        <>
          <FlagTriangleRight size={15} /> Renntag
        </>
      }
      title="Race Day"
      subtitle="Dein Renntag auf einen Blick: Zeitplan, Pacing, Verpflegung und Packliste – berechnet aus deinem Profil."
      actions={
        race && pred ? (
          <Button variant="outline" icon={Download} onClick={exportPlan}>
            Plan exportieren
          </Button>
        ) : undefined
      }
    />
  );

  const picker = (
    <select
      className="field max-w-full font-semibold sm:w-[320px]"
      value={raceId ?? ''}
      onChange={(e) => setRaceDay({ raceId: e.target.value || null })}
      aria-label="Rennen auswählen"
    >
      {!raceId && <option value="">Rennen wählen …</option>}
      {pickOptions.season.length > 0 && (
        <optgroup label="Deine Saison">
          {pickOptions.season.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </optgroup>
      )}
      {pickOptions.fav.length > 0 && (
        <optgroup label="Merkliste">
          {pickOptions.fav.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Alle Rennen">
        {pickOptions.rest.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </optgroup>
    </select>
  );

  if (!race || !pred || !date) {
    return (
      <Page wide>
        {header}
        <div className="card">
          <EmptyState
            level={2}
            icon={FlagTriangleRight}
            title="Welches Rennen steht an?"
            text="Wähle ein Rennen – Zeitplan, Pacing, Verpflegung und Checkliste werden automatisch erstellt."
            action={<div className="flex flex-col items-center gap-3">{picker}</div>}
          />
        </div>
      </Page>
    );
  }

  const color = CAT_HEX[race.cat];
  const ws = wetsuitLikely(race.swim.temp);
  const startHour = Math.floor(start / 3600);
  const tabs: { value: Tab; label: React.ReactNode }[] = [
    {
      value: 'ablauf',
      label: (
        <>
          <CalendarClock size={15} /> <span className="max-sm:hidden">Ablauf</span>
        </>
      ),
    },
    {
      value: 'pacing',
      label: (
        <>
          <Gauge size={15} /> <span className="max-sm:hidden">Pacing</span>
        </>
      ),
    },
    {
      value: 'verpflegung',
      label: (
        <>
          <Utensils size={15} /> <span className="max-sm:hidden">Verpflegung</span>
        </>
      ),
    },
    {
      value: 'checkliste',
      label: (
        <>
          <ClipboardCheck size={15} /> <span className="max-sm:hidden">Checkliste</span>{' '}
          <span className="text-[11px] opacity-70 tabular">
            {done}/{total}
          </span>
        </>
      ),
    },
  ];

  return (
    <Page wide>
      {header}

      {/* hero */}
      <section className="card relative mb-5 overflow-hidden p-5 sm:p-7">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-20 h-[420px] w-[420px] rounded-full opacity-30 blur-3xl"
          style={{ background: `radial-gradient(circle, ${color}, transparent 65%)` }}
        />
        <div className="relative grid gap-6 xl:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {picker}
              <label className="flex items-center gap-2 text-[13px] text-ink-400">
                Start
                <input
                  type="time"
                  className="field w-[150px] tabular"
                  value={raceDay.startTime}
                  onChange={(e) => e.target.value && setRaceDay({ startTime: e.target.value })}
                  aria-label="Startzeit"
                />
              </label>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Badge color={color}>{CAT_META[race.cat].label}</Badge>
              {seasonEntry && <Badge color="#ffffff">{seasonEntry.entry.priority}-Rennen</Badge>}
              {race.dateEstimated && !seasonEntry?.entry.dateOverride && <Badge color="#fbbf24">Datum geschätzt</Badge>}
            </div>
            <h2 className="mt-2 font-display text-[38px] leading-[0.95] font-extrabold text-white italic uppercase sm:text-[54px]">{race.name}</h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-300">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock size={14} /> {fmtDate(date, 'long')}, {raceDay.startTime} Uhr
              </span>
              <a href={`#rennen-${race.id}`} className="inline-flex items-center gap-1.5 hover:text-white">
                <MapPin size={14} /> {race.city}, {countryName(race.country)}
              </a>
            </p>
            <Countdown date={date} startHour={startHour} className="mt-6" />
          </div>
          <div className="grid grid-cols-2 gap-2 self-end sm:grid-cols-4 xl:w-[420px] xl:grid-cols-2">
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-400">
                <Waves size={13} style={{ color: DISCIPLINE_HEX.swim }} /> Wasser
              </div>
              <div className="mt-1 font-display text-[24px] font-bold text-white tabular">{fmtNum(race.swim.temp)} °C</div>
              <div className="text-[11.5px] text-ink-400">Neo: {ws}</div>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-400">
                <Thermometer size={13} className="text-run" /> Luft
              </div>
              <div className="mt-1 font-display text-[24px] font-bold text-white tabular">{fmtNum(race.climate.air)} °C</div>
              <div className="flex items-center gap-1 text-[11.5px] text-ink-400">
                <Wind size={11} /> Wind {WIND_LABEL[race.climate.wind]}
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-400">
                <FlagTriangleRight size={13} /> Zieleinlauf
              </div>
              <div className="mt-1 font-display text-[24px] font-bold text-white tabular">{fmtClock(start + pred.total)}</div>
              <div className="text-[11.5px] text-ink-400">nach {fmtDuration(pred.total, { noSeconds: true })} h</div>
            </div>
            <button
              type="button"
              onClick={() => setTab('checkliste')}
              className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5 text-left transition hover:border-white/15"
            >
              <ProgressRing value={total ? done / total : 0} size={46} stroke={5} gradient>
                <span className="text-[11px] font-bold text-white tabular">{total ? Math.round((done / total) * 100) : 0}%</span>
              </ProgressRing>
              <div>
                <div className="text-[11.5px] font-semibold text-ink-400">Packliste</div>
                <div className="text-[14px] font-bold text-white tabular">
                  {done}/{total}
                </div>
              </div>
            </button>
          </div>
        </div>
      </section>

      <div className="sticky top-0 z-20 -mx-4 mb-5 bg-[linear-gradient(180deg,var(--color-ink-950)_70%,transparent)] px-4 pt-2 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <Segmented<Tab> full value={tab} onChange={setTab} options={tabs} />
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
          {tab === 'ablauf' && (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <section className="card p-5 sm:p-6">
                <h3 className="mb-3 text-[15px] font-bold text-white">Renntag-Zeitplan</h3>
                <Schedule start={start} cat={race.cat} pred={pred} />
              </section>
              <div className="flex flex-col gap-4">
                <section className="card p-5 sm:p-6">
                  <h3 className="mb-1 text-[15px] font-bold text-white">Rennwoche</h3>
                  <p className="mb-4 text-[12.5px] text-ink-400">Die letzten sieben Tage vor dem Start</p>
                  <div className="[&>div]:xl:grid-cols-2">
                    <RaceWeek date={date} />
                  </div>
                </section>
                <section className="card p-5 sm:p-6">
                  <h3 className="mb-3 flex items-center gap-2 text-[15px] font-bold text-white">
                    <Mountain size={16} className="text-ink-300" /> Strecke
                  </h3>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {(
                      [
                        ['swim', `${fmtNum(race.swim.km, race.swim.km < 2 ? 2 : 1)} km`, race.swim.water],
                        ['bike', `${fmtNum(race.bike.km)} km`, `${fmtNum(race.bike.elev)} Hm`],
                        ['run', `${fmtNum(race.run.km, 1)} km`, `${fmtNum(race.run.elev)} Hm`],
                      ] as const
                    ).map(([d, a, b]) => (
                      <div key={d} className="rounded-xl bg-white/[0.035] px-2 py-3">
                        <div className="mx-auto mb-1 h-1 w-8 rounded-full" style={{ background: DISCIPLINE_HEX[d] }} />
                        <div className="text-[16px] font-bold text-white tabular">{a}</div>
                        <div className="truncate text-[11.5px] text-ink-400">{b}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 -ml-2 flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" icon={MapPin} onClick={() => navigate('karte', race.id)}>
                      Auf der Karte ansehen
                    </Button>
                    {race.courseId && (
                      <Button size="sm" variant="ghost" icon={Box} onClick={() => useUi.getState().openTerrain(race.courseId!)}>
                        Radstrecke in 3D
                      </Button>
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {tab === 'pacing' && <Pacing race={race} pred={pred} course={course} profile={profile} />}

          {tab === 'verpflegung' && plan && (
            <div className="flex flex-col gap-4">
              <section className="card p-5 sm:p-6">
                <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-bold text-white">Verpflegungsplan</h3>
                    <p className="text-[12.5px] text-ink-400">
                      {nutrition.carbsPerHour} g KH/h · {fmtNum(nutrition.fluidPerHour)} ml/h · {fmtNum(nutrition.sodiumPerLiter)} mg Natrium/l
                    </p>
                  </div>
                  <Button size="xs" variant="outline" icon={Utensils} onClick={() => navigate('tools', 'nutrition')}>
                    Werte anpassen
                  </Button>
                </div>
                <div className="pt-10">
                  <FuelTimeline events={plan.events} bikeSec={pred.bike} runSec={pred.run} />
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ['Kohlenhydrate', `${fmtNum(plan.totalCarbs)} g`],
                    ['Flüssigkeit', `${fmtNum(plan.totalFluid / 1000, 1)} l`],
                    ['Gels', `${plan.gels}`],
                    ['Flaschen', `${plan.bottles}`],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-white/[0.035] px-3.5 py-2.5">
                      <div className="text-[11.5px] text-ink-400">{k}</div>
                      <div className="text-[18px] font-bold text-white tabular">{v}</div>
                    </div>
                  ))}
                </div>
              </section>
              <section className="card p-5 sm:p-6">
                <h3 className="mb-3 text-[15px] font-bold text-white">Mit Uhrzeit</h3>
                <ol className="gap-x-8 sm:columns-2 [&>li]:break-inside-avoid">
                  {plan.events.map((e, i) => {
                    const M = ITEM_META[e.item];
                    const Icon = M.icon;
                    const at = start + pred.swim + pred.t1 + e.at + (e.leg === 'run' ? pred.t2 : 0);
                    return (
                      <li key={i} className="flex items-center gap-3 border-b border-white/[0.05] py-2">
                        <span className="w-12 shrink-0 font-semibold text-white tabular">{fmtClock(at)}</span>
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full" style={{ background: M.color }}>
                          <Icon size={12} strokeWidth={2.6} className="text-ink-900" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-200">{e.label}</span>
                        <span className={cx('text-[12px] tabular', e.leg === 'bike' ? 'text-bike' : 'text-run')}>{e.leg === 'bike' ? 'Rad' : 'Lauf'}</span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>
          )}

          {tab === 'checkliste' && <Checklist />}
        </motion.div>
      </AnimatePresence>
    </Page>
  );
}
