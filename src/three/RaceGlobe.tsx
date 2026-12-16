import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import dotsData from '@/data/generated/globe-dots.json';
import type { DistanceCat, Race } from '@/types';
import { CAT_HEX, CAT_META } from '@/lib/predict';
import { latLonToVec3 } from '@/lib/geo';
import { fmtDate } from '@/lib/format';
import { daysUntil } from '@/lib/dates';
import { raceDate } from '@/data/raceUtils';
import { useMediaQuery } from '@/lib/hooks';
import { SceneCanvas, useMotionEnabled } from './SceneCanvas';
import { glowTexture } from './glow';

// ---------------------------------------------------------------------------
//  RaceGlobe – dotted earth with race pins, season arcs and an atmosphere.
// ---------------------------------------------------------------------------

const PIN_H: Record<DistanceCat, number> = { sprint: 0.045, olympic: 0.06, middle: 0.08, long: 0.105, extreme: 0.125 };

function decodeDots(): Float32Array {
  const bin = atob(dotsData.data);
  const n = dotsData.count;
  const view = new DataView(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) view.setUint8(i, bin.charCodeAt(i));
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const lat = view.getInt16(i * 4, true) / 100;
    const lon = view.getInt16(i * 4 + 2, true) / 100;
    const [x, y, z] = latLonToVec3(lat, lon, 1.002);
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }
  return pos;
}

const dotsVertex = /* glsl */ `
  attribute float aRand;
  uniform float uSize;
  uniform float uScale;
  varying float vFacing;
  varying float vRand;
  varying float vY;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normalize(position));
    vFacing = dot(n, normalize(-mv.xyz));
    vRand = aRand;
    vY = position.y;
    gl_PointSize = uSize * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const dotsFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 cA;
  uniform vec3 cB;
  varying float vFacing;
  varying float vRand;
  varying float vY;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float edge = smoothstep(0.5, 0.18, d);
    float face = smoothstep(-0.05, 0.55, vFacing);
    float twinkle = 0.75 + 0.25 * sin(uTime * 1.3 + vRand * 40.0);
    float scan = smoothstep(0.06, 0.0, abs(fract(vY * 0.55 - uTime * 0.045) - 0.5) - 0.44);
    vec3 col = mix(cA, cB, clamp(vY * 0.6 + 0.5, 0.0, 1.0));
    col += scan * 0.35;
    gl_FragColor = vec4(col * twinkle, edge * face * 0.9);
  }
`;

function Dots() {
  const motion = useMotionEnabled();
  const { gl } = useThree();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = decodeDots();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rand = new Float32Array(pos.length / 3);
    for (let i = 0; i < rand.length; i++) rand[i] = Math.random();
    g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
    return g;
  }, []);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: dotsVertex,
        fragmentShader: dotsFragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: 0.024 },
          uScale: { value: 1 },
          cA: { value: new THREE.Color('#1c8fb0') },
          cB: { value: new THREE.Color('#7fe9ff') },
        },
      }),
    [],
  );
  useFrame((state, dt) => {
    mat.uniforms.uScale.value = state.size.height * gl.getPixelRatio() * 0.9;
    if (motion) mat.uniforms.uTime.value += dt;
  });
  useEffect(() => () => geo.dispose(), [geo]);
  return <points geometry={geo} material={mat} />;
}

