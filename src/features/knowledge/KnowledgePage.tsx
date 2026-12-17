import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BookA,
  BookOpen,
  Bike,
  Brain,
  CalendarDays,
  ClipboardCheck,
  Flag,
  Footprints,
  GraduationCap,
  HandHelping,
  HardHat,
  Hash,
  HeadphoneOff,
  History,
  Info,
  Lightbulb,
  PersonStanding,
  Ruler,
  Scale,
  Search,
  Shirt,
  Trash2,
  Waves,
  Wind,
} from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Button, Card, PageHeader, cx } from '@/components/ui/primitives';
import { Segmented } from '@/components/ui/inputs';
import { GLOSSARY, HISTORY, RACE_WEEK, RULES, TIPS, dailyFact, type RuleCard, type Tip } from '@/data/knowledge';
import { useSeasonRaces } from '@/data/raceUtils';
import { DISCIPLINE_HEX } from '@/lib/predict';
import { relativeDays } from '@/lib/dates';
import { hrefFor, navigate } from '@/lib/hooks';
import { useMotionEnabled } from '@/lib/motion';
import { DistanceCompare } from './DistanceCompare';
import { DraftExplainer } from './DraftExplainer';
import { TransitionZone } from './TransitionZone';
import { GLOSSARY_SLUGS, Glossary } from './Glossary';
import { Quiz } from './Quiz';

// ---------------------------------------------------------------------------
//  Wissen: everything a triathlete should know, from distances to history.
//  Deep links: #wissen-<section> or #wissen-<glossary-slug>
// ---------------------------------------------------------------------------

const SECTIONS = [
  { key: 'distanzen', label: 'Distanzen', icon: Ruler },
  { key: 'ablauf', label: 'Rennablauf', icon: Flag },
  { key: 'regeln', label: 'Regeln', icon: Scale },
  { key: 'windschatten', label: 'Windschatten', icon: Wind },
  { key: 'wechsel', label: 'Wechselzone', icon: ArrowLeftRight },
  { key: 'tipps', label: 'Tipps', icon: Lightbulb },
  { key: 'rennwoche', label: 'Rennwoche', icon: CalendarDays },
  { key: 'glossar', label: 'Glossar', icon: BookA },
  { key: 'quiz', label: 'Quiz', icon: GraduationCap },
  { key: 'geschichte', label: 'Geschichte', icon: History },
] as const;
type SectionKey = (typeof SECTIONS)[number]['key'];

const isSection = (p: string | null): p is SectionKey => !!p && SECTIONS.some((s) => s.key === p);

