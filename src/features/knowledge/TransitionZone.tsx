import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { Card, cx } from '@/components/ui/primitives';
import { Segmented } from '@/components/ui/inputs';
import { TRANSITION_STEPS } from '@/data/knowledge';
import { DISCIPLINE_HEX } from '@/lib/predict';
import { useMotionEnabled } from '@/lib/motion';
import { useElementSize } from '@/lib/hooks';

// ---------------------------------------------------------------------------
//  Transition zone: schematic top view with the T1 or T2 route animated,
//  next to the step list.
// ---------------------------------------------------------------------------

type T = 't1' | 't2';

const AISLE = 118;
const SPOT = { x: 330, y: 92 };
const LINE_X = 590;
const C = DISCIPLINE_HEX;

const ROUTE: Record<
  T,
  { from: string; to: string; a: string; b: string; full: string; pause: number; keyTimes: string; colorAt: string; label: string; lineLabel: string; lineName: string }
> = {
  t1: {
    from: C.swim,
    to: C.bike,
    a: `M14 ${AISLE} L${SPOT.x} ${AISLE} L${SPOT.x} ${SPOT.y}`,
    b: `M${SPOT.x} ${SPOT.y} L${SPOT.x} ${AISLE} L666 ${AISLE}`,
    full: `M14 ${AISLE} L${SPOT.x} ${AISLE} L${SPOT.x} ${SPOT.y} L${SPOT.x} ${AISLE} L666 ${AISLE}`,
    pause: 342 / 704,
    keyTimes: '0;0.42;0.62;1',
    colorAt: '0.62',
    label: 'Schwimmen → Rad',
    lineLabel: 'Aufsteigen',
    lineName: 'Aufsteigelinie',
  },
  t2: {
    from: C.bike,
    to: C.run,
    a: `M666 ${AISLE} L${SPOT.x} ${AISLE} L${SPOT.x} ${SPOT.y}`,
    b: `M${SPOT.x} ${SPOT.y} L${SPOT.x} ${AISLE} L${SPOT.x} 236`,
    full: `M666 ${AISLE} L${SPOT.x} ${AISLE} L${SPOT.x} ${SPOT.y} L${SPOT.x} ${AISLE} L${SPOT.x} 236`,
    pause: 362 / 506,
    keyTimes: '0;0.5;0.68;1',
    colorAt: '0.68',
    label: 'Rad → Laufen',
    lineLabel: 'Absteigen',
    lineName: 'Absteigelinie',
  },
};

const GROUPS: { id: 'prep' | T; title: string; steps: number[]; color: string }[] = [
  { id: 'prep', title: 'Vorher', steps: [0, 1], color: '#9aa7c2' },
  { id: 't1', title: 'T1 · Schwimmen → Rad', steps: [2, 3, 4], color: C.swim },
  { id: 't2', title: 'T2 · Rad → Laufen', steps: [5, 6, 7], color: C.run },
];

function Rack({ y, from, to }: { y: number; from: number; to: number }) {
  const bikes: number[] = [];
  for (let x = from + 10; x < to; x += 20) bikes.push(x);
  return (
    <g>
      <line x1={from} x2={to} y1={y} y2={y} stroke="rgb(255 255 255 / 0.2)" strokeWidth={3} strokeLinecap="round" />
      {bikes.map((x) => (
        <line key={x} x1={x} x2={x} y1={y - 8} y2={y + 8} stroke="rgb(255 255 255 / 0.13)" strokeWidth={2.5} strokeLinecap="round" />
      ))}
    </g>
  );
}

