
export const list=o=>Object.entries(o||{}).map(([id,v])=>({...v,id}));
export const fresh=()=>({config:{name:"La Esquinita",currency:"ARS"},productos:{},categorias:Object.fromEntries(["Bebidas","Vinos","Limpieza e Higiene","Galletitas y snacks","Comestibles","Helados","Cigarrillos","Descartables","Otros"].map((nombre,i)=>["cat"+i,{nombre}])),turnos:{},historialTurnos:{},ventas:{},movimientos:{}});
export function cents(v){const n=Number(v);if(!Number.isFinite(n)||n<0||n>1e10)throw Error("Importe inválido.");return Math.round(n*100);}
export const money=v=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS"}).format((Number(v)||0)/100);
export const price=p=>cents(p.precioTotal??Number(p.precioCosto||0)*(1+Number(p.porcentajeGanancia??30)/100));
export function qty(v,min=0){const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>100000000)throw Error("Cantidad inválida.");return n;}
export function totals(s){return list(s?.ventas).reduce((a,v)=>{const total=v.totalCentavos??cents(v.precioTotal||0);return {count:a.count+1,total:a.total+total,cash:a.cash+(v.medio==="efectivo"?total:0),profit:a.profit+Number(v.gananciaCentavos||0)};},{count:0,total:0,cash:0,profit:0});}
export function apply(raw,o){
 const d=JSON.parse(JSON.stringify(raw||fresh()));for(const k of ["productos","categorias","turnos","historialTurnos","ventas","movimientos","proveedores","compras","lotes","operaciones","jornadas"])d[k]??={};
 const fail=m=>{throw Error(m);}, s=d.turnos.activo, {id,uid,at}=o;
 if(!id||!uid||!at)fail("Operación inválida.");
 if(d.operaciones[id])return d;
 if(o.type==="open"){if(s)fail("Ya hay un turno abierto.");const jornada=String(o.jornada||o.day||localDay(at)),operador=String(o.name||uid).trim();if(!validDate(jornada)||jornada>localDay(at))fail("Fecha de jornada inválida.");if(!operador||operador.length>100)fail("Identificá al cajero.");if(d.jornadas[jornada])fail("La jornada ya está finalizada.");const openDays=pendingDays(d);if(openDays.length&&!openDays.includes(jornada))fail("Finalizá la jornada anterior antes de iniciar otra.");d.turnos.activo={id,uid,inicio:at,operador,jornada,saldoInicialCentavos:cents(o.cash),ventas:{}};}
 else if(o.type==="dayClose"){if(s)fail("Cerrá el turno activo antes de finalizar el día.");const date=String(o.jornada||"");if(!validDate(date)||d.jornadas[date])fail("Jornada inválida o ya finalizada.");const resumen=dailySummary(d,date),operador=String(o.name||"").trim();if(!resumen.cantidadTurnos)fail("No hay turnos cerrados para esta jornada.");if(!operador||operador.length>100)fail("Identificá quién finaliza la jornada.");d.jornadas[date]={...resumen,uid,operador,fin:at};}
 else if(o.type==="close"){if(d.historialTurnos[id])return d;if(!s||s.uid!==uid||s.id!==o.shiftId)fail("El turno no te pertenece o ya fue cerrado.");const t=totals(s),expected=Number(s.saldoInicialCentavos||0)+t.cash,counted=cents(o.counted);d.historialTurnos[id]={...s,fin:at,totalCentavos:t.total,gananciaCentavos:t.profit,efectivoEsperadoCentavos:expected,efectivoContadoCentavos:counted,diferenciaCentavos:counted-expected};delete d.turnos.activo;}
 else if(o.type==="sale"){
  if(d.ventas[id])return d;
  if(!s||s.uid!==uid||s.id!==o.shiftId)fail("Abrí tu propio turno.");
  if(!["efectivo","transferencia","tarjeta","otro"].includes(o.method))fail("Medio de pago inválido.");
  const quantities=new Map();
  for(const l of o.lines||[]){
   if(!Object.hasOwn(d.productos,l.id))fail("Producto inexistente.");
   quantities.set(l.id,qty((quantities.get(l.id)||0)+qty(l.qty,1),1));
  }
  const lines=[];
  let total=0,profit=0,units=0,manual=0;
  for(const [key,n] of quantities){
   const p=d.productos[key],v=price(p),c=cents(p.precioCosto||0);
   if(p.precioPendiente)fail("Completá el precio de "+p.nombre+" antes de vender.");
   if(p.archivado||available(d,key,o.day||at.slice(0,10))<n)fail("Stock vendible insuficiente: "+p.nombre);
   if(o.expected?.[key]!==v)fail("Cambió el precio: "+p.nombre+". Revisá el carrito.");
   lines.push({productoId:key,nombre:p.nombre,cantidad:n,precioUnitarioCentavos:v,costoUnitarioCentavos:c,subtotalCentavos:v*n});
   total+=v*n;profit+=(v-c)*n;units+=n;
  }
  // Un importe libre tiene valor de venta, pero no un costo ni un movimiento de existencias.
  for(const extra of o.amounts||[]){
   const amount=extra.cents,nombre=String(extra.label||"").trim()||"Venta por importe";
   if(!Number.isSafeInteger(amount)||amount<1||amount>1e12||nombre.length>100)fail("Revisá el importe o el detalle.");
   lines.push({sinInventario:true,nombre,cantidad:1,precioUnitarioCentavos:amount,subtotalCentavos:amount});
   total+=amount;manual+=amount;units++;
  }
  if(!lines.length)fail("Carrito vacío.");
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(profit))fail("Total fuera de rango.");
  const received=o.method==="efectivo"?cents(o.received):total;
  if(received<total)fail("El efectivo recibido no alcanza.");
  for(const l of lines){
   if(l.sinInventario)continue;
   const p=d.productos[l.productoId],before=p.cantidad;
   consume(d,l.productoId,l.cantidad,o.day||at.slice(0,10));p.cantidad-=l.cantidad;
   d.movimientos[id+"-"+l.productoId]={productoId:l.productoId,nombre:p.nombre,cantidad:-l.cantidad,anterior:before,posterior:p.cantidad,motivo:"Venta",tipo:"venta",ventaId:id,uid,at};
  }
  const sale={id,uid,turnoId:s.id,timestamp:at,operador:s.operador||o.actor||uid,...(s.jornada?{jornada:s.jornada}:{}),
   day:o.day||at.slice(0,10),medio:o.method,lineas:lines,cantidad:units,totalCentavos:total,precioTotal:total/100,
   gananciaCentavos:profit,...(manual?{sinInventarioCentavos:manual}:{}),recibidoCentavos:received,vueltoCentavos:received-total};
  d.ventas[id]=sale;s.ventas??={};s.ventas[id]=sale;
 }
 else if(o.type==="inventoryRestock"){if(s)fail("Cerrá el turno antes de reponer inventario.");const plan=restockPreview(d,o.source);if(plan.errors.length)fail(plan.errors.join("\n"));for(const item of plan.products){const p=d.productos[item.id],before=p.cantidad;p.cantidad=qty(before+item.cantidad);const key=id+"-"+item.id;d.movimientos[key]={productoId:item.id,nombre:p.nombre,cantidad:item.cantidad,anterior:before,posterior:p.cantidad,motivo:"Reposición masiva de inventario",tipo:"reposicion",uid,at};}}
 else if(o.type==="inventoryImport"){if(s)fail("Cerrá el turno antes de importar inventario.");const plan=inventoryPreview(d,o.source);if(plan.errors.length)fail(plan.errors.join("\n"));const catIds=new Map(list(d.categorias).map(c=>[foldInventory(c.nombre),c.id]));let k=0;for(const name of plan.categories){const key=id+"-cat-"+(++k);d.categorias[key]={nombre:name};catIds.set(foldInventory(name),key);}for(const [i,p] of plan.products.entries()){const key=id+"-p-"+(i+1),{categoria,categoryKey,...values}=p;d.productos[key]={...values,categoriaId:catIds.get(categoryKey),fechaIngreso:o.day||at.slice(0,10)};if(p.cantidad)d.movimientos[key]={productoId:key,nombre:p.nombre,cantidad:p.cantidad,anterior:0,posterior:p.cantidad,motivo:"Importación de inventario",tipo:"alta",uid,at};}}
 else if(o.type==="product"){const p=o.product,key=o.productId||id,prior=d.productos[key];if(o.productId&&!prior)fail("Producto inexistente.");const codigo=String(p.codigo||"").trim(),nombre=String(p.nombre||"").trim();if(!codigo||!nombre||(!d.categorias[p.categoriaId]||d.categorias[p.categoriaId].archivado))fail("Completá los datos.");if(list(d.productos).some(x=>x.codigo===codigo&&x.id!==key))fail("Código duplicado.");if(prior?.precioPendiente&&(!hasValue(p.precioCosto)||!hasValue(p.porcentajeGanancia)||cents(p.precioCosto)<=0))fail("Completá el costo y el recargo antes de habilitar la venta.");const c=cents(p.precioCosto),m=Number(p.porcentajeGanancia);if(!Number.isFinite(m)||m<0||m>10000)fail("Recargo inválido.");const n=prior?qty(prior.cantidad):qty(p.cantidad);d.productos[key]={...prior,codigo,nombre,categoriaId:p.categoriaId,cantidad:n,precioCosto:c/100,porcentajeGanancia:m,precioTotal:Math.round(c*(1+m/100))/100,stockMinimo:qty(p.stockMinimo||0),fechaIngreso:prior?.fechaIngreso||at.slice(0,10)};if(prior?.precioPendiente){delete d.productos[key].precioPendiente;delete d.productos[key].costoPendiente;delete d.productos[key].recargoPendiente;delete d.productos[key].precioSugerido;}if(!prior&&n)d.movimientos[id]={productoId:key,nombre,cantidad:n,anterior:0,posterior:n,motivo:"Alta inicial",tipo:"alta",uid,at};}
 else if(o.type==="stock"){if(d.movimientos[id])return d;const p=d.productos[o.productId],n=Number(o.delta),motivo=String(o.reason||"").trim(),before=p?.cantidad;if(!p||!Number.isSafeInteger(n)||!n||!motivo||o.lotId&&n>0)fail("Movimiento inválido.");if((["consumo personal","merma","vencimiento"].includes(o.reasonType)&&n>0)||(o.reasonType==="reposicion"&&n<0))fail("El signo de las unidades no coincide con el motivo.");if(n<0){const tracked=list(d.lotes).filter(l=>l.productoId===o.productId).reduce((a,l)=>a+Number(l.cantidad||0),0);if(o.lotId){const l=d.lotes[o.lotId];if(!l||l.productoId!==o.productId||l.cantidad< -n)fail("Cantidad de lote insuficiente.");l.cantidad+=n;}else if(p.cantidad-tracked< -n)fail("Seleccioná el lote a descontar en Vencimientos.");}p.cantidad=qty(qty(p.cantidad)+n);d.movimientos[id]={productoId:o.productId,nombre:p.nombre,cantidad:n,anterior:before,posterior:p.cantidad,motivo,tipo:o.reasonType||"ajuste",uid,at};}
 else if(o.type==="count"){const p=d.productos[o.productId];if(!p)fail("Producto inexistente.");const counted=qty(o.counted),expected=qty(p.cantidad);if(Number(o.expectedCount)!==expected)fail("Cambió el stock. Repetí el recuento.");const note=String(o.reason||"").trim();if(!note)fail("Indicá el motivo u observación.");d.movimientos[id]={productoId:o.productId,nombre:p.nombre,cantidad:0,anterior:expected,posterior:expected,contado:counted,diferencia:counted-expected,motivo:note,tipo:"recuento",uid,at};}
 else if(o.type==="archive"){if(!d.productos[o.productId])fail("Producto inexistente.");d.productos[o.productId].archivado=!!o.archived;}
 else if(o.type==="categoryArchive"){const c=d.categorias[o.categoryId];if(!c)fail("Categoría inexistente.");if(o.archived&&list(d.productos).some(p=>p.categoriaId===o.categoryId))fail("Reasigná todos los productos de esta categoría (incluidos los archivados) antes de eliminarla.");if(o.archived&&list(d.categorias).filter(x=>!x.archivado).length<=1)fail("Debe quedar al menos una categoría activa.");c.archivado=!!o.archived;}
 else if(o.type==="category"){const name=String(o.name||"").trim();if(!name||list(d.categorias).some(c=>c.nombre.toLowerCase()===name.toLowerCase()&&c.id!==o.categoryId))fail("Nombre vacío o duplicado.");if(o.categoryId&&!d.categorias[o.categoryId])fail("Categoría inexistente.");d.categorias[o.categoryId||id]={...d.categorias[o.categoryId||id],nombre:name};}
 else if(o.type==="rename"){const name=String(o.name||"").trim();if(!name)fail("Ingresá un nombre.");d.config.name=name;}
 else if(o.type==="supplier"){const p=o.supplier||{},name=String(p.name||"").trim().slice(0,200);if(!name)fail("Ingresá el nombre del proveedor.");const key=o.supplierId||id;d.proveedores[key]={name,phone:String(p.phone||"").trim().slice(0,100),email:String(p.email||"").trim().slice(0,200),notes:String(p.notes||"").trim().slice(0,1000)};}
 else if(o.type==="purchase"){if(d.compras[id])return d;const p=d.productos[o.productId],supplier=d.proveedores[o.supplierId];if(!p||p.archivado||p.precioPendiente||!supplier)fail("Seleccioná producto y proveedor activos.");const n=qty(o.quantity,1),c=cents(o.unitCost),old=qty(p.cantidad),prev=cents(p.precioCosto||0);const expires=String(o.expires||""),code=String(o.lot||"").trim().slice(0,100);if(expires&&!validDate(expires))fail("Fecha de vencimiento inválida.");if(expires||code)d.lotes[id]={productoId:o.productId,cantidad:n,codigo:code||id.slice(0,8),vence:expires,ingreso:at,costoCentavos:c};p.cantidad=qty(old+n);const average=Math.round((old*prev+n*c)/(old+n));p.precioCosto=average/100;p.precioTotal=Math.round(average*(1+Number(p.porcentajeGanancia??30)/100))/100;d.compras[id]={proveedorId:o.supplierId,proveedor:supplier.name,productoId:o.productId,nombre:p.nombre,cantidad:n,costoUnitarioCentavos:c,totalCentavos:c*n,lote:code,vence:expires,uid,at};d.movimientos[id]={productoId:o.productId,nombre:p.nombre,cantidad:n,anterior:old,posterior:p.cantidad,motivo:"Compra a "+supplier.name,tipo:"compra",uid,at};}
 else if(o.type==="lot"){const p=d.productos[o.productId],n=qty(o.quantity,1),expires=String(o.expires||""),code=String(o.lot||"").trim();if(!p||!code||!validDate(expires))fail("Completá producto, lote y vencimiento.");const tracked=list(d.lotes).filter(l=>l.productoId===o.productId).reduce((a,l)=>a+Number(l.cantidad||0),0);if(n>p.cantidad-tracked)fail("No hay tantas unidades sin lote asignado.");d.lotes[id]={productoId:o.productId,cantidad:n,codigo:code.slice(0,100),vence:expires,ingreso:at,costoCentavos:cents(p.precioCosto||0)};}
 else if(o.type==="bulk"){const factor=1+Number(o.percent)/100;if(!Number.isFinite(factor)||factor<=0||factor>101)fail("Porcentaje inválido.");if(!["cost","price"].includes(o.field))fail("Tipo inválido.");const targets=list(d.productos).filter(p=>!p.archivado&&!p.precioPendiente&&(!o.category||p.categoriaId===o.category));if(!targets.length)fail("No hay productos para actualizar.");for(const p of targets){const x=d.productos[p.id];if(o.field==="cost"){const c=Math.round(cents(x.precioCosto)*factor);x.precioCosto=c/100;x.precioTotal=Math.round(c*(1+Number(x.porcentajeGanancia??30)/100))/100;}else{const v=Math.round(price(x)*factor),c=cents(x.precioCosto);if(c===0&&v!==0)fail("No se puede calcular recargo con costo cero: "+x.nombre);if(v<c)fail("El nuevo precio quedaría por debajo del costo: "+x.nombre);x.precioTotal=v/100;x.porcentajeGanancia=c?Math.round((v/c-1)*1000000)/10000:0;}}}
 else if(o.type==="restore"){if(s)fail("Cerrá el turno antes de restaurar.");const restored=validateBackup(o.backup);restored.operaciones??={};for(const k of Object.keys(d.operaciones))restored.operaciones[k]=true;restored.operaciones[id]=true;return restored;}
 else fail("Operación desconocida.");for(const group of ["movimientos","compras"]){for(const [key,value] of Object.entries(d[group])){if(raw?.[group]?.[key])continue;if(s?.uid===uid){value.operador=s.operador;value.turnoId=s.id;if(s.jornada)value.jornada=s.jornada;}else if(o.actor)value.operador=o.actor;}}d.operaciones[id]=true;return d;
}

