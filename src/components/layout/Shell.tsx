import { motion } from 'motion/react';
import { Ellipsis, Search } from 'lucide-react';
import { NAV, NAV_GROUPS, MOBILE_TABS, navItem, type NavItem } from './nav';
import { hrefFor, type PageId } from '@/lib/hooks';
import { useUi } from '@/store/ui';
import { Kbd, LogoMark, Wordmark, cx } from '@/components/ui/primitives';
import { Modal, ProgressRing } from '@/components/ui/feedback';
import { useSeasonRaces } from '@/data/raceUtils';
import { CAT_HEX } from '@/lib/predict';
import { fmtDate } from '@/lib/format';

export type Preload = (id: PageId) => void;

// ---------------------------------------------------------------------------
//  Ambient background: soft discipline-coloured glows + fine grid
// ---------------------------------------------------------------------------
export function AmbientBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-[20%] -left-[10%] h-[60vmax] w-[60vmax] rounded-full bg-[radial-gradient(circle,rgb(46_230_255/0.10),transparent_62%)]" />
      <div className="absolute top-[30%] -right-[15%] h-[55vmax] w-[55vmax] rounded-full bg-[radial-gradient(circle,rgb(180_255_57/0.06),transparent_62%)]" />
      <div className="absolute -bottom-[25%] left-[20%] h-[50vmax] w-[50vmax] rounded-full bg-[radial-gradient(circle,rgb(255_106_61/0.07),transparent_62%)]" />
      <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,#000_20%,transparent_70%)] opacity-60" />
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Desktop sidebar
// ---------------------------------------------------------------------------
function SideLink({ item, active, preload }: { item: NavItem; active: boolean; preload: Preload }) {
  const Icon = item.icon;
  return (
    <a
      href={hrefFor(item.id)}
      onPointerEnter={() => preload(item.id)}
      onFocus={() => preload(item.id)}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-semibold transition-colors',
        active ? 'text-white' : 'text-ink-300 hover:bg-white/[0.04] hover:text-white',
      )}
    >
      {active && (
        <motion.span
          layoutId="side-active"
          className="absolute inset-0 -z-10 rounded-xl border border-white/10 bg-white/[0.07]"
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
        >
          <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full" style={{ background: item.color, boxShadow: `0 0 12px ${item.color}` }} />
        </motion.span>
      )}
      <Icon size={18} strokeWidth={2.1} className="shrink-0 transition-colors" style={active ? { color: item.color } : undefined} />
      <span className="truncate">{item.label}</span>
      {item.preview && (
        <span className="ml-auto rounded-md border border-white/10 px-1.5 text-[10px] font-bold tracking-wide text-ink-400 uppercase">Vorschau</span>
      )}
    </a>
  );
}

function NextRaceMini() {
  const races = useSeasonRaces().filter((r) => r.days >= 0 && r.entry.status !== 'abgesagt');
  const next = races.find((r) => r.entry.priority === 'A') ?? races[0];
  if (!next) {
    return (
      <a href={hrefFor('karte')} className="card card-hover block p-4">
        <div className="text-[12px] font-semibold text-ink-400">Noch kein Rennen geplant</div>
        <div className="mt-1 font-display text-[19px] leading-tight font-bold text-white italic uppercase">Finde dein nächstes Ziel</div>
        <div className="tri-bar mt-3 w-16" />
      </a>
    );
  }
  const color = CAT_HEX[next.race.cat];
  const progress = Math.max(0.04, Math.min(1, 1 - next.days / 180));
  return (
    <a href={hrefFor('saison')} className="card card-hover flex items-center gap-3 p-3.5">
      <ProgressRing value={progress} size={52} stroke={5} color={color}>
        <span className="font-display text-[17px] leading-none font-bold text-white tabular">{next.days}</span>
      </ProgressRing>
      <div className="min-w-0">
        <div className="text-[11px] font-bold tracking-wide text-ink-400 uppercase">
          {next.days === 0 ? 'Heute!' : next.days === 1 ? 'Morgen' : 'Tage bis'} · {next.entry.priority}-Rennen
        </div>
        <div className="truncate text-[14px] font-bold text-white">{next.race.name}</div>
        <div className="text-[12px] text-ink-400">{fmtDate(next.date, 'medium')}</div>
      </div>
    </a>
  );
}

