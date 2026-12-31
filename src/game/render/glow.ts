import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (body: string, uniforms: Record<string, THREE.IUniform>, options: THREE.ShaderMaterialParameters = {}) =>
  new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms, vertexShader, depthTest: false, depthWrite: false, ...options,
    fragmentShader: `uniform sampler2D uImage; uniform vec2 uStep; varying vec2 vUv; void main() { ${body} }`,
  }));

/**
 * Halo around what is both bright and coloured: lava, beams, crystals. It is added over the finished picture, so
 * everything else keeps its exact look, and white fur in the sun does not shine. Only for the top quality level.
 */
export class Glow {
  private picture = new THREE.FramebufferTexture(1, 1);
  private readonly small = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
  private readonly image: THREE.IUniform = { value: null };
  private readonly step: THREE.IUniform = { value: new THREE.Vector2() };
  private readonly pick = pass(`
    vec3 sum = vec3(0.0);
    for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) {
      vec3 c = texture2D(uImage, vUv + (vec2(x, y) * 2.0 - 1.0) * uStep).rgb;
      float top = max(c.r, max(c.g, c.b));
      sum += c * smoothstep(0.72, 1.0, top) * smoothstep(0.35, 0.75, top - min(c.r, min(c.g, c.b)));
    }
    gl_FragColor = vec4(sum * 0.25, 1.0);`, { uImage: this.image, uStep: this.step });
  private readonly blur = pass(`
    vec3 sum = texture2D(uImage, vUv).rgb * 0.2; float w = 0.2;
    for (int i = 1; i <= 6; i++) { float k = exp(-float(i * i) / 14.0) * 0.2; w += 2.0 * k;
      sum += k * (texture2D(uImage, vUv + uStep * float(i)).rgb + texture2D(uImage, vUv - uStep * float(i)).rgb); }
    gl_FragColor = vec4(sum / w, 1.0);`, { uImage: this.image, uStep: this.step });
  private readonly add = pass('gl_FragColor = vec4(texture2D(uImage, vUv).rgb * 0.75, 1.0);', { uImage: this.image, uStep: this.step },
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  private readonly size = new THREE.Vector2();

  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  /** Call right after drawing the scene on screen. */
  render(): void {
    const { width, height } = this.renderer.getDrawingBufferSize(this.size);
    if (this.picture.image.width !== width || this.picture.image.height !== height) {
      this.picture.dispose();
      this.picture = new THREE.FramebufferTexture(width, height);
      for (const target of this.small) target.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
    }
    const { autoClear } = this.renderer;
    this.renderer.autoClear = false;
    this.renderer.copyFramebufferToTexture(this.picture);
    const [a, b] = this.small;
    this.draw(this.pick, this.picture, a, 1 / width, 1 / height);
    // The second round, wider, turns the first into a soft halo.
    for (const spread of [1, 2.5]) {
      this.draw(this.blur, a.texture, b, spread / a.width, 0);
      this.draw(this.blur, b.texture, a, 0, spread / a.height);
    }
    this.draw(this.add, a.texture, null, 0, 0);
    this.renderer.autoClear = autoClear;
  }

  private draw(quad: FullScreenQuad, image: THREE.Texture, target: THREE.WebGLRenderTarget | null, x: number, y: number): void {
    this.image.value = image;
    this.step.value.set(x, y);
    this.renderer.setRenderTarget(target);
    quad.render(this.renderer);
  }

  dispose(): void {
    this.picture.dispose();
    for (const target of this.small) target.dispose();
    for (const quad of [this.pick, this.blur, this.add]) {
      (quad.material as THREE.Material).dispose();
      quad.dispose();
    }
  }
}
