import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const assetPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11c_rigged.glb');
const bytes = readFileSync(assetPath);
assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'Cabecera GLB inválida.');
assert.equal(bytes.readUInt32LE(4), 2, 'Se esperaba GLB 2.0.');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'Longitud GLB incorrecta.');
let offset = 12, gltf, binary;
while (offset < bytes.length) {
  const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4); offset += 8;
  const chunk = bytes.subarray(offset, offset + length); offset += length;
  if (type === 0x4e4f534a) gltf = JSON.parse(chunk.toString('utf8').trim());
  if (type === 0x004e4942) binary = chunk;
}
assert.ok(gltf && binary, 'Faltan chunks JSON/BIN.');
assert.equal(gltf.skins?.length, 1, 'Se requiere exactamente un skin.');
const skin = gltf.skins[0];
assert.equal(skin.name, 'Pyroclast_Armature_11C');
assert.equal(skin.joints.length, 40, 'El armature debe tener 40 joints semánticos.');
assert.equal(skin.extras?.stage, '11C');

const componentBytes = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
function readAccessor(index) {
  const a = gltf.accessors[index], v = gltf.bufferViews[a.bufferView];
  const comps = a.type === 'VEC4' ? 4 : a.type === 'VEC3' ? 3 : a.type === 'MAT4' ? 16 : 1;
  const size = componentBytes[a.componentType];
  const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const stride = v.byteStride ?? size * comps;
  const out = [];
  for (let i = 0; i < a.count; i++) {
    const row = [];
    for (let c = 0; c < comps; c++) {
      const at = start + i * stride + c * size;
      if (a.componentType === 5121) row.push(binary.readUInt8(at));
      else if (a.componentType === 5123) row.push(binary.readUInt16LE(at));
      else if (a.componentType === 5125) row.push(binary.readUInt32LE(at));
      else if (a.componentType === 5126) row.push(binary.readFloatLE(at));
    }
    out.push(row);
  }
  return out;
}

const meshNodes = gltf.nodes.filter((node) => node.mesh !== undefined);
assert.equal(meshNodes.length, 166, 'Se esperaban 166 piezas del modelo.');
let weightedVertices = 0, smoothTorsoBlendFound = false;
for (const node of meshNodes) {
  assert.equal(node.skin, 0, `La pieza ${node.name} no usa el skin del armature.`);
  const mesh = gltf.meshes[node.mesh];
  for (const primitive of mesh.primitives) {
    const attrs = primitive.attributes;
    assert.ok(attrs.JOINTS_0 !== undefined && attrs.WEIGHTS_0 !== undefined, `${node.name} no tiene pesos.`);
    const pos = gltf.accessors[attrs.POSITION];
    const jointsAccessor = gltf.accessors[attrs.JOINTS_0];
    const weightsAccessor = gltf.accessors[attrs.WEIGHTS_0];
    assert.equal(jointsAccessor.count, pos.count, `JOINTS_0 count incorrecto en ${node.name}.`);
    assert.equal(weightsAccessor.count, pos.count, `WEIGHTS_0 count incorrecto en ${node.name}.`);
    assert.equal(jointsAccessor.componentType, 5121, 'JOINTS_0 debe usar UNSIGNED_BYTE.');
    assert.equal(weightsAccessor.componentType, 5121, 'WEIGHTS_0 debe usar UNSIGNED_BYTE.');
    assert.equal(weightsAccessor.normalized, true, 'WEIGHTS_0 debe ser normalized.');
    const joints = readAccessor(attrs.JOINTS_0), weights = readAccessor(attrs.WEIGHTS_0);
    for (let i = 0; i < joints.length; i++) {
      assert.ok(joints[i].every((j) => j < skin.joints.length), `Joint index fuera de rango en ${node.name}.`);
      assert.equal(weights[i].reduce((a,b) => a+b, 0), 255, `Los pesos no suman 1 en ${node.name}.`);
      if (node.name === 'Torso_Sculpted_Base' && weights[i][1] > 0) smoothTorsoBlendFound = true;
    }
    weightedVertices += pos.count;
  }
}
assert.ok(smoothTorsoBlendFound, 'El torso principal debe tener al menos dos influencias por vértice en las zonas de transición.');

// Validate inverse bind matrices against the rest-pose hierarchy.
const ibmAccessor = readAccessor(skin.inverseBindMatrices);
assert.equal(ibmAccessor.length, skin.joints.length);
const jointSet = new Set(skin.joints);
assert.ok(jointSet.has(skin.skeleton), 'El nodo skeleton debe formar parte de joints.');
const nodeByIndex = gltf.nodes;
function translationMatrix(t = [0,0,0]) {
  return [[1,0,0,t[0]],[0,1,0,t[1]],[0,0,1,t[2]],[0,0,0,1]];
}
function mul(a,b) {
  const r = Array.from({length:4},()=>Array(4).fill(0));
  for(let i=0;i<4;i++) for(let j=0;j<4;j++) for(let k=0;k<4;k++) r[i][j]+=a[i][k]*b[k][j];
  return r;
}
const worldCache = new Map();
function worldMatrix(index) {
  if (worldCache.has(index)) return worldCache.get(index);
  const node = nodeByIndex[index];
  const local = node.matrix ? (() => {
    const m = Array.from({length:4},(_,r)=>Array.from({length:4},(_,c)=>node.matrix[c*4+r])); return m;
  })() : translationMatrix(node.translation);
  let parent = -1;
  for (let i=0;i<nodeByIndex.length;i++) if ((nodeByIndex[i].children ?? []).includes(index)) { parent=i; break; }
  const world = parent >= 0 ? mul(worldMatrix(parent), local) : local;
  worldCache.set(index, world); return world;
}
let maxRestError = 0;
for (let i=0;i<skin.joints.length;i++) {
  const world = worldMatrix(skin.joints[i]);
  const flat = ibmAccessor[i];
  const inv = Array.from({length:4},(_,r)=>Array.from({length:4},(_,c)=>flat[c*4+r]));
  const identity = mul(world, inv);
  for(let r=0;r<4;r++) for(let c=0;c<4;c++) maxRestError=Math.max(maxRestError,Math.abs(identity[r][c]-(r===c?1:0)));
}
assert.ok(maxRestError < 1e-5, `Inverse bind matrices no conservan la pose de reposo (${maxRestError}).`);

const manifest = readFileSync(resolve(root, 'src/game/models/productionAssetManifest.ts'), 'utf8');
assert.ok(manifest.includes('rigSourceGlbUrl') && manifest.includes('pyroclast_stage11c_rigged.glb') && manifest.includes('pyroclast_stage11f_coherent_runtime.glb') && manifest.includes("stage: '11F'") && manifest.includes('rigged: true'), 'El manifiesto 11F debe conservar el asset riggeado fuente 11C.');
const rigSource = readFileSync(resolve(root, 'src/game/models/pyroclastRigDefinition.ts'), 'utf8');
assert.ok(rigSource.includes("'Tail_Tip'") && rigSource.includes("'Jaw'") && rigSource.includes('jointCount: 40'), 'Contrato semántico del rig incompleto.');
console.log(`Pyroclast 11C rig OK: ${skin.joints.length} joints, ${meshNodes.length} piezas, ${weightedVertices.toLocaleString('en-US')} vértices ponderados.`);
console.log(`Pesos normalizados, blend del torso e inverse bind matrices validados (error máximo ${maxRestError.toExponential(2)}).`);
console.log(`GLB ${(statSync(assetPath).size / 1024 / 1024).toFixed(2)} MB; Blender-ready, runtime integration advanced in 11E.`);
