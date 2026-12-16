// ---------------------------------------------------------------------------
//  MapLibre entry: the CSP build with a same-origin worker file, so the map also
//  runs where strict Content-Security-Policies forbid blob: workers.
// ---------------------------------------------------------------------------
import type * as ML from 'maplibre-gl';
import * as cspModule from 'maplibre-gl/dist/maplibre-gl-csp.js';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-csp-worker.js?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// The CSP bundle is UMD: depending on how it was transformed it arrives as the
// module namespace, as its default export or as the `maplibregl` global.
const mod = cspModule as unknown as { default?: { Map?: unknown }; Map?: unknown };
const maplibregl = (
  mod.default?.Map ? mod.default : mod.Map ? mod : (globalThis as unknown as { maplibregl: unknown }).maplibregl
) as typeof ML;
maplibregl.setWorkerUrl(workerUrl);

export default maplibregl;
export type { ML };
