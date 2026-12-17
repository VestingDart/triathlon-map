import type { ReactNode } from 'react';
import { ArrowUpRight, Eye, Hourglass, Sparkles } from 'lucide-react';
import { cx } from '@/components/ui/primitives';

// ---------------------------------------------------------------------------
//  Shared pieces of the preview pages (Training, Analyse): an honest notice
//  that the module is not built yet, and an inert frame for the mock-up.
// ---------------------------------------------------------------------------

export function PreviewNotice({ title, text, planned, links }: { title: string; text: string; planned: string[]; links: { label: string; href: string }[] }) {
  return (
    <section className="card relative mb-6 overflow-hidden p-5 sm:p-6" aria-label="Hinweis zur Vorschau">
      <div className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-[#c084fc]/15 blur-3xl" aria-hidden />
      <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#c084fc]/35 bg-[#c084fc]/10 px-2 py-1 text-[11.5px] font-bold tracking-wide text-[#d8b4fe] uppercase">
            <Eye size={13} /> Vorschau
          </span>
          <h2 className="mt-3 font-display text-[26px] leading-none font-extrabold text-white uppercase italic sm:text-[30px]">{title}</h2>
          <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-ink-300">{text}</p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
            {links.map((l) => (
              <a key={l.href} href={l.href} className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink-200 hover:text-white">
                {l.label} <ArrowUpRight size={14} />
              </a>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
          <div className="mb-2 flex items-center gap-2 text-[12px] font-bold tracking-wide text-ink-400 uppercase">
            <Hourglass size={14} /> Geplant
          </div>
          <ul className="flex flex-col gap-2">
            {planned.map((p) => (
              <li key={p} className="flex items-start gap-2 text-[13.5px] text-ink-200">
                <Sparkles size={14} className="mt-0.5 shrink-0 text-[#c084fc]" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Non-interactive frame around mock content, clearly labelled as sample data */
export function Mock({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('relative select-none', className)} inert aria-hidden>
      {children}
    </div>
  );
}

export function SampleBadge() {
  return <span className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10.5px] font-bold tracking-wide text-ink-400 uppercase">Beispieldaten</span>;
}

export function MockCard({ title, sub, children, className, right }: { title: string; sub?: string; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <div className={cx('card p-5', className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold text-white">{title}</h3>
          {sub && <p className="text-[12.5px] leading-snug text-pretty text-ink-400">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {right}
          <SampleBadge />
        </div>
      </div>
      {children}
    </div>
  );
}

export function Legend({ items, className }: { items: { label: string; color: string; line?: boolean; dashed?: boolean }[]; className?: string }) {
  return (
    <div className={cx('flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-300', className)}>
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          {i.dashed ? (
            <span className="w-4 border-t-2 border-dashed" style={{ borderColor: i.color }} />
          ) : (
            <span className={i.line ? 'h-[2px] w-4 rounded-full' : 'h-2.5 w-2.5 rounded-[3px]'} style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}
