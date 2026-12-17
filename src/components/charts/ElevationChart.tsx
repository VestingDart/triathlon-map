import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useElementSize } from '@/lib/hooks';
import { fmtNum } from '@/lib/format';
import type { Climb } from '@/lib/climbs';
import { GRADE_CLASSES, bisect, downsample, gradeClassIndex, gradeSeries, niceDomain, niceTicks } from './scales';
import { cx } from '@/components/ui/primitives';

export interface ElevationChartProps {
  dist: number[];
  ele: number[];
  height?: number;
  colorByGrade?: boolean;
  color?: string;
  hoverKm?: number | null;
  onHover?: (km: number | null) => void;
  progressKm?: number | null;
  climbs?: Climb[];
  markers?: { km: number; label: string }[];
  compact?: boolean;
  showLegend?: boolean;
  className?: string;
  label?: string;
}

const CLIMB_LABEL: Record<string, string> = { HC: 'HC', '1': 'Kat. 1', '2': 'Kat. 2', '3': 'Kat. 3', '4': 'Kat. 4' };
const CLIMB_RANK: Record<string, number> = { HC: 0, '1': 1, '2': 2, '3': 3, '4': 4 };

/** Category labels that do not collide: hardest climbs claim their spot first */
function climbLabels(climbs: Climb[] | undefined, x: (km: number) => number, minX: number, maxX: number) {
  if (!climbs?.length) return [];
  const order = climbs.filter((c) => c.category).sort((a, b) => CLIMB_RANK[a.category!] - CLIMB_RANK[b.category!] || b.score - a.score);
  const placed: { key: number; x: number; text: string; l: number; r: number }[] = [];
  for (const c of order) {
    const text = CLIMB_LABEL[c.category!];
    const half = text.length * 3.3 + 3; // ~6.6 px per glyph at 10.5 px bold, plus a little air
    const cx = Math.min(maxX - half, Math.max(minX + half, x((c.startKm + c.endKm) / 2)));
    const l = cx - half;
    const r = cx + half;
    if (placed.some((p) => l < p.r && r > p.l)) continue;
    placed.push({ key: c.startKm, x: cx, text, l, r });
  }
  return placed;
}

