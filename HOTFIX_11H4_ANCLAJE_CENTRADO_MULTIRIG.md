# Hotfix 11H.4 — Anclaje centrado multirig

## Problema reproducido

Las capturas posteriores a 11H.3 muestran el escombro desplazado a la derecha y por encima del Kaiju. El origen `Hand.R` es el origen de la muñeca, no el centro visual de la palma ni un punto centrado delante del torso. En Pyroclast, el hueso está desplazado lateralmente respecto al pecho. En las especies sin rig de producción, el fallback seguía derivando la posición del pivote del hombro, por lo que heredaba el desplazamiento lateral. Además, el lanzamiento utilizaba una aproximación de la mano, no la posición real de la malla visible.

## Corrección aplicada

- Pyroclast remodelado: se expone `getRubbleCarryAnchorBone()` y se usa el hueso animado `Chest` como socket de transporte.
- El escombro se coloca en el espacio local del pecho en `(0.38, -0.72, 0.68)`. Esta posición centra el volumen delante del torso y deja la mano derecha en contacto con su cara cercana durante `Pyroclast_Carry_Rubble`.
- Se abandona `Hand.R` como origen del volumen grande. `Hand.R` se conserva para consultas de alcance y contacto.
- Kaijus procedurales/no remodelados: se conserva el estilo de transporte elevado, pero se fija en `bodyGroup` con X=0 (`0, 3.35, 0.65`), eliminando el desplazamiento lateral heredado del hombro.
- La recogida y el seguimiento mantienen el mismo socket y la misma transformación local; si el runtime de Pyroclast termina de cargar después de la recogida, el objeto migra al socket `Chest`.
- El lanzamiento captura la posición mundial de la malla visible y genera el proyectil exactamente desde ese punto, evitando que el objeto aparezca en un origen distinto del escenario.
- El anclaje visual del escombro deja de depender de una segunda transformación de posición procedente de Jolt. Jolt continúa siendo opcional para el resto del prototipo físico.

## Archivos modificados

- `src/game/animation/pyroclastRuntime.ts`
- `src/game/engine.ts`
- `scripts/verify-object-grabbing-11h.mjs`

## Validaciones

- Suite estática de regresión `npm run verify:11h-static`: superada. Incluye Etapa 10, coherencia 11F, Jolt 11G, pulido de animación y agarre 11H.
- Agarre 11H.4: 9/9 comprobaciones. Jolt 11G: 38/38. Pulido de animaciones 11G: 19/19. Las suites estáticas de Etapa 10 y coherencia 11F también finalizaron correctamente.
- `npm ci` agotó el tiempo disponible en este entorno. Por ello, `npm run lint` y `npm run build` no pudieron validarse con las dependencias completas; una ejecución global de `tsc` indicó que faltan los tipos React/Three del proyecto.
- Pendiente de prueba visual en navegador con Pyroclast y al menos dos Kaijus antiguos; verificar recogida inicial, caminar, giro, salto, soltado y lanzamiento.

## Criterio visual de aceptación

- Pyroclast: el escombro queda centrado delante del torso, con la mano derecha tocando la cara cercana.
- Kaijus antiguos: el escombro permanece arriba, pero alineado con el eje central del cuerpo.
- El objeto no queda anclado al centro de la arena ni aparece desplazado a la derecha después de la primera actualización.
- El proyectil sale desde la ubicación visible del escombro en el último frame de transporte.
