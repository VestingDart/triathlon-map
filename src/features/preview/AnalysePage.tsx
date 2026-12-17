import { useMemo } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BatteryCharging,
  Bike,
  CalendarDays,
  ChartNoAxesCombined,
  Clock,
  Flame,
  Footprints,
  Gauge,
  Scale,
  Sparkles,
  TrendingUp,
  TriangleAlert,
  Trophy,
  Waves,
} from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge, PageHeader, cx } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { CHART_HEX, DISCIPLINE_HEX } from '@/lib/predict';
import { powerZones } from '@/lib/zones';
import { MONTHS_SHORT, WEEKDAYS_SHORT, clamp, fmtDate, fmtDuration, fmtNum, fmtPace, plural } from '@/lib/format';
import { rng } from '@/lib/misc';
import { hrefFor, useElementSize } from '@/lib/hooks';
import type { AthleteProfile } from '@/types';
import { Legend, Mock, MockCard, PreviewNotice, SampleBadge } from './PreviewKit';

// ---------------------------------------------------------------------------
//  Analyse – PREVIEW. A non-functional mock-up of a future training analysis.
//  Every number below is generated sample data (fixed seed, scaled to the
//  athlete profile) – nothing is imported, measured or evaluated.
// ---------------------------------------------------------------------------

type Sport = 'swim' | 'bike' | 'run';

interface Session {
  sport: Sport;
  title: string;
  min: number;
  ifac: number;
  tss: number;
  km: number;
}

interface Day {
  date: Date;
  sessions: Session[];
  min: number;
  tss: number;
  ctl: number;
  atl: number;
  tsb: number;
}

// validated categorical slots (dark surface) – colour follows the series
const C_FIT = '#338ced';
const C_FAT = '#e76624';
const C_FORM = '#00a888';
const SURFACE = '#0c1018';

const SPORT: Record<Sport, { label: string; icon: LucideIcon; color: string; chart: string }> = {
  swim: { label: 'Schwimmen', icon: Waves, color: DISCIPLINE_HEX.swim, chart: CHART_HEX.swim },
  bike: { label: 'Rad', icon: Bike, color: DISCIPLINE_HEX.bike, chart: CHART_HEX.bike },
  run: { label: 'Laufen', icon: Footprints, color: DISCIPLINE_HEX.run, chart: CHART_HEX.run },
};

const WEEKS = 24;

/** weekly template, Monday first: [sport, title, minutes, intensity factor] */
const TEMPLATE: [Sport, string, number, number][][] = [
  [],
  [
    ['swim', 'CSS-Intervalle', 60, 0.84],
    ['run', 'Locker laufen', 45, 0.78],
  ],
  [['bike', 'Sweet Spot', 90, 0.83]],
  [
    ['run', 'Schwellenlauf', 60, 0.88],
    ['swim', 'Technik', 45, 0.7],
  ],
  [['swim', 'Locker schwimmen', 40, 0.68]],
  [
    ['bike', 'Lange Ausfahrt', 210, 0.7],
    ['run', 'Koppellauf', 20, 0.85],
  ],
  [['run', 'Langer Lauf', 100, 0.8]],
];

function sampleHistory(p: AthleteProfile, today: Date): Day[] {
  const r = rng(2026);
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dow = (end.getDay() + 6) % 7;
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - dow - (WEEKS - 1) * 7);
  const days: Day[] = [];
  let ctl = 50;
  let atl = 52;
  for (let i = 0; ; i++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (date > end) break;
    const week = Math.floor(i / 7);
    const deload = (week + 1) % 4 === 0;
    const load = deload ? 0.62 : 0.72 + week * 0.02;
    const plan = [...TEMPLATE[i % 7]];
    if (i % 7 === 0 && r() < 0.25) plan.push(['swim', 'Regeneration', 30, 0.62]);
    const sessions: Session[] = [];
    for (const [sport, title, base, baseIf] of plan) {
      if (r() < 0.06) continue; // skipped – life happens
      const min = Math.max(15, Math.round((base * (base > 45 ? load : 1) * (0.88 + r() * 0.24)) / 5) * 5);
      const ifac = baseIf * (0.97 + r() * 0.06) * (deload ? 0.96 : 1);
      const tss = (min / 60) * ifac * ifac * 100;
      let km: number;
      if (sport === 'swim') km = ((min * 60) / (p.css * (1 + (0.95 - ifac) * 0.6)) / 10) * 0.86;
      else if (sport === 'bike') km = (min / 60) * (25 + (ifac - 0.65) * 40);
      else km = (min * 60) / (p.runThreshold / ifac);
      sessions.push({ sport, title, min, ifac, tss, km });
    }
    const tss = sessions.reduce((a, s) => a + s.tss, 0);
    const tsb = ctl - atl; // form of the morning = yesterday's fitness − fatigue
    ctl += (tss - ctl) / 42;
    atl += (tss - atl) / 7;
    days.push({ date, sessions, min: sessions.reduce((a, s) => a + s.min, 0), tss, ctl, atl, tsb });
  }
  return days;
}

