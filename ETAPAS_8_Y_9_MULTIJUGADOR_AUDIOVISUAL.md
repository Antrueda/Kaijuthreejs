# Kaiju Brawler — Etapas 8 y 9: multijugador y pulido audiovisual

## Etapa 8 — Claridad y consistencia en multijugador

- En 2v2, los impactos fuertes muestran un anillo con color de equipo (azul para equipo 0 y naranja para equipo 1).
- Se mantiene la regla de hostilidad del motor: los aliados no reciben daño directo de su compañero.
- La Kill Cam final de FFA/2v2 encuadra a los luchadores supervivientes para que el desenlace se entienda mejor.
- El encuadre de cámara sigue usando las posiciones de los supervivientes y se adapta a la separación entre ellos.

## Etapa 9 — Pulido audiovisual optimizado

- Los conteos de partículas, humo y escombros se escalan con el nivel de calidad adaptativa.
- Se limitan los efectos acumulados antes de crear más objetos.
- Heat haze se omite en calidad mínima.
- La resolución de renderizado se adapta a la calidad: nivel bajo limita el pixel ratio y apaga sombras dinámicas; nivel medio reduce resolución y conserva sombras si el dispositivo no usa software GL; nivel alto permite hasta 2x de pixel ratio.
- Se añade límite de ocho voces simultáneas de impacto, liberando el cupo cuando termina cada sonido.
- No se añadieron efectos sonoros nuevos ni se modificó la mezcla musical; se priorizó controlar la carga de audio existente.

## Verificaciones ejecutadas

- `npm run lint`: correcto.
- `npm run verify:balance`: correcto.
- `npm run verify:stability`: correcto, 12 comprobaciones.
- `npm run verify:multiplayer-vfx`: correcto, 14 comprobaciones.

## Validación pendiente

No se ejecutó un build de producción completo en este entorno porque el paquete nativo de Rollup para Linux no estaba disponible dentro de las dependencias suministradas. Tampoco se realizaron pruebas manuales de partidas reales con cuatro mandos ni mediciones de rendimiento en diferentes GPUs. Los cambios están verificados por TypeScript y pruebas de integración estáticas, pero la validación de gameplay debe realizarse en el equipo local.

Comandos recomendados:

```bash
npm ci
npm run lint
npm run verify:balance
npm run verify:stability
npm run verify:multiplayer-vfx
npm run build
npm run dev
```
