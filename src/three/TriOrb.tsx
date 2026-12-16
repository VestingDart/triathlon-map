import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SceneCanvas, useMotionEnabled } from './SceneCanvas';
import { TRI, glowTexture } from './glow';
import { LogoMark } from '@/components/ui/primitives';

// ---------------------------------------------------------------------------
//  TriOrb – the TriAtlas logo as a living 3D object: a banded sphere with
//  three orbit rings (swim, bike, run) and satellites racing around them.
// ---------------------------------------------------------------------------

const bandVertex = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const bandFragment = /* glsl */ `
  uniform vec3 cSwim;
  uniform vec3 cBike;
  uniform vec3 cRun;
  uniform float uTime;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float t = vPos.y + vPos.x * 0.29;
    float wave = sin(vPos.x * 6.0 + uTime * 1.4) * 0.012;
    t += wave;
    vec3 col = cRun;
    col = mix(col, cBike, smoothstep(-0.29, -0.27, t));
    col = mix(col, cSwim, smoothstep(0.31, 0.33, t));
    float gap = 1.0 - (smoothstep(-0.33, -0.31, t) - smoothstep(-0.27, -0.25, t)) - (smoothstep(0.27, 0.29, t) - smoothstep(0.33, 0.35, t));
    col *= mix(0.06, 1.0, gap);
    vec3 L = normalize(vec3(0.45, 0.7, 0.9));
    float diff = max(dot(vNormal, L), 0.0);
    float spec = pow(max(dot(reflect(-L, vNormal), vView), 0.0), 24.0);
    float rim = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.6);
    vec3 c = col * (0.28 + 0.85 * diff) + spec * 0.35 + rim * vec3(0.55, 0.8, 1.0) * 0.55;
    gl_FragColor = vec4(c, 1.0);
  }
`;

function Core() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: bandVertex,
        fragmentShader: bandFragment,
        uniforms: { cSwim: { value: TRI.swim }, cBike: { value: TRI.bike }, cRun: { value: TRI.run }, uTime: { value: 0 } },
      }),
    [],
  );
  const ref = useRef<THREE.Mesh>(null);
  const motion = useMotionEnabled();
  useFrame((_, dt) => {
    if (!motion) return;
    mat.uniforms.uTime.value += dt;
    if (ref.current) ref.current.rotation.y += dt * 0.35;
  });
  return (
    <mesh ref={ref} material={mat} rotation={[0.12, 0, -0.1]}>
      <sphereGeometry args={[1, 96, 64]} />
    </mesh>
  );
}

function Ring({ color, radius, tilt, speed, phase }: { color: THREE.Color; radius: number; tilt: [number, number, number]; speed: number; phase: number }) {
  const group = useRef<THREE.Group>(null);
  const sat = useRef<THREE.Group>(null);
  const motion = useMotionEnabled();
  const glow = useMemo(() => glowTexture('rgba(255,255,255,1)'), []);
  const t = useRef(phase);
  useFrame((_, dt) => {
    if (motion) t.current += dt * speed;
    if (sat.current) {
      sat.current.position.set(Math.cos(t.current) * radius, Math.sin(t.current) * radius, 0);
    }
    if (group.current && motion) group.current.rotation.z += dt * 0.05;
  });
  return (
    <group rotation={tilt}>
      <group ref={group}>
        <mesh>
          <torusGeometry args={[radius, 0.012, 8, 220]} />
          <meshBasicMaterial color={color} transparent opacity={0.55} />
        </mesh>
        <group ref={sat}>
          <mesh>
            <sphereGeometry args={[0.07, 24, 16]} />
            <meshBasicMaterial color={color} />
          </mesh>
          <sprite scale={[0.75, 0.75, 1]}>
            <spriteMaterial map={glow} color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
          </sprite>
        </group>
      </group>
    </group>
  );
}

function OrbScene({ pointer = true }: { pointer?: boolean }) {
  const root = useRef<THREE.Group>(null);
  const glow = useMemo(() => glowTexture('rgba(120,200,255,1)'), []);
  const motion = useMotionEnabled();
  useFrame((state, dt) => {
    const g = root.current;
    if (!g) return;
    const tx = pointer ? state.pointer.y * -0.25 : 0;
    const ty = pointer ? state.pointer.x * 0.35 : 0;
    g.rotation.x += (tx - g.rotation.x) * Math.min(1, dt * 3);
    g.rotation.y += (ty - g.rotation.y) * Math.min(1, dt * 3);
    if (motion) g.position.y = Math.sin(state.clock.elapsedTime * 0.9) * 0.06;
  });
  return (
    <group ref={root}>
      <sprite scale={[4.2, 4.2, 1]} position={[0, 0, -0.6]}>
        <spriteMaterial map={glow} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      <Core />
      <Ring color={TRI.swim} radius={1.42} tilt={[1.15, 0.25, 0]} speed={0.9} phase={0} />
      <Ring color={TRI.bike} radius={1.62} tilt={[1.35, -0.55, 0.4]} speed={0.7} phase={2.1} />
      <Ring color={TRI.run} radius={1.82} tilt={[0.95, 0.75, -0.3]} speed={0.55} phase={4.2} />
    </group>
  );
}

export default function TriOrb({ className, pointer = true }: { className?: string; pointer?: boolean }) {
  return (
    <SceneCanvas
      className={className}
      camera={{ position: [0, 0, 6.2], fov: 38 }}
      fallback={
        <div className="grid h-full w-full place-items-center">
          <LogoMark size={140} />
        </div>
      }
    >
      <OrbScene pointer={pointer} />
    </SceneCanvas>
  );
}
