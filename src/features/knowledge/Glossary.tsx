import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { Button, Chip, cx } from '@/components/ui/primitives';
import { GLOSSARY, type GlossaryEntry } from '@/data/knowledge';
import { norm, slugify } from '@/lib/format';
import { hrefFor } from '@/lib/hooks';
import { useMotionEnabled } from '@/lib/motion';

// ---------------------------------------------------------------------------
//  Glossary: search with highlights, topic filter, A–Z index, deep links
//  (#wissen-<slug>) and links into the matching calculators.
// ---------------------------------------------------------------------------

type Topic = GlossaryEntry['topic'];

export const TOPIC: Record<Topic, { label: string; color: string }> = {
  allgemein: { label: 'Allgemein', color: '#93c5fd' },
  schwimmen: { label: 'Schwimmen', color: '#2ee6ff' },
  rad: { label: 'Rad', color: '#b4ff39' },
  laufen: { label: 'Laufen', color: '#ff6a3d' },
  training: { label: 'Training', color: '#c084fc' },
  wettkampf: { label: 'Wettkampf', color: '#facc15' },
};

/** Where a term is put to work in the app */
const LINKS: Record<string, { href: string; label: string }> = {
  '70.3': { href: hrefFor('wissen', 'distanzen'), label: 'Distanzen vergleichen' },
  CdA: { href: hrefFor('garage'), label: 'Aero-Setup in der Garage' },
  CSS: { href: hrefFor('tools', 'swim'), label: 'CSS berechnen' },
  'CTL / ATL / TSB': { href: hrefFor('analyse'), label: 'Analyse-Vorschau' },
  'Draft Zone': { href: hrefFor('wissen', 'windschatten'), label: 'Animation ansehen' },
  FTP: { href: hrefFor('tools', 'zones'), label: 'Wattzonen berechnen' },
  Gel: { href: hrefFor('tools', 'nutrition'), label: 'Verpflegung planen' },
  Hungerast: { href: hrefFor('tools', 'nutrition'), label: 'Verpflegung planen' },
  Kadenz: { href: hrefFor('tools', 'gears'), label: 'Übersetzung & Kadenz' },
  Kona: { href: hrefFor('karte', 'ironman-kona'), label: 'Auf der Karte' },
  Laktatschwelle: { href: hrefFor('tools', 'zones'), label: 'Zonen berechnen' },
  Langdistanz: { href: hrefFor('wissen', 'distanzen'), label: 'Distanzen vergleichen' },
  LTHR: { href: hrefFor('tools', 'zones'), label: 'Pulszonen berechnen' },
  Neoprenregel: { href: hrefFor('tools', 'wetsuit'), label: 'Neo-Check' },
  Split: { href: hrefFor('tools', 'splits'), label: 'Renn-Splits planen' },
  'T1 / T2': { href: hrefFor('wissen', 'wechsel'), label: 'Zur Wechselzone' },
  Tapering: { href: hrefFor('wissen', 'rennwoche'), label: 'Die Rennwoche' },
  VDOT: { href: hrefFor('tools', 'pace'), label: 'VDOT berechnen' },
  Zeitfahrrad: { href: hrefFor('garage'), label: 'Zur Garage' },
  'Zone 2': { href: hrefFor('tools', 'zones'), label: 'Zonen berechnen' },
};

const SORTED = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term, 'de', { sensitivity: 'base', numeric: true }));
export const GLOSSARY_SLUGS = new Set(SORTED.map((g) => slugify(g.term)));
const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

function letterOf(term: string) {
  const c = norm(term).charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
}

/** Highlight every match of q in text (case/diacritics-insensitive) */
function highlight(text: string, q: string): ReactNode {
  if (!q) return text;
  // normalised string with a map back to the original indices
  let n = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const part = norm(text[i]);
    for (let k = 0; k < part.length; k++) map.push(i);
    n += part;
  }
  const out: ReactNode[] = [];
  let from = 0;
  let pos = n.indexOf(q);
  let key = 0;
  while (pos !== -1 && q.length) {
    const s = map[pos];
    const e = (map[pos + q.length - 1] ?? text.length - 1) + 1;
    if (s > from) out.push(text.slice(from, s));
    out.push(
      <mark key={key++} className="rounded-[3px] bg-[#b4ff39]/25 px-0.5 text-white">
        {text.slice(s, e)}
      </mark>,
    );
    from = e;
    pos = n.indexOf(q, pos + q.length);
  }
  if (!out.length) return text;
  if (from < text.length) out.push(text.slice(from));
  return out;
}

