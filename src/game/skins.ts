import { KaijuSkin, KaijuSpecies } from './types';

export const SKINS: KaijuSkin[] = [
  // Pyroclast
  {
    skinId: 'pyroclast_default',
    speciesId: 'pyroclast',
    name: 'Magma Clásico',
    bodyTint: '#ffffff',
    accentHex: '#ffb347',
    emissiveHex: '#ff3b00',
    unlockRequirementLabel: 'Disponible desde el inicio',
    unlockedByDefault: true,
  },
  {
    skinId: 'pyroclast_obsidian',
    speciesId: 'pyroclast',
    name: 'Obsidiana Solar',
    bodyTint: '#ffd28a',
    accentHex: '#fde047',
    emissiveHex: '#f59e0b',
    unlockRequirementLabel: 'Consigue 1 victoria',
  },
  {
    skinId: 'pyroclast_plasma',
    speciesId: 'pyroclast',
    name: 'Plasma Azul',
    bodyTint: '#a5d8ff',
    accentHex: '#38bdf8',
    emissiveHex: '#0284c7',
    unlockRequirementLabel: 'Completa el Modo Arcade',
  },

  // Mecha-Kong
  {
    skinId: 'mecha_kong_default',
    speciesId: 'mecha_kong',
    name: 'Cobalto Clásico',
    bodyTint: '#ffffff',
    accentHex: '#7ce8ff',
    emissiveHex: '#0ea5e9',
    unlockRequirementLabel: 'Disponible desde el inicio',
    unlockedByDefault: true,
  },
  {
    skinId: 'mecha_kong_gold',
    speciesId: 'mecha_kong',
    name: 'Titán Dorado',
    bodyTint: '#fde68a',
    accentHex: '#fbbf24',
    emissiveHex: '#d97706',
    unlockRequirementLabel: 'Derrumba 3 estructuras',
  },
  {
    skinId: 'mecha_kong_crimson',
    speciesId: 'mecha_kong',
    name: 'Prototipo Carmesí',
    bodyTint: '#fca5a5',
    accentHex: '#f87171',
    emissiveHex: '#dc2626',
    unlockRequirementLabel: 'Completa el Modo Arcade',
  },

  // Bramble Titan
  {
    skinId: 'bramble_titan_default',
    speciesId: 'bramble_titan',
    name: 'Esmeralda Clásico',
    bodyTint: '#ffffff',
    accentHex: '#98ffb0',
    emissiveHex: '#22c55e',
    unlockRequirementLabel: 'Disponible desde el inicio',
    unlockedByDefault: true,
  },
  {
    skinId: 'bramble_titan_frost',
    speciesId: 'bramble_titan',
    name: 'Escarcha Invernal',
    bodyTint: '#e0f2fe',
    accentHex: '#bae6fd',
    emissiveHex: '#38bdf8',
    unlockRequirementLabel: 'Consigue 2 victorias',
  },
  {
    skinId: 'bramble_titan_magma',
    speciesId: 'bramble_titan',
    name: 'Raíz Volcánica',
    bodyTint: '#fed7aa',
    accentHex: '#fb923c',
    emissiveHex: '#ea580c',
    unlockRequirementLabel: 'Completa el Modo Arcade',
  },

  // Cyber-Drake
  {
    skinId: 'cyber_drake_default',
    speciesId: 'cyber_drake',
    name: 'Cian Clásico',
    bodyTint: '#ffffff',
    accentHex: '#e2f7ff',
    emissiveHex: '#00e5ff',
    unlockRequirementLabel: 'Disponible desde el inicio',
    unlockedByDefault: true,
  },
  {
    skinId: 'cyber_drake_violet',
    speciesId: 'cyber_drake',
    name: 'Sombra Violeta',
    bodyTint: '#ddd6fe',
    accentHex: '#c084fc',
    emissiveHex: '#9333ea',
    unlockRequirementLabel: 'Alcanza un combo de 5×',
  },
  {
    skinId: 'cyber_drake_hyper',
    speciesId: 'cyber_drake',
    name: 'Oro Hiper-Sónico',
    bodyTint: '#fef08a',
    accentHex: '#fde047',
    emissiveHex: '#eab308',
    unlockRequirementLabel: 'Completa el Modo Arcade',
  },

  // Yeti Glacial
  {
    skinId: 'frost_yeti_default',
    speciesId: 'frost_yeti',
    name: 'Escarcha Clásica',
    bodyTint: '#ffffff',
    accentHex: '#e0f2fe',
    emissiveHex: '#38bdf8',
    unlockRequirementLabel: 'Disponible desde el inicio',
    unlockedByDefault: true,
  },
  {
    skinId: 'frost_yeti_aurora',
    speciesId: 'frost_yeti',
    name: 'Aurora Boreal',
    bodyTint: '#a7f3d0',
    accentHex: '#6ee7b7',
    emissiveHex: '#10b981',
    unlockRequirementLabel: 'Consigue 2 victorias',
  },
  {
    skinId: 'frost_yeti_blood',
    speciesId: 'frost_yeti',
    name: 'Hielo Carmesí',
    bodyTint: '#fecaca',
    accentHex: '#fda4af',
    emissiveHex: '#e11d48',
    unlockRequirementLabel: 'Completa el Modo Arcade',
  },

  // Kraken Abisal
  {
    skinId: 'abyss_kraken_default',
    speciesId: 'abyss_kraken',
    name: 'Abismo Clásico',
    bodyTint: '#ffffff',
    accentHex: '#38bdf8',
    emissiveHex: '#5eead4',
    unlockRequirementLabel: 'Disponible desde el inicio',
    unlockedByDefault: true,
  },
  {
    skinId: 'abyss_kraken_coral',
    speciesId: 'abyss_kraken',
    name: 'Bioluminiscente Coral',
    bodyTint: '#fbcfe8',
    accentHex: '#f472b6',
    emissiveHex: '#ec4899',
    unlockRequirementLabel: 'Alcanza un combo de 5×',
  },
  {
    skinId: 'abyss_kraken_void',
    speciesId: 'abyss_kraken',
    name: 'Soberano del Vacío',
    bodyTint: '#c7d2fe',
    accentHex: '#fde047',
    emissiveHex: '#6366f1',
    unlockRequirementLabel: 'Completa el Modo Arcade',
  },
];

export const DEFAULT_SKIN_IDS = SKINS.filter((s) => s.unlockedByDefault).map((s) => s.skinId);

export function getSkinsForSpecies(speciesId: KaijuSpecies['speciesId']): KaijuSkin[] {
  return SKINS.filter((s) => s.speciesId === speciesId);
}

export function getSkinById(skinId: string, speciesId: KaijuSpecies['speciesId']): KaijuSkin {
  return (
    SKINS.find((s) => s.skinId === skinId && s.speciesId === speciesId) ??
    SKINS.find((s) => s.speciesId === speciesId) ??
    SKINS[0]
  );
}
