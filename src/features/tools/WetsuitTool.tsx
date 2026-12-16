import { useMemo, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Info, Thermometer, Timer, Waves } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NumberField, Segmented, Slider } from '@/components/ui/inputs';
import { cx } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { useRaces } from '@/data/raceUtils';
import { wetsuitStatus, type WetsuitRuleSet } from '@/lib/misc';
import { CAT_META } from '@/lib/predict';
import { fmtDuration, fmtNum } from '@/lib/format';
import { InputGroup, Note, Panel, ResultTile, ToolLayout } from './common';

type Status = ReturnType<typeof wetsuitStatus>['status'];
const STATUS: Record<Status, { label: string; color: string; icon: LucideIcon }> = {
  pflicht: { label: 'Neopren-Pflicht', color: '#38bdf8', icon: Info },
  erlaubt: { label: 'Neopren erlaubt', color: '#4ade80', icon: CheckCircle2 },
  eingeschraenkt: { label: 'Eingeschränkt', color: '#fbbf24', icon: AlertTriangle },
  verboten: { label: 'Neopren verboten', color: '#f87171', icon: Ban },
};
const LO = 12;
const HI = 32;

const SWIMS = [
  { id: '750', m: 750, cat: 'sprint' as const },
  { id: '1500', m: 1500, cat: 'olympic' as const },
  { id: '1900', m: 1900, cat: 'middle' as const },
  { id: '3800', m: 3800, cat: 'long' as const },
];

