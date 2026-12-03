
import {apply} from "./domain.js";
const collections=["productos","categorias","proveedores","lotes","ventas","historialTurnos","movimientos","compras","jornadas"];
const immutable=new Set(["ventas","historialTurnos","movimientos","compras","jornadas"]);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const normalized=x=>x===undefined?null:x;
const canon=x=>x===undefined||x===null?null:Array.isArray(x)?x.map(canon):typeof x==="object"?Object.fromEntries(Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>[k,canon(x[k])])):x;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const compactShift=s=>{if(!s)return null;const {ventas,...rest}=s;return rest;};
const stock=x=>typeof x?.cantidad==="number"?x.cantidad:-1;
export function planCommit(raw,op,confirmedAt=Date.now()){
 const base=raw||{};
 if(own(base.operaciones,op.id))return {data:base,patch:null};
 if(op.type==="restore")throw Error("La restauración comercial directa está deshabilitada para proteger el historial.");
 const next=apply(raw,op),patch={},changes={};
 function change(group,key,before,after,writePath=group+"/"+key){
  if(same(before,after))return;
  if(immutable.has(group)&&before!=null)throw Error("El historial no se puede alterar.");
  if(after==null&&group!=="turnos")throw Error("No se permite borrar registros.");
  patch[writePath]=normalized(after);
  (changes[group]??={})[key]={antes:JSON.stringify(canon(before)),despues:JSON.stringify(canon(after)),stockAntes:stock(before),stockDespues:stock(after)};
 }
 for(const group of collections)for(const key of new Set([...Object.keys(base[group]||{}),...Object.keys(next[group]||{})]))change(group,key,base[group]?.[key],next[group]?.[key]);
 change("config","principal",base.config,next.config,"config");
 const oldShift=base.turnos?.activo,newShift=next.turnos?.activo;
 if(!oldShift||!newShift){change("turnos","activo",oldShift,newShift,"turnos/activo");}
 else{
  if(!same(compactShift(oldShift),compactShift(newShift)))throw Error("No se modifica un turno abierto.");
  for(const key of Object.keys(newShift.ventas||{}))if(!own(oldShift.ventas,key))change("turnos","venta-"+key,null,newShift.ventas[key],"turnos/activo/ventas/"+key);
 }
 const revision=Number(base.control?.revision||0)+1;
 if(!Number.isSafeInteger(revision)||revision<1)throw Error("Revisión inválida.");
 const entry={uid:op.uid,actor:op.type==="open"||op.type==="dayClose"?String(op.name||op.actor||op.uid):base.turnos?.activo?.uid===op.uid?base.turnos.activo.operador:op.actor||op.uid,email:op.email||"",tipo:op.type,fechaLocal:op.at,confirmadoEn:confirmedAt,revision,...(base.turnos?.activo?.uid===op.uid?{turnoId:base.turnos.activo.id,...(base.turnos.activo.jornada?{jornada:base.turnos.activo.jornada}:{})}:op.type==="open"||op.type==="dayClose"?{jornada:op.jornada||op.day||""}:{}),cambios:changes,detalle:String(op.reason||"").slice(0,200)};
 const control={revision,id:op.id,uid:op.uid};
 patch["operaciones/"+op.id]=true;patch["auditoria/"+op.id]=entry;patch.control=control;
 next.auditoria={...base.auditoria,[op.id]:entry};next.control=control;
 return {data:next,patch};
}