function fmtH(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m === 60 ? `${h + 1}:00 h` : `${h}:${String(m).padStart(2, '0')} h`;
}

const signed = (v: number) => (Math.round(v) > 0 ? `+${Math.round(v)}` : Math.round(v) < 0 ? `−${Math.abs(Math.round(v))}` : '0');

const delta = (v: number) => (Math.round(v) === 0 ? '±0' : signed(v));

function formState(tsb: number): { label: string; icon: LucideIcon; text: string } {
  if (tsb > 5) return { label: 'Frisch', icon: Sparkles, text: 'bereit fürs Rennen' };
  if (tsb > -10) return { label: 'Ausgeglichen', icon: Scale, text: 'im Gleichgewicht' };
  if (tsb > -30) return { label: 'Produktiv', icon: TrendingUp, text: 'typisch im Aufbau' };
  return { label: 'Überlastet', icon: TriangleAlert, text: 'Erholung einplanen' };
}

export default function AnalysePage(_props: { param: string | null }) {
  const profile = useApp((s) => s.profile);
  const days = useMemo(() => sampleHistory(profile, new Date()), [profile]);
  const shown = useMemo(() => days.slice(-112), [days]);

  return (
    <Page>
      <PageHeader
        eyebrow={
          <>
            <ChartNoAxesCombined size={15} /> Auswerten
          </>
        }
        title="Analyse"
        subtitle="So könnte die Auswertung deines Trainings in TriAtlas einmal aussehen."
        actions={<Badge color="#c084fc">Vorschau</Badge>}
      />

      <PreviewNotice
        title="Trainingsanalyse – in Planung"
        text="Diese Seite ist eine Vorschau und noch nicht funktionsfähig. Alle Kurven und Werte unten sind Beispieldaten – es werden keine Trainingsdaten importiert oder ausgewertet."
        planned={[
          'Import von FIT-, GPX- und TCX-Dateien – lokal im Browser',
          'Fitness, Ermüdung und Form über die ganze Saison',
          'Leistungskurve und persönliche Bestwerte',
          'Zeit in Zonen für Schwimmen, Rad und Laufen',
        ]}
        links={[
          { label: 'Was sind CTL, ATL & TSB?', href: hrefFor('wissen', 'ctl-atl-tsb') },
          { label: 'Trainingszonen berechnen', href: hrefFor('tools', 'zones') },
          { label: 'Deine Erfolge', href: hrefFor('erfolge') },
        ]}
      />

      <Mock className="flex flex-col gap-5">
        <KpiRow days={days} />
        <div className="grid gap-5 lg:grid-cols-12">
          <MockCard className="lg:col-span-8" title="Fitness, Ermüdung & Form" sub="Belastungsmodell aus der täglichen Trainingsbelastung (TSS) · letzte 16 Wochen">
            <FitnessChart days={shown} />
          </MockCard>
          <MixCard days={days} className="lg:col-span-4" />
          <PowerCurve profile={profile} className="lg:col-span-7" />
          <ZonesCard days={days} ftp={profile.ftp} className="lg:col-span-5" />
          <HeatmapCard days={days} className="lg:col-span-7" />
          <RecordsCard profile={profile} className="lg:col-span-5" />
          <RecentCard days={days} profile={profile} className="lg:col-span-12" />
        </div>
      </Mock>
    </Page>
  );
}

// ---------------------------------------------------------------------------
//  KPI tiles
// ---------------------------------------------------------------------------

function KpiRow({ days }: { days: Day[] }) {
  const n = days.length;
  const now = days[n - 1];
  const prev = days[n - 8];
  const last6w = days.slice(-42);
  const state = formState(now.tsb);
  // hours per week (Mon–Sun), current week last
  const weeks: number[] = [];
  for (let i = 0; i < n; i += 7) weeks.push(days.slice(i, i + 7).reduce((a, d) => a + d.min, 0));
  const thisWeek = weeks[weeks.length - 1];
  const avg4 = weeks.slice(-5, -1).reduce((a, b) => a + b, 0) / 4;
  const series = (k: 'ctl' | 'atl' | 'tsb') => last6w.map((d) => d[k]);

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-bold tracking-wide text-ink-300 uppercase">Stand heute</h2>
        <SampleBadge />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Activity} label="Fitness (CTL)" value={fmtNum(now.ctl)} note={`${delta(now.ctl - prev.ctl)} in 7 Tagen`} spark={series('ctl')} color={C_FIT} />
        <Kpi icon={BatteryCharging} label="Ermüdung (ATL)" value={fmtNum(now.atl)} note={`${delta(now.atl - prev.atl)} in 7 Tagen`} spark={series('atl')} color={C_FAT} />
        <Kpi
          icon={Gauge}
          label="Form (TSB)"
          value={signed(now.tsb)}
          note={
            <span className="inline-flex items-center gap-1">
              <state.icon size={13} className="shrink-0 text-ink-200" />
              <span className="font-semibold text-ink-200">{state.label}</span>
              <span className="hidden truncate sm:inline">· {state.text}</span>
            </span>
          }
          spark={series('tsb')}
          color={C_FORM}
          zero
        />
        <Kpi icon={Clock} label="Diese Woche" value={fmtH(thisWeek)} note={`Ø 4 Wochen: ${fmtH(avg4)}`} bars={weeks.slice(-8)} />
      </div>
    </section>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  note,
  spark,
  bars,
  color,
  zero,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  note: React.ReactNode;
  spark?: number[];
  bars?: number[];
  color?: string;
  zero?: boolean;
}) {
  return (
    <div className="card flex min-w-0 flex-col p-4">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-300">
        <Icon size={14} className="shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1.5 font-display text-[34px] leading-none font-bold text-white tabular">{value}</div>
      <div className="mt-1.5 min-h-[18px] truncate text-[12px] text-ink-400">{note}</div>
      <div className="mt-3 h-9">
        {spark && color && <Spark values={spark} color={color} zero={zero} />}
        {bars && <MiniBars values={bars} />}
      </div>
    </div>
  );
}

