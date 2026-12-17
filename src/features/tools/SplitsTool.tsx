import { useEffect, useMemo, useState } from 'react';
import { Clock, Gauge, Sparkles } from 'lucide-react';
import { DurationField, NumberField, Segmented, Slider } from '@/components/ui/inputs';
import { Badge, Button, cx, ScrollX } from '@/components/ui/primitives';
import { SplitBar } from '@/components/charts/SplitBar';
import { useApp } from '@/store/app';
import type { DistanceCat } from '@/types';
import { CAT_META, DISCIPLINE_HEX, SPLIT_SHARE, predictRace } from '@/lib/predict';
import { fmtDuration, fmtNum, fmtPace } from '@/lib/format';
import { navigate } from '@/lib/hooks';
import { InputGroup, Note, Panel, ResultTile, STD_CATS, ToolLayout, standardRace } from './common';

type Mode = 'ziel' | 'baukasten' | 'profil';

const DEFAULT_GOAL: Record<DistanceCat, number> = {
  sprint: 1 * 3600 + 15 * 60,
  olympic: 2 * 3600 + 30 * 60,
  middle: 5 * 3600 + 15 * 60,
  long: 11 * 3600,
  extreme: 14 * 3600,
};

function clock(start: string, plusSec: number) {
  const [h, m] = start.split(':').map(Number);
  const t = (h || 0) * 3600 + (m || 0) * 60 + plusSec;
  const day = Math.floor(t / 86400);
  const s = ((t % 86400) + 86400) % 86400;
  const out = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
  return day > 0 ? `${out} (+${day})` : out;
}

