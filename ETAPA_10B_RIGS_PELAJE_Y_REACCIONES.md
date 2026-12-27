# Etapa 10B — Rigs, movimiento secundario y reacciones de combate

## Dirección artística

Se mantiene la dirección aprobada: acabado cinematográfico realista, fidelidad a los seis concept arts recibidos y combate pesado. Esta iteración complementa la primera pasada de detalles procedurales sin sustituir todavía los modelos por activos Blender/GLB.

## Cambios de esta iteración

### Rigs y expresión
- `KaijuRig` incorpora `headGroup`, un pivote independiente que permite reacciones de cabeza sin rotar toda la criatura.
- `KaijuRig` incorpora `secondaryMotion`, una lista de grupos con eje, frecuencia, amplitud y fase para animación secundaria determinista.
- El motor aplica contramovimiento de cabeza ante retroceso, pequeña inclinación durante ataques pesados y oscilación durante lanzamiento.
- En `HITSTUN` y `LAUNCHED`, los brazos se abren y retroceden para hacer legible la reacción corporal al golpe.

### Detalle por personaje
- **Pyroclast:** placas superpuestas adicionales en las piernas y movimiento secundario de cola.
- **Mecha-Kong:** dedos mecánicos diferenciados en ambas manos para mejorar la lectura de puños y agarres.
- **Bramble Titan:** enredaderas tubulares y espinas adheridas a ambos brazos.
- **Frost Yeti:** mechones adicionales en antebrazos, hombros y piernas, con variación de tono.
- **Abyss Kraken:** cuatro tentáculos curvos independientes frente al torso, con ventosas y movimiento oscilatorio; cola con movimiento secundario.
- **Cyber-Drake:** escamas/placas adicionales en torso y brazos, además de movimiento secundario de cola.

## Verificación ejecutada

- `npm run lint` — correcto (`tsc --noEmit`).
- `npm run verify:balance` — correcto.
- `npm run verify:stability` — correcto, 12 comprobaciones.
- `npm run verify:multiplayer-vfx` — correcto, 14 comprobaciones.
- `npm run verify:rig-animation` — correcto, 13 comprobaciones estáticas.

## Limitaciones conocidas

- La compilación de producción no se pudo completar en este entorno: falta el paquete opcional nativo `@rollup/rollup-linux-x64-gnu` requerido por Rollup.
- No se ha realizado una prueba visual de gameplay en navegador ni una validación de animaciones con cuatro jugadores simultáneos.
- Los modelos siguen siendo procedurales de Three.js. El esculpido de alta frecuencia, el pelaje basado en curvas/fibras avanzado y los rigs de deformación de Blender/GLB requieren una siguiente iteración con activos 3D externos.
- Las reacciones de cabeza, tentáculos y cola son movimiento procedural de grupos; no equivalen todavía a simulación física ni a deformación de piel por huesos.
