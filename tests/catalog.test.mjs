
import assert from "node:assert/strict";
import {productMatches,sortedProducts,saleMatches} from "../catalog.js";
const p=[{id:"a",nombre:"Agua mineral 500 ml",codigo:"0001",cantidad:12,precioTotal:500,precioCosto:300,porcentajeGanancia:66},{id:"b",nombre:"Agua saborizada limón",codigo:"0002",cantidad:3,precioTotal:900,precioCosto:500,porcentajeGanancia:80},{id:"c",nombre:"Alfajor",codigo:"0003",cantidad:20,precioTotal:200,precioCosto:100,porcentajeGanancia:100},{id:"d",nombre:"Agua sin precio",codigo:"0004",precioPendiente:true,cantidad:4},{id:"e",nombre:"Agua archivada",codigo:"0005",archivado:true,precioTotal:1}];
assert.equal(productMatches(p[1],"LIMON agua"),true);
assert.equal(productMatches(p[0],"  "),true);
assert.equal(productMatches(p[0],"0001"),true);
assert.equal(productMatches(p[0],"limón"),false);
assert.deepEqual(saleMatches(p,"").map(x=>x.id),[]);
assert.deepEqual(saleMatches(p,"agua").map(x=>x.id),["a","b"]);
assert.deepEqual(saleMatches(p,"0002").map(x=>x.id),["b"]);
assert.deepEqual(sortedProducts(p.slice(0,4),"price","asc").map(x=>x.id),["c","a","b","d"]);
assert.deepEqual(sortedProducts(p.slice(0,4),"price","desc").map(x=>x.id),["b","a","c","d"]);
assert.deepEqual(sortedProducts(p.slice(0,4),"stock","asc").map(x=>x.id),["b","d","a","c"]);
assert.deepEqual(sortedProducts(p.slice(0,4),"markup","desc").map(x=>x.id),["c","b","a","d"]);
assert.deepEqual(p.map(x=>x.id),["a","b","c","d","e"]);
console.log("Catálogo: búsqueda y ordenamiento OK");
