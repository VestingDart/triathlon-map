import { motion } from 'motion/react';
import { AlarmClock, Bike, CarFront, Coffee, Flag, Footprints, PartyPopper, Repeat, ShieldCheck, Waves } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DistanceCat } from '@/types';
import type { Prediction } from '@/lib/predict';
import { DISCIPLINE_HEX } from '@/lib/predict';
import { RACE_WEEK } from '@/data/knowledge';
import { addDays, todayLocal } from '@/lib/dates';
import { fmtClock, fmtDate, fmtDuration } from '@/lib/format';
import { cx } from '@/components/ui/primitives';

interface Step {
  at: number;
  title: string;
  text: string;
  icon: LucideIcon;
  color: string;
  big?: boolean;
}

export function buildSchedule(start: number, cat: DistanceCat, p: Prediction): Step[] {
  const long = cat === 'long' || cat === 'extreme';
  const wake = start - (long ? 3.5 : cat === 'middle' ? 3.25 : 2.75) * 3600;
  const t1 = start + p.swim;
  const bikeStart = t1 + p.t1;
  const t2 = bikeStart + p.bike;
  const runStart = t2 + p.t2;
  const finish = start + p.total;
  return [
    { at: wake, title: 'Wecker', text: 'Aufstehen, kurz mobilisieren. Startnummer-Tattoos aufkleben.', icon: AlarmClock, color: '#9aa7c2' },
    { at: wake + 15 * 60, title: 'Frühstück', text: `Erprobt und ballaststoffarm: ${long ? '150–200' : '80–120'} g Kohlenhydrate, ~500 ml trinken.`, icon: Coffee, color: '#facc15' },
    { at: start - (long ? 2 : 1.75) * 3600, title: 'Anreise zur Wechselzone', text: 'Puffer für Parken, Shuttle und Toilettenschlangen einplanen.', icon: CarFront, color: '#9aa7c2' },
    { at: start - (long ? 1.6 : 1.4) * 3600, title: 'Wechselzone vorbereiten', text: 'Reifendruck, Flaschen ans Rad, Computer an, leichten Gang einlegen, Beutel prüfen.', icon: ShieldCheck, color: '#c084fc' },
    { at: start - 0.75 * 3600, title: 'Neo an, letzte Verpflegung', text: 'Gel mit Wasser ~15 min vor dem Start. Anti-Scheuer-Gel an Nacken und Achseln.', icon: Waves, color: DISCIPLINE_HEX.swim },
    { at: start - 0.4 * 3600, title: 'Einschwimmen', text: 'Wenn erlaubt: 5–10 min locker mit ein paar Steigerungen. Ziel-Boje anpeilen.', icon: Waves, color: DISCIPLINE_HEX.swim },
    { at: start, title: 'Start', text: `Schwimmen · erwartet ${fmtDuration(p.swim)} (${fmtDuration(p.swimPace)} /100 m)`, icon: Flag, color: '#ffffff', big: true },
    { at: t1, title: 'Wechsel 1', text: `Neo aus, Helm zu – dann erst das Rad. ~${fmtDuration(p.t1)}`, icon: Repeat, color: DISCIPLINE_HEX.t },
    { at: bikeStart, title: 'Radstart', text: `${Math.round(p.bikePower)} W · ~${p.bikeSpeed.toFixed(1).replace('.', ',')} km/h · erwartet ${fmtDuration(p.bike, { noSeconds: p.bike >= 3600 })} h`, icon: Bike, color: DISCIPLINE_HEX.bike, big: true },
    { at: t2, title: 'Wechsel 2', text: `Füße schon vor der Linie aus den Schuhen? Nur wenn geübt. ~${fmtDuration(p.t2)}`, icon: Repeat, color: DISCIPLINE_HEX.t },
    { at: runStart, title: 'Laufstart', text: `Erste 2 km bewusst ruhig · Zieltempo ${fmtDuration(p.runPace)} /km · erwartet ${fmtDuration(p.run, { noSeconds: p.run >= 3600 })}${p.run >= 3600 ? ' h' : ' min'}`, icon: Footprints, color: DISCIPLINE_HEX.run, big: true },
    { at: finish, title: 'Ziel!', text: `Gesamtzeit ~${fmtDuration(p.total)}. Genieß den Moment.`, icon: PartyPopper, color: '#ffffff', big: true },
  ];
}

export function Schedule({ start, cat, pred }: { start: number; cat: DistanceCat; pred: Prediction }) {
  const steps = buildSchedule(start, cat, pred);
  return (
    <ol className="relative">
      <span aria-hidden className="absolute top-3 bottom-3 left-[95px] w-[2px] bg-[linear-gradient(180deg,#9aa7c2_0%,#2ee6ff_45%,#b4ff39_65%,#ff6a3d_90%,#ffffff)] opacity-40 sm:left-[115px]" />
      {steps.map((s, i) => {
        const Icon = s.icon;
        return (
          <motion.li
            key={s.title}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.035, duration: 0.35 }}
            className="relative flex items-start gap-3 py-2.5 sm:gap-4"
          >
            <span className={cx('w-[64px] shrink-0 pt-1.5 text-right font-display font-bold text-white tabular sm:w-[80px]', s.big ? 'text-[22px]' : 'text-[17px] text-ink-200')}>{fmtClock(s.at)}</span>
            <span
              className={cx('relative z-10 grid shrink-0 place-items-center rounded-full border-2 border-ink-900', s.big ? 'h-10 w-10' : 'h-8 w-8 mx-1')}
              style={{ background: s.color, boxShadow: s.big ? `0 0 24px -4px ${s.color}` : undefined }}
            >
              <Icon size={s.big ? 18 : 15} strokeWidth={2.4} className="text-ink-900" />
            </span>
            <div className="min-w-0 pt-1">
              <div className={cx('font-bold text-white', s.big ? 'text-[16px]' : 'text-[14.5px]')}>{s.title}</div>
              <p className="text-[13px] leading-snug text-ink-400">{s.text}</p>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}

export function RaceWeek({ date }: { date: Date }) {
  const today = todayLocal().getTime();
  return (
    <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 xl:grid-cols-6">
      {RACE_WEEK.map((w) => {
        const d = addDays(date, Number(w.day.replace('−', '-')));
        const done = d.getTime() < today;
        const now = d.getTime() === today;
        return (
          <div key={w.day} className={cx('relative min-w-[200px] rounded-2xl border p-4 sm:min-w-0', now ? 'border-white/30 bg-white/[0.08]' : 'border-white/[0.06] bg-white/[0.025]', done && 'opacity-55')}>
            <div className="flex items-center justify-between">
              <span className="font-display text-[26px] leading-none font-extrabold text-white">{w.day === '0' ? 'R' : w.day}</span>
              <span className="text-[11.5px] font-semibold text-ink-400">{fmtDate(d, 'daymonth')}</span>
            </div>
            <div className="mt-2 text-[14px] font-bold text-white">{w.title}</div>
            <p className="mt-1 text-[12.5px] leading-snug text-ink-400">{w.text}</p>
            {now && <span className="absolute top-3 right-3 h-2 w-2 animate-pulse rounded-full bg-bike" />}
          </div>
        );
      })}
    </div>
  );
}
