import { useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Archive, ArchiveRestore, Bike, Camera, Check, Gauge, Palette, Pencil, Plus, Shuffle, Trash2, Wind, Wrench } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge, Button, Card, Chip, EmptyState, IconButton, PageHeader, SectionTitle, Stat, cx } from '@/components/ui/primitives';
import { NumberField, Switch } from '@/components/ui/inputs';
import { useApp } from '@/store/app';
import { confirmDialog, toast } from '@/store/ui';
import { fmtDate, fmtNum, fmtSpeed } from '@/lib/format';
import { parseLocalDate } from '@/lib/dates';
import { DEFAULT_BIKE, flatSpeedKmh, speedForPower, type BikeParams } from '@/lib/physics';
import { TriBikeScene, type TriBikeHandle } from '@/three/TriBike';
import type { BikeLook, GearItem, GearKind } from '@/types';
import { GEAR_KIND, GEAR_KIND_ORDER, LOOK_PRESETS, SWATCHES, WEAR, itemStatus, randomLook, wearStatus } from './gear';
import { GearEditor } from './GearEditor';

// ---------------------------------------------------------------------------
//  Garage: the bike in 3D with a colour configurator, the aero setup that
//  feeds every bike calculation, and all material with km and service state.
// ---------------------------------------------------------------------------

