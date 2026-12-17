import { useEffect, useImperativeHandle, useMemo, useRef, type ReactNode, type Ref } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import type { BikeLook } from '@/types';
import { SceneCanvas, useMotionEnabled, useQuality } from './SceneCanvas';
import { TRI, glowTexture } from './glow';

// ---------------------------------------------------------------------------
//  TriBike – a procedural time-trial bike on a glowing turntable.
//  Everything is built from primitives (tubes, lathes, extrusions): no model
//  files, no downloads. Colours come from the user's BikeLook and are updated
//  in place, so changing a colour never rebuilds geometry.
//
//  Coordinates: x forward, y up, z to the drive side. Metres.
// ---------------------------------------------------------------------------

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

const REAR = V(-0.5, 0.34);
const FRONT = V(0.5, 0.34);
const BB = V(-0.08, 0.27);
const WHEEL_R = 0.333;

/** Tube along points. `flat` < 1 squashes the section sideways (aero profile) – z of the path is kept. */
function tube(points: THREE.Vector3[], radius: number, flat = 1, segments = 40, radial = 14, closed = false): THREE.BufferGeometry {
  const pts = flat === 1 ? points : points.map((p) => V(p.x, p.y, p.z / flat));
  const curve = pts.length === 2 && !closed ? new THREE.LineCurve3(pts[0], pts[1]) : new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const g = new THREE.TubeGeometry(curve, segments, radius, radial, closed);
  if (flat !== 1) g.scale(1, 1, flat);
  return g;
}

/** Surface of revolution around the z axis (the wheel axle) from a (radius, z) profile */
function lathe(profile: [number, number][], segments = 96): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segments,
  );
  g.rotateX(Math.PI / 2);
  return g;
}

/** Twill weave for carbon parts – light grey so the material colour shows through */
let carbonTex: THREE.Texture | null = null;
function carbonTexture(): THREE.Texture {
  if (carbonTex) return carbonTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b9bdc4';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const horizontal = (x + y) % 2 === 0;
      const grd = horizontal ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8);
      grd.addColorStop(0, '#9da1a8');
      grd.addColorStop(0.5, '#f2f4f7');
      grd.addColorStop(1, '#9da1a8');
      g.fillStyle = grd;
      g.fillRect(x * 8 + 0.5, y * 8 + 0.5, 7, 7);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  carbonTex = t;
  return t;
}

interface Materials {
  frame: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshStandardMaterial;
  rim: THREE.MeshPhysicalMaterial;
  tape: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
}

