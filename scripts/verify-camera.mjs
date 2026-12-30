// Every fighter stays inside the part of the window that the HUD cards leave free, anywhere in the arena.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const { calculateDynamicCameraFrame, FIGHT_FOV } = await vite.ssrLoadModule('/src/game/camera/dynamicCamera.ts');
  const { PerspectiveCamera, Vector3 } = await vite.ssrLoadModule('three');
  let checked = 0;
  const check = (fighters, aspect, hudFraction, hudTopFraction = 0) => {
    const frame = calculateDynamicCameraFrame(fighters, 42, { aspect, hudFraction, hudTopFraction });
    const camera = new PerspectiveCamera(FIGHT_FOV, aspect, 0.1, 420);
    camera.position.set(frame.x, frame.y, frame.z);
    camera.lookAt(frame.lookX, frame.lookY, frame.lookZ);
    camera.updateMatrixWorld();
    for (const f of fighters) for (const dx of [-2.2, 2.2]) for (const dy of [0, 4.6]) {
      const p = new Vector3(f.x + dx, f.y + dy, f.z).project(camera);
      const where = JSON.stringify({ fighters, aspect, hudFraction, x: p.x, y: p.y });
      assert.ok(p.y > -1 + 2 * hudFraction, `tapado por las barras: ${where}`);
      assert.ok(p.y < 1 - 2 * Math.max(0.05, hudTopFraction) && Math.abs(p.x) < 1, `fuera de la ventana: ${where}`);
      checked += 1;
    }
  };
  const spots = [-29, -15, 0, 15, 29];
  for (const aspect of [16 / 9, 2515 / 1308]) for (const hud of [0, 0.12, 0.31]) {
    for (const ax of spots) for (const az of spots) for (const bx of spots) for (const bz of spots) for (const by of [0, 8]) {
      check([{ x: ax, y: 0, z: az }, { x: bx, y: by, z: bz }], aspect, hud);
    }
    check([{ x: -29, y: 0, z: 29 }, { x: 29, y: 0, z: 29 }, { x: 0, y: 0, z: 0 }, { x: 29, y: 0, z: -29 }], aspect, hud);
  }
  // A phone held sideways has the cards over half of the window.
  check([{ x: -3, y: 0, z: 29 }, { x: 3, y: 0, z: 29 }], 844 / 390, 0.53);
  // The phone layout: cards at the top, buttons at the bottom.
  for (const x of [3, 15]) for (const z of [-20, 0, 20]) check([{ x: -x, y: 0, z }, { x, y: 0, z }], 844 / 340, 0.1, 0.27);
  check([{ x: -6, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }], 390 / 700, 0.33, 0.2);
  // A kaiju flying out must not send the camera away or give it invalid numbers.
  const far = calculateDynamicCameraFrame([{ x: 0, y: 0, z: 29 }, { x: 400, y: -90, z: 400 }], 42, { aspect: 0.46, hudFraction: 0.9 });
  assert.ok([far.x, far.y, far.z, far.lookX, far.lookY, far.lookZ].every((v) => Number.isFinite(v) && Math.abs(v) < 130), JSON.stringify(far));
  console.log(`Cámara: ${checked} puntos libres de las barras.`);
} finally {
  await vite.close();
}
