import { useMemo } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Bike, Dumbbell, Footprints, Moon, Waves } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge, PageHeader, cx } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { useSeasonRaces } from '@/data/raceUtils';
import { CHART_HEX, DISCIPLINE_HEX } from '@/lib/predict';
import { powerZones } from '@/lib/zones';
import { fmtNum, fmtPace, plural } from '@/lib/format';
import { hrefFor } from '@/lib/hooks';
import type { AthleteProfile } from '@/types';
import { Legend, Mock, MockCard, PreviewNotice } from './PreviewKit';

// ---------------------------------------------------------------------------
//  Training – PREVIEW. A non-functional mock-up of a future training plan,
//  filled with sample data derived from the athlete profile.
// ---------------------------------------------------------------------------

type D = 'swim' | 'bike' | 'run' | 'rest';

interface Workout {
  d: D;
  title: string;
  dur: number; // min
  detail: string;
  steps: [number, number][]; // [minutes, intensity as share of threshold]
}

const D_META: Record<D, { label: string; icon: LucideIcon; color: string }> = {
  swim: { label: 'Schwimmen', icon: Waves, color: DISCIPLINE_HEX.swim },
  bike: { label: 'Rad', icon: Bike, color: DISCIPLINE_HEX.bike },
  run: { label: 'Laufen', icon: Footprints, color: DISCIPLINE_HEX.run },
  rest: { label: 'Erholung', icon: Moon, color: '#9aa7c2' },
};

const repeat = (n: number, work: [number, number], rest: [number, number]) => Array.from({ length: n }, () => [work, rest]).flat() as [number, number][];

const SWEET_SPOT: [number, number][] = [[15, 0.55], [5, 0.75], ...repeat(3, [15, 0.9], [5, 0.55]), [10, 0.5]];

function weekPlan(p: AthleteProfile): { day: string; items: Workout[] }[] {
  const w = (x: number) => Math.round(p.ftp * x);
  return [
    { day: 'Mo', items: [{ d: 'rest', title: 'Ruhetag', dur: 20, detail: 'Mobility & Dehnen', steps: [[20, 0.35]] }] },
    {
      day: 'Di',
      items: [
        {
          d: 'swim',
          title: 'CSS-Intervalle',
          dur: 60,
          detail: `10×200\u00a0m @ ${fmtPace(p.css)}/100\u00a0m`,
          steps: [[12, 0.6], ...repeat(10, [3.5, 1], [0.8, 0.45]), [6, 0.55]],
        },
        { d: 'run', title: 'Locker laufen', dur: 45, detail: `${fmtPace(p.runThreshold * 1.25)}\u00a0min/km`, steps: [[45, 0.7]] },
      ],
    },
    { day: 'Mi', items: [{ d: 'bike', title: 'Sweet Spot', dur: 90, detail: `3×15\u00a0min @ ${w(0.9)}\u00a0W`, steps: SWEET_SPOT }] },
    {
      day: 'Do',
      items: [
        { d: 'run', title: 'Schwellenlauf', dur: 60, detail: `3×10\u00a0min @ ${fmtPace(p.runThreshold)}/km`, steps: [[15, 0.7], ...repeat(3, [10, 1], [3, 0.6]), [6, 0.65]] },
        { d: 'swim', title: 'Technik', dur: 45, detail: '2.500\u00a0m mit Pull Buoy', steps: [[45, 0.6]] },
      ],
    },
    { day: 'Fr', items: [{ d: 'swim', title: 'Locker schwimmen', dur: 40, detail: '2.000\u00a0m ruhig', steps: [[40, 0.55]] }] },
    {
      day: 'Sa',
      items: [
        {
          d: 'bike',
          title: 'Lange Ausfahrt',
          dur: 210,
          detail: `Grundlage um ${w(0.68)}\u00a0W`,
          steps: [
            [30, 0.6],
            [150, 0.7],
            [30, 0.62],
          ],
        },
        { d: 'run', title: 'Koppellauf', dur: 20, detail: 'direkt nach dem Rad', steps: [[20, 0.85]] },
      ],
    },
    { day: 'So', items: [{ d: 'run', title: 'Langer Lauf', dur: 100, detail: `locker, ${fmtPace(p.runThreshold * 1.22)}\u00a0min/km`, steps: [[100, 0.72]] }] },
  ];
}