function useMaterials(look: BikeLook): Materials {
  const m = useMemo<Materials>(
    () => ({
      frame: new THREE.MeshPhysicalMaterial({ metalness: 0.35, roughness: 0.33, clearcoat: 1, clearcoatRoughness: 0.08 }),
      accent: new THREE.MeshStandardMaterial({ roughness: 0.35, emissiveIntensity: 0.65 }),
      rim: new THREE.MeshPhysicalMaterial({ map: carbonTexture(), metalness: 0.25, roughness: 0.36, clearcoat: 0.9, clearcoatRoughness: 0.18 }),
      tape: new THREE.MeshStandardMaterial({ roughness: 0.78 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#0d0f13', roughness: 0.93 }),
      metal: new THREE.MeshStandardMaterial({ color: '#a7aeb9', metalness: 0.95, roughness: 0.24 }),
      dark: new THREE.MeshStandardMaterial({ color: '#25282f', metalness: 0.75, roughness: 0.38 }),
      black: new THREE.MeshStandardMaterial({ color: '#0b0c0f', metalness: 0.2, roughness: 0.5 }),
    }),
    [],
  );
  useEffect(() => {
    m.frame.color.set(look.frame);
    m.accent.color.set(look.accent);
    m.accent.emissive.set(look.accent);
    m.rim.color.set(look.rim);
    m.tape.color.set(look.tape);
  }, [m, look.frame, look.accent, look.rim, look.tape]);
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  return m;
}

/** Geometry built once; disposed with the scene */
function useGeometry<T extends Record<string, THREE.BufferGeometry | THREE.BufferGeometry[]>>(build: () => T): T {
  const g = useMemo(build, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => Object.values(g).forEach((x) => (Array.isArray(x) ? x.forEach((y) => y.dispose()) : x.dispose())), [g]);
  return g;
}

// ---------------------------------------------------------------------------
//  Frame, cockpit, saddle
// ---------------------------------------------------------------------------
function Frame({ m }: { m: Materials }) {
  const g = useGeometry(() => {
    const stays = [-1, 1].flatMap((s) => [
      tube([V(-0.15, 0.6, 0.022 * s), V(-0.33, 0.47, 0.05 * s), V(-0.49, 0.35, 0.058 * s)], 0.011, 0.75, 24, 10),
      tube([V(-0.09, 0.27, 0.036 * s), V(-0.3, 0.3, 0.055 * s), V(-0.49, 0.34, 0.058 * s)], 0.012, 0.8, 24, 10),
    ]);
    const fork = [-1, 1].map((s) => tube([V(0.408, 0.63, 0.032 * s), V(0.455, 0.5, 0.05 * s), V(0.503, 0.35, 0.055 * s)], 0.013, 0.55, 24, 10));
    // saddle: a short-nosed tri saddle, extruded from its outline and bevelled
    const outline = new THREE.Shape();
    outline.moveTo(-0.13, 0);
    outline.bezierCurveTo(-0.13, 0.072, -0.05, 0.07, 0.02, 0.045);
    outline.bezierCurveTo(0.08, 0.03, 0.12, 0.032, 0.125, 0.012);
    outline.lineTo(0.125, -0.012);
    outline.bezierCurveTo(0.12, -0.032, 0.08, -0.03, 0.02, -0.045);
    outline.bezierCurveTo(-0.05, -0.07, -0.13, -0.072, -0.13, 0);
    const saddle = new THREE.ExtrudeGeometry(outline, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 4, curveSegments: 24 });
    saddle.rotateX(-Math.PI / 2);
    return {
      top: tube([V(-0.19, 0.785), V(0.1, 0.8), V(0.365, 0.795)], 0.019, 0.55),
      down: tube([V(0.405, 0.655), V(0.16, 0.47), V(-0.065, 0.29)], 0.028, 0.5),
      seat: tube([V(-0.072, 0.3), V(-0.13, 0.55), V(-0.195, 0.785)], 0.022, 0.55),
      head: tube([V(0.41, 0.62), V(0.368, 0.818)], 0.027, 0.62, 8, 16),
      post: tube([V(-0.19, 0.77), V(-0.228, 0.955)], 0.017, 0.55, 8, 12),
      bb: new THREE.CylinderGeometry(0.024, 0.024, 0.09, 24).rotateX(Math.PI / 2),
      crown: tube([V(0.408, 0.632, -0.04), V(0.41, 0.638, 0), V(0.408, 0.632, 0.04)], 0.016, 1, 12, 12),
      stays,
      fork,
      dropout: new THREE.SphereGeometry(0.014, 12, 10),
      saddle,
      stripe: [-1, 1].map((s) => tube([V(0.35, 0.616, 0.0145 * s), V(0.16, 0.476, 0.0145 * s), V(0.0, 0.348, 0.0145 * s)], 0.0032, 1, 24, 6)),
      stripeTop: [-1, 1].map((s) => tube([V(-0.12, 0.79, 0.0108 * s), V(0.1, 0.8, 0.0108 * s), V(0.3, 0.797, 0.0108 * s)], 0.0024, 1, 24, 6)),
    };
  });
  return (
    <group>
      {(['top', 'down', 'seat', 'head', 'crown'] as const).map((k) => (
        <mesh key={k} geometry={g[k]} material={m.frame} castShadow />
      ))}
      {g.stays.map((s, i) => (
        <mesh key={i} geometry={s} material={m.frame} />
      ))}
      {g.fork.map((s, i) => (
        <mesh key={i} geometry={s} material={m.frame} />
      ))}
      {[...g.stripe, ...g.stripeTop].map((s, i) => (
        <mesh key={i} geometry={s} material={m.accent} />
      ))}
      <mesh geometry={g.post} material={m.black} />
      <mesh geometry={g.bb} material={m.dark} position={BB} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g.dropout} material={m.dark} position={[REAR.x + 0.01, REAR.y + 0.005, 0.058 * s]} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g.dropout} material={m.dark} position={[FRONT.x + 0.003, FRONT.y + 0.008, 0.055 * s]} scale={0.8} />
      ))}
      <mesh geometry={g.saddle} material={m.black} position={[-0.215, 0.962, 0]} rotation={[0, 0, 0.03]} />
      <mesh geometry={g.dropout} material={m.accent} position={[-0.335, 0.985, 0]} scale={[0.5, 0.35, 2.4]} />
    </group>
  );
}

