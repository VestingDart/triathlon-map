import { useEffect, useMemo, useState } from 'react';
import { Coffee, CupSoda, Droplet, GlassWater, ListChecks, Milk, Pill, Utensils } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DurationField, NumberField, Segmented, Slider, Switch } from '@/components/ui/inputs';
import { cx } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import type { DistanceCat } from '@/types';
import { buildPlan, recommendedCarbs, type FuelEvent } from '@/lib/nutrition';
import { CAT_META, DISCIPLINE_HEX, predictRace } from '@/lib/predict';
import { fmtDuration, fmtNum } from '@/lib/format';
import { useElementSize } from '@/lib/hooks';
import { InputGroup, Note, Panel, ResultTile, STD_CATS, ToolLayout, standardRace } from './common';

export const ITEM_META: Record<FuelEvent['item'], { icon: LucideIcon; color: string; label: string }> = {
  flasche: { icon: Milk, color: '#38bdf8', label: 'Flasche Iso' },
  gel: { icon: Pill, color: '#facc15', label: 'Gel' },
  'koffein-gel': { icon: Coffee, color: '#f97316', label: 'Koffein-Gel' },
  riegel: { icon: Utensils, color: '#a3e635', label: 'Riegel' },
  wasser: { icon: GlassWater, color: '#94a3b8', label: 'Wasser' },
  cola: { icon: CupSoda, color: '#f43f5e', label: 'Cola' },
  salz: { icon: Droplet, color: '#e2e8f0', label: 'Salz' },
};

