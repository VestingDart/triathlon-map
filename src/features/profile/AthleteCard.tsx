import { useMemo, useRef, type PointerEvent } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from 'motion/react';
import { Bike, CalendarRange, Footprints, MapPin, Trophy, Waves } from 'lucide-react';
import { LogoMark } from '@/components/ui/primitives';
import { useApp } from '@/store/app';
import { ageGroup } from '@/lib/misc';
import { CAT_HEX, CAT_META, CHART_HEX, DISCIPLINE_HEX, predictRace } from '@/lib/predict';
import { standardRace } from '@/features/tools/common';
import { fmtDuration, fmtNum, fmtPace } from '@/lib/format';
import { useMotionEnabled } from '@/lib/motion';

// ---------------------------------------------------------------------------
//  "Athletenpass": a holographic card with the key numbers of the profile.
//  Tilts towards the pointer (mouse/pen only, off with reduced motion).
// ---------------------------------------------------------------------------

const CONTOURS = Array.from({ length: 9 }, (_, i) => {
  // irregular rings like the contour lines of a hill
  const r = 40 + i * 34;
  const pts = Array.from({ length: 48 }, (_, k) => {
    const a = (k / 48) * Math.PI * 2;
    const w = 1 + 0.08 * Math.sin(a * 3 + i * 0.7) + 0.05 * Math.sin(a * 5 - i);
    return `${(320 + Math.cos(a) * r * 1.25 * w).toFixed(1)},${(120 + Math.sin(a) * r * w).toFixed(1)}`;
  });
  return `M${pts.join('L')}Z`;
});