function Cockpit({ m }: { m: Materials }) {
  const g = useGeometry(() => {
    const base = tube(
      [
        V(0.565, 0.755, -0.205),
        V(0.51, 0.8, -0.205),
        V(0.445, 0.812, -0.17),
        V(0.43, 0.812, -0.06),
        V(0.43, 0.812, 0.06),
        V(0.445, 0.812, 0.17),
        V(0.51, 0.8, 0.205),
        V(0.565, 0.755, 0.205),
      ],
      0.0125,
      1,
      64,
      12,
    );
    const ext = [-1, 1].map((s) => tube([V(0.38, 0.878, 0.056 * s), V(0.6, 0.884, 0.056 * s), V(0.69, 0.9, 0.054 * s), V(0.73, 0.94, 0.05 * s)], 0.011, 1, 32, 10));
    const extGrip = [-1, 1].map((s) => tube([V(0.66, 0.892, 0.0552 * s), V(0.7, 0.905, 0.0538 * s), V(0.73, 0.942, 0.05 * s)], 0.0119, 1, 16, 10));
    const risers = [-1, 1].map((s) => tube([V(0.4, 0.818, 0.064 * s), V(0.4, 0.872, 0.064 * s)], 0.0095, 1, 4, 10));
    const bottle = new THREE.CapsuleGeometry(0.03, 0.13, 6, 18).rotateZ(Math.PI / 2);
    return {
      stem: tube([V(0.365, 0.81), V(0.44, 0.812)], 0.017, 0.8, 6, 12),
      base,
      ext,
      extGrip,
      risers,
      pad: new THREE.BoxGeometry(0.1, 0.016, 0.066),
      bottle,
      straw: tube([V(0.52, 0.89), V(0.53, 0.94), V(0.55, 0.955)], 0.0035, 1, 12, 6),
    };
  });
  return (
    <group>
      <mesh geometry={g.stem} material={m.frame} />
      <mesh geometry={g.base} material={m.tape} />
      {g.ext.map((s, i) => (
        <mesh key={i} geometry={s} material={m.black} />
      ))}
      {g.extGrip.map((s, i) => (
        <mesh key={i} geometry={s} material={m.tape} />
      ))}
      {g.risers.map((s, i) => (
        <mesh key={i} geometry={s} material={m.dark} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g.pad} material={m.tape} position={[0.405, 0.886, 0.072 * s]} />
      ))}
      <mesh geometry={g.bottle} material={m.accent} position={[0.48, 0.857, 0]} />
      <mesh geometry={g.straw} material={m.black} />
    </group>
  );
}

// ---------------------------------------------------------------------------
//  Wheels
// ---------------------------------------------------------------------------
const RIM_PROFILE: [number, number][] = [
  [0.322, -0.0118],
  [0.31, -0.0132],
  [0.29, -0.0138],
  [0.272, -0.0118],
  [0.262, -0.006],
  [0.259, 0],
  [0.262, 0.006],
  [0.272, 0.0118],
  [0.29, 0.0138],
  [0.31, 0.0132],
  [0.322, 0.0118],
];

/** Disc wheel: a lens, thicker at the hub */
const discHalf = (r: number) => 0.026 - (0.026 - 0.0118) * Math.min(1, r / 0.322) ** 0.8;
const DISC_PROFILE: [number, number][] = [0.002, 0.04, 0.09, 0.15, 0.21, 0.27, 0.322].map((r) => [r, -discHalf(r)] as [number, number]);
const DISC_FULL: [number, number][] = [
  ...DISC_PROFILE,
  ...DISC_PROFILE.slice()
    .reverse()
    .map(([r, z]) => [r, -z] as [number, number]),
];

