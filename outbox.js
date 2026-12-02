
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open("la-esquinita-outbox-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("queues");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function access(key,mutate){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction("queues",mutate?"readwrite":"readonly"),store=tx.objectStore("queues"),req=store.get(key);let result;req.onsuccess=()=>{try{const current=req.result||[];result=mutate?mutate(current):current;if(mutate)store.put(result,key);}catch(e){reject(e);tx.abort();}};tx.oncomplete=()=>{db.close();resolve(result);};tx.onabort=()=>{db.close();reject(tx.error||Error("No se pudo guardar la cola local."));};});}
export const loadQueue=key=>access(key);
export const enqueue=(key,operation,validate)=>access(key,items=>{if(items.some(x=>x.id===operation.id))return items;validate(items);return [...items,operation];});
export const acknowledge=(key,id)=>access(key,items=>items.filter(x=>x.id!==id));
export function project(base,items,apply){let data=base;for(const item of items){try{data=apply(data,item);}catch(e){return {data,error:e.message,id:item.id};}}return {data,error:""};}
