# Etapa 10I — Hurtboxes anatómicos por especie

## Objetivo

Refinar los contactos de combate para que los ataques puedan identificar extremidades y apéndices concretos, no solo las tres regiones generales (cabeza, torso y zona inferior).

## Implementación

- `src/game/combat/impactContact.ts` amplía `KaijuContactPoint` con `part` y admite volúmenes elipsoidales orientados en coordenadas mundiales.
- `src/game/engine.ts` muestrea la matriz, posición, rotación y escala actuales de los pivotes del rig antes de resolver un contacto.
- Los seis perfiles ajustan radios diferentes para brazos y piernas, además de perfiles para colas, alas y tentáculos.
- Se generan volúmenes específicos para cabeza, ambos brazos, ambas piernas y los apéndices disponibles en cada especie.
- Cyber-Drake recibe volúmenes independientes para las dos alas; Pyroclast, Cyber-Drake y Abyss Kraken reciben volúmenes para la cola; Abyss Kraken recibe un volumen para cada segmento articulado de sus cuatro cadenas tentaculares.
- La región general (`head`, `torso`, `lower`) se conserva para mantener la compatibilidad con las reacciones físicas 10F. La parte anatómica (`leftArm`, `rightLeg`, `tail`, `leftWing`, `tentacle`, etc.) se conserva para depuración y futuras reacciones por extremidad.
- La herramienta F3 de la etapa 10H dibuja también los volúmenes dinámicos de apéndices, siguiendo su orientación y escala actuales. Los objetos de depuración se liberan al destruir el rig.

## Verificación

Ejecutar:

```bash
npm run lint
npm run verify:balance
npm run verify:stability
npm run verify:multiplayer-vfx
npm run verify:rig-animation
npm run verify:expressions-10e
npm run verify:impact-reactions-10f
npm run verify:impact-contact-10g
npm run verify:impact-debug-10h
npm run verify:anatomical-hurtboxes-10i
```

La prueba 10I incluye contactos sintéticos con brazo izquierdo, pierna derecha, cola, ala rotada y tentáculo, además de compatibilidad con llamadas antiguas sin volúmenes dinámicos.

## Limitaciones

- Los hurtboxes siguen siendo elipsoides aproximados; no son colisión por triángulo ni deformación de malla.
- Las alas y colas usan volúmenes simplificados; el sistema puede requerir ajuste visual por animación y por skin.
- Las zonas de daño continúan agrupadas en cabeza, torso y zona inferior. La identificación anatómica adicional prepara reacciones por extremidad, pero no altera daño ni knockback.
- La compilación de producción debe volver a probarse en un entorno con el binario de Vite ejecutable y el paquete opcional de Rollup correspondiente instalado.
- Se recomienda probar F3 en partidas FFA y 2v2 con todos los personajes y diferentes skins antes de ajustar radios finales.
