# Ágora 3.0.0

[Probar el bazar](https://nachomartinez1996.github.io/laesquinita/?demo=bazar) · [Entrar a Ágora](https://nachomartinez1996.github.io/laesquinita/)

Ágora permite trabajar con varios comercios desde una misma PWA. El nombre del repositorio, la URL, las bases locales y la ruta del piloto se mantienen para conservar las instalaciones y los datos de La Esquinita.

## Recorrido de mostrador

1. Abrí la demo del Bazar del Centro. Sofía tiene la caja abierta con $10.000 de fondo. Vendió un vaso en efectivo por $3.000 y un frasco por transferencia por $6.000. Las ventas suman $9.000 y hay $13.000 esperados en caja.
2. En “Nueva venta”, elegí “Taza de cerámica” por $4.500. Cargá $5.000 en efectivo y registrá la venta. El vuelto es de $500, el stock baja de 15 a 14 y la caja espera $17.500.
3. En “Caja y turnos”, anotá el efectivo contado y cerrá el turno. “Usar efectivo del cierre” propone ese fondo para el relevo. Poné otro nombre y abrí el nuevo turno sin finalizar la jornada.
4. En “Mis comercios”, abrí la demo anterior o creá una tienda vacía con otro rubro. Abrí un turno, entrá en “Vender” y anotá una “Venta por importe” con una descripción opcional. Suma al total y al medio elegido, sin tocar existencias ni computar ganancia sobre un costo desconocido.
5. Volvé al bazar para comprobar que el nuevo turno sigue allí. “Reiniciar el bazar” en Resumen restablece solo esa muestra, previa confirmación. Evitá usarla para datos reales.

La muestra y los comercios creados desde ella se guardan por separado en IndexedDB, en este navegador. Cualquier persona con acceso a ese perfil puede abrir las demos. No son cuentas privadas. No se sincronizan ni se migran a Firebase. Para usarlas sin conexión, abrí primero la web con internet y verificá la preparación en Preferencias. Las copias JSON se validan por modo y comercio. La restauración local exige turno cerrado.

## Puesta en servicio de la nube

La presentación local no necesita Firebase. El alta y la gestión de equipos en producción requieren publicar las reglas de esta versión en Realtime Database. GitHub Pages despliega solo el sitio.

1. Guardá una exportación privada de la base y de las reglas activas. Compará el proyecto e instancia con la configuración de la aplicación y revisá las diferencias antes de reemplazar reglas. Sincronizá las ventas pendientes y conservá el piloto.
2. En Authentication habilitá Google y autorizá el dominio de Pages. El correo y la contraseña sirven para cuentas existentes con correo verificado si habilitaste ese proveedor. Nunca incluyas credenciales de administración en el proyecto web.
3. Verificá las pruebas de la rama. En Realtime Database → Reglas publicá el contenido de [database.rules.json](database.rules.json). Estas reglas permiten a **cualquier cuenta verificada del proyecto** crear comercios nuevos. Revisá que esa política sea apropiada y monitoreá la cuota antes de abrir el registro al público.
4. Ingresá desde la portada, creá un comercio de prueba y verificá con dos cuentas propias. La otra persona ingresa a “Mis comercios” → “Sumarme a un equipo” y copia su ID. El titular revisa el identificador, lo agrega en “Ajustes” → “Equipo del comercio” y elige un permiso. La otra persona actualiza la lista. No se envían invitaciones automáticas.
5. Comprobá una venta, el cierre del primer cajero y la apertura con la segunda cuenta. Cerrá el turno antes de retirar un acceso. Comprobá que al retirarlo se interrumpan los permisos. No uses ventas reales para las pruebas.

| Acceso | Alcance |
| --- | --- |
| Operador | Ve los datos comerciales, incluidos costos e historial. Gestiona ventas de su turno, caja, productos, movimientos y compras. |
| Administrador | Además puede importar, archivar, renombrar y actualizar precios en bloque. |
| Titular | Administra el comercio y su equipo. El alta lo registra como administrador y titular permanente. |

El titular y cada empleado deben usar cuentas separadas. El nombre de caja es una declaración del operador. Los permisos se comprueban por UID. El titular no puede retirarse a sí mismo. Los miembros del piloto mantienen su acceso anterior y se administran en la consola.

## Datos y límites

- El índice privado `misNegocios/{uid}/{id}` solo sirve para localizar los comercios de la cuenta. La autorización se verifica en `negocios/{id}/miembros/{uid}`. El titular se conserva en `negocios/{id}/titular`. El alta escribe titular, miembro, índice, perfil y categorías en una actualización atómica. No se permite la apropiación del piloto.
- Ventas, caja y catálogo permanecen en `negocios/{id}/operacion`. Las ventas pendientes están separadas por comercio y UID. Los cambios de contexto reinician formularios y escuchas, comprueban pendientes y piden confirmación si queda un carrito. La cuenta autorizada recupera el último comercio al reabrir con conexión.
- La demo es local. La venta comercial offline requiere una sesión ya autorizada, datos descargados y turno abierto. Las confirmaciones, altas de comercio, cambios de equipo, aperturas y cierres exigen conexión. Sincronizá en el equipo de origen antes del relevo. Si hay conflicto, conservá y exportá la cola pendiente. No operes en paralelo sin conexión.
- Los medios de pago representan registros. Ágora no procesa cobros, no verifica acreditaciones ni emite facturas fiscales. Las reglas protegen el acceso y controles de historial, pero no certifican los importes físicos. La operación completa se escucha por comercio. Evaluá el volumen y la verificación de cálculos del lado del servidor antes de un uso masivo.

## Pruebas reproducibles

Usá Node 22 o superior. Los flujos de GitHub Actions instalan herramientas de prueba y ejecutan el control estático, las pruebas de dominio, Chromium y el emulador de Realtime Database con el proyecto ficticio `demo-laesquinita`. Los escenarios de navegador usan datos sintéticos y bloquean solicitudes externas. Ver [el flujo de calidad](.github/workflows/quality.yml) y [la hoja de ruta](PLAN-CIERRE.md).

<details>
<summary>Historial del piloto 2.x e instrucciones antiguas, solo como referencia</summary>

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

## 2.3.0 — Auditoría y control de inventario
Antes del uso comercial, sincronizar todos los dispositivos, cerrar turnos y actualizar la PWA; publicar database.rules.json en Realtime Database (no Firestore). La versión anterior no podrá escribir con las nuevas reglas. No se eliminan los datos existentes. Los miembros con activo:true y correo verificado conservan acceso de operador. Para otorgar administración, crear en consola el campo rol (String) con valor administrador junto a activo en el nodo del UID correspondiente. No se otorga automáticamente a nadie. Los administradores pueden renombrar, archivar y modificar precios masivamente; ambos roles pueden registrar ventas, compras, productos, ajustes y recuentos. No hay restauración de datos reales desde la app. Historial y bitácora: escrituras de creación por registro, sin permiso de modificación/borrado a clientes, con control de revisión y UID/email autenticados, hora de confirmación de servidor. Los registros previos permanecen sin bitácora retrospectiva. Cada venta nueva genera egresos por producto; recuentos guardan diferencia sin alterar inventario; cualquier ajuste es un registro nuevo. Las reglas requieren actualización atómica de revisión y evento; no hay backend confiable que valide íntegramente toda la lógica comercial o verifique pagos físicos. Un miembro con acceso puede crear operaciones ficticias o datos engañosos; la consola y Admin SDK pueden modificar datos fuera de las reglas. No compartir acceso a la consola con operadores. Probar reglas en Emulator antes de entregar el sistema. Restauración demo conserva comportamiento previo, no se confunde con comercio real.

## 2.3.1
Validación del signo en consumos, mermas y reposiciones, arqueo detallado, pruebas de auditoría y suite de seguridad en Firebase Emulator con proyecto demo aislado. Las reglas nuevas deben publicarse manualmente, preferentemente después de que las pruebas del emulador pasen. No usar una versión anterior para operar una vez publicadas. El emulador nunca usa datos reales.

## 2.3.2
Presentación legible de la bitácora: nombres, cambios de campos, importes, cantidades y fechas argentinas; datos técnicos plegados opcionales, búsqueda y filtros. Sin cambios de reglas, modelo ni registros existentes.

## 2.4.0 — Importación de inventario
Inventario > Importar inventario: archivo JSON o texto pegado, plantilla, vista previa, hasta 200 productos/1 MB por lote. Formato lista o {formato:"laesquinita-inventario-v1",productos:[...]}; nombre y cantidad numérica obligatorios, código opcional como texto (se genera INT si falta), categoría opcional (Otros por defecto; crea categorías nuevas), costo, recargo o precio de venta, stock mínimo opcionales. Sin precios completos no se puede vender; completar desde Editar. No sustituye un respaldo ni modifica productos existentes; los duplicados invalidan el lote completo. Importación atómica con bitácora, administrador y turno cerrado; en producción publicar las reglas 2.4.0 (compatibles con operaciones anteriores). No importar datos reales desde GitHub; el archivo se carga en la PWA. La generación interna no es un código de barras comercial.

## 2.4.1
Importación recurrente: alta de nuevos productos o reposición de existentes (JSON formato laesquinita-reposicion-v1 con código o nombre exacto y cantidad positiva a sumar). No se cambian precios ni costos, no se contabilizan compras a proveedor ni egresos de caja. Vista previa de stock anterior y posterior, rechazo de duplicados, registro de movimiento por producto y bitácora. Administrador, turno cerrado y nuevas reglas publicadas; demo independiente. Usar archivos separados para altas y reposiciones.

## 2.4.2
Inventario con orden ascendente/descendente por nombre, precio, costo, cantidad, recargo, mínimo, categoría, código o fecha; precios pendientes al final de las ordenaciones relevantes. Búsqueda sin distinguir tildes ni mayúsculas. Venta sin catálogo inicial: coincidencias al escribir, selección explícita, código exacto mediante Enter o cámara. No cambia reglas ni datos.

## 2.4.3
Aviso de ventas separado del resto de mensajes: refleja la cola real, distingue conexión y error, muestra confirmación breve tras vaciar la cola y desaparece automáticamente a los 2,5 segundos. No cambia sincronización, reglas ni registros.

## 2.5.0
Caja: desglose de ventas por medio de pago, efectivo inicial y esperado. Historial plegable, filtros de fechas, usuario/producto y pago; auditoría completa paginada. Inventario, búsqueda de ventas, carrito, reposición, categorías, proveedores, compras, lotes y estadísticas paginadas (5 móvil, 10 escritorio), con altura acotada. Categorías: eliminación lógica/restauración por administradores, solo vacías (incluye productos archivados), no borra historial. Publicar reglas Realtime Database actualizadas. Los importes no efectivos no son conciliación bancaria.

## 2.5.1
Filtros de inventario plegables, ancho explícito de acceso y encabezado móvil. Pruebas con 120 artículos de demo, paginación, filtros, archivo de categorías y medición de ancho real en tres resoluciones. No cambia reglas respecto de 2.5.0.

## 2.6.0 — Cajeros y jornadas comerciales
Nombre declarado al abrir turno, sugerencias de cajeros de turnos previos, fecha comercial explícita que no cambia a medianoche. Cerrar turno no cierra jornada; se puede abrir otro con misma fecha. Finalizar día exige turno cerrado, conexión y cola sincronizada, identifica responsable, archiva informe combinado inmutable por fecha y evita reabrir esa fecha. Desglose por medio, ventas, ganancia, arqueos y variación de efectivo entre relevos, sin sumar fondos iniciales a ventas. Se conserva historial previo sin asignar retroactivamente jornadas. Si comparten cuenta, nombres son declaraciones, no identidad autenticada; se recomiendan cuentas individuales. Nuevas reglas RTDB requieren publicación y versión actualizada. El cálculo se realiza en cliente; las reglas protegen registros existentes, no certifican pagos ni identidad física.

</details>