export default function KnowledgePage({ param }: { param: string | null }) {
  const motionOn = useMotionEnabled();
  const [active, setActive] = useState<SectionKey>('distanzen');
  const glossSlug = param && !isSection(param) && GLOSSARY_SLUGS.has(param) ? param : null;

  const scrollTo = (key: SectionKey, smooth = motionOn) => {
    setActive(key);
    document.getElementById(`wissen-${key}`)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  };

  // deep link to a section (wait for the page transition and the shell's scroll reset)
  useEffect(() => {
    if (!isSection(param)) return;
    const id = window.setTimeout(() => scrollTo(param), 160);
    return () => window.clearTimeout(id);
  }, [param]);

  // scroll spy: the section crossing a band below the sticky nav is active
  useEffect(() => {
    const root = document.getElementById('main');
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id.replace('wissen-', ''), e.isIntersecting);
        const first = SECTIONS.find((s) => visible.get(s.key));
        if (first) setActive(first.key);
      },
      { root, rootMargin: '-22% 0px -70% 0px' },
    );
    for (const s of SECTIONS) {
      const el = document.getElementById(`wissen-${s.key}`);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  return (
    <Page>
      <PageHeader
        eyebrow={
          <>
            <BookOpen size={15} /> Werkzeuge
          </>
        }
        title="Wissen"
        subtitle={`Distanzen, Regeln, Wechselzone und Renntipps – dazu ein Glossar mit ${GLOSSARY.length} Begriffen und ein Quiz für zwischendurch.`}
        actions={
          <Button
            icon={Search}
            onClick={() => {
              scrollTo('glossar');
              window.setTimeout(() => document.getElementById('wissen-suche')?.focus({ preventScroll: true }), motionOn ? 500 : 0);
            }}
          >
            Glossar durchsuchen
          </Button>
        }
      />

      <SectionNav active={active} onPick={(k) => scrollTo(k)} />

      <div className="mt-8 flex flex-col gap-16 sm:gap-20">
        <Section k="distanzen" n={1} title="Von Super-Sprint bis Langdistanz" lead="Fünf klassische Distanzen – vom ersten Reinschnuppern bis zur Königsdisziplin.">
          <DistanceCompare />
        </Section>

        <Section
          k="ablauf"
          n={2}
          title="So läuft ein Triathlon ab"
          lead="Sieben Stationen vom Check-in bis zur Ziellinie. Die Uhr läuft ab dem Start durch – auch in den Wechseln."
        >
          <RaceFlow />
        </Section>

        <Section
          k="regeln"
          n={3}
          title="Die wichtigsten Regeln"
          lead="Damit du nicht in der Penalty Box landest. Die Details regeln Verband und Ausschreibung des jeweiligen Rennens."
        >
          <Rules onDraft={() => scrollTo('windschatten')} />
        </Section>

        <Section k="windschatten" n={4} title="Windschatten verstehen" lead="Die häufigste Zeitstrafe auf der Radstrecke – und wie du sauber überholst.">
          <Card padded={false} className="p-4 sm:p-6">
            <DraftExplainer />
          </Card>
        </Section>

        <Section k="wechsel" n={5} title="Schnell durch die Wechselzone" lead="Wer hier ruhig und mit Plan arbeitet, gewinnt ohne Training Minuten.">
          <TransitionZone />
        </Section>

        <Section k="tipps" n={6} title="Tipps für den Renntag" lead="Kleine Dinge, die am Renntag den Unterschied machen.">
          <Tips />
        </Section>

        <Section k="rennwoche" n={7} title="Die letzte Woche vor dem Rennen" lead="Die Form ist da – jetzt geht es um Frische, Material und Ruhe.">
          <RaceWeek />
        </Section>

        <Section k="glossar" n={8} title="Triathlon-Glossar" lead={`${GLOSSARY.length} Begriffe von 70.3 bis Zone 2 – mit Links zu den passenden Rechnern.`}>
          <Glossary focusSlug={glossSlug} />
        </Section>

        <Section k="quiz" n={9} title="Teste dein Wissen" lead="Fünf Fragen pro Runde. Ohne Anmeldung, ohne Wertung – nur für dich.">
          <Quiz />
        </Section>

        <Section k="geschichte" n={10} title="Eine kurze Geschichte" lead="Von einem Vereinsrennen in San Diego bis zu den Olympischen Spielen.">
          <Timeline />
        </Section>
      </div>

      <div className="mt-14 flex gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 text-[13px] text-ink-400">
        <Info size={17} className="mt-0.5 shrink-0 text-ink-300" />
        <p>
          Alle Angaben ohne Gewähr. Regeln unterscheiden sich je nach Verband und Veranstalter (z. B. DTU, World Triathlon, IRONMAN, Challenge) und ändern sich gelegentlich –
          verbindlich sind immer die Ausschreibung und die Wettkampfbesprechung.
        </p>
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------------------
//  Layout pieces
// ---------------------------------------------------------------------------

function SectionNav({ active, onPick }: { active: SectionKey; onPick: (k: SectionKey) => void }) {
  const nav = useRef<HTMLDivElement>(null);
  // keep the active chip in view on narrow screens
  useEffect(() => {
    const el = nav.current;
    const chip = el?.querySelector<HTMLElement>(`[data-key="${active}"]`);
    if (!el || !chip || el.scrollWidth <= el.clientWidth) return;
    el.scrollTo({ left: chip.offsetLeft - el.clientWidth / 2 + chip.offsetWidth / 2, behavior: 'smooth' });
  }, [active]);

  return (
    <div className="sticky top-0 z-30 -mx-4 border-b border-white/[0.06] bg-ink-900/75 px-4 py-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <nav ref={nav} className="no-scrollbar flex gap-1 overflow-x-auto" aria-label="Abschnitte">
        {SECTIONS.map((s) => {
          const on = s.key === active;
          return (
            <button
              key={s.key}
              type="button"
              data-key={s.key}
              onClick={() => onPick(s.key)}
              aria-current={on ? 'true' : undefined}
              className={cx(
                'relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold transition-colors',
                on ? 'text-ink-900' : 'text-ink-300 hover:bg-white/[0.06] hover:text-white',
              )}
            >
              {on && <motion.span layoutId="wissen-nav" className="absolute inset-0 -z-10 rounded-xl bg-white" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <s.icon size={15} strokeWidth={2.2} />
              {s.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function Section({ k, n, title, lead, children }: { k: SectionKey; n: number; title: string; lead: string; children: ReactNode }) {
  const label = SECTIONS.find((s) => s.key === k)!.label;
  return (
    <section id={`wissen-${k}`} className="scroll-mt-20" aria-labelledby={`wissen-${k}-titel`}>
      <header className="mb-5 sm:mb-6">
        <div className="flex items-center gap-2 text-[12px] font-bold tracking-[0.16em] text-ink-500 uppercase">
          <span className="text-ink-300 tabular">{String(n).padStart(2, '0')}</span>
          <span className="h-px w-6 bg-white/15" />
          {label}
        </div>
        <h2 id={`wissen-${k}-titel`} className="mt-2 font-display text-[30px] leading-[0.95] font-extrabold text-white italic uppercase sm:text-[38px]">
          {title}
        </h2>
        <p className="mt-2.5 max-w-2xl text-[14.5px] text-ink-300">{lead}</p>
      </header>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
//  Race flow
// ---------------------------------------------------------------------------

const FLOW: { title: string; icon: LucideIcon; color: string; text: string }[] = [
  { title: 'Check-in', icon: ClipboardCheck, color: '#9aa7c2', text: 'Startunterlagen, Zeitchip, Rad und Beutel in die Wechselzone bringen.' },
  { title: 'Schwimmen', icon: Waves, color: DISCIPLINE_HEX.swim, text: 'Massen-, Wellen- oder Rolling Start. Regelmäßig hochschauen hält dich auf Kurs.' },
  { title: 'T1', icon: ArrowLeftRight, color: '#9aa7c2', text: 'Neo aus, Helm auf und schließen, Rad bis zur Aufsteigelinie schieben.' },
  { title: 'Rad', icon: Bike, color: DISCIPLINE_HEX.bike, text: 'Der längste Teil. Gleichmäßig fahren, essen, trinken und Abstand halten.' },
  { title: 'T2', icon: ArrowLeftRight, color: '#9aa7c2', text: 'Vor der Linie absteigen, Rad einhängen, Helm öffnen, Laufschuhe an.' },
  { title: 'Laufen', icon: Footprints, color: DISCIPLINE_HEX.run, text: 'Ruhig anlaufen, an den Verpflegungsstellen kühlen und trinken.' },
  { title: 'Ziel', icon: Flag, color: '#facc15', text: 'Zielbogen, Medaille, Finisherfoto – und schon die Idee fürs nächste Rennen.' },
];

function RaceFlow() {
  const motionOn = useMotionEnabled();
  return (
    <div className="card relative overflow-hidden p-5 sm:p-7">
      {/* connector: vertical on small screens, horizontal on large */}
      <div
        className="absolute top-12 bottom-12 left-[43px] w-[2px] rounded-full sm:left-[55px] lg:hidden"
        style={{ background: `linear-gradient(180deg, #9aa7c2, ${DISCIPLINE_HEX.swim}, ${DISCIPLINE_HEX.bike}, ${DISCIPLINE_HEX.run}, #facc15)` }}
        aria-hidden
      />
      <div
        className="absolute top-[55px] right-[7%] left-[7%] hidden h-[2px] rounded-full lg:block"
        style={{ background: `linear-gradient(90deg, #9aa7c2, ${DISCIPLINE_HEX.swim}, ${DISCIPLINE_HEX.bike}, ${DISCIPLINE_HEX.run}, #facc15)` }}
        aria-hidden
      />
      {motionOn && (
        <>
          <motion.span
            className="absolute top-[50px] hidden h-3 w-3 -translate-x-1/2 rounded-full bg-white shadow-[0_0_16px_4px_rgb(255_255_255/0.55)] lg:block"
            animate={{ left: ['7%', '93%'] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'linear', repeatDelay: 0.6 }}
            aria-hidden
          />
          <motion.span
            className="absolute left-[38px] h-3 w-3 -translate-y-1/2 rounded-full bg-white shadow-[0_0_16px_4px_rgb(255_255_255/0.55)] sm:left-[50px] lg:hidden"
            animate={{ top: ['8%', '92%'] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'linear', repeatDelay: 0.6 }}
            aria-hidden
          />
        </>
      )}
      <ol className="relative grid gap-5 lg:grid-cols-7 lg:gap-3">
        {FLOW.map((s, i) => (
          <motion.li
            key={s.title}
            className="flex gap-4 lg:flex-col lg:items-center lg:gap-3 lg:text-center"
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5, delay: i * 0.06 }}
          >
            <span
              className="relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-2xl border bg-ink-850 sm:h-14 sm:w-14"
              style={{ borderColor: `${s.color}66`, color: s.color, boxShadow: `0 0 28px -8px ${s.color}` }}
            >
              <s.icon size={22} strokeWidth={2.1} />
            </span>
            <div className="min-w-0 pt-1 lg:pt-0">
              <div className="flex items-center gap-2 lg:justify-center">
                <span className="text-[11px] font-bold text-ink-500 tabular">{i + 1}</span>
                <span className="font-display text-[19px] leading-none font-bold text-white uppercase italic">{s.title}</span>
              </div>
              <p className="mt-1.5 text-[13px] leading-snug text-ink-300">{s.text}</p>
            </div>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------

const RULE_ICON: Record<RuleCard['icon'], LucideIcon> = {
  wetsuit: Shirt,
  draft: Wind,
  helmet: HardHat,
  number: Hash,
  litter: Trash2,
  music: HeadphoneOff,
  torso: PersonStanding,
  help: HandHelping,
};

function Rules({ onDraft }: { onDraft: () => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {RULES.map((r, i) => {
        const Icon = RULE_ICON[r.icon];
        return (
          <motion.article
            key={r.title}
            className="card flex flex-col p-5"
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: (i % 4) * 0.06 }}
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-ink-100">
              <Icon size={19} strokeWidth={2.1} />
            </span>
            <h3 className="mt-3.5 text-[15px] font-semibold text-white">{r.title}</h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-300">{r.text}</p>
            {r.icon === 'wetsuit' && (
              <a href={hrefFor('tools', 'wetsuit')} className="mt-auto inline-flex items-center gap-1 self-start pt-3 text-[12.5px] font-semibold text-ink-200 hover:text-white">
                Neo-Check öffnen <ArrowUpRight size={14} />
              </a>
            )}
            {r.icon === 'draft' && (
              <button type="button" onClick={onDraft} className="mt-auto inline-flex items-center gap-1 self-start pt-3 text-[12.5px] font-semibold text-ink-200 hover:text-white">
                Zur Animation <ArrowRight size={14} />
              </button>
            )}
          </motion.article>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Tips
// ---------------------------------------------------------------------------

const TIP_META: Record<Tip['d'], { label: string; icon: LucideIcon; color: string }> = {
  swim: { label: 'Schwimmen', icon: Waves, color: DISCIPLINE_HEX.swim },
  bike: { label: 'Rad', icon: Bike, color: DISCIPLINE_HEX.bike },
  run: { label: 'Laufen', icon: Footprints, color: DISCIPLINE_HEX.run },
  mind: { label: 'Kopf', icon: Brain, color: '#c084fc' },
};

function Tips() {
  const [d, setD] = useState<Tip['d'] | 'all'>('all');
  const list = TIPS.filter((t) => d === 'all' || t.d === d);
  return (
    <div>
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Segmented
          value={d}
          onChange={setD}
          options={[{ value: 'all', label: 'Alle' }, ...(Object.keys(TIP_META) as Tip['d'][]).map((k) => ({ value: k, label: TIP_META[k].label, color: TIP_META[k].color }))]}
        />
      </div>
      <motion.div layout className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence initial={false} mode="popLayout">
          {list.map((t) => {
            const m = TIP_META[t.d];
            return (
              <motion.article
                key={t.title}
                layout
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.25 }}
                className="card relative overflow-hidden p-5"
              >
                <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: m.color }} aria-hidden />
                <div className="flex items-center gap-2 text-[12px] font-semibold" style={{ color: m.color }}>
                  <m.icon size={15} strokeWidth={2.2} />
                  <span className="text-ink-300">{m.label}</span>
                </div>
                <h3 className="mt-2 text-[15.5px] font-semibold text-white">{t.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-300">{t.text}</p>
              </motion.article>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Race week
// ---------------------------------------------------------------------------

function RaceWeek() {
  const season = useSeasonRaces();
  const next = useMemo(() => {
    const up = season.filter((s) => s.days >= 0 && s.entry.status !== 'abgesagt');
    return up.find((s) => s.entry.priority === 'A') ?? up[0] ?? null;
  }, [season]);
  // the phase of the race week the athlete is in right now
  const phase = next && next.days <= 7 ? [...RACE_WEEK].reverse().find((w) => Number(w.day.replace('−', '-')) <= -next.days)?.day : undefined;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:flex-row sm:items-center sm:justify-between">
        {next ? (
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ff6a3d]/15 text-[#ff6a3d]">
              <Flag size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-ink-400">Dein nächstes Rennen</div>
              <div className="truncate text-[14.5px] font-semibold text-white">
                {next.race.name} <span className="font-normal text-ink-300">· {relativeDays(next.date)}</span>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[13.5px] text-ink-300">Plane ein Rennen in deiner Saison – dann siehst du hier, in welcher Phase der Rennwoche du gerade steckst.</p>
        )}
        <div className="flex shrink-0 gap-2">
          {next ? (
            <Button size="sm" iconRight={ArrowRight} onClick={() => navigate('raceday')}>
              Race-Day-Planer
            </Button>
          ) : (
            <Button size="sm" iconRight={ArrowRight} onClick={() => navigate('saison')}>
              Zur Saison
            </Button>
          )}
        </div>
      </div>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {RACE_WEEK.map((w, i) => {
          const race = w.day === '0';
          const now = phase === w.day;
          return (
            <motion.li
              key={w.day}
              className={cx('card relative flex flex-col p-5', race && 'border-[#ff6a3d]/35', now && 'ring-2 ring-white/40')}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.45, delay: i * 0.06 }}
              style={race ? { background: 'linear-gradient(160deg, rgb(255 106 61 / 0.16), transparent 70%)' } : undefined}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className={cx('font-display text-[40px] leading-none font-extrabold italic tabular', race ? 'text-[#ff6a3d]' : 'text-white')}>{w.day}</span>
                <span className="text-[11.5px] font-semibold text-ink-400">{race ? 'Renntag' : w.day === '−1' ? '1 Tag vorher' : `${w.day.replace('−', '')} Tage vorher`}</span>
              </div>
              {now && <span className="mt-2 self-start rounded-md bg-white px-1.5 py-0.5 text-[10.5px] font-bold text-ink-900 uppercase">Jetzt</span>}
              <h3 className="mt-3 text-[15px] font-semibold text-white">{w.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-300">{w.text}</p>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  History
// ---------------------------------------------------------------------------

const TRI = [DISCIPLINE_HEX.swim, DISCIPLINE_HEX.bike, DISCIPLINE_HEX.run];

function Timeline() {
  const today = dailyFact();
  return (
    <ol className="relative">
      <span
        className="absolute top-2 bottom-2 left-[15px] w-[2px] rounded-full md:left-1/2 md:-translate-x-1/2"
        style={{ background: `linear-gradient(180deg, ${TRI[0]}, ${TRI[1]}, ${TRI[2]})`, opacity: 0.45 }}
        aria-hidden
      />
      {HISTORY.map((h, i) => {
        const left = i % 2 === 0;
        const c = TRI[i % 3];
        const isToday = h.year === today.year;
        return (
          <motion.li
            key={h.year}
            className={cx('relative mb-6 pl-12 last:mb-0 md:w-1/2 md:pl-0', left ? 'md:pr-12 md:text-right' : 'md:ml-auto md:pl-12')}
            initial={{ opacity: 0, x: left ? -24 : 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          >
            <span
              className={cx('absolute top-2 left-[9px] h-3.5 w-3.5 rounded-full border-2 border-ink-900', left ? 'md:right-[-7px] md:left-auto' : 'md:left-[-7px]')}
              style={{ background: c, boxShadow: `0 0 14px 2px ${c}66` }}
              aria-hidden
            />
            <div className={cx('flex items-center gap-2', left && 'md:justify-end')}>
              <span className="font-display text-[34px] leading-none font-extrabold italic tabular" style={{ color: c }}>
                {h.year}
              </span>
              {isToday && <span className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-bold text-ink-200 uppercase">Fakt des Tages</span>}
            </div>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-200">{h.text}</p>
          </motion.li>
        );
      })}
    </ol>
  );
}