export function Glossary({ focusSlug }: { focusSlug: string | null }) {
  const motionOn = useMotionEnabled();
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const [flash, setFlash] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = norm(query.trim());

  const counts = useMemo(() => {
    const c = { all: 0 } as Record<Topic | 'all', number>;
    for (const g of SORTED) {
      if (q && !matches(g, q)) continue;
      c.all++;
      c[g.topic] = (c[g.topic] ?? 0) + 1;
    }
    return c;
  }, [q]);

  const list = useMemo(() => SORTED.filter((g) => (topic === 'all' || g.topic === topic) && (!q || matches(g, q))), [q, topic]);
  const groups = useMemo(() => {
    const m = new Map<string, GlossaryEntry[]>();
    for (const g of list) {
      const l = letterOf(g.term);
      m.set(l, [...(m.get(l) ?? []), g]);
    }
    return [...m.entries()];
  }, [list]);
  const present = new Set(groups.map(([l]) => l));

  // deep link: clear filters, scroll to the entry and flash it
  useEffect(() => {
    if (!focusSlug) return;
    setQuery('');
    setTopic('all');
    setFlash(focusSlug);
    const t1 = window.setTimeout(() => document.getElementById(`glossar-${focusSlug}`)?.scrollIntoView({ behavior: motionOn ? 'smooth' : 'auto', block: 'center' }), 220);
    const t2 = window.setTimeout(() => setFlash(null), 3200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusSlug, motionOn]);

  const jump = (l: string) => document.getElementById(`glossar-buchstabe-${l === '#' ? 'zahl' : l}`)?.scrollIntoView({ behavior: motionOn ? 'smooth' : 'auto', block: 'start' });

  const reset = () => {
    setQuery('');
    setTopic('all');
    inputRef.current?.focus();
  };

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative block w-full sm:max-w-md">
          <span className="sr-only">Glossar durchsuchen</span>
          <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-400" />
          <input
            ref={inputRef}
            id="wissen-suche"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            placeholder="Begriff suchen, z. B. Neo, FTP, Wechsel …"
            className="field h-11 w-full pr-10 pl-10"
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={reset}
              className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-ink-400 hover:bg-white/10 hover:text-white"
              aria-label="Suche leeren"
            >
              <X size={15} />
            </button>
          )}
        </label>
        <div className="text-[12.5px] text-ink-400 sm:ml-auto" aria-live="polite">
          {q || topic !== 'all' ? `${list.length} Treffer` : `${SORTED.length} Begriffe`}
        </div>
      </div>

      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Themen">
        <Chip active={topic === 'all'} onClick={() => setTopic('all')}>
          Alle <span className="tabular opacity-60">{counts.all}</span>
        </Chip>
        {(Object.keys(TOPIC) as Topic[]).map((t) => (
          <Chip key={t} active={topic === t} onClick={() => setTopic(t)} color={TOPIC[t].color}>
            {TOPIC[t].label} <span className="tabular opacity-60">{counts[t] ?? 0}</span>
          </Chip>
        ))}
      </div>

      <nav className="no-scrollbar -mx-4 mt-3 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Glossar von A bis Z">
        {LETTERS.map((l) => {
          const on = present.has(l);
          return (
            <button
              key={l}
              type="button"
              disabled={!on}
              onClick={() => jump(l)}
              className={cx(
                'grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-[15px] font-bold transition-colors',
                on ? 'bg-white/[0.05] text-ink-100 hover:bg-white/[0.12] hover:text-white' : 'text-ink-600',
              )}
              aria-label={l === '#' ? 'Zahlen' : `Buchstabe ${l}`}
            >
              {l}
            </button>
          );
        })}
      </nav>

      {groups.length ? (
        <div className="mt-5 gap-3 md:columns-2 xl:columns-3">
          {groups.map(([l, items]) =>
            items.map((g, idx) => {
              const slug = slugify(g.term);
              const link = LINKS[g.term];
              const t = TOPIC[g.topic];
              return (
                <div key={g.term} className="mb-3 break-inside-avoid">
                  {/* the letter heading travels with the first entry of its group */}
                  {idx === 0 && (
                    <div id={`glossar-buchstabe-${l === '#' ? 'zahl' : l}`} className="mb-2.5 flex scroll-mt-24 items-center gap-3 pt-1">
                      <span className="font-display text-[28px] leading-none font-extrabold text-white italic">{l}</span>
                      <span className="h-px flex-1 bg-white/[0.07]" />
                    </div>
                  )}
                  <article
                    id={`glossar-${slug}`}
                    className={cx(
                      'relative flex scroll-mt-28 flex-col rounded-2xl border bg-white/[0.025] p-4 transition-[border-color,box-shadow,background-color] duration-700',
                      flash === slug ? 'border-[#b4ff39]/60 bg-[#b4ff39]/[0.06] shadow-[0_0_0_4px_rgb(180_255_57/0.12)]' : 'border-white/[0.07]',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="min-w-0 text-[15px] leading-snug font-semibold text-white">
                        {highlight(g.term, q)}
                        {g.short && <span className="ml-1.5 text-[12.5px] font-medium text-ink-400">({highlight(g.short, q)})</span>}
                      </h3>
                      <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-ink-400">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: t.color }} aria-hidden />
                        {t.label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-300">{highlight(g.text, q)}</p>
                    {link && (
                      <a href={link.href} className="mt-2.5 inline-flex items-center gap-1 self-start text-[12.5px] font-semibold text-ink-200 hover:text-white">
                        {link.label} <ArrowUpRight size={14} />
                      </a>
                    )}
                  </article>
                </div>
              );
            }),
          )}
        </div>
      ) : (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center">
          <Search size={22} className="text-ink-500" />
          <p className="mt-3 text-[14px] font-semibold text-white">Kein Begriff gefunden</p>
          <p className="mt-1 text-[13px] text-ink-400">Versuch es mit einem anderen Wort oder einem anderen Thema.</p>
          <Button variant="secondary" size="sm" className="mt-4" onClick={reset}>
            Filter zurücksetzen
          </Button>
        </div>
      )}
    </div>
  );
}

function matches(g: GlossaryEntry, q: string) {
  return norm(g.term).includes(q) || (g.short ? norm(g.short).includes(q) : false) || norm(g.text).includes(q);
}
