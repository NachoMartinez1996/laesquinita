# Ágora · Hoja de ruta

## 29/12/2026 · Versión 3.0.0


- [x] Mantener dirección, QR, datos y colas existentes del piloto. Separar los demás comercios por identificador y cuenta.
- [x] Selector, registro con rubros, permisos y gestión del equipo por el titular. Mantener la demo en el almacenamiento del navegador.
- [x] Muestra reiniciable del bazar, ventas con productos o por importe y relevo con fondo del turno anterior.
- [x] Pruebas de dominio sobre el importe libre, operaciones mixtas, vuelto, stock, fondo, medianoche y margen. Pruebas con cuentas ficticias en el emulador de Realtime Database.
- [x] Chromium en 320, 390 y 1366 px. Prueba sin conexión de la muestra, venta con vuelto, cambio de cajero, tres comercios, venta por importe y rechazo de una copia ajena.
- [ ] Comparar y respaldar las reglas activas de producción. Publicar las reglas de Ágora si se habilita el registro de comercios para cuentas verificadas. Validar acceso y revocación en dos dispositivos de prueba.
- [ ] Probar instalación, cámara y actualización desde la versión anterior en Android e iOS físicos.
- [ ] Escuchar qué se anota en cada venta, cómo se concilian las transferencias y qué información necesita el dueño en el relevo. Revisar el alcance de los permisos antes de operar con datos reales.


## 13/12/2026
- [x] Guía común, comprobación estática y versión visible corregida.
- Evidencia de código y alcance: Respaldo por entorno y cola de ventas pendientes, estados de conexión y sincronización; conservar protecciones de turnos, carrito y transacciones. Validar restauración con datos de prueba.
- [ ] Confirmar CI y pruebas reales (offline, actualización pospuesta, accesibilidad móvil, copia/restauración).
- [ ] Revisar continuidad de borradores y feedback de errores según cada flujo; no reemplazar módulos propios sin pruebas.
- [ ] Registrar evidencia antes de marcar tareas verificadas.
