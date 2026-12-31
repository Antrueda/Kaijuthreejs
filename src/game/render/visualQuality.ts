export interface AdaptiveVisualSettings {
  pixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowMapType: 'pcf' | 'pcf-soft';
  effectScale: number;
  secondaryMotionScale: number;
  reflectionScale: number;
  rimLightScale: number;
  glow: boolean;
}

/** Stable renderer/material workload presets used by the adaptive quality loop. */
export function getAdaptiveVisualSettings(
  level: 0 | 1 | 2,
  softwareGl: boolean,
  devicePixelRatio: number,
): AdaptiveVisualSettings {
  const deviceRatio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const levelSettings: Record<0 | 1 | 2, Omit<AdaptiveVisualSettings, 'pixelRatio'>> = {
    0: { shadowsEnabled: false, shadowMapSize: 512, shadowMapType: 'pcf', effectScale: 0.42, secondaryMotionScale: 0.58, reflectionScale: 0.72, rimLightScale: 0.72, glow: false },
    1: { shadowsEnabled: true, shadowMapSize: 1024, shadowMapType: 'pcf-soft', effectScale: 0.7, secondaryMotionScale: 0.82, reflectionScale: 0.9, rimLightScale: 0.9, glow: false },
    2: { shadowsEnabled: true, shadowMapSize: 2048, shadowMapType: 'pcf-soft', effectScale: softwareGl ? 0.55 : 1, secondaryMotionScale: softwareGl ? 0.68 : 1, reflectionScale: softwareGl ? 0.74 : 1, rimLightScale: softwareGl ? 0.78 : 1, glow: !softwareGl },
  };
  const selected = levelSettings[level];
  const pixelRatioCap = level === 0 ? 0.85 : level === 1 ? 1.25 : 2;
  return {
    ...selected,
    shadowsEnabled: selected.shadowsEnabled && !softwareGl,
    shadowMapSize: softwareGl ? 0 : selected.shadowMapSize,
    pixelRatio: softwareGl ? 1 : Math.min(deviceRatio, pixelRatioCap),
  };
}
