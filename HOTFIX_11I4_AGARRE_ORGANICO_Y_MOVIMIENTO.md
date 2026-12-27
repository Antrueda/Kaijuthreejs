# Hotfix 11I.4 — Agarre orgánico y movimiento de Pyroclast

Se aplicó una nueva pasada sobre 11I.3, conservando los clips authored y los controles existentes.

### Cambios

1. El contacto del agarre utiliza la superficie de la palma y persiste en el espacio local de `bodyGroup` del adversario. El tether se recalcula después de actualizar las poses visibles del frame.
2. El GLB derivado 11I.4 suaviza los pesos de 18 volúmenes anatómicos. Placas, garras y espinas mantienen pesos rígidos.
3. La marcha y el salto conservan la cadena de pelvis, columna, cadera, rodilla, tobillo, brazos y cola de 11I.3, ahora con deformación de malla más continua.
4. La roca permanece unida al personaje durante brace/lift/drive y se libera al 72% del lanzamiento desde su posición mundial visible.
5. El nuevo GLB derivado se carga por el runtime; el GLB fuente 11F queda preservado.

### Validación

Ver `ETAPA_11I4_AGARRE_ORGANICO_Y_MOVIMIENTO_PYROCLAST.md` para resultados de todas las suites y limitaciones. No se afirma compilación Vite ni prueba visual completada: las dependencias no pudieron instalarse en el entorno de trabajo.
