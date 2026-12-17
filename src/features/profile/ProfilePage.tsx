import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowUpRight,
  Bike,
  Database,
  Download,
  Footprints,
  Gauge,
  HeartPulse,
  Info,
  MapPin,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  Waves,
  X,
} from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Button, Card, Chip, PageHeader, cx } from '@/components/ui/primitives';
import { DurationField, Field, NumberField, Segmented, Select, Switch, TextField } from '@/components/ui/inputs';
import { exportData, useApp, type AppState, type Quality } from '@/store/app';
import { confirmDialog, exportFile, toast, useUi } from '@/store/ui';
import { CATS } from '@/data/raceUtils';
import { STYLES } from '@/map/styles';
import { PlaceSearch } from '@/features/routes/RoutePanels';
import { AthleteCard } from './AthleteCard';
import { ageGroup } from '@/lib/misc';
import { estimatedMaxHr } from '@/lib/zones';
import { flatSpeedKmh } from '@/lib/physics';
import { CAT_HEX, CAT_META, DISCIPLINE_HEX, bikeParamsFor } from '@/lib/predict';
import { fmtDuration, fmtNum, plural } from '@/lib/format';
import { readFileText } from '@/lib/files';
import { hrefFor } from '@/lib/hooks';
import { useMotionEnabled } from '@/lib/motion';
import type { Gender } from '@/types';

// ---------------------------------------------------------------------------
//  Profil: athlete data, settings, backup and sources.
//  Deep links: #profil-leistung · #profil-einstellungen · #profil-daten · #profil-quellen
// ---------------------------------------------------------------------------

const ANCHORS = ['leistung', 'einstellungen', 'daten', 'quellen'];

