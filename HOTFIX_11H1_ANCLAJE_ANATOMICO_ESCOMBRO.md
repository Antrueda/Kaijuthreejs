# Hotfix 11H.1 — Anclaje anatómico del escombro

## Problema observado

La roca se separaba visualmente de la mano y su posición/orientación no coincidía con el brazo animado. El transporte calculaba el desplazamiento con el yaw global del Kaiju, aunque el brazo tenía una rotación propia por la animación.

## Corrección

- Se reemplazó `resolveHeldObjectCenter` por `resolveHeldObjectPose`.
- La pose del objeto se calcula desde el cuaternión mundial del brazo derecho.
- El offset de agarre se aplica en el eje local +Z de la mano, hacia la zona de los dedos.
- La posición y rotación mundiales se convierten al espacio local de `bodyGroup` antes de actualizar `rubbleMesh`.
- La recogida y el seguimiento clásico comparten el mismo offset para evitar saltos al iniciar el transporte.
- El ancla y el cuerpo del objeto en Jolt reciben la orientación de la mano, manteniendo el prototipo bajo sus restricciones originales de laboratorio.

## Archivos modificados

- `src/game/combat/objectGrabbing.ts`
- `src/game/engine.ts`
- `src/game/physics/joltPrototype.ts`
- `scripts/verify-object-grabbing-11h.mjs`
- `scripts/verify-jolt-prototype-11g.mjs`
- `ETAPA_11H_AGARRE_DE_OBJETOS.md`

## Verificación ejecutada

- Agarre de objetos 11H: 8/8.
- Jolt 11G hotfix: 38/38.
- Pulido de animaciones Pyroclast 11G: 19/19.

La instalación de dependencias no terminó dentro del entorno de ejecución; por eso no se declara compilación TypeScript ni build Vite satisfactorios. Hace falta ejecutar `npm ci`, `npm run lint` y `npm run build`, además de una comprobación visual en navegador.

## Pendiente visual

Comprobar con Pyroclast: recogida, reposo, caminar, giro, salto y lanzamiento. La referencia de los cuatro puntos de contacto no equivale todavía a falanges articuladas con skinning; el hotfix corrige el anclaje y la orientación del objeto, no añade huesos nuevos a la mano.
