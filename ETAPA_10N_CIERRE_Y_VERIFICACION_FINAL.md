# Etapa 10N — Cierre y verificación final de la transformación

## Alcance

La 10N agrega una tarea de verificación integral que reúne TypeScript y todas las suites automatizadas de las etapas 10A–10M presentes en el proyecto.

## Comando principal

```bash
npm run verify:stage-10
```

El comando ejecuta:

1. `tsc --noEmit`.
2. Balance de personajes.
3. Estabilidad y Kill Cam.
4. Multijugador y presupuestos audiovisuales.
5. Rigs y animación por especie.
6. Expresiones faciales.
7. Reacciones físicas.
8. Contacto anatómico.
9. Depuración visual.
10. Hurtboxes por especie.
11. Reacciones anatómicas por parte.
12. Deformación corporal.
13. Movimiento secundario.
14. Perfiles de calidad visual.

## Criterio de cierre y limitaciones

Las suites automáticas pueden comprobar tipos, fórmulas, límites y señales de integración; no prueban el aspecto visual final en el navegador. Se recomienda validar las seis criaturas en movimiento, las colisiones F3, partidas FFA y 2v2 con cuatro mandos, consumo de GPU/CPU y pérdida/restauración del contexto WebGL.

La compilación Vite se informa por separado. No se declara aprobada si faltan dependencias nativas de Rollup en el entorno de construcción.