export function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const t=new Date(s+"T12:00:00Z");return Number.isFinite(t.valueOf())&&t.toISOString().slice(0,10)===s;}
export function available(d,key,day){const p=d.productos?.[key];if(!p)return 0;const expired=list(d.lotes).filter(l=>l.productoId===key&&l.vence&&l.vence<day).reduce((a,l)=>a+Number(l.cantidad||0),0);return Math.max(0,Number(p.cantidad||0)-expired);}
function consume(d,key,n,day){const lots=list(d.lotes).filter(l=>l.productoId===key&&l.cantidad>0&&(!l.vence||l.vence>=day)).sort((a,b)=>(a.vence||"9999").localeCompare(b.vence||"9999")||String(a.ingreso).localeCompare(String(b.ingreso)));for(const l of lots){const take=Math.min(n,l.cantidad);d.lotes[l.id].cantidad-=take;n-=take;if(!n)break;}}
export function validateBackup(raw){
 const d=JSON.parse(JSON.stringify(raw));const fail=()=>{throw Error("Respaldo inválido o incompatible.");};const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);if(!obj(d)||!obj(d.config)||typeof d.config.name!=="string"||!d.config.name.trim()||d.config.currency!=="ARS"||d.turnos?.activo)fail();
 for(const k of ["productos","categorias","turnos","historialTurnos","ventas","movimientos","proveedores","compras","lotes","operaciones"]){d[k]??={};if(!obj(d[k]))fail();for(const [id,v] of Object.entries(d[k])){if(!id||/[.#$\[\]/]/.test(id)||["__proto__","constructor","prototype"].includes(id)||(!obj(v)&&!(k==="operaciones"&&v===true)))fail();}}
 const codes=new Set();for(const p of list(d.productos)){if(typeof p.codigo!=="string"||!p.codigo.trim()||codes.has(p.codigo)||typeof p.nombre!=="string"||!p.nombre.trim()||!Object.hasOwn(d.categorias,p.categoriaId))fail();codes.add(p.codigo);qty(p.cantidad);qty(p.stockMinimo||0);cents(p.precioCosto);price(p);if(!Number.isFinite(Number(p.porcentajeGanancia??30))||Number(p.porcentajeGanancia??30)<0)fail();}
 for(const c of list(d.categorias))if(typeof c.nombre!=="string"||!c.nombre.trim())fail();
 for(const l of list(d.lotes)){if(!Object.hasOwn(d.productos,l.productoId)||typeof l.codigo!=="string"||l.vence&&!validDate(l.vence))fail();qty(l.cantidad);}
 for(const p of list(d.productos))if(list(d.lotes).filter(l=>l.productoId===p.id).reduce((a,l)=>a+l.cantidad,0)>p.cantidad)fail();
 for(const s of list(d.ventas)){if(!Array.isArray(s.lineas)&&!obj(s.lineas)||!Number.isSafeInteger(s.totalCentavos)||s.totalCentavos<0||!Number.isSafeInteger(s.gananciaCentavos)||!validDate(String(s.timestamp||"").slice(0,10)))fail();for(const l of Object.values(s.lineas))if(typeof l.nombre!=="string"||!Number.isSafeInteger(l.cantidad)||l.cantidad<=0)fail();}
 for(const s of list(d.historialTurnos)){if(typeof s.inicio!=="string"||typeof s.fin!=="string")fail();totals(s);}
 return d;
}
export function report(d,from,to){const sales=list(d.ventas).filter(s=>{const day=s.day||String(s.timestamp||"").slice(0,10);return (!from||day>=from)&&(!to||day<=to);});const byProduct=Object.create(null),byMethod={};let total=0,profit=0,manual=0;for(const s of sales){total+=Number(s.totalCentavos||0);profit+=Number(s.gananciaCentavos||0);manual+=Number(s.sinInventarioCentavos||0);byMethod[s.medio]=(byMethod[s.medio]||0)+Number(s.totalCentavos||0);for(const l of Object.values(s.lineas||{})){if(l.sinInventario)continue;const k=l.productoId||l.nombre;const v=byProduct[k]??={nombre:l.nombre,qty:0,total:0};v.qty+=Number(l.cantidad||0);v.total+=Number(l.subtotalCentavos||0);}}return {count:sales.length,total,profit,manual,products:Object.values(byProduct).sort((a,b)=>b.qty-a.qty),methods:byMethod};}

const foldInventory=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toLowerCase();
const hasValue=v=>v!==undefined&&v!==null&&v!=="";
function importNumber(v,label){if(typeof v!=="number"||!Number.isFinite(v))throw Error(label+" debe ser un número JSON.");return v;}
function importText(v,label,max){if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw Error(label+" inválido.");return v.trim();}
function internalCode(name){let h=2166136261;for(const c of foldInventory(name)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return "INT-"+(h>>>0).toString(16).padStart(8,"0").toUpperCase();}
export function inventoryPreview(raw,source){
 const d=raw||fresh(), rows=Array.isArray(source)?source:source&&source.formato==="laesquinita-inventario-v1"?source.productos:null;
 if(!Array.isArray(rows)||!rows.length||rows.length>200)throw Error("Usá una lista de 1 a 200 productos o una plantilla de inventario v1.");
 const known=list(d.productos),cats=list(d.categorias),codes=new Set(known.map(p=>String(p.codigo))),names=new Set(known.map(p=>foldInventory(p.nombre))),newCats=new Map(),products=[],errors=[];
 for(const [i,p] of rows.entries()){try{
  if(!p||typeof p!=="object"||Array.isArray(p))throw Error("Producto inválido.");
  const allowed=new Set(["nombre","cantidad","codigo","categoria","precioCosto","porcentajeGanancia","precioVenta","stockMinimo"]);
  if(Object.keys(p).some(k=>!allowed.has(k)))throw Error("Campos desconocidos. Usá la plantilla.");
  const nombre=importText(p.nombre,"Nombre",200),cantidad=qty(importNumber(p.cantidad,"Cantidad")),stockMinimo=hasValue(p.stockMinimo)?qty(importNumber(p.stockMinimo,"Stock mínimo")):0;
  const supplied=hasValue(p.codigo),codigo=supplied?importText(p.codigo,"Código (texto, conserva ceros)",100):internalCode(nombre);
  if(codes.has(codigo)||!supplied&&names.has(foldInventory(nombre)))throw Error("Producto o código ya existente: "+nombre+". No se sobrescribe.");
  const categoria=hasValue(p.categoria)?importText(p.categoria,"Categoría",100):"Otros",catKey=foldInventory(categoria),existing=cats.find(c=>foldInventory(c.nombre)===catKey);
  const costKnown=hasValue(p.precioCosto),markupKnown=hasValue(p.porcentajeGanancia),saleKnown=hasValue(p.precioVenta);
  if(markupKnown&&saleKnown)throw Error("Indicá recargo o precio de venta, no ambos.");
  const cost=costKnown?cents(importNumber(p.precioCosto,"Costo")):0;
  if(costKnown&&cost<=0)throw Error("El costo informado debe ser mayor que cero; omitilo si todavía no lo conocés.");
  let markup=markupKnown?importNumber(p.porcentajeGanancia,"Recargo"):0;
  if(markup<0||markup>10000)throw Error("Recargo fuera de rango.");
  const sale=saleKnown?cents(importNumber(p.precioVenta,"Precio de venta")):0;
  if(saleKnown&&sale<=0)throw Error("El precio de venta debe ser mayor que cero.");
  if(saleKnown&&costKnown){markup=(sale/cost-1)*100;if(markup<0||markup>10000)throw Error("Precio de venta incompatible con el costo.");}
  const pending=!costKnown||!(markupKnown||saleKnown),total=pending?0:saleKnown?sale:Math.round(cost*(1+markup/100));
  if(total>1e12)throw Error("Precio fuera de rango.");
  if(existing?.archivado)throw Error("La categoría "+existing.nombre+" está eliminada. Restaurala o elegí otra.");const categoryName=existing?.nombre||newCats.get(catKey)||categoria;
  if(!existing)newCats.set(catKey,categoryName);
  codes.add(codigo);names.add(foldInventory(nombre));
  products.push({nombre,cantidad,codigo,stockMinimo,categoria:categoryName,categoryKey:catKey,precioCosto:cost/100,porcentajeGanancia:markup,precioTotal:total/100,precioPendiente:pending,costoPendiente:!costKnown,recargoPendiente:!(markupKnown||saleKnown&&costKnown),...(saleKnown&&pending?{precioSugerido:sale/100}:{})});
 }catch(e){errors.push("Producto "+(i+1)+": "+e.message);}}
 return {products,errors,categories:[...newCats.values()],units:products.reduce((n,p)=>n+p.cantidad,0),pending:products.filter(p=>p.precioPendiente).length};
}

export function restockPreview(raw,source){
 const d=raw||fresh(),rows=Array.isArray(source)?source:source?.formato==="laesquinita-reposicion-v1"?source.productos:null;
 if(!Array.isArray(rows)||!rows.length||rows.length>200)throw Error("Usá una lista de 1 a 200 productos o la plantilla de reposición.");
 const known=list(d.productos),used=new Set(),products=[],errors=[];
 for(const [i,p] of rows.entries()){try{
  if(!p||typeof p!=="object"||Array.isArray(p)||Object.keys(p).some(k=>!["nombre","codigo","cantidad"].includes(k)))throw Error("Usá solo nombre, código y cantidad a sumar.");
  const n=qty(importNumber(p.cantidad,"Cantidad"),1),code=hasValue(p.codigo)?importText(p.codigo,"Código",100):null,name=hasValue(p.nombre)?importText(p.nombre,"Nombre",200):null;
  if(!code&&!name)throw Error("Indicá nombre o código.");
  const matches=known.filter(x=>code?x.codigo===code:foldInventory(x.nombre)===foldInventory(name));
  if(matches.length!==1)throw Error(matches.length?"Producto ambiguo. Indicá código exacto.":"Producto no encontrado. Importalo primero como nuevo.");
  const x=matches[0];if(name&&foldInventory(x.nombre)!==foldInventory(name))throw Error("El nombre no coincide con el código.");
  if(x.archivado)throw Error("Producto archivado: "+x.nombre);
  if(used.has(x.id))throw Error("Producto repetido en el archivo: "+x.nombre);
  const before=qty(x.cantidad),after=qty(before+n);
  used.add(x.id);products.push({id:x.id,nombre:x.nombre,codigo:x.codigo,cantidad:n,antes:before,despues:after});
 }catch(e){errors.push("Producto "+(i+1)+": "+e.message);}}
 return {products,errors,units:products.reduce((n,p)=>n+p.cantidad,0)};
}

export function localDay(at){return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Argentina/Cordoba",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(at));}
export function pendingDays(d){return [...new Set(list(d?.historialTurnos).map(s=>s.jornada).filter(x=>x&&validDate(x)&&!d?.jornadas?.[x]))].sort();}
export function dailySummary(d,date){
 const shifts=Object.entries(d?.historialTurnos||{}).filter(([,s])=>s.jornada===date).sort((a,b)=>String(a[1].inicio).localeCompare(String(b[1].inicio))||String(a[1].fin).localeCompare(String(b[1].fin)));
 const methods={efectivo:0,transferencia:0,tarjeta:0,otro:0};
 let total=0,profit=0,count=0,difference=0,handover=0;
 const turnos=shifts.map(([key,s],i)=>{
  const t=totals(s),medios={efectivo:0,transferencia:0,tarjeta:0,otro:0};
  for(const v of Object.values(s.ventas||{})){if(Object.hasOwn(medios,v.medio))medios[v.medio]+=Number(v.totalCentavos??cents(v.precioTotal||0));}
  for(const k of Object.keys(medios))methods[k]+=medios[k];
  const initial=Number(s.saldoInicialCentavos||0),expected=Number(s.efectivoEsperadoCentavos??initial+t.cash),counted=Number(s.efectivoContadoCentavos??expected),diff=Number(s.diferenciaCentavos??counted-expected);
  if(i)handover+=initial-Number(shifts[i-1][1].efectivoContadoCentavos??0);
  total+=t.total;profit+=t.profit;count+=t.count;difference+=diff;
  return {registro:key,turnoId:s.id,operador:s.operador||"Cajero",uid:s.uid,inicio:s.inicio,fin:s.fin,totalCentavos:t.total,gananciaCentavos:t.profit,compras:t.count,saldoInicialCentavos:initial,efectivoEsperadoCentavos:expected,efectivoContadoCentavos:counted,diferenciaCentavos:diff,medios};
 });
 return {jornada:date,cantidadTurnos:turnos.length,compras:count,totalCentavos:total,gananciaCentavos:profit,medios:methods,diferenciaCentavos:difference,variacionRelevoCentavos:handover,saldoInicialCentavos:turnos[0]?.saldoInicialCentavos||0,efectivoFinalCentavos:turnos.at(-1)?.efectivoContadoCentavos||0,turnos};
}