/** zone index (0..5) of an intensity, as in the Coggan power zones */
const zoneOf = (x: number) => (x < 0.56 ? 0 : x < 0.76 ? 1 : x < 0.91 ? 2 : x < 1.06 ? 3 : x < 1.21 ? 4 : 5);

const PHASES = [
  { name: 'Grundlage', weeks: 6, color: '#3d2f63' },
  { name: 'Aufbau', weeks: 5, color: '#5d4497' },
  { name: 'Spitze', weeks: 3, color: '#8b63d6' },
  { name: 'Tapering', weeks: 1, color: '#b58cf5' },
  { name: 'Rennen', weeks: 1, color: '#e2c9ff' },
];
const TOTAL_WEEKS = PHASES.reduce((a, p) => a + p.weeks, 0);

function fmtH(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}:${String(m).padStart(2, '0')} h`;
}

export default function TrainingPage(_props: { param: string | null }) {
  const profile = useApp((s) => s.profile);
  const season = useSeasonRaces();
  const next = useMemo(() => {
    const up = season.filter((s) => s.days >= 0 && s.entry.status !== 'abgesagt');
    return up.find((s) => s.entry.priority === 'A') ?? up[0] ?? null;
  }, [season]);
  const weeksTo = next ? Math.ceil(next.days / 7) : 10;
  const current = Math.min(TOTAL_WEEKS - 1, Math.max(0, TOTAL_WEEKS - weeksTo));

  const plan = useMemo(() => weekPlan(profile), [profile]);
  const zones = useMemo(() => powerZones(profile.ftp), [profile.ftp]);
  const totals = useMemo(() => {
    const t: Record<D, number> = { swim: 0, bike: 0, run: 0, rest: 0 };
    for (const d of plan) for (const w of d.items) t[w.d] += w.dur;
    return t;
  }, [plan]);
  const todayIdx = (new Date().getDay() + 6) % 7;

  return (
    <Page>
      <PageHeader
        eyebrow={
          <>
            <Dumbbell size={15} /> Planen
          </>
        }
        title="Training"
        subtitle="So könnte dein Trainingsplan in TriAtlas einmal aussehen."
        actions={<Badge color="#c084fc">Vorschau</Badge>}
      />

      <PreviewNotice
        title="Trainingsplan – in Planung"
        text="Diese Seite ist eine Vorschau und noch nicht funktionsfähig. Die Einheiten unten sind Beispiele – ihre Zielwerte kommen aber schon aus deinem Profil."
        planned={['Wochenplan passend zu deinem A-Rennen', 'Einheiten mit Zielwerten aus deinen Zonen', 'Phasen von Grundlage bis Tapering', 'Export in deinen Kalender']}
        links={[
          { label: 'Trainingszonen berechnen', href: hrefFor('tools', 'zones') },
          { label: 'Saison planen', href: hrefFor('saison') },
          { label: 'Die Rennwoche', href: hrefFor('wissen', 'rennwoche') },
        ]}
      />

      <Mock className="flex flex-col gap-5">
        {/* periodisation */}
        <MockCard title={`${TOTAL_WEEKS}-Wochen-Plan${next ? ` bis ${next.race.name}` : ''}`} sub={`Woche ${current + 1} von ${TOTAL_WEEKS} · ${phaseOf(current).name}`}>
          <div className="flex h-12 gap-[3px]">
            {PHASES.map((ph) => (
              <div key={ph.name} className="flex flex-col" style={{ flex: ph.weeks }}>
                <div className="flex h-full gap-[3px]">
                  {Array.from({ length: ph.weeks }, (_, i) => {
                    const idx = weekIndex(ph.name) + i;
                    return (
                      <span
                        key={i}
                        className={cx('relative flex-1 rounded-[4px]', idx === current && 'ring-2 ring-white')}
                        style={{ background: ph.color, opacity: idx < current ? 0.55 : 1 }}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 hidden gap-[3px] text-[11.5px] text-ink-300 xl:flex">
            {PHASES.map((ph) => (
              <span key={ph.name} className="truncate" style={{ flex: ph.weeks }}>
                {ph.name}
              </span>
            ))}
          </div>
          <div className="mt-3 xl:hidden">
            <Legend items={PHASES.map((ph) => ({ label: `${ph.name} · ${plural(ph.weeks, 'Woche', 'Wochen')}`, color: ph.color }))} />
          </div>
        </MockCard>

        {/* this week */}
        <MockCard
          title="Diese Woche"
          sub={`Schwimmen ${fmtH(totals.swim)} · Rad ${fmtH(totals.bike)} · Laufen ${fmtH(totals.run)} · gesamt ${fmtH(totals.swim + totals.bike + totals.run)}`}
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
            {plan.map((d, i) => (
              <div
                key={d.day}
                className={cx('flex min-w-0 flex-col gap-2 rounded-2xl border p-2.5', i === todayIdx ? 'border-white/25 bg-white/[0.05]' : 'border-white/[0.06] bg-white/[0.02]')}
              >
                <div className="flex items-center justify-between px-1 text-[12px] font-bold text-ink-300">
                  {d.day}
                  {i === todayIdx && <span className="rounded bg-white px-1.5 text-[10px] text-ink-900 uppercase">Heute</span>}
                </div>
                {d.items.map((w) => {
                  const m = D_META[w.d];
                  return (
                    <div key={w.title} className="rounded-xl border border-white/[0.06] bg-ink-850/80 p-2.5">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: m.color }}>
                        <m.icon size={13} />
                        <span className="text-ink-300">{w.d === 'rest' ? 'Erholung' : fmtH(w.dur)}</span>
                      </div>
                      <div className="mt-1 text-[13px] leading-snug font-semibold text-white">{w.title}</div>
                      <div className="mt-0.5 text-[11.5px] leading-snug text-ink-400">{w.detail}</div>
                      {w.d !== 'rest' && <Profile steps={w.steps} zones={zones} />}
                    </div>
                  );
                })}
              </div>
            ))}
            <WeekTotal totals={totals} />
          </div>
        </MockCard>

        <div className="grid gap-5 lg:grid-cols-2">
          <VolumeChart current={current} />
          <WorkoutDetail ftp={profile.ftp} zones={zones} />
        </div>
      </Mock>
    </Page>
  );
}

function weekIndex(phase: string) {
  let i = 0;
  for (const p of PHASES) {
    if (p.name === phase) return i;
    i += p.weeks;
  }
  return i;
}

function phaseOf(week: number) {
  let i = 0;
  for (const p of PHASES) {
    if (week < i + p.weeks) return p;
    i += p.weeks;
  }
  return PHASES[PHASES.length - 1];
}

/** Weekly sum – fills the eighth grid cell where the week wraps (hidden on the 7-column layout) */
function WeekTotal({ totals }: { totals: Record<D, number> }) {
  const list = (['swim', 'bike', 'run'] as const).map((d) => ({ d, min: totals[d] }));
  const sum = list.reduce((a, x) => a + x.min, 0);
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-dashed border-white/[0.1] p-3 xl:hidden">
      <div className="text-[12px] font-bold text-ink-300">Woche gesamt</div>
      <div className="mt-1 font-display text-[28px] leading-none font-bold text-white tabular">{fmtH(sum)}</div>
      <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full">
        {list.map((x) => (
          <span key={x.d} style={{ flex: x.min, background: CHART_HEX[x.d] }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {list.map((x) => {
          const m = D_META[x.d];
          return (
            <li key={x.d} className="flex items-center gap-1.5 text-[12px] text-ink-300">
              <m.icon size={13} style={{ color: m.color }} />
              <span className="min-w-0 flex-1 truncate">{m.label}</span>
              <span className="text-ink-200 tabular">{fmtH(x.min)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Profile({ steps, zones }: { steps: [number, number][]; zones: { color: string }[] }) {
  const total = steps.reduce((a, s) => a + s[0], 0);
  return (
    <div className="mt-2 flex h-6 items-end gap-px">
      {steps.map(([min, x], i) => (
        <span key={i} className="rounded-t-[2px]" style={{ width: `${(min / total) * 100}%`, height: `${Math.min(100, 18 + x * 70)}%`, background: zones[zoneOf(x)].color }} />
      ))}
    </div>
  );
}

function VolumeChart({ current }: { current: number }) {
  // 12 weeks ending around the current one, 3:1 loading
  const weeks = useMemo(() => {
    const first = Math.max(0, current - 8);
    return Array.from({ length: 12 }, (_, i) => {
      const n = first + i;
      const load = (n + 1) % 4 === 0 ? 0.7 : 1 + n * 0.035;
      return { n, swim: 1.6 * load, bike: 5.2 * load, run: 3.4 * load };
    });
  }, [current]);
  const max = 14;
  const ticks = [0, 5, 10];
  return (
    <MockCard title="Umfang pro Woche" sub="Stunden nach Disziplin, jede 4. Woche Entlastung">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Legend
          items={[
            { label: 'Schwimmen', color: CHART_HEX.swim },
            { label: 'Rad', color: CHART_HEX.bike },
            { label: 'Laufen', color: CHART_HEX.run },
          ]}
        />
        <span className="text-[12px] text-ink-400">Blasse Balken = geplant</span>
      </div>
      <div className="relative mt-4 h-48 pl-8">
        {ticks.map((t) => (
          <div key={t} className="absolute right-0 left-8 border-t border-white/[0.06]" style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="absolute -top-2 -left-8 w-6 text-right text-[11px] text-ink-500 tabular">{t} h</span>
          </div>
        ))}
        <div className="relative flex h-full items-end gap-1.5">
          {weeks.map((w) => (
            <div key={w.n} className="flex h-full flex-1 flex-col justify-end">
              <div className={cx('flex flex-col-reverse gap-[2px]', w.n > current && 'opacity-40')}>
                <span className="rounded-b-[2px]" style={{ height: `${(w.swim / max) * 192}px`, background: CHART_HEX.swim }} />
                <span style={{ height: `${(w.bike / max) * 192}px`, background: CHART_HEX.bike }} />
                <span className="rounded-t-[4px]" style={{ height: `${(w.run / max) * 192}px`, background: CHART_HEX.run }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-1.5 pl-8 text-[11px] text-ink-500 tabular">
        {weeks.map((w) => (
          <span key={w.n} className={cx('flex-1 text-center', w.n === current && 'font-bold text-white')}>
            {w.n + 1}
          </span>
        ))}
      </div>
    </MockCard>
  );
}

function WorkoutDetail({ ftp, zones }: { ftp: number; zones: { id: string; name: string; color: string }[] }) {
  const total = SWEET_SPOT.reduce((a, s) => a + s[0], 0);
  const top = 1.1;
  const used = [...new Set(SWEET_SPOT.map(([, x]) => zoneOf(x)))].sort();
  return (
    <MockCard title="Einheit im Detail" sub={`Sweet Spot · 3×15 min @ ${Math.round(ftp * 0.9)} W (90 % FTP) · ${total} min`}>
      <Legend items={used.map((z) => ({ label: `${zones[z].id} ${zones[z].name}`, color: zones[z].color }))} />
      <div className="relative mt-4 h-48 pl-12">
        {[0.5, 0.75, 1].map((t) => (
          <div key={t} className="absolute right-0 left-12 border-t border-white/[0.06]" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="absolute -top-2 -left-12 w-10 text-right text-[11px] text-ink-500 tabular">{t === 1 ? 'FTP' : `${fmtNum(t * 100)} %`}</span>
          </div>
        ))}
        <div className="relative flex h-full items-end gap-px">
          {SWEET_SPOT.map(([min, x], i) => (
            <span key={i} className="rounded-t-[3px]" style={{ width: `${(min / total) * 100}%`, height: `${(x / top) * 100}%`, background: zones[zoneOf(x)].color }} />
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between pl-12 text-[11px] text-ink-500 tabular">
        <span>0 min</span>
        <span>{total / 2} min</span>
        <span>{total} min</span>
      </div>
    </MockCard>
  );
}
