import * as THREE from 'three';
import type { BeamStyle } from '../combat/furyBeam';

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

const uniforms = () => ({
  uTime: { value: 0 },
  uLength: { value: 1 },
  uRadius: { value: 1 },
  uRough: { value: 0 },
  uTwist: { value: 0 },
  uGlow: { value: 0 },
  uCore: { value: new THREE.Color() },
  uEdge: { value: new THREE.Color() },
  uEdge2: { value: new THREE.Color() },
});

/** A tube along +Z: swollen near the mouth, round at both ends, its outline shaking as it runs. */
function tubeMaterial(glow: boolean): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: uniforms(),
    transparent: true,
    depthWrite: false,
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      uniform float uTime, uLength, uRadius, uRough, uGlow;
      varying vec3 vNormalV, vViewV;
      varying vec2 vPath;
      ${NOISE}
      void main() {
        float z = position.z * uLength;
        float angle = atan(position.y, position.x);
        float mouth = exp(-z * 0.9) * 0.4;
        float root = sqrt(clamp(z / (uRadius * 1.3), 0.0, 1.0));
        float tip = sqrt(clamp((uLength - z) / (uRadius * 1.6), 0.0, 1.0));
        float shake = noise(vec2(z * 1.3 - uTime * 26.0, sin(angle) * 1.6 + 3.0)) - 0.5;
        float r = uRadius * (1.0 + mouth + shake * uRough * 2.0 + uGlow) * tip * root;
        vec4 view = modelViewMatrix * vec4(position.xy * r, z, 1.0);
        vNormalV = normalMatrix * vec3(position.xy, 0.0);
        vViewV = -view.xyz;
        vPath = vec2(angle, z);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uTwist, uGlow;
      uniform vec3 uCore, uEdge;
      varying vec3 vNormalV, vViewV;
      varying vec2 vPath;
      ${NOISE}
      void main() {
        // Facing measured across the tube, so it reads the same from any angle.
        float facing = abs(dot(normalize(vNormalV), normalize(vViewV)));
        if (uGlow > 0.0) {
          gl_FragColor = vec4(uEdge * pow(facing, 2.5) * 0.5, 1.0);
        } else {
          float streaks = noise(vec2(sin(vPath.x + vPath.y * uTwist * 0.4 - uTime * uTwist * 4.0) * 2.0, vPath.y * 0.7 - uTime * 24.0));
          float heart = smoothstep(0.52, 0.68, facing + (streaks - 0.5) * 0.45);
          gl_FragColor = vec4(mix(uEdge * (0.85 + streaks * 0.5), uCore, heart), smoothstep(0.0, 0.22, facing));
        }
        #include <colorspace_fragment>
      }`,
  });
  material.uniforms.uGlow.value = glow ? 1.1 : 0;
  return material;
}

/** A flat star that faces the camera: long shaking spikes, half in each colour when two beams meet. */
function starMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: uniforms(),
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv2;
      void main() { vUv2 = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uTwist, uRough;
      uniform vec3 uCore, uEdge, uEdge2;
      varying vec2 vUv2;
      ${NOISE}
      void main() {
        float d = length(vUv2);
        float a = atan(vUv2.y, vUv2.x);
        // uTwist turns the seam between both colours to face each fighter on screen.
        float side = smoothstep(-0.25, 0.25, cos(a - uTwist));
        vec3 edge = mix(uEdge, uEdge2, side);
        float spikes = 0.0;
        for (int i = 0; i < 2; i++) {
          float n = i == 0 ? 11.0 : 17.0;
          float cell = (a / 6.28318 + 0.5) * n + float(i) * 0.37;
          float id = mod(floor(cell), n);
          float reach = 0.35 + 0.62 * hash(vec2(id + float(i) * 31.0, floor(uTime * 16.0)));
          spikes = max(spikes, (1.0 - abs(fract(cell) - 0.5) * 2.0) * reach);
        }
        float outline = 0.24 + spikes * uRough;
        float body = smoothstep(outline, outline - 0.05, d);
        float heart = smoothstep(outline * 0.78, outline * 0.62, d);
        float halo = pow(max(0.0, 1.0 - d), 3.0) * 0.55;
        gl_FragColor = vec4(mix(edge, uCore, heart), max(body, halo));
        #include <colorspace_fragment>
      }`,
  });
}