export function AthleteCard() {
  const profile = useApp((s) => s.profile);
  const results = useApp((s) => s.results);
  const season = useApp((s) => s.season);
  const motionOn = useMotionEnabled();
  const ag = ageGroup(profile.birthYear, profile.gender);
  const pred = useMemo(() => predictRace(standardRace(profile.favoriteCat), profile), [profile]);
  const name = profile.name.trim();
  const initials = name
    ? name
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'TRI';
  const cat = CAT_META[profile.favoriteCat];
  const finishes = results.length;
  const planned = season.filter((e) => e.status !== 'abgesagt' && e.status !== 'gefinisht').length;

  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 170, damping: 20 });
  const sy = useSpring(py, { stiffness: 170, damping: 20 });
  const rotateY = useTransform(sx, [0, 1], [-10, 10]);
  const rotateX = useTransform(sy, [0, 1], [8, -8]);
  const gx = useTransform(sx, [0, 1], ['0%', '100%']);
  const gy = useTransform(sy, [0, 1], ['0%', '100%']);
  const glare = useMotionTemplate`radial-gradient(circle at ${gx} ${gy}, rgb(255 255 255 / 0.18), transparent 46%)`;
  const holo = useTransform(sx, [0, 1], ['0% 50%', '100% 50%']);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!motionOn || e.pointerType === 'touch' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };

  const parts = [
    { id: 'swim', v: pred.swim, c: CHART_HEX.swim },
    { id: 't1', v: pred.t1, c: CHART_HEX.t },
    { id: 'bike', v: pred.bike, c: CHART_HEX.bike },
    { id: 't2', v: pred.t2, c: CHART_HEX.t },
    { id: 'run', v: pred.run, c: CHART_HEX.run },
  ];

  return (
    <div className="[perspective:1200px]">
      <motion.div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={reset}
        style={motionOn ? { rotateX, rotateY } : undefined}
        className="relative overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#060a12] p-6 shadow-[0_40px_90px_-35px_rgb(0_0_0/0.9)] sm:p-7"
        aria-label="Athletenpass"
      >
        {/* backdrop */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -top-28 -left-20 h-80 w-80 rounded-full blur-3xl" style={{ background: `${DISCIPLINE_HEX.swim}30` }} />
          <div className="absolute top-1/3 -right-24 h-80 w-80 rounded-full blur-3xl" style={{ background: `${DISCIPLINE_HEX.bike}22` }} />
          <div className="absolute -bottom-32 left-1/4 h-80 w-80 rounded-full blur-3xl" style={{ background: `${DISCIPLINE_HEX.run}2a` }} />
          <svg viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full opacity-[0.09]">
            {CONTOURS.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="#fff" strokeWidth={1} />
            ))}
          </svg>
        </div>
        <motion.div
          className="pointer-events-none absolute inset-0 opacity-50 mix-blend-overlay"
          style={{
            backgroundImage: 'linear-gradient(115deg, transparent 22%, rgb(46 230 255 / 0.5) 36%, rgb(180 255 57 / 0.42) 46%, rgb(255 106 61 / 0.42) 56%, transparent 70%)',
            backgroundSize: '260% 100%',
            backgroundPosition: holo,
          }}
          aria-hidden
        />
        <motion.div className="pointer-events-none absolute inset-0" style={{ background: glare }} aria-hidden />

        <div className="relative">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LogoMark size={24} />
              <span className="font-display text-[15px] font-extrabold tracking-wide text-white italic">TRIATLAS</span>
            </div>
            <span className="text-[10.5px] font-bold tracking-[0.18em] text-ink-300 uppercase">Athletenpass {new Date().getFullYear()}</span>
          </div>

          <div className="mt-6 flex items-center gap-4">
            <div
              className="relative grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full p-[3px]"
              style={{ background: `conic-gradient(${DISCIPLINE_HEX.swim}, ${DISCIPLINE_HEX.bike}, ${DISCIPLINE_HEX.run}, ${DISCIPLINE_HEX.swim})` }}
            >
              <span className="grid h-full w-full place-items-center rounded-full bg-[#0a0f19] font-display text-[26px] font-extrabold text-white italic">{initials}</span>
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-[34px] leading-[0.95] font-extrabold text-white uppercase italic sm:text-[38px]">{name || 'Dein Name'}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-300">
                <span className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[11.5px] font-bold text-white">{ag.label}</span>
                <span>Jahrgang {profile.birthYear}</span>
                {profile.home && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin size={13} className="shrink-0" />
                    <span className="truncate">{profile.home.name}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2 rounded-2xl border border-white/[0.08] bg-black/25 p-3 backdrop-blur-sm sm:gap-3 sm:p-4">
            <Metric icon={Waves} color={DISCIPLINE_HEX.swim} label="Schwimmen" value={fmtPace(profile.css)} unit="/100 m" sub="CSS" />
            <Metric icon={Bike} color={DISCIPLINE_HEX.bike} label="Rad" value={fmtNum(profile.ftp)} unit="W" sub={`${fmtNum(profile.ftp / profile.weight, 2)} W/kg`} />
            <Metric icon={Footprints} color={DISCIPLINE_HEX.run} label="Laufen" value={fmtPace(profile.runThreshold)} unit="/km" sub="Schwelle" />
          </div>

          <div className="mt-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-300">
                <span className="h-2 w-2 rounded-full" style={{ background: CAT_HEX[profile.favoriteCat] }} aria-hidden />
                Prognose {cat.label}
              </span>
              <span className="font-display text-[26px] leading-none font-bold text-white tabular">{fmtDuration(pred.total, { noSeconds: true })} h</span>
            </div>
            <div className="mt-2 flex h-2 gap-[2px]" aria-hidden>
              {parts.map((p, i) => (
                <span
                  key={p.id}
                  className={i === parts.length - 1 ? 'rounded-r-[4px] rounded-l-[2px]' : 'rounded-[2px]'}
                  style={{ width: `${(p.v / pred.total) * 100}%`, background: p.c }}
                />
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.08] pt-4 text-[12.5px] text-ink-300">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <Trophy size={14} className="text-[#facc15]" /> {finishes} {finishes === 1 ? 'Finish' : 'Finishes'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarRange size={14} className="text-[#b4ff39]" /> {planned} geplant
              </span>
            </div>
            <span className="font-mono text-[11px] tracking-wider text-ink-400">
              TA·{profile.birthYear}·{initials.slice(0, 2)}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function Metric({ icon: Icon, color, label, value, unit, sub }: { icon: typeof Waves; color: string; label: string; value: string; unit: string; sub: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-300">
        <Icon size={13} style={{ color }} />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1.5 flex items-baseline gap-1">
        <span className="font-display text-[24px] leading-none font-bold text-white tabular sm:text-[28px]">{value}</span>
        <span className="text-[11px] text-ink-400">{unit}</span>
      </div>
      <div className="mt-1 truncate text-[11.5px] text-ink-400">{sub}</div>
    </div>
  );
}
