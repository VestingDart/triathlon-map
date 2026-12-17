import { Suspense, lazy, useCallback } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/feedback';
import { useUi } from '@/store/ui';

// The 3D terrain viewer (three.js + course data) loads only when it is opened.
const TerrainViewer = lazy(() => import('./TerrainModel'));

export function TerrainHost() {
  const courseId = useUi((s) => s.terrainCourseId);
  const close = useCallback(() => useUi.getState().openTerrain(null), []);
  return (
    <Modal open={!!courseId} onClose={close} size="full" bare label="3D-Gelände der Radstrecke" className="h-[92dvh] sm:h-[90dvh]">
      <Suspense
        fallback={
          <div className="grid h-full place-items-center text-[14px] font-semibold text-ink-300">
            <span className="inline-flex items-center gap-2">
              <Loader2 size={18} className="animate-spin" /> 3D-Gelände wird geladen …
            </span>
          </div>
        }
      >
        {courseId && <TerrainViewer courseId={courseId} />}
      </Suspense>
    </Modal>
  );
}
