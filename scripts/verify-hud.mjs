// The fighter card stays quiet when nothing happens and shows the most urgent thing when something does.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const { getUrgentMeter, getNotes } = await vite.ssrLoadModule('/src/components/FighterHUDCard.tsx');
  const { CombatState } = await vite.ssrLoadModule('/src/game/types.ts');
  const calm = {
    combatState: CombatState.NORMAL, shieldHealth: 100, maxShieldHealth: 100, dashEnergy: 100, maxDashEnergy: 100,
    staggerMeter: 0, activeBalance: 100, activeRagdollMode: 'balanced', comboCount: 0, airComboCount: 0,
    activeStatus: null, statusRemaining: 0, frostLayers: 0, overdrive: 0, rooted: false, snareRemaining: 0, heat: 0,
    heatState: 'warming', recoveryAvailable: true, shieldBuffRemaining: 0, reflectShieldRemaining: 0, advantageLabel: null, ledgeHangRemaining: 0,
  };
  const label = (f) => getUrgentMeter({ ...calm, ...f })?.label;
  const texts = (f) => getNotes({ ...calm, ...f }).map((n) => n.text);

  assert.equal(label({}), undefined);
  assert.deepEqual(texts({}), []);
  assert.equal(label({ dashEnergy: 20 }), 'DASH');
  assert.equal(label({ dashEnergy: 20, staggerMeter: 80 }), 'ATURDIMIENTO');
  assert.equal(label({ dashEnergy: 20, staggerMeter: 80, shieldHealth: 30 }), 'ESCUDO');
  assert.equal(label({ shieldHealth: 30, isGrappled: true, grappleEscapePercent: 40 }), 'ESCAPE');
  assert.equal(label({ isGrappled: true, eliminated: true }), undefined);
  assert.deepEqual(texts({ id: 'player', nearRubble: true, activeStatus: 'burn', statusRemaining: 2, comboCount: 3 }), ['3×', 'Quemadura 2.0s', 'F: Escombro']);
  console.log('HUD: 8/8 comprobaciones superadas.');
} finally {
  await vite.close();
}
