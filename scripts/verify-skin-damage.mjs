// Marks open where the blow lands, fade as the kaiju heals and are gone when it comes back.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/game/render/skinDamage.ts', import.meta.url), 'utf8');
const built = new URL(`./.skin-damage-${process.pid}.mjs`, import.meta.url);
writeFileSync(built, ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText);
try {
  const { SkinDamage } = await import(built.href);
  const { ShaderLib, UniformsUtils } = await import('three');
  for (const prefix of ['Pyroclast', 'MechaKong', 'FrostYeti', 'BrambleTitan', 'CyberDrake', 'AbyssKraken']) {
    const damage = new SkinDamage(prefix);
    const material = { name: 'Hide' };
    damage.apply(material);
    const { vertexShader, fragmentShader, uniforms } = ShaderLib.standard;
    const shader = { vertexShader, fragmentShader, uniforms: UniformsUtils.clone(uniforms) };
    material.onBeforeCompile(shader);
    for (const part of ['vSkinAt = position', 'uBurn, wound', 'uCutLight.y', 'uCutLight.x * cut']) {
      assert((shader.vertexShader + shader.fragmentShader).includes(part), `${prefix}: "${part}" is missing from the shader`);
    }
    const [lower, torso, head] = [0, 1, 2].map((i) => () => shader.uniforms.uWear.value.getComponent(i));
    damage.update(40, 'head');
    assert(head() > torso() && torso() === lower() && lower() > 0, `${prefix}: the head should be the most marked`);
    const before = head();
    damage.update(10, 'torso');
    assert(head() < before && head() > torso(), `${prefix}: healing should fade the marks where they are`);
    damage.update(0, 'torso');
    assert(head() === 0 && torso() === 0 && lower() === 0, `${prefix}: a new life should start clean`);
    damage.update(999, 'lower');
    assert(lower() <= 1 && head() <= 1, `${prefix}: wear goes past its limit`);
    const eyes = { name: 'Eyes Glow' };
    damage.apply(eyes);
    assert(!eyes.onBeforeCompile, `${prefix}: the eyes should stay clean`);
  }
} finally {
  rmSync(built, { force: true });
}
console.log('Skin damage: zones, healing, clean start and shader parts verified for six kaijus.');
