import { useMemo, useState } from 'react';
import { useElementSize } from '@/lib/hooks';
import { fmtDate, fmtDuration, fmtNum, fmtPace, MONTHS_SHORT } from '@/lib/format';
import { niceTicks } from '@/components/charts/scales';
import { METRIC, type Metric, type SeriesPoint } from './results';

// ---------------------------------------------------------------------------
//  Progress over time for one distance and one metric: one 2 px line with
//  markers, best values filled, crosshair + tooltip on hover/focus.
// ---------------------------------------------------------------------------

export function fmtMetric(metric: Metric, v: number, short = false) {
  if (metric === 'total') return fmtDuration(v, { noSeconds: short });
  if (metric === 'bike') return `${fmtNum(v, 1)} km/h`;
  return `${fmtPace(v)} ${METRIC[metric].unit}`;
}

function fmtDelta(metric: Metric, d: number) {
  const faster = d < 0;
  const abs = Math.abs(d);
  const text = metric === 'total' ? fmtDuration(abs) : metric === 'bike' ? `${fmtNum(abs, 1)} km/h` : `${fmtPace(abs)} ${METRIC[metric].unit}`;
  if (abs < (metric === 'bike' ? 0.05 : 0.5)) return { text: 'gleich schnell', faster: null as boolean | null };
  return { text: `${faster ? '−' : '+'}${text} ${faster ? 'schneller' : 'langsamer'}`, faster };
}

const H = 250;
const M = { top: 22, right: 18, bottom: 30, left: 58 };

