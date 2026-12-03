
export function nextSyncNotice(previous,{mode,ready,count,connected,syncing,error}){
 if(mode!=="live"||!ready)return {kind:"idle",text:""};
 if(error)return {kind:"error",text:count?"Venta(s) conservada(s) en el dispositivo. Revisá la sincronización: "+error:"No se pudo verificar la sincronización: "+error};
 if(count>0)return {kind:"pending",text:connected?"Sincronizando "+count+" venta(s)…":count+" venta(s) guardada(s) en el dispositivo. Se sincronizarán al recuperar la conexión."};
 if(syncing&&(previous==="pending"||previous==="error"))return {kind:"pending",text:"Comprobando la confirmación de las ventas…"};
 if(previous==="pending"||previous==="error"||previous==="confirmed")return {kind:"confirmed",text:"Ventas sincronizadas correctamente."};
 return {kind:"idle",text:""};
}
