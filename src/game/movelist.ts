import { KaijuSpecies } from './types';

export interface CommandEntry {
  name: string;
  input: string;
  p2Input: string;
  category: 'Básico' | 'Direccional' | 'Aéreo' | 'Defensa' | 'Recuperación';
  description: string;
}

export interface CharacterCommandProfile {
  speciesId: KaijuSpecies['speciesId'];
  specialName: string;
  specialDesc: string;
  heavyName: string;
  heavyDesc: string;
  statusName: string;
  statusDesc: string;
  recoveryName: string;
  recoveryDesc: string;
  ultimateName: string;
  ultimateDesc: string;
  passiveTrait: string;
  strengths: string;
}

export const UNIVERSAL_COMMANDS: CommandEntry[] = [
  {
    name: 'Combo rápido (3 golpes)',
    input: 'Clic Izq / J (×3)',
    p2Input: 'Num 1 / I (×3)',
    category: 'Básico',
    description: 'Encadena Jab 1 → Cruzado 2 → Remate 3 con retroceso fuerte y onda de choque. También sale mientras caminas.',
  },
  {
    name: 'Golpe Fuerte Único',
    input: 'U / E',
    p2Input: 'Num 3 / H',
    category: 'Básico',
    description: 'Desata el golpe característico de cada Kaiju con efecto especial y alto daño estructural.',
  },
  {
    name: 'Agarre y Lanzamiento',
    input: 'F → WASD + F/J',
    p2Input: 'Num 4 / ; → Flechas',
    category: 'Básico',
    description: 'Mantén la sujeción hasta 2.85 s. WASD/F/J orientan el lanzamiento; U/E ejecuta un derribo. Espacio salta con el rival una vez por agarre y en el aire I/V lo estrella contra el suelo; si la mantienes, bajas con él. El rival puede escapar combinando golpes, esquiva, salto y especial.',
  },
  {
    name: 'Uppercut',
    input: 'I / V / Clic rueda (en suelo)',
    p2Input: 'Num 9 / N (en suelo)',
    category: 'Básico',
    description: 'Eleva al rival en vertical. Si conecta, pulsa Espacio para cancelar el salto e iniciar un combo aéreo.',
  },
  {
    name: 'Barrido Bajo',
    input: 'Toque de S + J (en suelo)',
    p2Input: 'Toque de ↓ + Num 1 / I',
    category: 'Direccional',
    description: 'Golpe raso con daño extra al escudo enemigo.',
  },
  {
    name: 'Embestida Lateral',
    input: 'Toque de A/D + J (en suelo)',
    p2Input: 'Toque de ←/→ + Num 1 / I',
    category: 'Direccional',
    description: 'Avanza hacia adelante con un puñetazo de largo alcance.',
  },
  {
    name: 'Giro Aéreo',
    input: 'J (en el aire)',
    p2Input: 'Num 1 / I (aire)',
    category: 'Aéreo',
    description: 'Ataque circular de 360° ideal para controlar espacio.',
  },
  {
    name: 'Meteoro en Picada',
    input: 'I / V / Clic rueda (en el aire)',
    p2Input: 'Num 9 / N (en el aire)',
    category: 'Aéreo',
    description: 'Lanza al rival en picada. Si mantienes el botón, tu kaiju baja con él y revienta el suelo con una onda expansiva; al soltarlo deja de bajar.',
  },
  {
    name: 'Proyectil Único',
    input: 'Clic Der / K',
    p2Input: 'Num 2 / O',
    category: 'Básico',
    description: 'Habilidad a distancia propia de cada monstruo. Desviable con Parada hasta 5 veces.',
  },
  {
    name: 'Doble Salto',
    input: 'Espacio (×2)',
    p2Input: 'Enter / Num 0 (×2)',
    category: 'Recuperación',
    description: 'Segundo impulso en el aire para reposicionarte o volver desde el borde.',
  },
  {
    name: 'Recuperación Aérea',
    input: 'Espacio sin saltos (3.º)',
    p2Input: 'Enter / Num 0 sin saltos (3.º)',
    category: 'Recuperación',
    description: 'Con los dos saltos gastados, otra pulsación da un impulso hacia el centro de la arena. Se recarga al tocar suelo o escombros.',
  },
  {
    name: 'Correr / Sprint',
    input: 'Mantener Shift Izq + WASD',
    p2Input: 'Mantener Num 8 + Flechas',
    category: 'Recuperación',
    description: 'Acelera el desplazamiento en cualquier dirección con inclinación, polvo y mayor alcance.',
  },
  {
    name: 'Parada y Escudo',
    input: 'C',
    p2Input: 'Shift Der / M',
    category: 'Defensa',
    description: 'Los primeros 0.18 s desvían ataques y proyectiles; mantener despliega el escudo.',
  },
  {
    name: 'Dash / Esquiva direccional',
    input: 'Ctrl Izq / L (+ WASD)',
    p2Input: 'Num 5 / Ctrl Der',
    category: 'Defensa',
    description: 'Impulso direccional con estela e invulnerabilidad. Cancela la recuperación de golpes y encadena dash-ataques con J.',
  },
  {
    name: 'Definitiva de Furia (100%)',
    input: 'Q / R',
    p2Input: 'Num 6 / /',
    category: 'Básico',
    description: 'Al llenar la barra de Furia, desata una cinemática con zoom y ataque definitivo único.',
  },
  {
    name: 'Rayo de Furia (100%)',
    input: 'Mantener Q / R',
    p2Input: 'Mantener Num 6 / /',
    category: 'Básico',
    description: 'Rayo propio de cada kaiju, más largo cuanto más mantienes. Si dos rayos se encuentran hay choque: gana quien pulse más veces Furia en 7 s. Un escudo levantado justo cuando llega (0.1 s) lo desvía.',
  },
  {
    name: 'Recoger y Lanzar Escombros',
    input: 'F (cerca de escombros) → F/J/U/I',
    p2Input: 'Num 4 / ; → Num 1/4',
    category: 'Básico',
    description: 'Arranca un bloque de un edificio derrumbado y lánzalo en tu dirección de movimiento.',
  },
  {
    name: 'Sujeción al Borde',
    input: 'Automático al caer · Espacio/W/J',
    p2Input: 'Automático · Enter/↑/Num 1',
    category: 'Recuperación',
    description: 'Al caer cerca del filo de la arena te sujetas al borde; pulsa Salto/Arriba para subir, Ataque para golpear o Abajo para soltarte.',
  },
];