export default function SplitsTool() {
  const profile = useApp((s) => s.profile);
  const [cat, setCat] = useState<DistanceCat>(STD_CATS.includes(profile.favoriteCat) ? profile.favoriteCat : 'middle');
  const [km, setKm] = useState({ swim: CAT_META[cat].swim, bike: CAT_META[cat].bike, run: CAT_META[cat].run });
  const [mode, setMode] = useState<Mode>('ziel');
  const [goal, setGoal] = useState(DEFAULT_GOAL[cat]);
  const [start, setStart] = useState('07:00');
  const pred = useMemo(() => predictRace(standardRace(cat, km), profile), [cat, km, profile]);
  const [parts, setParts] = useState(() => ({ swimPace: pred.swimPace, t1: pred.t1, bikeSpeed: pred.bikeSpeed, t2: pred.t2, runPace: pred.runPace }));

  useEffect(() => {
    setKm({ swim: CAT_META[cat].swim, bike: CAT_META[cat].bike, run: CAT_META[cat].run });
    setGoal(DEFAULT_GOAL[cat]);
  }, [cat]);
  // keep the construction kit in sync with the profile prediction when switching distance
  useEffect(() => {
    setParts({ swimPace: Math.round(pred.swimPace), t1: pred.t1, bikeSpeed: Number(pred.bikeSpeed.toFixed(1)), t2: pred.t2, runPace: Math.round(pred.runPace) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat]);

  const splits = useMemo(() => {
    if (mode === 'ziel') {
      const sh = SPLIT_SHARE[cat];
      const sum = sh.swim + sh.t1 + sh.bike + sh.t2 + sh.run;
      return { swim: (goal * sh.swim) / sum, t1: (goal * sh.t1) / sum, bike: (goal * sh.bike) / sum, t2: (goal * sh.t2) / sum, run: (goal * sh.run) / sum };
    }
    if (mode === 'baukasten') {
      return {
        swim: km.swim * 10 * parts.swimPace,
        t1: parts.t1,
        bike: (km.bike / Math.max(5, parts.bikeSpeed)) * 3600,
        t2: parts.t2,
        run: km.run * parts.runPace,
      };
    }
    return { swim: pred.swim, t1: pred.t1, bike: pred.bike, t2: pred.t2, run: pred.run };
  }, [mode, cat, goal, km, parts, pred]);

  const total = splits.swim + splits.t1 + splits.bike + splits.t2 + splits.run;
  const paces = { swim: splits.swim / (km.swim * 10), bike: km.bike / (splits.bike / 3600), run: splits.run / km.run };
  const rows = [
    { id: 'swim' as const, label: 'Schwimmen', time: splits.swim, pace: `${fmtPace(paces.swim)} /100 m`, color: DISCIPLINE_HEX.swim },
    { id: 't1' as const, label: 'Wechsel 1', time: splits.t1, pace: '', color: DISCIPLINE_HEX.t },
    { id: 'bike' as const, label: 'Rad', time: splits.bike, pace: `${fmtNum(paces.bike, 1)} km/h`, color: DISCIPLINE_HEX.bike },
    { id: 't2' as const, label: 'Wechsel 2', time: splits.t2, pace: '', color: DISCIPLINE_HEX.t },
    { id: 'run' as const, label: 'Laufen', time: splits.run, pace: `${fmtPace(paces.run)} /km`, color: DISCIPLINE_HEX.run },
  ];
  let cum = 0;

  const verdict = (id: 'swim' | 'bike' | 'run') => {
    // ratio required/possible (>1 = faster than the profile predicts)
    const r = id === 'swim' ? pred.swimPace / paces.swim : id === 'bike' ? paces.bike / pred.bikeSpeed : pred.runPace / paces.run;
    if (r > 1.06) return { t: 'sehr ambitioniert', c: '#f87171' };
    if (r > 1.015) return { t: 'ambitioniert', c: '#fbbf24' };
    if (r > 0.96) return { t: 'realistisch', c: '#4ade80' };
    return { t: 'mit Reserve', c: '#2ee6ff' };
  };

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="Distanz">
            <Segmented<DistanceCat> full size="sm" value={cat} onChange={setCat} options={STD_CATS.map((c) => ({ value: c, label: CAT_META[c].short }))} />
            <div className="grid grid-cols-3 gap-2">
              <NumberField compact label="Swim" unit="km" digits={2} step={0.1} min={0.1} max={10} value={km.swim} onChange={(v) => setKm((k) => ({ ...k, swim: v }))} />
              <NumberField compact label="Rad" unit="km" digits={1} step={1} min={1} max={400} value={km.bike} onChange={(v) => setKm((k) => ({ ...k, bike: v }))} />
              <NumberField compact label="Lauf" unit="km" digits={1} step={0.5} min={0.5} max={100} value={km.run} onChange={(v) => setKm((k) => ({ ...k, run: v }))} />
            </div>
          </InputGroup>
          <InputGroup title="Methode">
            <Segmented<Mode>
              full
              size="sm"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'ziel', label: 'Zielzeit' },
                { value: 'baukasten', label: 'Baukasten' },
                { value: 'profil', label: 'Profil' },
              ]}
            />
            {mode === 'ziel' && <DurationField label="Zielzeit" value={goal} onChange={setGoal} hint="Wird nach typischen Anteilen deiner Distanz aufgeteilt." />}
            {mode === 'baukasten' && (
              <div className="flex flex-col gap-3">
                <DurationField label="Schwimm-Pace" mode="pace" suffix="/100 m" value={parts.swimPace} onChange={(v) => setParts((p) => ({ ...p, swimPace: v }))} />
                <div className="grid grid-cols-2 gap-2">
                  <DurationField label="T1" value={parts.t1} onChange={(v) => setParts((p) => ({ ...p, t1: v }))} />
                  <DurationField label="T2" value={parts.t2} onChange={(v) => setParts((p) => ({ ...p, t2: v }))} />
                </div>
                <Slider
                  label="Rad-Schnitt"
                  min={18}
                  max={48}
                  step={0.1}
                  value={parts.bikeSpeed}
                  onChange={(v) => setParts((p) => ({ ...p, bikeSpeed: v }))}
                  color="var(--color-bike)"
                  format={(v) => `${fmtNum(v, 1)} km/h`}
                />
                <DurationField label="Lauf-Pace" mode="pace" suffix="/km" value={parts.runPace} onChange={(v) => setParts((p) => ({ ...p, runPace: v }))} />
              </div>
            )}
            {mode === 'profil' && (
              <Note>
                Prognose aus FTP {profile.ftp} W, CSS {fmtPace(profile.css)} /100 m und Schwellentempo {fmtPace(profile.runThreshold)} /km – leicht welliger Kurs, 21 °C.
                <Button size="xs" variant="ghost" className="mt-2 -ml-2" onClick={() => navigate('profil')}>
                  Profil bearbeiten
                </Button>
              </Note>
            )}
          </InputGroup>
          <InputGroup title="Start">
            <label className="flex flex-col gap-1.5">
              <span className="label">Startzeit</span>
              <input type="time" className="field tabular" value={start} onChange={(e) => setStart(e.target.value || '07:00')} />
            </label>
          </InputGroup>
        </>
      }
    >
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-400">
              <Clock size={14} /> Gesamtzeit · {CAT_META[cat].label}
            </div>
            <div className="mt-1 font-display text-[64px] leading-none font-extrabold text-white tabular sm:text-[76px]">{fmtDuration(total, { forceHours: true })}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <ResultTile label="Zieleinlauf" value={clock(start, total)} unit="Uhr" />
            {mode !== 'profil' && (
              <ResultTile
                label="vs. Profil-Prognose"
                value={`${total <= pred.total ? '−' : '+'}${fmtDuration(Math.abs(total - pred.total), { noSeconds: Math.abs(total - pred.total) >= 3600 })}`}
                sub={`Prognose ${fmtDuration(pred.total)}`}
              />
            )}
          </div>
        </div>
        <SplitBar className="mt-6" parts={rows.map((r) => ({ id: r.id, label: r.label, value: r.time }))} format={(s) => fmtDuration(s, { noSeconds: s >= 3600 })} />
      </Panel>

      <Panel title="Splits & Tempo" icon={Gauge} sub={mode === 'ziel' ? 'Benötigtes Tempo für deine Zielzeit – verglichen mit deinem Profil' : undefined}>
        <ScrollX label="Splits und Tempo" className="-mx-2">
          <table className="w-full min-w-[520px] text-left text-[13.5px]">
            <thead className="text-[11.5px] font-semibold text-ink-400">
              <tr>
                <th className="px-2 py-2">Abschnitt</th>
                <th className="px-2 py-2 text-right">Zeit</th>
                <th className="px-2 py-2 text-right">Tempo</th>
                <th className="px-2 py-2 text-right">Kumuliert</th>
                <th className="px-2 py-2 text-right">Uhrzeit</th>
                {mode === 'ziel' && <th className="px-2 py-2 text-right">Einschätzung</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                cum += r.time;
                const isT = r.id === 't1' || r.id === 't2';
                const v = !isT && mode === 'ziel' ? verdict(r.id as 'swim' | 'bike' | 'run') : null;
                return (
                  <tr key={r.id} className={cx('border-t border-white/[0.05]', isT && 'text-ink-400')}>
                    <td className="px-2 py-2.5">
                      <span className="flex items-center gap-2 font-semibold text-white">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                        {r.label}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-white tabular">{fmtDuration(r.time)}</td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap tabular">{r.pace}</td>
                    <td className="px-2 py-2.5 text-right tabular">{fmtDuration(cum, { forceHours: true })}</td>
                    <td className="px-2 py-2.5 text-right tabular">{clock(start, cum)}</td>
                    {mode === 'ziel' && <td className="px-2 py-2.5 text-right">{v && <Badge color={v.c}>{v.t}</Badge>}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollX>
        {pred.notes.length > 0 && mode === 'profil' && (
          <div className="mt-4 flex flex-wrap gap-2">
            {pred.notes.map((n) => (
              <Badge key={n}>
                <Sparkles size={12} /> {n}
              </Badge>
            ))}
          </div>
        )}
      </Panel>
      <Note>
        Anteile nach typischen Altersklassen-Ergebnissen. Die Profil-Prognose nutzt ein physikalisches Radmodell (Luftwiderstand, Rollreibung, Gewicht) und deine Schwellenwerte –
        regelbasiert, ohne KI.
      </Note>
    </ToolLayout>
  );
}
