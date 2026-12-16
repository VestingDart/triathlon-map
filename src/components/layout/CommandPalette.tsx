import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { BookOpen, CalendarPlus, CornerDownLeft, Download, MapPin, Route, Search } from 'lucide-react';
import { useUi } from '@/store/ui';
import { useKey, navigate, type PageId } from '@/lib/hooks';
import { NAV } from './nav';
import { TOOLS } from '@/features/tools/registry';
import { useRaces, placeText } from '@/data/raceUtils';
import { GLOSSARY } from '@/data/knowledge';
import { norm, slugify } from '@/lib/format';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { Kbd, cx } from '@/components/ui/primitives';

interface Entry {
  id: string;
  group: string;
  label: string;
  sub?: string;
  icon?: LucideIcon;
  color?: string;
  dot?: string;
  hay: string;
  run: () => void;
}

const GROUP_ORDER = ['Aktionen', 'Seiten', 'Rennen', 'Rechner', 'Wissen'];

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPalette);
  const races = useRaces();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useKey('k', (e) => {
    e.preventDefault();
    setOpen(!useUi.getState().paletteOpen);
  }, { meta: true });

  useEffect(() => {
    if (open) {
      setQ('');
      setSel(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const go = (p: PageId, param?: string | null) => () => navigate(p, param);
    const out: Entry[] = [];
    out.push(
      { id: 'a-route', group: 'Aktionen', label: 'Neue Strecke planen', icon: Route, color: '#b4ff39', hay: 'neue strecke route planen gpx', run: go('strecken') },
      { id: 'a-season', group: 'Aktionen', label: 'Rennen zur Saison hinzufügen', icon: CalendarPlus, color: '#2ee6ff', hay: 'saison rennen hinzufügen planen', run: go('karte') },
      { id: 'a-backup', group: 'Aktionen', label: 'Daten sichern (Backup)', icon: Download, color: '#9aa7c2', hay: 'backup export sichern daten', run: go('profil', 'daten') },
    );
    for (const n of NAV) out.push({ id: 'p-' + n.id, group: 'Seiten', label: n.label, sub: n.desc, icon: n.icon, color: n.color, hay: norm(`${n.label} ${n.desc}`), run: go(n.id) });
    for (const r of races)
      out.push({
        id: 'r-' + r.id,
        group: 'Rennen',
        label: r.name,
        sub: `${placeText(r)} · ${CAT_META[r.cat].label}`,
        dot: CAT_HEX[r.cat],
        hay: norm(`${r.name} ${r.city} ${r.region ?? ''} ${r.country} ${CAT_META[r.cat].label} ${r.series}`),
        run: go('karte', r.id),
      });
    for (const t of TOOLS) out.push({ id: 't-' + t.id, group: 'Rechner', label: t.label, sub: t.desc, icon: t.icon, color: t.color, hay: norm(`${t.label} ${t.desc} ${t.keywords}`), run: go('tools', t.id) });
    for (const g of GLOSSARY)
      out.push({
        id: 'g-' + g.term,
        group: 'Wissen',
        label: g.term + (g.short ? ` (${g.short})` : ''),
        sub: g.text.slice(0, 90) + (g.text.length > 90 ? '…' : ''),
        icon: BookOpen,
        color: '#93c5fd',
        hay: norm(`${g.term} ${g.short ?? ''} ${g.text}`),
        run: go('wissen', slugify(g.term)),
      });
    return out;
  }, [races]);

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    let list: Entry[];
    if (!words.length) {
      list = entries.filter((e) => e.group === 'Aktionen' || e.group === 'Seiten' || (e.group === 'Rennen' && list_featured(e)));
    } else {
      list = entries
        .map((e) => {
          const label = norm(e.label);
          if (!words.every((w) => e.hay.includes(w) || label.includes(w))) return null;
          const score = (label.startsWith(words[0]) ? 0 : label.includes(words[0]) ? 1 : 2) + GROUP_ORDER.indexOf(e.group) * 0.1;
          return { e, score };
        })
        .filter((x): x is { e: Entry; score: number } => !!x)
        .sort((a, b) => a.score - b.score)
        .map((x) => x.e);
    }
    const grouped: { group: string; items: Entry[] }[] = [];
    for (const g of GROUP_ORDER) {
      const items = list.filter((e) => e.group === g).slice(0, g === 'Rennen' ? 7 : 6);
      if (items.length) grouped.push({ group: g, items });
    }
    return grouped;
  }, [entries, q]);

  const flat = results.flatMap((g) => g.items);
  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const choose = (e: Entry | undefined) => {
    if (!e) return;
    setOpen(false);
    e.run();
  };

  let idx = -1;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-start justify-center p-3 pt-[calc(var(--safe-top)+10vh)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-md" onClick={() => setOpen(false)} />
          <motion.div
            role="dialog"
            aria-label="Suche"
            className="glass-strong relative flex max-h-[70dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
            initial={{ y: -16, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -10, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 500, damping: 36 }}
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-5">
              <Search size={19} className="shrink-0 text-ink-400" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSel((s) => Math.min(flat.length - 1, s + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSel((s) => Math.max(0, s - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    choose(flat[sel]);
                  } else if (e.key === 'Escape') setOpen(false);
                }}
                placeholder="Rennen, Seiten, Rechner, Begriffe …"
                className="h-16 w-full bg-transparent text-[17px] text-white outline-none placeholder:text-ink-500"
                aria-label="Suchbegriff"
              />
              <Kbd>Esc</Kbd>
            </div>
            <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-2">
              {!flat.length && (
                <div className="flex flex-col items-center py-12 text-center text-ink-400">
                  <MapPin size={26} className="mb-2 text-ink-500" />
                  Nichts gefunden für „{q}“
                </div>
              )}
              {results.map((g) => (
                <div key={g.group} className="mb-1">
                  <div className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-[0.12em] text-ink-500 uppercase">{g.group}</div>
                  {g.items.map((e) => {
                    idx++;
                    const i = idx;
                    const Icon = e.icon;
                    return (
                      <button
                        key={e.id}
                        data-idx={i}
                        onMouseMove={() => sel !== i && setSel(i)}
                        onClick={() => choose(e)}
                        className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', sel === i ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]')}
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.05]" style={{ color: e.color }}>
                          {Icon ? <Icon size={16} /> : <span className="h-2.5 w-2.5 rounded-full" style={{ background: e.dot, boxShadow: `0 0 10px ${e.dot}` }} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold text-white">{e.label}</span>
                          {e.sub && <span className="block truncate text-[12.5px] text-ink-400">{e.sub}</span>}
                        </span>
                        {sel === i && <CornerDownLeft size={15} className="shrink-0 text-ink-400" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="hidden items-center gap-4 border-t border-white/[0.07] px-5 py-2.5 text-[12px] text-ink-500 sm:flex">
              <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> auswählen</span>
              <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> öffnen</span>
              <span className="ml-auto">{flat.length} Treffer</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const FEATURED = new Set(['r-challenge-roth', 'r-ironman-kona', 'r-norseman', 'r-ironman-austria', 'r-ironman-frankfurt']);
function list_featured(e: Entry) {
  return FEATURED.has(e.id);
}