export default function ProfilePage({ param }: { param: string | null }) {
  const motionOn = useMotionEnabled();

  useEffect(() => {
    if (!param || !ANCHORS.includes(param)) return;
    const id = window.setTimeout(() => document.getElementById(`profil-${param}`)?.scrollIntoView({ behavior: motionOn ? 'smooth' : 'auto', block: 'start' }), 160);
    return () => window.clearTimeout(id);
  }, [param, motionOn]);

  return (
    <Page>
      <PageHeader
        eyebrow={
          <>
            <User size={15} /> Ich
          </>
        }
        title="Profil"
        subtitle="Deine Werte steuern Prognosen, Zonen und Rechner in der ganzen App. Alles bleibt auf deinem Gerät – ganz ohne Konto."
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <AthleteCard />
          <p className="hint mt-3 text-center">Dein Athletenpass aktualisiert sich bei jeder Änderung.</p>
        </div>
        <Personal className="lg:col-span-7" />
        <Performance className="lg:col-span-12" />
        <Aero className="lg:col-span-5" />
        <SettingsCard className="lg:col-span-7" />
        <DataCard className="lg:col-span-12" />
        <About className="lg:col-span-12" />
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------------------

function Anchor({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <div id={`profil-${id}`} className={cx('scroll-mt-6', className)}>
      {children}
    </div>
  );
}

function Personal({ className }: { className?: string }) {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const ag = ageGroup(profile.birthYear, profile.gender);
  const year = new Date().getFullYear();
  const [searchKey, setSearchKey] = useState(0); // remount the search to clear it after a pick

  return (
    <Card level={2} className={className} title="Persönliches" subtitle="Für Altersklasse, Prognosen und Entfernungen" icon={User} accent="#93c5fd">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Vorname" value={profile.name} onChange={(v) => setProfile({ name: v })} placeholder="z. B. Alex" />
        <Field label="Wertung">
          <Segmented<Gender>
            full
            value={profile.gender}
            onChange={(g) => setProfile({ gender: g })}
            options={[
              { value: 'w', label: 'Frauen' },
              { value: 'm', label: 'Männer' },
              { value: 'd', label: 'Divers' },
            ]}
          />
        </Field>
        <NumberField
          label="Jahrgang"
          value={profile.birthYear}
          onChange={(v) => setProfile({ birthYear: v })}
          min={1930}
          max={year - 8}
          hint={`Altersklasse ${ag.label} (Alter am 31.12.: ${ag.age})`}
        />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Gewicht" value={profile.weight} onChange={(v) => setProfile({ weight: v })} unit="kg" min={35} max={150} step={0.5} digits={1} compact />
          <NumberField label="Größe" value={profile.height} onChange={(v) => setProfile({ height: v })} unit="cm" min={130} max={220} compact />
        </div>
      </div>

      <Field label="Lieblingsdistanz" className="mt-5" hint="Wird auf der Karte und in den Rechnern hervorgehoben.">
        <div className="flex flex-wrap gap-2">
          {CATS.map((c) => (
            <Chip key={c} active={profile.favoriteCat === c} onClick={() => setProfile({ favoriteCat: c })} color={CAT_HEX[c]}>
              {CAT_META[c].label}
            </Chip>
          ))}
        </div>
      </Field>

      <Field label="Heimatort" className="mt-5" hint="Für Entfernungen und den Umkreis-Filter der Rennkarte.">
        {profile.home && (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2 text-[14px] text-white">
              <MapPin size={16} className="shrink-0 text-[#b4ff39]" />
              <span className="truncate font-semibold">{profile.home.name}</span>
              <span className="hidden text-[12px] text-ink-400 tabular sm:inline">
                {profile.home.lat.toFixed(3)}, {profile.home.lon.toFixed(3)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setProfile({ home: null })}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-white/10 hover:text-white"
              aria-label="Heimatort entfernen"
            >
              <X size={16} />
            </button>
          </div>
        )}
        <PlaceSearch
          key={searchKey}
          onPick={(h) => {
            if (h.kind === 'home') return;
            const name = h.kind === 'race' ? h.sub.replace(/^Rennen · /, '') : h.kind === 'coord' ? 'Eigener Standort' : h.label;
            setProfile({ home: { name, lat: h.center[1], lon: h.center[0] } });
            toast({ kind: 'ok', title: 'Heimatort gespeichert', text: name });
            setSearchKey((k) => k + 1);
          }}
        />
      </Field>
    </Card>
  );
}

function Performance({ className }: { className?: string }) {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const age = new Date().getFullYear() - profile.birthYear;
  const est = estimatedMaxHr(age);

  return (
    <Anchor id="leistung" className={className}>
      <Card level={2} title="Leistungswerte" subtitle="Basis für Trainingszonen, Pacing und Rennprognosen" icon={Gauge} accent="#facc15">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Discipline icon={Waves} color={DISCIPLINE_HEX.swim} title="Schwimmen" link={{ href: hrefFor('tools', 'swim'), label: 'CSS-Test auswerten' }}>
            <DurationField label="CSS / 100 m" mode="pace" value={profile.css} onChange={(v) => setProfile({ css: v })} hint="Schwellentempo im Becken" />
          </Discipline>
          <Discipline icon={Bike} color={DISCIPLINE_HEX.bike} title="Rad" link={{ href: hrefFor('tools', 'zones'), label: 'Wattzonen ansehen' }}>
            <NumberField
              label="FTP"
              value={profile.ftp}
              onChange={(v) => setProfile({ ftp: v })}
              unit="W"
              min={80}
              max={500}
              step={5}
              hint={`${fmtNum(profile.ftp / profile.weight, 2)} W/kg`}
            />
          </Discipline>
          <Discipline icon={Footprints} color={DISCIPLINE_HEX.run} title="Laufen" link={{ href: hrefFor('tools', 'pace'), label: 'Pace & VDOT' }}>
            <DurationField label="Schwelle / km" mode="pace" value={profile.runThreshold} onChange={(v) => setProfile({ runThreshold: v })} hint="Etwa dein 10-km-Tempo" />
          </Discipline>
          <Discipline icon={HeartPulse} color="#f472b6" title="Puls" link={{ href: hrefFor('tools', 'zones'), label: 'Pulszonen ansehen' }}>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Schwelle" value={profile.lthr} onChange={(v) => setProfile({ lthr: v })} unit="bpm" min={100} max={210} compact />
              <NumberField label="Maximal" value={profile.maxHr} onChange={(v) => setProfile({ maxHr: v })} unit="bpm" min={120} max={230} compact />
            </div>
            {profile.maxHr !== est && (
              <button type="button" onClick={() => setProfile({ maxHr: est })} className="mt-2 text-left text-[12px] font-semibold text-ink-300 hover:text-white">
                Aus dem Alter schätzen: {est} bpm
              </button>
            )}
          </Discipline>
        </div>
      </Card>
    </Anchor>
  );
}

function Discipline({ icon: Icon, color, title, link, children }: { icon: LucideIcon; color: string; title: string; link: { href: string; label: string }; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
      <div className="mb-3 flex items-center gap-2 text-[13px] font-bold" style={{ color }}>
        <Icon size={16} /> <span className="text-ink-100">{title}</span>
      </div>
      {children}
      <a href={link.href} className="mt-auto inline-flex items-center gap-1 self-start pt-3 text-[12.5px] font-semibold text-ink-300 hover:text-white">
        {link.label} <ArrowUpRight size={14} />
      </a>
    </div>
  );
}

function Aero({ className }: { className?: string }) {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const power = Math.round(profile.ftp * 0.75);
  const { speed, gain } = useMemo(() => {
    const p = bikeParamsFor(profile);
    const v = flatSpeedKmh(power, p);
    const faster = flatSpeedKmh(power, { ...p, cda: p.cda - 0.01 });
    return { speed: v, gain: (180 / v - 180 / faster) * 3600 };
  }, [power, profile]);

  return (
    <Card level={2} className={className} title="Rad & Aerodynamik" subtitle="Für alle Fahrzeit-Berechnungen" icon={Bike} accent={DISCIPLINE_HEX.bike}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
        <NumberField label="Radgewicht" value={profile.bikeWeight} onChange={(v) => setProfile({ bikeWeight: v })} unit="kg" min={5} max={20} step={0.1} digits={1} compact />
        <NumberField label="CdA" value={profile.cda} onChange={(v) => setProfile({ cda: v })} unit="m²" min={0.17} max={0.45} step={0.005} digits={3} compact />
        <NumberField label="Rollwiderstand" value={profile.crr} onChange={(v) => setProfile({ crr: v })} min={0.002} max={0.009} step={0.0005} digits={4} compact />
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
        <div className="text-[12.5px] text-ink-300">
          Flach mit {power} W<span className="block text-[11.5px] text-ink-400">75 % FTP, windstill</span>
        </div>
        <div className="font-display text-[28px] leading-none font-bold text-white tabular">
          {fmtNum(speed, 1)} <span className="text-[14px] font-semibold text-ink-400">km/h</span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
        <div className="text-[12.5px] text-ink-300">
          0,01 m² weniger CdA<span className="block text-[11.5px] text-ink-400">spart auf 180 km bei {power} W</span>
        </div>
        <div className="font-display text-[28px] leading-none font-bold text-[#b4ff39] tabular">
          −{fmtDuration(gain)} <span className="text-[14px] font-semibold text-ink-400">min</span>
        </div>
      </div>
      <a href={hrefFor('garage')} className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-ink-300 hover:text-white">
        Presets und 3D-Bike in der Garage <ArrowUpRight size={14} />
      </a>
    </Card>
  );
}

const QUALITY_HINT: Record<Quality, string> = {
  auto: 'Passt die Auflösung an dein Gerät an.',
  hoch: 'Schärfste Darstellung – braucht mehr Leistung.',
  niedrig: 'Schont Akku und ältere Geräte.',
};

function SettingsCard({ className }: { className?: string }) {
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  return (
    <Anchor id="einstellungen" className={className}>
      <Card level={2} title="Einstellungen" subtitle="Darstellung und Karte" icon={Settings2} accent="#c084fc" className="h-full">
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <div className="mb-2 text-[12px] font-bold tracking-wide text-ink-400 uppercase">Darstellung</div>
            <Switch
              checked={settings.reducedMotion}
              onChange={(v) => setSettings({ reducedMotion: v })}
              label="Animationen reduzieren"
              description="Weniger Bewegung, keine automatischen Kamerafahrten"
            />
            <Field label="3D-Qualität" className="mt-3" hint={QUALITY_HINT[settings.quality]}>
              <Segmented<Quality>
                full
                size="sm"
                value={settings.quality}
                onChange={(q) => setSettings({ quality: q })}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'hoch', label: 'Hoch' },
                  { value: 'niedrig', label: 'Niedrig' },
                ]}
              />
            </Field>
            <Button variant="secondary" size="sm" icon={Sparkles} className="mt-4" onClick={() => useUi.getState().setOnboarding(true)}>
              Einführung erneut zeigen
            </Button>
          </div>
          <div>
            <div className="mb-2 text-[12px] font-bold tracking-wide text-ink-400 uppercase">Rennkarte</div>
            <Select label="Kartenstil" value={settings.mapStyle} onChange={(v) => setSettings({ mapStyle: v })} options={STYLES.map((s) => ({ value: s.id, label: s.label }))} />
            <div className="mt-2 space-y-0.5">
              <Switch checked={settings.terrain} onChange={(v) => setSettings({ terrain: v })} label="3D-Gelände" description="Berge plastisch beim Neigen" />
              <Switch checked={settings.hillshade} onChange={(v) => setSettings({ hillshade: v })} label="Schummerung" description="Reliefschatten" />
              <Switch checked={settings.globe} onChange={(v) => setSettings({ globe: v })} label="Globus" description="Erdkugel beim Herauszoomen" />
              <Switch checked={settings.showCourses} onChange={(v) => setSettings({ showCourses: v })} label="Radstrecken" />
              <Switch checked={settings.labels} onChange={(v) => setSettings({ labels: v })} label="Namen anzeigen" />
            </div>
          </div>
        </div>
      </Card>
    </Anchor>
  );
}

