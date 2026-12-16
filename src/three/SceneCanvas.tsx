import { Component, Suspense, useMemo, type ReactNode } from 'react';
import { Canvas, type CanvasProps } from '@react-three/fiber';
import { useApp } from '@/store/app';
import { useInView, usePrefersReducedMotion } from '@/lib/hooks';
import { cx } from '@/components/ui/primitives';

// ---------------------------------------------------------------------------
//  Shared canvas wrapper for all 3D scenes:
//   – only mounts when scrolled into view, pauses rendering when off-screen
//   – respects quality + reduced-motion settings
//   – falls back gracefully when WebGL is missing or a scene crashes
// ---------------------------------------------------------------------------

let webglCache: boolean | null = null;
export function webglSupported(): boolean {
  if (webglCache !== null) return webglCache;
  try {
    const c = document.createElement('canvas');
    webglCache = !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    webglCache = false;
  }
  return webglCache;
}

export function useMotionEnabled(): boolean {
  const reduced = useApp((s) => s.settings.reducedMotion);
  const prefers = usePrefersReducedMotion();
  return !(reduced || prefers);
}

export function useQuality() {
  const q = useApp((s) => s.settings.quality);
  return useMemo(() => {
    if (q === 'hoch') return { dpr: [1, 2] as [number, number], high: true, low: false };
    if (q === 'niedrig') return { dpr: [0.7, 1] as [number, number], high: false, low: true };
    return { dpr: [1, 1.6] as [number, number], high: false, low: false };
  }, [q]);
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn('[TriAtlas] 3D-Szene deaktiviert:', err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export interface SceneCanvasProps extends Omit<CanvasProps, 'children' | 'fallback'> {
  children: ReactNode;
  fallback?: ReactNode;
  className?: string;
  /** keep rendering while off-screen (e.g. inside modals) */
  alwaysOn?: boolean;
  /** custom render loop mode while visible */
  visibleLoop?: 'always' | 'demand';
}

export function SceneCanvas({ children, fallback = null, className, alwaysOn, visibleLoop = 'always', dpr, gl, ...rest }: SceneCanvasProps) {
  const quality = useQuality();
  const [ref, view] = useInView<HTMLDivElement>('160px');
  const supported = useMemo(webglSupported, []);
  const mounted = alwaysOn || view.seen;
  const active = alwaysOn || view.visible;
  return (
    <div ref={ref} className={cx(/\b(absolute|fixed)\b/.test(className ?? '') ? undefined : 'relative', className)}>
      {!supported ? (
        fallback
      ) : (
        <SceneBoundary fallback={fallback}>
          {mounted && (
            <Canvas
              frameloop={active ? visibleLoop : 'never'}
              dpr={dpr ?? quality.dpr}
              gl={{ antialias: !quality.low, alpha: true, powerPreference: 'high-performance', ...(typeof gl === 'object' ? gl : {}) }}
              {...rest}
            >
              <Suspense fallback={null}>{children}</Suspense>
            </Canvas>
          )}
        </SceneBoundary>
      )}
    </div>
  );
}
