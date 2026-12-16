import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Droplets, Utensils } from 'lucide-react';
import { NumberField, Segmented } from '@/components/ui/inputs';
import { Badge, Button } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { toast } from '@/store/ui';
import { sweatRate } from '@/lib/nutrition';
import { fmtNum } from '@/lib/format';
import { navigate } from '@/lib/hooks';
import { InputGroup, Note, Panel, ResultTile, ToolLayout } from './common';

type Climate = 'kuehl' | 'mild' | 'warm' | 'heiss';

function Bottle({ liters }: { liters: number }) {
  const fill = Math.max(0.04, Math.min(1, liters / 2.5));
  return (
    <svg viewBox="0 0 120 220" className="h-[200px] w-auto" role="img" aria-label={`${fmtNum(liters, 2)} Liter pro Stunde`}>
      <defs>
        <clipPath id="bottle-clip">
          <path d="M45 8h30v22c0 6 25 16 25 40v130c0 8-6 14-14 14H34c-8 0-14-6-14-14V70c0-24 25-34 25-40z" />
        </clipPath>
        <linearGradient id="bottle-water" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="1" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <g clipPath="url(#bottle-clip)">
        <rect x="0" y="0" width="120" height="220" fill="rgba(255,255,255,0.04)" />
        <motion.g initial={false} animate={{ y: 214 - fill * 190 }} transition={{ type: 'spring', stiffness: 80, damping: 16 }}>
          <path d="M0 8 Q15 0 30 8 T60 8 T90 8 T120 8 V240 H0Z" fill="url(#bottle-water)" opacity="0.9">
            <animateTransform attributeName="transform" type="translate" from="-30 0" to="0 0" dur="2.4s" repeatCount="indefinite" />
          </path>
        </motion.g>
        {[0.5, 1, 1.5, 2].map((l) => (
          <g key={l}>
            <line x1="22" x2="34" y1={214 - (l / 2.5) * 190} y2={214 - (l / 2.5) * 190} stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
            <text x="38" y={214 - (l / 2.5) * 190} dy="0.32em" className="fill-white/50 text-[10px] font-semibold">
              {fmtNum(l, 1)} l
            </text>
          </g>
        ))}
      </g>
      <path d="M45 8h30v22c0 6 25 16 25 40v130c0 8-6 14-14 14H34c-8 0-14-6-14-14V70c0-24 25-34 25-40z" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
    </svg>
  );
}

export default function SweatTool() {
  const profile = useApp((s) => s.profile);
  const setN = useApp((s) => s.setNutrition);
  const [pre, setPre] = useState(profile.weight);
  const [post, setPost] = useState(Number((profile.weight - 1.1).toFixed(1)));
  const [drank, setDrank] = useState(500);
  const [urine, setUrine] = useState(0);
  const [minutes, setMinutes] = useState(60);
  const [climate, setClimate] = useState<Climate>('mild');

  const r = useMemo(() => sweatRate(pre, post, drank, urine, minutes), [pre, post, drank, urine, minutes]);
  const valid = Number.isFinite(r.perH) && r.perH > 0 && r.perH < 5;
  const drinkLo = Math.round((r.perH * 0.6 * 1000) / 50) * 50;
  const drinkHi = Math.round((r.perH * 0.8 * 1000) / 50) * 50;
  const level = r.dehydrationPct >= 3 ? { t: 'kritisch', c: '#f87171' } : r.dehydrationPct >= 2 ? { t: 'leistungsmindernd', c: '#fbbf24' } : { t: 'im grünen Bereich', c: '#4ade80' };
  const climateNote: Record<Climate, string> = {
    kuehl: 'Bei Kühle schwitzt du deutlich weniger – im Rennen bei Hitze kann der Wert 50 % höher liegen.',
    mild: 'Wiederhole den Test bei Hitze: Die Schweißrate steigt mit Temperatur und Luftfeuchte stark an.',
    warm: 'Ein guter Referenzwert für Sommerrennen.',
    heiss: 'Hitzewert – plane zusätzlich Kühlung (Eis, Schwamm) ein.',
  };

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="Wiegetest">
            <p className="-mt-1 text-[12.5px] leading-relaxed text-ink-400">Nackt wiegen, 60 min im Renntempo trainieren, abtrocknen, erneut wiegen.</p>
            <div className="grid grid-cols-2 gap-2">
              <NumberField compact label="Vorher" unit="kg" digits={1} step={0.1} min={30} max={200} value={pre} onChange={setPre} />
              <NumberField compact label="Nachher" unit="kg" digits={1} step={0.1} min={30} max={200} value={post} onChange={setPost} />
              <NumberField compact label="Getrunken" unit="ml" step={50} min={0} max={5000} value={drank} onChange={setDrank} />
              <NumberField compact label="Urin" unit="ml" step={50} min={0} max={3000} value={urine} onChange={setUrine} />
            </div>
            <NumberField label="Dauer" unit="min" step={5} min={10} max={600} value={minutes} onChange={setMinutes} />
          </InputGroup>
          <InputGroup title="Bedingungen">
            <Segmented<Climate>
              full
              size="sm"
              value={climate}
              onChange={setClimate}
              options={[
                { value: 'kuehl', label: '< 15°' },
                { value: 'mild', label: '15–22°' },
                { value: 'warm', label: '22–28°' },
                { value: 'heiss', label: '> 28°' },
              ]}
            />
          </InputGroup>
        </>
      }
    >
      <Panel>
        {valid ? (
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <Bottle liters={r.perH} />
            <div className="grid w-full flex-1 grid-cols-2 gap-2">
              <ResultTile big label="Schweißrate" value={fmtNum(r.perH, 2)} unit="l/h" color="#38bdf8" className="col-span-2" />
              <ResultTile label="Verlust gesamt" value={fmtNum(r.lossL, 2)} unit="l" />
              <ResultTile label="Gewichtsverlust" value={fmtNum(r.dehydrationPct, 1)} unit="%" sub={<Badge color={level.c}>{level.t}</Badge>} />
            </div>
          </div>
        ) : (
          <Note>Bitte Gewicht und Dauer prüfen – das Ergebnis ist nicht plausibel.</Note>
        )}
      </Panel>
      {valid && (
        <Panel title="Empfehlung" icon={Droplets}>
          <div className="grid gap-2 sm:grid-cols-2">
            <ResultTile label="Trinken pro Stunde" value={`${fmtNum(drinkLo)}–${fmtNum(drinkHi)}`} unit="ml" sub="60–80 % des Verlusts ersetzen – nicht mehr (Hyponatriämie-Risiko)." />
            <ResultTile label="Natrium pro Stunde" value={`${fmtNum(r.perH * 500)}–${fmtNum(r.perH * 1000)}`} unit="mg" sub="Bei typischem Schweiß-Natrium von 500–1.000 mg/l; salzige Schweißer eher mehr." />
          </div>
          <p className="mt-3 text-[13px] text-ink-400">{climateNote[climate]}</p>
          <Button
            className="mt-4"
            variant="outline"
            icon={Utensils}
            onClick={() => {
              setN({ fluidPerHour: Math.max(300, Math.round((drinkLo + drinkHi) / 2 / 50) * 50) });
              toast({ kind: 'ok', title: 'In die Verpflegung übernommen', text: `${fmtNum((drinkLo + drinkHi) / 2)} ml/h`, action: { label: 'Ansehen', run: () => navigate('tools', 'nutrition') } });
            }}
          >
            In Verpflegungsplan übernehmen
          </Button>
        </Panel>
      )}
    </ToolLayout>
  );
}
