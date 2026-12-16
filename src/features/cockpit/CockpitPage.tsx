import { Suspense, lazy, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CalendarPlus,
  CalendarRange,
  Compass,
  FlagTriangleRight,
  Heart,
  MapPinned,
  Mountain,
  Quote,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Card, cx } from '@/components/ui/primitives';
import { Countdown, ProgressRing } from '@/components/ui/feedback';
import { Sparkline } from '@/components/charts/ElevationChart';
import { useApp } from '@/store/app';
import { useCourseIndex } from '@/data/courses';
import { FEATURED_IDS, raceDate, totalKm, useRaces, useSeasonRaces } from '@/data/raceUtils';
import { dailyFact, dailyQuote } from '@/data/knowledge';
import { TOOLS } from '@/features/tools/registry';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { countryName, fmtDate, fmtDuration, fmtNum } from '@/lib/format';
import { daysUntil, greeting } from '@/lib/dates';
import { hrefFor, navigate, useNow } from '@/lib/hooks';

const RaceGlobe = lazy(() => import('@/three/RaceGlobe'));

const PREP_WEEKS = 24;

const fade = (i: number) => ({
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, delay: 0.06 * i, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
});

function SectionHead({ title, sub, href, cta }: { title: string; sub?: string; href?: string; cta?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-[26px] leading-none font-extrabold text-white italic uppercase sm:text-[30px]">{title}</h2>
        {sub && <p className="mt-1.5 text-[13.5px] text-ink-400">{sub}</p>}
      </div>
      {href && (
        <a href={href} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-ink-300 hover:text-white">
          {cta ?? 'Alle'} <ArrowRight size={15} />
        </a>
      )}
    </div>
  );
}

