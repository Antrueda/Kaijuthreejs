import * as THREE from 'three';

/**
 * What the kaijus reflect: the arena around them plus its sun. The cube map alone is too dark (its lights are clipped to
 * the picture) and takes the colour of the biggest wall, so it is levelled to a fixed, nearly neutral light.
 */
export class ArenaEnvironment {
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly scene = new THREE.Scene();
  private readonly material: THREE.ShaderMaterial;
  private target: THREE.WebGLRenderTarget | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uArena: { value: null }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uRimDir: { value: new THREE.Vector3(0, 1, 0) }, uRim: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform samplerCube uArena; uniform vec3 uSunDir, uSun, uRimDir, uRim; varying vec3 vDir;
        const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
        vec3 face(vec3 d) { return textureLod(uArena, d, 9.0).rgb; }
        void main() {
          vec3 d = normalize(vDir);
          vec3 mean = (face(vec3(1,0,0)) + face(vec3(-1,0,0)) + face(vec3(0,1,0)) + face(vec3(0,-1,0)) + face(vec3(0,0,1)) + face(vec3(0,0,-1))) / 6.0;
          vec3 seen = texture(uArena, d).rgb * 0.62 / max(vec3(0.02), mix(mean, vec3(dot(mean, LUMA)), 0.3));
          vec3 color = mix(vec3(dot(seen, LUMA)), seen, 0.75);
          color += mix(vec3(1.0), uSun, 0.35) * 9.0 * smoothstep(0.93, 0.97, dot(d, uSunDir));
          color += mix(vec3(1.0), uRim, 0.6) * 5.0 * smoothstep(0.90, 0.96, dot(d, uRimDir));
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.material));
  }

  get texture(): THREE.Texture | null {
    return this.target?.texture ?? null;
  }

  update(arena: THREE.Texture, sun: THREE.DirectionalLight, rim: THREE.DirectionalLight): void {
    const { uArena, uSunDir, uSun, uRimDir, uRim } = this.material.uniforms;
    uArena.value = arena;
    uSunDir.value.copy(sun.position).normalize();
    uSun.value.copy(sun.color);
    uRimDir.value.copy(rim.position).normalize();
    uRim.value.copy(rim.color);
    const previous = this.target;
    this.target = this.pmrem.fromScene(this.scene, 0.02, 0.1, 100);
    previous?.dispose();
  }

  dispose(): void {
    this.target?.dispose();
    this.pmrem.dispose();
    this.material.dispose();
    (this.scene.children[0] as THREE.Mesh).geometry.dispose();
  }
}