export function TransitionZone() {
  const motionOn = useMotionEnabled();
  const [t, setT] = useState<T>('t1');
  const r = ROUTE[t];
  // keep labels readable when the drawing is scaled down on phones
  const [boxRef, box] = useElementSize<HTMLDivElement>();
  const k = box.width ? Math.min(2.2, Math.max(1, 11.5 / (12 * (box.width / 680)))) : 1;
  const fs = (px: number) => ({ fontSize: px * k });

  return (
    <Card
      title="Die Wechselzone"
      subtitle="Der vierte Teil des Rennens – hier zählt jede Sekunde"
      icon={ArrowLeftRight}
      accent="#9aa7c2"
      action={
        <Segmented
          size="sm"
          value={t}
          onChange={setT}
          options={[
            { value: 't1', label: 'T1', color: C.swim },
            { value: 't2', label: 'T2', color: C.run },
          ]}
        />
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <div className="lg:sticky lg:top-24">
          <div ref={boxRef} className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#070b12]">
            <svg viewBox="0 0 680 244" className="block h-auto w-full" role="img" aria-label={`Schema der Wechselzone mit dem Weg für ${t.toUpperCase()}: ${r.label}`}>
              <defs>
                <linearGradient id="tz-water" x1="0" x2="1">
                  <stop offset="0%" stopColor={C.swim} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={C.swim} stopOpacity="0.04" />
                </linearGradient>
              </defs>
              {/* water on the left, road on the right */}
              <rect x={0} y={0} width={34} height={244} fill="url(#tz-water)" />
              <path d="M6 60 q5 -4 10 0 t10 0 M6 170 q5 -4 10 0 t10 0 M6 200 q5 -4 10 0 t10 0" fill="none" stroke={C.swim} strokeOpacity={0.35} strokeWidth={1.5} />
              <rect x={548} y={AISLE - 26} width={132} height={52} fill="#0e131d" />
              <line x1={548} x2={680} y1={AISLE - 26} y2={AISLE - 26} stroke="rgb(255 255 255 / 0.12)" />
              <line x1={548} x2={680} y1={AISLE + 26} y2={AISLE + 26} stroke="rgb(255 255 255 / 0.12)" />
              {/* zone */}
              <rect x={110} y={34} width={420} height={168} rx={18} fill="rgb(255 255 255 / 0.025)" stroke="rgb(255 255 255 / 0.1)" />
              <text x={126} y={194} className="fill-ink-500 font-bold tracking-[0.14em]" style={fs(10.5)}>
                WECHSELZONE
              </text>
              <Rack y={78} from={160} to={480} />
              <Rack y={158} from={160} to={300} />
              <Rack y={158} from={360} to={480} />

              {/* entries & exits */}
              <g className="font-semibold" style={fs(12)}>
                <text x={42} y={AISLE - 12} className={t === 't1' ? 'fill-ink-100' : 'fill-ink-500'}>
                  Swim In
                </text>
                <text x={672} y={AISLE - 34} textAnchor="end" className="fill-ink-100">
                  {t === 't1' ? 'Bike Out' : 'Bike In'}
                </text>
                <text x={SPOT.x + 12} y={232} className={t === 't2' ? 'fill-ink-100' : 'fill-ink-500'}>
                  Run Out
                </text>
              </g>

              {/* mount / dismount line */}
              <line x1={LINE_X} x2={LINE_X} y1={AISLE - 30} y2={AISLE + 30} stroke="#facc15" strokeWidth={2} strokeDasharray="4 4" opacity={0.85} />
              <text x={LINE_X} y={AISLE + 48} textAnchor="middle" className="fill-[#facc15] font-semibold" style={fs(12)}>
                {r.lineLabel}
              </text>

              {/* route */}
              <path
                d={r.a}
                fill="none"
                stroke={r.from}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1 7"
                className={cx(motionOn && 'animate-dash')}
              />
              <path
                d={r.b}
                fill="none"
                stroke={r.to}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1 7"
                className={cx(motionOn && 'animate-dash')}
              />

              {/* your spot */}
              <circle cx={SPOT.x} cy={78} r={15} fill={C.bike} opacity={0.12} />
              <line x1={SPOT.x} x2={SPOT.x} y1={70} y2={86} stroke={C.bike} strokeWidth={3.5} strokeLinecap="round" />
              <text x={SPOT.x} y={54} textAnchor="middle" className="fill-ink-100 font-semibold" style={fs(12)}>
                Dein Platz
              </text>

              {/* athlete */}
              {motionOn ? (
                <circle key={t} r={7.5} fill={r.from} stroke="#070b12" strokeWidth={2.5}>
                  <animateMotion
                    dur={t === 't1' ? '7s' : '6s'}
                    repeatCount="indefinite"
                    path={r.full}
                    keyPoints={`0;${r.pause};${r.pause};1`}
                    keyTimes={r.keyTimes}
                    calcMode="linear"
                  />
                  <animate
                    attributeName="fill"
                    values={`${r.from};${r.to}`}
                    keyTimes={`0;${r.colorAt}`}
                    calcMode="discrete"
                    dur={t === 't1' ? '7s' : '6s'}
                    repeatCount="indefinite"
                  />
                </circle>
              ) : (
                <circle cx={SPOT.x} cy={SPOT.y + 4} r={6.5} fill={r.to} stroke="#070b12" strokeWidth={2.5} />
              )}
            </svg>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-ink-300" aria-label="Legende">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.from }} />
              {t === 't1' ? 'zu Fuß aus dem Wasser' : 'auf dem Rad'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.to }} />
              {t === 't1' ? 'mit dem Rad' : 'in Laufschuhen'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0 w-3.5 border-t-2 border-dashed border-[#facc15]" />
              {r.lineName}
            </span>
          </div>
        </div>

        <ol className="flex flex-col gap-4">
          {GROUPS.filter((g) => g.id === 'prep' || g.id === t).map((g) => (
            <li key={g.id}>
              <div className="mb-2 flex items-center gap-2 text-[12px] font-bold tracking-wide text-ink-300 uppercase">
                <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />
                {g.title}
              </div>
              <ol className="flex flex-col gap-2">
                {g.steps.map((i) => {
                  const s = TRANSITION_STEPS[i];
                  return (
                    <li key={s.t} className="flex gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
                      <span
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg font-display text-[15px] font-bold text-ink-900"
                        style={{ background: g.color }}
                        aria-hidden
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-white">{s.t}</div>
                        <p className="mt-0.5 text-[13px] leading-snug text-ink-300">{s.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}
