import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import ts from 'typescript';
import * as THREE from 'three';

const root = resolve(new URL('..', import.meta.url).pathname);
const sourcePath = resolve(root, 'src/game/models/pyroclastProduction.ts');
const tempPath = resolve(root, 'src/game/models/.pyroclastProduction.verify.mjs');
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
writeFileSync(tempPath, compiled);

try {
  const { buildPyroclastProductionModel } = await import(`${pathToFileURL(tempPath).href}?v=${Date.now()}`);
  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.4, 0);
  bodyGroup.add(headGroup);
  const groups = {
    leftArm: new THREE.Group(), rightArm: new THREE.Group(),
    leftLeg: new THREE.Group(), rightLeg: new THREE.Group(),
  };
  const secondaryMotion = [];
  const disposables = [];
  const materials = {
    obsidian: new THREE.MeshStandardMaterial({ color: 0x211d1c }),
    plate: new THREE.MeshStandardMaterial({ color: 0x3a2a26 }),
    magma: new THREE.MeshStandardMaterial({ color: 0xff6418, emissive: 0xff3b08, emissiveIntensity: 2 }),
  };
  const model = buildPyroclastProductionModel({
    bodyGroup, headGroup, ...groups, materials, secondaryMotion, disposables,
  });

  assert.ok(bodyGroup.children.includes(groups.leftArm) && bodyGroup.children.includes(groups.rightArm), 'los brazos deben permanecer bajo sus pivotes');
  assert.ok(bodyGroup.children.includes(groups.leftLeg) && bodyGroup.children.includes(groups.rightLeg), 'las piernas deben permanecer bajo sus pivotes');
  assert.equal(model.jawGroup.parent, headGroup, 'la mandíbula debe estar unida a la cabeza');
  assert.equal(model.tail.parent, bodyGroup, 'la cola debe estar unida al cuerpo');
  let meshCount = 0;
  bodyGroup.traverse((node) => { if (node.isMesh) meshCount++; });
  assert.ok(meshCount >= 120, `se esperaba un modelo de alta densidad, se encontraron ${meshCount} mallas`);
  assert.ok(secondaryMotion.length >= 10, 'las placas deben conservar movimiento secundario acotado');
  const bounds = new THREE.Box3().setFromObject(bodyGroup);
  const size = bounds.getSize(new THREE.Vector3());
  assert.ok(size.y > 2.7 && size.x > 2.2 && size.z > 2.7, 'la silueta debe conservar escala jugable y presencia de cola');
  assert.ok(bounds.min.y > -0.12, 'los pies no deben penetrar demasiado en el suelo');
  console.log(`Pyroclast runtime 11A OK: ${meshCount} meshes, ${secondaryMotion.length} secondary pivots, bounds ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)}.`);
} finally {
  try { unlinkSync(tempPath); } catch {}
}
