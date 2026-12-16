import { useEffect, useRef, type ComponentType } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calculator } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { PageHeader, cx } from '@/components/ui/primitives';
import { hrefFor } from '@/lib/hooks';
import { TOOLS, toolMeta, type ToolId } from './registry';
import SplitsTool from './SplitsTool';
import PaceTool from './PaceTool';
import SwimTool from './SwimTool';
import PowerTool from './PowerTool';
import ZonesTool from './ZonesTool';
import NutritionTool from './NutritionTool';
import SweatTool from './SweatTool';
import GearsTool from './GearsTool';
import WetsuitTool from './WetsuitTool';

const VIEWS: Record<ToolId, ComponentType> = {
  splits: SplitsTool,
  pace: PaceTool,
  swim: SwimTool,
  power: PowerTool,
  zones: ZonesTool,
  nutrition: NutritionTool,
  sweat: SweatTool,
  gears: GearsTool,
  wetsuit: WetsuitTool,
};

export default function ToolsPage({ param }: { param: string | null }) {
  const active = toolMeta(param) ?? TOOLS[0];
  const View = VIEWS[active.id];
  const strip = useRef<HTMLDivElement>(null);

  // keep the active tile visible in the horizontal strip (mobile)
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(`[data-tool="${active.id}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active.id]);

  return (
    <Page wide>
      <PageHeader
        eyebrow={
          <>
            <Calculator size={15} /> Werkzeuge
          </>
        }
        title="Rechner"
        subtitle="Neun präzise Rechner für Training und Rennen – offline, transparent und mit deinem Athletenprofil verknüpft."
      />

      <nav ref={strip} aria-label="Rechner" className="no-scrollbar -mx-4 mb-6 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {TOOLS.map((t) => {
          const on = t.id === active.id;
          const Icon = t.icon;
          return (
            <a
              key={t.id}
              data-tool={t.id}
              href={hrefFor('tools', t.id)}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'group relative flex min-w-[112px] shrink-0 snap-start flex-col items-start gap-2.5 overflow-hidden rounded-2xl border px-3.5 py-3 transition-all duration-300 lg:min-w-[104px] lg:flex-1 lg:shrink',
                on ? 'border-white/25 bg-white/[0.09]' : 'border-white/[0.07] bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.06]',
              )}
              style={on ? { boxShadow: `0 14px 40px -18px ${t.color}` } : undefined}
            >
              {on && <motion.span layoutId="tool-active" className="absolute inset-x-3 top-0 h-[3px] rounded-b-full" style={{ background: t.color }} />}
              <span
                className="grid h-9 w-9 place-items-center rounded-xl transition-transform duration-300 group-hover:scale-110"
                style={{ color: t.color, background: `color-mix(in oklab, ${t.color} 14%, transparent)` }}
              >
                <Icon size={18} strokeWidth={2.2} />
              </span>
              <span className={cx('text-[13px] leading-tight font-bold', on ? 'text-white' : 'text-ink-200')}>{t.label}</span>
            </a>
          );
        })}
      </nav>

      <AnimatePresence mode="wait">
        <motion.div key={active.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl" style={{ color: active.color, background: `color-mix(in oklab, ${active.color} 14%, transparent)`, boxShadow: `0 0 30px -10px ${active.color}` }}>
              <active.icon size={22} strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[26px] leading-none font-extrabold text-white italic uppercase">{active.label}</h2>
              <p className="mt-1 text-[13.5px] text-ink-400">{active.desc}</p>
            </div>
          </div>
          <View />
        </motion.div>
      </AnimatePresence>
    </Page>
  );
}
