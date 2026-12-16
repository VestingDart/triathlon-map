import { useMemo, useState } from 'react';
import { Gauge, TrendingUp, Zap } from 'lucide-react';
import { NumberField, Segmented, Select, Slider } from '@/components/ui/inputs';
import { useApp } from '@/store/app';
import { airDensity, powerForSpeed, speedForPower, type BikeParams } from '@/lib/physics';
import { fmtDuration, fmtNum } from '@/lib/format';
import { BarList, InputGroup, LineChart, Note, Panel, ResultTile, ToolLayout } from './common';

const POSITIONS = [
  { id: 'hoods', label: 'Rennrad · Oberlenker', cda: 0.36 },
  { id: 'drops', label: 'Rennrad · Unterlenker', cda: 0.31 },
  { id: 'clipon', label: 'Rennrad mit Aufsatz', cda: 0.28 },
  { id: 'tt', label: 'Zeitfahrrad', cda: 0.25 },
  { id: 'ttfit', label: 'Zeitfahrrad nach Bikefitting', cda: 0.225 },
  { id: 'pro', label: 'Profi-Niveau', cda: 0.2 },
];
const TIRES = [
  { id: 'train', label: 'Trainingsreifen', crr: 0.005 },
  { id: 'race', label: 'Rennreifen (Tubeless)', crr: 0.004 },
  { id: 'top', label: 'Top-Rennreifen + Latex', crr: 0.0032 },
];