function Ocean() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { cDeep: { value: new THREE.Color('#040a15') }, cRim: { value: new THREE.Color('#16406b') } },
        vertexShader: /* glsl */ `
          varying vec3 vN; varying vec3 vV;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 cDeep; uniform vec3 cRim;
          varying vec3 vN; varying vec3 vV;
          void main() {
            float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
            vec3 c = mix(cDeep, cRim, f);
            float l = max(dot(vN, normalize(vec3(-0.4, 0.5, 0.8))), 0.0);
            c += vec3(0.02, 0.05, 0.09) * l;
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  );
  // the ocean blocks pointer events for pins on the far side of the globe
  const block = (e: ThreeEvent<PointerEvent | MouseEvent>) => e.stopPropagation();
  return (
    <mesh material={mat} onPointerOver={block} onPointerMove={block} onClick={block}>
      <sphereGeometry args={[1, 96, 64]} />
    </mesh>
  );
}

function Atmosphere() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { c: { value: new THREE.Color('#2ee6ff') } },
        vertexShader: /* glsl */ `
          varying vec3 vN; varying vec3 vV;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 c;
          varying vec3 vN; varying vec3 vV;
          void main() {
            float i = pow(max(0.0, 0.62 + dot(vN, vV)), 3.2);
            gl_FragColor = vec4(c, 1.0) * i * 0.55;
          }`,
      }),
    [],
  );
  return (
    <mesh material={mat} scale={1.16}>
      <sphereGeometry args={[1, 64, 48]} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
//  Pins
// ---------------------------------------------------------------------------
const UP = new THREE.Vector3(0, 1, 0);

function Pin({
  race,
  hovered,
  inSeason,
  next,
  onHover,
  onSelect,
}: {
  race: Race;
  hovered: boolean;
  inSeason: boolean;
  next: boolean;
  onHover: (id: string | null) => void;
  onSelect?: (id: string) => void;
}) {
  const color = CAT_HEX[race.cat];
  const glow = useMemo(() => glowTexture('rgba(255,255,255,1)'), []);
  const ring = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Group>(null);
  const motion = useMotionEnabled();
  const { pos, quat } = useMemo(() => {
    const p = new THREE.Vector3(...latLonToVec3(race.lat, race.lon, 1));
    const q = new THREE.Quaternion().setFromUnitVectors(UP, p.clone().normalize());
    return { pos: p, quat: q };
  }, [race.lat, race.lon]);
  const h = PIN_H[race.cat] * (next ? 1.8 : 1);
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ring.current) {
      const k = motion ? (t * 0.6 + phase) % 1 : 0.5;
      ring.current.scale.setScalar(0.6 + k * 2.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
    }
    if (head.current) {
      const target = hovered ? 1.7 : 1;
      const s = head.current.scale.x + (target - head.current.scale.x) * 0.2;
      head.current.scale.setScalar(s);
    }
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(race.id);
    document.body.style.cursor = onSelect ? 'pointer' : '';
  };
  const out = () => {
    onHover(null);
    document.body.style.cursor = '';
  };

  return (
    <group position={pos} quaternion={quat}>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.0028, 0.0028, h, 6]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
      <group ref={head} position={[0, h, 0]}>
        <mesh>
          <sphereGeometry args={[0.011, 14, 10]} />
          <meshBasicMaterial color={next ? '#ffffff' : color} />
        </mesh>
        <sprite scale={[0.09, 0.09, 1]}>
          <spriteMaterial map={glow} color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.9} />
        </sprite>
      </group>
      {(inSeason || next) && (
        <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
          <ringGeometry args={[0.018, 0.024, 40]} />
          <meshBasicMaterial color={next ? '#ffffff' : color} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* generous invisible hit target */}
      <mesh position={[0, h, 0]} onPointerOver={over} onPointerOut={out} onClick={(e) => (e.stopPropagation(), onSelect?.(race.id))}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {hovered && (
        <Html position={[0, h + 0.03, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="glass-strong -translate-y-6 rounded-xl px-3 py-2 text-left whitespace-nowrap shadow-xl">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-ink-300 uppercase">
              <span className="h-2 w-2 rounded-full" style={{ background: color }} />
              {CAT_META[race.cat].label}
            </div>
            <div className="text-[13.5px] font-bold text-white">{race.name}</div>
            <div className="text-[11.5px] text-ink-400">
              {fmtDate(raceDate(race), 'medium')} · in {daysUntil(raceDate(race))} Tagen
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
//  Season arcs with a travelling pulse
// ---------------------------------------------------------------------------
const arcVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const arcFragment = /* glsl */ `
  uniform float uTime;
  uniform float uOffset;
  uniform vec3 cA;
  uniform vec3 cB;
  varying vec2 vUv;
  void main() {
    float x = vUv.x;
    float head = fract(uTime * 0.28 + uOffset);
    float d = head - x;
    float trail = d >= 0.0 ? exp(-d * 9.0) : 0.0;
    float a = 0.18 + trail * 0.95;
    vec3 col = mix(cA, cB, x);
    gl_FragColor = vec4(col + trail * 0.35, a);
  }
