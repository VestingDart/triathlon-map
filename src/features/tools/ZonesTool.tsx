import { useMemo, useState } from 'react';
import { Bike, Footprints, HeartPulse, UserCheck, Waves } from 'lucide-react';
import { DurationField, NumberField, Segmented } from '@/components/ui/inputs';
import { Button } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { toast } from '@/store/ui';
import { estimatedMaxHr, hrZonesLthr, hrZonesMax, powerZones, runPaceZones, swimZones, type Zone } from '@/lib/zones';
import { fmtNum, fmtPace } from '@/lib/format';
import { InputGroup, Note, Panel, ToolLayout, ZoneTable } from './common';

type Tab = 'rad' | 'puls' | 'lauf' | 'swim';

export default function ZonesTool() {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const [tab, setTab] = useState<Tab>('rad');
  const [ftp, setFtp] = useState(profile.ftp);
  const [hrMode, setHrMode] = useState<'lthr' | 'max'>('lthr');
  const [hrSport, setHrSport] = useState<'run' | 'bike'>('run');
  const [lthr, setLthr] = useState(profile.lthr);
  const [maxHr, setMaxHr] = useState(profile.maxHr);
  const [thr, setThr] = useState(profile.runThreshold);
  const [css, setCss] = useState(profile.css);
  const age = new Date().getFullYear() - profile.birthYear;

  const view = useMemo((): { zones: Zone[]; unit: string; format: (z: Zone) => string; title: string; sub: string } => {
    switch (tab) {
      case 'rad':
        return {
          zones: powerZones(ftp),
          unit: 'W',
          format: (z) => (z.id === 'Z7' ? `> ${z.lo}` : z.id === 'Z1' ? `< ${z.hi}` : `${z.lo}–${z.hi}`),
          title: 'Leistungszonen',
          sub: `Coggan-Modell · FTP ${ftp} W · ${fmtNum(ftp / profile.weight, 2)} W/kg`,
        };
      case 'puls':
        return hrMode === 'lthr'
          ? { zones: hrZonesLthr(lthr, hrSport), unit: 'bpm', format: (z) => `${z.lo}–${z.hi}`, title: `Pulszonen ${hrSport === 'run' ? 'Laufen' : 'Rad'}`, sub: `Friel-Modell · Laktatschwelle ${lthr} bpm` }
          : { zones: hrZonesMax(maxHr), unit: 'bpm', format: (z) => `${z.lo}–${z.hi}`, title: 'Pulszonen', sub: `Prozent der HFmax · ${maxHr} bpm` };
      case 'lauf':
        return { zones: runPaceZones(thr), unit: '/km', format: (z) => `${fmtPace(z.lo)}–${fmtPace(z.hi)}`, title: 'Laufzonen', sub: `Schwellentempo ${fmtPace(thr)} /km` };
      case 'swim':
        return { zones: swimZones(css), unit: '/100 m', format: (z) => `${fmtPace(Math.min(z.lo, z.hi))}–${fmtPace(Math.max(z.lo, z.hi))}`, title: 'Schwimmzonen', sub: `CSS ${fmtPace(css)} /100 m` };
    }
  }, [tab, ftp, hrMode, hrSport, lthr, maxHr, thr, css, profile.weight]);

  const dirty =
    (tab === 'rad' && ftp !== profile.ftp) ||
    (tab === 'puls' && (hrMode === 'lthr' ? lthr !== profile.lthr : maxHr !== profile.maxHr)) ||
    (tab === 'lauf' && thr !== profile.runThreshold) ||
    (tab === 'swim' && css !== profile.css);

  const save = () => {
    if (tab === 'rad') setProfile({ ftp });
    if (tab === 'puls') setProfile(hrMode === 'lthr' ? { lthr } : { maxHr });
    if (tab === 'lauf') setProfile({ runThreshold: thr });
    if (tab === 'swim') setProfile({ css });
    toast({ kind: 'ok', title: 'Im Profil gespeichert', text: 'Prognosen und Zonen nutzen ab jetzt den neuen Wert.' });
  };

  return (
    <ToolLayout
      inputs={
        <>
          <Segmented<Tab>
            full
            size="sm"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'rad', label: <Bike size={15} />, color: '#b4ff39' },
              { value: 'puls', label: <HeartPulse size={15} />, color: '#fb7185' },
              { value: 'lauf', label: <Footprints size={15} />, color: '#ff6a3d' },
              { value: 'swim', label: <Waves size={15} />, color: '#2ee6ff' },
            ]}
          />
          {tab === 'rad' && (
            <InputGroup title="Rad">
              <NumberField label="FTP" unit="W" step={5} min={80} max={500} value={ftp} onChange={setFtp} hint="Functional Threshold Power: ~95 % deiner 20-Minuten-Leistung." />
            </InputGroup>
          )}
          {tab === 'puls' && (
            <InputGroup title="Puls">
              <Segmented<'lthr' | 'max'>
                full
                size="sm"
                value={hrMode}
                onChange={setHrMode}
                options={[
                  { value: 'lthr', label: 'Laktatschwelle' },
                  { value: 'max', label: 'HFmax' },
                ]}
              />
              {hrMode === 'lthr' ? (
                <>
                  <Segmented<'run' | 'bike'>
                    full
                    size="sm"
                    value={hrSport}
                    onChange={setHrSport}
                    options={[
                      { value: 'run', label: 'Laufen' },
                      { value: 'bike', label: 'Rad' },
                    ]}
                  />
                  <NumberField label="Schwellenpuls (LTHR)" unit="bpm" step={1} min={100} max={210} value={lthr} onChange={setLthr} hint="Durchschnittspuls der letzten 20 min eines 30-min-Tests." />
                </>
              ) : (
                <NumberField
                  label="Maximalpuls"
                  unit="bpm"
                  step={1}
                  min={120}
                  max={225}
                  value={maxHr}
                  onChange={setMaxHr}
                  hint={
                    <>
                      Geschätzt nach Tanaka für {age} Jahre: <b className="text-ink-200">{estimatedMaxHr(age)} bpm</b> – ein Test ist genauer.
                    </>
                  }
                />
              )}
            </InputGroup>
          )}
          {tab === 'lauf' && (
            <InputGroup title="Laufen">
              <DurationField label="Schwellentempo" mode="pace" suffix="/km" value={thr} onChange={setThr} hint="Tempo, das du ca. 60 min halten kannst (≈ 10-km- bis HM-Renntempo)." />
            </InputGroup>
          )}
          {tab === 'swim' && (
            <InputGroup title="Schwimmen">
              <DurationField label="CSS" mode="pace" suffix="/100 m" value={css} onChange={setCss} hint="Aus dem CSS-Test im Schwimm-Rechner." />
            </InputGroup>
          )}
          {dirty && (
            <Button variant="outline" icon={UserCheck} onClick={save}>
              Im Profil speichern
            </Button>
          )}
        </>
      }
    >
      <Panel title={view.title} sub={view.sub}>
        <ZoneTable zones={view.zones} unit={view.unit} format={view.format} />
      </Panel>
      <Note>Zonen nach etablierten Modellen (Coggan, Friel, Daniels, CSS). Sie sind Orientierung – Tagesform, Hitze und Höhe verschieben Puls und Tempo.</Note>
    </ToolLayout>
  );
}