function storageSize(): number {
  try {
    return new Blob([localStorage.getItem('triatlas-v1') ?? '']).size;
  } catch {
    return 0;
  }
}

function DataCard({ className }: { className?: string }) {
  const s = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const examples = s.results.filter((r) => r.example).length + s.gear.filter((g) => g.example).length;
  const size = useMemo(storageSize, [s]);

  const counts = [
    { label: 'Saisonrennen', n: s.season.length, href: hrefFor('saison') },
    { label: 'Favoriten', n: s.favorites.length, href: hrefFor('karte') },
    { label: 'Eigene Rennen', n: s.customRaces.length, href: hrefFor('saison') },
    { label: 'Strecken', n: s.routes.length, href: hrefFor('strecken') },
    { label: 'Ausrüstung', n: s.gear.length, href: hrefFor('garage') },
    { label: 'Ergebnisse', n: s.results.length, href: hrefFor('erfolge') },
  ];

  const doExport = () => {
    const date = new Date().toISOString().slice(0, 10);
    exportFile({
      title: 'Backup exportieren',
      filename: `triatlas-backup-${date}.json`,
      mime: 'application/json',
      content: exportData(),
      hint: 'Enthält Profil, Einstellungen, Saison, Strecken, Ausrüstung und Ergebnisse. Mit „Backup importieren“ stellst du alles wieder her – auch auf einem anderen Gerät.',
    });
  };

  const doImport = async (file: File) => {
    try {
      const parsed = JSON.parse(await readFileText(file));
      const data = parsed?.app === 'TriAtlas' && parsed.data && typeof parsed.data === 'object' ? (parsed.data as Partial<AppState>) : null;
      if (!data) throw new Error('format');
      const ok = await confirmDialog({
        title: 'Backup importieren?',
        text: `Deine aktuellen Daten werden durch das Backup${parsed.exportedAt ? ` vom ${new Date(parsed.exportedAt).toLocaleDateString('de-DE')}` : ''} ersetzt.`,
        confirmLabel: 'Importieren',
      });
      if (!ok) return;
      const before = snapshot();
      useApp.getState().importData(data);
      toast({
        kind: 'ok',
        title: 'Backup importiert',
        text: 'Alle Daten wurden wiederhergestellt.',
        action: { label: 'Rückgängig', run: () => useApp.getState().importData(before) },
      });
    } catch {
      toast({ kind: 'error', title: 'Import fehlgeschlagen', text: 'Die Datei ist kein gültiges TriAtlas-Backup.' });
    }
  };

  const doClearExamples = () => {
    const before = { results: s.results, gear: s.gear };
    s.clearExamples();
    toast({ kind: 'ok', title: 'Beispieldaten entfernt', text: plural(examples, 'Eintrag', 'Einträge'), action: { label: 'Rückgängig', run: () => useApp.setState(before) } });
  };

  const doReset = async () => {
    const ok = await confirmDialog({
      title: 'Alles zurücksetzen?',
      text: 'Profil, Saison, Strecken, Ausrüstung, Ergebnisse und Einstellungen werden gelöscht. Exportiere vorher ein Backup, wenn du die Daten behalten möchtest.',
      confirmLabel: 'Zurücksetzen',
      danger: true,
    });
    if (!ok) return;
    const before = snapshot();
    useApp.getState().resetAll();
    toast({ kind: 'info', title: 'App zurückgesetzt', action: { label: 'Rückgängig', run: () => useApp.getState().importData(before) } });
  };

  return (
    <Anchor id="daten" className={className}>
      <Card level={2} title="Daten & Backup" subtitle="Alles liegt lokal in diesem Browser" icon={Database} accent="#2ee6ff">
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {counts.map((c) => (
                <a
                  key={c.label}
                  href={c.href}
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 transition-colors hover:border-white/15 hover:bg-white/[0.05]"
                >
                  <div className="font-display text-[26px] leading-none font-bold text-white tabular">{c.n}</div>
                  <div className="mt-1 text-[12px] text-ink-400">{c.label}</div>
                </a>
              ))}
            </div>
            <p className="hint mt-3">Gespeichert: {size < 1024 ? `${size} Byte` : `${fmtNum(size / 1024, 1)} KB`} im lokalen Speicher deines Browsers.</p>
            <div className="mt-4 flex gap-3 text-[12.5px] text-ink-300">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#4ade80]" />
              <p>
                <b className="text-white">Privat by design:</b> kein Konto, kein Server, kein Tracking und keine KI. Online abgefragt werden nur Kartenkacheln, Höhendaten, Routen
                und die Ortssuche bei den unten genannten Diensten.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="text-[14px] font-semibold text-white">Sichern & wiederherstellen</div>
              <p className="mt-0.5 text-[12.5px] text-ink-400">Eine JSON-Datei mit allen Daten – ideal für den Umzug auf ein anderes Gerät.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="primary" size="sm" icon={Download} onClick={doExport}>
                  Backup exportieren
                </Button>
                <Button size="sm" icon={Upload} onClick={() => fileRef.current?.click()}>
                  Backup importieren
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  aria-label="Backup-Datei wählen"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void doImport(f);
                  }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[14px] font-semibold text-white">Beispieldaten</div>
                <p className="text-[12.5px] text-ink-400">{examples ? `${plural(examples, 'Beispiel', 'Beispiele')} in Erfolgen und Garage` : 'Keine Beispiele mehr vorhanden'}</p>
              </div>
              <Button size="sm" icon={Trash2} onClick={doClearExamples} disabled={!examples} className="self-start sm:self-auto">
                Entfernen
              </Button>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-rose-400/20 bg-rose-500/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[14px] font-semibold text-white">Alles zurücksetzen</div>
                <p className="text-[12.5px] text-ink-400">Setzt die App auf den Anfangszustand zurück.</p>
              </div>
              <Button variant="danger" size="sm" icon={RotateCcw} onClick={() => void doReset()} className="self-start sm:self-auto">
                Zurücksetzen
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </Anchor>
  );
}

