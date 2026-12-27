# Hotfix 11H.5 — Microcentrado del escombro en Pyroclast

## Ajuste

La prueba visual de 11H.4 mostró una mejora clara, pero el centro del escombro aún quedaba ligeramente desplazado a la derecha del eje del torso. Se conserva el mismo socket animado `Chest`, la misma profundidad y altura, y se reduce únicamente el offset lateral local de `X=0.38` a `X=0.18`.

## Alcance

- Se actualiza el offset tanto al recoger como durante el seguimiento del escombro.
- No se modifica el socket, la jerarquía del rig, la escala, la orientación ni el origen del lanzamiento.
- No se altera el comportamiento de los Kaijus procedurales/no remodelados: mantienen su agarre elevado centrado en `bodyGroup` (`X=0`).
- La posición mundial de la malla sigue siendo la única fuente para generar el proyectil al lanzar.

## Verificación

- La suite `scripts/verify-object-grabbing-11h.mjs` se actualiza para exigir el nuevo offset `position.set(0.18, -0.72, 0.68)`.
- Debe ejecutarse `npm run verify:object-grabbing-11h`.
- La validación visual en navegador sigue siendo necesaria para confirmar el microajuste con Pyroclast en reposo, movimiento, giro y lanzamiento.
- No se declara validada la compilación TypeScript/Vite en este paquete: no se incluyeron dependencias `node_modules`.
