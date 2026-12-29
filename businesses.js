import {fresh,apply,price} from "./domain.js";
import {planCommit} from "./audit.js";
import {commercialDay} from "./lists.js";

// Only the original pilot and the old local demo share this label. Their storage never overlaps.
export const LEGACY = "laesquinita";
export const SAMPLE = "bazar";
export const rubros = {
  Bazar: ["Vajilla","Cocina","Organización","Decoración","Otros"],
  Kiosco: ["Bebidas","Golosinas","Snacks","Almacén","Otros"],
  Almacén: ["Bebidas","Alimentos","Frescos","Limpieza","Otros"],
  Librería: ["Papelería","Escritura","Escolar","Oficina","Otros"],
  Indumentaria: ["Prendas","Calzado","Accesorios","Otros"],
  Otro: ["General","Otros"]
};
export function business(name,kind) {
  name=String(name??"").trim().replace(/\s+/g," ");
  if(!name || name.length>100 || !Object.hasOwn(rubros,kind)) throw Error("Revisá el nombre y el rubro.");
  const categorias=Object.fromEntries(rubros[kind].map((nombre,i)=>["cat"+i,{nombre}]));
  return {config:{name,currency:"ARS",rubro:kind},categorias};
}

export function sampleStore(time=Date.now()) {
  const today=commercialDay(time);
  let store=business("Bazar del Centro","Bazar");
  // Real operations on fictional data, including the stock movements and the cash drawer.
  let sequence=0;
  function seed(type,fields) {
    const id="muestra-"+(++sequence), earlier=time-(12-sequence)*60000;
    const at=new Date(commercialDay(earlier)===today ? earlier : time).toISOString();
    store=planCommit(store,{id,type,uid:"demo",actor:"Sofía",at,day:today,...fields},Date.parse(at)).data;
    return id;
  }
  const items=[
    ["Taza de cerámica",0,4500,15],["Vaso de vidrio",0,3000,10],["Plato de postre",0,3900,8],
    ["Frasco hermético",2,6000,3],["Espátula de silicona",1,3300,6],["Mate de acero",0,13500,5],
    ["Tabla de madera",1,9000,2],["Florero de vidrio",3,12000,9]
  ].map(([nombre,cat,value,cantidad],i)=>seed("product",{product:{
    nombre,categoriaId:"cat"+cat,codigo:"B00"+(i+1),cantidad,precioCosto:value/1.5,porcentajeGanancia:50,stockMinimo:2
  }}));
  const shiftId=seed("open",{name:"Sofía",cash:10000,jornada:today});
  for(const [i,method] of [[1,"efectivo"],[3,"transferencia"]]) {
    const id=items[i], amount=price(store.productos[id]);
    seed("sale",{method,shiftId,lines:[{id,qty:1}],expected:{[id]:amount},received:amount/100});
  }
  return store;
}

// One transaction per local edit. Retain the original IndexedDB key and database version.
const key=id=>id===LEGACY?"demo":"agora/"+id;
const catalogKey="agora-index";
function openLocal() {
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open("la-esquinita-v2",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("state");
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
}
async function access(write,fn) {
  const db=await openLocal();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("state",write?"readwrite":"readonly");
    const store=tx.objectStore("state");
    let result,problem;
    function get(k,cb) {
      const req=store.get(k);
      req.onsuccess=()=>{try{cb(req.result);}catch(err){problem=err;tx.abort();}};
    }
    tx.oncomplete=()=>{db.close();resolve(result);};
    tx.onabort=()=>{db.close();reject(problem||tx.error||Error("No se pudo guardar en el dispositivo."));};
    fn(get,(k,v)=>store.put(v,k),v=>{result=v;});
  });
}
const localProfile=(id,config)=>({id,name:config.name,kind:config.rubro||"Kiosco",role:"Local"});
export function localDirectory() {
  return access(false,(get,put,done)=>get(catalogKey,index=>get("demo",old=>{
    const entries={bazar:localProfile(SAMPLE,{name:"Bazar del Centro",rubro:"Bazar"}),
      laesquinita:localProfile(LEGACY,old?.config||fresh().config),...index};
    done(Object.values(entries));
  })));
}
export function localStore(id,op=null,create=null) {
  return access(true,(get,put,done)=>get(key(id),old=>{
    if(create&&old)throw Error("Ya existe ese identificador.");
    const current=old||create||(id===SAMPLE?sampleStore():id===LEGACY?fresh():null);
    if(!current) throw Error("No se encontró el comercio en este dispositivo.");
    let next=current;
    if(op?.type==="reset"&&id===SAMPLE) next=sampleStore();
    else if(op) next=op.type==="restore"?apply(current,op):planCommit(current,op).data;
    if(!old||op) {
      put(key(id),next);
      if(!old||["rename","restore","reset"].includes(op.type)) {
        get(catalogKey,index=>put(catalogKey,{...index,[id]:localProfile(id,next.config)}));
      }
    }
    done(next);
  }));
}

export const validCloudId=id=>id===LEGACY||/^ag-[a-f0-9-]{36}$/.test(id);
export function memberPatch(id,uid,alias,rol) {
  if(!validCloudId(id)||id===LEGACY||!/^[a-zA-Z0-9_-]{1,128}$/.test(uid))
    throw Error("Revisá el identificador de la cuenta.");
  const remove=rol===null;
  alias=String(alias||"").trim();
  if(!remove&&(!alias||alias.length>100||!["operador","administrador"].includes(rol)))
    throw Error("Revisá el nombre y el permiso.");
  return {
    [`negocios/${id}/miembros/${uid}`]:remove?null:{activo:true,rol,alias},
    [`misNegocios/${uid}/${id}`]:remove?null:true
  };
}
export function registration(id,owner,store) {
  const root="negocios/"+id;
  const changes=memberPatch(id,owner.uid,(owner.displayName||owner.email||"Titular").slice(0,100),"administrador");
  changes[root+"/titular"]=owner.uid;
  changes[root+"/operacion/config"]=store.config;
  for(const [key,category] of Object.entries(store.categorias))
    changes[root+"/operacion/categorias/"+key]=category;
  return changes;
}
