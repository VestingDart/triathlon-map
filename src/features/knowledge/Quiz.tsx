import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CircleCheck, CircleX, GraduationCap, RotateCcw, Trophy } from 'lucide-react';
import { Button, cx } from '@/components/ui/primitives';

// ---------------------------------------------------------------------------
//  Small knowledge quiz: five random questions per round, no scoring server,
//  no tracking – just for fun.
// ---------------------------------------------------------------------------

interface Question {
  q: string;
  a: string[]; // first answer is the correct one, shuffled for display
  why: string;
}

const QUESTIONS: Question[] = [
  {
    q: 'Wie lang ist die Radstrecke einer Mitteldistanz?',
    a: ['90 km', '40 km', '120 km', '180 km'],
    why: 'Mitteldistanz bzw. 70.3: 1,9 km Schwimmen, 90 km Rad, 21,1 km Laufen.',
  },
  {
    q: 'Was passiert in T2?',
    a: ['Wechsel vom Rad zum Laufen', 'Wechsel vom Schwimmen zum Rad', 'Die zweite Verpflegungsstelle', 'Die zweite Startwelle'],
    why: 'T1 ist der Wechsel vom Schwimmen aufs Rad, T2 der Wechsel vom Rad zum Laufen.',
  },
  {
    q: 'Wann darfst du nach dem Radfahren den Helm öffnen?',
    a: ['Wenn das Rad wieder am Platz hängt', 'Direkt nach der Absteigelinie', 'Schon auf den letzten Metern', 'Wann immer du willst'],
    why: 'Der Helm bleibt geschlossen, solange du dein Rad bewegst – sonst droht eine Strafe.',
  },
  {
    q: 'Wo darfst du bei den meisten Altersklassenrennen im Windschatten anderer bleiben?',
    a: ['Beim Schwimmen', 'Auf dem Rad', 'Nur in der Wechselzone', 'Nirgends'],
    why: 'Im Wasser darfst du dich an die Füße anderer hängen. Auf dem Rad gilt in Altersklassenrennen meist das Windschattenverbot.',
  },
  {
    q: 'Was bedeutet DNF in der Ergebnisliste?',
    a: ['Did not finish – aufgegeben', 'Did not start – nicht gestartet', 'Disqualifiziert', 'Daten nicht gefunden'],
    why: 'DNF = did not finish, DNS = did not start, DSQ = disqualifiziert.',
  },
  { q: 'Wie viele Athleten starteten 1978 beim ersten Ironman auf Oahu?', a: ['15', '150', '12', '1.500'], why: '15 gingen an den Start, 12 erreichten das Ziel.' },
  {
    q: 'Seit wann ist Triathlon olympisch?',
    a: ['2000 in Sydney', '1996 in Atlanta', '2004 in Athen', '1988 in Seoul'],
    why: 'Die Premiere fand in Sydney über die Olympische Distanz statt.',
  },
  {
    q: 'Was beschreibt die FTP?',
    a: ['Leistung, die du etwa eine Stunde halten kannst', 'Deine maximale Sprintleistung', 'Deine durchschnittliche Trittfrequenz', 'Deinen Ruhepuls'],
    why: 'Functional Threshold Power – die Basis für Wattzonen und das Pacing auf dem Rad.',
  },
  {
    q: 'Bis zu welcher Wassertemperatur dürfen IRONMAN-Altersklassen mit Neo und voller Wertung starten?',
    a: ['24,5 °C', '22,0 °C', '26,0 °C', '18,0 °C'],
    why: 'Bis 24,5 °C ist der Neo erlaubt, bis 28,8 °C freiwillig ohne Platzierungsanspruch, darüber verboten.',
  },
  {
    q: 'Was ist ein Brick-Training?',
    a: ['Rad und Laufen direkt hintereinander', 'Krafttraining mit Gewichten', 'Schwimmen mit Pull Buoy', 'Ein Ruhetag vor dem Rennen'],
    why: 'Koppeltraining gewöhnt die Beine an den Wechsel vom Rad zum Laufen.',
  },
  { q: 'Wie lang ist die Laufstrecke einer Olympischen Distanz?', a: ['10 km', '5 km', '21,1 km', '15 km'], why: 'Olympisch: 1,5 km Schwimmen, 40 km Rad, 10 km Laufen.' },
  {
    q: 'Was ist ein Negativ-Split?',
    a: ['Die zweite Hälfte ist schneller als die erste', 'Eine Zeitstrafe', 'Ein verpasster Wechsel', 'Ein Defekt am Rad'],
    why: 'Gleichmäßig starten und hinten heraus zulegen ist meist die schnellste Renneinteilung.',
  },
  {
    q: 'Wo werden Windschatten-Strafen abgesessen?',
    a: ['In der Penalty Box', 'Im Ziel', 'Vor dem Start', 'An der Verpflegung'],
    why: 'Die Penalty Box liegt an der Radstrecke – die Strafzeit läuft dort ab.',
  },
  {
    q: 'Wofür steht „70.3“?',
    a: ['Die Gesamtstrecke der Mitteldistanz in Meilen', 'Das Zeitlimit in Stunden', 'Die Startnummer des Siegers', 'Die maximale Wassertemperatur'],
    why: '1,2 + 56 + 13,1 Meilen ergeben 70,3 Meilen.',
  },
];

