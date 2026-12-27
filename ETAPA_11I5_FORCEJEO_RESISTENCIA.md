# Etapa 11I.5 — Forcejeo y resistencia entre Kaijus

## Estado
Implementación base integrada. Requiere prueba de juego con dos mandos/CPU para ajustar tiempos y dificultad.

## Mecánicas
- La presa puede intentar escapar con ataque, agarre, golpe fuerte, esquiva, salto o especial.
- Cada acción genera progreso de escape ponderado por masa y perfil de especie.
- El agarre tiene una reserva de sujeción que disminuye lentamente y más rápido bajo forcejeo.
- Mantener guardia permite al atacante bracear y reduce el drenaje de sujeción.
- El HUD muestra por separado `ESCAPE` para la presa y `SUJECIÓN` para quien agarra.
- El progreso visible se normaliza al umbral real de cada especie, por lo que 100% siempre significa que el agarre se rompe.
- La IA tiene perfiles de resistencia por dificultad. El dummy de práctica puede resistirse con frecuencia baja, pero ya no queda bloqueado por el modo de práctica.
- Un impacto fuerte contra quien está agarrando interrumpe el agarre y separa a ambos luchadores sin convertir la interrupción en un lanzamiento voluntario.

## Controles
- Iniciar agarre: `F`.
- Cambiar dirección del lanzamiento: `WASD` mientras se sujeta.
- Lanzar: `F` o `J` (también se acepta especial como liberación).
- Derribo: `U` / `E` (acción de golpe fuerte) mientras se sujeta.
- Escapar: combinar `J`, `F`, golpe fuerte, esquiva, salto y especial.
- Brace del atacante: mantener guardia.

## Límites
El sistema usa un anclaje anatómico determinista para que el punto de contacto visual permanezca en la superficie del rival. La unión completa de cuerpos articulados con restricciones físicas queda para una evolución posterior del Active Ragdoll; el prototipo Jolt no se usa como agarre general de producción.