function Wheel({ m, kind, rear, spin }: { m: Materials; kind: 'disc' | 'trispoke' | 'spokes'; rear?: boolean; spin: { angle: number } }) {
  const ref = useRef<THREE.Group>(null);
  const g = useGeometry(() => {
    const spokes: THREE.BufferGeometry[] = [];
    const n = rear ? 24 : 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const side = i % 2 === 0 ? 1 : -1;
      const hubA = a + (side > 0 ? 0.18 : -0.18);
      spokes.push(tube([V(Math.cos(hubA) * 0.028, Math.sin(hubA) * 0.028, 0.026 * side), V(Math.cos(a) * 0.262, Math.sin(a) * 0.262, 0.004 * side)], 0.0013, 1, 2, 4));
    }
    const blade = new THREE.CylinderGeometry(0.02, 0.03, 0.235, 18, 1);
    blade.scale(1, 1, 0.34);
    return {
      tyre: new THREE.TorusGeometry(WHEEL_R, 0.0125, 12, 120),
      rim: lathe(RIM_PROFILE),
      disc: lathe(DISC_FULL),
      decal: new THREE.RingGeometry(0.283, 0.289, 96),
      discDecal: new THREE.RingGeometry(0.196, 0.204, 96),
      hub: new THREE.CylinderGeometry(0.019, 0.019, rear ? 0.12 : 0.1, 20).rotateX(Math.PI / 2),
      flange: new THREE.CylinderGeometry(0.03, 0.03, 0.004, 24).rotateX(Math.PI / 2),
      spokes,
      blade,
      bladeStripe: new THREE.BoxGeometry(0.006, 0.17, 0.001),
      cassette: Array.from({ length: 9 }, (_, i) => new THREE.CylinderGeometry(0.03 + i * 0.0035, 0.03 + i * 0.0035, 0.0022, 28).rotateX(Math.PI / 2)),
    };
  });
  useFrame(() => {
    if (ref.current) ref.current.rotation.z = -spin.angle;
  });
  const discZ = discHalf(0.2) + 0.0009;
  return (
    <group position={rear ? REAR : FRONT}>
      <group ref={ref}>
        <mesh geometry={g.tyre} material={m.rubber} />
        {kind === 'disc' ? (
          <>
            <mesh geometry={g.disc} material={m.rim} />
            {[-1, 1].map((s) => (
              <mesh key={s} geometry={g.discDecal} material={m.accent} position={[0, 0, discZ * s]} rotation={[0, s < 0 ? Math.PI : 0, 0]} />
            ))}
          </>
        ) : (
          <mesh geometry={g.rim} material={m.rim} />
        )}
        {kind === 'trispoke' &&
          [0, 1, 2].map((i) => {
            const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
            return (
              <group key={i} rotation={[0, 0, a - Math.PI / 2]}>
                <mesh geometry={g.blade} material={m.rim} position={[0, 0.145, 0]} />
                {[-1, 1].map((s) => (
                  <mesh key={s} geometry={g.bladeStripe} material={m.accent} position={[0, 0.15, 0.0082 * s]} />
                ))}
              </group>
            );
          })}
        {kind === 'spokes' && g.spokes.map((s, i) => <mesh key={i} geometry={s} material={m.metal} />)}
        {kind !== 'disc' && [-1, 1].map((s) => <mesh key={s} geometry={g.decal} material={m.accent} position={[0, 0, 0.0139 * s]} rotation={[0, s < 0 ? Math.PI : 0, 0]} />)}
        <mesh geometry={g.hub} material={m.dark} />
        {kind === 'spokes' && [-1, 1].map((s) => <mesh key={s} geometry={g.flange} material={m.dark} position={[0, 0, 0.026 * s]} />)}
      </group>
      {rear && (
        <group position={[0, 0, 0.042]}>
          {g.cassette.map((c, i) => (
            <mesh key={i} geometry={c} material={m.metal} position={[0, 0, -i * 0.0042]} />
          ))}
        </group>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
//  Drivetrain: chainrings, cranks, pedals, chain, derailleur
// ---------------------------------------------------------------------------
function Drivetrain({ m, spin }: { m: Materials; spin: { crank: number } }) {
  const crank = useRef<THREE.Group>(null);
  const pedals = useRef<(THREE.Object3D | null)[]>([]);
  const g = useGeometry(() => {
    const big = 0.108;
    const small = 0.084;
    const cog = 0.034;
    const rearX = REAR.x;
    const rearY = REAR.y;
    // chain: over the big ring and a mid cog, through the derailleur cage
    const chain = tube(
      [
        V(BB.x + 0.02, BB.y + big, 0.074),
        V((BB.x + rearX) / 2, (BB.y + big + rearY + cog) / 2 + 0.004, 0.066),
        V(rearX + 0.012, rearY + cog, 0.058),
        V(rearX - cog, rearY, 0.058),
        V(rearX + 0.004, rearY - cog - 0.004, 0.058),
        V(rearX + 0.03, rearY - 0.085, 0.06),
        V(rearX + 0.075, rearY - 0.072, 0.062),
        V((BB.x + rearX) / 2 + 0.04, BB.y - big + 0.01, 0.068),
        V(BB.x - 0.01, BB.y - big, 0.074),
        V(BB.x + big, BB.y, 0.074),
      ],
      0.0036,
      1,
      160,
      6,
      true,
    );
    return {
      big: new THREE.TorusGeometry(big, 0.0055, 8, 72),
      small: new THREE.TorusGeometry(small, 0.0045, 8, 64),
      spider: new THREE.CylinderGeometry(0.07, 0.07, 0.006, 5).rotateX(Math.PI / 2),
      arm: new THREE.BoxGeometry(0.03, 0.172, 0.014),
      pedal: new THREE.BoxGeometry(0.085, 0.014, 0.075),
      spindle: new THREE.CylinderGeometry(0.009, 0.009, 0.18, 12).rotateX(Math.PI / 2),
      chain,
      cage: new THREE.BoxGeometry(0.03, 0.08, 0.012),
      pulley: new THREE.CylinderGeometry(0.013, 0.013, 0.008, 14).rotateX(Math.PI / 2),
    };
  });
  useFrame(() => {
    if (!crank.current) return;
    crank.current.rotation.z = -spin.crank;
    // pedals stay level while the cranks turn
    pedals.current.forEach((p) => p && (p.rotation.z = spin.crank));
  });
  return (
    <group>
      <mesh geometry={g.chain} material={m.dark} />
      <group position={[REAR.x + 0.045, REAR.y - 0.075, 0.062]} rotation={[0, 0, 0.35]}>
        <mesh geometry={g.cage} material={m.black} />
        <mesh geometry={g.pulley} material={m.metal} position={[0, 0.028, 0]} />
        <mesh geometry={g.pulley} material={m.metal} position={[0, -0.028, 0]} />
      </group>
      <group ref={crank} position={BB}>
        <mesh geometry={g.big} material={m.dark} position={[0, 0, 0.074]} />
        <mesh geometry={g.small} material={m.dark} position={[0, 0, 0.068]} />
        <mesh geometry={g.spider} material={m.dark} position={[0, 0, 0.078]} />
        <mesh geometry={g.spindle} material={m.metal} />
        {[1, -1].map((s, i) => (
          <group key={s}>
            <mesh geometry={g.arm} material={m.black} position={[0, -0.086 * s, 0.088 * s]} />
            <mesh
              ref={(el) => {
                pedals.current[i] = el;
              }}
              geometry={g.pedal}
              material={m.dark}
              position={[0, -0.168 * s, 0.13 * s]}
            />
          </group>
        ))}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
//  Stage: turntable, light, controls
// ---------------------------------------------------------------------------
function Turntable({ accent, motion }: { accent: string; motion: boolean }) {
  const arcs = useRef<THREE.Group>(null);
  const g = useGeometry(() => ({
    plinth: new THREE.CylinderGeometry(1.12, 1.15, 0.045, 96),
    edge: new THREE.TorusGeometry(1.135, 0.006, 8, 180),
    arc: new THREE.RingGeometry(1.22, 1.236, 64, 1, 0, (Math.PI * 2) / 3 - 0.22),
    glow: new THREE.PlaneGeometry(3.4, 3.4),
  }));
  const mats = useMemo(
    () => ({
      plinth: new THREE.MeshStandardMaterial({ color: '#070b12', metalness: 0.35, roughness: 0.5, envMapIntensity: 0.35 }),
      edge: new THREE.MeshBasicMaterial({ toneMapped: false }),
      glow: new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,255,255,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.22 }),
      arcs: [TRI.swim, TRI.bike, TRI.run].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, side: THREE.DoubleSide, toneMapped: false })),
    }),
    [],
  );
  useEffect(() => {
    mats.edge.color.set(accent);
    mats.glow.color.set(accent);
  }, [mats, accent]);
  useEffect(
    () => () => {
      mats.plinth.dispose();
      mats.edge.dispose();
      mats.glow.dispose();
      mats.arcs.forEach((a) => a.dispose());
    },
    [mats],
  );
  useFrame((_, dt) => {
    if (motion && arcs.current) arcs.current.rotation.z += dt * 0.12;
  });
  return (
    <group position={[0, -0.523, 0]}>
      <mesh geometry={g.glow} material={mats.glow} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} />
      <mesh geometry={g.plinth} material={mats.plinth} />
      <mesh geometry={g.edge} material={mats.edge} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.0225, 0]} />
      <group ref={arcs} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        {mats.arcs.map((mat, i) => (
          <mesh key={i} geometry={g.arc} material={mat} rotation={[0, 0, (i * Math.PI * 2) / 3]} />
        ))}
      </group>
    </group>
  );
}

