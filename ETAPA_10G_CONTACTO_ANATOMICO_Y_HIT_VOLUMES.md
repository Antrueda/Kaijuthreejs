# Etapa 10G — Contacto anatómico y hit volumes

## Objetivo

Dejar de decidir los golpes cuerpo a cuerpo únicamente por la distancia entre centros y empezar a resolver el contacto contra volúmenes anatómicos simplificados. El punto resultante alimenta las reacciones, los efectos visuales y la cámara de impacto.

## Cambios

- Se añadió `src/game/combat/impactContact.ts` con volúmenes elipsoidales de cabeza, torso y zona inferior.
- Los volúmenes tienen ajustes por especie para representar las diferencias de silueta de Pyroclast, Mecha-Kong, Bramble Titan, Cyber-Drake, Frost Yeti y Abyss Kraken.
- La consulta transforma el origen del ataque al espacio local del luchador mediante su yaw y escala actual (incluye el squash/stretch vigente y el pequeño bob vertical del cuerpo).
- Se calcula el punto de superficie más próximo sobre cada elipsoide. Para puntos exteriores se resuelve la proyección con bisección del multiplicador de Lagrange; si el origen cae dentro del volumen, se usa una proyección radial estable.
- Cada resultado incluye punto de contacto en coordenadas mundiales, normal de superficie, zona anatómica, lado local y distancia hasta el punto.
- La colisión de ataques cuerpo a cuerpo compara el alcance con la superficie del hurt volume, con un ajuste de alcance para conservar aproximadamente la envolvente de combate previa.
- La altura del volumen de ataque diferencia uppercut, barrido, meteor y ataques de altura media.
- Los proyectiles primero hacen una comprobación gruesa económica y después validan la distancia al hurt volume.
- Los ataques pesados y especiales físicos propagan el punto de origen de su impacto; los pulsos de área también pueden resolver el punto de superficie más cercano.
- `applyKaijuHit` acepta un contacto opcional. Cuando existe, prioriza su zona y lateralidad, y genera sparks, daño flotante, efectos de bloqueo/parada y Kill Cam en el punto de contacto.
- El cálculo de daño, porcentaje, knockback, estados, reglas de equipo y stocks permanece separado de la geometría de contacto.

## Alcance y limitaciones

- Los volúmenes son hurt volumes elipsoidales anatómicos, no colisiones por triángulo contra la malla renderizada ni simulación completa de tejidos o física rígida.
- El contacto se calcula con el origen del volumen de ataque existente y el volumen anatómico del objetivo. Los ataques en área y peligros ambientales conservan sus radios de área; cuando no proporcionan un origen de contacto específico, `applyKaijuHit` mantiene el punto visual de respaldo.
- Los cuerpos pueden deformarse visualmente mediante squash/stretch y tienen bob vertical. Se incluye su escala y bob; la torsión instantánea de `bodyGroup` no reconstruye los hurt volumes en esta fase.
- La consulta se ejecuta al confirmar un impacto o al pasar la preselección de un proyectil cercano, no en cada frame para todos los pares de luchadores.

## Verificación

- `npm run lint`
- `npm run verify:balance`
- `npm run verify:stability`
- `npm run verify:multiplayer-vfx`
- `npm run verify:rig-animation`
- `npm run verify:expressions-10e`
- `npm run verify:impact-reactions-10f`
- `npm run verify:impact-contact-10g` — pruebas geométricas de zona, lado, normal, rotación, escala y alcance, más comprobaciones de integración.

Las pruebas geométricas y de integración no sustituyen una validación visual/manual de colisiones en partidas reales. La compilación de producción se debe confirmar en un entorno con las dependencias opcionales de Rollup instaladas correctamente.
