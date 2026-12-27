import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = resolve(new URL('..', import.meta.url).pathname);
const assetPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11b_textured.glb');
const textureDir = resolve(root, 'public/assets/kaiju/pyroclast/textures');
const expectedTextures = [
  'obsidian_basecolor.png', 'obsidian_normal.png', 'obsidian_roughness.png', 'obsidian_emissive.png',
  'basalt_basecolor.png', 'basalt_normal.png', 'basalt_roughness.png',
];

const bytes = readFileSync(assetPath);
assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'Cabecera GLB inválida.');
assert.equal(bytes.readUInt32LE(4), 2, 'Se esperaba GLB 2.0.');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'La longitud declarada del GLB no coincide.');
const jsonLength = bytes.readUInt32LE(12);
assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, 'El primer chunk GLB debe ser JSON.');
const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
assert.ok((gltf.meshes?.length ?? 0) >= 150, 'Faltan mallas de Pyroclast.');
assert.ok((gltf.textures?.length ?? 0) >= 7, 'El GLB debe incluir las siete texturas PBR.');
assert.ok((gltf.images?.length ?? 0) >= 7, 'El GLB debe incrustar las siete imágenes PBR.');
assert.ok(gltf.materials.some((m) => m.name?.includes('Obsidian') && m.normalTexture && m.emissiveTexture && m.pbrMetallicRoughness?.baseColorTexture && m.pbrMetallicRoughness?.metallicRoughnessTexture), 'El material de obsidiana requiere albedo, normal, roughness/metallic y emissive.');
assert.ok(gltf.materials.some((m) => m.name?.includes('Basalt') && m.normalTexture && m.pbrMetallicRoughness?.baseColorTexture && m.pbrMetallicRoughness?.metallicRoughnessTexture), 'El material de basalto requiere albedo, normal y roughness/metallic.');
const texturedPrimitives = (gltf.meshes ?? []).flatMap((mesh) => mesh.primitives ?? []).filter((primitive) => primitive.attributes?.TEXCOORD_0 !== undefined);
assert.ok(texturedPrimitives.length >= 140, 'La mayoría de las piezas deben tener UVs.');
for (const name of expectedTextures) {
  const path = resolve(textureDir, name);
  const image = readFileSync(path);
  assert.equal(image.toString('ascii', 1, 4), 'PNG', `${name} no es PNG válido.`);
  assert.ok(image.length > 100_000, `${name} parece incompleta.`);
  assert.equal(image.readUInt32BE(16), 1024, `${name} debe tener 1024 px de ancho.`);
  assert.equal(image.readUInt32BE(20), 1024, `${name} debe tener 1024 px de alto.`);
}
const runtimeSource = readFileSync(resolve(root, 'src/game/kaijuModels.ts'), 'utf8');
assert.ok(runtimeSource.includes('getPyroclastSurfaceTextures'), 'No se encontró el loader PBR de Pyroclast.');
assert.ok(runtimeSource.includes('obsidianEmissive') && runtimeSource.includes('basaltNormal'), 'No se conectaron los mapas de obsidiana y basalto.');
const shaderSource = readFileSync(resolve(root, 'src/game/shaders.ts'), 'utf8');
assert.ok(shaderSource.includes('emissiveMap: opts.emissiveMap ?? null'), 'El material físico no acepta emissiveMap.');
const manifest = readFileSync(resolve(root, 'src/game/models/productionAssetManifest.ts'), 'utf8');
assert.ok(manifest.includes('pyroclast_stage11c_rigged.glb') && manifest.includes('pyroclast_stage11e_runtime.glb') && manifest.includes('pyroclast_stage11f_coherent_runtime.glb') && manifest.includes("stage: '11F'"), 'El manifiesto 11F debe conservar las fuentes 11C/11E y apuntar al runtime coherente.');
console.log(`Model 11B OK: ${gltf.meshes.length} mallas, ${gltf.textures.length} texturas GLB, ${texturedPrimitives.length} primitivas con UV y ${expectedTextures.length} mapas PNG 1024².`);
console.log(`GLB ${(statSync(assetPath).size / 1024 / 1024).toFixed(2)} MB; materiales PBR y conexión runtime verificadas.`);