/** Fuel timeline: bike and run legs, one marker per intake */
export function FuelTimeline({ events, bikeSec, runSec }: { events: FuelEvent[]; bikeSec: number; runSec: number }) {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const total = bikeSec + runSec;
  const x = (t: number) => (t / total) * width;
  // stack markers that would overlap into rows
  const placed = useMemo(() => {
    const lastX: number[] = [];
    return events.map((e) => {
      const px = (e.at / total) * (width || 1);
      let row = lastX.findIndex((lx) => px - lx >= 20);
      if (row === -1) {
        row = lastX.length;
        lastX.push(px);
      } else lastX[row] = px;
      return { e, row };
    });
  }, [events, total, width]);
  const rows = Math.max(1, ...placed.map((p) => p.row + 1));
  const ev = hover != null ? events[hover] : null;
  return (
    <div ref={ref} className="relative w-full select-none">
      <div className="relative" style={{ height: rows * 24 + 6 }}>
        {width > 0 &&
          placed.map(({ e, row }, i) => {
            const M = ITEM_META[e.item];
            const Icon = M.icon;
            return (
              <button
                key={i}
                type="button"
                aria-label={`${fmtDuration(e.at)}: ${e.label}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className={cx('absolute grid h-[22px] w-[22px] -translate-x-1/2 place-items-center rounded-full border-2 border-ink-900 transition-transform', hover === i && 'z-10 scale-125')}
                style={{ left: x(e.at), bottom: row * 24, background: M.color }}
              >
                <Icon size={12} strokeWidth={2.6} className="text-ink-900" />
              </button>
            );
          })}
      </div>
      <div className="mt-1.5 flex h-8 gap-[2px] overflow-hidden rounded-lg text-[11.5px] font-bold">
        <div className="flex items-center px-2.5 text-ink-900" style={{ width: `${(bikeSec / total) * 100}%`, background: DISCIPLINE_HEX.bike }}>
          Rad · {fmtDuration(bikeSec, { noSeconds: true })}
        </div>
        <div className="flex items-center px-2.5 text-ink-900" style={{ width: `${(runSec / total) * 100}%`, background: DISCIPLINE_HEX.run }}>
          Lauf
        </div>
      </div>
      {ev && (
        <div
          className="pointer-events-none absolute -top-11 z-20 rounded-lg border border-white/10 bg-ink-900/95 px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-xl"
          style={{ left: Math.min(Math.max(0, x(ev.at) - 70), Math.max(0, width - 170)) }}
        >
          <b className="text-white tabular">{fmtDuration(ev.at, { forceHours: true })}</b> <span className="text-ink-300">· {ev.label}</span>
          {ev.carbs > 0 && <span className="text-ink-400"> · {ev.carbs} g KH</span>}
        </div>
      )}
    </div>
  );
}

export default function NutritionTool() {
  const profile = useApp((s) => s.profile);
  const n = useApp((s) => s.nutrition);
  const setN = useApp((s) => s.setNutrition);
  const [cat, setCat] = useState<DistanceCat>(STD_CATS.includes(profile.favoriteCat) && profile.favoriteCat !== 'sprint' ? profile.favoriteCat : 'middle');
  const pred = useMemo(() => predictRace(standardRace(cat), profile), [cat, profile]);
  const [bikeSec, setBikeSec] = useState(Math.round(pred.bike));
  const [runSec, setRunSec] = useState(Math.round(pred.run));
  useEffect(() => {
    setBikeSec(Math.round(pred.bike));
    setRunSec(Math.round(pred.run));
  }, [pred.bike, pred.run]);

  const plan = useMemo(() => buildPlan({ bikeSec, runSec, ...n }), [bikeSec, runSec, n]);
  const rec = recommendedCarbs((bikeSec + runSec + pred.swim) / 3600);
  const inRange = n.carbsPerHour >= rec.min && n.carbsPerHour <= rec.max;
  const caffeineGels = plan.events.filter((e) => e.item === 'koffein-gel').length;

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="Rennen">
            <Segmented<DistanceCat> full size="sm" value={cat} onChange={setCat} options={STD_CATS.map((c) => ({ value: c, label: CAT_META[c].short }))} />
            <div className="grid grid-cols-2 gap-2">
              <DurationField label="Radzeit" value={bikeSec} onChange={setBikeSec} />
              <DurationField label="Laufzeit" value={runSec} onChange={setRunSec} />
            </div>
          </InputGroup>
          <InputGroup title="Ziele pro Stunde">
            <Slider
              label="Kohlenhydrate"
              min={20}
              max={120}
              step={5}
              value={n.carbsPerHour}
              onChange={(v) => setN({ carbsPerHour: v })}
              color="#facc15"
              format={(v) => `${v} g/h`}
              hint={<span className={inRange ? 'text-ink-400' : 'text-amber-300'}>{rec.note}</span>}
            />
            <Slider label="Flüssigkeit" min={300} max={1400} step={50} value={n.fluidPerHour} onChange={(v) => setN({ fluidPerHour: v })} color="#38bdf8" format={(v) => `${fmtNum(v)} ml/h`} hint="Tipp: Mit dem Schweißraten-Rechner individuell bestimmen." />
            <Slider label="Natrium" min={200} max={1500} step={50} value={n.sodiumPerLiter} onChange={(v) => setN({ sodiumPerLiter: v })} color="#e2e8f0" format={(v) => `${fmtNum(v)} mg/l`} />
          </InputGroup>
          <InputGroup title="Produkte">
            <div className="grid grid-cols-3 gap-2">
              <NumberField compact label="Gel" unit="g" step={5} min={10} max={60} value={n.gelCarbs} onChange={(v) => setN({ gelCarbs: v })} />
              <NumberField compact label="Flasche" unit="g" step={5} min={0} max={150} value={n.bottleCarbs} onChange={(v) => setN({ bottleCarbs: v })} />
              <NumberField compact label="Volumen" unit="ml" step={50} min={400} max={1000} value={n.bottleMl} onChange={(v) => setN({ bottleMl: v })} />
            </div>
            <Switch checked={n.caffeine} onChange={(v) => setN({ caffeine: v })} label="Koffein einplanen" description="Koffein-Gels in der zweiten Rennhälfte" />
          </InputGroup>
        </>
      }
    >
      <Panel>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <ResultTile label="Kohlenhydrate" value={fmtNum(plan.totalCarbs)} unit="g" color="#facc15" sub={`Rad ${fmtNum(plan.perHourBike.carbs)} g/h · Lauf ${fmtNum(plan.perHourRun.carbs)} g/h`} />
          <ResultTile label="Flüssigkeit" value={fmtNum(plan.totalFluid / 1000, 1)} unit="l" color="#38bdf8" sub={`Rad ${fmtNum(plan.perHourBike.fluid)} · Lauf ${fmtNum(plan.perHourRun.fluid)} ml/h`} />
          <ResultTile label="Natrium" value={fmtNum(plan.totalSodium / 1000, 1)} unit="g" color="#e2e8f0" sub={`≈ ${fmtNum(plan.totalSodium / 390, 0)} g Kochsalz`} />
          <ResultTile label="Rennzeit (ohne Swim)" value={fmtDuration(bikeSec + runSec, { noSeconds: true })} unit="h" sub={`+ Swim ca. ${fmtDuration(pred.swim, { noSeconds: pred.swim >= 3600 })}`} />
        </div>
      </Panel>

      <Panel title="Verpflegungs-Zeitleiste" sub="Ab Radstart – fahre über die Symbole">
        <div className="pt-8">
          <FuelTimeline events={plan.events} bikeSec={bikeSec} runSec={runSec} />
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5">
          {(Object.keys(ITEM_META) as FuelEvent['item'][])
            .filter((k) => plan.events.some((e) => e.item === k))
            .map((k) => {
              const M = ITEM_META[k];
              const Icon = M.icon;
              return (
                <span key={k} className="inline-flex items-center gap-1.5 text-[12px] text-ink-300">
                  <span className="grid h-[18px] w-[18px] place-items-center rounded-full" style={{ background: M.color }}>
                    <Icon size={10} strokeWidth={2.8} className="text-ink-900" />
                  </span>
                  {M.label}
                </span>
              );
            })}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Einkaufsliste" icon={ListChecks}>
          <ul className="flex flex-col gap-2 text-[14px]">
            <li className="flex items-center justify-between rounded-xl bg-white/[0.035] px-3.5 py-2.5">
              <span className="text-ink-200">Gels à {n.gelCarbs} g</span>
              <b className="text-white tabular">
                {plan.gels - caffeineGels}
                {caffeineGels > 0 && <span className="ml-1 text-[12px] font-semibold text-ink-400">+ {caffeineGels} mit Koffein</span>}
              </b>
            </li>
            <li className="flex items-center justify-between rounded-xl bg-white/[0.035] px-3.5 py-2.5">
              <span className="text-ink-200">Flaschen Iso ({n.bottleMl} ml, {n.bottleCarbs} g)</span>
              <b className="text-white tabular">{plan.bottles}</b>
            </li>
            {plan.bars > 0 && (
              <li className="flex items-center justify-between rounded-xl bg-white/[0.035] px-3.5 py-2.5">
                <span className="text-ink-200">Riegel</span>
                <b className="text-white tabular">{plan.bars}</b>
              </li>
            )}
            <li className="flex items-center justify-between rounded-xl bg-white/[0.035] px-3.5 py-2.5">
              <span className="text-ink-200">Salztabletten / Elektrolyte</span>
              <b className="text-white tabular">nach Bedarf</b>
            </li>
          </ul>
          <p className="hint mt-3">Plus 1–2 Reserve-Gels in der Trikottasche. Am Wettkampf nur testen, was im Training funktioniert hat.</p>
        </Panel>
        <Panel title="Ablauf" icon={Utensils}>
          <div className="no-scrollbar max-h-[300px] overflow-y-auto pr-1">
            <table className="w-full text-[13px]">
              <tbody>
                {plan.events.map((e, i) => {
                  const M = ITEM_META[e.item];
                  return (
                    <tr key={i} className="border-t border-white/[0.05] first:border-0">
                      <td className="py-2 pr-3 font-semibold whitespace-nowrap text-white tabular">{fmtDuration(e.at, { forceHours: true })}</td>
                      <td className="py-2 pr-3">
                        <span className="inline-flex items-center gap-2 text-ink-200">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: M.color }} />
                          {e.label}
                        </span>
                      </td>
                      <td className="py-2 text-right whitespace-nowrap text-ink-400 tabular">{e.carbs > 0 ? `${e.carbs} g` : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
      <Note>Regelbasierter Plan nach sportwissenschaftlichen Richtwerten (z. B. 60–90 g KH/h bei langen Belastungen). Darm-Training ist entscheidend – steigere hohe Mengen schrittweise im Training.</Note>
    </ToolLayout>
  );
}
