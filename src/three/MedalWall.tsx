import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { SceneCanvas, useMotionEnabled, useQuality } from './SceneCanvas';
import { glowTexture } from './glow';

// ---------------------------------------------------------------------------
//  Medal wall: finisher medals hanging on ribbons from brass rails. Faces are
//  painted on canvases – albedo plus one packed texture (R height for the
//  relief, G roughness, B metalness) – so no fonts or images are fetched.
//  Click a medal to turn it around and read the engraving on its back.
// ---------------------------------------------------------------------------

export type MedalMetal = 'bronze' | 'silber' | 'gold' | 'schwarz' | 'titan' | 'ghost';

export interface MedalSpec {
  id: string;
  metal: MedalMetal;
  /** ribbon and enamel colour */
  color: string;
  /** big number in the middle, e.g. "51,5" */
  big: string;
  /** small line under the number */
  unit: string;
  /** text along the top of the enamel ring */
  ringTop: string;
  /** text along the bottom of the enamel ring */
  ringBottom: string;
  /** optional line at the bottom of the centre, e.g. "AK 2" */
  badge?: string;
  /** lines engraved on the back: title, then details */
  back: string[];
}

const TAU = Math.PI * 2;
const R = 0.3; // medal radius
const T = 0.042; // medal thickness
const L = 0.62; // ribbon length rail → clasp
const S = 0.9; // spacing between medals

const METALS: Record<MedalMetal, { relief: string; field: string; edge: string; engrave: string }> = {
  bronze: { relief: '#e8a878', field: '#a4683f', edge: '#c98b5e', engrave: '#3a1d0b' },
  silber: { relief: '#f3f6fa', field: '#a7b1bf', edge: '#d3d9e2', engrave: '#2f3742' },
  gold: { relief: '#ffd978', field: '#c9982c', edge: '#f0c04c', engrave: '#4a3002' },
  schwarz: { relief: '#f2c552', field: '#1d1f24', edge: '#2b2e35', engrave: '#c99a35' },
  titan: { relief: '#dfe5ee', field: '#5f6879', edge: '#8c96a8', engrave: '#2a303b' },
  ghost: { relief: '#6b7484', field: '#252a33', edge: '#373e4a', engrave: '#14171c' },
};

// packed data colours: R = height, G = roughness, B = metalness
const DATA = {
  field: 'rgb(105,118,255)',
  relief: 'rgb(255,66,255)',
  enamel: 'rgb(72,26,0)',
  engrave: 'rgb(20,175,40)',
};

const FONT = '"Barlow Condensed", "Inter Variable", system-ui, sans-serif';

// ---------------------------------------------------------------------------
//  Canvas painting
// ---------------------------------------------------------------------------
type Mode = 'albedo' | 'data';

/** darker version of a hex colour, for deep enamel */
function shade(hex: string, f: number) {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f));
  return `rgb(${c.join(',')})`;
}

function arcText(ctx: CanvasRenderingContext2D, text: string, c: number, r: number, center: number, top: boolean, spacing: number) {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width + spacing);
  const total = widths.reduce((a, w) => a + w, 0) - spacing;
  let a = top ? center - total / r / 2 : center + total / r / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    const w = widths[i];
    a += ((top ? 1 : -1) * (w - spacing)) / r / 2;
    ctx.save();
    ctx.translate(c + r * Math.cos(a), c + r * Math.sin(a));
    ctx.rotate(top ? a + Math.PI / 2 : a - Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    a += ((top ? 1 : -1) * ((w - spacing) / 2 + spacing)) / r;
  });
}

function ring(ctx: CanvasRenderingContext2D, c: number, r: number, width: number, color: string) {
  ctx.beginPath();
  ctx.arc(c, c, r, 0, TAU);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
}

