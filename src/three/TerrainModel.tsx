import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import { ChevronDown, Crosshair, Loader2, Mountain, Pause, Play, RotateCcw, Rotate3d, Video } from 'lucide-react';
import { IconButton, cx } from '@/components/ui/primitives';
import { decodeTerrain, useCourse, useCourseIndex } from '@/data/courses';
import { useUi } from '@/store/ui';
import { clamp, fmtNum } from '@/lib/format';
import { useElementSize } from '@/lib/hooks';
import type { CourseDetail, LngLat } from '@/types';
import { SceneCanvas, useMotionEnabled, useQuality } from './SceneCanvas';
import { glowTexture } from './glow';

// ---------------------------------------------------------------------------
//  TerrainModel – the bike course as a floating relief block: elevation grid
//  baked by scripts/precompute-courses.mjs (open terrain tiles), contour
//  lines, water, the course coloured by gradient, an animated rider and an
//  elevation profile that drives (and follows) the rider.
// ---------------------------------------------------------------------------

const SIZE = 10; // longest horizontal side of the block in scene units
const SLAB = 0.34; // visible thickness of the block below its lowest point
const LIFT = 0.018; // course line above the surface
const EXAGS = [1, 1.5, 2, 3, 5] as const;

const SLOPES = [
  { max: -0.04, color: '#38bdf8', label: '< −4 %' },
  { max: -0.015, color: '#9fd8f7', label: 'bergab' },
  { max: 0.015, color: '#e8edf6', label: 'flach' },
  { max: 0.04, color: '#fde047', label: '1,5–4 %' },
  { max: 0.07, color: '#fb923c', label: '4–7 %' },
  { max: Infinity, color: '#f43f5e', label: '> 7 %' },
];
const slopeIndex = (s: number) => SLOPES.findIndex((x) => s <= x.max);
const SLOPE_RGB = SLOPES.map((s) => new THREE.Color(s.color).toArray() as [number, number, number]);

const MARKER_META = {
  swim: { label: 'Schwimmstart', color: '#2ee6ff' },
  t1: { label: 'T1', color: '#b4ff39' },
  t2: { label: 'T2', color: '#ff6a3d' },
  finish: { label: 'Ziel', color: '#ffffff' },
} as const;
type MarkerKey = keyof typeof MARKER_META;

// ---------------------------------------------------------------------------
//  Data preparation (pure)
// ---------------------------------------------------------------------------

interface Model {
  cols: number;
  rows: number;
  W: number;
  H: number;
  S: number; // scene units per km
  heights: Float32Array; // metres, water flattened
  water: Uint8Array;
  /** blurred water mask – its 0.5 isoline is a smooth shoreline */
  waterSoft: Float32Array;
  shore: Float32Array; // 0 at the shoreline … 1 for open water (≥ SHORE cells out)
  waterLevel: number | null;
  landMin: number;
  landMax: number;
  baseM: number;
  meanM: number;
  interval: number;
  defaultExag: number;
  toXZ: (p: LngLat) => [number, number];
  heightAt: (x: number, z: number) => number;
}

function prepare(course: CourseDetail): Model {
  const t = course.terrain;
  const { cols, rows } = t;
  const [w, s, e, n] = t.bbox;
  const latC = (s + n) / 2;
  const lngC = (w + e) / 2;
  const kx = 111.32 * Math.cos((latC * Math.PI) / 180);
  const ky = 110.54;
  const wKm = (e - w) * kx;
  const hKm = (n - s) * ky;
  const S = SIZE / Math.max(wKm, hKm);
  const W = wKm * S;
  const H = hKm * S;
  const heights = decodeTerrain(t);
  const water = new Uint8Array(cols * rows);
  const level = t.waterLevel;

  if (level != null) {
    if (level <= 0.5) {
      for (let i = 0; i < heights.length; i++) if (heights[i] <= 0.5) water[i] = 1;
    } else if (course.swim) {
      // lake: flood-fill from the swim start so low ground elsewhere stays dry
      const c0 = Math.round(((course.swim[0] - w) / (e - w)) * cols - 0.5);
      const r0 = Math.round(((n - course.swim[1]) / (n - s)) * rows - 0.5);
      let seed = -1;
      let best = Infinity;
      for (let dr = -4; dr <= 4; dr++)
        for (let dc = -4; dc <= 4; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
          const v = heights[r * cols + c];
          if (v <= level + 1.5 && v < best) {
            best = v;
            seed = r * cols + c;
          }
        }
      if (seed >= 0) {
        const stack = [seed];
        water[seed] = 1;
        while (stack.length) {
          const i = stack.pop()!;
          const r = Math.floor(i / cols);
          const c = i - r * cols;
          const nb = [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1];
          for (const j of nb) {
            if (j < 0 || water[j] || heights[j] > level + 1.5) continue;
            water[j] = 1;
            stack.push(j);
          }
        }
      }
    }
    for (let i = 0; i < heights.length; i++) if (water[i]) heights[i] = level;
  }

  // distance of every water cell to the nearest land cell (multi-source BFS)
  const SHORE = 14;
  const shore = new Float32Array(cols * rows);
  const steps = new Int16Array(cols * rows).fill(-1);
  let queue: number[] = [];
  for (let i = 0; i < water.length; i++)
    if (!water[i]) {
      steps[i] = 0;
      queue.push(i);
    }
  for (let d = 1; d <= SHORE && queue.length; d++) {
    const next: number[] = [];
    for (const i of queue) {
      const r = Math.floor(i / cols);
      const c = i - r * cols;
      for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1]) {
        if (j < 0 || steps[j] >= 0) continue;
        steps[j] = d;
        next.push(j);
      }
    }
    queue = next;
  }
  for (let i = 0; i < water.length; i++) if (water[i]) shore[i] = steps[i] < 0 ? 1 : steps[i] / SHORE;

  // two 3×3 box blurs of the water mask – the shoreline loses its grid steps
  let soft = Float32Array.from(water);
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(soft.length);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        let sum = 0;
        let n = 0;
        for (let dr = -1; dr <= 1; dr++)
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            sum += soft[rr * cols + cc];
            n++;
          }
        out[r * cols + c] = sum / n;
      }
    soft = out;
  }

  let landMin = Infinity;
  let landMax = -Infinity;
  let baseM = Infinity;
  let sum = 0;
  for (let i = 0; i < heights.length; i++) {
    baseM = Math.min(baseM, heights[i]);
    sum += heights[i];
    if (water[i]) continue;
    landMin = Math.min(landMin, heights[i]);
    landMax = Math.max(landMax, heights[i]);
  }
  if (!Number.isFinite(landMin)) {
    landMin = baseM;
    landMax = baseM + 1;
  }
  const relief = Math.max(1, landMax - landMin);
  const interval = relief < 150 ? 10 : relief < 400 ? 25 : relief < 1000 ? 50 : relief < 2500 ? 100 : 200;
  const target = Math.min(3, 0.09 / (relief / 1000 / Math.max(wKm, hKm)));
  const defaultExag = [...EXAGS].reverse().find((x) => x <= target) ?? 1;

  const toXZ = (p: LngLat): [number, number] => [(p[0] - lngC) * kx * S, -(p[1] - latC) * ky * S];
  const heightAt = (x: number, z: number) => {
    const fc = clamp(((x + W / 2) / W) * cols - 0.5, 0, cols - 1);
    const fr = clamp(((z + H / 2) / H) * rows - 0.5, 0, rows - 1);
    const c0 = Math.floor(fc);
    const r0 = Math.floor(fr);
    const c1 = Math.min(cols - 1, c0 + 1);
    const r1 = Math.min(rows - 1, r0 + 1);
    const tx = fc - c0;
    const tz = fr - r0;
    const a = heights[r0 * cols + c0] * (1 - tx) + heights[r0 * cols + c1] * tx;
    const b = heights[r1 * cols + c0] * (1 - tx) + heights[r1 * cols + c1] * tx;
    return a * (1 - tz) + b * tz;
  };

  return {
    cols,
    rows,
    W,
    H,
    S,
    heights,
    water,
    waterSoft: soft,
    shore,
    waterLevel: level,
    landMin,
    landMax,
    baseM,
    meanM: sum / heights.length,
    interval,
    defaultExag,
    toXZ,
    heightAt,
  };
}

