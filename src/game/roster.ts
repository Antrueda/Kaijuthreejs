import portraitPyroclast from '../assets/images/portrait_pyroclast_1798269031362.jpg';
import portraitMechaKong from '../assets/images/portrait_mecha_kong_1798269031732.jpg';
import portraitBrambleTitan from '../assets/images/portrait_bramble_titan_1798269032087.jpg';
import portraitCyberDrake from '../assets/images/portrait_cyber_drake_1798269032583.jpg';
import { KaijuMutation, KaijuSpecies, MutationEffectType } from './types';

export const ROSTER: KaijuSpecies[] = [
  {
    speciesId: 'pyroclast',
    monsterName: 'Pyroclast',
    archetype: 'Heavy Brawler',
    baseWeight: 125.0,
    walkSpeed: 9.5,
    jumpVelocity: 12.5,
    airControl: 0.6,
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
    walkSpeed: 10.5,
    jumpVelocity: 13.5,
    airControl: 0.68,
    primaryColor: '#26a6ff',
    accentColor: '#7ce8ff',
    portraitSrc: portraitMechaKong,
    unlockedByDefault: true,
  },
  {
    speciesId: 'bramble_titan',
    monsterName: 'Bramble Titan',
    archetype: 'Bio Tank',
    baseWeight: 135.0,
    walkSpeed: 8.5,
    jumpVelocity: 12.0,
    airControl: 0.55,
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
    walkSpeed: 12.0,
    jumpVelocity: 15.0,
    airControl: 0.85,
    primaryColor: '#1af2ff',
    accentColor: '#e2f7ff',
    portraitSrc: portraitCyberDrake,
    unlockedByDefault: true,
  },
];

export const MUTATIONS: KaijuMutation[] = [
  {
    mutationId: 'explosive_throws',
    title: 'Explosive Throws',
    description: 'Throws and projectiles detonate on impact in a shock radius.',
    effectType: MutationEffectType.EXPLOSIVE_THROWS,
    magnitude: 2.5,
  },
  {
    mutationId: 'boost_knockback',
    title: 'Seismic Force',
    description: 'Increases melee and special knockback scaling by 25%.',
    effectType: MutationEffectType.BOOST_KNOCKBACK,
    magnitude: 1.25,
  },
  {
    mutationId: 'building_demolisher',
    title: 'City Wrecker',
    description: 'Doubles damage dealt to destructible towers and hazards.',
    effectType: MutationEffectType.BUILDING_DEMOLISHER,
    magnitude: 2.0,
  },
  {
    mutationId: 'parry_shockwave',
    title: 'Parry Shockwave',
    description: 'Successful parries unleash a radial blast pushing foes back.',
    effectType: MutationEffectType.PARRY_SHOCKWAVE,
    magnitude: 16.0,
  },
  {
    mutationId: 'super_armor_weight',
    title: 'Titan Density',
    description: 'Adds +35 effective weight to resist enemy launch knockback.',
    effectType: MutationEffectType.SUPER_ARMOR_WEIGHT,
    magnitude: 35.0,
  },
];

export function getSpeciesById(id: KaijuSpecies['speciesId']): KaijuSpecies {
  return ROSTER.find((s) => s.speciesId === id) ?? ROSTER[0];
}
