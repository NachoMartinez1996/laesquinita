
import assert from "node:assert/strict";
import {auditEntryHtml} from "../audit-view.js";
const before={nombre:"Helado de prueba",cantidad:20,precioCosto:1000,precioTotal:2000,categoriaId:"cat5"};
const after={...before,cantidad:17};
const change=(a,b)=>({antes:JSON.stringify(a),despues:JSON.stringify(b)});
const a={id:"test",tipo:"stock",actor:"Operador A",email:"a@example.test",revision:2,confirmadoEn:1796254966547,fechaLocal:"2026-12-02T23:42:46Z",detalle:"Consumo personal",cambios:{productos:{p:change(before,after)},movimientos:{m:change(null,{nombre:"Helado de prueba",cantidad:-3,anterior:20,posterior:17,tipo:"consumo personal",motivo:"Consumo personal"})}}};
const html=auditEntryHtml(a);
assert.match(html,/-3 unidades/);assert.match(html,/20 → 17 unidades/);assert.match(html,/Helado de prueba/);assert.match(html,/Stock anterior/);assert.match(html,/Detalles técnicos/);
const visible=html.split('<details class="audit-technical">')[0];assert.doesNotMatch(visible,/precioCosto|<pre>|null/);assert.doesNotMatch(visible,/Costo unitario/);
assert.doesNotMatch(auditEntryHtml({...a,actor:"<script>alert(1)</script>"}),/<script>/);
assert.match(auditEntryHtml({...a,tipo:"product",cambios:{productos:{p:change(null,after)}}},{categorias:{cat5:{nombre:"Helados"}}}),/Helados/);
assert.match(auditEntryHtml({...a,tipo:"sale",cambios:{ventas:{v:change(null,{totalCentavos:260000,lineas:[{nombre:"Alfajor",cantidad:2,subtotalCentavos:260000}]})}}}),/2 × Alfajor/);
console.log("Presentación legible de auditoría: OK");