/** gradient per point over a ~300 m window (fraction, 0.05 = 5 %) */
function slopes(dist: number[], ele: number[]): Float32Array {
  const out = new Float32Array(dist.length);
  let a = 0;
  let b = 0;
  for (let i = 0; i < dist.length; i++) {
    while (a < i && dist[i] - dist[a] > 0.15) a++;
    while (b < dist.length - 1 && dist[b] - dist[i] < 0.15) b++;
    const d = (dist[b] - dist[a]) * 1000;
    out[i] = d > 1 ? (ele[b] - ele[a]) / d : 0;
  }
  return out;
}

/** index + fraction of a distance along the line */
function locate(dist: number[], km: number): [number, number] {
  if (km <= dist[0]) return [0, 0];
  const last = dist.length - 1;
  if (km >= dist[last]) return [last - 1, 1];
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] <= km) lo = mid;
    else hi = mid;
  }
  const span = dist[lo + 1] - dist[lo];
  return [lo, span > 0 ? (km - dist[lo]) / span : 0];
}

// shared, render-free state between the 3D scene and the HTML overlay
interface Bus {
  km: number;
  scrubbing: boolean;
  listeners: Set<(km: number) => void>;
}

// ---------------------------------------------------------------------------
//  Shaders
// ---------------------------------------------------------------------------