export default function PowerTool() {
  const profile = useApp((s) => s.profile);
  const [power, setPower] = useState(Math.round((profile.ftp * 0.78) / 5) * 5);
  const [cda, setCda] = useState(profile.cda);
  const [crr, setCrr] = useState(profile.crr);
  const [rider, setRider] = useState(profile.weight);
  const [bike, setBike] = useState(profile.bikeWeight);
  const [grade, setGrade] = useState(0);
  const [wind, setWind] = useState(0);
  const [alt, setAlt] = useState(300);
  const [temp, setTemp] = useState(22);
  const [dist, setDist] = useState<'40' | '90' | '180'>('90');
  const [target, setTarget] = useState(36);

  const params: BikeParams = useMemo(
    () => ({ mass: rider + bike + 1.5, cda, crr, rho: airDensity(alt, temp), eta: 0.975, wind: wind / 3.6 }),
    [rider, bike, cda, crr, alt, temp, wind],
  );
  const g = grade / 100;
  const v = speedForPower(power, g, params) * 3.6;
  const need = powerForSpeed(target / 3.6, g, params);

  const curve = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let p = 80; p <= 480; p += 5) {
      xs.push(p);
      ys.push(speedForPower(p, g, params) * 3.6);
    }
    return { xs, ys };
  }, [g, params]);

  const gains = useMemo(() => {
    const D = Number(dist) * 1000;
    const t = (pw: number, pr: BikeParams) => D / speedForPower(pw, g, pr);
    const t0 = t(power, params);
    const list = [
      { id: 'aero1', label: 'Aero: CdA −0,01 m²', value: t0 - t(power, { ...params, cda: params.cda - 0.01 }), hint: 'z. B. Aero-Helm, Einteiler, engere Position' },
      { id: 'aero2', label: 'Aero: CdA −0,02 m²', value: t0 - t(power, { ...params, cda: params.cda - 0.02 }), hint: 'z. B. professionelles Bikefitting' },
      { id: 'watt', label: '+10 Watt Leistung', value: t0 - t(power + 10, params), hint: 'ein paar Wochen gezieltes Training' },
      { id: 'kg', label: '−2 kg Systemgewicht', value: t0 - t(power, { ...params, mass: params.mass - 2 }), hint: 'leichtere Laufräder, Flaschen, Körpergewicht' },
      { id: 'crr', label: 'Reifen: Crr −0,001', value: t0 - t(power, { ...params, crr: params.crr - 0.001 }), hint: 'schnellere Reifen und Schläuche' },
    ];
    return { t0, list: list.sort((a, b) => b.value - a.value) };
  }, [dist, g, power, params]);

  const posId = POSITIONS.find((p) => Math.abs(p.cda - cda) < 0.0005)?.id ?? 'custom';
  const tireId = TIRES.find((t) => Math.abs(t.crr - crr) < 0.00005)?.id ?? 'custom';

  return (
    <ToolLayout
      inputs={
        <>
          <InputGroup title="Leistung">
            <Slider label="Leistung" min={80} max={480} step={5} value={power} onChange={setPower} color="var(--color-bike)" format={(x) => `${x} W`} hint={`${fmtNum((power / profile.ftp) * 100)} % deiner FTP (${profile.ftp} W)`} />
          </InputGroup>
          <InputGroup title="Aerodynamik & Material">
            <Select
              label="Sitzposition"
              value={posId}
              onChange={(id) => {
                const p = POSITIONS.find((x) => x.id === id);
                if (p) setCda(p.cda);
              }}
              options={[...POSITIONS.map((p) => ({ value: p.id, label: `${p.label} (${fmtNum(p.cda, 3)})` })), ...(posId === 'custom' ? [{ value: 'custom', label: `Eigener Wert (${fmtNum(cda, 3)})` }] : [])]}
            />
            <NumberField label="CdA" unit="m²" digits={3} step={0.005} min={0.15} max={0.5} value={cda} onChange={setCda} />
            <Select
              label="Reifen"
              value={tireId}
              onChange={(id) => {
                const t = TIRES.find((x) => x.id === id);
                if (t) setCrr(t.crr);
              }}
              options={[...TIRES.map((t) => ({ value: t.id, label: `${t.label} (${fmtNum(t.crr, 4)})` })), ...(tireId === 'custom' ? [{ value: 'custom', label: `Eigener Wert (${fmtNum(crr, 4)})` }] : [])]}
            />
            <div className="grid grid-cols-2 gap-2">
              <NumberField compact label="Fahrer" unit="kg" digits={1} step={0.5} min={35} max={150} value={rider} onChange={setRider} />
              <NumberField compact label="Rad" unit="kg" digits={1} step={0.1} min={5} max={20} value={bike} onChange={setBike} />
            </div>
          </InputGroup>
          <InputGroup title="Strecke & Wetter">
            <Slider label="Steigung" min={-6} max={12} step={0.5} value={grade} onChange={setGrade} color="var(--color-bike)" format={(x) => `${fmtNum(x, 1)} %`} />
            <Slider label="Wind" min={-30} max={30} step={1} value={wind} onChange={setWind} color="var(--color-swim)" format={(x) => (x === 0 ? 'windstill' : x > 0 ? `${x} km/h Gegenwind` : `${-x} km/h Rückenwind`)} />
            <div className="grid grid-cols-2 gap-2">
              <NumberField compact label="Höhe" unit="m" step={100} min={0} max={3000} value={alt} onChange={setAlt} />
              <NumberField compact label="Temperatur" unit="°C" step={1} min={-5} max={45} value={temp} onChange={setTemp} />
            </div>
          </InputGroup>
        </>
      }
    >
      <Panel>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <ResultTile big label="Geschwindigkeit" value={fmtNum(v, 1)} unit="km/h" color="var(--color-bike)" className="col-span-2" />
          <ResultTile label="Watt pro kg" value={fmtNum(power / rider, 2)} unit="W/kg" />
          <ResultTile label="Luftdichte" value={fmtNum(params.rho, 3)} unit="kg/m³" sub={`${fmtNum(alt)} m · ${temp} °C`} />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[40, 90, 180].map((k) => (
            <ResultTile key={k} label={`${k} km`} value={fmtDuration((k / v) * 3600, { noSeconds: k >= 90 })} unit={k >= 90 ? 'h' : undefined} sub={k === 40 ? 'Olympisch' : k === 90 ? 'Mitteldistanz' : 'Langdistanz'} />
          ))}
        </div>
      </Panel>

      <Panel title="Geschwindigkeit über Leistung" icon={TrendingUp} sub="Bei deinen aktuellen Bedingungen – fahre mit der Maus über die Kurve">
        <LineChart
          xs={curve.xs}
          ys={curve.ys}
          color="#b4ff39"
          xLabel="Leistung (W)"
          yLabel="km/h"
          fmtX={(x) => `${fmtNum(x)}`}
          fmtY={(y) => fmtNum(y, 1)}
          marker={{ x: power, y: v, label: `${power} W → ${fmtNum(v, 1)} km/h` }}
        />
      </Panel>

      <Panel
        title="Was bringt am meisten?"
        icon={Zap}
        sub={`Zeitgewinn auf ${dist} km bei ${power} W (Basis ${fmtDuration(gains.t0, { noSeconds: gains.t0 > 3600 })})`}
        action={
          <Segmented<'40' | '90' | '180'>
            size="sm"
            value={dist}
            onChange={setDist}
            options={[
              { value: '40', label: '40 km' },
              { value: '90', label: '90 km' },
              { value: '180', label: '180 km' },
            ]}
          />
        }
      >
        <BarList items={gains.list} color="#7cb01b" format={(s) => fmtDuration(Math.max(0, s))} unit="min" />
      </Panel>

      <Panel title="Wunschtempo" icon={Gauge}>
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
          <Slider label="Zieltempo" min={20} max={50} step={0.5} value={target} onChange={setTarget} color="var(--color-bike)" format={(x) => `${fmtNum(x, 1)} km/h`} />
          <ResultTile label="Benötigte Leistung" value={fmtNum(need)} unit="W" sub={`${fmtNum((need / profile.ftp) * 100)} % FTP · ${fmtNum(need / rider, 2)} W/kg`} />
        </div>
      </Panel>
      <Note>Physikalisches Modell (Luftwiderstand, Rollwiderstand, Hangabtrieb, 97,5 % Antriebs-Wirkungsgrad) bei konstanter Leistung. Reale Rennen: Kurven, Beschleunigungen und Windböen kosten zusätzlich Zeit.</Note>
    </ToolLayout>
  );
}