export function ProgressChart({ points, metric, color }: { points: SeriesPoint[]; metric: Metric; color: string }) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const w = Math.max(0, size.width);
  const iw = Math.max(1, w - M.left - M.right);
  const ih = H - M.top - M.bottom;

  const model = useMemo(() => {
    if (points.length < 2) return null;
    const xs = points.map((p) => p.date.getTime());
    let x0 = Math.min(...xs);
    let x1 = Math.max(...xs);
    const padX = Math.max((x1 - x0) * 0.06, 20 * 86_400_000);
    x0 -= padX;
    x1 += padX;
    // ticks in minutes for race times, in seconds for paces, km/h for the bike
    const scale = metric === 'total' ? 60 : 1;
    const vs = points.map((p) => p.value / scale);
    const lo = Math.min(...vs);
    const hi = Math.max(...vs);
    const pad = Math.max((hi - lo) * 0.18, metric === 'bike' ? 0.5 : metric === 'total' ? 2 : 2);
    let ticks = niceTicks(lo - pad, hi + pad, 4);
    if (metric !== 'bike') ticks = ticks.filter((t) => Number.isInteger(t));
    const y0 = Math.min(lo - pad, ticks[0] ?? lo);
    const y1 = Math.max(hi + pad, ticks[ticks.length - 1] ?? hi);
    // x ticks: years for long spans, quarters otherwise
    const span = x1 - x0;
    const xt: { t: number; label: string }[] = [];
    const a = new Date(x0);
    const b = new Date(x1);
    if (span > 2.2 * 365 * 86_400_000) {
      for (let y = a.getFullYear() + 1; y <= b.getFullYear(); y++) xt.push({ t: new Date(y, 0, 1).getTime(), label: String(y) });
    } else {
      const step = span > 400 * 86_400_000 ? 6 : span > 160 * 86_400_000 ? 3 : 1;
      const d = new Date(a.getFullYear(), Math.ceil((a.getMonth() + 1) / step) * step, 1);
      for (; d.getTime() <= x1; d.setMonth(d.getMonth() + step))
        xt.push({ t: d.getTime(), label: d.getMonth() === 0 ? String(d.getFullYear()) : `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` });
    }
    return { x0, x1, y0, y1, ticks, xt, scale };
  }, [points, metric]);

  if (!model) return null;
  const sx = (t: number) => M.left + ((t - model.x0) / (model.x1 - model.x0)) * iw;
  const sy = (v: number) => M.top + (1 - (v / model.scale - model.y0) / (model.y1 - model.y0)) * ih;
  const pts = points.map((p) => ({ ...p, x: sx(p.date.getTime()), y: sy(p.value) }));
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
  const h = hover != null ? pts[hover] : null;
  const tickLabel = (t: number) => (metric === 'total' ? fmtDuration(t * 60, { noSeconds: true }) : metric === 'bike' ? fmtNum(t, 0) : fmtPace(t));
  const best = pts.reduce((b, p) => (b == null || (METRIC[metric].higherIsBetter ? p.value > b.value : p.value < b.value) ? p : b), null as (typeof pts)[number] | null);

  const nearest = (clientX: number, rect: DOMRect) => {
    const x = clientX - rect.left;
    let bi = 0;
    let bd = Infinity;
    pts.forEach((p, i) => {
      const d = Math.abs(p.x - x);
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    return bi;
  };

  return (
    <div ref={ref} className="relative w-full select-none">
      {w > 0 && (
        <svg
          width={w}
          height={H}
          className="block touch-pan-y outline-none"
          role="img"
          aria-label={`Entwicklung ${METRIC[metric].label}: ${points.map((p) => `${fmtDate(p.date, 'medium')} ${fmtMetric(metric, p.value)}`).join(', ')}`}
          tabIndex={0}
          onPointerMove={(e) => setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover(pts.length - 1)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setHover((v) => Math.max(0, (v ?? pts.length) - 1));
            if (e.key === 'ArrowRight') setHover((v) => Math.min(pts.length - 1, (v ?? -1) + 1));
          }}
        >
          {/* grid + y labels */}
          {model.ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={w - M.right} y1={sy(t * model.scale)} y2={sy(t * model.scale)} stroke="rgb(255 255 255 / 0.06)" />
              <text x={M.left - 10} y={sy(t * model.scale)} dy="0.32em" textAnchor="end" className="fill-ink-400 text-[11px] tabular">
                {tickLabel(t)}
              </text>
            </g>
          ))}
          {model.xt.map((t) => (
            <text key={t.t} x={sx(t.t)} y={H - 8} textAnchor="middle" className="fill-ink-400 text-[11px]">
              {t.label}
            </text>
          ))}
          <line x1={M.left} x2={w - M.right} y1={H - M.bottom} y2={H - M.bottom} stroke="rgb(255 255 255 / 0.12)" />

          {/* crosshair */}
          {h && <line x1={h.x} x2={h.x} y1={M.top - 6} y2={H - M.bottom} stroke="rgb(255 255 255 / 0.25)" strokeDasharray="3 3" />}

          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((p, i) => (
            <circle
              key={p.result.id}
              cx={p.x}
              cy={p.y}
              r={hover === i ? 6.5 : 5}
              fill={p.pb ? color : '#0b0f17'}
              stroke={p.pb ? '#0b0f17' : color}
              strokeWidth={2}
              style={{ transition: 'r 120ms' }}
            />
          ))}
          {best && !h && (
            <text x={best.x} y={best.y - 12} textAnchor="middle" className="fill-ink-200 text-[11px] font-semibold">
              Bestwert
            </text>
          )}
        </svg>
      )}
      {h && (
        <div
          className="glass-strong pointer-events-none absolute z-10 w-[232px] rounded-xl px-3 py-2 text-[12px]"
          style={{ left: h.x + 16 + 232 <= w ? h.x + 16 : Math.max(0, h.x - 16 - 232), top: Math.min(Math.max(0, h.y - 46), H - M.bottom - 96) }}
        >
          <div className="font-semibold text-white">{h.result.name}</div>
          <div className="text-ink-400">{fmtDate(h.date, 'medium')}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-[18px] font-bold text-white tabular">{fmtMetric(metric, h.value)}</span>
            {h.pb && <span className="text-[11px] font-bold text-ink-200">Bestwert damals</span>}
          </div>
          {h.delta != null && (
            <div className="text-ink-300 tabular">
              {fmtDelta(metric, h.delta).text} <span className="text-ink-500">als davor</span>
            </div>
          )}
        </div>
      )}
      <p className="mt-1 text-[11.5px] text-ink-500">
        {METRIC[metric].higherIsBetter ? 'Höher ist schneller.' : 'Tiefer ist schneller.'} Gefüllte Punkte: neuer Bestwert zum Zeitpunkt des Rennens.
      </p>
    </div>
  );
}
