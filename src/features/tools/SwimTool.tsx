import { useMemo, useState } from 'react';
import { Layers, Timer, UserCheck, Waves } from 'lucide-react';
import { DurationField, NumberField, Switch } from '@/components/ui/inputs';
import { Button } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { toast } from '@/store/ui';
import { cssFromTests, swimZones } from '@/lib/zones';
import { CAT_META } from '@/lib/predict';
import { fmtDuration, fmtNum, fmtPace } from '@/lib/format';
import { InputGroup, Note, Panel, ResultTile, ToolLayout, ZoneTable } from './common';

const RACE_SWIMS = [
  { label: 'Sprint', m: 750, cat: 'sprint' as const },
  { label: 'OD', m: 1500, cat: 'olympic' as const },
  { label: '70.3', m: 1900, cat: 'middle' as const },
  { label: 'Langdistanz', m: 3800, cat: 'long' as const },
];

export default function SwimTool() {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  // defaults that reproduce the CSS stored in the profile
  const [t200, setT200] = useState(Math.round(profile.css * 2 - 4));
  const [t400, setT400] = useState(Math.round(profile.css * 2 - 4 + profile.css * 2));
  const [wetsuit, setWetsuit] = useState(true);
  const [convM, setConvM] = useState(1500);
  const [convT, setConvT] = useState(27 * 60);

  const css = useMemo(() => cssFromTests(t400, t200), [t400, t200]);
  const valid = Number.isFinite(css) && css > 50 && css < 300;
  const zones = useMemo(() => (valid ? swimZones(css) : []), [css, valid]);

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="CSS-Test">
            <p className="-mt-1 text-[12.5px] leading-relaxed text-ink-400">Nach gutem Einschwimmen: 400 m maximal, 5–10 min locker, dann 200 m maximal.</p>
            <div className="grid grid-cols-2 gap-2">
              <DurationField label="400 m" value={t400} onChange={setT400} />
              <DurationField label="200 m" value={t200} onChange={setT200} />
            </div>
          </InputGroup>
          <Switch checked={wetsuit} onChange={setWetsuit} label="Mit Neoprenanzug" description="Für die Renn-Prognosen (ca. 5 % schneller)" />
          <div className="h-px bg-white/[0.06]" />
          <InputGroup title="Pace-Rechner">
            <div className="grid grid-cols-2 gap-2">
              <NumberField compact label="Strecke" unit="m" step={50} min={25} max={10000} value={convM} onChange={setConvM} />
              <DurationField label="Zeit" value={convT} onChange={setConvT} />
            </div>
            <div className="flex items-baseline justify-between rounded-xl bg-white/[0.04] px-3.5 py-2.5">
              <span className="text-[12.5px] text-ink-400">Pace</span>
              <span className="font-display text-[22px] font-bold text-white tabular">
                {fmtPace((convT / convM) * 100)} <span className="text-[12px] font-semibold text-ink-400">/100 m</span>
              </span>
            </div>
          </InputGroup>
        </>
      }
    >
      <Panel
        title="Critical Swim Speed"
        icon={Waves}
        sub="Dauerhaft haltbares Tempo – Basis für alle Schwimmzonen"
        action={
          valid ? (
            <Button
              size="xs"
              variant="outline"
              icon={UserCheck}
              onClick={() => {
                setProfile({ css: Math.round(css) });
                toast({ kind: 'ok', title: 'CSS gespeichert', text: `${fmtPace(css)} /100 m` });
              }}
            >
              Ins Profil
            </Button>
          ) : undefined
        }
      >
        {valid ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <ResultTile big label="CSS-Pace" value={fmtPace(css)} unit="/100 m" color="var(--color-swim)" className="col-span-2" />
            <ResultTile label="Geschwindigkeit" value={fmtNum(100 / css, 2)} unit="m/s" />
            <ResultTile label="Profil bisher" value={fmtPace(profile.css)} unit="/100 m" sub={css < profile.css ? `${fmtNum(profile.css - css, 0)} s schneller` : css > profile.css ? `${fmtNum(css - profile.css, 0)} s langsamer` : 'unverändert'} />
          </div>
        ) : (
          <Note>Die 400-m-Zeit muss deutlich länger sein als die 200-m-Zeit – bitte Eingaben prüfen.</Note>
        )}
      </Panel>

      {valid && (
        <>
          <Panel title="Renn-Prognose" icon={Timer} sub={wetsuit ? 'Freiwasser mit Neopren' : 'Freiwasser ohne Neopren'}>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {RACE_SWIMS.map((r) => {
                const p = css * CAT_META[r.cat].swimFactor * (wetsuit ? 0.95 : 1);
                return <ResultTile key={r.m} label={`${r.label} · ${fmtNum(r.m)} m`} value={fmtDuration((r.m / 100) * p)} sub={`${fmtPace(p)} /100 m`} />;
              })}
            </div>
            <p className="hint mt-3">Freiwasser-Aufschlag je nach Distanz 2–8 % (Orientierung, Wellen, Pacing), Neopren-Bonus ca. 5 %.</p>
          </Panel>
          <Panel title="Schwimmzonen" icon={Layers}>
            <ZoneTable zones={zones} unit="/100 m" format={(z) => `${fmtPace(Math.min(z.lo, z.hi))}–${fmtPace(Math.max(z.lo, z.hi))}`} />
          </Panel>
        </>
      )}
    </ToolLayout>
  );
}
