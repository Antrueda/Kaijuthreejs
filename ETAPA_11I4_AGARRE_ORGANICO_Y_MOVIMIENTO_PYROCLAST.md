# Etapa 11I.4 — Agarre orgánico, skinning y movimiento de Pyroclast

## Objetivo

Atender dos problemas observados en las pruebas de 11I.2/11I.3: la sujeción del rival se veía separada de la mano y las extremidades de Pyroclast parecían módulos rígidos. La pasada 11I.4 mejora el punto de contacto, la deformación de los volúmenes musculares y la secuencia de levantamiento/lanzamiento de escombros.

## Cambios de agarre de personajes

- `getCharacterGripHandPose()` utiliza la pose mundial de `Hand.R` y añade un pequeño desplazamiento hacia la superficie de la palma (`0, -0.015, 0.14`) para que la referencia no quede en el origen de la muñeca.
- El punto corporal seleccionado se guarda en coordenadas locales de `victim.rig.bodyGroup`, no solamente en coordenadas del root. De esta forma el contacto sigue la rotación/compresión corporal que se aplique al rival.
- `syncClassicCharacterGrip()` vuelve a resolver el contacto después de que ambos personajes hayan evaluado su pose visible en el frame. El root del rival se recoloca para mantener el mismo punto de superficie junto a la palma.
- El acoplamiento dinámico Jolt entre cuerpos sigue reservado a 11J/Active Ragdoll. En 11I se mantiene el tether anatómico determinista y el fallback clásico.

## Rig y skinning de Pyroclast

- El runtime carga `public/assets/kaiju/pyroclast/pyroclast_stage11f_11i4_flexible.glb`.
- Se mantiene intacto el GLB authored de 11F como fuente de referencia.
- `scripts/models/refine_pyroclast_skinning_11i4.py` regenera el derivado 11I.4 desde el archivo 11F.
- Se suavizaron pesos de 18 volúmenes de pelvis, espalda, hombros, brazos, antebrazos, muslos, espinillas, pies y segmentos de cola, distribuyéndolos entre articulaciones vecinas.
- Placas duras, espinas, garras y detalles rígidos conservan la asignación original para no perder la silueta del diseño.
- Las influencias son normalizadas a 255 (UNORM8), con índices de hueso válidos y máximo de cuatro influencias por vértice.

## Movimiento y lanzamiento de escombros

- Se conserva la base de marcha pesada, carrera baja, salto/recogida de piernas y aterrizaje amortiguado de 11I.3.
- El lanzamiento de roca se separa del finisher genérico y usa una secuencia aditiva de brace, lift, drive y follow-through.
- Durante la preparación, el escombro permanece unido al socket animado. Para Pyroclast, el objeto sigue el punto medio entre las dos manos animadas.
- La liberación ocurre al 72% del progreso del movimiento. El proyectil nace desde la posición mundial exacta de la malla visible y conserva parte de la velocidad heredada de Jolt cuando exista.
- Si el ataque se interrumpe por impacto o ring-out, se cancela el lanzamiento pendiente y se limpia su estado.

## Archivos principales

- `src/game/engine.ts`
- `src/game/animation/pyroclastRuntime.ts`
- `src/game/animation/pyroclastPerformance.ts`
- `public/assets/kaiju/pyroclast/pyroclast_stage11f_11i4_flexible.glb`
- `scripts/models/refine_pyroclast_skinning_11i4.py`
- `scripts/verify-pyroclast-skinning-11i4.mjs`
- `scripts/verify-pyroclast-organic-11i4.mjs`

Las tres referencias del usuario (marcha, salto y lanzamiento de escombro) quedan copiadas en `docs/references/` junto con el video previo de referencia de movimiento.

## Verificación ejecutada

- 11I.1: 12/12 comprobaciones estáticas y 6/6 comprobaciones geométricas.
- 11I.2: 10/10 comprobaciones estáticas y prueba de contacto root-space con error numérico 0 en el caso de referencia.
- 11I.3: 12/12 comprobaciones de proximidad y movimiento.
- 11H: 9/9 comprobaciones de agarre de objetos.
- Skinning 11I.4: 18/18 volúmenes con pesos multiarticulación normalizados; topología de nodos y clips authored preservados.
- Organic 11I.4: 11/11 comprobaciones de anclaje de palma, tether por frame, lanzamiento por fases, referencias y articulación.
- Jolt 11G: 41/41 comprobaciones.
- Pulido de animación: 19/19 comprobaciones.

Comando consolidado: `npm run verify:stage-11i4`.

## Límites y pruebas pendientes

- La suite completa del proyecto no pudo ejecutarse en esta sesión porque `npm ci --no-audit --no-fund --prefer-offline` agotó el tiempo de ejecución. `tsc --noEmit` confirma que faltan dependencias del proyecto (`three`, `react`, `vite`, `jolt-physics` y tipos asociados), por lo que no se considera superado el chequeo de tipos completo ni la compilación Vite.
- La sintaxis TypeScript de los archivos modificados puede verificarse con `typescript.transpileModule`; esto no reemplaza un chequeo semántico completo.
- Las verificaciones de GLB validan estructura, pesos e índices; no sustituyen la inspección visual en Blender o en el navegador.
- Se requiere playtest visual para ajustar el contacto real de los dedos, el balance de la marcha, el ciclo completo de salto/aterrizaje y el instante de liberación de la roca.
- Los pesos más suaves mejoran la deformación de las mallas existentes, pero no crean volumen muscular dinámico ni un Active Ragdoll. La simulación corporal dinámica sigue en 11J.
