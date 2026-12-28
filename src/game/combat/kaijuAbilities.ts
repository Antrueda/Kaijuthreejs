import type { KaijuSpecies } from '../types';

export interface KaijuAbilityProfile {
  specialName: string;
  specialCooldown: number;
  combatRole: string;
  ultimateStyle: string;
  projectileSpeed: number;
  verticalSpeed: number;
  gravityScale: number;
  damage: number;
  knockback: number;
  shieldMult: number;
  radius: number;
  lifetime: number;
  projectileCount: 1 | 2;
}

/**
 * First-pass balance sheet. Values are intentionally centralized so future
 * playtest changes do not require editing the rendering branches in engine.ts.
 * Damage is per projectile; Cyber Drake fires two lighter projectiles.
 */
export const KAIJU_ABILITY_PROFILES: Record<KaijuSpecies['speciesId'], KaijuAbilityProfile> = {
  pyroclast: {
    specialName: 'Meteoro de Magma', specialCooldown: 1.18,
    combatRole: 'Artillería pesada', ultimateStyle: 'Explosión volcánica',
    projectileSpeed: 18, verticalSpeed: 2.2, gravityScale: 0.22,
    damage: 13, knockback: 14, shieldMult: 1.25, radius: 1, lifetime: 3.4, projectileCount: 1,
  },
  mecha_kong: {
    specialName: 'Arco Tesla', specialCooldown: 1.14,
    combatRole: 'Presión eléctrica', ultimateStyle: 'Sobrecarga EMP',
    projectileSpeed: 27, verticalSpeed: 0, gravityScale: 0,
    damage: 11, knockback: 12, shieldMult: 1.65, radius: 0.85, lifetime: 2.8, projectileCount: 1,
  },
  bramble_titan: {
    specialName: 'Espora Bio-Tóxica', specialCooldown: 1.2,
    combatRole: 'Control de zona', ultimateStyle: 'Dominio de raíces',
    projectileSpeed: 19.5, verticalSpeed: 7.2, gravityScale: 0.72,
    damage: 10, knockback: 10, shieldMult: 1.15, radius: 0.85, lifetime: 3.4, projectileCount: 1,
  },
  cyber_drake: {
    specialName: 'Doble Orbe Cian', specialCooldown: 0.86,
    combatRole: 'Hostigamiento veloz', ultimateStyle: 'Asalto supersónico',
    projectileSpeed: 30, verticalSpeed: 0, gravityScale: 0,
    damage: 7, knockback: 8.5, shieldMult: 1, radius: 0.65, lifetime: 2.4, projectileCount: 2,
  },
  frost_yeti: {
    specialName: 'Lanza de Hielo', specialCooldown: 1.12,
    combatRole: 'Control y defensa', ultimateStyle: 'Tormenta glacial',
    projectileSpeed: 28, verticalSpeed: 0.3, gravityScale: 0.05,
    damage: 10, knockback: 11, shieldMult: 1.4, radius: 0.82, lifetime: 2.8, projectileCount: 1,
  },
  abyss_kraken: {
    specialName: 'Orbe de Tinta Abisal', specialCooldown: 1.2,
    combatRole: 'Alcance y debilitación', ultimateStyle: 'Furia abisal',
    projectileSpeed: 21.5, verticalSpeed: 5, gravityScale: 0.52,
    damage: 11, knockback: 11, shieldMult: 1.25, radius: 0.9, lifetime: 3.3, projectileCount: 1,
  },
};

export function getKaijuAbilityProfile(speciesId: KaijuSpecies['speciesId']): KaijuAbilityProfile {
  return KAIJU_ABILITY_PROFILES[speciesId];
}

/** Sanity checks used by the balance verification script and future tests. */
export function validateKaijuAbilityProfiles(
  profiles: Record<KaijuSpecies['speciesId'], KaijuAbilityProfile> = KAIJU_ABILITY_PROFILES,
): string[] {
  const errors: string[] = [];
  for (const [id, profile] of Object.entries(profiles)) {
    for (const key of ['specialCooldown', 'projectileSpeed', 'gravityScale', 'damage', 'knockback', 'shieldMult', 'radius', 'lifetime'] as const) {
      const value = profile[key];
      if (!Number.isFinite(value) || value < 0) errors.push(`${id}.${key} debe ser un número finito no negativo`);
    }
    if (profile.specialCooldown < 0.65 || profile.specialCooldown > 2.0) errors.push(`${id}.specialCooldown fuera del rango de balance`);
    if (profile.damage > 20 || profile.knockback > 20) errors.push(`${id}: daño o retroceso excesivo`);
    if (profile.projectileCount !== 1 && profile.projectileCount !== 2) errors.push(`${id}.projectileCount no válido`);
  }
  return errors;
}