export interface BeamSegment {
  from: THREE.Vector3;
  dir: THREE.Vector3;
  length: number;
  width: number;
  style: BeamStyle;
}

export interface BeamStar {
  at: THREE.Vector3;
  size: number;
  /** 0 is a plain ball; 1 has the longest spikes. */
  spikes: number;
  style: BeamStyle;
  /** The other beam of a clash, and where the first one comes from. */
  other?: BeamStyle;
  towards?: THREE.Vector3;
}

const _point = new THREE.Vector3();
const _axis = new THREE.Vector3(0, 0, 1);
const WHITE = new THREE.Color(0xffffff);

/** Draws whatever beams the fight has this frame; the meshes are reused. */
export class BeamVisuals {
  public readonly group = new THREE.Group();
  private readonly tubeGeometry = new THREE.CylinderGeometry(1, 1, 1, 20, 48, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  private readonly starGeometry = new THREE.PlaneGeometry(1, 1);
  private readonly tubes: [THREE.Mesh, THREE.Mesh][] = [];
  private readonly stars: THREE.Mesh[] = [];

  constructor(private readonly layer: number) {
    // Made now, so their shaders compile with the other effects and not in the first shot.
    this.tube(0);
    this.star(0);
    this.draw([], [], 0, null);
  }

  private add(geometry: THREE.BufferGeometry, material: THREE.Material, order: number): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.layers.set(this.layer);
    this.group.add(mesh);
    return mesh;
  }

  private tube(i: number): [THREE.Mesh, THREE.Mesh] {
    return (this.tubes[i] ??= [this.add(this.tubeGeometry, tubeMaterial(true), 6), this.add(this.tubeGeometry, tubeMaterial(false), 7)]);
  }

  private star(i: number): THREE.Mesh {
    return (this.stars[i] ??= this.add(this.starGeometry, starMaterial(), 8));
  }

  public draw(segments: BeamSegment[], stars: BeamStar[], time: number, camera: THREE.Camera | null): void {
    this.tubes.forEach((pair, i) => pair.forEach((mesh) => { mesh.visible = i < segments.length; }));
    this.stars.forEach((mesh, i) => { mesh.visible = i < stars.length; });
    segments.forEach(({ from, dir, length, width, style }, i) => {
      for (const mesh of this.tube(i)) {
        mesh.visible = true;
        mesh.position.copy(from);
        mesh.quaternion.setFromUnitVectors(_axis, dir);
        const u = (mesh.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = time;
        u.uLength.value = length;
        u.uRadius.value = width;
        u.uRough.value = style.roughness;
        u.uTwist.value = style.twist;
        u.uCore.value.setHex(style.core);
        u.uEdge.value.setHex(style.edge);
      }
    });
    if (!camera) return;
    stars.forEach(({ at, size, spikes, style, other, towards }, i) => {
      const mesh = this.star(i);
      mesh.visible = true;
      mesh.position.copy(at);
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar(size);
      const u = (mesh.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time;
      u.uRough.value = spikes;
      u.uCore.value.setHex(style.core);
      if (other) u.uCore.value.copy(WHITE);
      u.uEdge.value.setHex((other ?? style).edge);
      u.uEdge2.value.setHex(style.edge);
      if (towards) {
        _point.copy(towards).sub(at).applyQuaternion(camera.quaternion.clone().invert());
        u.uTwist.value = Math.atan2(_point.y, _point.x);
      }
    });
  }

  public dispose(): void {
    this.tubeGeometry.dispose();
    this.starGeometry.dispose();
    for (const mesh of [...this.tubes.flat(), ...this.stars]) (mesh.material as THREE.Material).dispose();
  }
}