export const CHARACTER_PROFILES: Record<KaijuSpecies['speciesId'], CharacterCommandProfile> = {
  pyroclast: {
    speciesId: 'pyroclast',
    specialName: 'Meteoro de Magma',
    specialDesc: 'Bola de fuego pesada que deja un charco de lava temporal (3.5 s) al impactar.',
    heavyName: 'Erupción Tectónica',
    heavyDesc: 'Se alza y golpea el suelo con los puños: onda 360° que quema y demuele edificios. Al rojo vivo abre tres charcos de lava delante.',
    statusName: 'Quemadura Térmica',
    statusDesc: 'Inflige ticks continuos de daño ígneo y chispas de brasa al objetivo.',
    recoveryName: 'Erupción Propulsora',
    recoveryDesc: 'Salto térmico vertical con explosión al despegar.',
    ultimateName: 'Cataclismo Volcánico',
    ultimateDesc: 'Onda expansiva ígnea masiva que genera 3 charcos de lava, quema y derrumba estructuras cercanas.',
    passiveTrait: 'Peso alto (125) · Calor: dar y recibir golpes, o pisar su propia lava, lo calienta. Al 100 % se pone al rojo vivo 5 s (golpes que queman y +15 % de daño); después se enfría 3 s y camina más lento',
    strengths: 'Intercambiar golpes de cerca, control de zona con lava y derrumbe de edificios.',
  },
  mecha_kong: {
    speciesId: 'mecha_kong',
    specialName: 'Arco Tesla',
    specialDesc: 'Pulso eléctrico rápido que rompe escudos y deja al rival en Sobrecarga.',
    heavyName: 'Sobrecarga Sísmica',
    heavyDesc: 'Embestida frontal electrificada de largo alcance que desestabiliza el escudo.',
    statusName: 'Sobrecarga Eléctrica',
    statusDesc: 'Agarre magnético: mientras dura, tu Agarre atrae al rival desde casi cuatro veces más lejos, incluso en pleno vuelo.',
    recoveryName: 'Impulso Tesla',
    recoveryDesc: 'Propulsión diagonal potente desde las bobinas dorsales.',
    ultimateName: 'Pulso EMP Gigante',
    ultimateDesc: 'Domo electromagnético gigante que destroza escudos, sobrecarga al rival y lo catapulta lejos.',
    passiveTrait: 'Golpes básicos +5 % de daño y −5 % de alcance · Agarre magnético',
    strengths: 'Electrizar, atraer y lanzar. Sufre contra quien mantiene la distancia y esquiva el Arco Tesla.',
  },
  bramble_titan: {
    speciesId: 'bramble_titan',
    specialName: 'Espora Bio-Tóxica',
    specialDesc: 'Proyectil parabólico que libera una nube de esporas tóxicas (3.0 s) al caer.',
    heavyName: 'Azote de Raíces',
    heavyDesc: 'Hunde las manos y una línea de raíces brota del suelo hasta 9 m (12 m arraigado). Se esquiva saltando. Si el rival está envenenado, lo atrapa: 1.2 s sin andar, saltar ni esquivar.',
    statusName: 'Veneno de Esporas',
    statusDesc: 'Ralentiza al rival, aplica daño gradual y permite que las raíces lo atrapen.',
    recoveryName: 'Estallido de Raíces',
    recoveryDesc: 'Salto ascendente robusto ideal para resistir presión en el borde.',
    ultimateName: 'Bosque Abisal',
    ultimateDesc: 'Hace brotar un bosque de raíces con 3 nubes tóxicas, reduce 12% tu propio daño y lanza a los rivales cercanos.',
    passiveTrait: 'Arraigo: quieto en el suelo 0.9 s echa raíces, se cura poco a poco y cuesta más lanzarlo · Peso máximo (135)',
    strengths: 'Envenenar, atrapar y rematar. Sufre contra rivales aéreos que no le dejan estar quieto.',
  },
  cyber_drake: {
    speciesId: 'cyber_drake',
    specialName: 'Doble Orbe Hiper-Cian',
    specialDesc: 'Ráfaga doble veloz en ángulo cerrado ideal para presionar y forzar desvíos.',
    heavyName: 'Corte Supersónico',
    heavyDesc: 'Se agacha como un felino y sale disparado girando, con las alas como cuchillas. Sirve en el suelo y en el aire.',
    statusName: 'Sobremarcha',
    statusDesc: 'Cada golpe acertado en el aire te devuelve un salto, una esquiva y parte del planeo, y te acelera hasta tres veces. Se pierde tras cuatro segundos sin golpear en el aire.',
    recoveryName: 'Postcombustión Alada',
    recoveryDesc: 'El impulso aéreo de mayor altura y control horizontal del plantel.',
    ultimateName: 'Barrage Hiper-Sónico',
    ultimateDesc: 'Bate las alas, golpea a los rivales cercanos y dispara un abanico de 5 orbes de plasma mientras avanza.',
    passiveTrait: 'Planeo: mantén pulsado el salto mientras caes · El más ligero del plantel (peso 92)',
    strengths: 'Entrar desde el aire, encadenar golpes sin tocar el suelo y salir planeando. Pega poco por golpe y sale volando antes que los demás.',
  },
  frost_yeti: {
    speciesId: 'frost_yeti',
    specialName: 'Lanza de Hielo',
    specialDesc: 'Proyectil glacial veloz que deja una capa de escarcha en el rival.',
    heavyName: 'Avalancha Polar',
    heavyDesc: 'Se alza y aplasta el suelo con todo el cuerpo. Contra un rival congelado provoca una Fractura: mucho más daño y lanzamiento.',
    statusName: 'Escarcha por capas',
    statusDesc: 'Cada golpe sin guardia deja una capa que frena. Con tres, el rival queda congelado un segundo; cualquier golpe rompe el hielo. El abrazo del agarre también enfría.',
    recoveryName: 'Salto Ventisca',
    recoveryDesc: 'Impulso vertical potente envuelto en cristales de hielo.',
    ultimateName: 'Era Glacial',
    ultimateDesc: 'El aullido congela a los rivales cercanos sin guardia y el aplastamiento los fractura.',
    passiveTrait: 'Peso muy alto (130) · Gran poder de choque',
    strengths: 'Acumular golpes, congelar y rematar con la Fractura. Le cuesta arrancar: aléjate para que la escarcha se derrita.',
  },
  abyss_kraken: {
    speciesId: 'abyss_kraken',
    specialName: 'Orbe de Tinta Abisal',
    specialDesc: 'Esfera bioluminiscente parabólica que ciega al rival y deja un charco de tinta en el suelo.',
    heavyName: 'Tirón Abisal',
    heavyDesc: 'Los cuatro tentáculos atrapan a los rivales de delante y los arrastran hasta ti. A un rival con tinta lo alcanza desde mucho más lejos. Se frena con la guardia.',
    statusName: 'Tinta y Constricción',
    statusDesc: 'La tinta ciega y frena. Mientras sujetas a un rival, los tentáculos lo aprietan cada medio segundo y te curan la mitad de ese daño.',
    recoveryName: 'Propulsión Sifón',
    recoveryDesc: 'Ascenso ágil y elusivo impulsado por chorros abisales.',
    ultimateName: 'Furia del Abismo',
    ultimateDesc: 'Remolino que arrastra a los rivales hacia ti, los expulsa y deja charcos de tinta.',
    passiveTrait: 'Golpes básicos −10 % de daño, +30 % de alcance y +5 % de rapidez · Control aéreo alto (0.82)',
    strengths: 'Marcar con tinta, atraer con el golpe fuerte y rematar con latigazos o un agarre largo.',
  },
};
