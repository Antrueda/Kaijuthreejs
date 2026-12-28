// Joins Pyroclast's 166 skinned pieces into one mesh per material and simplifies them.
// The source has no normals on purpose: three.js then shades it flat, which gives the rocky look.
// Uses packages the game does not need. Install them without saving, then run:
//   npm i --no-save @gltf-transform/core @gltf-transform/functions meshoptimizer
//   node scripts/optimize-pyroclast.mjs
import { NodeIO } from '@gltf-transform/core';
import { dedup, joinPrimitives, prune, simplifyPrimitive, unpartition, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const dir = new URL('../public/assets/kaiju/pyroclast/', import.meta.url).pathname;
const [input, output, ratio, error] = [
  process.argv[2] ?? `${dir}pyroclast_stage11f_11i4_flexible.glb`,
  process.argv[3] ?? `${dir}pyroclast_optimized.glb`,
  Number(process.argv[4] ?? 0.24),
  Number(process.argv[5] ?? 0.01),
];

const io = new NodeIO();
const doc = await io.read(input);
const root = doc.getRoot();
await MeshoptSimplifier.ready;

const groups = new Map();
const pieces = root.listNodes().filter((node) => node.getMesh());
const [skin, parent] = [pieces[0].getSkin(), pieces[0].getParentNode()];
for (const node of pieces) {
  if (node.getSkin() !== skin) throw new Error(`${node.getName()} uses another skin`);
  for (const prim of node.getMesh().listPrimitives()) {
    weldPrimitive(prim);
    // Small pieces already are cheap; simplifying them would only break their shape.
    if (prim.getIndices().getCount() / 3 > 300) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error });
    const material = prim.getMaterial();
    if (!groups.has(material)) groups.set(material, []);
    groups.get(material).push(prim);
  }
}
for (const [material, prims] of groups) {
  const mesh = doc.createMesh(`Pyroclast_${material.getName()}`).addPrimitive(joinPrimitives(prims));
  parent.addChild(doc.createNode(mesh.getName()).setMesh(mesh).setSkin(skin));
}
for (const node of pieces) node.dispose();
await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), dedup(), unpartition());
await io.write(output, doc);
const triangles = root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
console.log(`${root.listMeshes().length} mallas, ${triangles} triángulos, ${root.listAnimations().length} clips`);