function Bike({ look, rolling }: { look: BikeLook; rolling: boolean }) {
  const m = useMaterials(look);
  const spin = useRef({ angle: 0, crank: 0 }).current;
  useFrame((_, dt) => {
    if (!rolling) return;
    const d = Math.min(dt, 0.05);
    spin.angle += d * 2.6;
    spin.crank += d * 0.72;
  });
  return (
    <group>
      <Frame m={m} />
      <Cockpit m={m} />
      <Drivetrain m={m} spin={spin} />
      <Wheel m={m} kind={look.disc ? 'disc' : 'spokes'} rear spin={spin} />
      <Wheel m={m} kind={look.triSpoke ? 'trispoke' : 'spokes'} spin={spin} />
    </group>
  );
}

export interface TriBikeSnapshotOptions {
  /** big caption bottom left, e.g. the bike's name */
  title?: string;
  /** small line under the title */
  subtitle?: string;
  accent?: string;
}

export interface TriBikeHandle {
  /** PNG data URL of the current view, composed as a poster on the app's dark background */
  snapshot: (opts?: TriBikeSnapshotOptions) => string | null;
}

function Snapshot({ handle }: { handle?: Ref<TriBikeHandle> }) {
  const { gl, scene, camera } = useThree();
  useImperativeHandle(
    handle,
    () => ({
      snapshot: (opts) => {
        try {
          gl.render(scene, camera);
          return poster(gl.domElement, opts ?? {});
        } catch {
          return null;
        }
      },
    }),
    [gl, scene, camera],
  );
  return null;
}

