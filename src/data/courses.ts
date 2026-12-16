import { useEffect, useState } from 'react';
import type { CourseDetail, CourseIndexEntry } from '@/types';

// ---------------------------------------------------------------------------
//  Pre-computed course data (see scripts/precompute-courses.mjs).
//  Everything is lazy-loaded so the first paint stays light.
// ---------------------------------------------------------------------------

let indexPromise: Promise<CourseIndexEntry[]> | null = null;
let indexCache: CourseIndexEntry[] | null = null;

export function loadCourseIndex(): Promise<CourseIndexEntry[]> {
  indexPromise ??= import('./generated/course-index.json').then((m) => {
    indexCache = m.default as unknown as CourseIndexEntry[];
    return indexCache;
  });
  return indexPromise;
}

export function useCourseIndex(): CourseIndexEntry[] | null {
  const [data, setData] = useState<CourseIndexEntry[] | null>(indexCache);
  useEffect(() => {
    if (indexCache) return;
    let alive = true;
    loadCourseIndex().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);
  return data;
}

const detailLoaders = import.meta.glob<{ default: unknown }>('./generated/courses/*.json');
const detailCache = new Map<string, Promise<CourseDetail>>();
const detailDone = new Map<string, CourseDetail>();

export function hasCourse(id: string | undefined | null): boolean {
  return !!id && !!detailLoaders[`./generated/courses/${id}.json`];
}

export function loadCourse(id: string): Promise<CourseDetail> {
  let p = detailCache.get(id);
  if (!p) {
    const loader = detailLoaders[`./generated/courses/${id}.json`];
    if (!loader) return Promise.reject(new Error(`Unbekannter Kurs: ${id}`));
    p = loader().then((m) => {
      const d = m.default as CourseDetail;
      detailDone.set(id, d);
      return d;
    });
    detailCache.set(id, p);
  }
  return p;
}

export function useCourse(id: string | null | undefined) {
  const [state, setState] = useState<{ id: string | null; data: CourseDetail | null; error: boolean }>(() => ({
    id: id ?? null,
    data: id ? detailDone.get(id) ?? null : null,
    error: false,
  }));
  useEffect(() => {
    if (!id) {
      setState({ id: null, data: null, error: false });
      return;
    }
    const cached = detailDone.get(id);
    if (cached) {
      setState({ id, data: cached, error: false });
      return;
    }
    let alive = true;
    setState({ id, data: null, error: false });
    loadCourse(id)
      .then((d) => alive && setState({ id, data: d, error: false }))
      .catch(() => alive && setState({ id, data: null, error: true }));
    return () => {
      alive = false;
    };
  }, [id]);
  const fresh = state.id === (id ?? null);
  return { data: fresh ? state.data : null, loading: !!id && fresh && !state.data && !state.error, error: fresh && state.error };
}

/** Decode the base64 Int16 heightmap into a Float32Array (metres) */
export function decodeTerrain(t: CourseDetail['terrain']): Float32Array {
  const bin = atob(t.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const n = t.cols * t.rows;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(i * 2, true);
  return out;
}

/** Scale the amplitude of a profile so that its total ascent matches `targetGain` */
export function scaleProfileToGain(ele: number[], modelGain: number, targetGain: number): number[] {
  if (!modelGain || !targetGain || !ele.length) return ele;
  const k = Math.max(0.3, Math.min(2.5, targetGain / modelGain));
  const base = ele[0];
  return ele.map((e) => base + (e - base) * k);
}
