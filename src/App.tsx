import { Suspense, lazy, useEffect, useRef, type ComponentType } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { useRoute, type PageId } from '@/lib/hooks';
import { useApp } from '@/store/app';
import { AmbientBackground, MobileTabBar, MobileTopBar, MoreSheet, Sidebar } from '@/components/layout/Shell';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { Onboarding } from '@/components/layout/Onboarding';
import { PageFallback } from '@/components/layout/Page';
import { ConfirmHost, ExportHost, ToastHost } from '@/components/ui/feedback';
import { TerrainHost } from '@/three/TerrainHost';
import { navItem } from '@/components/layout/nav';

type PageProps = { param: string | null };
type Loader = () => Promise<{ default: ComponentType<PageProps> }>;

const LOADERS: Record<PageId, Loader> = {
  cockpit: () => import('@/features/cockpit/CockpitPage'),
  karte: () => import('@/features/racemap/RaceMapPage'),
  strecken: () => import('@/features/routes/RoutesPage'),
  saison: () => import('@/features/season/SeasonPage'),
  tools: () => import('@/features/tools/ToolsPage'),
  raceday: () => import('@/features/raceday/RaceDayPage'),
  garage: () => import('@/features/garage/GaragePage'),
  erfolge: () => import('@/features/trophies/TrophiesPage'),
  training: () => import('@/features/preview/TrainingPage'),
  analyse: () => import('@/features/preview/AnalysePage'),
  wissen: () => import('@/features/knowledge/KnowledgePage'),
  profil: () => import('@/features/profile/ProfilePage'),
};

const PAGES = Object.fromEntries(Object.entries(LOADERS).map(([k, l]) => [k, lazy(l)])) as Record<PageId, ReturnType<typeof lazy<ComponentType<PageProps>>>>;

const preloaded = new Set<PageId>();
function preload(id: PageId) {
  if (preloaded.has(id)) return;
  preloaded.add(id);
  LOADERS[id]().catch(() => preloaded.delete(id));
}

/** Pages that render edge-to-edge without the scrolling container */
const FULL_BLEED: PageId[] = ['karte', 'strecken'];

export default function App() {
  const route = useRoute();
  const reducedMotion = useApp((s) => s.settings.reducedMotion);
  const mainRef = useRef<HTMLElement>(null);
  const Page = PAGES[route.page];
  const fullBleed = FULL_BLEED.includes(route.page);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    document.title = route.page === 'cockpit' ? 'TriAtlas – Triathlon All-in-One' : `${navItem(route.page).label} · TriAtlas`;
  }, [route.page]);

  // warm up the most used pages after the first paint
  useEffect(() => {
    const id = window.setTimeout(() => (['karte', 'saison', 'tools'] as PageId[]).forEach(preload), 2500);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <div className="relative isolate flex h-[100dvh] w-full overflow-hidden">
        <AmbientBackground />
        <Sidebar page={route.page} preload={preload} />
        <div className="relative flex min-w-0 flex-1 flex-col">
          {!fullBleed && <MobileTopBar page={route.page} />}
          <main ref={mainRef} id="main" className={fullBleed ? 'relative min-h-0 flex-1 overflow-hidden' : 'relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto'}>
            <Suspense fallback={<PageFallback />}>
              <motion.div
                key={route.page}
                className={fullBleed ? 'h-full' : undefined}
                initial={{ opacity: 0, y: fullBleed ? 0 : 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              >
                <Page param={route.param} />
              </motion.div>
            </Suspense>
          </main>
        </div>
        <MobileTabBar page={route.page} preload={preload} />
        <MoreSheet page={route.page} />
        <CommandPalette />
        <Onboarding />
        <ToastHost />
        <ConfirmHost />
        <ExportHost />
        <TerrainHost />
      </div>
    </MotionConfig>
  );
}
