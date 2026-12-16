import { useMemo, useState } from 'react';
import { ArrowLeftRight, Award, Footprints, UserCheck } from 'lucide-react';
import { DurationField, NumberField, Select } from '@/components/ui/inputs';
import { Button, cx } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { toast } from '@/store/ui';
import { RACE_DISTANCES, timeForVdot, trainingPaces, vdotFromRace } from '@/lib/vdot';
import { CAT_META } from '@/lib/predict';
import { fmtDuration, fmtNum, fmtPace } from '@/lib/format';
import { InputGroup, Note, Panel, ResultTile, ToolLayout } from './common';

const PACE_TABLE = [
  { label: '400 m', m: 400 },
  { label: '1 km', m: 1000 },
  { label: '5 km', m: 5000 },
  { label: '10 km', m: 10000 },
  { label: 'Halbmarathon', m: 21097.5 },
  { label: 'Marathon', m: 42195 },
];

export default function PaceTool() {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const [pace, setPace] = useState(5 * 60);
  const [distId, setDistId] = useState('10k');
  const [time, setTime] = useState(46 * 60 + 30);

  const dist = RACE_DISTANCES.find((d) => d.id === distId) ?? RACE_DISTANCES[4];
  const vdot = useMemo(() => vdotFromRace(dist.m, time), [dist.m, time]);
  const tp = useMemo(() => trainingPaces(vdot), [vdot]);
  const valid = Number.isFinite(vdot) && vdot > 15 && vdot < 90;
  const speed = 3600 / pace;

  const level = vdot >= 60 ? 'Elite-Niveau' : vdot >= 52 ? 'sehr stark' : vdot >= 45 ? 'ambitioniert' : vdot >= 38 ? 'solide' : 'Einsteiger';

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="Pace ↔ Tempo">
            <DurationField label="Pace" mode="pace" suffix="min/km" value={pace} onChange={setPace} />
            <NumberField label="Geschwindigkeit" unit="km/h" digits={1} step={0.1} min={4} max={30} value={Number(speed.toFixed(1))} onChange={(v) => setPace(Math.round(3600 / v))} />
          </InputGroup>
          <div className="h-px bg-white/[0.06]" />
          <InputGroup title="Leistungstest (VDOT)">
            <Select label="Distanz" value={distId} onChange={setDistId} options={RACE_DISTANCES.map((d) => ({ value: d.id, label: d.label }))} />
            <DurationField label="Deine Zeit" value={time} onChange={setTime} hint="Aktuelle Bestzeit oder Testlauf – je kürzer her, desto besser." />
          </InputGroup>
        </>
      }
    >
      <Panel title="Umrechnung" icon={ArrowLeftRight}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ResultTile label="Pace" value={fmtPace(pace)} unit="/km" color="var(--color-run)" />
          <ResultTile label="Tempo" value={fmtNum(speed, 1)} unit="km/h" />
          <ResultTile label="Pace pro Meile" value={fmtPace(pace * 1.609344)} unit="/mi" />
          <ResultTile label="400-m-Runde" value={fmtPace(pace * 0.4)} unit="min" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PACE_TABLE.slice(2).map((r) => (
            <div key={r.label} className="rounded-xl border border-white/[0.05] px-3.5 py-2.5">
              <div className="text-[12px] text-ink-400">{r.label}</div>
              <div className="mt-0.5 text-[17px] font-bold text-white tabular">{fmtDuration((r.m / 1000) * pace)}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Laufprognose & VDOT"
        icon={Award}
        sub="Modell nach Daniels & Gilbert – gilt für gut trainierte, ausgeruhte Läufe"
        action={
          valid ? (
            <Button
              size="xs"
              variant="outline"
              icon={UserCheck}
              onClick={() => {
                setProfile({ runThreshold: Math.round(tp.threshold) });
                toast({ kind: 'ok', title: 'Schwellentempo gespeichert', text: `${fmtPace(tp.threshold)} /km – fließt in alle Prognosen ein.` });
              }}
            >
              Schwelle ins Profil
            </Button>
          ) : undefined
        }
      >
        {valid ? (
          <>
            <div className="flex flex-wrap items-center gap-5">
              <div className="relative grid h-28 w-28 shrink-0 place-items-center rounded-full border border-white/10 bg-[radial-gradient(circle_at_30%_25%,rgb(255_106_61/0.28),transparent_70%)]">
                <div className="text-center">
                  <div className="font-display text-[44px] leading-none font-extrabold text-white tabular">{fmtNum(vdot, 1)}</div>
                  <div className="text-[11px] font-bold tracking-widest text-ink-400">VDOT</div>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[18px] font-bold text-white">{level}</div>
                <p className="mt-1 text-[13.5px] text-ink-400">
                  Entspricht deinem {dist.label}-Ergebnis von {fmtDuration(time)} ({fmtPace(time / (dist.m / 1000))} /km). Aktuelles Profil-Schwellentempo: {fmtPace(profile.runThreshold)} /km.
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-white/[0.06]">
                <table className="w-full text-[13.5px]">
                  <thead className="bg-white/[0.03] text-left text-[11.5px] font-semibold text-ink-400">
                    <tr>
                      <th className="px-3.5 py-2">Strecke</th>
                      <th className="px-3.5 py-2 text-right">Prognose</th>
                      <th className="px-3.5 py-2 text-right">Pace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {RACE_DISTANCES.map((d) => {
                      const t = timeForVdot(vdot, d.m);
                      return (
                        <tr key={d.id} className={cx('border-t border-white/[0.05]', d.id === distId && 'bg-white/[0.05]')}>
                          <td className="px-3.5 py-2 font-semibold text-white">{d.label}</td>
                          <td className="px-3.5 py-2 text-right font-semibold text-white tabular">{fmtDuration(t)}</td>
                          <td className="px-3.5 py-2 text-right text-ink-300 tabular">{fmtPace(t / (d.m / 1000))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-4">
                <div className="overflow-hidden rounded-2xl border border-white/[0.06]">
                  <div className="bg-white/[0.03] px-3.5 py-2 text-[11.5px] font-semibold text-ink-400">Trainingstempi</div>
                  {[
                    { k: 'E', n: 'Locker (Easy)', v: `${fmtPace(tp.easy[0])}–${fmtPace(tp.easy[1])}`, d: 'Grundlage, lange Läufe' },
                    { k: 'M', n: 'Marathontempo', v: fmtPace(tp.marathon), d: 'Lange Tempoabschnitte' },
                    { k: 'T', n: 'Schwelle', v: fmtPace(tp.threshold), d: '20–40 min, Cruise-Intervalle' },
                    { k: 'I', n: 'Intervall', v: fmtPace(tp.interval), d: '3–5 min, VO2max' },
                    { k: 'R', n: 'Wiederholung', v: fmtPace(tp.repetition), d: '200–400 m, Lauf-Ökonomie' },
                  ].map((r) => (
                    <div key={r.k} className="flex items-center gap-3 border-t border-white/[0.05] px-3.5 py-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-run/15 text-[12px] font-extrabold text-run">{r.k}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-white">{r.n}</div>
                        <div className="truncate text-[12px] text-ink-500">{r.d}</div>
                      </div>
                      <span className="font-semibold text-white tabular">{r.v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
              <div className="mb-2 flex items-center gap-2 text-[13px] font-bold text-white">
                <Footprints size={15} className="text-run" /> Im Triathlon (Laufen nach dem Rad)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(['olympic', 'middle', 'long'] as const).map((c) => {
                  const p = tp.threshold * CAT_META[c].runFactor;
                  return (
                    <div key={c} className="rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                      <div className="text-[12px] text-ink-400">
                        {CAT_META[c].label} · {fmtNum(CAT_META[c].run, 1)} km
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-2">
                        <b className="text-[17px] text-white tabular">{fmtDuration(p * CAT_META[c].run)}</b>
                        <span className="text-[12px] text-ink-400 tabular">{fmtPace(p)} /km</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <Note>Die eingegebene Zeit ergibt keinen plausiblen Wert – bitte prüfen.</Note>
        )}
      </Panel>
    </ToolLayout>
  );
}