export default function WetsuitTool() {
  const profile = useApp((s) => s.profile);
  const races = useRaces();
  const [temp, setTemp] = useState(21.5);
  const [set, setSet] = useState<WetsuitRuleSet>('ironman');
  const [custom, setCustom] = useState({ mandatoryBelow: 16, allowedUpTo: 22, forbiddenAbove: 24.5 });
  const [swimId, setSwimId] = useState('1900');

  const st = wetsuitStatus(temp, set, custom);
  const S = STATUS[st.status];
  const Icon = S.icon;

  // coloured segments of the scale for the active rule set
  const segments = useMemo(() => {
    const out: { from: number; to: number; status: Status }[] = [];
    let cur = wetsuitStatus(LO, set, custom).status;
    let from = LO;
    for (let t = LO; t <= HI + 0.001; t += 0.1) {
      const s = wetsuitStatus(Number(t.toFixed(1)), set, custom).status;
      if (s !== cur) {
        out.push({ from, to: t, status: cur });
        cur = s;
        from = t;
      }
    }
    out.push({ from, to: HI, status: cur });
    return out;
  }, [set, custom]);
  const pct = (t: number) => ((Math.min(HI, Math.max(LO, t)) - LO) / (HI - LO)) * 100;

  const swim = SWIMS.find((s) => s.id === swimId) ?? SWIMS[2];
  const pace = profile.css * CAT_META[swim.cat].swimFactor;
  const tWith = (swim.m / 100) * pace * 0.95;
  const tWithout = (swim.m / 100) * pace;

  const similar = useMemo(
    () =>
      races
        .filter((r) => Math.abs(r.swim.temp - temp) <= 1)
        .sort((a, b) => Math.abs(a.swim.temp - temp) - Math.abs(b.swim.temp - temp))
        .slice(0, 10),
    [races, temp],
  );

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="Wasser">
            <Slider label="Wassertemperatur" min={LO} max={HI} step={0.1} value={temp} onChange={setTemp} color={S.color} format={(v) => `${fmtNum(v, 1)} °C`} />
          </InputGroup>
          <InputGroup title="Regelwerk">
            <Segmented<WetsuitRuleSet>
              full
              size="sm"
              value={set}
              onChange={setSet}
              options={[
                { value: 'ironman', label: 'IRONMAN AK' },
                { value: 'custom', label: 'Eigene Schwellen' },
              ]}
            />
            {set === 'custom' && (
              <div className="grid grid-cols-3 gap-2">
                <NumberField compact label="Pflicht <" unit="°C" digits={1} step={0.5} min={8} max={25} value={custom.mandatoryBelow} onChange={(v) => setCustom((c) => ({ ...c, mandatoryBelow: v }))} />
                <NumberField compact label="Erlaubt ≤" unit="°C" digits={1} step={0.5} min={10} max={30} value={custom.allowedUpTo} onChange={(v) => setCustom((c) => ({ ...c, allowedUpTo: v }))} />
                <NumberField compact label="Verbot >" unit="°C" digits={1} step={0.5} min={10} max={32} value={custom.forbiddenAbove} onChange={(v) => setCustom((c) => ({ ...c, forbiddenAbove: v }))} />
              </div>
            )}
            <p className="hint">{set === 'ironman' ? 'Altersklassen-Regeln der IRONMAN-Serie.' : 'Werte aus der Ausschreibung deines Rennens oder deines Verbands eintragen.'}</p>
          </InputGroup>
        </>
      }
    >
      <Panel>
        <div className="flex flex-wrap items-center gap-5">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${S.color} 16%, transparent)`, color: S.color, boxShadow: `0 0 40px -10px ${S.color}` }}>
            <Icon size={30} strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-ink-400">Bei {fmtNum(temp, 1)} °C</div>
            <div className="font-display text-[34px] leading-tight font-extrabold text-white italic uppercase">{S.label}</div>
            <p className="text-[14px] text-ink-300">{st.text}</p>
          </div>
        </div>

        {/* thermometer scale */}
        <div className="relative mt-8 mb-2">
          <div className="flex h-4 gap-[2px] overflow-hidden rounded-full">
            {segments.map((s, i) => (
              <div key={i} style={{ width: `${pct(s.to) - pct(s.from)}%`, background: STATUS[s.status].color, opacity: s.status === st.status ? 1 : 0.45 }} />
            ))}
          </div>
          <div className="absolute -top-3 -translate-x-1/2 transition-[left] duration-300" style={{ left: `${pct(temp)}%` }}>
            <div className="h-10 w-[3px] rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)]" />
          </div>
          <div className="relative mt-2 h-4 text-[11px] text-ink-500 tabular">
            {[12, 16, 20, 24, 28, 32].map((t) => (
              <span key={t} className={cx('absolute', t === LO ? '' : t === HI ? '-translate-x-full' : '-translate-x-1/2')} style={{ left: `${pct(t)}%` }}>
                {t}°
              </span>
            ))}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5">
          {(Array.from(new Set(segments.map((s) => s.status))) as Status[]).map((k) => {
            const I = STATUS[k].icon;
            return (
              <span key={k} className="inline-flex items-center gap-1.5 text-[12px] text-ink-300">
                <I size={13} style={{ color: STATUS[k].color }} /> {STATUS[k].label}
              </span>
            );
          })}
        </div>
      </Panel>

      <Panel
        title="Was macht der Neo aus?"
        icon={Timer}
        sub={`Aus deiner CSS (${fmtDuration(profile.css)} /100 m) für Freiwasser`}
        action={
          <Segmented
            size="sm"
            value={swimId}
            onChange={setSwimId}
            options={SWIMS.map((s) => ({ value: s.id, label: `${fmtNum(s.m)} m` }))}
          />
        }
      >
        <div className="grid grid-cols-3 gap-2">
          <ResultTile label="Mit Neopren" value={fmtDuration(tWith)} color="#2ee6ff" />
          <ResultTile label="Ohne Neopren" value={fmtDuration(tWithout)} />
          <ResultTile label="Unterschied" value={fmtDuration(tWithout - tWith)} unit="min" sub="Auftrieb + weniger Widerstand" />
        </div>
      </Panel>

      <Panel title="Rennen mit ähnlicher Wassertemperatur" icon={Waves} sub="Typische Werte am Renntag (± 1 °C)">
        {similar.length ? (
          <div className="flex flex-wrap gap-2">
            {similar.map((r) => (
              <a key={r.id} href={`#rennen-${r.id}`} className={cx('chip')} data-active="false">
                <Thermometer size={13} className="text-ink-400" />
                {r.name}
                <span className="text-ink-400 tabular">{fmtNum(r.swim.temp, 1)}°</span>
              </a>
            ))}
          </div>
        ) : (
          <p className="text-[13.5px] text-ink-400">Keine Rennen in der Datenbank mit dieser Wassertemperatur.</p>
        )}
      </Panel>
      <Note>Maßgeblich ist immer die offizielle Messung am Renntag und die Ausschreibung des Veranstalters.</Note>
    </ToolLayout>
  );
}
