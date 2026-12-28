import portraitPyroclast from '../assets/images/portrait_pyroclast_1798269031362.jpg';
import portraitMechaKong from '../assets/images/portrait_mecha_kong_1798269031732.jpg';
import portraitBrambleTitan from '../assets/images/portrait_bramble_titan_1798269032087.jpg';
import portraitCyberDrake from '../assets/images/portrait_cyber_drake_1798269032583.jpg';
import portraitFrostYeti from '../assets/images/portrait_frost_yeti_1798275183119.jpg';
import portraitAbyssKraken from '../assets/images/portrait_abyss_kraken_1798275183740.jpg';
import { KaijuMutation, KaijuSpecies, MutationEffectType } from './types';

export const ROSTER: KaijuSpecies[] = [
  {
    speciesId: 'pyroclast',
    monsterName: 'Pyroclast',
    archetype: 'Heavy Brawler',
    baseWeight: 125.0,
    attackPower: 0.94,
    walkSpeed: 12.0,
    jumpVelocity: 13.0,
    airControl: 0.68,
    primaryColor: '#ff590d',
    accentColor: '#ffb347',
    portraitSrc: portraitPyroclast,
    unlockedByDefault: true,
  },
  {
    speciesId: 'mecha_kong',
    monsterName: 'Mecha-Kong',
    archetype: 'Electric Grappler',
    baseWeight: 115.0,
    attackPower: 0.95,
    walkSpeed: 13.2,
    jumpVelocity: 14.0,
    airControl: 0.74,
    primaryColor: '#26a6ff',
    accentColor: '#7ce8ff',
    portraitSrc: portraitMechaKong,
    unlockedByDefault: true,
  },
  {
    speciesId: 'bramble_titan',
    monsterName: 'Bramble Titan',
    archetype: 'Bio Tank',
    attackPower: 1.02,
    baseWeight: 135.0,
    walkSpeed: 10.8,
    jumpVelocity: 12.6,
    airControl: 0.62,
    primaryColor: '#33e64d',
    accentColor: '#98ffb0',
    portraitSrc: portraitBrambleTitan,
    unlockedByDefault: true,
  },
  {
    speciesId: 'cyber_drake',
    monsterName: 'Cyber-Drake',
    archetype: 'Aerial Zoner',
    baseWeight: 92.0,
    walkSpeed: 15.2,
    jumpVelocity: 15.6,
    airControl: 0.9,
    attackPower: 1.27,
    primaryColor: '#1af2ff',
    accentColor: '#e2f7ff',
    portraitSrc: portraitCyberDrake,
    unlockedByDefault: true,
  },
  {
    speciesId: 'frost_yeti',
    monsterName: 'Yeti Glacial',
    archetype: 'Arctic Bruiser',
    baseWeight: 130.0,
    attackPower: 1.06,
    walkSpeed: 11.8,
    jumpVelocity: 13.4,
    airControl: 0.68,
    primaryColor: '#7dd3fc',
    accentColor: '#e0f2fe',
    portraitSrc: portraitFrostYeti,
    unlockedByDefault: true,
  },
  {
    speciesId: 'abyss_kraken',
    monsterName: 'Kraken Abisal',
    archetype: 'Abyss Controller',
    baseWeight: 112.0,
    attackPower: 1.02,
    walkSpeed: 12.8,
    jumpVelocity: 14.2,
    airControl: 0.82,
    primaryColor: '#c084fc',
    accentColor: '#38bdf8',
    portraitSrc: portraitAbyssKraken,
    unlockedByDefault: true,
  },
];

export const MUTATIONS: KaijuMutation[] = [
  {
    mutationId: 'boost_knockback',
    title: 'Fuerza Sísmica',
    description: 'Aumenta en 25% el empuje de todos tus ataques cuerpo a cuerpo y especiales.',
    effectType: MutationEffectType.BOOST_KNOCKBACK,
    magnitude: 1.25,
  },
  {
    mutationId: 'super_armor_weight',
    title: 'Densidad Titán',
    description: 'Añade +35 de peso efectivo para resistir lanzamientos enemigos.',
    effectType: MutationEffectType.SUPER_ARMOR_WEIGHT,
    magnitude: 35.0,
  },
  {
    mutationId: 'building_demolisher',
    title: 'Demoledor Urbano',
    description: 'Duplica el daño contra edificios, silos, faros y peligros explosivos.',
    effectType: MutationEffectType.BUILDING_DEMOLISHER,
    magnitude: 2.0,
    unlockRequirementLabel: 'Derrumba 3 estructuras',
  },
  {
    mutationId: 'explosive_throws',
    title: 'Lanzamientos Explosivos',
    description: 'Los agarres y proyectiles detonan en un radio expansivo al impactar.',
    effectType: MutationEffectType.EXPLOSIVE_THROWS,
    magnitude: 2.5,
    unlockRequirementLabel: '3 lanzamientos con agarre o 2 victorias',
  },
  {
    mutationId: 'parry_shockwave',
    title: 'Onda de Parada',
    description: 'Cada parada exitosa libera una onda radial que empuja al atacante.',
    effectType: MutationEffectType.PARRY_SHOCKWAVE,
    magnitude: 16.0,
    unlockRequirementLabel: '3 paradas exitosas o vence en Difícil',
  },
];

export function getSpeciesById(id: KaijuSpecies['speciesId']): KaijuSpecies {
  return ROSTER.find((s) => s.speciesId === id) ?? ROSTER[0];
}