export default function CockpitPage(_props: { param: string | null }) {
  const now = useNow(60_000);
  const profile = useApp((s) => s.profile);
  const favorites = useApp((s) => s.favorites);
  const results = useApp((s) => s.results);
  const races = useRaces();
  const season = useSeasonRaces();
  const courseIndex = useCourseIndex();

  const upcoming = useMemo(() => season.filter((s) => s.days >= 0 && s.entry.status !== 'abgesagt'), [season]);
  const next = upcoming.find((s) => s.entry.priority === 'A') ?? upcoming[0] ?? null;
  const seasonIds = useMemo(() => season.map((s) => s.race.id), [season]);
  const featured = useMemo(() => FEATURED_IDS.map((id) => races.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r), [races]);
  const profiles = useMemo(() => new Map((courseIndex ?? []).map((c) => [c.raceId, c.profile])), [courseIndex]);

  const seasonKm = useMemo(() => {
    let swim = 0;
    let bike = 0;
    let run = 0;
    for (const s of upcoming) {
      swim += s.race.swim.km;
      bike += s.race.bike.km;
      run += s.race.run.km;
    }
    return { swim, bike, run, total: swim + bike + run };
  }, [upcoming]);

  const bestLong = useMemo(() => results.filter((r) => r.cat === 'long').sort((a, b) => a.total - b.total)[0], [results]);
  const firstName = profile.name?.split(' ')[0];
  const fact = dailyFact(now);

  const prepWeek = next ? Math.max(0, Math.min(PREP_WEEKS, PREP_WEEKS - Math.ceil(next.days / 7))) : 0;

  return (
    <Page wide>
      {/* ------------------------------------------------------------------ hero */}
      <motion.section {...fade(0)} className="relative overflow-hidden rounded-[32px] border border-white/[0.07] bg-ink-850/70">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_40%,rgb(46_230_255/0.14),transparent_55%),radial-gradient(circle_at_10%_110%,rgb(180_255_57/0.08),transparent_45%)]" />
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative grid items-center gap-2 lg:grid-cols-[1.1fr_1fr]">
          <div className="px-6 pt-7 pb-2 sm:px-9 sm:pt-10 lg:py-12 lg:pl-12">
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink-300">
              <span>
                {greeting(now)}
                {firstName ? `, ${firstName}` : ''}
              </span>
              <span className="text-ink-600">•</span>
              <span>{fmtDate(now, 'long')}</span>
            </div>

            {next ? (
              <>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Badge color={CAT_HEX[next.race.cat]}>{CAT_META[next.race.cat].label}</Badge>
                  <Badge>{next.entry.priority}-Rennen</Badge>
                  {next.race.dateEstimated && !next.entry.dateOverride && <Badge color="#fbbf24">Termin geschätzt</Badge>}
                </div>
                <h1 className="mt-3 font-display text-[44px] leading-[0.9] font-extrabold text-white italic uppercase sm:text-[64px]">{next.race.name}</h1>
                <p className="mt-3 text-[15px] text-ink-300">
                  {fmtDate(next.date, 'long')} · {next.race.city}, {countryName(next.race.country)}
                </p>
                <Countdown date={next.date} className="mt-6" />
                <div className="mt-6 max-w-md">
                  <div className="mb-1.5 flex justify-between text-[12px] font-semibold text-ink-400">
                    <span>Vorbereitung</span>
                    <span className="tabular">
                      {next.days > PREP_WEEKS * 7 ? `startet in ${Math.ceil((next.days - PREP_WEEKS * 7) / 7)} Wochen` : `Woche ${prepWeek} von ${PREP_WEEKS}`}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: 'var(--tri-gradient)' }}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(3, (prepWeek / PREP_WEEKS) * 100)}%` }}
                      transition={{ duration: 1.4, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                </div>
                <div className="mt-7 flex flex-wrap gap-2.5">
                  <Button variant="tri" icon={MapPinned} onClick={() => navigate('karte', next.race.id)}>
                    Strecke ansehen
                  </Button>
                  <Button variant="secondary" icon={FlagTriangleRight} onClick={() => navigate('raceday')}>
                    Race Day planen
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h1 className="mt-5 font-display text-[46px] leading-[0.9] font-extrabold text-white italic uppercase sm:text-[68px]">
                  Dein nächstes
                  <br />
                  <span className="tri-text">Abenteuer</span> wartet.
                </h1>
                <p className="mt-4 max-w-lg text-[15.5px] leading-relaxed text-ink-300">
                  {races.length} Rennen weltweit, 3D-Radstrecken, Zeitprognosen und Rechner – alles an einem Ort. Wähle dein Ziel und plane deine Saison.
                </p>
                <div className="mt-7 flex flex-wrap gap-2.5">
                  <Button variant="tri" icon={Compass} onClick={() => navigate('karte')}>
                    Rennen entdecken
                  </Button>
                  <Button variant="secondary" icon={CalendarPlus} onClick={() => navigate('saison')}>
                    Saison planen
                  </Button>
                </div>
              </>
            )}
          </div>

          <div className="relative mx-auto aspect-square w-full max-w-[560px] lg:max-w-none">
            <Suspense fallback={<div className="absolute inset-[12%] animate-pulse rounded-full bg-[radial-gradient(circle_at_40%_35%,#16406b,#040a15_70%)] opacity-50" />}>
              <RaceGlobe
                className="absolute inset-0"
                races={races}
                seasonIds={seasonIds}
                nextId={next?.race.id ?? null}
                home={profile.home}
                focus={next ? { lat: next.race.lat, lon: next.race.lon } : profile.home ?? undefined}
                onSelect={(id) => navigate('karte', id)}
              />
            </Suspense>
            <div className="pointer-events-none absolute right-6 bottom-6 left-6 flex items-center justify-between text-[11.5px] font-semibold text-ink-400">
              <span className="glass rounded-full px-3 py-1.5">
                <b className="text-white">{races.length}</b> Rennen · <b className="text-white">{seasonIds.length}</b> in deiner Saison
              </span>
              <span className="hidden rounded-full px-3 py-1.5 sm:inline">Ziehen zum Drehen · Pin anklicken</span>
            </div>
          </div>
        </div>
      </motion.section>

      {/* ------------------------------------------------------------------ stats */}
      <motion.section {...fade(1)} className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-400">Geplante Rennen</span>
            <CalendarRange size={17} className="text-bike" />
          </div>
          <div className="mt-2 font-display text-[40px] leading-none font-bold text-white tabular">{upcoming.length}</div>
          <div className="mt-2 flex gap-1.5">
            {(['A', 'B', 'C'] as const).map((p) => (
              <span key={p} className="rounded-md bg-white/[0.06] px-1.5 text-[11.5px] font-bold text-ink-300">
                {p}: {upcoming.filter((u) => u.entry.priority === p).length}
              </span>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-400">Wettkampf-Kilometer</span>
            <Mountain size={17} className="text-swim" />
          </div>
          <div className="mt-2 font-display text-[40px] leading-none font-bold text-white tabular">{fmtNum(seasonKm.total)}</div>
          <div className="mt-3 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
            {seasonKm.total > 0 && (
              <>
                <span style={{ width: `${(seasonKm.swim / seasonKm.total) * 100}%`, background: '#2ee6ff' }} />
                <span style={{ width: `${(seasonKm.bike / seasonKm.total) * 100}%`, background: '#b4ff39' }} />
                <span style={{ width: `${(seasonKm.run / seasonKm.total) * 100}%`, background: '#ff6a3d' }} />
              </>
            )}
          </div>
          <div className="mt-1.5 text-[11.5px] text-ink-400 tabular">
            {fmtNum(seasonKm.swim, 1)} · {fmtNum(seasonKm.bike)} · {fmtNum(seasonKm.run, 1)} km
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-400">Merkliste</span>
            <Heart size={17} className="text-run" />
          </div>
          <div className="mt-2 font-display text-[40px] leading-none font-bold text-white tabular">{favorites.length}</div>
          <a href={hrefFor('karte')} className="mt-2 inline-block text-[12px] font-semibold text-ink-400 hover:text-white">
            {favorites.length ? 'Auf der Karte filtern' : 'Rennen mit ★ merken'}
          </a>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-400">Bestzeit Langdistanz</span>
            <Trophy size={17} className="text-warn" />
          </div>
          <div className="mt-2 font-display text-[40px] leading-none font-bold text-white tabular">{bestLong ? fmtDuration(bestLong.total, { noSeconds: true }) : '–'}</div>
          <a href={hrefFor('erfolge')} className="mt-2 inline-block text-[12px] font-semibold text-ink-400 hover:text-white">
            {results.length} Ergebnisse
          </a>
        </Card>
      </motion.section>

      {/* ------------------------------------------------------------------ season strip */}
      <motion.section {...fade(2)} className="mt-12">
        <SectionHead title="Deine Saison" sub="Die nächsten Rennen im Überblick" href={hrefFor('saison')} cta="Saison öffnen" />
        {upcoming.length ? (
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 xl:grid-cols-4">
            {upcoming.slice(0, 8).map((s) => {
              const color = CAT_HEX[s.race.cat];
              return (
                <a
                  key={s.race.id}
                  href={hrefFor('karte', s.race.id)}
                  className="card card-hover relative w-[260px] shrink-0 snap-start overflow-hidden p-4 lg:w-auto"
                >
                  <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold tracking-wide text-ink-400 uppercase">
                        {fmtDate(s.date, 'medium')} · {CAT_META[s.race.cat].short}
                      </div>
                      <div className="mt-1 truncate text-[16px] font-bold text-white">{s.race.name}</div>
                      <div className="truncate text-[12.5px] text-ink-400">{s.race.city}</div>
                    </div>
                    <ProgressRing value={Math.max(0.04, 1 - s.days / 365)} size={48} stroke={4} color={color}>
                      <span className="font-display text-[15px] font-bold text-white">{s.entry.priority}</span>
                    </ProgressRing>
                  </div>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="font-display text-[28px] leading-none font-bold text-white tabular">{s.days}</span>
                    <span className="text-[12px] font-semibold text-ink-400">Tage</span>
                    {s.entry.goalTime ? <span className="ml-auto text-[12px] text-ink-300">Ziel {fmtDuration(s.entry.goalTime, { noSeconds: true })}</span> : null}
                  </div>
                </a>
              );
            })}
          </div>
        ) : (
          <Card className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-bike/10 text-bike">
              <CalendarPlus size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-bold text-white">Noch keine Rennen in deiner Saison</div>
              <p className="text-[13.5px] text-ink-400">Öffne ein Rennen auf der Karte und tippe auf „Zur Saison“ – Countdown, Zeitachse und Race-Day-Plan folgen automatisch.</p>
            </div>
            <Button variant="outline" icon={MapPinned} onClick={() => navigate('karte')}>
              Zur Rennkarte
            </Button>
          </Card>
        )}
      </motion.section>

      {/* ------------------------------------------------------------------ featured */}
      <motion.section {...fade(3)} className="mt-12">
        <SectionHead title="Traumrennen" sub="Legendäre Strecken – viele davon mit 3D-Radstrecke und Flyover" href={hrefFor('karte')} cta="Alle Rennen" />
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
          {featured.map((r) => {
            const color = CAT_HEX[r.cat];
            const prof = profiles.get(r.id);
            const d = raceDate(r);
            return (
              <a
                key={r.id}
                href={hrefFor('karte', r.id)}
                className="group card relative flex w-[290px] shrink-0 snap-start flex-col overflow-hidden p-5 transition-transform duration-500 hover:-translate-y-1"
              >
                <div className="pointer-events-none absolute -top-20 -right-20 h-44 w-44 rounded-full opacity-25 blur-3xl transition-opacity group-hover:opacity-45" style={{ background: color }} />
                <div className="relative flex items-center justify-between">
                  <Badge color={color}>{CAT_META[r.cat].label}</Badge>
                  {r.courseId && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-300">
                      <Mountain size={13} /> 3D
                    </span>
                  )}
                </div>
                <div className="relative mt-4 font-display text-[26px] leading-[0.95] font-extrabold text-white italic uppercase">{r.name}</div>
                <div className="relative mt-1.5 truncate text-[13px] text-ink-400">
                  {r.city}, {countryName(r.country)} · {fmtDate(d, 'medium')}
                </div>
                <div className="relative mt-auto pt-4">{prof ? <Sparkline profile={prof} color={color} height={40} /> : <div className="tri-bar mt-6 w-full opacity-30" />}</div>
                <div className="relative mt-3 grid grid-cols-3 gap-2 text-[12px]">
                  <div>
                    <div className="text-ink-500">Rad</div>
                    <div className="font-bold text-ink-100 tabular">{fmtNum(r.bike.km)} km</div>
                  </div>
                  <div>
                    <div className="text-ink-500">Höhe</div>
                    <div className="font-bold text-ink-100 tabular">{fmtNum(r.bike.elev)} m</div>
                  </div>
                  <div>
                    <div className="text-ink-500">Gesamt</div>
                    <div className="font-bold text-ink-100 tabular">{fmtNum(totalKm(r), 1)} km</div>
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      </motion.section>

      {/* ------------------------------------------------------------------ tools + daily */}
      <motion.section {...fade(4)} className="mt-12 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div>
          <SectionHead title="Schnellrechner" href={hrefFor('tools')} cta="Alle Rechner" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {TOOLS.slice(0, 6).map((t) => {
              const Icon = t.icon;
              return (
                <a key={t.id} href={hrefFor('tools', t.id)} className="card card-hover group p-4">
                  <span
                    className="grid h-10 w-10 place-items-center rounded-xl transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6"
                    style={{ color: t.color, background: `color-mix(in oklab, ${t.color} 12%, transparent)` }}
                  >
                    <Icon size={19} />
                  </span>
                  <div className="mt-3 text-[14.5px] font-bold text-white">{t.label}</div>
                  <div className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink-400">{t.desc}</div>
                </a>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <SectionHead title="Heute" />
          <Card className="relative overflow-hidden p-6">
            <Quote size={56} className="absolute -top-2 -right-2 text-white/[0.05]" />
            <div className="text-[11.5px] font-bold tracking-[0.12em] text-ink-400 uppercase">Motivation</div>
            <p className="mt-3 font-display text-[24px] leading-tight font-bold text-white italic">„{dailyQuote(now)}“</p>
          </Card>
          <Card className="p-6">
            <div className="flex items-center gap-2 text-[11.5px] font-bold tracking-[0.12em] text-ink-400 uppercase">
              <Sparkles size={14} className="text-warn" /> Wusstest du? · {fact.year}
            </div>
            <p className="mt-2.5 text-[14.5px] leading-relaxed text-ink-200">{fact.text}</p>
            <a href={hrefFor('wissen')} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-swim hover:underline">
              Mehr im Wissensbereich <ArrowRight size={14} />
            </a>
          </Card>
        </div>
      </motion.section>

      {/* ------------------------------------------------------------------ previews */}
      <motion.section {...fade(5)} className="mt-12 grid gap-3 md:grid-cols-2">
        {[
          { id: 'training' as const, title: 'Trainingsplan', text: 'Wochenplanung mit Belastungssteuerung – als Vorschau zum Ausprobieren der Oberfläche.', color: '#c084fc' },
          { id: 'analyse' as const, title: 'Leistungsanalyse', text: 'Fitness-Verlauf, Zonen und Bestwerte – Demo-Ansicht mit Beispieldaten.', color: '#2ee6ff' },
        ].map((p) => (
          <a key={p.id} href={hrefFor(p.id)} className="card card-hover group relative overflow-hidden p-6">
            <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-60 [mask-image:linear-gradient(90deg,transparent,#000)]">
              <svg viewBox="0 0 200 100" className="h-full w-full" preserveAspectRatio="none" aria-hidden>
                {Array.from({ length: 14 }).map((_, i) => {
                  const h = 20 + ((i * 37) % 60);
                  return <rect key={i} x={i * 14 + 4} y={100 - h} width={9} height={h} rx={2} fill={p.color} opacity={0.12 + (i % 4) * 0.06} />;
                })}
              </svg>
            </div>
            <Badge>Vorschau</Badge>
            <div className="mt-3 font-display text-[26px] font-extrabold text-white italic uppercase">{p.title}</div>
            <p className="mt-1 max-w-xs text-[13.5px] text-ink-400">{p.text}</p>
            <span className={cx('mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold')} style={{ color: p.color }}>
              Ansehen <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
            </span>
          </a>
        ))}
      </motion.section>

      <p className="mt-10 text-center text-[12px] text-ink-500">
        Termine sind aus früheren Austragungen geschätzt ({fmtNum(races.filter((r) => r.dateEstimated).length)} von {races.length}) – vor der Anmeldung bitte beim Veranstalter prüfen. Nächstes geschätztes Rennen in{' '}
        {fmtNum(Math.min(...races.map((r) => daysUntil(raceDate(r)))))} Tagen.
      </p>
    </Page>
  );
}
