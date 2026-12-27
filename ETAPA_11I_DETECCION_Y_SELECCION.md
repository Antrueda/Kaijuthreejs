# Etapa 11I — Agarre de personajes

## Alcance de la primera entrega: 11I.1

La primera subetapa incorpora adquisición frontal, selección por distancia y clasificación anatómica inicial del contacto. No sustituye todavía el sistema de sujeción existente ni habilita forcejeos completos.

## Implementación 11I.1

- `src/game/combat/characterGrabbing.ts` define perfiles de adquisición para Pyroclast, Mecha-Kong, Bramble Titan, Cyber-Drake, Frost Yeti y Abyss Kraken.
- La selección considera alcance horizontal, separación vertical y cono frontal del atacante.
- Se rechazan objetivos eliminados, invulnerables, ya agarrados, que estén agarrando a otro Kaiju o que se encuentren en estados incompatibles (esquiva, agarre, lanzamiento o colgado de borde).
- La búsqueda aplica primero las reglas de hostilidad y equipos del modo de juego.
- `startGrab` deja de seleccionar un enemigo arbitrario si no existe un objetivo válido delante y dentro del alcance.
- Al adquirir el objetivo, se consulta `resolveFighterContact` con los volúmenes anatómicos vivos del rig. Se guarda la parte corporal alcanzada (`head`, `torso`, `pelvis`, extremidades, alas, cola o tentáculos), el punto y la normal del contacto.
- El objetivo se orienta hacia el atacante. Jolt sigue siendo opcional; el agarre clásico permanece como fallback.
- Los datos anatómicos guardados se limpian al lanzar o interrumpir el agarre.

## Controles

Se conserva el control de agarre existente. La adquisición nueva solo lo acepta cuando hay un adversario válido dentro del arco frontal y el alcance de la especie.

## Límites conocidos

Esta entrega no implementa aún poses de manos/dedos sobre la parte corporal seleccionada, agarre de dos manos, resistencia activa, escapes, derribos ni levantamientos. Esos sistemas pertenecen a 11I.2–11I.7. La nueva parte anatómica se registra para que la siguiente subetapa pueda construir el punto de sujeción visual sobre el hueso/volumen correcto.

## Verificación

```bash
npm run verify:character-grabbing-11i
npm run verify:object-grabbing-11h
npm run verify:physics-11g-hotfix
npm run verify:animation-polish-11g
```

La verificación estática no sustituye pruebas visuales de adquisición con los seis Kaijus y en modos por equipos/FFA.
