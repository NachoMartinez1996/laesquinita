import assert from "node:assert/strict";
import {fresh,apply,inventoryPreview,restockPreview} from "../domain.js";
import {planCommit} from "../audit.js";
const op=(type,x={})=>({type,id:"imp"+(++n),uid:"a",at:"2026-12-02T12:00:00Z",day:"2026-12-02",...x});let n=0;
const source={formato:"laesquinita-inventario-v1",productos:[{nombre:"Helado",cantidad:20,categoria:"Helados"},{nombre:"Alfajor",cantidad:12,codigo:"0001",categoria:"Nuevos",precioCosto:1000,precioVenta:1300}]};
let d=fresh();d.ventas={legacy:{totalCentavos:123}};let preview=inventoryPreview(d,source);assert.equal(preview.errors.length,0);assert.equal(preview.pending,1);assert.equal(preview.units,32);assert.equal(preview.categories[0],"Nuevos");
const imp=op("inventoryImport",{source});const p=planCommit(d,imp);d=p.data;const [a,b]=Object.values(d.productos);const key=Object.keys(d.productos)[0];assert.equal(a.precioPendiente,true);assert.equal(b.precioTotal,1300);assert.equal(b.codigo,"0001");assert.equal(d.ventas.legacy.totalCentavos,123);assert.equal(Object.keys(d.movimientos).length,2);assert.equal(planCommit(d,imp).patch,null);
assert.equal(inventoryPreview(d,source).errors.length,2);assert.throws(()=>apply(d,op("inventoryImport",{source})));assert.ok(inventoryPreview(d,[{nombre:"X",cantidad:-1}]).errors.length);assert.ok(inventoryPreview(d,[{nombre:"X",cantidad:1,codigo:123}]).errors.length);
d=apply(d,op("open",{cash:0}));assert.throws(()=>apply(d,op("inventoryImport",{source:[{nombre:"X",cantidad:1}]})));assert.throws(()=>apply(d,op("sale",{shiftId:d.turnos.activo.id,lines:[{id:key,qty:1}],expected:{[key]:0},method:"efectivo",received:0})));
d=apply(d,op("product",{productId:key,product:{...a,precioCosto:100,porcentajeGanancia:30}}));assert.equal(d.productos[key].precioPendiente,undefined);assert.equal(d.productos[key].precioTotal,130);
console.log("Importación masiva: validación, pendientes, duplicados, historial e idempotencia OK.");

d=apply(d,op("close",{shiftId:d.turnos.activo.id,counted:0}));
const src={formato:"laesquinita-reposicion-v1",productos:[{nombre:"Helado",cantidad:7},{codigo:"0001",cantidad:8}]};
const rest=restockPreview(d,src);assert.equal(rest.errors.length,0);assert.equal(rest.units,15);assert.equal(rest.products[0].despues,27);assert.equal(rest.products[1].despues,20);
const rp=op("inventoryRestock",{source:src});const next=planCommit(d,rp).data;assert.equal(next.productos[key].cantidad,27);assert.equal(next.productos[key].precioTotal,130);assert.equal(next.ventas.legacy.totalCentavos,123);assert.equal(planCommit(next,rp).patch,null);
assert.ok(restockPreview(d,[{nombre:"Helado",cantidad:1},{nombre:"Helado",cantidad:2}]).errors.length);assert.ok(restockPreview(d,[{nombre:"No existe",cantidad:1}]).errors.length);assert.ok(restockPreview(d,[{nombre:"Helado",cantidad:-1}]).errors.length);
console.log("Reposición masiva: OK");
