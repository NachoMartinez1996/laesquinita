# Hoja de ruta PWA — laesquinita

## Revisión PWA del 13/12/2026 · 2.6.12

- [x] Borradores de productos separados por negocio, entorno, usuario y registro. Los campos seleccionados del proveedor duran solo en la pestaña. Se mantienen la cola de operaciones y la separación entre demostración y negocio.
- [x] Pruebas locales con datos ficticios. Nueve pruebas de dominio, interfaz en tres tamaños, recuperación de producto, catálogo de 120 artículos, rechazo de otro entorno, restauración en demostración y reglas en el emulador.
- [x] Guía común v1.1, versión visible, caché y novedades comprobadas. En Chromium se probaron los tres temas, la copia de enlace e invitación, los enlaces de contacto sin envío, teclado y foco del diálogo, reapertura sin red y actualización fallida y pospuesta.
- [ ] Instalar en Android e iOS y validar orientación, zoom, lector de pantalla, compartir y apertura de canales externos. La recuperación de un negocio real sigue reservada a la administración.

Los resultados corresponden a la rama de trabajo. La revisión no modifica las reglas ni los datos de producción.

## Antecedentes del 13/12/2026
- [x] Guía común, comprobación estática y versión visible corregida.
- Evidencia de código y alcance: Respaldo por entorno y cola de ventas pendientes, estados de conexión y sincronización; conservar protecciones de turnos, carrito y transacciones. Validar restauración con datos de prueba.
