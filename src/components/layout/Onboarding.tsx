import { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Bike, Check, Footprints, MapPinned, Mountain, Sparkles, Waves } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useApp } from '@/store/app';
import { useUi } from '@/store/ui';
import { Modal } from '@/components/ui/feedback';
import { Button, LogoMark, cx } from '@/components/ui/primitives';
import { DurationField, NumberField, Segmented, Select, TextField } from '@/components/ui/inputs';
import { CITIES } from '@/data/cities';
import { CATS, CAT_DISTANCE_TEXT } from '@/data/raceUtils';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import type { Gender } from '@/types';
import { fmtNum } from '@/lib/format';

const TriOrb = lazy(() => import('@/three/TriOrb'));

export function celebrate() {
  if (document.documentElement.dataset.reducedMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#2ee6ff', '#b4ff39', '#ff6a3d', '#ffffff'];
  confetti({ particleCount: 90, spread: 75, origin: { y: 0.65 }, colors, zIndex: 200 });
  window.setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors, zIndex: 200 }), 180);
  window.setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors, zIndex: 200 }), 320);
}

const STEPS = ['Willkommen', 'Über dich', 'Leistung', 'Fokus'];

export function Onboarding() {
  const open = useUi((s) => s.onboardingOpen);
  const setOpen = useUi((s) => s.setOnboarding);
  const onboarded = useApp((s) => s.onboarded);
  const intro = useApp((s) => s.settings.intro);
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const complete = useApp((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);

  useEffect(() => {
    if (!onboarded && intro) {
      const id = window.setTimeout(() => setOpen(true), 900);
      return () => window.clearTimeout(id);
    }
  }, [onboarded, intro, setOpen]);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const close = () => {
    setOpen(false);
    complete();
  };
  const go = (d: number) => {
    setDir(d);
    setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + d)));
  };
  const finish = () => {
    close();
    window.setTimeout(celebrate, 250);
  };

  return (
    <Modal open={open} onClose={close} size="lg" bare label="Willkommen bei TriAtlas – Einrichtung">
      <div className="flex min-h-[560px] flex-col">
        <div className="flex items-center gap-2 px-6 pt-6 pr-16 sm:px-8">
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1">
              <div className="h-1 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: 'var(--tri-gradient)' }}
                  animate={{ width: i <= step ? '100%' : '0%' }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
              <div className={cx('mt-1.5 hidden text-[11px] font-bold tracking-wide uppercase sm:block', i <= step ? 'text-ink-200' : 'text-ink-500')}>{s}</div>
            </div>
          ))}
        </div>

        <div className="relative flex-1 overflow-hidden">
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div
              key={step}
              custom={dir}
              initial={{ opacity: 0, x: dir * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -40 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="px-6 py-6 sm:px-8"
            >
              {step === 0 && (
                <div className="grid items-center gap-6 md:grid-cols-[1fr_1.1fr]">
                  <div className="relative mx-auto aspect-square w-full max-w-[300px]">
                    <Suspense
                      fallback={
                        <div className="grid h-full place-items-center">
                          <LogoMark size={120} />
                        </div>
                      }
                    >
                      <TriOrb className="h-full w-full" />
                    </Suspense>
                  </div>
                  <div>
                    <div className="mb-2 text-[13px] font-bold tracking-wide text-swim uppercase">Willkommen bei</div>
                    <h2 className="font-display text-[52px] leading-[0.9] font-extrabold text-white italic uppercase">
                      Tri<span className="tri-text">Atlas</span>
                    </h2>
                    <p className="mt-3 text-[15px] text-ink-300">
                      Dein Cockpit für Rennen, Strecken und Saison – mit 3D-Geländemodellen, Rechnern und Race-Day-Tools. Alles läuft lokal in deinem Browser.
                    </p>
                    <ul className="mt-5 space-y-2.5">
                      {[
                        { icon: MapPinned, c: '#2ee6ff', t: 'Rennkarte mit Filtern, Prognosen & Saisonplanung' },
                        { icon: Mountain, c: '#b4ff39', t: 'Radstrecken als 3D-Gelände mit Flyover' },
                        { icon: Sparkles, c: '#ff6a3d', t: 'Rechner, Checklisten, Garage & Medaillen-Vitrine' },
                      ].map((f) => (
                        <li key={f.t} className="flex items-center gap-3 text-[14px] text-ink-200">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.06]" style={{ color: f.c }}>
                            <f.icon size={16} />
                          </span>
                          {f.t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="mx-auto max-w-xl">
                  <h2 className="font-display text-[34px] leading-none font-bold text-white italic uppercase">Erzähl uns von dir</h2>
                  <p className="mt-2 text-[14px] text-ink-400">Für Altersklasse, Prognosen und Physik-Modelle. Alles bleibt auf deinem Gerät.</p>
                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    <TextField label="Vorname (optional)" value={profile.name} onChange={(v) => setProfile({ name: v })} placeholder="z. B. Alex" className="sm:col-span-2" />
                    <div className="flex flex-col gap-1.5">
                      <span className="label">Wertung</span>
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
                    </div>
                    <NumberField label="Jahrgang" value={profile.birthYear} onChange={(v) => setProfile({ birthYear: v })} min={1930} max={2015} />
                    <NumberField label="Gewicht" value={profile.weight} onChange={(v) => setProfile({ weight: v })} unit="kg" min={35} max={150} step={0.5} digits={1} />
                    <NumberField label="Größe" value={profile.height} onChange={(v) => setProfile({ height: v })} unit="cm" min={130} max={220} />
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="mx-auto max-w-xl">
                  <h2 className="font-display text-[34px] leading-none font-bold text-white italic uppercase">Deine Leistungswerte</h2>
                  <p className="mt-2 text-[14px] text-ink-400">Keine Ahnung? Lass die Standardwerte stehen – du kannst sie jederzeit im Profil anpassen.</p>
                  <div className="mt-6 grid gap-4 sm:grid-cols-3">
                    <div className="card p-4">
                      <div className="mb-3 flex items-center gap-2 text-[13px] font-bold text-swim">
                        <Waves size={16} /> Schwimmen
                      </div>
                      <DurationField label="CSS / 100 m" mode="pace" value={profile.css} onChange={(v) => setProfile({ css: v })} hint="Schwellentempo" />
                    </div>
                    <div className="card p-4">
                      <div className="mb-3 flex items-center gap-2 text-[13px] font-bold text-bike">
                        <Bike size={16} /> Rad
                      </div>
                      <NumberField label="FTP" value={profile.ftp} onChange={(v) => setProfile({ ftp: v })} unit="W" min={80} max={500} step={5} compact />
                      <p className="hint mt-1.5">{fmtNum(profile.ftp / profile.weight, 2)} W/kg</p>
                    </div>
                    <div className="card p-4">
                      <div className="mb-3 flex items-center gap-2 text-[13px] font-bold text-run">
                        <Footprints size={16} /> Laufen
                      </div>
                      <DurationField label="Schwelle / km" mode="pace" value={profile.runThreshold} onChange={(v) => setProfile({ runThreshold: v })} hint="~ 10-km-Tempo" />
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="mx-auto max-w-2xl">
                  <h2 className="font-display text-[34px] leading-none font-bold text-white italic uppercase">Was ist dein Ding?</h2>
                  <p className="mt-2 text-[14px] text-ink-400">Wir heben passende Rennen hervor.</p>
                  <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {CATS.map((c) => {
                      const active = profile.favoriteCat === c;
                      return (
                        <button
                          key={c}
                          onClick={() => setProfile({ favoriteCat: c })}
                          className={cx(
                            'card flex flex-col items-start gap-1 p-3.5 text-left transition-all',
                            active ? 'border-white/30 bg-white/[0.09]' : 'hover:border-white/15',
                          )}
                          style={active ? { boxShadow: `0 0 0 1px ${CAT_HEX[c]}, 0 12px 30px -12px ${CAT_HEX[c]}` } : undefined}
                        >
                          <span className="h-2 w-8 rounded-full" style={{ background: CAT_HEX[c] }} />
                          <span className="mt-1 text-[14px] font-bold text-white">{CAT_META[c].label}</span>
                          <span className="text-[11.5px] text-ink-400">{CAT_DISTANCE_TEXT[c]}</span>
                          {active && <Check size={16} className="absolute top-3 right-3" style={{ color: CAT_HEX[c] }} />}
                        </button>
                      );
                    })}
                  </div>
                  <Select
                    className="mt-5"
                    label="Heimatort (für Entfernungen)"
                    value={profile.home?.name ?? ''}
                    onChange={(v) => {
                      const c = CITIES.find((x) => x.name === v);
                      setProfile({ home: c ? { name: c.name, lat: c.lat, lon: c.lon } : null });
                    }}
                    options={[{ value: '', label: 'Kein Heimatort' }, ...CITIES.map((c) => ({ value: c.name, label: c.name }))]}
                  />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-6 py-4 sm:px-8">
          {step === 0 ? (
            <Button variant="ghost" onClick={close}>
              Überspringen
            </Button>
          ) : (
            <Button variant="ghost" icon={ArrowLeft} onClick={() => go(-1)}>
              Zurück
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button variant="tri" iconRight={ArrowRight} onClick={() => go(1)}>
              {step === 0 ? 'Los geht’s' : 'Weiter'}
            </Button>
          ) : (
            <Button variant="tri" icon={Check} onClick={finish}>
              Fertig
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