`;

function Arc({ from, to, index }: { from: Race; to: Race; index: number }) {
  const motion = useMotionEnabled();
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...latLonToVec3(from.lat, from.lon, 1)).normalize();
    const b = new THREE.Vector3(...latLonToVec3(to.lat, to.lon, 1)).normalize();
    const angle = a.angleTo(b);
    const lift = 0.04 + angle * 0.22;
    const pts: THREE.Vector3[] = [];
    const n = 64;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = new THREE.Vector3().copy(a).lerp(b, t);
      if (p.lengthSq() < 1e-6) p.set(0, 1, 0);
      // spherical interpolation for long arcs
      const s = Math.sin(angle);
      if (s > 1e-4) p.copy(a).multiplyScalar(Math.sin((1 - t) * angle) / s).add(b.clone().multiplyScalar(Math.sin(t * angle) / s));
      p.normalize().multiplyScalar(1.003 + Math.sin(Math.PI * t) * lift);
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 96, 0.0042, 6, false);
  }, [from, to]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: arcVertex,
        fragmentShader: arcFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOffset: { value: index * 0.37 },
          cA: { value: new THREE.Color(CAT_HEX[from.cat]) },
          cB: { value: new THREE.Color(CAT_HEX[to.cat]) },
        },
      }),
    [from.cat, to.cat, index],
  );
  useFrame((_, dt) => {
    if (motion) mat.uniforms.uTime.value += dt;
  });
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={mat} />;
}

function HomeMarker({ lat, lon }: { lat: number; lon: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const motion = useMotionEnabled();
  const { pos, quat } = useMemo(() => {
    const p = new THREE.Vector3(...latLonToVec3(lat, lon, 1.003));
    return { pos: p, quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p.clone().normalize()) };
  }, [lat, lon]);
  useFrame((s) => {
    if (!ref.current || !motion) return;
    const k = (s.clock.elapsedTime * 0.5) % 1;
    ref.current.scale.setScalar(1 + k * 1.5);
    (ref.current.material as THREE.MeshBasicMaterial).opacity = 1 - k;
  });
  return (
    <group position={pos} quaternion={quat}>
      <mesh>
        <circleGeometry args={[0.009, 20]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh ref={ref}>
        <ringGeometry args={[0.014, 0.018, 32]} />
        <meshBasicMaterial color="#ffffff" transparent side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
function GlobeScene({
  races,
  seasonIds,
  nextId,
  home,
  onSelect,
  interactive,
}: {
  races: Race[];
  seasonIds: string[];
  nextId: string | null;
  home: { lat: number; lon: number } | null;
  onSelect?: (id: string) => void;
  interactive: boolean;
}) {
  const motion = useMotionEnabled();
  const spin = useRef<THREE.Group>(null);
  const [hover, setHover] = useState<string | null>(null);
  const seasonRaces = useMemo(
    () =>
      seasonIds
        .map((id) => races.find((r) => r.id === id))
        .filter((r): r is Race => !!r)
        .sort((a, b) => raceDate(a).getTime() - raceDate(b).getTime()),
    [seasonIds, races],
  );
  useFrame((_, dt) => {
    // touch devices: the globe turns by itself (no drag – page scrolling stays free)
    if (!interactive && motion && spin.current && !hover) spin.current.rotation.y += dt * 0.05;
  });
  return (
    <>
      <group ref={spin}>
        <Ocean />
        <Dots />
        {races.map((r) => (
          <Pin
            key={r.id}
            race={r}
            hovered={hover === r.id}
            inSeason={seasonIds.includes(r.id)}
            next={r.id === nextId}
            onHover={setHover}
            onSelect={onSelect}
          />
        ))}
        {seasonRaces.slice(1).map((r, i) => (
          <Arc key={`${seasonRaces[i].id}-${r.id}`} from={seasonRaces[i]} to={r} index={i} />
        ))}
        {home && <HomeMarker lat={home.lat} lon={home.lon} />}
      </group>
      <Atmosphere />
      {interactive && (
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.45}
          autoRotate={motion && !hover}
          autoRotateSpeed={0.35}
          minPolarAngle={0.45}
          maxPolarAngle={Math.PI - 0.45}
        />
      )}
    </>
  );
}

export default function RaceGlobe({
  races,
  seasonIds = [],
  nextId = null,
  home = null,
  focus,
  onSelect,
  className,
}: {
  races: Race[];
  seasonIds?: string[];
  nextId?: string | null;
  home?: { lat: number; lon: number } | null;
  focus?: { lat: number; lon: number };
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const fine = useMediaQuery('(pointer: fine)');
  const f = focus ?? { lat: 46, lon: 10 };
  const cam = useMemo(() => latLonToVec3(Math.max(-50, Math.min(55, f.lat * 0.75)), f.lon, 3.75), [f.lat, f.lon]);
  return (
    <SceneCanvas
      className={className}
      camera={{ position: cam, fov: 36, near: 0.1, far: 50 }}
      fallback={<div className="h-full w-full rounded-full bg-[radial-gradient(circle_at_40%_35%,#16406b,#040a15_70%)] opacity-60" />}
      style={{ touchAction: fine ? 'none' : 'pan-y' }}
    >
      <GlobeScene races={races} seasonIds={seasonIds} nextId={nextId} home={home} onSelect={onSelect} interactive={fine} />
    </SceneCanvas>
  );
}