function brushed(ctx: CanvasRenderingContext2D, c: number, seed: number) {
  // concentric hairlines give the satin field a turned-metal look
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let r = 3; r < c; r += 2.2) {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, TAU);
    ctx.lineWidth = 1;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.02 + rnd() * 0.05})` : `rgba(0,0,0,${0.03 + rnd() * 0.06})`;
    ctx.stroke();
  }
}

function paintFront(ctx: CanvasRenderingContext2D, size: number, spec: MedalSpec, mode: Mode) {
  const m = METALS[spec.metal];
  const h = size / 2;
  const col = (k: 'field' | 'relief' | 'enamel' | 'swim' | 'bike' | 'run') =>
    mode === 'albedo'
      ? { field: m.field, relief: m.relief, enamel: shade(spec.color, 0.72), swim: '#2ee6ff', bike: '#b4ff39', run: '#ff6a3d' }[k]
      : k === 'field' || k === 'relief'
        ? DATA[k]
        : DATA.enamel;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = col('field');
  ctx.fillRect(0, 0, size, size);
  if (mode === 'albedo') brushed(ctx, h, spec.id.length * 7919 + 13);

  // enamel band
  ctx.beginPath();
  ctx.arc(h, h, 0.86 * h, 0, TAU);
  ctx.arc(h, h, 0.6 * h, 0, TAU, true);
  ctx.fillStyle = col('enamel');
  ctx.fill();
  if (mode === 'albedo') {
    // a little depth in the enamel
    const g = ctx.createRadialGradient(h, h * 0.8, h * 0.2, h, h, h);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.beginPath();
    ctx.arc(h, h, 0.86 * h, 0, TAU);
    ctx.arc(h, h, 0.6 * h, 0, TAU, true);
    ctx.fillStyle = g;
    ctx.fill();
  }

  // raised rings
  ring(ctx, h, 0.955 * h, 0.07 * h, col('relief'));
  ring(ctx, h, 0.86 * h, 0.022 * h, col('relief'));
  ring(ctx, h, 0.6 * h, 0.022 * h, col('relief'));

  // ring texts with dots between them
  ctx.fillStyle = col('relief');
  ctx.font = `800 ${Math.round(0.118 * h)}px ${FONT}`;
  arcText(ctx, spec.ringTop.toUpperCase(), h, 0.73 * h, -Math.PI / 2, true, 0.012 * h);
  arcText(ctx, spec.ringBottom.toUpperCase(), h, 0.73 * h, Math.PI / 2, false, 0.012 * h);
  for (const a of [0, Math.PI]) {
    ctx.beginPath();
    ctx.arc(h + 0.73 * h * Math.cos(a), h + 0.73 * h * Math.sin(a), 0.028 * h, 0, TAU);
    ctx.fill();
  }

  // swim · bike · run enamel dots
  (['swim', 'bike', 'run'] as const).forEach((k, i) => {
    const x = h + (i - 1) * 0.14 * h;
    const y = h - 0.36 * h;
    ctx.beginPath();
    ctx.arc(x, y, 0.05 * h, 0, TAU);
    ctx.fillStyle = col(k);
    ctx.fill();
    ctx.lineWidth = 0.016 * h;
    ctx.strokeStyle = col('relief');
    ctx.stroke();
  });

  // big number + unit
  ctx.fillStyle = col('relief');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 800 ${Math.round(0.44 * h)}px ${FONT}`;
  ctx.fillText(spec.big, h, h + 0.15 * h, 0.98 * h);
  ctx.font = `700 ${Math.round(0.1 * h)}px ${FONT}`;
  ctx.fillText(spec.unit.toUpperCase().split('').join(String.fromCharCode(8202)), h, h + 0.3 * h, 0.9 * h);
  if (spec.badge) {
    ctx.font = `800 ${Math.round(0.092 * h)}px ${FONT}`;
    const w = ctx.measureText(spec.badge.toUpperCase()).width;
    ctx.fillText(spec.badge.toUpperCase(), h, h + 0.47 * h);
    star(ctx, h - w / 2 - 0.07 * h, h + 0.44 * h, 0.04 * h);
    star(ctx, h + w / 2 + 0.07 * h, h + 0.44 * h, 0.04 * h);
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= max || !cur) cur = next;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = `${kept[lines - 1]} …`;
    return kept;
  }
  return out;
}

