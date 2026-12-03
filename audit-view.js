
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS"}).format(n);
const number=n=>new Intl.NumberFormat("es-AR",{maximumFractionDigits:4}).format(n);
const date=v=>{const d=new Date(v);return Number.isNaN(d.valueOf())?String(v):d.toLocaleString("es-AR",{timeZone:"America/Argentina/Cordoba",hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"});};
export const auditLabels={open:"Apertura de turno",close:"Cierre de turno",dayClose:"Cierre de jornada",sale:"Venta",product:"Alta o edición de producto",stock:"Ajuste de stock",count:"Recuento físico",archive:"Cambio de disponibilidad",category:"Categoría",categoryArchive:"Eliminación o restauración de categoría",rename:"Nombre comercial",supplier:"Proveedor",purchase:"Compra de mercadería",lot:"Asignación de lote",bulk:"Actualización masiva",inventoryImport:"Importación de inventario",inventoryRestock:"Reposición masiva"};
const groups={productos:"Producto",movimientos:"Movimiento de stock",ventas:"Venta",historialTurnos:"Turno cerrado",jornadas:"Jornada finalizada",turnos:"Turno",compras:"Compra de mercadería",proveedores:"Proveedor",categorias:"Categoría",lotes:"Lote",config:"Configuración"};
const labels={nombre:"Nombre",jornada:"Fecha de jornada comercial",cantidadTurnos:"Turnos cerrados",medios:"Medios de pago",variacionRelevoCentavos:"Variación entre relevos",efectivoFinalCentavos:"Efectivo final",compras:"Cantidad de compras",name:"Nombre",codigo:"Código",cantidad:"Unidades",categoriaId:"Categoría",fechaIngreso:"Fecha de ingreso",precioCosto:"Costo unitario",precioTotal:"Precio de venta",porcentajeGanancia:"Recargo sobre costo",stockMinimo:"Stock mínimo",archivado:"Archivado",precioPendiente:"Precio pendiente",costoPendiente:"Costo pendiente",recargoPendiente:"Recargo pendiente",precioSugerido:"Precio de venta informado",anterior:"Stock anterior",posterior:"Stock posterior",contado:"Unidades contadas",diferencia:"Diferencia",motivo:"Motivo",tipo:"Tipo",at:"Fecha del movimiento",timestamp:"Fecha de venta",day:"Día comercial",inicio:"Inicio del turno",fin:"Fin del turno",medio:"Medio de pago",operador:"Operador",actor:"Operador",saldoInicialCentavos:"Efectivo inicial",totalCentavos:"Importe total",gananciaCentavos:"Ganancia bruta",recibidoCentavos:"Efectivo recibido",vueltoCentavos:"Vuelto",efectivoEsperadoCentavos:"Efectivo esperado",efectivoContadoCentavos:"Efectivo contado",diferenciaCentavos:"Diferencia de caja",precioUnitarioCentavos:"Precio unitario",costoUnitarioCentavos:"Costo unitario",subtotalCentavos:"Subtotal",costoCentavos:"Costo unitario",vence:"Vencimiento",ingreso:"Ingreso",lote:"Lote",proveedor:"Proveedor",phone:"Teléfono",email:"Correo",notes:"Notas",currency:"Moneda",lineas:"Productos vendidos",ventas:"Ventas del turno",productoId:"Producto",proveedorId:"Proveedor"};
const technical=new Set(["id","uid","turnoId","ventaId","productoId","proveedorId"]);
const parse=v=>{if(typeof v!=="string")return v??null;try{return JSON.parse(v);}catch{return v;}};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const obj=v=>v!==null&&typeof v==="object";
const label=k=>labels[k]||k.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,c=>c.toUpperCase());
const payment={efectivo:"Efectivo",transferencia:"Transferencia",tarjeta:"Tarjeta",otro:"Otro"};
const values=(v,k,context)=>{
 if(v===null||v===undefined||v==="")return "—";
 if(k==="categoriaId")return context.categorias?.[v]?.nombre||"Categoría no identificada";
 if(k==="productoId")return context.productos?.[v]?.nombre||"Producto no identificado";
 if(k==="proveedorId")return context.proveedores?.[v]?.name||"Proveedor no identificado";
 if(k==="medio")return payment[v]||String(v);
 if(k==="archivado")return v?"Sí":"No";
 if(typeof v==="boolean")return v?"Sí":"No";
 if(k.endsWith("Centavos")&&typeof v==="number")return money(v/100);
 if(["precioCosto","precioTotal","precioSugerido"].includes(k)&&typeof v==="number")return money(v);
 if(k==="porcentajeGanancia")return number(v)+" %";
 if(["at","timestamp","inicio","fin","ingreso"].includes(k))return date(v);
 if(k==="lineas"&&obj(v))return Object.values(v).map(l=>l.cantidad+" × "+(l.nombre||"Producto")+(typeof l.subtotalCentavos==="number"?" · "+money(l.subtotalCentavos/100):"")).join("; ");
 if(k==="ventas"&&obj(v))return Object.keys(v).length+" compra(s)";
 if(obj(v))return Object.entries(v).filter(([key])=>!technical.has(key)).map(([key,x])=>label(key)+": "+values(x,key,context)).join("; ");
 return typeof v==="number"?number(v):String(v);
};
function fields(before,after,context){
 if(!obj(before)&&!obj(after))return '<p>'+esc(values(after??before,"valor",context))+'</p>';
 const a=obj(before)?before:{},b=obj(after)?after:{};
 return Object.keys({...a,...b}).filter(k=>!technical.has(k)&&(!equal(a[k],b[k])||before===null||after===null)).map(k=>'<div class="audit-field"><span>'+esc(label(k))+'</span><strong>'+ (before!==null&&after!==null?'<span class="audit-old">'+esc(values(a[k],k,context))+'</span> <span aria-label="cambió a">→</span> ':'')+esc(values(after===null?a[k]:b[k],k,context))+'</strong></div>').join("");
}
function headline(group,id,b,a,context){
 const v=a||b||{};
 const name=v.nombre||v.name||(v.productoId?context.productos?.[v.productoId]?.nombre:"")||"";
 if(group==="movimientos"&&v.tipo==="recuento")return "Recuento físico"+(name?" · "+name:"");
 if(group==="movimientos"&&typeof v.cantidad==="number")return (v.cantidad>0?"+":"")+v.cantidad+" unidades"+(name?" · "+name:"");
 if(group==="ventas"||group==="turnos"&&id.startsWith("venta-"))return "Venta"+(typeof v.totalCentavos==="number"?" · "+money(v.totalCentavos/100):"");
 if(group==="turnos")return a?"Turno abierto":"Turno finalizado";
 return (groups[group]||label(group))+(name?" · "+name:"")+(b===null?" · Alta":"");
}
export function auditEntryHtml(a,context={}){
 const sections=Object.entries(a.cambios||{}).flatMap(([group,records])=>Object.entries(records||{}).map(([id,c])=>({group,id,b:parse(c.antes),a:parse(c.despues)})));
 const primary=sections.filter(x=>x.group==="movimientos");
 const stock=primary.find(x=>x.a&&typeof x.a.anterior==="number"&&typeof x.a.posterior==="number");
 const title=stock&&a.tipo==="stock"?headline("movimientos",stock.id,stock.b,stock.a,context):auditLabels[a.tipo]||String(a.tipo||"Operación");
 const detail=a.detalle?'<p class="audit-note">'+esc(a.detalle)+'</p>':"";
 const body=sections.map(({group,id,b,a})=>{
 const head=headline(group,id,b,a,context);
 const description=fields(b,a,context);
 return '<section class="audit-change"><h4>'+esc(head)+'</h4>'+(description||'<p class="muted">Sin cambios en los campos visibles.</p>')+'</section>';
 }).join("");
 const brief=stock?'<span class="audit-stock">'+esc(number(stock.a.anterior))+' → '+esc(number(stock.a.posterior))+' unidades</span>':"";
 return '<details class="audit-entry" data-audit-id="'+esc(a.id||a.revision)+'"><summary><span class="audit-heading">'+esc(title)+'</span><span class="audit-meta">'+esc(a.actor||a.email||"Usuario")+" · "+esc(date(a.confirmadoEn))+'</span>'+brief+'</summary><div class="audit-body">'+detail+'<p class="audit-meta">Registro #'+esc(a.revision)+' · Cuenta: '+esc(a.email||a.uid||"—")+' · Fecha del dispositivo: '+esc(date(a.fechaLocal))+'</p>'+ (body?'<div class="audit-changes">'+body+'</div>':'<p class="muted">Sin cambios de datos registrados.</p>')+'<details class="audit-technical"><summary>Detalles técnicos (opcional)</summary><pre>'+esc(JSON.stringify(a.cambios||{},null,2))+'</pre></details></div></details>';
}
