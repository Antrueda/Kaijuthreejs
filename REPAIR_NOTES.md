# Notas de reparación — Kaiju Brawler

## Cambios incluidos

- El constructor del motor ahora detiene la inicialización si no se puede crear el renderer WebGL. La aplicación muestra una pantalla de error explicativa en vez de continuar con una escena incompleta.
- Los agarres buscan al rival hostil más cercano, en lugar de asumir que todo luchador solo tiene un rival principal.
- Los efectos de área de peligros, zonas de estado, estructuras, eventos de arena y rayos orbitales recorren a todos los luchadores vivos.
- Los potenciadores pueden ser recogidos por los luchadores adicionales y el rayo orbital busca un objetivo hostil.
- La resolución del tiempo en FFA y 2 contra 2 compara a todos los participantes y actualiza `winnerTeam` y `winnerFighterId`.
- Las zonas de estado respetan los equipos en 2 contra 2 y no afectan al compañero del propietario.
- Los peligros de arena liberan sus geometrías y materiales cuando se reconstruye el escenario.
- Se libera el material individual de la roca transportada por cada luchador sin destruir la geometría compartida.
- Los controles no capturan teclas mientras el foco está en un campo editable.
- La tecla P sigue funcionando como pausa salvo que haya sido asignada explícitamente a una acción.
- Las lecturas de un mismo mando comparten el estado de botones durante el frame, evitando que el segundo lector pierda pulsaciones recién detectadas.
- El botón táctil de guardia cancela el temporizador anterior antes de programar el siguiente.
- El README se actualizó para describir el proyecto y eliminar el paso obsoleto de `GEMINI_API_KEY`.

## Corrección de la auditoría anterior

Los seis retratos importados por `src/game/roster.ts` sí están presentes en `src/assets/images/` dentro del ZIP. La observación anterior sobre imágenes ausentes fue incorrecta; no se modificaron ni eliminaron esos recursos.

## Verificación pendiente

No pude ejecutar `npm run lint` ni `npm run build` en este entorno porque las dependencias no están instaladas y el registro npm no está disponible en modo offline. La comprobación con el TypeScript global se detuvo por la ausencia de React, Three.js y sus tipos, por lo que no cuenta como una compilación válida.

Después de extraer el ZIP, ejecuta:

```bash
npm install
npm run lint
npm run build
```

Si cualquiera de los dos comandos de comprobación devuelve errores, conserva la salida completa para poder corregirlos con precisión.