const terrainVert = /* glsl */ `
  attribute float aElev;
  attribute float aWater;
  attribute float aShore;
  uniform float uExag;
  varying float vShore;
  varying float vElev;
  varying float vWater;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vElev = aElev;
    vWater = aWater;
    vShore = aShore;
    vN = normalize(vec3(normal.x, normal.y / uExag, normal.z));
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const terrainFrag = /* glsl */ `
  uniform float uMin;
  uniform float uMax;
  uniform float uInterval;
  uniform vec3 uLight;
  uniform float uTime;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3 uFog;
  varying float vElev;
  varying float vWater;
  varying float vShore;
  varying vec3 vN;
  varying vec3 vW;

  vec3 hyp(float t) {
    vec3 a = vec3(0.07, 0.17, 0.16);
    vec3 b = vec3(0.14, 0.27, 0.18);
    vec3 c = vec3(0.32, 0.35, 0.22);
    vec3 d = vec3(0.47, 0.40, 0.31);
    vec3 e = vec3(0.62, 0.60, 0.57);
    if (t < 0.25) return mix(a, b, t / 0.25);
    if (t < 0.5) return mix(b, c, (t - 0.25) / 0.25);
    if (t < 0.75) return mix(c, d, (t - 0.5) / 0.25);
    return mix(d, e, (t - 0.75) / 0.25);
  }

  float contour(float v, float w) {
    float f = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-4);
    return 1.0 - smoothstep(w - 0.5, w + 0.5, f);
  }

  void main() {
    vec3 N = normalize(vN);
    vec3 L = normalize(uLight);
    vec3 V = normalize(cameraPosition - vW);
    float t = clamp((vElev - uMin) / max(uMax - uMin, 1.0), 0.0, 1.0);
    vec3 col = hyp(t);
    float snow = smoothstep(2500.0, 3000.0, vElev) * smoothstep(0.45, 0.8, N.y);
    col = mix(col, vec3(0.86, 0.9, 0.96), snow);
    float diff = max(dot(N, L), 0.0);
    col *= 0.3 + 0.95 * diff;
    float minor = contour(vElev / uInterval, 0.55);
    float major = contour(vElev / (uInterval * 5.0), 0.9);
    col += vec3(0.045, 0.06, 0.075) * minor;
    col += vec3(0.12, 0.15, 0.18) * major;

    float w = smoothstep(0.35, 0.65, vWater);
    if (w > 0.0) {
      vec2 p = vW.xz;
      float r1 = sin(p.x * 17.0 + uTime * 0.9) * sin(p.y * 14.0 - uTime * 0.7);
      float r2 = sin((p.x + p.y) * 29.0 - uTime * 1.3);
      vec3 wn = normalize(vec3(r1 * 0.07 + r2 * 0.035, 1.0, r2 * 0.05 - r1 * 0.045));
      float spec = pow(max(dot(reflect(-L, wn), V), 0.0), 40.0);
      float fres = pow(1.0 - max(dot(V, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
      vec3 base = mix(vec3(0.07, 0.3, 0.34), vec3(0.025, 0.085, 0.16), smoothstep(0.0, 0.85, vShore));
      float foam = (1.0 - smoothstep(0.0, 0.1, vShore)) * 0.22;
      vec3 water = base + vec3(0.04, 0.18, 0.26) * fres + vec3(0.55, 0.8, 1.0) * spec * 0.7 + foam;
      col = mix(col, water, w);
    }

    float fogF = smoothstep(uFogNear, uFogFar, length(vW - cameraPosition));
    col = mix(col, uFog, fogF * 0.75);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const skirtVert = /* glsl */ `
  attribute float aV;
  varying float vV;
  varying float vY;
  void main() {
    vV = aV;
    vY = position.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const skirtFrag = /* glsl */ `
  varying float vV;
  varying float vY;
  void main() {
    vec3 col = mix(vec3(0.13, 0.16, 0.22), vec3(0.025, 0.04, 0.065), pow(vV, 0.6));
    float strata = abs(fract(vY * 9.0) - 0.5);
    col += vec3(0.018, 0.022, 0.03) * smoothstep(0.42, 0.5, strata) * (1.0 - vV);
    col += vec3(0.3, 0.38, 0.48) * (1.0 - smoothstep(0.0, 0.025, vV));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const groundVert = /* glsl */ `
  varying vec2 vXZ;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vXZ = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const groundFrag = /* glsl */ `
  uniform vec2 uHalf;
  uniform float uR;
  varying vec2 vXZ;
  void main() {
    float d = length(vXZ) / uR;
    float fade = 1.0 - smoothstep(0.3, 1.0, d);
    vec2 g = abs(fract(vXZ - 0.5) - 0.5) / fwidth(vXZ);
    float grid = (1.0 - min(min(g.x, g.y), 1.0)) * fade;
    vec2 q = abs(vXZ) - uHalf;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float shadow = 1.0 - smoothstep(-0.3, 1.6, sd);
    float ga = grid * 0.09;
    float a = clamp(ga + shadow * 0.6, 0.0, 1.0);
    vec3 col = vec3(0.55, 0.72, 1.0) * (ga / max(a, 0.001));
    gl_FragColor = vec4(col, a);
  }
`;

// ---------------------------------------------------------------------------
//  Scene parts
// ---------------------------------------------------------------------------

function Terrain({ m, exag, step }: { m: Model; exag: number; step: number }) {
  const motion = useMotionEnabled();
  const geometry = useMemo(() => {
    const cs: number[] = [];
    const rs: number[] = [];
    for (let c = 0; c < m.cols; c += step) cs.push(c);
    if (cs[cs.length - 1] !== m.cols - 1) cs.push(m.cols - 1);
    for (let r = 0; r < m.rows; r += step) rs.push(r);
    if (rs[rs.length - 1] !== m.rows - 1) rs.push(m.rows - 1);
    const nx = cs.length;
    const nz = rs.length;
    const pos = new Float32Array(nx * nz * 3);
    const elev = new Float32Array(nx * nz);
    const wat = new Float32Array(nx * nz);
    const sho = new Float32Array(nx * nz);
    let k = 0;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const idx = rs[j] * m.cols + cs[i];
        const h = m.heights[idx];
        pos[k * 3] = -m.W / 2 + ((cs[i] + 0.5) / m.cols) * m.W;
        pos[k * 3 + 1] = (h / 1000) * m.S;
        pos[k * 3 + 2] = -m.H / 2 + ((rs[j] + 0.5) / m.rows) * m.H;
        elev[k] = h;
        wat[k] = m.waterSoft[idx];
        sho[k] = m.shore[idx];
        k++;
      }
    }
    const index: number[] = [];
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        const b = a + 1;
        const c = a + nx;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aElev', new THREE.BufferAttribute(elev, 1));
    g.setAttribute('aWater', new THREE.BufferAttribute(wat, 1));
    g.setAttribute('aShore', new THREE.BufferAttribute(sho, 1));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }, [m, step]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: terrainVert,
        fragmentShader: terrainFrag,
        uniforms: {
          uMin: { value: m.landMin },
          uMax: { value: m.landMax },
          uInterval: { value: m.interval },
          uExag: { value: 1 },
          uLight: { value: new THREE.Vector3(-0.55, 0.75, -0.45) },
          uTime: { value: 0 },
          uFogNear: { value: SIZE * 1.3 },
          uFogFar: { value: SIZE * 3.2 },
          uFog: { value: new THREE.Color('#070c16') },
        },
      }),
    [m],
  );
  useEffect(() => () => material.dispose(), [material]);
  material.uniforms.uExag.value = exag;
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  useFrame(({ camera }, dt) => {
    if (motion) material.uniforms.uTime.value += dt;
    // the haze is a depth cue across the model, so it follows the zoom instead of a fixed distance
    const d = controls ? camera.position.distanceTo(controls.target) : SIZE * 1.6;
    material.uniforms.uFogNear.value = d + SIZE * 0.1;
    material.uniforms.uFogFar.value = d + SIZE * 1.9;
  });

  return <mesh geometry={geometry} material={material} scale={[1, exag, 1]} />;
}

function Skirt({ m, exag, step }: { m: Model; exag: number; step: number }) {
  const geometry = useMemo(() => {
    const ring: [number, number][] = [];
    const cs: number[] = [];
    const rs: number[] = [];
    for (let c = 0; c < m.cols; c += step) cs.push(c);
    if (cs[cs.length - 1] !== m.cols - 1) cs.push(m.cols - 1);
    for (let r = 0; r < m.rows; r += step) rs.push(r);
    if (rs[rs.length - 1] !== m.rows - 1) rs.push(m.rows - 1);
    for (const c of cs) ring.push([c, 0]);
    for (const r of rs.slice(1)) ring.push([m.cols - 1, r]);
    for (const c of [...cs].reverse().slice(1)) ring.push([c, m.rows - 1]);
    for (const r of [...rs].reverse().slice(1)) ring.push([0, r]);
    const bottom = (m.baseM / 1000) * m.S * exag - SLAB;
    const pos = new Float32Array(ring.length * 6);
    const v = new Float32Array(ring.length * 2);
    ring.forEach(([c, r], i) => {
      const x = -m.W / 2 + ((c + 0.5) / m.cols) * m.W;
      const z = -m.H / 2 + ((r + 0.5) / m.rows) * m.H;
      const top = (m.heights[r * m.cols + c] / 1000) * m.S * exag;
      pos.set([x, top, z, x, bottom, z], i * 6);
      v.set([0, 1], i * 2);
    });
    const index: number[] = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aV', new THREE.BufferAttribute(v, 1));
    g.setIndex(index);
    return g;
  }, [m, exag, step]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: skirtVert, fragmentShader: skirtFrag, side: THREE.DoubleSide }), []);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} />;
}

function Ground({ m, y }: { m: Model; y: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: groundVert,
        fragmentShader: groundFrag,
        transparent: true,
        depthWrite: false,
        uniforms: { uHalf: { value: new THREE.Vector2(m.W / 2, m.H / 2) }, uR: { value: SIZE * 1.6 } },
      }),
    [m],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} material={material}>
      <planeGeometry args={[SIZE * 3.4, SIZE * 3.4]} />
    </mesh>
  );
}

interface Track {
  points: [number, number, number][];
  colors: [number, number, number][];
  dist: number[];
  slope: Float32Array;
}

function CourseLine({ track }: { track: Track }) {
  return (
    <>
      <Line points={track.points} color="#02040a" lineWidth={7} transparent opacity={0.55} renderOrder={2} />
      <Line points={track.points} vertexColors={track.colors} lineWidth={3.6} renderOrder={3} />
      {/* x-ray: parts hidden behind mountains stay faintly visible */}
      <Line points={track.points} vertexColors={track.colors} lineWidth={2.4} transparent opacity={0.2} depthTest={false} renderOrder={4} />
    </>
  );
}

interface Marker {
  key: string;
  label: string;
  color: string;
  pos: [number, number, number];
}

function Markers({ markers }: { markers: Marker[] }) {
  const beam = useMemo(() => glowTexture('rgba(255,255,255,1)', 64), []);
  return (
    <>
      {markers.map((mk) => (
        <group key={mk.key} position={mk.pos}>
          <mesh position-y={0.32}>
            <cylinderGeometry args={[0.012, 0.012, 0.64, 8, 1, true]} />
            <meshBasicMaterial color={mk.color} transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <sprite scale={0.34} renderOrder={5}>
            <spriteMaterial map={beam} color={mk.color} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
    </>
  );
}

/** Moves the plain DOM marker labels to the projected beam tops – no extra React roots per label */
function LabelProjector({ markers, els }: { markers: Marker[]; els: React.RefObject<Record<string, HTMLDivElement | null>> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    for (const mk of markers) {
      const el = els.current?.[mk.key];
      if (!el) continue;
      v.set(mk.pos[0], mk.pos[1] + 0.74, mk.pos[2]).project(camera);
      if (v.z > 1) {
        el.style.opacity = '0';
        continue;
      }
      const x = ((v.x + 1) / 2) * size.width;
      let y = ((1 - v.y) / 2) * size.height;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // stack labels that would overlap on screen
      for (let guard = 0; guard < 4; guard++) {
        const hit = placed.find((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 4 && Math.abs(p.y - y) < (p.h + h) / 2 + 2);
        if (!hit) break;
        y = hit.y - (hit.h + h) / 2 - 4;
      }
      placed.push({ x, y, w, h });
      el.style.opacity = '1';
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  });
  return null;
}

function Rider({ track, bus, playing, length }: { track: Track; bus: Bus; playing: boolean; length: number }) {
  const camera = useThree((s) => s.camera);
  const group = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Sprite>(null);
  const tex = useMemo(() => glowTexture('rgba(180,255,57,1)', 128), []);
  const motion = useMotionEnabled();
  const kmPerSec = length / 48;
  useFrame((state, dt) => {
    if (playing && !bus.scrubbing) {
      const [i] = locate(track.dist, bus.km);
      const s = track.slope[i] ?? 0;
      bus.km += Math.min(dt, 0.1) * kmPerSec * clamp(1 - s * 9, 0.35, 1.7);
      if (bus.km >= length) bus.km = 0;
    }
    const [i, t] = locate(track.dist, bus.km);
    const a = track.points[i];
    const b = track.points[Math.min(track.points.length - 1, i + 1)];
    const g = group.current;
    if (!g) return;
    g.position.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.03, a[2] + (b[2] - a[2]) * t);
    // keep roughly the same size on screen when zooming in or out
    g.scale.setScalar(clamp(camera.position.distanceTo(g.position) / 9, 0.3, 1.6));
    if (halo.current) halo.current.scale.setScalar(0.42 + (motion ? Math.sin(state.clock.elapsedTime * 4) * 0.06 : 0));
    for (const l of bus.listeners) l(bus.km);
  });
  return (
    <group ref={group}>
      <mesh renderOrder={6}>
        <sphereGeometry args={[0.045, 20, 20]} />
        <meshBasicMaterial color="#f4ffe0" depthTest={false} transparent />
      </mesh>
      <sprite ref={halo} renderOrder={7}>
        <spriteMaterial map={tex} transparent depthTest={false} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

interface Controls {
  target: THREE.Vector3;
  update: () => void;
  getAzimuthalAngle: () => number;
  addEventListener: (type: 'start', fn: () => void) => void;
  removeEventListener: (type: 'start', fn: () => void) => void;
}

function CameraRig({
  track,
  bus,
  follow,
  home,
  resetKey,
  compass,
  onInteract,
}: {
  track: Track;
  bus: Bus;
  follow: boolean;
  home: { pos: THREE.Vector3; target: THREE.Vector3 };
  resetKey: number;
  compass: React.RefObject<(HTMLDivElement | null)[]>;
  onInteract: () => void;
}) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const anim = useRef<{ t: number; fromP: THREE.Vector3; fromT: THREE.Vector3 } | null>(null);
  const followSince = useRef(0);
  const lastAz = useRef(NaN);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const off = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!controls) return;
    const stop = () => {
      anim.current = null;
      onInteract();
    };
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls, onInteract]);

  // the newest home pose (it moves with the exaggeration), used by the reset flight
  const homeRef = useRef(home);
  homeRef.current = home;
  useEffect(() => {
    if (!controls) return;
    controls.target.copy(homeRef.current.target);
    controls.update();
  }, [controls]);
  const firstReset = useRef(resetKey);
  useEffect(() => {
    if (!controls || resetKey === firstReset.current) return;
    anim.current = { t: 0, fromP: camera.position.clone(), fromT: controls.target.clone() };
  }, [resetKey, camera, controls]);

  useEffect(() => {
    if (follow) followSince.current = performance.now();
  }, [follow]);

  useFrame((_, dt) => {
    if (!controls) return;
    if (anim.current) {
      const a = anim.current;
      a.t = Math.min(1, a.t + dt / 0.9);
      const e = a.t < 0.5 ? 4 * a.t * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 3) / 2;
      camera.position.lerpVectors(a.fromP, homeRef.current.pos, e);
      controls.target.lerpVectors(a.fromT, homeRef.current.target, e);
      if (a.t >= 1) anim.current = null;
    } else if (follow) {
      const [i, t] = locate(track.dist, bus.km);
      const p = track.points[i];
      const q = track.points[Math.min(track.points.length - 1, i + 1)];
      tmp.set(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
      const delta = tmp.sub(controls.target).multiplyScalar(Math.min(1, dt * 6));
      controls.target.add(delta);
      camera.position.add(delta);
      // ease the camera in during the first moment of following
      if (performance.now() - followSince.current < 1400) {
        off.copy(camera.position).sub(controls.target);
        off.setLength(THREE.MathUtils.lerp(off.length(), 2.6, Math.min(1, dt * 3)));
        camera.position.copy(controls.target).add(off);
      }
    }
    const az = Math.round(controls.getAzimuthalAngle() * 500) / 500;
    if (az !== lastAz.current) {
      lastAz.current = az;
      compass.current.forEach((el) => el && (el.style.transform = `rotate(${az}rad)`));
    }
  });
  return null;
}

// ---------------------------------------------------------------------------
//  Viewer
// ---------------------------------------------------------------------------

export default function TerrainViewer({ courseId }: { courseId: string }) {
  const { data: course, loading, error } = useCourse(courseId);
  const index = useCourseIndex();
  const quality = useQuality();
  const motion = useMotionEnabled();
  const model = useMemo(() => (course ? prepare(course) : null), [course]);
  const [exag, setExag] = useState<number>(1.5);
  const [playing, setPlaying] = useState(motion);
  const [follow, setFollow] = useState(false);
  const [spin, setSpin] = useState(motion);
  const [resetKey, setResetKey] = useState(0);
  const bus = useRef<Bus>({ km: 0, scrubbing: false, listeners: new Set() }).current;
  const compass = useRef<(HTMLDivElement | null)[]>([]);
  const labelEls = useRef<Record<string, HTMLDivElement | null>>({});
  const [wrap, size] = useElementSize<HTMLDivElement>();

  useEffect(() => {
    if (model) setExag(model.defaultExag);
    bus.km = 0;
    setFollow(false);
  }, [model, bus]);

  const slope = useMemo(() => (course ? slopes(course.dist, course.ele) : null), [course]);
  const stats = useMemo(() => {
    if (!course) return null;
    let hi = 0;
    course.ele.forEach((e, i) => (e > course.ele[hi] ? (hi = i) : 0));
    return { highKm: course.dist[hi], high: course.ele[hi] };
  }, [course]);

  const track = useMemo<Track | null>(() => {
    if (!course || !model || !slope) return null;
    const points = course.full.map((p) => {
      const [x, z] = model.toXZ(p);
      return [x, (model.heightAt(x, z) / 1000) * model.S * exag + LIFT, z] as [number, number, number];
    });
    const colors = Array.from(slope, (s) => SLOPE_RGB[slopeIndex(s)]);
    return { points, colors, dist: course.dist, slope };
  }, [course, model, slope, exag]);

  const markers = useMemo(() => {
    if (!course || !model) return [];
    const list: Marker[] = [];
    (['swim', 't1', 't2', 'finish'] as MarkerKey[]).forEach((k) => {
      const p = course[k];
      if (!p) return;
      const [x, z] = model.toXZ(p);
      const near = list.find((o) => Math.hypot(o.pos[0] - x, o.pos[2] - z) < 1.5 * model.S);
      if (near) {
        near.label = near.label === 'T1' && k === 't2' ? 'Wechselzone' : `${near.label} · ${MARKER_META[k].label}`;
        return;
      }
      list.push({ key: k, label: MARKER_META[k].label, color: MARKER_META[k].color, pos: [x, (model.heightAt(x, z) / 1000) * model.S * exag, z] });
    });
    return list;
  }, [course, model, exag]);

  const home = useMemo(() => {
    if (!model) return null;
    const midY = (model.meanM / 1000) * model.S * exag;
    const aspect = size.width && size.height ? size.width / size.height : 1.6;
    const tanV = Math.tan(((38 / 2) * Math.PI) / 180);
    const az = -0.38;
    const el = 0.74;
    // fit the width, and the depth of the tilted slab into the band the title and profile leave free
    const depth = Math.abs(model.W * Math.sin(az)) + Math.abs(model.H * Math.cos(az));
    const fitW = (Math.max(model.W, model.H) * 0.95) / (tanV * aspect);
    const fitD = (depth * Math.sin(el) * 0.5) / (tanV * (aspect < 1 ? 0.5 : 0.68));
    // portrait screens leave less room between the overlays, so the model may sit further away there
    const r = clamp(Math.max(fitW, fitD), 14, aspect < 1 ? 34 : 28);
    const target = new THREE.Vector3(0, midY, model.H * 0.24);
    const pos = new THREE.Vector3(Math.sin(az) * Math.cos(el) * r, midY + Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r);
    return { pos, target };
  }, [model, exag, size.width, size.height]);

  const stopSpin = useCallback(() => setSpin(false), []);

  // keyboard: space = play/pause, F = follow, R = reset
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.closest('input, select, textarea') || (e.key === ' ' && el.closest('button')))) return;
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'f' || e.key === 'F') setFollow((f) => !f);
      else if (e.key === 'r' || e.key === 'R') setResetKey((k) => k + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const step = quality.low ? 2 : 1;
  const bottomY = model ? (model.baseM / 1000) * model.S * exag - SLAB - 0.01 : 0;
  const options = (index ?? []).map((c) => ({ value: c.id, label: c.name.replace(/ – Radstrecke$/, '') }));

  return (
    <div ref={wrap} className="relative h-full w-full overflow-hidden bg-[radial-gradient(120%_90%_at_50%_30%,#0f1a2e_0%,#070c16_55%,#04070d_100%)]">
      {model && track && home && course && size.width > 0 && (
        <SceneCanvas
          key={courseId}
          alwaysOn
          className="absolute inset-0"
          camera={{ position: home.pos.toArray(), fov: 38, near: 0.05, far: 400 }}
          role="img"
          aria-label={`3D-Geländemodell: ${course.name}`}
          fallback={
            <div className="grid h-full place-items-center p-8 text-center text-[14px] text-ink-300">
              Dein Browser unterstützt kein WebGL – das 3D-Modell kann hier nicht angezeigt werden. Das Höhenprofil unten funktioniert trotzdem.
            </div>
          }
          style={{ touchAction: 'none' }}
        >
          <Terrain m={model} exag={exag} step={step} />
          <Skirt m={model} exag={exag} step={step} />
          <Ground m={model} y={bottomY} />
          <CourseLine track={track} />
          <Markers markers={markers} />
          <LabelProjector markers={markers} els={labelEls} />
          <Rider track={track} bus={bus} playing={playing} length={course.length} />
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.08}
            minDistance={1.2}
            maxDistance={40}
            maxPolarAngle={1.36}
            autoRotate={spin && !follow && motion}
            autoRotateSpeed={0.35}
          />
          <CameraRig track={track} bus={bus} follow={follow} home={home} resetKey={resetKey} compass={compass} onInteract={stopSpin} />
        </SceneCanvas>
      )}

      {(loading || (!model && !error)) && (
        <div className="absolute inset-0 grid place-items-center">
          <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink-300">
            <Loader2 size={18} className="animate-spin" /> Gelände wird geladen …
          </span>
        </div>
      )}
      {error && <div className="absolute inset-0 grid place-items-center text-[14px] text-ink-300">Für diese Strecke gibt es kein Geländemodell.</div>}

      {course && stats && (
        <>
          {/* marker labels, positioned by LabelProjector */}
          <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden" aria-hidden>
            {markers.map((mk) => (
              <div
                key={mk.key}
                ref={(el) => {
                  labelEls.current[mk.key] = el;
                }}
                className="absolute top-0 left-0 opacity-0 will-change-transform"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-ink-900/85 px-2.5 py-1 text-[11.5px] font-bold whitespace-nowrap text-white shadow-lg backdrop-blur">
                  <span className="h-2 w-2 rounded-full" style={{ background: mk.color }} />
                  {mk.label}
                </span>
              </div>
            ))}
          </div>

          {/* overlays: title on top; tools and profile at the bottom (the tools move to a column at the top right from sm on) */}
          <div className="pointer-events-none absolute inset-0 z-50 flex flex-col justify-between gap-2 p-3 sm:p-5">
            <div className="pr-12 sm:pr-16">
              <div className="pointer-events-auto glass-strong w-full max-w-[420px] rounded-2xl p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-ink-400 uppercase sm:text-[11.5px]">
                  <Mountain size={13} /> 3D-Gelände · Radstrecke
                </div>
                <label className="sr-only" htmlFor="terrain-course">
                  Strecke wählen
                </label>
                <div className="relative mt-0.5 -ml-1 sm:mt-1">
                  <select
                    id="terrain-course"
                    value={courseId}
                    onChange={(e) => useUi.getState().openTerrain(e.target.value)}
                    className="w-full max-w-full cursor-pointer appearance-none truncate rounded-lg bg-transparent py-0.5 pr-8 pl-1 font-display text-[21px] leading-tight font-bold text-white uppercase italic outline-none hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-white/40 sm:text-[26px]"
                  >
                    {(options.length ? options : [{ value: courseId, label: course.name.replace(/ – Radstrecke$/, '') }]).map((o) => (
                      <option key={o.value} value={o.value} className="bg-ink-900 text-[15px] not-italic">
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={18} className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-ink-300" />
                </div>
                <dl className="mt-2 grid grid-cols-4 gap-2 text-[11px] sm:mt-2.5">
                  <Stat label="Länge" value={`${fmtNum(course.length, 1)} km`} />
                  <Stat label="Höhenmeter" value={`${fmtNum(course.gain)} m`} />
                  <Stat label="Höchster Punkt" short="Max. Höhe" value={`${fmtNum(stats.high)} m`} />
                  <Stat label="Hm pro km" value={fmtNum(course.gain / course.length, course.gain / course.length < 10 ? 1 : 0)} />
                </dl>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-end justify-between gap-2 sm:absolute sm:top-20 sm:right-5 sm:flex-col sm:items-end sm:justify-start">
                <div className="pointer-events-auto glass-strong flex gap-1 rounded-2xl p-1 sm:flex-col sm:gap-1.5 sm:p-1.5">
                  <IconButton
                    icon={playing ? Pause : Play}
                    label={playing ? 'Fahrt anhalten (Leertaste)' : 'Fahrt starten (Leertaste)'}
                    size="sm"
                    onClick={() => setPlaying((p) => !p)}
                    active={playing}
                    aria-pressed={playing}
                  />
                  <IconButton icon={Video} label="Kamera folgt (F)" size="sm" onClick={() => setFollow((f) => !f)} active={follow} aria-pressed={follow} />
                  <IconButton
                    icon={Rotate3d}
                    label="Automatisch drehen"
                    size="sm"
                    onClick={() => setSpin((s) => !s)}
                    active={spin && !follow}
                    aria-pressed={spin}
                    disabled={!motion}
                  />
                  <IconButton
                    icon={RotateCcw}
                    label="Ansicht zurücksetzen (R)"
                    size="sm"
                    onClick={() => {
                      setFollow(false);
                      setResetKey((k) => k + 1);
                    }}
                  />
                </div>
                <div className="flex items-end gap-2 sm:flex-col">
                  <div className="glass-strong grid h-11 w-11 shrink-0 place-items-center rounded-2xl" title="Norden" aria-hidden>
                    <div
                      ref={(el) => {
                        compass.current[0] = el;
                      }}
                      className="relative h-7 w-7"
                    >
                      <span className="absolute top-0 left-1/2 -translate-x-1/2 text-[9px] leading-none font-extrabold text-white">N</span>
                      <span className="absolute top-[11px] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[4px] border-b-[9px] border-x-transparent border-b-[#f43f5e]" />
                    </div>
                  </div>
                  {/* phones and short screens: a compact native picker */}
                  <div className="pointer-events-auto glass-strong relative flex h-11 items-center gap-2 rounded-2xl pr-2.5 pl-3 focus-within:ring-2 focus-within:ring-white/40 tall:hidden">
                    <span className="text-[10.5px] font-bold tracking-wide text-ink-400 uppercase">Überhöhung</span>
                    <span className="text-[14px] font-bold text-white tabular">{fmtExag(exag)}</span>
                    <ChevronDown size={14} className="text-ink-300" />
                    <select aria-label="Überhöhung" value={exag} onChange={(e) => setExag(Number(e.target.value))} className="absolute inset-0 cursor-pointer opacity-0">
                      {EXAGS.map((x) => (
                        <option key={x} value={x}>
                          {fmtExag(x)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="pointer-events-auto glass-strong hidden rounded-2xl p-2 tall:block">
                    <div className="mb-1.5 px-0.5 text-[10.5px] font-bold tracking-wide text-ink-400 uppercase">Überhöhung</div>
                    <div className="flex flex-col gap-1" role="radiogroup" aria-label="Überhöhung">
                      {EXAGS.map((x) => (
                        <button
                          key={x}
                          type="button"
                          role="radio"
                          aria-checked={exag === x}
                          onClick={() => setExag(x)}
                          className={cx(
                            'h-7 rounded-lg px-2 text-[12px] font-bold tabular transition-colors',
                            exag === x ? 'bg-white text-ink-900' : 'text-ink-300 hover:bg-white/[0.08] hover:text-white',
                          )}
                        >
                          {fmtExag(x)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pointer-events-auto glass-strong rounded-2xl p-3 sm:p-4">
                <Profile course={course} slope={slope!} bus={bus} highKm={stats.highKm} />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const fmtExag = (x: number) => `${fmtNum(x, x % 1 ? 1 : 0)}×`;

function Stat({ label, short, value }: { label: string; short?: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-ink-400">
        {short ? (
          <>
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          label
        )}
      </dt>
      <dd className="truncate text-[13px] font-bold text-white tabular">{value}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Elevation profile – coloured by gradient, scrubs the rider
// ---------------------------------------------------------------------------

function Profile({ course, slope, bus, highKm }: { course: CourseDetail; slope: Float32Array; bus: Bus; highKm: number }) {
  const length = course.length;
  const { dist, ele } = course;
  const minE = Math.min(...ele);
  const maxE = Math.max(...ele);
  const pad = Math.max(15, (maxE - minE) * 0.12);
  const lo = minE - pad;
  const hi = maxE + pad * 0.5;
  const yPct = (e: number) => 100 - ((e - lo) / (hi - lo)) * 100;

  const samples = useMemo(() => {
    const n = 360;
    return Array.from({ length: n + 1 }, (_, k) => {
      const km = (k / n) * length;
      const [i, t] = locate(dist, km);
      const e = ele[i] + (ele[Math.min(ele.length - 1, i + 1)] - ele[i]) * t;
      return { km, e, s: slope[i] };
    });
  }, [dist, ele, slope, length]);

  const line = samples.map((p, k) => `${k ? 'L' : 'M'}${((p.km / length) * 1000).toFixed(1)} ${yPct(p.e).toFixed(2)}`).join('');
  const area = `${line}L1000 100L0 100Z`;
  const gradId = useMemo(() => `slope-${Math.random().toString(36).slice(2, 8)}`, []);
  const stops = useMemo(() => {
    const out: { o: number; c: string }[] = [];
    let prev = -1;
    samples.forEach((p) => {
      const idx = slopeIndex(p.s);
      if (idx !== prev) {
        const o = p.km / length;
        if (out.length) out.push({ o, c: out[out.length - 1].c });
        out.push({ o, c: SLOPES[idx].color });
        prev = idx;
      }
    });
    return out;
  }, [samples, length]);

  const box = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const kmText = useRef<HTMLSpanElement>(null);
  const eleText = useRef<HTMLSpanElement>(null);
  const slopeText = useRef<HTMLSpanElement>(null);
  const slopeSwatch = useRef<HTMLSpanElement>(null);
  const hover = useRef<HTMLDivElement>(null);
  const hoverText = useRef<HTMLSpanElement>(null);
  const lastKm = useRef(-1);

  const at = useCallback(
    (km: number) => {
      const [i, t] = locate(dist, km);
      return { e: ele[i] + (ele[Math.min(ele.length - 1, i + 1)] - ele[i]) * t, s: slope[i] };
    },
    [dist, ele, slope],
  );

  useEffect(() => {
    const listener = (km: number) => {
      const x = (km / length) * 100;
      const { e, s } = at(km);
      if (marker.current) marker.current.style.left = `${x}%`;
      if (dot.current) dot.current.style.top = `${yPct(e)}%`;
      const rounded = Math.round(km * 10) / 10;
      if (rounded !== lastKm.current) {
        lastKm.current = rounded;
        if (kmText.current) kmText.current.textContent = `${fmtNum(km, 1)} km`;
        if (eleText.current) eleText.current.textContent = `${fmtNum(e)} m`;
        if (slopeText.current) {
          const pct = Math.round(s * 1000) / 10;
          slopeText.current.textContent = `${pct > 0 ? '+' : pct < 0 ? '−' : '±'}${fmtNum(Math.abs(pct), 1)} %`;
        }
        if (slopeSwatch.current) slopeSwatch.current.style.background = SLOPES[slopeIndex(s)].color;
        box.current?.setAttribute('aria-valuenow', String(Math.round(km)));
        box.current?.setAttribute('aria-valuetext', `Kilometer ${fmtNum(km, 1)}, ${fmtNum(e)} Meter, Steigung ${fmtNum(s * 100, 1)} Prozent`);
      }
    };
    bus.listeners.add(listener);
    listener(bus.km);
    return () => {
      bus.listeners.delete(listener);
    };
  }, [bus, at, length, lo, hi]); // yPct derives from lo/hi

  const kmFromEvent = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * length;
  };
  const showHover = (km: number | null) => {
    if (!hover.current) return;
    if (km == null) {
      hover.current.style.opacity = '0';
      return;
    }
    const { e } = at(km);
    hover.current.style.opacity = '1';
    hover.current.style.left = `${(km / length) * 100}%`;
    if (hoverText.current) hoverText.current.textContent = `${fmtNum(km, 1)} km · ${fmtNum(e)} m`;
  };

  const ticks = useMemo(() => {
    const step = length > 120 ? 40 : length > 60 ? 20 : length > 25 ? 10 : 5;
    const out: number[] = [];
    for (let k = step; k < length - step * 0.4; k += step) out.push(k);
    return out;
  }, [length]);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <div className="flex items-center gap-3 text-[13px] tabular">
          <span className="inline-flex items-center gap-1.5 font-bold text-white">
            <Crosshair size={14} className="text-ink-300" />
            <span ref={kmText}>0 km</span>
          </span>
          <span className="text-ink-200" ref={eleText}>
            –
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-200">
            <span ref={slopeSwatch} className="h-2.5 w-2.5 rounded-[3px]" />
            <span ref={slopeText}>–</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-300" aria-label="Legende Steigung">
          {SLOPES.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <div className="flex w-12 shrink-0 flex-col justify-between py-0.5 text-right text-[10.5px] whitespace-nowrap text-ink-500 tabular">
          <span>{fmtNum(maxE)} m</span>
          <span>{fmtNum(minE)} m</span>
        </div>
        <div
          ref={box}
          role="slider"
          tabIndex={0}
          aria-label="Position auf der Strecke"
          aria-valuemin={0}
          aria-valuemax={Math.round(length)}
          aria-valuenow={0}
          className="relative h-16 min-w-0 flex-1 cursor-ew-resize touch-none rounded-lg outline-none select-none focus-visible:ring-2 focus-visible:ring-white/50 sm:h-20"
          onPointerDown={(e) => {
            box.current?.setPointerCapture(e.pointerId);
            bus.scrubbing = true;
            bus.km = kmFromEvent(e);
          }}
          onPointerMove={(e) => {
            const km = kmFromEvent(e);
            if (bus.scrubbing) bus.km = km;
            showHover(e.pointerType === 'mouse' ? km : null);
          }}
          onPointerUp={() => (bus.scrubbing = false)}
          onPointerCancel={() => (bus.scrubbing = false)}
          onPointerLeave={() => showHover(null)}
          onKeyDown={(e) => {
            const d =
              e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'PageUp' ? 10 : e.key === 'PageDown' ? -10 : 0;
            if (d) bus.km = clamp(bus.km + d, 0, length);
            else if (e.key === 'Home') bus.km = 0;
            else if (e.key === 'End') bus.km = length;
            else return;
            e.preventDefault();
          }}
        >
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <linearGradient id={gradId} x1="0" x2="1" y1="0" y2="0">
                {stops.map((s, i) => (
                  <stop key={i} offset={s.o} stopColor={s.c} />
                ))}
              </linearGradient>
            </defs>
            {ticks.map((k) => (
              <line key={k} x1={(k / length) * 1000} x2={(k / length) * 1000} y1={0} y2={100} stroke="rgb(255 255 255 / 0.06)" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={area} fill={`url(#${gradId})`} fillOpacity={0.28} />
            <path d={line} fill="none" stroke={`url(#${gradId})`} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            <line
              x1={(highKm / length) * 1000}
              x2={(highKm / length) * 1000}
              y1={yPct(maxE)}
              y2={100}
              stroke="rgb(255 255 255 / 0.25)"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div ref={hover} className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/35 opacity-0 transition-opacity" style={{ left: 0 }}>
            <span
              ref={hoverText}
              className="absolute -top-7 left-1/2 -translate-x-1/2 rounded-md border border-white/10 bg-ink-900/95 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-ink-100 tabular"
            />
          </div>
          <div ref={marker} className="pointer-events-none absolute top-0 bottom-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: 0 }}>
            <span ref={dot} className="absolute left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-900 bg-[#b4ff39]" />
          </div>
        </div>
      </div>
      <div className="mt-1 flex gap-2 text-[10.5px] text-ink-500 tabular">
        <span className="w-12 shrink-0" />
        <div className="relative h-4 min-w-0 flex-1">
          <span className="absolute left-0">0 km</span>
          {ticks.map((k) => (
            <span key={k} className="absolute hidden -translate-x-1/2 sm:inline" style={{ left: `${(k / length) * 100}%` }}>
              {k} km
            </span>
          ))}
          <span className="absolute right-0">{fmtNum(length)} km</span>
        </div>
      </div>
    </div>
  );
}