function paintBack(ctx: CanvasRenderingContext2D, size: number, spec: MedalSpec, mode: Mode) {
  const m = METALS[spec.metal];
  const h = size / 2;
  const field = mode === 'albedo' ? m.field : DATA.field;
  const relief = mode === 'albedo' ? m.relief : DATA.relief;
  const engrave = mode === 'albedo' ? m.engrave : DATA.engrave;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, size, size);
  if (mode === 'albedo') brushed(ctx, h, spec.id.length * 104729 + 7);
  ring(ctx, h, 0.955 * h, 0.07 * h, relief);
  ring(ctx, h, 0.82 * h, 0.012 * h, engrave);

  const [title = '', ...rest] = spec.back;
  ctx.fillStyle = engrave;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(0.13 * h)}px ${FONT}`;
  const tl = wrap(ctx, title.toUpperCase(), 1.25 * h, 2);
  const lines: { text: string; font: string; gap: number }[] = [
    ...tl.map((t) => ({ text: t, font: `700 ${Math.round(0.13 * h)}px ${FONT}`, gap: 0.15 * h })),
    ...rest.map((t, i) => ({
      text: t,
      font: i === 1 ? `italic 800 ${Math.round(0.21 * h)}px ${FONT}` : `600 ${Math.round(0.095 * h)}px ${FONT}`,
      gap: i === 1 ? 0.25 * h : 0.13 * h,
    })),
  ];
  const height = lines.reduce((a, l) => a + l.gap, 0);
  let y = h - height / 2 + lines[0].gap / 2;
  lines.forEach((l, i) => {
    ctx.font = l.font;
    ctx.fillText(l.text, h, y, 1.3 * h);
    if (i < lines.length - 1) y += (l.gap + lines[i + 1].gap) / 2;
  });
}

interface FaceTextures {
  map: THREE.CanvasTexture;
  data: THREE.CanvasTexture;
  redraw: () => void;
  dispose: () => void;
}

function faceTextures(spec: MedalSpec, size: number, paint: typeof paintFront): FaceTextures {
  const a = document.createElement('canvas');
  const d = document.createElement('canvas');
  const tmp = document.createElement('canvas');
  a.width = a.height = d.width = d.height = tmp.width = tmp.height = size;
  const map = new THREE.CanvasTexture(a);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const data = new THREE.CanvasTexture(d);
  data.colorSpace = THREE.NoColorSpace;
  const redraw = () => {
    const ac = a.getContext('2d');
    const tc = tmp.getContext('2d');
    const dc = d.getContext('2d');
    if (!ac || !tc || !dc) return;
    paint(ac, size, spec, 'albedo');
    paint(tc, size, spec, 'data');
    // soften the height edges so the relief gets bevelled normals
    dc.clearRect(0, 0, size, size);
    dc.filter = `blur(${Math.max(1, size / 340)}px)`;
    dc.drawImage(tmp, 0, 0);
    dc.filter = 'none';
    map.needsUpdate = true;
    data.needsUpdate = true;
  };
  redraw();
  return {
    map,
    data,
    redraw,
    dispose: () => {
      map.dispose();
      data.dispose();
    },
  };
}

/** Paint once now and again when the display font is ready */
function useFaceTextures(spec: MedalSpec, size: number, paint: typeof paintFront, enabled = true) {
  const key = JSON.stringify(spec);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tex = useMemo(() => (enabled ? faceTextures(spec, size, paint) : null), [key, size, paint, enabled]);
  useEffect(() => {
    if (!tex) return;
    let alive = true;
    document.fonts?.load(`800 40px "Barlow Condensed"`).then(
      () => alive && tex.redraw(),
      () => {},
    );
    return () => {
      alive = false;
      tex.dispose();
    };
  }, [tex]);
  return tex;
}

// ---------------------------------------------------------------------------
//  Shared geometry & materials
// ---------------------------------------------------------------------------
const GEO = {
  disc: new THREE.CylinderGeometry(R, R, T, 72, 1).rotateX(Math.PI / 2),
  rim: new THREE.TorusGeometry(R * 0.985, T * 0.62, 14, 96),
  face: new THREE.CircleGeometry(R * 0.985, 72),
  hit: new THREE.CircleGeometry(R * 1.2, 24),
  clasp: new THREE.TorusGeometry(0.036, 0.009, 10, 28).rotateY(Math.PI / 2),
  strip: new THREE.PlaneGeometry(1, 1),
  rail: new THREE.CylinderGeometry(0.02, 0.02, 1, 20).rotateZ(Math.PI / 2),
  cap: new THREE.SphereGeometry(0.032, 18, 12),
  bracket: new THREE.BoxGeometry(0.035, 0.035, 0.3),
};

const ribbonCache = new Map<string, THREE.MeshStandardMaterial>();
function ribbonMaterial(color: string) {
  const hit = ribbonCache.get(color);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 64, 8);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, 0, 4, 8);
  g.fillRect(60, 0, 4, 8);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(9, 0, 3, 8);
  g.fillRect(52, 0, 3, 8);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(29, 0, 6, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
  ribbonCache.set(color, mat);
  return mat;
}

const edgeCache = new Map<MedalMetal, THREE.MeshStandardMaterial>();
function edgeMaterial(metal: MedalMetal) {
  let mat = edgeCache.get(metal);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color: METALS[metal].edge, metalness: metal === 'ghost' ? 0.4 : 1, roughness: metal === 'ghost' ? 0.6 : 0.28 });
    edgeCache.set(metal, mat);
  }
  return mat;
}

const railMat = new THREE.MeshStandardMaterial({ color: '#c9a66b', metalness: 1, roughness: 0.32 });
const bracketMat = new THREE.MeshStandardMaterial({ color: '#1b2029', metalness: 0.6, roughness: 0.5 });
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
const noRaycast = () => null;

// ---------------------------------------------------------------------------
//  One medal on its ribbon
// ---------------------------------------------------------------------------
interface MedalProps {
  spec: MedalSpec;
  index: number;
  position: [number, number, number];
  hovered: boolean;
  selected: boolean;
  motion: boolean;
  texSize: number;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

function Medal({ spec, index, position, hovered, selected, motion, texSize, onHover, onSelect }: MedalProps) {
  const swing = useRef<THREE.Group>(null);
  const twist = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const front = useFaceTextures(spec, texSize, paintFront);
  // the back is painted on first flip only
  const [backWanted, setBackWanted] = useState(selected);
  useEffect(() => {
    if (selected) setBackWanted(true);
  }, [selected]);
  const back = useFaceTextures(spec, texSize, paintBack, backWanted);

  const frontMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 1,
        metalness: 1,
        bumpScale: 1.6,
        envMapIntensity: 1.15,
      }),
    [],
  );
  const backMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 1, bumpScale: 1.6, envMapIntensity: 1.15 }), []);
  useEffect(() => {
    for (const [mat, tex] of [
      [frontMat, front],
      [backMat, back],
    ] as const) {
      mat.map = tex?.map ?? null;
      mat.bumpMap = tex?.data ?? null;
      mat.roughnessMap = tex?.data ?? null;
      mat.metalnessMap = tex?.data ?? null;
      if (!tex) {
        mat.color.set(METALS[spec.metal].field);
        mat.roughness = 0.45;
      } else {
        mat.color.set('#ffffff');
        mat.roughness = 1;
      }
      mat.needsUpdate = true;
    }
  }, [front, back, frontMat, backMat, spec.metal]);
  useEffect(
    () => () => {
      frontMat.dispose();
      backMat.dispose();
    },
    [frontMat, backMat],
  );

  const ribbon = ribbonMaterial(spec.color);
  const edge = edgeMaterial(spec.metal);
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTexture('rgba(255,255,255,1)'),
        color: spec.color,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [spec.color],
  );
  useEffect(() => () => glowMat.dispose(), [glowMat]);

  // ribbon strips: from the rail down to the clasp, a narrow V
  const strips = useMemo(() => {
    const top = 0.15;
    const bottom = 0.022;
    const y1 = -L + 0.03;
    return [-1, 1].map((side) => {
      const x0 = side * top;
      const x1 = side * bottom;
      const len = Math.hypot(x1 - x0, y1);
      const angle = Math.atan2(x0 - x1, -y1);
      return { pos: [(x0 + x1) / 2, y1 / 2, side * 0.004] as [number, number, number], len, angle };
    });
  }, []);

  const phase = index * 1.7 + 0.4;
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const focus = hovered || selected;
    if (swing.current) {
      const target = motion && !focus ? Math.sin(t * 0.85 + phase) * 0.035 : 0;
      swing.current.rotation.z = THREE.MathUtils.damp(swing.current.rotation.z, target, 4, dt);
    }
    if (twist.current) {
      const idle = motion ? Math.sin(t * 0.33 + phase) * 0.42 : index % 2 ? -0.22 : 0.22;
      const target = selected ? Math.PI : hovered ? 0 : idle;
      twist.current.rotation.y = THREE.MathUtils.damp(twist.current.rotation.y, target, selected || hovered ? 5 : 2, dt);
    }
    if (body.current) {
      const s = THREE.MathUtils.damp(body.current.scale.x, focus ? 1.08 : 1, 8, dt);
      body.current.scale.setScalar(s);
      body.current.position.z = THREE.MathUtils.damp(body.current.position.z, focus ? 0.08 : 0, 6, dt);
    }
    if (glow.current) {
      const m = glow.current.material as THREE.MeshBasicMaterial;
      m.opacity = THREE.MathUtils.damp(m.opacity, selected ? 0.5 : hovered ? 0.36 : 0.2, 6, dt);
    }
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(spec.id);
  };
  const out = () => onHover(null);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 8) return; // the end of a drag along the rail
    onSelect(spec.id);
  };

  return (
    <group position={position}>
      <mesh ref={glow} geometry={GEO.strip} material={glowMat} position={[0, -L - R * 0.8, -0.3]} scale={[1.5, 1.7, 1]} raycast={noRaycast} />
      <group ref={swing}>
        {strips.map((s, i) => (
          <mesh key={i} geometry={GEO.strip} material={ribbon} position={s.pos} rotation={[0, 0, s.angle]} scale={[0.085, s.len, 1]} raycast={noRaycast} />
        ))}
        <group ref={twist} position={[0, -L, 0]}>
          <group ref={body}>
            <mesh geometry={GEO.clasp} material={edge} raycast={noRaycast} />
            <group position={[0, -R - 0.03, 0]}>
              <mesh geometry={GEO.disc} material={edge} raycast={noRaycast} />
              <mesh geometry={GEO.rim} material={edge} raycast={noRaycast} />
              <mesh geometry={GEO.face} material={frontMat} position={[0, 0, T / 2 + 0.0015]} raycast={noRaycast} />
              <mesh geometry={GEO.face} material={backMat} position={[0, 0, -T / 2 - 0.0015]} rotation={[0, Math.PI, 0]} raycast={noRaycast} />
              <mesh geometry={GEO.hit} material={hitMat} position={[0, 0.06, 0.03]} onPointerOver={over} onPointerOut={out} onClick={click} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
//  Layout, rail & camera – one rail; when it is longer than the view it can
//  be dragged, swiped or scrolled sideways (vertical page scroll stays free)
// ---------------------------------------------------------------------------
const MAX_MEDALS = 24;

/** How many medals fit side by side for a canvas aspect ratio */
export function visibleMedals(aspect: number) {
  return Math.max(2, Math.min(7, Math.round(aspect * 2.3)));
}

export interface WallInsets {
  /** px covered by overlays at the top and bottom of the canvas */
  top: number;
  bottom: number;
}

function Rail({ width }: { width: number }) {
  return (
    <group>
      <mesh geometry={GEO.rail} material={railMat} scale={[width, 1, 1]} />
      {[-1, 1].map((side) => (
        <group key={side} position={[(side * width) / 2, 0, 0]}>
          <mesh geometry={GEO.cap} material={railMat} />
          <mesh geometry={GEO.bracket} material={bracketMat} position={[0, 0, -0.15]} />
        </group>
      ))}
    </group>
  );
}

const TOP = 0.1;
const BOTTOM = -(L + 2 * R + 0.08);

function Rig({
  count,
  focusX,
  insets,
  motion,
  onPannable,
}: {
  count: number;
  focusX: number | null;
  insets: WallInsets;
  motion: boolean;
  onPannable?: (pannable: boolean) => void;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const el = useThree((s) => s.gl.domElement);
  const aspect = size.width / Math.max(1, size.height);
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const topF = Math.min(0.4, insets.top / Math.max(1, size.height));
  const botF = Math.min(0.3, insets.bottom / Math.max(1, size.height));
  const visible = Math.min(count, visibleMedals(aspect));
  const contentH = TOP - BOTTOM;
  const dist = Math.max((visible * S) / 2 / (half * aspect) + 0.15, (contentH / 2 + 0.15) / (half * Math.max(0.3, 1 - topF - botF)));
  const viewH = 2 * dist * half;
  const viewW = viewH * aspect;
  // centre the content in the band between the overlays
  const camY = (TOP + BOTTOM) / 2 - ((botF - topF) * viewH) / 2;
  const railW = count * S;
  const maxPan = Math.max(0, (railW + 0.7 - viewW) / 2);
  const pannable = maxPan > 0.05;
  useEffect(() => onPannable?.(pannable), [pannable, onPannable]);

  const pan = useRef({ x: maxPan, v: 0, target: null as number | null, dragging: false, init: false });
  // start at the newest medals (right end) and keep inside the range when it changes
  useEffect(() => {
    const p = pan.current;
    if (!p.init || p.x > maxPan) p.x = maxPan;
    p.init = true;
  }, [maxPan]);
  useEffect(() => {
    if (focusX != null) pan.current.target = Math.max(-maxPan, Math.min(maxPan, focusX));
  }, [focusX, maxPan]);

  useEffect(() => {
    el.style.touchAction = 'pan-y';
    let id = -1;
    let lastX = 0;
    let lastT = 0;
    const wpp = () => viewW / Math.max(1, size.width);
    const down = (e: PointerEvent) => {
      if (maxPan <= 0) return;
      id = e.pointerId;
      lastX = e.clientX;
      lastT = performance.now();
      Object.assign(pan.current, { dragging: true, v: 0, target: null });
    };
    const move = (e: PointerEvent) => {
      const p = pan.current;
      if (!p.dragging || e.pointerId !== id) return;
      const dx = e.clientX - lastX;
      const now = performance.now();
      const over = p.x > maxPan || p.x < -maxPan ? 0.35 : 1; // rubber band
      p.x -= dx * wpp() * over;
      p.v = (-dx * wpp()) / Math.max(0.008, (now - lastT) / 1000);
      lastX = e.clientX;
      lastT = now;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      pan.current.dragging = false;
      if (performance.now() - lastT > 80) pan.current.v = 0;
      id = -1;
    };
    const wheel = (e: WheelEvent) => {
      if (maxPan <= 0 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      const p = pan.current;
      p.target = null;
      p.v = 0;
      p.x = Math.max(-maxPan - 0.2, Math.min(maxPan + 0.2, p.x + e.deltaX * wpp()));
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [el, maxPan, viewW, size.width]);

  useFrame((state, dt) => {
    const p = pan.current;
    if (!p.dragging) {
      if (p.target != null) {
        p.x = THREE.MathUtils.damp(p.x, p.target, 5, dt);
        if (Math.abs(p.x - p.target) < 0.002) p.target = null;
      } else if (Math.abs(p.v) > 0.01) {
        p.x += p.v * dt;
        p.v *= Math.pow(0.02, dt);
      }
      if (p.x > maxPan) p.x = THREE.MathUtils.damp(p.x, maxPan, 9, dt);
      if (p.x < -maxPan) p.x = THREE.MathUtils.damp(p.x, -maxPan, 9, dt);
    }
    const px = motion ? state.pointer.x * 0.16 : 0;
    const py = motion ? state.pointer.y * 0.08 : 0;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, p.x + px, 6, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, camY + py, 4, dt);
    camera.position.z = dist;
    camera.lookAt(camera.position.x - px * 0.6, camY, 0);
  });
  return null;
}

function Wall({
  medals,
  selected,
  insets,
  onSelect,
  onHover,
  onPannable,
}: {
  medals: MedalSpec[];
  selected: string | null;
  insets: WallInsets;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  onPannable?: (pannable: boolean) => void;
}) {
  const motion = useMotionEnabled();
  const quality = useQuality();
  // the newest medals; a selected older one is added at the left end
  let list = medals.slice(-MAX_MEDALS);
  if (selected && !list.some((m) => m.id === selected)) {
    const sel = medals.find((m) => m.id === selected);
    if (sel) list = [sel, ...list.slice(1)];
  }
  const [hover, setHover] = useState<string | null>(null);
  const texSize = quality.low ? 256 : quality.high ? 512 : 384;
  const xs = list.map((_, i) => (i - (list.length - 1) / 2) * S);
  const selIndex = list.findIndex((m) => m.id === selected);

  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hover]);
  const hoverCb = (id: string | null) => {
    setHover(id);
    onHover?.(id);
  };

  return (
    <>
      <color attach="background" args={['#070a10']} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[1.5, 3, 4]} intensity={1.6} />
      <directionalLight position={[-3, 1, 2]} intensity={0.5} color="#9cc7ff" />
      <Environment resolution={quality.low ? 64 : 256} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 3, 3]} rotation-x={-Math.PI / 4} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#d8ecff" position={[-4, 0.5, 1]} rotation-y={Math.PI / 2} scale={[5, 1.4, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffe6d6" position={[4, 0.5, 1]} rotation-y={-Math.PI / 2} scale={[5, 1.4, 1]} />
        <Lightformer form="ring" intensity={1.5} color="#fff4de" position={[0, 1, 5]} scale={2.4} />
        <Lightformer form="rect" intensity={0.35} position={[0, -3, 2]} rotation-x={Math.PI / 2} scale={[6, 1, 1]} />
      </Environment>

      {/* back wall */}
      <mesh position={[0, -0.6, -0.34]} raycast={noRaycast}>
        <planeGeometry args={[80, 20]} />
        <meshStandardMaterial color="#0c111a" roughness={0.92} metalness={0} />
      </mesh>

      <Rail width={list.length * S + 0.3} />
      {list.map((spec, i) => (
        <Medal
          key={spec.id}
          spec={spec}
          index={i}
          position={[xs[i], 0, 0]}
          hovered={hover === spec.id}
          selected={selected === spec.id}
          motion={motion}
          texSize={texSize}
          onHover={hoverCb}
          onSelect={onSelect}
        />
      ))}
      <Rig count={list.length} focusX={selIndex >= 0 ? xs[selIndex] : null} insets={insets} motion={motion} onPannable={onPannable} />
    </>
  );
}

export function MedalWall({
  medals,
  selected,
  onSelect,
  onHover,
  onPannable,
  insets = { top: 0, bottom: 0 },
  className,
  fallback,
}: {
  medals: MedalSpec[];
  selected: string | null;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  /** reports whether the rail is longer than the view */
  onPannable?: (pannable: boolean) => void;
  insets?: WallInsets;
  className?: string;
  fallback?: ReactNode;
}) {
  return (
    <SceneCanvas className={className} camera={{ position: [0, -0.6, 6], fov: 30, near: 0.1, far: 80 }} fallback={fallback}>
      <Wall medals={medals} selected={selected} insets={insets} onSelect={onSelect} onHover={onHover} onPannable={onPannable} />
    </SceneCanvas>
  );
}
