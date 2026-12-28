import * as THREE from 'three';
import type { ArenaPlatformSpec, PlatformStyle } from './types';

const COLORS: Record<PlatformStyle, [main: number, detail: number]> = {
  wood: [0x9a6a3f, 0x5f3f25],
  rock: [0x7d7468, 0x575049],
  snow: [0x5c6b7a, 0xeef5fc],
  basalt: [0x2c2023, 0xff5a1f],
  hay: [0xd6a53a, 0x8f6a1f],
  metal: [0x4b6076, 0xf2b705],
  concrete: [0x87898d, 0xf2b705],
  container: [0xb23a2e, 0xe5e7eb],
  boat: [0xe8edf2, 0xc2410c],
  basket: [0xc58b45, 0x6b4420],
  wagon: [0xa33a24, 0x3b2a1c],
};

/** Draws one platform; the group's origin is the centre of the walkable top. */
export function buildPlatformModel(
  spec: ArenaPlatformSpec,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const group = new THREE.Group();
  const { width: w, depth: d, style } = spec;
  const h = spec.drop ?? spec.top;
  const [mainColor, detailColor] = COLORS[style];
  const main = track(new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.86, flatShading: true }));
  const detail = track(
    style === 'basalt'
      ? new THREE.MeshStandardMaterial({ color: detailColor, emissive: detailColor, emissiveIntensity: 1.4 })
      : new THREE.MeshStandardMaterial({ color: detailColor, roughness: 0.8, flatShading: true })
  );
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(track(geometry), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (sx: number, sy: number, sz: number, material: THREE.Material, x: number, y: number, z: number) =>
    add(new THREE.BoxGeometry(sx, sy, sz), material, x, y, z);

  if (style === 'rock' || style === 'snow' || style === 'basalt') {
    // Faceted cliff: the rim keeps the exact footprint, the skirt is rough.
    const geometry = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w / 1.5)), Math.max(1, Math.round(h / 1.5)), Math.max(2, Math.round(d / 1.5)));
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      if (y > h / 2 - 0.01) continue;
      const bump = Math.sin(x * 2.1 + y * 3.3 + z * 1.7) * 0.5 + Math.sin(x * 4.7 - y * 1.9 + z * 5.3) * 0.5;
      const scale = 1 + bump * 0.05 + (style === 'basalt' ? 0 : ((h / 2 - y) / h) * 0.06);
      position.setXYZ(i, x * scale, y, z * scale);
    }
    geometry.computeVertexNormals();
    add(geometry, main, 0, -h / 2, 0);
    if (style === 'snow') box(w + 0.12, 0.3, d + 0.12, detail, 0, -0.14, 0);
    if (style === 'basalt') {
      for (const s of [-1, 1]) {
        box(w * 0.7, 0.07, 0.07, detail, 0, -Math.min(0.5, h / 2), s * (d / 2 + 0.03));
        box(0.07, 0.07, d * 0.7, detail, s * (w / 2 + 0.03), -Math.min(0.5, h / 2), 0);
      }
    }
    return group;
  }

  if (style === 'hay') {
    const rows = Math.max(1, Math.round(h / 1.1));
    for (let i = 0; i < rows; i++) {
      const s = i === rows - 1 ? 1 : 0.95 + (i % 2) * 0.03;
      box(w * s, h / rows - 0.05, d * s, main, 0, -h + (i + 0.5) * (h / rows), 0);
      for (const x of [-0.28, 0.28]) box(0.09, h / rows - 0.02, d * s + 0.06, detail, x * w, -h + (i + 0.5) * (h / rows), 0);
    }
    return group;
  }

  if (style === 'wood' || style === 'basket') {
    const planks = Math.max(3, Math.round((w > d ? w : d) / 0.8));
    for (let i = 0; i < planks; i++) {
      const at = ((i + 0.5) / planks - 0.5) * (w > d ? w : d);
      const size = (w > d ? w : d) / planks - 0.07;
      if (w > d) box(size, 0.18, d, main, at, -0.09, 0);
      else box(w, 0.18, size, main, 0, -0.09, at);
    }
    box(w * 0.96, Math.max(0.12, h - 0.2), d * 0.9, detail, 0, -0.18 - Math.max(0.12, h - 0.2) / 2, 0);
    if (style === 'basket') {
      for (const x of [-1, 1]) for (const z of [-1, 1]) box(0.09, 1.1, 0.09, detail, x * (w / 2 - 0.05), 0.4, z * (d / 2 - 0.05));
    } else if (spec.thin || spec.top - h > -0.05) {
      // Posts down to the ground, or to the sea when the platform sticks out of the arena.
      const outside = Math.abs(spec.x) + w / 2 > 30;
      const post = outside ? spec.top + 5 : spec.top;
      for (const x of [-1, 1]) for (const z of [-1, 1]) box(0.34, post, 0.34, detail, x * (w / 2 - 0.3), -post / 2 - 0.1, z * (d / 2 - 0.3));
    }
    return group;
  }

  if (style === 'boat') {
    const hull = new THREE.BoxGeometry(w, h, d, 1, 1, 6);
    const position = hull.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const below = position.getY(i) < 0;
      const along = Math.abs(position.getZ(i)) / (d / 2);
      position.setX(i, position.getX(i) * (below ? 0.62 : 1) * (1 - 0.35 * along ** 4));
    }
    hull.computeVertexNormals();
    add(hull, main, 0, -h / 2, 0);
    box(w + 0.1, 0.3, d * 0.7, detail, 0, -0.4, 0);
    box(0.24, 4.4, 0.24, detail, 0, 2.2, -d / 2 + 0.7).castShadow = false;
    return group;
  }

  if (style === 'wagon') {
    box(w, 0.8, d, main, 0, -0.4, 0);
    box(w + 0.1, 0.14, d + 0.1, detail, 0, -0.75, 0);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const wheel = add(new THREE.CylinderGeometry(0.7, 0.7, 0.24, 14), detail, x * w * 0.32, -h + 0.7, z * (d / 2 + 0.06));
        wheel.rotation.x = Math.PI / 2;
      }
    }
    return group;
  }

  // metal, concrete, container: plain boxes that only show until the arena's Blender model loads.
  box(w, h, d, main, 0, -h / 2, 0);
  box(w + 0.06, 0.12, d + 0.06, detail, 0, -0.12, 0);
  return group;
}