function Spark({ values, color, zero }: { values: number[]; color: string; zero?: boolean }) {
  const lo = Math.min(...values, zero ? 0 : Infinity);
  const hi = Math.max(...values, zero ? 0 : -Infinity);
  const y = (v: number) => 34 - ((v - lo) / (hi - lo || 1)) * 30;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  return (
    <svg viewBox="0 0 100 36" preserveAspectRatio="none" className="h-full w-full overflow-visible">
      {zero && <line x1={0} x2={100} y1={y(0)} y2={y(0)} stroke="rgb(255 255 255 / 0.14)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-full items-end gap-[3px]">
      {values.map((v, i) => (
        <span key={i} className={cx('flex-1 rounded-t-[3px]', i === values.length - 1 ? 'bg-ink-100' : 'bg-ink-500')} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Fitness / fatigue (one scale) + form (own scale) – small multiples, shared x
// ---------------------------------------------------------------------------

function FitnessChart({ days }: { days: Day[] }) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const W = Math.max(280, width);
  const narrow = W < 520;
  const padL = 30;
  const padR = narrow ? 60 : 78;
  const top = 8;
  const H1 = narrow ? 170 : 210;
  const H2 = narrow ? 92 : 104;
  const n = days.length;
  const x = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);

  // a line needs no zero baseline: fit the scale to the data in steps of 20 or 40
  const vals = days.flatMap((d) => [d.ctl, d.atl]);
  const vMin = Math.min(...vals);
  const vMax = Math.max(...vals);
  const step = vMax - vMin > 80 ? 40 : 20;
  const lo = Math.max(0, Math.floor((vMin - 5) / step) * step);
  const hi = lo + Math.ceil((vMax + 5 - lo) / step) * step;
  const ticks = Array.from({ length: (hi - lo) / step + 1 }, (_, i) => lo + i * step);
  const y1 = (v: number) => top + H1 - ((v - lo) / (hi - lo)) * H1;
  const line = (k: 'ctl' | 'atl') => days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y1(d[k]).toFixed(1)}`).join('');

  const F_LO = -40;
  const F_HI = 30;
  const y2 = (v: number) => 6 + ((F_HI - clamp(v, F_LO, F_HI)) / (F_HI - F_LO)) * H2;
  const formLine = days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y2(d.tsb).toFixed(1)}`).join('');
  const formArea = `${formLine}L${x(n - 1).toFixed(1)} ${y2(0)}L${x(0).toFixed(1)} ${y2(0)}Z`;

  const months = days.map((d, i) => ({ d, i })).filter(({ d }) => d.date.getDate() === 1);
  const last = days[n - 1];

  // direct end labels, pushed apart when the lines end close together
  let yc = y1(last.ctl);
  let ya = y1(last.atl);
  const minGap = 30;
  if (Math.abs(yc - ya) < minGap) {
    const mid = (yc + ya) / 2;
    const s = yc <= ya ? -1 : 1;
    yc = mid + (s * minGap) / 2;
    ya = mid - (s * minGap) / 2;
  }
  yc = clamp(yc, top + 12, top + H1 - 14);
  ya = clamp(ya, top + 12, top + H1 - 14);

  const EndLabel = ({ y, name, value, chart }: { y: number; name: string; value: string; chart?: boolean }) => (
    <g transform={`translate(${x(n - 1) + 12} ${y})`}>
      <text y={-3} fill="#9aa7c2" fontSize={11}>
        {name}
      </text>
      <text y={12} fill="#fff" fontSize={13} fontWeight={700} className={chart ? 'tabular' : undefined}>
        {value}
      </text>
    </g>
  );

  return (
    <div ref={ref}>
      <Legend
        items={[
          { label: 'Fitness (CTL · 42 Tage)', color: C_FIT, line: true },
          { label: 'Ermüdung (ATL · 7 Tage)', color: C_FAT, line: true },
        ]}
      />
      <svg width={W} height={top + H1 + 6} className="mt-3 block overflow-visible">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y1(t)} y2={y1(t)} stroke="rgb(255 255 255 / 0.06)" />
            <text x={padL - 8} y={y1(t) + 4} textAnchor="end" fill="#6b7a99" fontSize={11} className="tabular">
              {t}
            </text>
          </g>
        ))}
        {months.map(({ i }) => (
          <line key={i} x1={x(i)} x2={x(i)} y1={top} y2={top + H1} stroke="rgb(255 255 255 / 0.04)" />
        ))}
        <path d={line('atl')} fill="none" stroke={C_FAT} strokeWidth={2} strokeLinejoin="round" />
        <path d={line('ctl')} fill="none" stroke={C_FIT} strokeWidth={2.5} strokeLinejoin="round" />
        <circle cx={x(n - 1)} cy={y1(last.atl)} r={4} fill={C_FAT} stroke={SURFACE} strokeWidth={2} />
        <circle cx={x(n - 1)} cy={y1(last.ctl)} r={4} fill={C_FIT} stroke={SURFACE} strokeWidth={2} />
        <EndLabel y={yc} name="Fitness" value={fmtNum(last.ctl)} chart />
        <EndLabel y={ya} name="Ermüdung" value={fmtNum(last.atl)} chart />
      </svg>

      <div className="mt-4 mb-1 flex items-center justify-between gap-3 pl-[30px] text-[12px]">
        <span className="font-semibold text-ink-200">Form (TSB = Fitness − Ermüdung)</span>
      </div>
      <svg width={W} height={H2 + 6 + 26} className="block overflow-visible">
        <defs>
          <pattern id="risk-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="rgb(255 255 255 / 0.09)" strokeWidth="2" />
          </pattern>
        </defs>
        {/* bands */}
        <rect x={padL} width={W - padL - padR} y={y2(25)} height={y2(5) - y2(25)} fill="rgb(255 255 255 / 0.025)" />
        <rect x={padL} width={W - padL - padR} y={y2(-10)} height={y2(-30) - y2(-10)} fill="rgb(255 255 255 / 0.045)" />
        <rect x={padL} width={W - padL - padR} y={y2(-30)} height={y2(F_LO) - y2(-30)} fill="url(#risk-hatch)" />
        <text x={padL + 6} y={y2(15) + 4} fill="#6b7a99" fontSize={10.5}>
          frisch
        </text>
        <text x={padL + 6} y={y2(-20) + 4} fill="#6b7a99" fontSize={10.5}>
          produktiv
        </text>
        <text x={padL + 6} y={y2(-35) + 4} fill="#6b7a99" fontSize={10.5}>
          Überlastung
        </text>
        {[20, 0, -20].map((t) => (
          <text key={t} x={padL - 8} y={y2(t) + 4} textAnchor="end" fill="#6b7a99" fontSize={11} className="tabular">
            {signed(t)}
          </text>
        ))}
        {months.map(({ i }) => (
          <line key={i} x1={x(i)} x2={x(i)} y1={6} y2={6 + H2} stroke="rgb(255 255 255 / 0.04)" />
        ))}
        <line x1={padL} x2={W - padR} y1={y2(0)} y2={y2(0)} stroke="rgb(255 255 255 / 0.22)" />
        <path d={formArea} fill={C_FORM} fillOpacity={0.14} />
        <path d={formLine} fill="none" stroke={C_FORM} strokeWidth={2} strokeLinejoin="round" />
        <circle cx={x(n - 1)} cy={y2(last.tsb)} r={4} fill={C_FORM} stroke={SURFACE} strokeWidth={2} />
        <EndLabel y={clamp(y2(last.tsb), 18, H2 - 4)} name="Form" value={signed(last.tsb)} chart />
        {/* shared x axis */}
        {months
          .filter(({ i }) => x(n - 1) - x(i) > 52) // keep clear of the "Heute" label
          .map(({ d, i }) => (
            <text key={i} x={x(i)} y={H2 + 26} textAnchor="middle" fill="#6b7a99" fontSize={11}>
              {MONTHS_SHORT[d.date.getMonth()]}
            </text>
          ))}
        <text x={x(n - 1)} y={H2 + 26} textAnchor="end" fill="#9aa7c2" fontSize={11} fontWeight={600}>
          Heute
        </text>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Discipline mix
