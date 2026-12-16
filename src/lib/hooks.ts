import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

// ---------------------------------------------------------------------------
//  Minimal hash router. Routes are plain names (#karte, #rennen-roth) so they
//  work everywhere, including sandboxed preview frames.
// ---------------------------------------------------------------------------

export type PageId =
  | 'cockpit'
  | 'karte'
  | 'strecken'
  | 'saison'
  | 'tools'
  | 'raceday'
  | 'garage'
  | 'erfolge'
  | 'training'
  | 'analyse'
  | 'wissen'
  | 'profil';

export const PAGE_IDS: PageId[] = [
  'cockpit', 'karte', 'strecken', 'saison', 'tools', 'raceday', 'garage', 'erfolge', 'training', 'analyse', 'wissen', 'profil',
];

export interface Route {
  page: PageId;
  param: string | null;
}

export function parseHash(hash: string): Route {
  const h = decodeURIComponent(hash.replace(/^#\/?/, '')).trim();
  if (!h) return { page: 'cockpit', param: null };
  if (h.startsWith('rennen-')) return { page: 'karte', param: h.slice(7) };
  const i = h.indexOf('-');
  const head = (i === -1 ? h : h.slice(0, i)) as PageId;
  const param = i === -1 ? null : h.slice(i + 1);
  if (PAGE_IDS.includes(head)) return { page: head, param };
  return { page: 'cockpit', param: null };
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return parseHash(hash);
}

export function navigate(page: PageId, param?: string | null) {
  const next = page === 'karte' && param ? `#rennen-${param}` : param ? `#${page}-${param}` : `#${page}`;
  if (window.location.hash !== next) window.location.hash = next;
}

export function hrefFor(page: PageId, param?: string | null) {
  return page === 'karte' && param ? `#rennen-${param}` : param ? `#${page}-${param}` : `#${page}`;
}

// ---------------------------------------------------------------------------

/** Re-render every `ms` milliseconds (for live countdowns) */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export function useMediaQuery(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(q).matches,
    () => false,
  );
}

export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');
export const usePrefersReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** True once the element has been in the viewport (and whether it is now) */
export function useInView<T extends Element>(rootMargin = '120px') {
  const ref = useRef<T>(null);
  const [state, setState] = useState({ seen: false, visible: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => setState((s) => ({ seen: s.seen || e.isIntersecting, visible: e.isIntersecting })),
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return [ref, state] as const;
}

export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

/** Element size via ResizeObserver */
export function useElementSize<T extends Element>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e.contentRect;
      setSize((s) => (Math.abs(s.width - r.width) < 0.5 && Math.abs(s.height - r.height) < 0.5 ? s : { width: r.width, height: r.height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function useKey(key: string, handler: (e: KeyboardEvent) => void, opts: { meta?: boolean } = {}) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (opts.meta && !(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === key.toLowerCase()) ref.current(e);
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [key, opts.meta]);
}