export function Sidebar({ page, preload }: { page: PageId; preload: Preload }) {
  const setPalette = useUi((s) => s.setPalette);
  return (
    <aside className="relative z-30 hidden w-[264px] shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/70 backdrop-blur-xl lg:flex">
      <a href={hrefFor('cockpit')} className="flex h-[76px] items-center gap-3 px-6">
        <LogoMark size={34} />
        <Wordmark />
      </a>
      <div className="px-4">
        <button
          onClick={() => setPalette(true)}
          className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[13.5px] text-ink-400 transition-colors hover:border-white/15 hover:text-ink-200"
        >
          <Search size={16} />
          <span>Suchen …</span>
          <span className="ml-auto flex gap-1">
            <Kbd>Strg</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
      </div>
      <nav className="no-scrollbar mt-3 flex-1 overflow-y-auto px-4 pb-4" aria-label="Hauptnavigation">
        {NAV_GROUPS.map((g) => (
          <div key={g.id} className="mt-3 first:mt-1">
            {g.id !== 'start' && <div className="mb-1 px-3 text-[11px] font-bold tracking-[0.12em] text-ink-500 uppercase">{g.label}</div>}
            <div className="flex flex-col gap-0.5">
              {NAV.filter((n) => n.group === g.id).map((n) => (
                <SideLink key={n.id} item={n} active={page === n.id} preload={preload} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="p-4 pt-0">
        <NextRaceMini />
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
//  Mobile top bar + tab bar + "more" sheet
// ---------------------------------------------------------------------------
export function MobileTopBar({ page }: { page: PageId }) {
  const setPalette = useUi((s) => s.setPalette);
  const item = navItem(page);
  return (
    <header className="glass-strong sticky top-0 z-40 flex shrink-0 items-center gap-3 border-x-0 border-t-0 px-4 pt-[var(--safe-top)] lg:hidden">
      <div className="flex h-14 flex-1 items-center gap-2.5">
        <a href={hrefFor('cockpit')} aria-label="TriAtlas Startseite">
          <LogoMark size={28} />
        </a>
        <div className="min-w-0">
          <div className="font-display text-[19px] leading-none font-bold text-white italic uppercase">{item.label}</div>
        </div>
      </div>
      <button
        onClick={() => setPalette(true)}
        aria-label="Suchen"
        className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-ink-200"
      >
        <Search size={18} />
      </button>
    </header>
  );
}

export function MobileTabBar({ page, preload }: { page: PageId; preload: Preload }) {
  const setMore = useUi((s) => s.setMore);
  const moreActive = !MOBILE_TABS.includes(page);
  return (
    <nav
      aria-label="Hauptnavigation"
      className="glass-strong fixed inset-x-2 bottom-[calc(var(--safe-bottom)+8px)] z-50 grid grid-cols-5 rounded-[22px] p-1.5 lg:hidden"
    >
      {MOBILE_TABS.map((id) => {
        const n = navItem(id);
        const active = page === id;
        const Icon = n.icon;
        return (
          <a
            key={id}
            href={hrefFor(id)}
            onTouchStart={() => preload(id)}
            aria-current={active ? 'page' : undefined}
            className={cx('relative flex h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[10.5px] font-bold', active ? 'text-white' : 'text-ink-400')}
          >
            {active && (
              <motion.span
                layoutId="tab-active"
                className="absolute inset-0 -z-10 rounded-2xl bg-white/[0.09]"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <Icon size={20} strokeWidth={2.1} style={active ? { color: n.color } : undefined} />
            {n.short ?? n.label}
          </a>
        );
      })}
      <button
        onClick={() => setMore(true)}
        className={cx('relative flex h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[10.5px] font-bold', moreActive ? 'text-white' : 'text-ink-400')}
      >
        {moreActive && <span className="absolute inset-0 -z-10 rounded-2xl bg-white/[0.09]" />}
        <Ellipsis size={20} strokeWidth={2.1} />
        Mehr
      </button>
    </nav>
  );
}

export function MoreSheet({ page }: { page: PageId }) {
  const open = useUi((s) => s.moreOpen);
  const setMore = useUi((s) => s.setMore);
  const items = NAV.filter((n) => !MOBILE_TABS.includes(n.id));
  return (
    <Modal open={open} onClose={() => setMore(false)} title="Alle Bereiche" size="md">
      <div className="grid grid-cols-2 gap-2.5 pb-2 sm:grid-cols-3">
        {items.map((n) => {
          const Icon = n.icon;
          return (
            <a
              key={n.id}
              href={hrefFor(n.id)}
              onClick={() => setMore(false)}
              className={cx(
                'card card-hover flex flex-col gap-2 p-4',
                page === n.id && 'border-white/25 bg-white/[0.08]',
              )}
            >
              <span
                className="grid h-10 w-10 place-items-center rounded-xl"
                style={{ color: n.color, background: `color-mix(in oklab, ${n.color} 14%, transparent)` }}
              >
                <Icon size={20} />
              </span>
              <span className="text-[14.5px] font-bold text-white">
                {n.label}
                {n.preview && <span className="ml-1.5 text-[10px] font-bold tracking-wide text-ink-400 uppercase">Vorschau</span>}
              </span>
              <span className="text-[12px] leading-snug text-ink-400">{n.desc}</span>
            </a>
          );
        })}
      </div>
    </Modal>
  );
}