// ---------------------------------------------------------------------------

function MixCard({ days, className }: { days: Day[]; className?: string }) {
  const rows = (['swim', 'bike', 'run'] as const).map((sport) => {
    const list = days.flatMap((d) => d.sessions.filter((s) => s.sport === sport));
    return { sport, min: list.reduce((a, s) => a + s.min, 0), km: list.reduce((a, s) => a + s.km, 0), count: list.length };
  });
  const total = rows.reduce((a, r) => a + r.min, 0);
  const sessions = rows.reduce((a, r) => a + r.count, 0);
  // the last 12 complete weeks (Mon–Sun), split by sport
  const full = Math.floor(days.length / 7);
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const w = full - 12 + i;
    const list = days.slice(w * 7, w * 7 + 7).flatMap((d) => d.sessions);
    const by = (sp: Sport) => list.filter((s) => s.sport === sp).reduce((a, s) => a + s.min, 0);
    return { swim: by('swim'), bike: by('bike'), run: by('run') };
  });
  const wMax = Math.max(...weeks.map((w) => w.swim + w.bike + w.run));
  const CH = 96;
  const px = (min: number) => (min / wMax) * (CH - 4);
  return (
    <MockCard className={cx('flex flex-col', className)} title="Disziplinen" sub={`Letzte ${WEEKS} Wochen · ${plural(sessions, 'Einheit', 'Einheiten')}`}>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-[44px] leading-none font-bold text-white tabular">{fmtNum(total / 60)}</span>
        <span className="text-[14px] font-semibold text-ink-300">Stunden</span>
      </div>
      <div className="mt-4 flex h-3 gap-[2px]">
        {rows.map((r, i) => (
          <span key={r.sport} className={cx(i === 0 && 'rounded-l-[4px]', i === rows.length - 1 && 'rounded-r-[4px]')} style={{ flex: r.min, background: SPORT[r.sport].chart }} />
        ))}
      </div>
      <ul className="mt-5 flex flex-col gap-3">
        {rows.map((r) => {
          const m = SPORT[r.sport];
          return (
            <li key={r.sport} className="flex items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: m.chart }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-white">
                  <m.icon size={14} style={{ color: m.color }} />
                  {m.label}
                </div>
                <div className="text-[12px] text-ink-400 tabular">
                  {fmtNum(r.km)} km · {plural(r.count, 'Einheit', 'Einheiten')}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[14px] font-semibold text-ink-100 tabular">{fmtH(r.min)}</div>
                <div className="text-[12px] text-ink-400 tabular">{fmtNum((r.min / total) * 100)} %</div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-6">
        <div className="mb-2 flex items-baseline justify-between gap-3 text-[12px]">
          <span className="font-semibold text-ink-200">Stunden pro Woche</span>
          <span className="text-ink-500">12 Wochen</span>
        </div>
        <div className="flex items-end gap-1" style={{ height: CH }}>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-1 flex-col justify-end gap-[2px]">
              <span className="rounded-t-[3px]" style={{ height: px(w.run), background: SPORT.run.chart }} />
              <span style={{ height: px(w.bike), background: SPORT.bike.chart }} />
              <span style={{ height: px(w.swim), background: SPORT.swim.chart }} />
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-ink-500 tabular">
          <span>vor 12 Wochen</span>
          <span>letzte Woche</span>
        </div>
      </div>
    </MockCard>
  );
}

// ---------------------------------------------------------------------------
//  Power duration curve (log time axis)
// ---------------------------------------------------------------------------

const CURVE: [number, number][] = [
  [5, 3.75],
  [10, 3.4],
  [15, 3.05],
  [30, 2.3],
  [60, 1.72],
  [120, 1.42],
  [180, 1.32],
  [300, 1.2],
  [600, 1.11],
  [1200, 1.05],
  [1800, 1.02],
  [3600, 0.97],
  [5400, 0.92],
  [7200, 0.87],
  [10800, 0.8],
  [14400, 0.74],
];
const T0 = 5;
const T1 = 14400;
const KEYS = [5, 60, 300, 1200];

function durLabel(s: number) {
  return s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`;
}

function PowerCurve({ profile, className }: { profile: AthleteProfile; className?: string }) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const W = Math.max(280, width);
  const padL = 40;
  const padR = 12;
  const top = 10;
  const H = W < 520 ? 180 : 220;
  const ftp = profile.ftp;
  const now = CURVE.map(([t, f]) => [t, f * ftp] as const);
  const prev = CURVE.map(([t, f]) => [t, f * ftp * (0.955 - 0.035 * (Math.log(t / T0) / Math.log(T1 / T0)))] as const);
  const maxW = Math.ceil((CURVE[0][1] * ftp) / 200) * 200;
  const x = (t: number) => padL + (Math.log(t / T0) / Math.log(T1 / T0)) * (W - padL - padR);
  const y = (w: number) => top + H - (w / maxW) * H;
  const path = (pts: readonly (readonly [number, number])[]) => pts.map(([t, w], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(w).toFixed(1)}`).join('');
  const area = `${path(now)}L${x(T1)} ${y(0)}L${x(T0)} ${y(0)}Z`;
  const yTicks = Array.from({ length: maxW / 200 + 1 }, (_, i) => i * 200);
  const xTicks = W < 420 ? [5, 60, 300, 1200, 3600, 14400] : [5, 15, 30, 60, 300, 1200, 3600, 14400];
  const at = (t: number) => now.find(([tt]) => tt === t)?.[1] ?? 0;

  return (
    <MockCard className={className} title="Leistungskurve Rad" sub="Beste Durchschnittsleistung in Watt je Dauer · Saison und Vorjahr">
      <div ref={ref}>
        <Legend
          items={[
            { label: `Saison ${new Date().getFullYear()}`, color: DISCIPLINE_HEX.bike, line: true },
            { label: 'Vorjahr', color: '#6b7a99', dashed: true },
          ]}
        />
        <svg width={W} height={top + H + 26} className="mt-3 block overflow-visible">
          <defs>
            <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={DISCIPLINE_HEX.bike} stopOpacity={0.16} />
              <stop offset="1" stopColor={DISCIPLINE_HEX.bike} stopOpacity={0} />
            </linearGradient>
          </defs>
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="rgb(255 255 255 / 0.06)" />
              <text x={padL - 8} y={y(t) + 4} textAnchor="end" fill="#6b7a99" fontSize={11} className="tabular">
                {t}
              </text>
            </g>
          ))}
          <path d={area} fill="url(#pc-fill)" />
          <line x1={padL} x2={W - padR} y1={y(ftp)} y2={y(ftp)} stroke="rgb(255 255 255 / 0.35)" strokeDasharray="2 4" />
          <text x={W - padR} y={y(ftp) - 6} textAnchor="end" fill="#c9d1e4" fontSize={11} fontWeight={600}>
            FTP {fmtNum(ftp)} W
          </text>
          <path d={path(prev)} fill="none" stroke="#6b7a99" strokeWidth={2} strokeDasharray="5 5" strokeLinejoin="round" />
          <path d={path(now)} fill="none" stroke={DISCIPLINE_HEX.bike} strokeWidth={2.5} strokeLinejoin="round" />
          {KEYS.map((t) => (
            <circle key={t} cx={x(t)} cy={y(at(t))} r={4} fill={DISCIPLINE_HEX.bike} stroke={SURFACE} strokeWidth={2} />
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={top + H + 18} textAnchor={t === T0 ? 'start' : t === T1 ? 'end' : 'middle'} fill="#6b7a99" fontSize={11}>
              {durLabel(t)}
            </text>
          ))}
        </svg>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {KEYS.map((t) => (
          <div key={t} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <div className="text-[11.5px] font-semibold text-ink-400">{durLabel(t)}</div>
            <div className="text-[16px] font-bold text-white tabular">{fmtNum(at(t))} W</div>
            <div className="text-[11.5px] text-ink-400 tabular">{fmtNum(at(t) / profile.weight, 1)} W/kg</div>
          </div>
        ))}
      </div>
    </MockCard>
  );
}

