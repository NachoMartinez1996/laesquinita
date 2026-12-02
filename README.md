# La Esquinita 2.0.1 — piloto comercial
PWA para inventario, ventas y caja. Nombre editable; datos organizados por negocio, piloto fijo STORE_ID=laesquinita. No es aún un servicio multiempresa público.
## Preparación
1. Exportar copia completa JSON de Realtime Database desde Firebase Console. Conservar nodos antiguos productos, categorias, turnos, historialTurnos. No se realizó migración automática.
2. Habilitar Google en Authentication, autorizar nachomartinez1996.github.io; opcionalmente correo/contraseña con correo verificado.
3. Publicar database.rules.json en Realtime Database > Rules, NO Firestore. Bloquea acceso a datos antiguos desde clientes; consola conserva acceso. Sin vencimiento.
4. Cada operador inicia sesión y ve su UID si no tiene permiso. En consola crear negocios/laesquinita/miembros/<UID>/activo con valor booleano true. Repetir para ambos operadores. Solo cuentas verificadas. No hay autorregistro de miembros.
5. Migrar copia de productos, categorias, historialTurnos a negocios/laesquinita/operacion junto con config {name:"La Esquinita",currency:"ARS"}. Conservar IDs. Conciliar turno antiguo activo antes de archivar; revisar duplicados y datos incompletos. No sobrescribir si ya hay datos nuevos. Para iniciar vacío, la primera operación crea estructura y categorías.
6. Probar ventas, caja, turnos y permisos con datos de prueba antes del uso comercial.
## Límites
La demo usa IndexedDB, separada de Firebase; empieza vacía, funciona offline tras precache. Modo comercial requiere internet para confirmar operaciones. No hay cola offline real todavía. Cámara usa BarcodeDetector nativo si disponible; alternativa manual y lector tipo teclado en campo de búsqueda. No hay comprobantes fiscales ni cobros automáticos.
Los miembros autorizados comparten permisos de gestión sobre operacion; reglas no impiden toda manipulación deliberada por un miembro. Las transacciones protegen consistencia del flujo normal. Falta granularidad de roles, validación completa backend y pruebas de reglas en Emulator antes de sumar negocios. El historial crece dentro del nodo transaccional, revisar escalabilidad posteriormente.
GitHub Pages no publica reglas de Firebase.

## Pruebas
Ejecutar `node tests/domain.test.mjs` (Node moderno, sin dependencias). Estas pruebas no sustituyen las pruebas de navegador ni de Firebase Emulator. La versión 2.0.1 protege el carrito mientras se registra la compra y permite cambiar de cuenta.

## 2.1.0
Proveedores, compras de un producto por registro, costo promedio ponderado, lotes y vencimientos, descuento FEFO, precios masivos, estadísticas filtradas y restauración JSON del mismo entorno. Restauración no permite turnos abiertos y requiere confirmación escrita. Los lotes sin fecha no bloquean venta; vence al finalizar la fecha registrada. Compras de proveedores no descuentan efectivo de caja. El usuario indicó que el inventario experimental anterior puede quedar sin migrar: comenzar vacío. No borrar nodos históricos desde el cliente.

## 2.2.0
Ventas comerciales: persistencia previa en IndexedDB por comercio/UID, IDs idempotentes, proyección local y sincronización en orden. En una sesión autorizada con turno abierto y copia inicial descargada, pueden registrarse ventas pendientes sin conexión. No hay acceso comercial offline después de reiniciar sin conexión; las pendientes se conservan hasta reconectar con la misma cuenta. Cierre/apertura, cambios de stock, compras, restauración y cambio de operador requieren conexión y cola vacía. Si hay conflicto de precio, stock o turno, la cola se conserva y se bloquea el flujo para revisión; exportar pendientes, no duplicar ventas manualmente. No operar dos dispositivos offline simultáneamente. Un dispositivo puede no conocer ventas pendientes de otro: no cerrar/relevar turno en otro dispositivo sin confirmar sincronización del anterior. ZXing alternativo se descarga la primera vez y se conserva en caché, no probado en dispositivos. La cámara nativa y búsqueda manual siguen disponibles. No se cachea tráfico de Firebase. El despliegue exige recargar tras aplicar actualización.

## 2.2.1
Corrección de desbordamiento móvil: menú de sección desplegable con accesos rápidos, columnas flexibles, campos y métricas ajustados al ancho. Pruebas de ancho de documento en 320, 390 y 1366 px. Entorno de CI fijado a Ubuntu 24.04 por incompatibilidad de Playwright 1.52 con Ubuntu 26.04. Sin cambios de reglas ni datos de Firebase.
