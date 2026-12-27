# Hotfix 11H.3 — Sujeción directa al hueso Hand.R

## Motivo del hotfix

La prueba visual de 11H.2 confirmó que seguir calculando la posición mundial de `Hand.R` y convertirla después al espacio de `bodyGroup` no garantiza contacto visual. El objeto seguía siendo un hijo de otro pivote del rig y, además, el cuerpo físico experimental de Jolt podía mantener una pose visual independiente.

## Cambio aplicado

- Se expone `getRightHandBone()` desde `PyroclastRuntimeController`.
- Cuando Pyroclast recoge escombro, `rubbleMesh` pasa a ser hijo directo del hueso animado `Hand.R`.
- La transformación local de la roca se inicializa en el origen de la palma (`position = 0`, `quaternion = identity`).
- Para Pyroclast no se crea un segundo cuerpo/constraint de Jolt para la representación visual del escombro. Así Jolt ya no puede separar la roca de la mano.
- `updateClassicRubbleCarryVisual()` deja de recalcular la posición cuando el objeto ya es hijo de `Hand.R`.
- Al lanzar, se calcula el origen desde la pose mundial de la mano y se desacopla la malla conservando su transformación mundial.
- Los demás Kaijus conservan el flujo procedural/Jolt anterior.

## Archivos modificados

- `src/game/animation/pyroclastRuntime.ts`
- `src/game/engine.ts`

## Verificaciones estáticas realizadas

- Confirmada la existencia del nodo `Hand.R` en el GLB runtime 11F.
- Confirmada la jerarquía `Shoulder.R -> UpperArm.R -> Forearm.R -> Hand.R`.
- Confirmados los tres nodos de dedos hijos de `Hand.R`.
- Confirmada la ruta de parenting directo, la exclusión del recálculo por `bodyGroup` y el desacoplamiento al lanzar.
- Confirmada la preservación del fallback para especies sin `PyroclastRuntimeController`.

## Validación pendiente en el entorno del juego

Este paquete no declara el agarre visualmente aprobado. Es necesario ejecutar `npm ci`, `npm run lint`, `npm run build` y probar en navegador: recogida, reposo, caminar, giro, salto y lanzamiento. La captura del siguiente ensayo debe mostrar la roca centrada en la mano, no junto al hombro.
