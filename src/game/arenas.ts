import { ArenaDefinition, ArenaId } from './types';

// Expanded 60x60 m arenas (+50% playable space per axis)
export const ARENAS: ArenaDefinition[] = [
  {
    id: 'city',
    name: 'Metrópolis',
    subtitle: 'Rascacielos y bahía · 60×60 m',
    accentColor: '#f59e0b',
    fogColor: 0x3b4859,
    fogDensity: 0.0068,
    sunColor: 0xffc891,
    sunIntensity: 2.35,
    sunPos: [30, 38, 24],
    hemiSky: 0x99c2ea,
    hemiGround: 0x3b3530,
    hemiIntensity: 0.92,
    rimColor: 0x6eb8ff,
    modelUrl: '/assets/arenas/metropolis.glb',
    structures: [
      { x: 0, z: -14.5, shape: 'box', style: 'skyscraper', width: 5.0, depth: 5.0, height: 12.6, maxHealth: 120, reflective: true, model: 'rascacielos' },
      { x: -16.5, z: -13.0, shape: 'box', style: 'stepped_tower', width: 5.8, depth: 5.4, height: 8.6, maxHealth: 105, model: 'ladrillo' },
      { x: 16.8, z: -13.5, shape: 'box', style: 'glass_block', width: 5.4, depth: 4.8, height: 9.8, maxHealth: 100, reflective: true, model: 'cristal_alto' },
      { x: -17.0, z: 11.5, shape: 'cylinder', style: 'water_tower', width: 4.0, depth: 4.0, height: 6.2, maxHealth: 80, reflective: true, model: 'deposito' },
      { x: 16.5, z: 11.8, shape: 'box', style: 'glass_block', width: 4.4, depth: 4.4, height: 5.2, maxHealth: 75, reflective: true, model: 'cristal_medio' },
      { x: -5.5, z: -2.0, shape: 'box', style: 'glass_block', width: 3.4, depth: 3.4, height: 3.8, maxHealth: 65, reflective: true, model: 'cristal_bajo' },
    ],
    hazards: [
      { x: -9.5, z: 6.5, blastRadius: 9.0, blastDamage: 22.0 },
      { x: 9.5, z: 6.5, blastRadius: 9.0, blastDamage: 22.0 },
      { x: 0, z: -6.5, blastRadius: 9.0, blastDamage: 24.0 },
    ],
    platforms: [
      // Tren elevado a la izquierda, con marquesina para subir y un tren que pasa
      { x: -24.5, z: 0, width: 4.6, depth: 58, top: 5.0, thin: true, drop: 0.7, style: 'concrete' },
      { x: -24.5, z: -24, width: 1.2, depth: 1.2, top: 4.3, style: 'concrete' },
      { x: -24.5, z: -12, width: 1.2, depth: 1.2, top: 4.3, style: 'concrete' },
      { x: -24.5, z: 0, width: 1.2, depth: 1.2, top: 4.3, style: 'concrete' },
      { x: -24.5, z: 12, width: 1.2, depth: 1.2, top: 4.3, style: 'concrete' },
      { x: -24.5, z: 24, width: 1.2, depth: 1.2, top: 4.3, style: 'concrete' },
      { x: -20.6, z: 2.5, width: 3.4, depth: 6, top: 2.6, thin: true, drop: 0.3, style: 'metal' },
      { x: -24.5, z: -15, width: 3, depth: 28, top: 7.7, style: 'metal', drop: 2.7, pass: { reach: 86, seconds: 10.75, period: 22 }, model: 'tren' },
      // Edificio en obras a la derecha: tres forjados y un montacargas
      { x: 24.5, z: 4.5, width: 6.4, depth: 6, top: 2.6, thin: true, drop: 0.35, style: 'concrete' },
      { x: 24.5, z: -1.5, width: 6.4, depth: 6, top: 5.2, thin: true, drop: 0.35, style: 'concrete' },
      { x: 24.5, z: -7.5, width: 6.4, depth: 6, top: 7.8, thin: true, drop: 0.35, style: 'concrete' },
      { x: 19.2, z: -4.5, width: 3.6, depth: 4, top: 4.2, thin: true, drop: 0.3, style: 'metal', move: { y: 3.7, period: 11 }, model: 'montacargas' },
    ],
  },
  {
    id: 'beach',
    name: 'Costa del Sol',
    subtitle: 'Faro, palmeras y olas · 60×60 m',
    accentColor: '#38bdf8',
    modelUrl: '/assets/arenas/costa.glb',
    fogColor: 0x9ad0e8,
    fogDensity: 0.0056,
    sunColor: 0xfff0cc,
    sunIntensity: 2.55,
    sunPos: [26, 42, 22],
    hemiSky: 0x99dcff,
    hemiGround: 0xd9b37c,
    hemiIntensity: 1.05,
    rimColor: 0x45c4f9,
    structures: [
      { x: -14.5, z: -14.0, shape: 'cylinder', style: 'lighthouse', width: 4.8, depth: 4.8, height: 12.8, maxHealth: 115, reflective: true, model: 'faro' },
      { x: 0.5, z: -15.5, shape: 'box', style: 'beach_cabin', width: 6.2, depth: 4.8, height: 4.6, maxHealth: 75, model: 'chiringuito' },
      { x: 16.5, z: -11.5, shape: 'cylinder', style: 'sea_rock', width: 5.4, depth: 5.4, height: 7.2, maxHealth: 110, model: 'roca_grande' },
      { x: -16.8, z: 10.5, shape: 'cylinder', style: 'sea_rock', width: 4.4, depth: 4.4, height: 4.5, maxHealth: 90, model: 'roca_baja' },
      { x: 15.8, z: 12.5, shape: 'box', style: 'beach_cabin', width: 5.0, depth: 4.4, height: 4.0, maxHealth: 70, model: 'surf' },
    ],
    hazards: [
      { x: -8.5, z: 4.0, blastRadius: 9.0, blastDamage: 22.0 },
      { x: 8.8, z: -2.0, blastRadius: 9.0, blastDamage: 22.0 },
    ],
    platforms: [
      // Torre de socorrista en el centro
      { x: 0, z: -4, width: 5, depth: 5, top: 3.4, thin: true, drop: 0.35, style: 'wood' },
      { x: -3.8, z: -4, width: 2.4, depth: 3, top: 1.1, style: 'wood' },
      // Rocas que suben hasta la grande de la derecha
      { x: 11.4, z: -14, width: 4, depth: 4, top: 2.4, style: 'rock' },
      { x: 22.6, z: -14.5, width: 4.6, depth: 4.6, top: 4.8, style: 'rock' },
      // Embarcadero que sale del mapa, con quiosco al final
      { x: 38, z: 1, width: 19, depth: 6, top: 0.5, style: 'wood', drop: 0.5 },
      { x: 44.5, z: 1, width: 5, depth: 5, top: 3.6, thin: true, drop: 0.35, style: 'wood' },
      // Farallones en el mar, a un salto de la orilla
      { x: 4, z: -37, width: 8, depth: 5.5, top: 2.6, style: 'rock', drop: 7 },
      { x: -36, z: -24.5, width: 5.5, depth: 6, top: 3.4, style: 'rock', drop: 7 },
      // Barcas que se balancean
      { x: -36, z: -8, width: 6, depth: 10, top: 0.5, style: 'boat', model: 'barca_azul', drop: 3, move: { y: 0.35, z: 5, period: 13 } },
      { x: -36, z: 13, width: 6, depth: 9, top: 0.6, style: 'boat', model: 'barca_roja', drop: 3, move: { y: 0.3, x: 1.6, period: 9, phase: 0.4 } },
    ],
    blast: [54, 42],
  },
  {
    id: 'mountains',
    name: 'Cumbre Alpina',
    subtitle: 'Riscos, pinos y nieve · 60×60 m',
    accentColor: '#93c5fd',
    modelUrl: '/assets/arenas/cumbre.glb',
    fogColor: 0x9fb8cf,
    fogDensity: 0.0072,
    sunColor: 0xffe9cf,
    sunIntensity: 2.25,
    sunPos: [-28, 38, 28],
    hemiSky: 0xc2def7,
    hemiGround: 0x56606b,
    hemiIntensity: 1.0,
    rimColor: 0xaad4ff,
    structures: [
      { x: 0, z: -15.5, shape: 'cylinder', style: 'alpine_pillar', width: 5.6, depth: 5.6, height: 11.0, maxHealth: 125, model: 'risco_alto' },
      { x: -17.0, z: -10.5, shape: 'box', style: 'mountain_lodge', width: 6.4, depth: 5.2, height: 5.0, maxHealth: 85, model: 'refugio' },
      { x: 16.8, z: -12.0, shape: 'cylinder', style: 'alpine_pillar', width: 4.6, depth: 4.6, height: 8.0, maxHealth: 105, model: 'risco_derecho' },
      { x: -15.0, z: 12.0, shape: 'cylinder', style: 'alpine_pillar', width: 4.2, depth: 4.2, height: 5.2, maxHealth: 95, model: 'risco_bajo' },
      { x: 15.8, z: 11.0, shape: 'cylinder', style: 'alpine_pillar', width: 4.0, depth: 4.0, height: 6.4, maxHealth: 95, model: 'risco_frontal' },
    ],
    hazards: [
      { x: -9.0, z: 2.5, blastRadius: 9.5, blastDamage: 24.0 },
      { x: 9.5, z: 3.0, blastRadius: 9.5, blastDamage: 24.0 },
    ],
    platforms: [
      // Meseta central en dos escalones
      { x: 0, z: -4, width: 15, depth: 12, top: 1.0, style: 'rock' },
      { x: 0, z: -4, width: 11.4, depth: 8.6, top: 2.0, style: 'snow', drop: 1 },
      // Teleférico por detrás de los riscos
      { x: 0, z: -21.5, width: 5, depth: 3.6, top: 6.2, thin: true, drop: 0.5, style: 'basket', model: 'cabina', move: { x: 17, y: 1.2, period: 17 } },
      { x: -22.5, z: -17, width: 4.4, depth: 4.4, top: 3.2, style: 'snow' },
      // Picos sueltos fuera del mapa, unidos por puentes de cuerda
      { x: 31.8, z: -1, width: 5.6, depth: 2.6, top: 1.0, thin: true, drop: 0.25, style: 'wood' },
      { x: 38, z: -1, width: 8, depth: 9, top: 2.0, style: 'snow', drop: 14 },
      { x: -31.8, z: 4, width: 5.6, depth: 2.6, top: 1.0, thin: true, drop: 0.25, style: 'wood' },
      { x: -38, z: 4, width: 8, depth: 9, top: 2.0, style: 'snow', drop: 14 },
      { x: -39.5, z: 1.8, width: 4.6, depth: 4, top: 4.8, style: 'snow', drop: 2.8 },
    ],
    blast: [48, 42],
  },
  {
    id: 'farm',
    name: 'Valle Agrícola',
    subtitle: 'Granero, silo y lago · 60×60 m',
    accentColor: '#4ade80',
    modelUrl: '/assets/arenas/valle.glb',
    fogColor: 0xc2c8a8,
    fogDensity: 0.0054,
    sunColor: 0xffd58a,
    sunIntensity: 2.45,
    sunPos: [30, 30, 26],
    hemiSky: 0xd9e9c4,
    hemiGround: 0x6b5c37,
    hemiIntensity: 1.0,
    rimColor: 0xfde68a,
    structures: [
      { x: -7.5, z: -15.0, shape: 'box', style: 'barn', width: 7.4, depth: 5.8, height: 6.2, maxHealth: 100, model: 'granero' },
      { x: 2.2, z: -15.0, shape: 'cylinder', style: 'silo', width: 4.2, depth: 4.2, height: 11.8, maxHealth: 120, reflective: true, model: 'silo_alto' },
      { x: 17.5, z: -10.5, shape: 'box', style: 'hay_shed', width: 5.6, depth: 4.6, height: 4.2, maxHealth: 70, model: 'henil' },
      { x: -17.5, z: 11.2, shape: 'cylinder', style: 'silo', width: 3.8, depth: 3.8, height: 7.6, maxHealth: 100, reflective: true, model: 'silo_bajo' },
      { x: 16.5, z: 12.2, shape: 'box', style: 'hay_shed', width: 5.0, depth: 4.2, height: 3.8, maxHealth: 65, model: 'gallinero' },
    ],
    hazards: [
      { x: -10.5, z: 4.5, blastRadius: 9.0, blastDamage: 22.0 },
      { x: 10.5, z: 4.5, blastRadius: 9.0, blastDamage: 22.0 },
    ],
    platforms: [
      // Escaleras de balas de heno hasta el granero y el cobertizo
      { x: -15.6, z: -10.4, width: 3.4, depth: 3.4, top: 1.6, style: 'hay' },
      { x: -13.6, z: -15, width: 3.4, depth: 4.6, top: 3.4, style: 'hay' },
      { x: 12.4, z: -10.5, width: 3.2, depth: 3.8, top: 2.1, style: 'hay' },
      // Carreta que cruza el patio
      { x: 0, z: -7, width: 5.4, depth: 3, top: 1.7, style: 'wagon', model: 'carreta', move: { x: 9, period: 15 } },
      // Cestas en las aspas del molino
      { x: -25, z: -22.2, width: 3.2, depth: 3, top: 8.6, thin: true, drop: 0.4, style: 'basket', model: 'cesta', move: { x: 5.6, y: 5.6, period: 20, orbit: true } },
      { x: -25, z: -22.2, width: 3.2, depth: 3, top: 8.6, thin: true, drop: 0.4, style: 'basket', model: 'cesta', move: { x: 5.6, y: 5.6, period: 20, phase: 0.25, orbit: true } },
      { x: -25, z: -22.2, width: 3.2, depth: 3, top: 8.6, thin: true, drop: 0.4, style: 'basket', model: 'cesta', move: { x: 5.6, y: 5.6, period: 20, phase: 0.5, orbit: true } },
      { x: -25, z: -22.2, width: 3.2, depth: 3, top: 8.6, thin: true, drop: 0.4, style: 'basket', model: 'cesta', move: { x: 5.6, y: 5.6, period: 20, phase: 0.75, orbit: true } },
      // Torre del molino: se sube desde las cestas
      { x: -25, z: -25.4, width: 3.6, depth: 3.6, top: 11.6, style: 'wood' },
      // Depósito de agua, a un salto del henil, y globo que sube y baja detrás
      { x: 24.5, z: -19, width: 4.6, depth: 4.6, top: 5.4, style: 'wood' },
      { x: 36, z: -16, width: 4.6, depth: 4.6, top: 5.2, thin: true, drop: 1.5, style: 'basket', model: 'globo', move: { y: 4, period: 17 } },
      // Bancales de lavanda fuera del mapa
      { x: -35.25, z: 6, width: 10.5, depth: 12, top: 0.8, style: 'rock', drop: 5.4 },
      { x: -38, z: 6, width: 5, depth: 12, top: 3, style: 'rock', drop: 2.7 },
      // Pasarela sobre el estanque
      { x: -1, z: 21.5, width: 4, depth: 13, top: 0.9, style: 'wood', drop: 0.9 },
    ],
    blast: [48, 42],
  },
  {
    id: 'volcano',
    name: 'Caldera Volcánica',
    subtitle: 'Lava, obsidiana y erupciones · 60×60 m',
    accentColor: '#ff5a1f',
    modelUrl: '/assets/arenas/volcan.glb',
    fogColor: 0x3b1712,
    fogDensity: 0.0074,
    sunColor: 0xff8c42,
    sunIntensity: 2.3,
    sunPos: [24, 32, -20],
    hemiSky: 0xff7b47,
    hemiGround: 0x2a0f0a,
    hemiIntensity: 0.95,
    rimColor: 0xff4500,
    structures: [
      { x: 0, z: -15.5, shape: 'cylinder', style: 'obsidian_spire', width: 5.4, depth: 5.4, height: 13.0, maxHealth: 125, reflective: true, model: 'aguja' },
      { x: -16.5, z: -11.5, shape: 'cylinder', style: 'volcano_vent', width: 4.8, depth: 4.8, height: 6.4, maxHealth: 95, model: 'chimenea_izq' },
      { x: 16.5, z: -11.5, shape: 'cylinder', style: 'volcano_vent', width: 4.8, depth: 4.8, height: 6.8, maxHealth: 95, model: 'chimenea_der' },
      { x: -15.5, z: 12.0, shape: 'cylinder', style: 'obsidian_spire', width: 4.2, depth: 4.2, height: 7.4, maxHealth: 105, reflective: true, model: 'organo' },
      { x: 15.8, z: 11.8, shape: 'cylinder', style: 'obsidian_spire', width: 4.2, depth: 4.2, height: 8.2, maxHealth: 105, reflective: true, model: 'garra' },
    ],
    hazards: [
      { x: -8.5, z: 5.5, blastRadius: 9.8, blastDamage: 25.0 },
      { x: 8.5, z: 5.5, blastRadius: 9.8, blastDamage: 25.0 },
      { x: 0, z: -5.5, blastRadius: 10.2, blastDamage: 26.0 },
    ],
    platforms: [
      // Columnas de basalto que suben y bajan
      { x: -4.6, z: -0.5, width: 3.6, depth: 3.6, top: 2.0, style: 'basalt', model: 'columna', drop: 5, move: { y: 1.6, period: 9 } },
      { x: 4.6, z: -0.5, width: 3.6, depth: 3.6, top: 2.0, style: 'basalt', model: 'columna', drop: 5, move: { y: 1.6, period: 9, phase: 0.33 } },
      { x: 0, z: 7.5, width: 3.6, depth: 3.6, top: 2.0, style: 'basalt', model: 'columna', drop: 5, move: { y: 1.6, period: 9, phase: 0.66 } },
      // Puentes de roca entre las chimeneas y la aguja
      { x: -8.4, z: -14, width: 9.4, depth: 3, top: 4.2, thin: true, drop: 0.9, style: 'basalt' },
      { x: 8.4, z: -14, width: 9.4, depth: 3, top: 4.2, thin: true, drop: 0.9, style: 'basalt' },
      // Escalones de basalto por fuera de las chimeneas
      { x: -22, z: -15, width: 3.6, depth: 3.6, top: 3, style: 'basalt' },
      { x: 22, z: -15, width: 3.6, depth: 3.6, top: 3, style: 'basalt' },
      // Esqueleto de un titán sobre la lava: el espinazo es un puente y el cráneo, su mirador
      { x: 0, z: -36, width: 26, depth: 3, top: 4.2, thin: true, drop: 0.9, style: 'rock' },
      { x: 16, z: -36, width: 6, depth: 4.6, top: 5.4, style: 'rock', drop: 9 },
      // Balsas de roca a la deriva en la lava
      { x: -36, z: 0, width: 7, depth: 7, top: 0.6, style: 'basalt', model: 'balsa', drop: 5.2, move: { z: 14, period: 19 } },
      { x: 36, z: 0, width: 7, depth: 7, top: 0.6, style: 'basalt', model: 'balsa', drop: 5.2, move: { z: 14, period: 19, phase: 0.5 } },
    ],
  },
  {
    id: 'harbor',
    name: 'Puerto Nocturno',
    subtitle: 'Grúas neón, muelles y marea · 60×60 m',
    accentColor: '#22d3ee',
    fogColor: 0x0f1d33,
    fogDensity: 0.0066,
    sunColor: 0x8cc9ff,
    sunIntensity: 1.85,
    sunPos: [-26, 36, 20],
    hemiSky: 0x2a547e,
    hemiGround: 0x101827,
    hemiIntensity: 0.92,
    rimColor: 0x22d3ee,
    modelUrl: '/assets/arenas/puerto.glb',
    structures: [
      { x: -15.5, z: -13.5, shape: 'box', style: 'crane_tower', width: 5.2, depth: 4.8, height: 13.4, maxHealth: 115, reflective: true, model: 'grua_roja' },
      { x: 15.5, z: -13.5, shape: 'box', style: 'crane_tower', width: 5.2, depth: 4.8, height: 13.4, maxHealth: 115, reflective: true, model: 'grua_azul' },
      { x: 0, z: -15.2, shape: 'box', style: 'harbor_warehouse', width: 8.4, depth: 5.2, height: 6.0, maxHealth: 100, model: 'almacen' },
      { x: -16.8, z: 11.2, shape: 'box', style: 'container_stack', width: 6.2, depth: 4.2, height: 5.8, maxHealth: 85, reflective: true, model: 'contenedores_a' },
      { x: 16.8, z: 11.2, shape: 'box', style: 'container_stack', width: 6.2, depth: 4.2, height: 5.8, maxHealth: 85, reflective: true, model: 'contenedores_b' },
    ],
    hazards: [
      { x: -9.5, z: 4.5, blastRadius: 9.2, blastDamage: 23.0 },
      { x: 9.5, z: 4.5, blastRadius: 9.2, blastDamage: 23.0 },
    ],
    platforms: [
      // Cubierta del carguero, dos pasarelas y su carga
      { x: 0, z: -39.5, width: 56, depth: 14, top: 1.6, style: 'metal', drop: 6 },
      { x: -9, z: -31.2, width: 3.4, depth: 3.6, top: 0.8, thin: true, drop: 0.2, style: 'metal' },
      { x: 9, z: -31.2, width: 3.4, depth: 3.6, top: 0.8, thin: true, drop: 0.2, style: 'metal' },
      { x: -11.6, z: -42.2, width: 12.4, depth: 5.6, top: 4.4, style: 'container', drop: 2.8 },
      { x: 1.2, z: -42.2, width: 12.4, depth: 5.6, top: 7.2, style: 'container', drop: 5.6 },
      { x: 11.0, z: -42.2, width: 6.2, depth: 5.6, top: 4.4, style: 'container', drop: 2.8 },
      { x: -23, z: -40, width: 7, depth: 11, top: 12.6, style: 'metal', drop: 11 },
      // Muelle de la grúa grande: base, cuatro patas y contenedor colgante
      { x: -37.5, z: -7, width: 11, depth: 13, top: 0.9, style: 'concrete', drop: 5 },
      { x: -41.4, z: -11.6, width: 1.4, depth: 1.4, top: 22.5, style: 'metal' },
      { x: -41.4, z: -2.4, width: 1.4, depth: 1.4, top: 22.5, style: 'metal' },
      { x: -33.6, z: -11.6, width: 1.4, depth: 1.4, top: 22.5, style: 'metal' },
      { x: -33.6, z: -2.4, width: 1.4, depth: 1.4, top: 22.5, style: 'metal' },
      { x: -8, z: -7, width: 6.2, depth: 3, top: 5.2, thin: true, drop: 1.2, style: 'container', move: { x: 13, y: 0.9, period: 16 }, model: 'carga' },
      // Barcazas a la derecha
      { x: 36, z: -5, width: 8, depth: 10, top: 0.5, style: 'metal', drop: 3, move: { y: 0.3, period: 7 }, model: 'barcaza' },
      { x: 36, z: 10, width: 8, depth: 10, top: 0.5, style: 'metal', drop: 3, move: { y: 0.3, period: 7, phase: 0.5 }, model: 'barcaza' },
      // Contenedores escalonados en el muelle
      { x: -25.5, z: 1.5, width: 6.2, depth: 2.8, top: 2.8, style: 'container' },
      { x: -21, z: 1.5, width: 2.4, depth: 2.4, top: 1.1, style: 'wood' },
      { x: 25.5, z: 1.5, width: 6.2, depth: 2.8, top: 2.8, style: 'container' },
      { x: 21, z: 1.5, width: 2.4, depth: 2.4, top: 1.1, style: 'wood' },
    ],
    blast: [50, 52],
  },
];

export function getArenaById(id: ArenaId): ArenaDefinition {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}