const ROUND = 5;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newRound() {
  return shuffle(QUESTIONS)
    .slice(0, ROUND)
    .map((q) => ({ ...q, options: shuffle(q.a) }));
}

const GOOD = '#4ade80';
const BAD = '#f87171';

export function Quiz() {
  const [round, setRound] = useState(newRound);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<(string | null)[]>(() => Array(ROUND).fill(null));
  const next = useRef<HTMLButtonElement>(null);
  const done = i >= ROUND;
  const cur = round[Math.min(i, ROUND - 1)];
  const choice = picked[i] ?? null;
  const score = picked.filter((p, k) => p !== null && p === round[k].a[0]).length;

  useEffect(() => {
    if (choice) next.current?.focus();
  }, [choice]);

  const restart = () => {
    setRound(newRound());
    setPicked(Array(ROUND).fill(null));
    setI(0);
  };

  return (
    <div className="card relative overflow-hidden p-5 sm:p-7">
      <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#c084fc]/10 blur-3xl" aria-hidden />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-[13px] font-semibold text-ink-300">
          <GraduationCap size={18} className="text-[#c084fc]" />
          {done ? 'Auswertung' : `Frage ${i + 1} von ${ROUND}`}
        </div>
        <div className="flex items-center gap-1.5" role="img" aria-label={`${score} von ${ROUND} richtig`}>
          {round.map((q, k) => {
            const p = picked[k];
            const ok = p !== null && p === q.a[0];
            return (
              <span
                key={k}
                className={cx('h-1.5 w-7 rounded-full transition-colors', p === null && k !== i && 'bg-white/10', p === null && k === i && 'bg-white/60')}
                style={p !== null ? { background: ok ? GOOD : BAD } : undefined}
              />
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="relative mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-center"
          >
            <div className="grid h-20 w-20 shrink-0 place-items-center rounded-3xl border border-white/10 bg-white/[0.04]">
              <Trophy size={34} className={score === ROUND ? 'text-[#facc15]' : 'text-ink-200'} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-[40px] leading-none font-extrabold text-white italic tabular">
                {score} / {ROUND}
              </div>
              <p className="mt-1.5 text-[14px] text-ink-300">
                {score === ROUND
                  ? 'Perfekt – du bist bereit für die Startlinie!'
                  : score >= 3
                    ? 'Stark! Den Rest schlägst du im Glossar nach.'
                    : 'Guter Anfang – stöbere ein wenig im Glossar und versuch es noch einmal.'}
              </p>
            </div>
            <Button variant="primary" icon={RotateCcw} onClick={restart}>
              Neue Runde
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key={`q-${i}-${cur.q}`}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.25 }}
            className="relative"
          >
            <h3 className="mt-4 text-[19px] leading-snug font-semibold text-white sm:text-[21px]">{cur.q}</h3>
            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {cur.options.map((o) => {
                const correct = o === cur.a[0];
                const mine = choice === o;
                const state = !choice ? 'open' : correct ? 'good' : mine ? 'bad' : 'muted';
                return (
                  <button
                    key={o}
                    type="button"
                    disabled={!!choice}
                    onClick={() => setPicked((p) => p.map((v, k) => (k === i ? o : v)))}
                    className={cx(
                      'flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-[14px] font-semibold transition-all',
                      state === 'open' && 'border-white/10 bg-white/[0.035] text-ink-100 hover:border-white/25 hover:bg-white/[0.07]',
                      state === 'muted' && 'border-white/[0.05] bg-transparent text-ink-500',
                    )}
                    style={
                      state === 'good'
                        ? { borderColor: `${GOOD}80`, background: `${GOOD}14`, color: '#fff' }
                        : state === 'bad'
                          ? { borderColor: `${BAD}80`, background: `${BAD}14`, color: '#fff' }
                          : undefined
                    }
                  >
                    <span>{o}</span>
                    {state === 'good' && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[12px]" style={{ color: GOOD }}>
                        <CircleCheck size={17} /> Richtig
                      </span>
                    )}
                    {state === 'bad' && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[12px]" style={{ color: BAD }}>
                        <CircleX size={17} /> Falsch
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex min-h-[44px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13.5px] text-ink-300" aria-live="polite">
                {choice ? cur.why : 'Wähle eine Antwort.'}
              </p>
              {choice && (
                <Button ref={next} variant="primary" iconRight={ArrowRight} onClick={() => setI((v) => v + 1)} className="self-start sm:self-auto">
                  {i === ROUND - 1 ? 'Auswertung' : 'Weiter'}
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
