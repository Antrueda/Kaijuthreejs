# Hotfix 11G — Estabilidad de agarres y animación de Pyroclast

## Síntoma

Se reportaron congelamientos al agarrar personajes u objetos y una capa de animación secundaria demasiado discreta o irregular.

## Medida de contención

Jolt ya no se activa con un parámetro de URL por sí solo. Requiere simultáneamente un servidor Vite de desarrollo, `VITE_ENABLE_JOLT_LAB=true` y `?joltPhysics=lab`. En uso normal/producción queda deshabilitado y se conserva el sistema clásico de agarres.

## Protecciones del bridge

- Un único paso fijo de 1/60 s por frame; no recupera tiempo perdido en una ráfaga de subpasos.
- Límite de velocidad e impulsos para cuerpos físicos experimentales.
- Liberación de handles temporales de shapes, vectores, poses y settings.
- Rechazo de poses no finitas.
- Rechazo de anclas teletransportadas; se libera el vínculo y vuelve el agarre clásico.
- Limpieza independiente de constraint y cuerpos tras errores.
- La roca sostenida vuelve a seguir visualmente la mano en el sistema clásico aunque Jolt no esté activo.

## Animación

El overlay secundario de Pyroclast tiene intensidades contextuales más visibles para locomoción, salto, ataques, agarres, carga de escombros y habilidades. El peso del overlay se amortigua al cambiar de estado; cada frame se reconstruye a partir de la pose original del mixer para evitar acumulación.

## Cómo usar

Uso normal: no definas `VITE_ENABLE_JOLT_LAB`; tampoco necesitas ningún parámetro URL.

Laboratorio experimental (solo desarrollo): define `VITE_ENABLE_JOLT_LAB=true` antes de iniciar Vite y añade `?joltPhysics=lab`. No utilizar en partidas normales ni en producción.

## Validación y límites

Las verificaciones estáticas y de regresión pueden ejecutarse con los scripts del proyecto. No sustituyen la compilación, el arranque de Vite ni la prueba física en navegador. El solver Jolt se ejecuta en WebAssembly síncrono en el hilo principal; JavaScript no puede cancelar un `Step()` si el solver se queda bloqueado. Por esta razón, el prototipo permanece desactivado por defecto hasta una validación real de runtime.

## Comandos de regresión

- `npm run verify:11g-hotfix-static`: suites estáticas/regresión que no sustituyen TypeScript.
- `npm run lint`: typecheck completo cuando las dependencias estén instaladas.
- `npm run build`: compilación de producción.