function snapshot(): Partial<AppState> {
  const st = useApp.getState();
  return {
    profile: st.profile,
    onboarded: st.onboarded,
    settings: st.settings,
    season: st.season,
    favorites: st.favorites,
    customRaces: st.customRaces,
    routes: st.routes,
    checklist: st.checklist,
    gear: st.gear,
    bikeLook: st.bikeLook,
    results: st.results,
    raceDay: st.raceDay,
    nutrition: st.nutrition,
  };
}

const SOURCES: { group: string; items: { name: string; text: string; href: string }[] }[] = [
  {
    group: 'Karten & Daten',
    items: [
      { name: 'OpenStreetMap', text: 'Kartendaten © OpenStreetMap-Mitwirkende (ODbL)', href: 'https://www.openstreetmap.org/copyright' },
      { name: 'CARTO', text: 'Kartenstile „Nacht“ und „Hell“', href: 'https://carto.com/attributions' },
      {
        name: 'Esri World Imagery',
        text: 'Satellitenbilder: Esri, Maxar, Earthstar Geographics',
        href: 'https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9',
      },
      { name: 'CyclOSM', text: 'Radkarte (CC BY-SA)', href: 'https://www.cyclosm.org' },
      { name: 'OpenTopoMap', text: 'Topografische Karte (CC BY-SA), SRTM', href: 'https://opentopomap.org/about' },
      { name: 'Terrain Tiles', text: 'Höhendaten von Mapzen auf AWS (u. a. SRTM, GMTED2010, ETOPO1)', href: 'https://registry.opendata.aws/terrain-tiles/' },
    ],
  },
  {
    group: 'Routing & Suche',
    items: [
      { name: 'BRouter', text: 'Radrouting mit Höhenprofil', href: 'https://brouter.de' },
      { name: 'OSRM (FOSSGIS)', text: 'Routing über routing.openstreetmap.de', href: 'https://routing.openstreetmap.de/about.html' },
      { name: 'Photon', text: 'Ortssuche von komoot', href: 'https://photon.komoot.io' },
    ],
  },
  {
    group: 'Software & Schriften',
    items: [
      {
        name: 'Open Source',
        text: 'React, MapLibre GL JS, three.js, React Three Fiber, drei, Motion, Zustand, Lucide, Supercluster, Vite, Tailwind CSS',
        href: 'https://github.com/maplibre/maplibre-gl-js',
      },
      { name: 'Schriften', text: 'Inter, Barlow Condensed, JetBrains Mono (SIL Open Font License)', href: 'https://openfontlicense.org' },
    ],
  },
];

