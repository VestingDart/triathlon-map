import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

/** Soft radial glow sprite texture (additive blending friendly) */
export function glowTexture(inner = 'rgba(255,255,255,1)', size = 128): THREE.Texture {
  const key = inner + size;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.45)'));
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export const TRI = {
  swim: new THREE.Color('#2ee6ff'),
  bike: new THREE.Color('#b4ff39'),
  run: new THREE.Color('#ff6a3d'),
};
