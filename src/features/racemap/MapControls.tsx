import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Compass, Layers, Maximize2, Minus, Mountain, Plus, WifiOff } from 'lucide-react';
import type { ML } from '@/map/maplibre';
import { STYLES } from '@/map/styles';
import { useApp, type MapStyleId } from '@/store/app';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { CATS } from '@/data/raceUtils';
import { MARKER_SIZE } from './RaceLayers';
import { useMapUi } from './mapStore';
import { IconButton, cx } from '@/components/ui/primitives';
import { Switch } from '@/components/ui/inputs';

// ---------------------------------------------------------------------------
//  Basemap + layer popover
// ---------------------------------------------------------------------------
export function LayerPopover({ offline, onClose, variant = 'races' }: { offline: boolean; onClose: () => void; variant?: 'races' | 'routes' }) {
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const seasonTrip = useMapUi((s) => s.seasonTrip);
  const setSeasonTrip = useMapUi((s) => s.setSeasonTrip);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (ref.current && !ref.current.contains(t) && !t.closest('[data-layer-toggle]')) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.97 }}
      transition={{ duration: 0.18 }}
      className="glass-strong w-[300px] origin-top-right rounded-3xl p-4"
      role="dialog"
      aria-label="Kartenebenen"
    >
      <div className="label mb-2.5">Basiskarte</div>
      <div className="grid grid-cols-5 gap-2">
        {STYLES.map((s) => {
          const active = settings.mapStyle === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSettings({ mapStyle: s.id as MapStyleId })}
              className="group flex flex-col items-center gap-1.5"
              aria-pressed={active}
            >
              <span
                className={cx(
                  'h-11 w-11 rounded-xl border-2 transition-all',
                  active ? 'border-white shadow-[0_0_0_3px_rgb(255_255_255/0.12)]' : 'border-white/10 group-hover:border-white/30',
                )}
                style={{ background: s.preview }}
              />
              <span className={cx('text-[10.5px] font-bold', active ? 'text-white' : 'text-ink-400')}>{s.label}</span>
            </button>
          );
        })}
      </div>
      {offline && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-warn/25 bg-warn/10 px-3 py-2 text-[12px] text-ink-200">
          <WifiOff size={14} className="mt-0.5 shrink-0 text-warn" />
          Keine Verbindung zu den Kartendiensten – es wird die eingebaute Reliefkarte gezeigt.
        </p>
      )}
      <div className="divider my-4" />
      <div className="space-y-1">
        <Switch checked={settings.terrain} onChange={(v) => setSettings({ terrain: v })} label="3D-Gelände" description={offline ? 'Nutzt Online-Höhendaten' : 'Berge plastisch, beim Neigen'} />
        <Switch checked={settings.hillshade} onChange={(v) => setSettings({ hillshade: v })} label="Schummerung" description="Reliefschatten" />
        <Switch checked={settings.globe} onChange={(v) => setSettings({ globe: v })} label="Globus" description="Erdkugel beim Herauszoomen" />
        {variant === 'races' && (
          <>
            <Switch checked={settings.showCourses} onChange={(v) => setSettings({ showCourses: v })} label="Radstrecken" />
            <Switch checked={seasonTrip} onChange={setSeasonTrip} label="Saison-Reiseroute" description="Bögen zwischen deinen Rennen" />
            <Switch checked={settings.labels} onChange={(v) => setSettings({ labels: v })} label="Namen anzeigen" />
          </>
        )}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
