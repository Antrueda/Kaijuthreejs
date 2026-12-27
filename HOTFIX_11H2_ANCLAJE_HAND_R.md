# Hotfix 11H.2 — Anclaje al hueso real Hand.R

## Causa raíz confirmada

En Pyroclast, `fighter.rig.rightArm` no representa la mano. El runtime 11F sincroniza ese pivote procedural con el hueso `Shoulder.R`. El hotfix 11H.1 interpretó ese pivote de hombro como si fuera la palma y aplicó además un offset de agarre grande, alejando todavía más el escombro.

## Corrección

- Se añadió `PyroclastRuntimeController.getRightHandWorldPose()` para consultar la posición y orientación mundial del hueso animado `Hand.R` del GLB visible.
- Pyroclast utiliza ese hueso como marco de referencia real para recogida, seguimiento clásico y ancla cinemática Jolt.
- Se eliminó el desplazamiento largo heredado del pivote de hombro. El centro del escombro usa ahora un offset corto y acotado desde el marco de la mano.
- Los Kaijus sin runtime GLB de Pyroclast conservan el fallback procedural anterior.
- La pose inicial y el seguimiento continuo comparten la misma transformación.

## Archivos modificados

- `src/game/animation/pyroclastRuntime.ts`
- `src/game/combat/objectGrabbing.ts`
- `src/game/engine.ts`

## Validación pendiente

La corrección aborda la causa identificada en el código, pero requiere `npm ci`, `npm run lint`, `npm run build` y prueba visual en navegador. Confirmar especialmente recogida, reposo, caminar, giro, salto y lanzamiento. No declarar el agarre cerrado hasta comprobar contacto visible con la palma y dedos.