// ---------------------------------------------------------------------------
//  Time in zones (bike, last 4 weeks)
// ---------------------------------------------------------------------------

const ZONE_SHARE = [0.19, 0.47, 0.15, 0.11, 0.05, 0.02, 0.01];

function ZonesCard({ days, ftp, className }: { days: Day[]; ftp: number; className?: string }) {
  const zones = powerZones(ftp);
  const bikeMin = days.slice(-28).reduce((a, d) => a + d.sessions.filter((s) => s.sport === 'bike').reduce((b, s) => b + s.min, 0), 0);
  const max = Math.max(...ZONE_SHARE);
  const easy = ZONE_SHARE[0] + ZONE_SHARE[1];
  return (
    <MockCard className={className} title="Zeit in Zonen" sub={`Rad · letzte 4 Wochen · ${fmtH(bikeMin)}`}>
      <ul className="flex flex-col gap-2.5">
        {zones.map((z, i) => (
          <li key={z.id} className="grid grid-cols-[minmax(0,118px)_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-semibold text-ink-200">
                {z.id} <span className="font-normal text-ink-300">{z.name}</span>
              </div>
              <div className="text-[11px] text-ink-500 tabular">{i === zones.length - 1 ? `> ${fmtNum(z.lo)} W` : `${fmtNum(z.lo)}–${fmtNum(z.hi)} W`}</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3.5 rounded-r-[4px]" style={{ width: `${(ZONE_SHARE[i] / max) * 72}%`, minWidth: 4, background: z.color }} />
              <span className="shrink-0 text-[12px] text-ink-300 tabular">
                {fmtH(bikeMin * ZONE_SHARE[i])} · {fmtNum(ZONE_SHARE[i] * 100)} %
              </span>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[12.5px] text-ink-300">
        <Flame size={14} className="mt-0.5 shrink-0 text-ink-300" />
        {fmtNum(easy * 100)} % locker in Z1–Z2 – der Großteil des Ausdauertrainings gehört in den Grundlagenbereich.
      </p>
    </MockCard>
  );
}

// ---------------------------------------------------------------------------
//  Training calendar heatmap (sequential, one hue)
// ---------------------------------------------------------------------------

const HEAT = ['#2a2350', '#3d327a', '#5747a6', '#7a66d4', '#a594f5'];
const HEAT_STEPS = [45, 90, 150, 210];
const heatColor = (min: number) => (min <= 0 ? 'rgb(255 255 255 / 0.045)' : HEAT[HEAT_STEPS.findIndex((s) => min <= s) === -1 ? 4 : HEAT_STEPS.findIndex((s) => min <= s)]);

function HeatmapCard({ days, className }: { days: Day[]; className?: string }) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const cols = width && width < 440 ? 16 : WEEKS;
  const labelW = 24;
  const gap = 3;
  const cell = clamp(Math.floor(((width || 600) - labelW - gap * (cols - 1)) / cols), 8, 22);
  const firstWeek = WEEKS - cols;
  const grid = days.slice(firstWeek * 7);
  // all figures below describe the visible weeks only
  const trainDays = grid.filter((d) => d.min > 0).length;
  let streak = 0;
  let best = 0;
  for (const d of grid) {
    streak = d.min > 0 ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const weekAvg = grid.reduce((a, d) => a + d.min, 0) / (grid.length / 7);
  // average training time per weekday (the grid starts on a Monday)
  const byWeekday = WEEKDAYS_SHORT.map((_, wd) => {
    const list = grid.filter((_d, i) => i % 7 === wd);
    return list.reduce((a, d) => a + d.min, 0) / Math.max(1, list.length);
  });
  const wdMax = Math.max(...byWeekday, 1);
  const months: { col: number; label: string }[] = [];
  for (let c = 0; c < cols; c++) {
    const monday = grid[c * 7]?.date;
    if (!monday) continue;
    const m = monday.getMonth();
    const prevMonday = c > 0 ? grid[(c - 1) * 7]?.date : null;
    if (c === 0 || (prevMonday && prevMonday.getMonth() !== m)) {
      if (months.length && c - months[months.length - 1].col < 3) continue;
      months.push({ col: c, label: MONTHS_SHORT[m] });
    }
  }
  const legend = [
    { label: 'Pause', color: 'rgb(255 255 255 / 0.045)' },
    { label: '≤ 45 min', color: HEAT[0] },
    { label: '≤ 1:30 h', color: HEAT[1] },
    { label: '≤ 2:30 h', color: HEAT[2] },
    { label: '≤ 3:30 h', color: HEAT[3] },
    { label: '> 3:30 h', color: HEAT[4] },
  ];

  return (
    <MockCard className={cx('flex flex-col', className)} title="Trainingskalender" sub={`Trainingszeit pro Tag · letzte ${cols} Wochen`}>
      <div ref={ref}>
        <div className="relative h-4 text-[11px] text-ink-500" style={{ marginLeft: labelW }}>
          {months.map((m) => (
            <span key={m.col} className="absolute top-0" style={{ left: m.col * (cell + gap) }}>
              {m.label}
            </span>
          ))}
        </div>
        <div className="mt-1 flex">
          <div className="grid shrink-0 text-[10.5px] text-ink-500" style={{ width: labelW, gridTemplateRows: `repeat(7, ${cell}px)`, rowGap: gap }}>
            {WEEKDAYS_SHORT.map((d, i) => (
              <span key={d} className="leading-none" style={{ alignSelf: 'center', visibility: i % 2 === 0 ? 'visible' : 'hidden' }}>
                {d}
              </span>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateRows: `repeat(7, ${cell}px)`, gridAutoFlow: 'column', gridAutoColumns: `${cell}px`, gap }}>
            {grid.map((d, i) => (
              <span
                key={i}
                className={cx('rounded-[3px]', i === grid.length - 1 && 'ring-2 ring-white ring-offset-1 ring-offset-ink-900')}
                style={{ background: heatColor(d.min) }}
              />
            ))}
          </div>
        </div>
      </div>
      <Legend className="mt-4" items={legend} />
      <div className="mt-6 mb-5">
        <div className="mb-2 text-[12px] font-semibold text-ink-200">Ø Trainingszeit pro Wochentag</div>
        <div className="grid grid-cols-7 gap-2">
          {byWeekday.map((m, i) => (
            <div key={i} className="flex min-w-0 flex-col items-center gap-1">
              <span className="text-[11px] whitespace-nowrap text-ink-300 tabular">{m < 60 ? `${Math.round(m)} min` : fmtH(m)}</span>
              <div className="flex h-14 w-full items-end">
                <span className="w-full rounded-t-[4px]" style={{ height: `${Math.max(4, (m / wdMax) * 100)}%`, background: HEAT[3] }} />
              </div>
              <span className="text-[11px] text-ink-500">{WEEKDAYS_SHORT[i]}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4">
        <Stat icon={CalendarDays} label="Trainingstage" value={`${trainDays} / ${grid.length}`} />
        <Stat icon={Flame} label="Längste Serie" value={plural(best, 'Tag', 'Tage')} />
        <Stat icon={Clock} label="Ø pro Woche" value={fmtH(weekAvg)} />
      </div>
    </MockCard>
  );
}

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1 text-[11.5px] text-ink-400">
        <Icon size={12} className="shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-0.5 truncate text-[14px] font-semibold text-white tabular">{value}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Personal records
// ---------------------------------------------------------------------------

function RecordsCard({ profile, className }: { profile: AthleteProfile; className?: string }) {
  const today = new Date();
  const ago = (d: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - d);
  const records: { sport: Sport; title: string; value: string; extra?: string; date: Date }[] = [
    { sport: 'swim', title: '400 m', value: fmtDuration(profile.css * 4 * 0.98), extra: `${fmtPace(profile.css * 0.98)} /100 m`, date: ago(12) },
    { sport: 'swim', title: '1.500 m', value: fmtDuration(profile.css * 15 * 1.06), extra: `${fmtPace(profile.css * 1.06)} /100 m`, date: ago(61) },
    { sport: 'bike', title: '5 min', value: `${fmtNum(profile.ftp * 1.2)} W`, extra: `${fmtNum((profile.ftp * 1.2) / profile.weight, 1)} W/kg`, date: ago(33) },
    { sport: 'bike', title: '20 min', value: `${fmtNum(profile.ftp * 1.05)} W`, extra: `${fmtNum((profile.ftp * 1.05) / profile.weight, 1)} W/kg`, date: ago(9) },
    { sport: 'run', title: '5 km', value: fmtDuration(profile.runThreshold * 5 * 0.95), extra: `${fmtPace(profile.runThreshold * 0.95)} /km`, date: ago(47) },
    { sport: 'run', title: '10 km', value: fmtDuration(profile.runThreshold * 10), extra: `${fmtPace(profile.runThreshold)} /km`, date: ago(26) },
    { sport: 'run', title: 'Halbmarathon', value: fmtDuration(profile.runThreshold * 21.0975 * 1.05), extra: `${fmtPace(profile.runThreshold * 1.05)} /km`, date: ago(96) },
  ];
  return (
    <MockCard className={className} title="Bestwerte" sub="Persönliche Rekorde der Saison">
      <ul className="flex flex-col divide-y divide-white/[0.05]">
        {records.map((r) => {
          const m = SPORT[r.sport];
          const fresh = today.getTime() - r.date.getTime() < 15 * 86_400_000;
          return (
            <li key={r.sport + r.title} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/[0.04]" style={{ color: m.color }}>
                <m.icon size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[13.5px] font-semibold text-white">
                  {r.title}
                  {fresh && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-1.5 py-px text-[10.5px] font-bold text-ink-100 uppercase">
                      <Trophy size={10} /> Neu
                    </span>
                  )}
                </div>
                <div className="text-[11.5px] text-ink-400">
                  {m.label} · {fmtDate(r.date, 'daymonth')}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[14px] font-bold text-white tabular">{r.value}</div>
                <div className="text-[11.5px] text-ink-400 tabular">{r.extra}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </MockCard>
  );
}

// ---------------------------------------------------------------------------
//  Recent sessions
// ---------------------------------------------------------------------------

function RecentCard({ days, profile, className }: { days: Day[]; profile: AthleteProfile; className?: string }) {
  const rows = days
    .flatMap((d) => d.sessions.map((s) => ({ ...s, date: d.date })))
    .slice(-8)
    .reverse();
  const avg = (s: Session) =>
    s.sport === 'bike'
      ? `${fmtNum(profile.ftp * s.ifac * 0.95)} W`
      : s.sport === 'run'
        ? `${fmtPace(profile.runThreshold / s.ifac)} /km`
        : `${fmtPace(profile.css * (1 + (0.95 - s.ifac) * 0.6))} /100 m`;
  return (
    <MockCard className={className} title="Letzte Einheiten" sub="So würden importierte Aktivitäten erscheinen">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-white/[0.07] text-[11.5px] font-semibold text-ink-400">
            <th className="pb-2 font-semibold">Datum</th>
            <th className="pb-2 font-semibold">Einheit</th>
            <th className="pb-2 text-right font-semibold">Dauer</th>
            <th className="hidden pb-2 text-right font-semibold sm:table-cell">Distanz</th>
            <th className="hidden pb-2 text-right font-semibold md:table-cell">Schnitt</th>
            <th className="pb-2 text-right font-semibold">TSS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05]">
          {rows.map((s, i) => {
            const m = SPORT[s.sport];
            return (
              <tr key={i}>
                <td className="py-2.5 pr-3 whitespace-nowrap text-ink-300">
                  <span className="sm:hidden">{fmtDate(s.date, 'daymonth')}</span>
                  <span className="hidden sm:inline">
                    {WEEKDAYS_SHORT[(s.date.getDay() + 6) % 7]}, {fmtDate(s.date, 'daymonth')}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <m.icon size={15} className="shrink-0" style={{ color: m.color }} />
                    <span className="truncate font-semibold text-white">{s.title}</span>
                  </span>
                </td>
                <td className="py-2.5 text-right text-ink-200 tabular">{fmtH(s.min)}</td>
                <td className="hidden py-2.5 text-right text-ink-200 tabular sm:table-cell">{s.sport === 'swim' ? `${fmtNum(s.km * 1000, 0)} m` : `${fmtNum(s.km, 1)} km`}</td>
                <td className="hidden py-2.5 text-right text-ink-200 tabular md:table-cell">{avg(s)}</td>
                <td className="py-2.5 text-right font-semibold text-white tabular">{fmtNum(s.tss)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </MockCard>
  );
}
