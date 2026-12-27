# Etapa 11I — Cierre mecánico de agarre entre personajes

## Estado
Mecánicas principales integradas. La aceptación visual final queda pendiente de una prueba interactiva.

## Sistemas incluidos
- 11I.1: detección, alcance, arco frontal, estados inválidos y selección del rival.
- 11I.2: punto anatómico real, referencia local de `bodyGroup` y sincronización de palma-superficie.
- 11I.3: proximidad, contacto visible y perfiles de sujeción.
- 11I.4: continuidad de la sujeción y articulación/skin weights de Pyroclast.
- 11I.5: forcejeo con entradas de escape, resistencia por masa/especie, brace y medidores HUD.
- 11I.6: lanzamiento direccional y liberación por ataque/agarre/especial.
- 11I.7: derribo con golpe fuerte, contacto anatómico conservado e impulso aplicado una sola vez.
- 11I.8: interrupción del agarre por impactos al portador, comportamiento CPU y dummy, limpieza de estados.

## Control
- `F`: iniciar agarre.
- `WASD`: orientar el lanzamiento mientras se sujeta.
- `F` o `J`: lanzar.
- `U` / `E`: derribo mientras se sujeta.
- La presa puede escapar con `J`, `F`, golpe fuerte, esquiva, salto o especial.
- Mantener guardia bracea y preserva la sujeción.

## Resultado técnico
El sistema ya no depende de un simple tiempo fijo de captura: la presa puede escapar, el atacante puede perder la sujeción, un impacto puede interrumpir el agarre y el derribo se conecta al controlador de caída 11J.

## Limitaciones
La animación final de levantamiento con dos manos y el contacto específico por especie aún necesitan una pasada visual de animación. El sistema mecánico se considera integrado; no se afirma que todos los clips anatómicos estén artísticamente terminados.