function About({ className }: { className?: string }) {
  return (
    <Anchor id="quellen" className={className}>
      <Card level={2} title="Über TriAtlas" subtitle="Quellen, Lizenzen und Hinweise" icon={Info} accent="#9aa7c2">
        <p className="max-w-3xl text-[13.5px] leading-relaxed text-ink-300">
          TriAtlas ist ein unabhängiges All-in-one für Triathlet:innen. Alle Prognosen beruhen auf nachvollziehbaren Formeln – Radphysik, VDOT, CSS und klassische Trainingszonen.{' '}
          <b className="text-white">Keine KI.</b>
        </p>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          {SOURCES.map((g) => (
            <div key={g.group}>
              <div className="mb-1.5 text-[12px] font-bold tracking-wide text-ink-400 uppercase">{g.group}</div>
              <ul className="flex flex-col">
                {g.items.map((it) => (
                  <li key={it.name}>
                    <a
                      href={it.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group -mx-2 flex items-start justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[0.04]"
                    >
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold text-ink-100 group-hover:text-white">{it.name}</span>
                        <span className="block text-[12px] text-ink-400">{it.text}</span>
                      </span>
                      <ArrowUpRight size={14} className="mt-1 shrink-0 text-ink-500 group-hover:text-white" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-4 border-t border-white/[0.07] pt-4 text-[12px] leading-relaxed text-ink-400">
          Renntermine sind zum Teil aus früheren Austragungen geschätzt – bitte immer beim Veranstalter prüfen. Marken wie IRONMAN oder Challenge gehören ihren Inhabern; TriAtlas
          steht in keiner Verbindung zu den Veranstaltern.
        </p>
      </Card>
    </Anchor>
  );
}