/** Bike render on a dark backdrop with glows, caption and the TriAtlas mark */
const HEX = { swim: `#${TRI.swim.getHexString()}`, bike: `#${TRI.bike.getHexString()}`, run: `#${TRI.run.getHexString()}` };

function poster(src: HTMLCanvasElement, { title, subtitle, accent = HEX.bike }: TriBikeSnapshotOptions) {
  const w = src.width;
  const h = src.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return src.toDataURL('image/png');
  const u = Math.min(w, h) / 600; // unit relative to a 600 px poster

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0b111b');
  bg.addColorStop(1, '#04070d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const glow = (x: number, y: number, r: number, color: string, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hexA(color, a));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  glow(w * 0.5, h * 0.72, Math.max(w, h) * 0.55, HEX.swim, 0.16);
  glow(w * 0.18, h * 0.08, Math.max(w, h) * 0.45, accent, 0.12);
  ctx.drawImage(src, 0, 0);

  // caption
  const pad = 28 * u;
  const shade = ctx.createLinearGradient(0, h * 0.7, 0, h);
  shade.addColorStop(0, 'rgba(4,7,13,0)');
  shade.addColorStop(1, 'rgba(4,7,13,0.82)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, h * 0.7, w, h * 0.3);
  ctx.textBaseline = 'alphabetic';
  if (title) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 800 ${Math.round(44 * u)}px "Barlow Condensed", "Inter Variable", sans-serif`;
    ctx.fillText(title.toUpperCase(), pad, h - pad - (subtitle ? 26 * u : 0), w * 0.62);
  }
  if (subtitle) {
    ctx.fillStyle = '#9aa7bd';
    ctx.font = `500 ${Math.round(17 * u)}px "Inter Variable", sans-serif`;
    ctx.fillText(subtitle, pad, h - pad, w * 0.62);
  }
  // mark: tri stripe + wordmark, bottom right
  ctx.textAlign = 'right';
  ctx.font = `italic 800 ${Math.round(24 * u)}px "Barlow Condensed", "Inter Variable", sans-serif`;
  const word = 'TRIATLAS';
  const tw = ctx.measureText(word).width;
  const stripe = ctx.createLinearGradient(w - pad - tw, 0, w - pad, 0);
  stripe.addColorStop(0, HEX.swim);
  stripe.addColorStop(0.5, HEX.bike);
  stripe.addColorStop(1, HEX.run);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(word, w - pad, h - pad - 8 * u);
  ctx.fillStyle = stripe;
  ctx.fillRect(w - pad - tw, h - pad, tw, 3 * u);
  return c.toDataURL('image/png');
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Keep the whole bike in frame whatever the canvas aspect: distance from the horizontal and vertical fov */
function FitCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; minDistance: number; maxDistance: number; update: () => void } | null;
  useEffect(() => {
    const aspect = width / Math.max(1, height);
    const half = Math.tan((camera.fov * Math.PI) / 360);
    // bike ≈ 1.7 m long on a 2.3 m plinth; ~1.1 m tall incl. plinth
    const d = Math.max(2.05 / 2 / (half * aspect), 1.25 / 2 / half);
    const target = controls?.target ?? new THREE.Vector3(0, -0.04, 0);
    const dir = camera.position.clone().sub(target).normalize();
    camera.position.copy(target).addScaledVector(dir, d);
    if (controls) {
      controls.minDistance = d * 0.62;
      controls.maxDistance = d * 1.5;
      controls.update();
    }
  }, [camera, width, height, controls]);
  return null;
}

function Stage({ look, handle }: { look: BikeLook; handle?: Ref<TriBikeHandle> }) {
  const motion = useMotionEnabled();
  const quality = useQuality();
  return (
    <>
      <ambientLight intensity={0.32} />
      <directionalLight position={[2.4, 4, 3]} intensity={2.1} />
      <directionalLight position={[-3, 2, -2]} intensity={0.6} color="#9cc7ff" />
      <pointLight position={[-1.8, 0.6, -1.2]} color="#2ee6ff" intensity={4} distance={5} />
      <pointLight position={[1.9, 0.5, -1.5]} color="#ff6a3d" intensity={3.5} distance={5} />
      <Environment resolution={quality.low ? 64 : 256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 1]} rotation-x={Math.PI / 2} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#2ee6ff" position={[-4, 1, 0]} rotation-y={Math.PI / 2} scale={[5, 1.2, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#ff6a3d" position={[4, 1, 0]} rotation-y={-Math.PI / 2} scale={[5, 1.2, 1]} />
        <Lightformer form="ring" intensity={1.2} color="#b4ff39" position={[0, 2.5, -4]} scale={1.6} />
        <Lightformer form="rect" intensity={1} position={[0, 1, 4]} scale={[4, 1, 1]} />
      </Environment>
      <group position={[0, -0.5, 0]}>
        <Bike look={look} rolling={motion} />
      </group>
      <Turntable accent={look.accent} motion={motion} />
      <ContactShadows position={[0, -0.499, 0]} opacity={0.7} scale={2.6} blur={2.4} far={1.1} resolution={quality.low ? 256 : 512} color="#000000" />
      <OrbitControls makeDefault enablePan={false} enableDamping minPolarAngle={0.55} maxPolarAngle={1.5} autoRotate={motion} autoRotateSpeed={0.55} target={[0, -0.04, 0]} />
      <FitCamera />
      <Snapshot handle={handle} />
    </>
  );
}

export function TriBikeScene({ look, className, handle, fallback }: { look: BikeLook; className?: string; handle?: Ref<TriBikeHandle>; fallback?: ReactNode }) {
  return (
    <SceneCanvas className={className} camera={{ position: [1.0, 0.78, 2.3], fov: 30, near: 0.05, far: 30 }} gl={{ preserveDrawingBuffer: true }} fallback={fallback}>
      <Stage look={look} handle={handle} />
    </SceneCanvas>
  );
}
