import { useState } from 'react';
import { useElementSize } from '@/lib/hooks';
import { CHART_HEX } from '@/lib/predict';
import { fmtDuration, fmtNum } from '@/lib/format';
import { cx } from '@/components/ui/primitives';

export type SplitId = 'swim' | 't1' | 'bike' | 't2' | 'run';
export interface SplitPart {
  id: SplitId;
  label: string;
  value: number; // seconds
}

const COLOR: Record<SplitId, string> = { swim: CHART_HEX.swim, t1: CHART_HEX.t, bike: CHART_HEX.bike, t2: CHART_HEX.t, run: CHART_HEX.run };

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const inkOn = (hex: string) => ((luminance(hex) + 0.05) / 0.05 > 1.05 / (luminance(hex) + 0.05) ? '#04070d' : '#ffffff');

/** Tall segmented bar: one whole (race time) split into its parts */
export function SplitBar({ parts, className, format = (s) => fmtDuration(s) }: { parts: SplitPart[]; className?: string; format?: (s: number) => string }) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const [hover, setHover] = useState<SplitId | null>(null);
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  const gap = 2;
  const usable = Math.max(0, size.width - gap * (parts.filter((p) => p.value > 0).length - 1));
  const hovered = parts.find((p) => p.id === hover);
  let offset = 0;
  return (
    <div className={cx('w-full', className)}>
      <div ref={ref} className="relative h-7 w-full" role="list" aria-label="Zeitaufteilung">
        {size.width > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => {
              const w = (p.value / total) * usable;
              const left = offset;
              offset += w + gap;
              const text = format(p.value);
              const fits = w >= text.length * 6.6 + 14;
              const c = COLOR[p.id];
              return (
                <div
                  key={p.id}
                  role="listitem"
                  tabIndex={0}
                  aria-label={`${p.label}: ${text} (${fmtNum((p.value / total) * 100, 0)} %)`}
                  onPointerEnter={() => setHover(p.id)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(p.id)}
                  onBlur={() => setHover(null)}
                  className="absolute top-0 flex h-7 items-center overflow-visible rounded-[4px] outline-none transition-[filter] focus-visible:ring-2 focus-visible:ring-white/70"
                  style={{ left, width: w, background: c, filter: hover && hover !== p.id ? 'saturate(0.6) brightness(0.8)' : undefined }}
                >
                  {fits && (
                    <span className="pl-2 text-[12px] font-bold whitespace-nowrap tabular" style={{ color: inkOn(c) }}>
                      {text}
                    </span>
                  )}
                </div>
              );
            })}
        {hovered && (
          <div className="glass-strong pointer-events-none absolute -top-12 left-1/2 z-10 -translate-x-1/2 rounded-xl px-3 py-1.5 text-[12px] whitespace-nowrap">
            <span className="font-bold text-white tabular">{format(hovered.value)}</span>
            <span className="ml-2 text-ink-300">
              {hovered.label} · {fmtNum((hovered.value / total) * 100, 0)} %
            </span>
          </div>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-300">
        {parts.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR[p.id] }} />
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}
