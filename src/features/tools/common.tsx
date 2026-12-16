import { useMemo, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cx } from '@/components/ui/primitives';
import { useElementSize } from '@/lib/hooks';
import { niceDomain, niceTicks } from '@/components/charts/scales';
import { fmtNum } from '@/lib/format';
import type { Zone } from '@/lib/zones';
import type { DistanceCat, Race } from '@/types';

// ---------------------------------------------------------------------------
//  Layout
// ---------------------------------------------------------------------------
export function ToolLayout({ inputs, children }: { inputs: ReactNode; children: ReactNode }) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="card flex flex-col gap-4 p-5 sm:p-6 xl:sticky xl:top-6">{inputs}</div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </div>
  );
}

export function Panel({ title, icon: Icon, action, children, className, sub }: { title?: ReactNode; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string; sub?: ReactNode }) {
  return (
    <section className={cx('card p-5 sm:p-6', className)}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-white">
              {Icon && <Icon size={16} strokeWidth={2.3} className="text-ink-300" />}
              {title}
            </h3>
            {sub && <p className="mt-0.5 text-[12.5px] text-ink-400">{sub}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function InputGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="text-[11px] font-bold tracking-[0.12em] text-ink-500 uppercase">{title}</div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Results
// ---------------------------------------------------------------------------
export function ResultTile({
  label,
  value,
  unit,
  sub,
  color,
  big,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  color?: string;
  big?: boolean;
  className?: string;
}) {
  return (
    <div className={cx('relative min-w-0 overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3.5', className)}>
      {color && <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color }} />}
      <div className="truncate text-[12px] font-semibold text-ink-400">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className={cx('font-display leading-none font-bold text-white tabular', big ? 'text-[44px]' : 'text-[28px]')}>{value}</span>
        {unit && <span className="text-[13px] font-semibold text-ink-400">{unit}</span>}
      </div>
      {sub && <div className="mt-1.5 text-[12px] leading-snug text-ink-400">{sub}</div>}
    </div>
  );
}

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-400', className)}>{children}</p>;
}

