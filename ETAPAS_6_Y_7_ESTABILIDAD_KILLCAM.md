# Kaiju Brawler — Etapas 6 y 7

Base de trabajo: `Kaijuthreejs-main.zip` entregado por el usuario. Se conservaron sus reparaciones de inicio, multijugador, controles y limpieza de recursos.

## Etapa 6 — Estabilidad y rendimiento

- Monitoriza el tiempo medio de frame con suavizado.
- Si el frame medio supera aproximadamente 33 ms durante 2,5 segundos, baja un nivel de calidad.
- Si se mantiene por debajo de 19 ms durante 8 segundos, recupera un nivel.
- Tiene tres niveles internos de calidad adaptativa.
- Limita y libera efectos acumulados: partículas, anillos de choque, humo, heat haze, afterimages, escombros, arcos, proyectiles y zonas de estado.
- Revisa los presupuestos cada 350 ms para no añadir trabajo de gestión en cada frame.
- Registra errores JavaScript, promesas rechazadas y pérdida/restauración del contexto WebGL con datos del estado de la partida.
- La calidad adaptativa no elimina luchadores ni modifica daño, colisiones o reglas de combate.

## Etapa 7 — Kill Cam contextual

- Los impactos fuertes (retroceso >= umbral existente) activan cámara lenta en FFA/2v2 cuando quedan exactamente dos luchadores vivos.
- Se añade un enfriamiento para evitar cámaras repetidas.
- El KO que decide un combate FFA o 2v2 activa una cámara final más larga e intensa.
- El KO definitivo en 1v1 también usa la cámara final.
- Una cámara final puede reemplazar una cámara de impacto que ya esté activa.
- Se ajusta la prioridad de cámara en `match_over` para que la cámara final no sea tapada por la órbita de victoria.
- Se mantienen las cámaras existentes de definitivas, finishers, choques y KO.

## Verificaciones ejecutadas

- `npm run lint`: correcto.
- `npm run verify:balance`: correcto.
- `npm run verify:stability`: correcto (12 comprobaciones de integración).

## Build

No se pudo validar `npm run build` en este entorno. El ZIP original incluía `node_modules` de Windows; en este entorno Linux Vite no podía ejecutarse por permisos y faltaba el binario nativo de Rollup para Linux. Se intentó reinstalar la dependencia opcional, pero la instalación no terminó. Para evitar volver a distribuir módulos incompatibles, el ZIP de entrega excluye `node_modules` y `dist`.

En el equipo local, desde la carpeta del proyecto:

```bash
npm ci
npm run lint
npm run verify:balance
npm run verify:stability
npm run build
npm run dev
```

Los umbrales son una primera calibración técnica; hay que observar FPS y comportamiento en partidas reales con cuatro jugadores y muchos efectos.
