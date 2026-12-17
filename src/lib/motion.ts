import { useApp } from '@/store/app';
import { usePrefersReducedMotion } from './hooks';

/** False when the user asked for less motion – in the app settings or in the OS */
export function useMotionEnabled(): boolean {
  const reduced = useApp((s) => s.settings.reducedMotion);
  const prefers = usePrefersReducedMotion();
  return !(reduced || prefers);
}