export default function GaragePage(_props: { param: string | null }) {
  const gear = useApp((s) => s.gear);
  const [editing, setEditing] = useState<GearItem | 'new' | null>(null);
  const [newKind, setNewKind] = useState<GearKind>('rad');
  const [filter, setFilter] = useState<'alle' | GearKind>('alle');
  const [showRetired, setShowRetired] = useState(false);

  const active = gear.filter((g) => !g.retired);
  const retired = gear.filter((g) => g.retired);
  const kinds = GEAR_KIND_ORDER.filter((k) => active.some((g) => g.kind === k));
  const shown = filter === 'alle' ? active : active.filter((g) => g.kind === filter);
  const due = active.filter((g) => itemStatus(g).status === 'over').length;
  const soon = active.filter((g) => itemStatus(g).status === 'soon').length;
  const bikeKm = active.filter((g) => g.kind === 'rad').reduce((a, g) => a + g.km, 0);
  const examples = gear.filter((g) => g.example);

  const add = (kind: GearKind = 'rad') => {
    setNewKind(kind);
    setEditing('new');
  };

  return (
    <Page wide>
      <PageHeader
        eyebrow={
          <>
            <Wrench size={15} /> Ich
          </>
        }
        title="Garage"
        subtitle="Dein Rad in 3D gestalten, das Aero-Setup für alle Rad-Rechnungen festlegen und Material mit Kilometern und Wartung im Blick behalten."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => add('rad')}>
            Material hinzufügen
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <BikeHero onAddBike={() => add('rad')} />
        <Configurator />
        <AeroCard className="xl:col-span-2" />
      </div>

      <section className="mt-10">
        <SectionTitle
          action={
            examples.length > 0 && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  const st = useApp.getState();
                  examples.forEach((g) => st.removeGear(g.id));
                  toast({ kind: 'ok', title: 'Beispiel-Material entfernt' });
                }}
              >
                Beispiele entfernen
              </Button>
            )
          }
        >
          Material
        </SectionTitle>

        <div className="card mb-4 grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          <Stat label="Im Einsatz" value={fmtNum(active.length)} unit={active.length === 1 ? 'Teil' : 'Teile'} icon={Wrench} color="#7dd3fc" />
          <Stat label="Rad-Kilometer" value={fmtNum(bikeKm)} unit="km" icon={Bike} color="#b4ff39" />
          <Stat label={WEAR.over.label} value={fmtNum(due)} icon={WEAR.over.icon} color={WEAR.over.color} sub={due ? 'Wartung oder Ersatz' : 'nichts offen'} />
          <Stat label={WEAR.soon.label} value={fmtNum(soon)} icon={WEAR.soon.icon} color={WEAR.soon.color} sub="ab 80 % des Intervalls" />
        </div>

        {active.length > 0 && kinds.length > 1 && (
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <Chip active={filter === 'alle'} onClick={() => setFilter('alle')}>
              Alle · {active.length}
            </Chip>
            {kinds.map((k) => (
              <Chip key={k} active={filter === k} onClick={() => setFilter(k)} icon={GEAR_KIND[k].icon}>
                {GEAR_KIND[k].plural} · {active.filter((g) => g.kind === k).length}
              </Chip>
            ))}
          </div>
        )}

        {active.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Wrench}
              title="Noch kein Material"
              text="Lege Rad, Laufschuhe oder Neo an – die Garage zählt Kilometer und erinnert an Kettenwechsel und neue Schuhe."
              action={
                <Button variant="primary" icon={Plus} onClick={() => add('rad')}>
                  Erstes Teil anlegen
                </Button>
              }
            />
          </div>
        ) : (
          <motion.div layout className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {shown.map((g) => (
                <GearCard key={g.id} item={g} onEdit={() => setEditing(g)} />
              ))}
            </AnimatePresence>
            <button
              type="button"
              onClick={() => add(filter === 'alle' ? 'laufschuh' : filter)}
              className="flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-[24px] md:min-h-[180px] border border-dashed border-white/12 text-ink-400 transition-colors hover:border-white/25 hover:bg-white/[0.03] hover:text-white"
            >
              <Plus size={22} />
              <span className="text-[14px] font-semibold">{filter === 'alle' ? 'Teil hinzufügen' : `${GEAR_KIND[filter].label} hinzufügen`}</span>
            </button>
          </motion.div>
        )}

        {retired.length > 0 && (
          <div className="mt-6">
            <button
              type="button"
              className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-ink-300 hover:text-white"
              onClick={() => setShowRetired((v) => !v)}
              aria-expanded={showRetired}
            >
              <Archive size={15} /> Ausgemustert · {retired.length}
            </button>
            {showRetired && (
              <div className="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
                {retired.map((g) => (
                  <RetiredRow key={g.id} item={g} />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <GearEditor open={editing !== null} item={editing === 'new' ? null : editing} defaultKind={newKind} onClose={() => setEditing(null)} />
    </Page>
  );
}

// ---------------------------------------------------------------------------
//  3D hero
// ---------------------------------------------------------------------------
function BikeHero({ onAddBike }: { onAddBike: () => void }) {
  const look = useApp((s) => s.bikeLook);
  const bike = useApp((s) => s.gear.find((g) => g.kind === 'rad' && !g.retired));
  const handle = useRef<TriBikeHandle>(null);
  const next = useMemo(() => {
    if (!bike?.maintenance?.length) return null;
    return bike.maintenance.map((m) => ({ ...m, left: m.everyKm - (bike.km - m.lastKm) })).sort((a, b) => a.left - b.left)[0];
  }, [bike]);

  const photo = () => {
    const url = handle.current?.snapshot({
      title: bike?.name ?? 'Mein Tri-Bike',
      subtitle: bike ? `${fmtNum(bike.km)} km${bike.brand ? ` · ${bike.brand}` : ''}` : undefined,
      accent: look.accent,
    });
    if (!url) {
      toast({
        kind: 'error',
        title: 'Foto nicht möglich',
        text: 'Die 3D-Ansicht ist gerade nicht verfügbar.',
      });
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = 'triatlas-bike.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast({ kind: 'ok', title: 'Foto gespeichert', text: 'triatlas-bike.png' });
  };

  return (
    <section className="card relative h-[420px] overflow-hidden p-0 sm:h-[480px] xl:h-auto xl:min-h-[600px]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_75%,rgb(46_230_255/0.12),transparent_60%),radial-gradient(ellipse_at_20%_10%,rgb(180_255_57/0.08),transparent_50%)]" />
      <TriBikeScene
        look={look}
        handle={handle}
        className="absolute inset-0"
        fallback={
          <div className="grid h-full place-items-center p-8 text-center text-[14px] text-ink-400">
            <div>
              <Bike size={40} className="mx-auto mb-3 text-ink-300" />
              3D-Ansicht nicht verfügbar – dein Browser unterstützt kein WebGL.
            </div>
          </div>
        }
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-5 sm:p-6">
        <div className="pointer-events-auto min-w-0">
          <div className="mb-1 text-[12px] font-semibold tracking-wide text-ink-400 uppercase">Dein Tri-Bike</div>
          {bike ? (
            <>
              <h2 className="truncate font-display text-[30px] leading-none font-bold text-white italic uppercase sm:text-[36px]">{bike.name}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-300">
                <span className="font-display text-[20px] font-bold text-white tabular">{fmtNum(bike.km)}</span> km
                {next && (
                  <Badge color={WEAR[wearStatus(1 - next.left / next.everyKm)].color}>{next.left > 0 ? `${next.label} in ${fmtNum(next.left)} km` : `${next.label} fällig`}</Badge>
                )}
              </div>
            </>
          ) : (
            <>
              <h2 className="font-display text-[30px] leading-none font-bold text-white italic uppercase">Showroom</h2>
              <Button size="xs" variant="secondary" icon={Plus} className="mt-3" onClick={onAddBike}>
                Rad anlegen
              </Button>
            </>
          )}
        </div>
        <IconButton icon={Camera} label="Als Bild speichern" onClick={photo} className="pointer-events-auto glass" />
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 p-5 text-[12px] text-ink-400 sm:p-6">
        <span className="glass-strong rounded-full px-3 py-1.5">
          Ziehen zum Drehen<span className="hidden sm:inline"> · Mausrad/Pinch zum Zoomen</span>
        </span>
        <span className="glass-strong rounded-full px-3 py-1.5">
          {look.disc ? 'Scheibe' : 'Speichen'} hinten · {look.triSpoke ? 'Trispoke' : 'Speichen'} vorne
        </span>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
//  Colour configurator
// ---------------------------------------------------------------------------
const SLOTS: { key: 'frame' | 'accent' | 'rim' | 'tape'; label: string }[] = [
  { key: 'frame', label: 'Rahmen' },
  { key: 'accent', label: 'Akzente' },
  { key: 'rim', label: 'Felgen' },
  { key: 'tape', label: 'Lenkerband & Pads' },
];

function Configurator() {
  const look = useApp((s) => s.bikeLook);
  const setLook = useApp((s) => s.setBikeLook);
  const activePreset = LOOK_PRESETS.find((p) => (Object.keys(p.look) as (keyof typeof p.look)[]).every((k) => p.look[k].toLowerCase() === look[k].toLowerCase()));
  return (
    <Card
      title="Lackierung"
      subtitle={activePreset ? `Schema „${activePreset.name}“` : 'Eigenes Schema'}
      icon={Palette}
      accent={look.accent}
      action={<IconButton icon={Shuffle} label="Zufälliges Schema" size="sm" onClick={() => setLook(randomLook())} />}
    >
      <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-6 xl:grid-cols-3">
        {LOOK_PRESETS.map((p) => {
          const on = p === activePreset;
          return (
            <button
              key={p.name}
              type="button"
              onClick={() => setLook(p.look)}
              aria-pressed={on}
              className={cx(
                'flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border px-2 py-2.5 transition-colors',
                on ? 'border-white/30 bg-white/[0.08]' : 'border-white/[0.07] hover:border-white/20',
              )}
            >
              <PresetSwatch look={p.look} />
              <span className="max-w-full truncate text-[11px] font-semibold text-ink-200">{p.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-4">
        {SLOTS.map((s) => (
          <div key={s.key}>
            <div className="mb-2 flex items-center justify-between">
              <span className="label">{s.label}</span>
              <span className="font-mono text-[11px] text-ink-500 uppercase">{look[s.key]}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {SWATCHES[s.key].map((c) => (
                <ColorDot key={c} color={c} active={look[s.key].toLowerCase() === c.toLowerCase()} onClick={() => setLook({ [s.key]: c })} />
              ))}
              <label
                className="relative grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-dashed border-white/25 text-ink-300 hover:border-white/50 hover:text-white"
                title="Eigene Farbe"
              >
                <Plus size={14} />
                <input
                  type="color"
                  value={look[s.key]}
                  onChange={(e) => setLook({ [s.key]: e.target.value })}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label={`${s.label}: eigene Farbe`}
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-white/[0.06] pt-4">
        <Switch checked={look.disc} onChange={(v) => setLook({ disc: v })} label="Scheibenrad hinten" description="Geschlossene Scheibe statt Speichen" />
        <Switch checked={look.triSpoke} onChange={(v) => setLook({ triSpoke: v })} label="Trispoke vorne" description="Drei Carbon-Speichen statt Speichenrad" />
      </div>
    </Card>
  );
}

function PresetSwatch({ look }: { look: Pick<BikeLook, 'frame' | 'accent' | 'rim' | 'tape'> }) {
  return (
    <span className="relative block h-9 w-9 overflow-hidden rounded-full border border-white/15" style={{ background: look.frame }}>
      <span
        className="absolute inset-y-0 right-0 w-1/2"
        style={{
          background: `linear-gradient(135deg, ${look.accent} 0 50%, ${look.tape} 50%)`,
        }}
      />
    </span>
  );
}

function ColorDot({ color, active, onClick }: { color: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`Farbe ${color}`}
      className={cx('grid h-7 w-7 place-items-center rounded-full border transition-transform hover:scale-110', active ? 'border-white ring-2 ring-white/30' : 'border-white/15')}
      style={{ background: color }}
    >
      {active && <Check size={14} strokeWidth={3} style={{ color: isLight(color) ? '#04070d' : '#ffffff' }} />}
    </button>
  );
}

function isLight(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

// ---------------------------------------------------------------------------
//  Aero setup – the values every bike calculation in the app uses
// ---------------------------------------------------------------------------
function AeroCard({ className }: { className?: string }) {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const params: BikeParams = {
    ...DEFAULT_BIKE,
    mass: profile.weight + profile.bikeWeight + 2,
    cda: profile.cda,
    crr: profile.crr,
  };
  const watts = [150, 200, 250, Math.round(profile.ftp * 0.75)].filter((w, i, a) => a.indexOf(w) === i).sort((a, b) => a - b);
  const gain = flatSpeedKmh(200, { ...params, cda: Math.max(0.12, params.cda - 0.01) }) - flatSpeedKmh(200, params);
  // one kilo less on a 10 km climb at 6 % and 250 W
  const climb = (mass: number) => 10_000 / speedForPower(250, 0.06, { ...params, mass });
  const perKg = climb(params.mass) - climb(params.mass - 1);
  return (
    <Card title="Aero-Setup" subtitle="Basis für alle Rad-Rechnungen der App" icon={Wind} accent="#2ee6ff" className={className}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,300px)] lg:items-start">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
          <NumberField
            label="CdA (Luftwiderstandsfläche)"
            value={profile.cda}
            onChange={(v) => setProfile({ cda: v })}
            step={0.005}
            min={0.15}
            max={0.45}
            digits={3}
            unit="m²"
            compact
          />
          <NumberField label="Crr (Rollwiderstand)" value={profile.crr} onChange={(v) => setProfile({ crr: v })} step={0.0005} min={0.002} max={0.012} digits={4} compact />
          <NumberField label="Radgewicht" value={profile.bikeWeight} onChange={(v) => setProfile({ bikeWeight: v })} step={0.1} min={5} max={20} digits={1} unit="kg" compact />
        </div>
        <div className="overflow-hidden rounded-2xl border border-white/[0.07]">
          <table className="w-full text-[13px]">
            <caption className="sr-only">Tempo auf flacher Strecke bei Windstille</caption>
            <thead>
              <tr className="bg-white/[0.03] text-left text-[11.5px] text-ink-400">
                <th className="px-3 py-2 font-semibold">Leistung</th>
                <th className="px-3 py-2 text-right font-semibold">Tempo flach</th>
                <th className="px-3 py-2 text-right font-semibold">40 km</th>
              </tr>
            </thead>
            <tbody>
              {watts.map((w) => {
                const v = flatSpeedKmh(w, params);
                const ftpRow = w === Math.round(profile.ftp * 0.75);
                return (
                  <tr key={w} className="border-t border-white/[0.05]">
                    <td className="px-3 py-2 text-ink-200 tabular">
                      {w} W{ftpRow && <span className="ml-1.5 text-[11px] text-ink-400">75 % FTP</span>}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-white tabular">{fmtSpeed(v)}</td>
                    <td className="px-3 py-2 text-right text-ink-300 tabular">{fmtMinutes((40 / v) * 60)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-3">
          <Insight
            icon={Gauge}
            color="#2ee6ff"
            value={`+${fmtNum(gain, 2)} km/h`}
            text="bei 200 W für 0,01 m² weniger CdA – Position und Helm sind oft günstiger als neue Laufräder."
          />
          <Insight icon={Bike} color="#b4ff39" value={`${fmtNum(perKg, 0)} s`} text="schneller pro Kilo weniger auf 10 km Anstieg mit 6 % bei 250 W." />
        </div>
      </div>
      <p className="mt-4 text-[12px] text-ink-500">
        Gilt für Strecken, Race Day und Rechner. Systemgewicht {fmtNum(params.mass, 1)} kg (Körper {fmtNum(profile.weight, 1)} kg aus dem Profil, Rad, 2 kg Ausrüstung) ·
        Windstille, Luftdichte 1,2 kg/m³.
      </p>
    </Card>
  );
}

function Insight({ icon: Icon, color, value, text }: { icon: typeof Gauge; color: string; value: string; text: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
      <div className="mb-1 flex items-center gap-2">
        <Icon size={15} strokeWidth={2.3} style={{ color }} />
        <span className="font-display text-[24px] leading-none font-bold text-white tabular">{value}</span>
      </div>
      <p className="text-[12.5px] leading-snug text-ink-400">{text}</p>
    </div>
  );
}

const fmtMinutes = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}:${String(m).padStart(2, '0')} h` : `${m} min`;
};

// ---------------------------------------------------------------------------
//  Gear cards
// ---------------------------------------------------------------------------
function GearCard({ item, onEdit }: { item: GearItem; onEdit: () => void }) {
  const K = GEAR_KIND[item.kind];
  const Icon = K.icon;
  const { status } = itemStatus(item);
  const st = WEAR[status];
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState(25);
  const customBtn = useRef<HTMLButtonElement>(null);
  const closeAdding = () => {
    setAdding(false);
    requestAnimationFrame(() => customBtn.current?.focus()); // focus back to „Eigene km“
  };
  const addKm = (km: number) => {
    useApp.getState().addGearKm(item.id, km);
    toast({
      kind: 'ok',
      title: `+${fmtNum(km, Number.isInteger(km) ? 0 : 1)} km`,
      text: item.name,
      action: {
        label: 'Rückgängig',
        run: () => useApp.getState().addGearKm(item.id, -km),
      },
    });
  };
  const since = item.since ? fmtDate(parseLocalDate(item.since), 'medium') : null;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="card flex flex-col gap-4 p-5"
    >
      <header className="flex items-start gap-3">
        <span
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/[0.05]"
          style={{ color: K.color, boxShadow: `0 0 26px -8px ${K.color}` }}
        >
          <Icon size={20} strokeWidth={2.1} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[16px] font-semibold text-white">{item.name}</h3>
          <p className="flex min-w-0 items-center gap-2 text-[12.5px] text-ink-400">
            {item.example && <Badge className="shrink-0">Beispiel</Badge>}
            <span className="truncate">{[K.label, item.brand, since && `seit ${since}`].filter(Boolean).join(' · ')}</span>
          </p>
        </div>
        <div className="-mt-0.5 -mr-1 flex shrink-0 items-center gap-1.5">
          <IconButton icon={Pencil} label="Bearbeiten" size="sm" onClick={onEdit} />
          <IconButton
            icon={Archive}
            label="Ausmustern"
            size="sm"
            onClick={() => {
              useApp.getState().upsertGear({ ...item, retired: true });
              toast({
                kind: 'info',
                title: 'Ausgemustert',
                text: item.name,
                action: {
                  label: 'Rückgängig',
                  run: () => useApp.getState().upsertGear({ ...item, retired: false }),
                },
              });
            }}
          />
        </div>
      </header>

      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="font-display text-[34px] leading-none font-bold text-white tabular">{fmtNum(item.km)}</div>
          <div className="mt-1 text-[12px] text-ink-400">{item.maxKm ? `von ${fmtNum(item.maxKm)} km Lebensdauer` : 'Kilometer gesamt'}</div>
        </div>
        {item.maxKm || item.maintenance?.length ? (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: st.color }}>
            <st.icon size={15} strokeWidth={2.4} /> {st.label}
          </span>
        ) : null}
      </div>

      {item.maxKm ? <WearBar value={item.km} max={item.maxKm} /> : null}

      {item.maintenance && item.maintenance.length > 0 && (
        <ul className="flex flex-col gap-2.5 border-t border-white/[0.06] pt-3">
          {item.maintenance.map((m) => {
            const since = Math.max(0, item.km - m.lastKm);
            const s = wearStatus(since / m.everyKm);
            return (
              <li key={m.id} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate font-medium text-ink-100">{m.label}</span>
                    <span className="shrink-0 text-ink-400 tabular">
                      {fmtNum(since)} / {fmtNum(m.everyKm)} km
                    </span>
                  </div>
                  <WearBar value={since} max={m.everyKm} thin />
                </div>
                <Button
                  size="xs"
                  variant={s === 'ok' ? 'ghost' : 'secondary'}
                  icon={Check}
                  aria-label={`${m.label} erledigt`}
                  title="Erledigt – Intervall neu starten"
                  onClick={() => {
                    const prev = m.lastKm;
                    useApp.getState().serviceGear(item.id, m.id);
                    toast({
                      kind: 'ok',
                      title: `${m.label} erledigt`,
                      text: `Nächstes Mal bei ${fmtNum(item.km + m.everyKm)} km`,
                      action: {
                        label: 'Rückgängig',
                        run: () => {
                          const g = useApp.getState().gear.find((x) => x.id === item.id);
                          if (g)
                            useApp.getState().upsertGear({
                              ...g,
                              maintenance: g.maintenance?.map((x) => (x.id === m.id ? { ...x, lastKm: prev } : x)),
                            });
                        },
                      },
                    });
                  }}
                >
                  <span className="hidden sm:inline">Erledigt</span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {item.notes && <p className="line-clamp-2 text-[12.5px] text-ink-400">{item.notes}</p>}

      <footer className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-3">
        {adding ? (
          <div
            className="flex w-full items-center gap-2"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                closeAdding();
              } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                const v = Number(e.target.value.replace(',', '.'));
                if (Number.isFinite(v) && v > 0) {
                  addKm(Math.min(5000, Number(v.toFixed(1))));
                  closeAdding();
                }
              }
            }}
          >
            <NumberField
              className="flex-1"
              ariaLabel={`Gefahrene Kilometer für ${item.name}`}
              autoFocus
              value={custom}
              onChange={setCustom}
              min={0.1}
              max={5000}
              step={5}
              digits={1}
              unit="km"
              compact
            />
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                if (custom > 0) addKm(custom);
                closeAdding();
              }}
            >
              Hinzufügen
            </Button>
            <Button size="sm" variant="ghost" onClick={closeAdding}>
              Abbrechen
            </Button>
          </div>
        ) : (
          <>
            {(item.kind === 'laufschuh' || item.kind === 'neo' ? [5, 10, 21] : [25, 50, 100]).map((km) => (
              <Button key={km} size="xs" variant="secondary" aria-label={`+${km} km für ${item.name}`} onClick={() => addKm(km)}>
                +{km}
              </Button>
            ))}
            <Button ref={customBtn} size="xs" variant="ghost" icon={Plus} onClick={() => setAdding(true)}>
              Eigene km
            </Button>
          </>
        )}
      </footer>
    </motion.article>
  );
}

function WearBar({ value, max, thin }: { value: number; max: number; thin?: boolean }) {
  const ratio = max > 0 ? value / max : 0;
  const st = WEAR[wearStatus(ratio)];
  return (
    <div
      className={cx('relative overflow-hidden rounded-full bg-white/[0.07]', thin ? 'h-1.5' : 'h-2.5')}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-label={`${fmtNum(Math.min(999, ratio * 100))} % – ${st.label}`}
    >
      <div
        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700"
        style={{
          width: `${Math.min(100, ratio * 100)}%`,
          background: st.color,
        }}
      />
    </div>
  );
}

function RetiredRow({ item }: { item: GearItem }) {
  const K = GEAR_KIND[item.kind];
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
      <K.icon size={17} className="shrink-0 text-ink-400" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-medium text-ink-200">{item.name}</div>
        <div className="text-[12px] text-ink-500 tabular">{fmtNum(item.km)} km</div>
      </div>
      <IconButton icon={ArchiveRestore} label="Wieder in Gebrauch nehmen" size="sm" onClick={() => useApp.getState().upsertGear({ ...item, retired: false })} />
      <IconButton
        icon={Trash2}
        label="Endgültig löschen"
        size="sm"
        onClick={async () => {
          const ok = await confirmDialog({
            title: `„${item.name}“ löschen?`,
            text: 'Das Teil und seine Kilometer werden entfernt.',
            confirmLabel: 'Löschen',
            danger: true,
          });
          if (ok) useApp.getState().removeGear(item.id);
        }}
      />
    </div>
  );
}

export function KindIcon({ kind, size = 16 }: { kind: GearKind; size?: number }): ReactNode {
  const I = GEAR_KIND[kind].icon;
  return <I size={size} style={{ color: GEAR_KIND[kind].color }} />;
}