// ---------------------------------------------------------------------------
//  Zones
// ---------------------------------------------------------------------------
export function ZoneTable({ zones, format, unit, current }: { zones: Zone[]; format: (z: Zone) => string; unit?: string; current?: number }) {
  return (
    <div>
      <div className="mb-4 flex h-3 gap-[2px] overflow-hidden rounded-full">
        {zones.map((z) => (
          <span key={z.id} className="flex-1 first:rounded-l-full last:rounded-r-full" style={{ background: z.color }} />
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-white/[0.06]">
        <table className="w-full text-left text-[13.5px]">
          <thead className="bg-white/[0.03] text-[11.5px] font-semibold text-ink-400">
            <tr>
              <th className="px-3.5 py-2.5">Zone</th>
              <th className="px-3.5 py-2.5 text-right">Bereich{unit ? ` (${unit})` : ''}</th>
              <th className="hidden px-3.5 py-2.5 sm:table-cell">Wofür</th>
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => {
              const on = current != null && current >= Math.min(z.lo, z.hi) && current <= Math.max(z.lo, z.hi);
              return (
                <tr key={z.id} className={cx('border-t border-white/[0.05]', on && 'bg-white/[0.05]')}>
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-7 min-w-9 place-items-center rounded-lg px-1.5 text-[11.5px] font-extrabold text-ink-900" style={{ background: z.color }}>
                        {z.id}
                      </span>
                      <span className="font-semibold text-white">{z.name}</span>
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap text-white tabular">{format(z)}</td>
                  <td className="hidden px-3.5 py-2.5 text-ink-400 sm:table-cell">{z.desc}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Single-series line chart with crosshair tooltip and a highlighted point
// ---------------------------------------------------------------------------
export function LineChart({
  xs,
  ys,
  color,
  xLabel,
  yLabel,
  fmtX = (v) => fmtNum(v),
  fmtY = (v) => fmtNum(v, 1),
  marker,
  height = 220,
  yZero,
}: {
  xs: number[];
  ys: number[];
  color: string;
  xLabel: string;
  yLabel: string;
  fmtX?: (v: number) => string;
  fmtY?: (v: number) => string;
  marker?: { x: number; y: number; label?: string };
  height?: number;
  yZero?: boolean;
}) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const m = { l: 44, r: 14, t: 14, b: 34 };
  const w = Math.max(10, width - m.l - m.r);
  const h = height - m.t - m.b;
  const [x0, x1] = [xs[0], xs[xs.length - 1]];
  const [y0, y1] = useMemo(() => {
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    return niceDomain(yZero ? 0 : lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08, 4);
  }, [ys, yZero]);
  const sx = (v: number) => m.l + ((v - x0) / (x1 - x0 || 1)) * w;
  const sy = (v: number) => m.t + h - ((v - y0) / (y1 - y0 || 1)) * h;
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join('');
  const area = `${d}L${sx(x1).toFixed(1)},${sy(y0).toFixed(1)}L${sx(x0).toFixed(1)},${sy(y0).toFixed(1)}Z`;
  const xt = niceTicks(x0, x1, Math.max(3, Math.floor(w / 90)));
  const yt = niceTicks(y0, y1, 4);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const v = x0 + ((px - m.l) / w) * (x1 - x0);
    let best = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - v) < Math.abs(xs[best] - v)) best = i;
    setHover(best);
  };
  const hi = hover != null ? { x: xs[hover], y: ys[hover] } : null;
  const gid = `lc-${color.replace('#', '')}`;

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} className="block touch-pan-y" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`${yLabel} über ${xLabel}`}>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.22" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {yt.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={m.l + w} y1={sy(t)} y2={sy(t)} stroke="rgba(255,255,255,0.06)" />
              <text x={m.l - 8} y={sy(t)} dy="0.32em" textAnchor="end" className="fill-ink-500 text-[11px] tabular">
                {fmtY(t)}
              </text>
            </g>
          ))}
          {xt.map((t) => (
            <text key={t} x={sx(t)} y={m.t + h + 18} textAnchor="middle" className="fill-ink-500 text-[11px] tabular">
              {fmtX(t)}
            </text>
          ))}
          <text x={m.l + w} y={height - 2} textAnchor="end" className="fill-ink-500 text-[10.5px]">
            {xLabel}
          </text>
          <text x={m.l} y={9} textAnchor="start" className="fill-ink-500 text-[10.5px]">
            {yLabel}
          </text>
          <path d={area} fill={`url(#${gid})`} />
          <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {marker && (
            <g>
              <line x1={sx(marker.x)} x2={sx(marker.x)} y1={sy(marker.y)} y2={m.t + h} stroke={color} strokeOpacity={0.5} strokeDasharray="3 3" />
              <circle cx={sx(marker.x)} cy={sy(marker.y)} r={6} fill={color} stroke="#0b111c" strokeWidth={2} />
              {marker.label && (
                <text x={sx(marker.x) + (sx(marker.x) > m.l + w - 120 ? -10 : 10)} y={sy(marker.y) - 10} textAnchor={sx(marker.x) > m.l + w - 120 ? 'end' : 'start'} className="fill-white text-[12px] font-bold">
                  {marker.label}
                </text>
              )}
            </g>
          )}
          {hi && (
            <g pointerEvents="none">
              <line x1={sx(hi.x)} x2={sx(hi.x)} y1={m.t} y2={m.t + h} stroke="rgba(255,255,255,0.35)" />
              <circle cx={sx(hi.x)} cy={sy(hi.y)} r={4.5} fill="#fff" stroke={color} strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {hi && (
        <div
          className="pointer-events-none absolute top-1 z-10 rounded-lg border border-white/10 bg-ink-900/95 px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-xl"
          style={{ left: Math.min(Math.max(sx(hi.x) - 60, 0), Math.max(0, width - 130)) }}
        >
          <div className="text-ink-400">
            {xLabel}: <b className="text-white tabular">{fmtX(hi.x)}</b>
          </div>
          <div className="text-ink-400">
            {yLabel}: <b className="text-white tabular">{fmtY(hi.y)}</b>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Horizontal bar list (one measure, one colour, direct labels + hover)
// ---------------------------------------------------------------------------
export function BarList({ items, color, format, unit }: { items: { id: string; label: string; value: number; hint?: string }[]; color: string; format: (v: number) => string; unit?: string }) {
  const max = Math.max(...items.map((i) => i.value), 1e-9);
  const [hover, setHover] = useState<string | null>(null);
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((it) => (
        <li
          key={it.id}
          className="group"
          onPointerEnter={() => setHover(it.id)}
          onPointerLeave={() => setHover(null)}
          title={it.hint ? `${it.label}: ${format(it.value)}${unit ? ` ${unit}` : ''} – ${it.hint}` : undefined}
        >
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className={cx('truncate font-semibold transition-colors', hover === it.id ? 'text-white' : 'text-ink-200')}>{it.label}</span>
            <span className="shrink-0 font-bold text-white tabular">
              {format(it.value)}
              {unit && <span className="ml-1 text-[11.5px] font-semibold text-ink-400">{unit}</span>}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/[0.05]">
            <div className="h-full rounded-full transition-[width,filter] duration-500" style={{ width: `${Math.max(1.5, (it.value / max) * 100)}%`, background: color, filter: hover && hover !== it.id ? 'brightness(0.7)' : undefined }} />
          </div>
          {it.hint && <div className="mt-1 text-[11.5px] text-ink-500">{it.hint}</div>}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
//  Standard race skeletons for calculations without a concrete race
// ---------------------------------------------------------------------------
export const STD_CATS: DistanceCat[] = ['sprint', 'olympic', 'middle', 'long'];

export function standardRace(cat: DistanceCat, km?: { swim: number; bike: number; run: number }): Pick<Race, 'cat' | 'swim' | 'bike' | 'run' | 'climate'> {
  const base = {
    sprint: { swim: 0.75, bike: 20, run: 5, bElev: 120, rElev: 20 },
    olympic: { swim: 1.5, bike: 40, run: 10, bElev: 280, rElev: 40 },
    middle: { swim: 1.9, bike: 90, run: 21.1, bElev: 750, rElev: 90 },
    long: { swim: 3.8, bike: 180, run: 42.2, bElev: 1500, rElev: 150 },
    extreme: { swim: 3.8, bike: 180, run: 42.2, bElev: 3500, rElev: 1200 },
  }[cat];
  const k = km ?? base;
  return {
    cat,
    swim: { km: k.swim, venue: 'see', water: 'See', temp: 21 },
    bike: { km: k.bike, elev: Math.round((base.bElev * k.bike) / base.bike), profile: 'wellig' },
    run: { km: k.run, elev: Math.round((base.rElev * k.run) / base.run), profile: 'flach' },
    climate: { air: 21, wind: 2, humidity: 2 },
  };
}