//  Zoom / compass / tilt / fit controls
// ---------------------------------------------------------------------------
export function NavControls({
  map,
  onFitAll,
  className,
  fitLabel = 'Alle Treffer zeigen',
}: {
  map: ML.Map | null;
  onFitAll: () => void;
  className?: string;
  fitLabel?: string;
}) {
  const [bearing, setBearing] = useState(0);
  const [pitch, setPitch] = useState(0);
  useEffect(() => {
    if (!map) return;
    const upd = () => {
      setBearing(map.getBearing());
      setPitch(map.getPitch());
    };
    upd();
    map.on('rotate', upd);
    map.on('pitch', upd);
    return () => {
      map.off('rotate', upd);
      map.off('pitch', upd);
    };
  }, [map]);
  const tilted = pitch > 5;
  return (
    <div className={cx('glass flex flex-col overflow-hidden rounded-2xl', className)}>
      <CtrlBtn label="Hineinzoomen" onClick={() => map?.zoomIn({ duration: 350 })}>
        <Plus size={17} />
      </CtrlBtn>
      <CtrlBtn label="Herauszoomen" onClick={() => map?.zoomOut({ duration: 350 })}>
        <Minus size={17} />
      </CtrlBtn>
      <CtrlBtn label="Nach Norden ausrichten" onClick={() => map?.easeTo({ bearing: 0, pitch: 0, duration: 700 })}>
        <Compass size={17} style={{ transform: `rotate(${-bearing - 45}deg)`, transition: 'transform .15s' }} />
      </CtrlBtn>
      <CtrlBtn
        label={tilted ? '2D-Ansicht' : '3D-Ansicht (neigen)'}
        active={tilted}
        onClick={() => map?.easeTo({ pitch: tilted ? 0 : 58, bearing: tilted ? 0 : map.getBearing() - 18, duration: 900 })}
      >
        <span className="font-display text-[13px] font-extrabold">{tilted ? '2D' : '3D'}</span>
      </CtrlBtn>
      <CtrlBtn label={fitLabel} onClick={onFitAll}>
        <Maximize2 size={16} />
      </CtrlBtn>
    </div>
  );
}

function CtrlBtn({ label, onClick, children, active }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx(
        'grid h-10 w-10 place-items-center border-b border-white/[0.06] transition-colors last:border-b-0',
        active ? 'bg-white/[0.12] text-white' : 'text-ink-200 hover:bg-white/[0.08] hover:text-white',
      )}
    >
      {children}
    </button>
  );
}

export function LayerButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <span data-layer-toggle>
      <IconButton icon={Layers} label="Kartenebenen" active={open} onClick={onToggle} className="glass !rounded-2xl" />
    </span>
  );
}

// ---------------------------------------------------------------------------
//  Legend
// ---------------------------------------------------------------------------
export function MapLegend({ className, collapsed }: { className?: string; collapsed?: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  useEffect(() => {
    setOpen(!collapsed);
  }, [collapsed]);
  return (
    <div className={cx('glass rounded-2xl text-[11.5px]', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 font-bold text-ink-200"
        aria-expanded={open}
      >
        Legende
        <span className="text-ink-500">{open ? '–' : '+'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <ul className="space-y-1.5 px-3 pb-3">
              {CATS.map((c) => (
                <li key={c} className="flex items-center gap-2.5 text-ink-200">
                  <span className="grid w-[18px] place-items-center">
                    <span
                      className="rounded-full border-2 border-ink-950"
                      style={{ width: MARKER_SIZE[c], height: MARKER_SIZE[c], background: CAT_HEX[c], boxShadow: `0 0 8px ${CAT_HEX[c]}` }}
                    />
                  </span>
                  {CAT_META[c].label}
                </li>
              ))}
              <li className="flex items-center gap-2.5 text-ink-200">
                <span className="grid w-[18px] place-items-center">
                  <span className="h-4 w-4 rounded-full border-[1.5px] border-dashed border-white/70 bg-transparent" />
                </span>
                In deiner Saison
              </li>
              <li className="flex items-center gap-2.5 text-ink-200">
                <span className="grid w-[18px] place-items-center">
                  <span className="h-[3px] w-[18px] rounded-full bg-[linear-gradient(90deg,#2ee6ff,#b4ff39,#ff6a3d)]" />
                </span>
                Radstrecke (Start → Ziel)
              </li>
              <li className="flex items-center gap-2.5 text-ink-200">
                <span className="grid w-[18px] place-items-center">
                  <Mountain size={13} className="text-ink-300" />
                </span>
                mit 3D-Gelände
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function OfflineBadge({ className }: { className?: string }) {
  return (
    <div className={cx('glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-semibold text-ink-200', className)} title="Kartendienste nicht erreichbar – vereinfachte Weltkarte aus den App-Daten">
      <WifiOff size={14} className="text-warn" />
      Offline-Karte
    </div>
  );
}
