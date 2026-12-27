# Etapa 11D — Animación cinematográfica de Pyroclast

## Objetivo

Resolver la sensación de marcha y ataque básica/uniforme señalada durante la revisión del personaje. Pyroclast recibe una capa de actuación propia, diferenciada del esquema compartido de los otros Kaijus, y una librería de clips glTF preparada para la integración del armature en 11E.

## Animación procedural integrada al combate

`src/game/animation/pyroclastCinematic.ts` aporta una capa visual específica para Pyroclast:

- Marcha asimétrica: fase de elevación, apoyo y compresión de cada pierna, desfase de brazos, contrarrotación de pecho y balanceo compensatorio.
- Cabeza con contramovimiento durante la locomoción y los ataques.
- Cola con retardo respecto a la pelvis y contrapeso en ataques de giro o impacto.
- Ataques con curvas diferenciadas de anticipación, impulso, seguimiento y asentamiento: jab, cross, uppercut, sweep, heavy, finisher, lunge, meteor y taunt.
- Mandíbula articulada en rugido y esfuerzo de los golpes pesados.

La capa se ejecuta en el motor actual sobre el rig procedural de Pyroclast. No modifica frames de daño, knockback, controles, hurtboxes ni estados de combate. En locomoción, los canales de base se escriben directamente antes de añadir offsets para evitar acumulación por interpolación de una pose anterior.

## Librería de clips glTF 2.0

El script reproducible `scripts/models/animate_pyroclast_11d.py` genera `public/assets/kaiju/pyroclast/pyroclast_stage11d_animated.glb` a partir del rig 11C. Añade ocho clips y 111 canales sobre el armature semántico de 40 articulaciones:

| Clip | Duración | Loop | Contenido |
|---|---:|---|---|
| `Pyroclast_Idle_Threat` | 3.20 s | Sí | Respiración, alerta, mandíbula y cola |
| `Pyroclast_Gait_Heavy_Walk` | 1.10 s | Sí | Marcha pesada, apoyo alterno y contrapeso |
| `Pyroclast_Gait_Sprint` | 0.72 s | Sí | Carrera baja de mayor cadencia |
| `Pyroclast_Roar_Threat` | 1.45 s | No | Inspiración, elevación de pecho, rugido y asentamiento |
| `Pyroclast_Attack_Heavy_Slam` | 0.96 s | No | Carga, impacto descendente, follow-through y recuperación |
| `Pyroclast_Attack_Claw_Cross` | 0.62 s | No | Giro de pelvis, hombro conductor y zarpazo cruzado |
| `Pyroclast_Attack_Uppercut` | 0.70 s | No | Flexión de piernas, empuje y extensión ascendente |
| `Pyroclast_Attack_Tail_Sweep` | 0.90 s | No | Transferencia de rotación desde pelvis hasta la punta de cola |

`src/game/models/pyroclastAnimationManifest.ts` registra clip, duración, loop y destino de integración.

## Integración y alcance

- La animación procedural 11D sí está conectada al motor actual.
- El GLB con clips es un asset de producción preparado para inspección y uso posterior.
- La reproducción directa de esos clips desde GLB/`AnimationMixer` todavía no está conectada en runtime; esa sustitución y sincronización con el combat state machine corresponde a 11E.
- No se realizó edición manual en Blender en este entorno. Las claves se escribieron directamente en glTF 2.0 sobre el armature 11C.
- Las curvas y duraciones constituyen una primera pasada de animación; requieren revisión visual/artistica en Blender o en el juego para ajustar orientación fina, timing y poses extremas.

## Verificación

- `npm run lint`
- `npm run verify:model-11d`
- `npm run verify:stage-11d` (TypeScript, todas las suites Etapa 10 y validaciones 11A–11D)

Las verificaciones del GLB comprueban estructura GLB 2.0, ocho clips, 111 canales, destinos en los 40 joints, tiempos crecientes, quaternions normalizados y cierre de cada ciclo de locomoción. La prueba de runtime verifica marcha asimétrica, fases diferenciadas de ataque, cola y mandíbula. Estas pruebas no sustituyen la revisión visual manual en navegador/Blender ni una prueba de partida real.

## Limitación de build

`npm run build` no se pudo completar en este entorno: `vite` no tiene permiso de ejecución y la invocación por Node falla porque falta el módulo opcional `@rollup/rollup-linux-x64-gnu@4.71.1`. El intento de instalarlo excedió el tiempo disponible. TypeScript y las suites indicadas sí terminaron correctamente.
