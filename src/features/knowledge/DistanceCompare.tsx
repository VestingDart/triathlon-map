import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Ruler } from 'lucide-react';
import { Card, cx } from '@/components/ui/primitives';
import { Segmented } from '@/components/ui/inputs';
import { DISTANCES } from '@/data/knowledge';
import { CHART_HEX, predictRace } from '@/lib/predict';
import { standardRace } from '@/features/tools/common';
import { useApp } from '@/store/app';
import { fmtDuration } from '@/lib/format';
import { hrefFor } from '@/lib/hooks';
import type { DistanceCat } from '@/types';

// ---------------------------------------------------------------------------
//  Distances side by side: absolute kilometres on one shared axis, or how the
//  race time splits up – computed from the athlete's own profile.
// ---------------------------------------------------------------------------

type Mode = 'km' | 'time';
type Seg = 'swim' | 't1' | 'bike' | 't2' | 'run';

const ROWS: { name: string; cat: DistanceCat; swim: number; bike: number; run: number }[] = [
  { name: 'Super-Sprint', cat: 'sprint', swim: 0.4, bike: 10, run: 2.5 },
  { name: 'Sprint', cat: 'sprint', swim: 0.75, bike: 20, run: 5 },
  { name: 'Olympisch', cat: 'olympic', swim: 1.5, bike: 40, run: 10 },
  { name: 'Mitteldistanz', cat: 'middle', swim: 1.9, bike: 90, run: 21.1 },
  { name: 'Langdistanz', cat: 'long', swim: 3.8, bike: 180, run: 42.2 },
];

const AXIS_MAX = 230;
const TICKS = [0, 50, 100, 150, 200];
const SEG_COLOR: Record<Seg, string> = { swim: CHART_HEX.swim, t1: CHART_HEX.t, bike: CHART_HEX.bike, t2: CHART_HEX.t, run: CHART_HEX.run };
const SEG_LABEL: Record<Seg, string> = { swim: 'Schwimmen', t1: 'Wechsel 1', bike: 'Rad', t2: 'Wechsel 2', run: 'Laufen' };
const nfKm = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const nfPct = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const km = (v: number) => `${nfKm.format(v)} km`;
const hours = (sec: number) => `${fmtDuration(sec, { noSeconds: true })} h`;

interface Part {
  id: Seg;
  value: number; // km or seconds
  share: number; // of the row total, 0..1
  width: number; // % of the track
}

