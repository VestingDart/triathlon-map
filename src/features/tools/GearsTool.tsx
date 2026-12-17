import { useMemo, useState } from 'react';
import { Cog, Grid3x3 } from 'lucide-react';
import { Select, Slider } from '@/components/ui/inputs';
import { cx, ScrollX } from '@/components/ui/primitives';
import { fmtNum } from '@/lib/format';
import { useElementSize } from '@/lib/hooks';
import { InputGroup, Note, Panel, ResultTile, ToolLayout } from './common';

const CHAINRINGS: Record<string, number[]> = {
  '50/34': [50, 34],
  '52/36': [52, 36],
  '53/39': [53, 39],
  '54/41': [54, 41],
  '48/35': [48, 35],
  '50/37': [50, 37],
  '1× 48': [48],
};
const CASSETTES: Record<string, number[]> = {
  '11–28 (12-fach)': [11, 12, 13, 14, 15, 16, 17, 19, 21, 23, 25, 28],
  '11–30 (12-fach)': [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30],
  '11–34 (12-fach)': [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
  '10–28 (12-fach)': [10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 28],
  '10–33 (12-fach)': [10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 33],
  '11–25 (11-fach)': [11, 12, 13, 14, 15, 16, 17, 19, 21, 23, 25],
};
const TIRES: Record<string, number> = {
  '700×25C': 2105,
  '700×28C': 2136,
  '700×30C': 2146,
  '700×32C': 2155,
};
const RING_COLORS = ['#b4ff39', '#2ee6ff'];

/** Gear dot plot: every combination on a speed axis, one row per chainring */
function GearChart({
  rings,
  cogs,
  speed,
  target,
  cross,
}: {
  rings: number[];
  cogs: number[];
  speed: (r: number, c: number) => number;
  target: number;
  cross: (ri: number, ci: number) => boolean;
}) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const all = rings.flatMap((r) => cogs.map((c) => speed(r, c)));
  const lo = Math.floor(Math.min(...all, target) / 5) * 5;
  const hi = Math.ceil(Math.max(...all, target) / 5) * 5;
  const m = { l: 44, r: 12 };
  const w = Math.max(10, width - m.l - m.r);
  const sx = (v: number) => m.l + ((v - lo) / (hi - lo)) * w;
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += 5) ticks.push(t);
  const rowH = 40;
  const h = rings.length * rowH + 30;
  return (
    <div ref={ref} className="relative w-full">
      {width > 0 && (
        <svg width={width} height={h} className="block" role="img" aria-label="Geschwindigkeit je Gang">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={sx(t)} x2={sx(t)} y1={4} y2={rings.length * rowH} stroke="rgba(255,255,255,0.06)" />
              <text x={sx(t)} y={rings.length * rowH + 16} textAnchor="middle" className="fill-ink-500 text-[11px] tabular">
                {t}
              </text>
            </g>
          ))}
          <text x={m.l + w} y={h - 1} textAnchor="end" className="fill-ink-500 text-[10.5px]">
            km/h
          </text>
          <line x1={sx(target)} x2={sx(target)} y1={0} y2={rings.length * rowH} stroke="#fff" strokeDasharray="4 3" strokeOpacity={0.55} />
          {rings.map((r, ri) => (
            <g key={r} transform={`translate(0 ${ri * rowH + rowH / 2})`}>
              <text x={m.l - 10} y={0} dy="0.32em" textAnchor="end" className="fill-ink-300 text-[12px] font-bold tabular">
                {r}
              </text>
              <line x1={sx(speed(r, cogs[cogs.length - 1]))} x2={sx(speed(r, cogs[0]))} y1={0} y2={0} stroke={RING_COLORS[ri]} strokeOpacity={0.25} strokeWidth={2} />
              {cogs.map((c, ci) => {
                const id = `${r}-${c}`;
                const x = sx(speed(r, c));
                const isX = cross(ri, ci);
                return (
                  <g key={c} onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)} className="cursor-default">
                    <circle cx={x} cy={0} r={11} fill="transparent" />
                    <circle cx={x} cy={0} r={hover === id ? 7 : 5} fill={isX ? '#0b111c' : RING_COLORS[ri]} stroke={RING_COLORS[ri]} strokeWidth={2} />
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      )}
      {hover &&
        (() => {
          const [r, c] = hover.split('-').map(Number);
          const v = speed(r, c);
          return (
            <div
              className="pointer-events-none absolute -top-2 z-10 rounded-lg border border-white/10 bg-ink-900/95 px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-xl"
              style={{ left: Math.min(Math.max(0, sx(v) - 60), Math.max(0, width - 150)) }}
            >
              <b className="text-white">
                {r} × {c}
              </b>{' '}
              <span className="text-ink-300">
                · {fmtNum(v, 1)} km/h · Übersetzung {fmtNum(r / c, 2)}
              </span>
            </div>
          );
        })()}
    </div>
  );
}

export default function GearsTool() {
  const [ringId, setRingId] = useState('52/36');
  const [casId, setCasId] = useState('11–30 (12-fach)');
  const [tireId, setTireId] = useState('700×28C');
  const [cad, setCad] = useState(88);
  const [target, setTarget] = useState(36);

  const rings = CHAINRINGS[ringId];
  const cogs = CASSETTES[casId];
  const circ = TIRES[tireId] / 1000;
  const speed = (r: number, c: number) => (r / c) * circ * cad * 0.06;
  const cross = (ri: number, ci: number) => rings.length > 1 && ((ri === 0 && ci >= cogs.length - 2) || (ri === rings.length - 1 && ci <= 1));

  const best = useMemo(() => {
    let b = { r: rings[0], c: cogs[0], d: Infinity };
    rings.forEach((r, ri) =>
      cogs.forEach((c, ci) => {
        if (cross(ri, ci)) return;
        const d = Math.abs((r / c) * circ * cad * 0.06 - target);
        if (d < b.d) b = { r, c, d };
      }),
    );
    return b;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rings, cogs, circ, cad, target]);
  const cadAtTarget = target / ((best.r / best.c) * circ * 0.06) || 0;

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="Antrieb">
            <Select label="Kettenblätter" value={ringId} onChange={setRingId} options={Object.keys(CHAINRINGS).map((k) => ({ value: k, label: k }))} />
            <Select label="Kassette" value={casId} onChange={setCasId} options={Object.keys(CASSETTES).map((k) => ({ value: k, label: k }))} />
            <Select label="Reifen" value={tireId} onChange={setTireId} options={Object.keys(TIRES).map((k) => ({ value: k, label: `${k} · ${TIRES[k]} mm` }))} />
          </InputGroup>
          <InputGroup title="Fahrweise">
            <Slider label="Trittfrequenz" min={60} max={120} step={1} value={cad} onChange={setCad} color="var(--color-bike)" format={(v) => `${v} U/min`} />
            <Slider label="Wunschtempo" min={15} max={55} step={0.5} value={target} onChange={setTarget} color="#ffffff" format={(v) => `${fmtNum(v, 1)} km/h`} />
          </InputGroup>
        </>
      }
    >
      <Panel>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <ResultTile label="Passender Gang" value={`${best.r}×${best.c}`} color="#ffffff" sub={`${fmtNum(speed(best.r, best.c), 1)} km/h bei ${cad} U/min`} />
          <ResultTile label="Kadenz bei Zieltempo" value={fmtNum(cadAtTarget)} unit="U/min" sub={`im Gang ${best.r}×${best.c}`} />
          <ResultTile
            label="Schnellster Gang"
            value={fmtNum(speed(rings[0], cogs[0]), 1)}
            unit="km/h"
            sub={`${rings[0]}×${cogs[0]} · Entfaltung ${fmtNum((rings[0] / cogs[0]) * circ, 2)} m`}
          />
          <ResultTile
            label="Leichtester Gang"
            value={fmtNum(speed(rings[rings.length - 1], cogs[cogs.length - 1]), 1)}
            unit="km/h"
            sub={`${rings[rings.length - 1]}×${cogs[cogs.length - 1]} · Übersetzung ${fmtNum(rings[rings.length - 1] / cogs[cogs.length - 1], 2)}`}
          />
        </div>
      </Panel>
      <Panel title="Gangübersicht" icon={Cog} sub={`Geschwindigkeit je Gang bei ${cad} U/min · offene Punkte = Schräglauf vermeiden · gestrichelt = Wunschtempo`}>
        <GearChart rings={rings} cogs={cogs} speed={speed} target={target} cross={cross} />
        {rings.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-4 text-[12px] text-ink-300">
            {rings.map((r, i) => (
              <span key={r} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: RING_COLORS[i] }} /> Kettenblatt {r} Z.
              </span>
            ))}
          </div>
        )}
      </Panel>
      <Panel
        title="Ganztabelle"
        icon={Grid3x3}
        sub={rings.length > 1 ? 'km/h und Gangsprung zum nächsten Ritzel · blasse Werte = Schräglauf' : 'km/h und Gangsprung zum nächsten Ritzel'}
      >
        <ScrollX label="Ganztabelle" className="-mx-2">
          <table className="w-full min-w-[420px] text-[13px]">
            <thead className="text-[11.5px] font-semibold text-ink-400">
              <tr>
                <th className="px-2 py-2 text-left">Ritzel</th>
                {rings.map((r) => (
                  <th key={r} className="px-2 py-2 text-right">
                    {r} Z.
                  </th>
                ))}
                <th className="px-2 py-2 text-right">Sprung</th>
              </tr>
            </thead>
            <tbody>
              {cogs.map((c, ci) => (
                <tr key={c} className="border-t border-white/[0.05]">
                  <td className="px-2 py-1.5 font-semibold text-white tabular">{c}</td>
                  {rings.map((r, ri) => {
                    const isBest = r === best.r && c === best.c;
                    return (
                      <td key={r} className={cx('px-2 py-1.5 text-right tabular', cross(ri, ci) ? 'text-ink-500' : 'text-ink-100', isBest && 'font-bold')}>
                        <span className={cx(isBest && 'rounded-md bg-white px-1.5 py-0.5 text-ink-900')}>{fmtNum(speed(r, c), 1)}</span>
                      </td>
                    );
                  })}
                  <td className="px-2 py-1.5 text-right text-ink-400 tabular">{ci < cogs.length - 1 ? `${fmtNum((cogs[ci + 1] / c - 1) * 100, 0)} %` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollX>
      </Panel>
      <Note>
        Für flache Triathlon-Kurse sind große Blätter (52/36 oder 54/41) mit engen Kassetten ideal; für Bergrennen wie Embrunman oder Norseman eine 11–34 oder kleinere Blätter.
      </Note>
    </ToolLayout>
  );
}