export function ElevationChart({
  dist,
  ele,
  height = 220,
  colorByGrade = true,
  color = '#2ee6ff',
  hoverKm,
  onHover,
  progressKm,
  climbs,
  markers,
  compact,
  showLegend = true,
  className,
  label = 'Höhenprofil',
}: ElevationChartProps) {
  const [wrapRef, size] = useElementSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/:/g, '');
  const [localKm, setLocalKm] = useState<number | null>(null);
  const width = size.width;
  const m = compact ? { l: 0, r: 0, t: 6, b: 0 } : { l: 46, r: 14, t: 18, b: 28 };
  const pw = Math.max(10, width - m.l - m.r);
  const ph = Math.max(10, height - m.t - m.b);
  const total = dist[dist.length - 1] || 1;

  const grades = useMemo(() => gradeSeries(dist, ele, 0.5), [dist, ele]);

  const model = useMemo(() => {
    if (!width || dist.length < 2) return null;
    const ds = downsample(dist, ele, Math.max(160, Math.round(pw * 1.1)));
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of ele) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    // keep a minimum vertical span so rolling courses don't look like mountain stages
    const MIN_SPAN = compact ? 160 : 300;
    if (hi - lo < MIN_SPAN) {
      const extra = (MIN_SPAN - (hi - lo)) / 2;
      const base = Math.max(0, lo - extra * 1.4);
      hi = base + Math.max(MIN_SPAN, hi - base);
      lo = base;
    }
    const pad = Math.max(10, (hi - lo) * 0.08);
    const [y0, y1] = niceDomain(lo > 0 ? Math.max(0, lo - pad) : lo - pad, hi + pad, 4);
    const x = (k: number) => m.l + (k / total) * pw;
    const y = (e: number) => m.t + ph - ((e - y0) / (y1 - y0 || 1)) * ph;
    const base = m.t + ph;
    const pts = ds.x.map((k, i) => [x(k), y(ds.y[i])] as const);
    const line = 'M' + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L');
    const area = `${line}L${pts[pts.length - 1][0].toFixed(1)},${base}L${pts[0][0].toFixed(1)},${base}Z`;
    // grade slices
    const slices: { d: string; color: string }[] = [];
    if (colorByGrade) {
      let runStart = 0;
      let cls = gradeClassIndex(grades[ds.idx[0]]);
      const flush = (from: number, to: number, c: number) => {
        const seg = pts.slice(from, to + 1);
        if (seg.length < 2) return;
        const d =
          'M' +
          seg.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L') +
          `L${seg[seg.length - 1][0].toFixed(1)},${base}L${seg[0][0].toFixed(1)},${base}Z`;
        slices.push({ d, color: GRADE_CLASSES[c].color });
      };
      for (let i = 1; i < pts.length; i++) {
        const c = gradeClassIndex(grades[ds.idx[i]]);
        if (c !== cls) {
          flush(runStart, i, cls);
          runStart = i;
          cls = c;
        }
      }
      flush(runStart, pts.length - 1, cls);
    }
    const yTicks = niceTicks(y0, y1, compact ? 2 : 4);
    const xTicks = niceTicks(0, total, Math.max(2, Math.min(8, Math.floor(pw / 80))));
    return { x, y, line, area, slices, yTicks, xTicks, base, y0, y1, lo, hi };
  }, [width, dist, ele, grades, pw, ph, total, colorByGrade, compact, m.l, m.t]);

  const activeKm = localKm ?? hoverKm ?? null;
  const active = useMemo(() => {
    if (activeKm == null || !model) return null;
    const i = bisect(dist, activeKm);
    const j = Math.min(dist.length - 1, i + 1);
    const t = dist[j] > dist[i] ? (activeKm - dist[i]) / (dist[j] - dist[i]) : 0;
    const e = ele[i] + (ele[j] - ele[i]) * Math.max(0, Math.min(1, t));
    return { km: activeKm, ele: e, grade: grades[i], x: model.x(activeKm), y: model.y(e) };
  }, [activeKm, model, dist, ele, grades]);

  const kmFromEvent = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return null;
    const px = clientX - r.left - m.l;
    return Math.max(0, Math.min(total, (px / pw) * total));
  };
  const onMove = (e: PointerEvent) => {
    const k = kmFromEvent(e.clientX);
    setLocalKm(k);
    onHover?.(k);
  };
  const onLeave = () => {
    setLocalKm(null);
    onHover?.(null);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const step = total / 50;
    const cur = localKm ?? 0;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? total : Math.max(0, Math.min(total, cur + (e.key === 'ArrowRight' ? step : -step)));
    setLocalKm(next);
    onHover?.(next);
  };

  const tipLeft = active ? Math.min(Math.max(active.x, 70), width - 70) : 0;

  return (
    <div className={cx('relative w-full select-none', className)}>
      <div ref={wrapRef} className="relative w-full" style={{ height }}>
        {model && (
          <svg
            ref={svgRef}
            width={width}
            height={height}
            className="block touch-pan-y overflow-visible outline-none"
            role="img"
            aria-label={`${label}: ${fmtNum(total, 1)} km, ${fmtNum(model.lo)}–${fmtNum(model.hi)} m. Pfeiltasten bewegen die Markierung.`}
            tabIndex={compact ? -1 : 0}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={onLeave}
            onBlur={onLeave}
            onKeyDown={onKey}
          >
            <defs>
              <linearGradient id={`fade-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#fff" stopOpacity="0.12" />
              </linearGradient>
              <mask id={`mask-${uid}`}>
                <rect x="0" y={m.t} width={width} height={ph} fill={`url(#fade-${uid})`} />
              </mask>
              <linearGradient id={`mono-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.32" />
                <stop offset="100%" stopColor={color} stopOpacity="0.02" />
              </linearGradient>
              <clipPath id={`progress-${uid}`}>
                <rect x={m.l} y={0} width={progressKm != null ? Math.max(0, model.x(progressKm) - m.l) : 0} height={height} />
              </clipPath>
            </defs>

            {/* grid */}
            {!compact &&
              model.yTicks.map((t) => (
                <g key={t}>
                  <line x1={m.l} x2={m.l + pw} y1={model.y(t)} y2={model.y(t)} stroke="rgb(255 255 255 / 0.06)" strokeWidth={1} />
                  <text x={m.l - 8} y={model.y(t)} dy="0.32em" textAnchor="end" className="fill-ink-400 text-[11px] tabular">
                    {fmtNum(t)}
                  </text>
                </g>
              ))}
            {!compact &&
              model.xTicks.map((t) => (
                <text key={t} x={model.x(t)} y={height - 8} textAnchor="middle" className="fill-ink-400 text-[11px] tabular">
                  {fmtNum(t)}
                  {t === model.xTicks[model.xTicks.length - 1] ? ' km' : ''}
                </text>
              ))}

            {/* climbs – every band is shaded, labels only where they fit (hardest climbs first) */}
            {!compact &&
              climbs
                ?.filter((c) => c.category)
                .map((c) => (
                  <rect key={c.startKm} x={model.x(c.startKm)} y={m.t} width={Math.max(2, model.x(c.endKm) - model.x(c.startKm))} height={ph} fill="rgb(255 255 255 / 0.035)" />
                ))}
            {!compact &&
              climbLabels(climbs, model.x, m.l, m.l + pw).map((l) => (
                <text key={l.key} x={l.x} y={m.t - 5} textAnchor="middle" className="fill-ink-300 text-[10.5px] font-bold">
                  {l.text}
                </text>
              ))}

            {/* area */}
            {colorByGrade ? (
              <g mask={`url(#mask-${uid})`}>
                {model.slices.map((s, i) => (
                  <path key={i} d={s.d} fill={s.color} />
                ))}
              </g>
            ) : (
              <path d={model.area} fill={`url(#mono-${uid})`} />
            )}
            <path d={model.line} fill="none" stroke={colorByGrade ? '#dfe7f5' : color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

            {/* playback progress */}
            {progressKm != null && (
              <g clipPath={`url(#progress-${uid})`}>
                <path d={model.line} fill="none" stroke="#b4ff39" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
              </g>
            )}

            {/* markers */}
            {!compact &&
              markers?.map((mk) => (
                <g key={mk.label + mk.km}>
                  <line x1={model.x(mk.km)} x2={model.x(mk.km)} y1={m.t} y2={m.t + ph} stroke="#9aa7c2" strokeWidth={1.5} strokeDasharray="6 4" />
                  <text x={model.x(mk.km) + 4} y={m.t + 10} className="fill-ink-300 text-[10.5px] font-bold">
                    {mk.label}
                  </text>
                </g>
              ))}

            {/* crosshair */}
            {active && (
              <g pointerEvents="none">
                <line x1={active.x} x2={active.x} y1={m.t} y2={m.t + ph} stroke="rgb(255 255 255 / 0.45)" strokeWidth={1} />
                <circle cx={active.x} cy={active.y} r={6} fill="#04070d" />
                <circle cx={active.x} cy={active.y} r={4.5} fill="#fff" />
              </g>
            )}
          </svg>
        )}
        {active && !compact && (
          <div
            className="glass-strong pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl px-3 py-2 text-[12px] whitespace-nowrap"
            style={{ left: tipLeft }}
          >
            <div className="flex items-baseline gap-3">
              <span className="text-[14px] font-bold text-white tabular">{fmtNum(active.ele)} m</span>
              <span className="font-semibold text-ink-200 tabular">
                {active.grade >= 0 ? '+' : ''}
                {fmtNum(active.grade, 1)} %
              </span>
            </div>
            <div className="text-ink-400 tabular">km {fmtNum(active.km, 1)}</div>
          </div>
        )}
      </div>
      {showLegend && colorByGrade && !compact && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-400" aria-label="Legende Steigung">
          {GRADE_CLASSES.map((g) => (
            <span key={g.id} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3.5 rounded-[3px]" style={{ background: g.color }} />
              {g.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Tiny decorative profile preview (values are shown as text next to it) */
export function Sparkline({
  profile,
  color = '#2ee6ff',
  height = 40,
  className,
}: {
  profile: [number, number][];
  color?: string;
  height?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const w = 200;
  const path = useMemo(() => {
    if (profile.length < 2) return null;
    const total = profile[profile.length - 1][0] || 1;
    let lo = Infinity;
    let hi = -Infinity;
    for (const [, e] of profile) {
      lo = Math.min(lo, e);
      hi = Math.max(hi, e);
    }
    const span = Math.max(30, hi - lo);
    const pts = profile.map(([k, e]) => [(k / total) * w, height - 2 - ((e - lo) / span) * (height - 6)]);
    const line = 'M' + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L');
    return { line, area: `${line}L${w},${height}L0,${height}Z` };
  }, [profile, height]);
  if (!path) return null;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={cx('block w-full', className)} style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={`sp-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path.area} fill={`url(#sp-${uid})`} />
      <path d={path.line} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
