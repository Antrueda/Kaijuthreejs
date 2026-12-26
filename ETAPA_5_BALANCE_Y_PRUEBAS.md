# Kaiju Brawler — Etapa 5: balance y verificación

## Ajustes de balance realizados
Se centralizaron los parámetros de los seis especiales en `src/game/combat/kaijuAbilities.ts`. El motor ahora lee de esos perfiles el enfriamiento, velocidad, componente vertical, gravedad, daño, retroceso, multiplicador contra escudo, radio y duración del proyectil.

| Kaiju | Enfriamiento (s) | Daño por impacto | Retroceso base | Proyectiles |
|---|---:|---:|---:|---:|
| Pyroclast | 1.18 | 13 | 14 | 1 |
| Mecha-Kong | 1.14 | 11 | 12 | 1 |
| Bramble Titan | 1.20 | 10 | 10 | 1 |
| Cyber Drake | 0.86 | 7 | 8.5 | 2 |
| Frost Yeti | 1.12 | 12 | 13 | 1 |
| Abyss Kraken | 1.20 | 11 | 11 | 1 |

Cyber Drake conserva dos orbes de menor daño individual; el balance debe evaluarse también por la probabilidad de conectar ambos. Pyroclast mantiene el perfil de impacto más fuerte, mientras Bramble Titan sacrifica daño y retroceso por un proyectil de trayectoria elevada. Los parámetros son una calibración inicial, no resultados de telemetría de partidas.

## Verificaciones añadidas
- Nuevo comando `npm run verify:balance`.
- Comprueba que existan los seis perfiles, que sus campos estén completos y que cooldown, daño y retroceso respeten rangos de seguridad.
- Comprueba que `engine.ts` consuma los parámetros centralizados y que Cyber Drake mantenga sus dos orbes.
- Resultado ejecutado: `Balance OK: 6 perfiles completos, rangos válidos y motor conectado a los parámetros.`
- TypeScript estricto aislado para los módulos de balance, cámara, retroceso y recuperación: correcto.

## Limitaciones de pruebas
`npm run lint` no pudo completar la comprobación integral porque no están instaladas las dependencias del proyecto (React, Three.js y tipos asociados). No se pudo ejecutar una partida automatizada ni medir tasas de victoria, tiempos medios de KO o rendimiento real de los especiales. Por tanto, los números son un primer ajuste de diseño que requiere pruebas de juego y posterior iteración.