export function DistanceCompare() {
  const profile = useApp((s) => s.profile);
  const [mode, setMode] = useState<Mode>('km');
  const [hover, setHover] = useState<{ row: number; seg: Seg } | null>(null);

  const rows = useMemo(
    () =>
      ROWS.map((r, i) => {
        const pred = predictRace(standardRace(r.cat, { swim: r.swim, bike: r.bike, run: r.run }), profile);
        const totalKm = r.swim + r.bike + r.run;
        const kmParts: Part[] = (['swim', 'bike', 'run'] as const).map((id) => ({ id, value: r[id], share: r[id] / totalKm, width: (r[id] / AXIS_MAX) * 100 }));
        const timeParts: Part[] = (['swim', 't1', 'bike', 't2', 'run'] as const).map((id) => ({
          id,
          value: pred[id],
          share: pred[id] / pred.total,
          width: (pred[id] / pred.total) * 100,
        }));
        return { ...r, note: DISTANCES[i]?.note ?? '', totalKm, total: pred.total, kmParts, timeParts };
      }),
    [profile],
  );

  const legend: Seg[] = mode === 'km' ? ['swim', 'bike', 'run'] : ['swim', 'bike', 'run', 't1'];

  return (
    <Card
      title="Die Distanzen im Vergleich"
      subtitle={mode === 'km' ? 'Kilometer auf einer gemeinsamen Achse' : 'So verteilt sich deine Zeit – berechnet aus deinem Profil'}
      icon={Ruler}
      accent="#93c5fd"
      action={
        <Segmented
          size="sm"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setHover(null);
          }}
          options={[
            { value: 'km', label: 'Strecke' },
            { value: 'time', label: 'Zeit' },
          ]}
        />
      }
    >
      {/* legend */}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-300" aria-label="Legende">
        {legend.map((id) => (
          <span key={id} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: SEG_COLOR[id] }} />
            {id === 't1' ? 'Wechsel' : SEG_LABEL[id]}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-5 sm:gap-4" onMouseLeave={() => setHover(null)}>
        {rows.map((r, ri) => {
          const parts = mode === 'km' ? r.kmParts : r.timeParts;
          const aria =
            mode === 'km'
              ? `${r.name}: ${km(r.swim)} Schwimmen, ${km(r.bike)} Rad, ${km(r.run)} Laufen`
              : `${r.name}: etwa ${hours(r.total)}, davon ${parts.map((p) => `${SEG_LABEL[p.id]} ${nfPct.format(p.share * 100)} %`).join(', ')}`;
          return (
            <div key={r.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[200px_minmax(0,1fr)_84px]">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-white">{r.name}</div>
                <div className="hidden truncate text-[12px] text-ink-400 sm:block">{r.note}</div>
              </div>

              <div className="relative col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
                <div className="relative h-3.5" role="img" aria-label={aria}>
                  {mode === 'km' &&
                    TICKS.map((t) => <span key={t} className="absolute -top-1.5 -bottom-1.5 w-px bg-white/[0.06]" style={{ left: `${(t / AXIS_MAX) * 100}%` }} aria-hidden />)}
                  <motion.div
                    className="relative flex h-full gap-[2px]"
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, margin: '-40px' }}
                    transition={{ duration: 0.9, delay: ri * 0.08, ease: [0.16, 1, 0.3, 1] }}
                    style={{ originX: 0 }}
                  >
                    {parts.map((p, pi) => {
                      const active = hover?.row === ri && hover.seg === p.id;
                      const dim = hover && hover.row === ri && !active;
                      return (
                        <span
                          key={p.id}
                          className={cx(
                            'relative h-full shrink-0 transition-[width,opacity] duration-500 ease-out',
                            pi === parts.length - 1 ? 'rounded-l-[2px] rounded-r-[4px]' : 'rounded-[2px]',
                            dim && 'opacity-45',
                          )}
                          style={{ width: `${p.width}%`, minWidth: 3, background: SEG_COLOR[p.id] }}
                          onMouseEnter={() => setHover({ row: ri, seg: p.id })}
                        >
                          {/* larger hit target than the mark */}
                          <span className="absolute -inset-y-2.5 inset-x-0" />
                        </span>
                      );
                    })}
                  </motion.div>
                  {hover?.row === ri && <Tip row={r} parts={parts} seg={hover.seg} mode={mode} />}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-ink-400 tabular">
                  {(mode === 'km' ? r.kmParts : r.timeParts.filter((p) => p.id === 'swim' || p.id === 'bike' || p.id === 'run')).map((p) => (
                    <span key={p.id} className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: SEG_COLOR[p.id] }} aria-hidden />
                      {mode === 'km' ? km(p.value) : fmtDuration(p.value)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="col-start-2 row-start-1 text-right sm:col-start-3">
                <div className="font-display text-[19px] leading-none font-bold text-white tabular">{mode === 'km' ? km(r.totalKm) : hours(r.total)}</div>
                <div className="mt-0.5 text-[11px] text-ink-400">{mode === 'km' ? 'gesamt' : 'Prognose'}</div>
              </div>
            </div>
          );
        })}

        {mode === 'km' && (
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-[200px_minmax(0,1fr)_84px]" aria-hidden>
            <span className="hidden sm:block" />
            <div className="relative h-4 text-[11px] text-ink-500 tabular">
              {TICKS.map((t) => (
                <span key={t} className="absolute top-0 -translate-x-1/2" style={{ left: `${(t / AXIS_MAX) * 100}%` }}>
                  {t === 0 ? '0' : `${t} km`}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <p className="hint mt-5">
        {mode === 'km' ? (
          'Schwimmen ist auf jeder Distanz der kürzeste Teil – gemessen an der Strecke nur rund 2–3 %.'
        ) : (
          <>
            Die Zeiten stammen aus deinem Profil (Schwimm-Schwelle, FTP, Lauftempo) für flache Standardstrecken.{' '}
            <a href={hrefFor('profil')} className="font-semibold text-ink-200 underline decoration-white/20 underline-offset-2 hover:text-white">
              Profil anpassen
            </a>
          </>
        )}
      </p>
    </Card>
  );
}

function Tip({ row, parts, seg, mode }: { row: { name: string }; parts: Part[]; seg: Seg; mode: Mode }) {
  let left = 0;
  let part: Part | undefined;
  for (const p of parts) {
    if (p.id === seg) {
      part = p;
      break;
    }
    left += p.width;
  }
  if (!part) return null;
  const center = left + part.width / 2;
  const anchor = center < 22 ? 'left' : center > 78 ? 'right' : 'center';
  return (
    <div
      className={cx(
        'pointer-events-none absolute bottom-full z-20 mb-2.5 rounded-xl border border-white/10 bg-ink-850/95 px-3 py-2 text-[12px] whitespace-nowrap shadow-xl backdrop-blur',
        anchor === 'center' && '-translate-x-1/2',
        anchor === 'right' && '-translate-x-full',
      )}
      style={{ left: `${anchor === 'left' ? left : anchor === 'right' ? left + part.width : center}%` }}
      role="tooltip"
    >
      <div className="flex items-center gap-1.5 font-semibold text-white">
        <span className="h-2 w-2 rounded-[2px]" style={{ background: SEG_COLOR[seg] }} />
        {SEG_LABEL[seg]} · {row.name}
      </div>
      <div className="mt-0.5 text-ink-300 tabular">
        {mode === 'km' ? km(part.value) : fmtDuration(part.value)} · {nfPct.format(part.share * 100)} % {mode === 'km' ? 'der Strecke' : 'der Zeit'}
      </div>
    </div>
  );
}
