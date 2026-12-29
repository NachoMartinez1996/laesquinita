
import {fresh,list,cents,money,price,totals,apply,available,validateBackup,report,inventoryPreview,restockPreview,pendingDays,dailySummary} from "./domain.js";
import {LEGACY,SAMPLE,localStore,validCloudId} from "./businesses.js";
import {cloudAccess,setupDirectory,watchTeam} from "./directory.js";
import {firebaseConfig} from "./firebase-config.js";
import {loadQueue,enqueue,acknowledge,project} from "./outbox.js";
import {planCommit} from "./audit.js";
import {auditEntryHtml} from "./audit-view.js";
import {productMatches,sortedProducts,saleMatches} from "./catalog.js";
import {nextSyncNotice} from "./sync-notice.js";
import {paymentNames,paymentBreakdown,paginate,matchesText,historyFilter} from "./lists.js";
const pageState=new Map();
const $=id=>document.getElementById(id), esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const button=(t,a,id)=>'<button type="button" data-action="'+a+'" data-id="'+esc(id)+'">'+esc(t)+'</button>';
const row=(a,b,c="")=>'<div class="line"><div><strong>'+esc(a)+'</strong><small>'+esc(b)+'</small></div><div class="actions">'+c+'</div></div>';
const empty=t=>'<p class="muted">'+esc(t)+'</p>', now=()=>new Date().toISOString(), fmt=t=>t?new Date(t).toLocaleString("es-AR",{timeZone:"America/Argentina/Cordoba",hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}):"—";
let data=null,mode=null,user=null,auth=null,authApi=null,db=null,api=null,unsub=[],connected=false,busy=false,cart={},epoch=0,stream=null,timer=null;
let authLoading=null,authPersistenceLimited=false;
let memberRole="operador";
let serverData=null,pending=[],syncing=false,syncError="",projectionError="",queueReady=false,queueKey="",queueChannel=typeof BroadcastChannel==="function"?new BroadcastChannel("la-esquinita-outbox"):null;
function msg(t,err=false){$("notice").textContent=t;$("notice").className=err?"error":"";if(err&&document.querySelector("dialog[open]"))void window.PWADialogs.alert(t);}
let syncNoticeKind="idle",syncNoticeTimer=null;
function refreshSyncNotice(){const next=nextSyncNotice(syncNoticeKind,{mode,ready:queueReady,count:pending.length,connected,syncing,error:syncError||projectionError});const el=$("sale-notice");if(next.kind!==syncNoticeKind){clearTimeout(syncNoticeTimer);syncNoticeTimer=null;syncNoticeKind=next.kind;if(next.kind==="confirmed")syncNoticeTimer=setTimeout(()=>{syncNoticeKind="idle";refreshSyncNotice();},2500);}if(el.textContent!==next.text)el.textContent=next.text;el.dataset.kind=next.kind;el.hidden=next.kind==="idle";}
function status(){refreshSyncNotice();const count=pending.length;$("status").textContent=opening?"Abriendo…":mode==="demo"?(navigator.onLine?"Demo local":"Demo sin conexión"):mode==="live"&&!storeId?"Cuenta verificada":mode==="live"?(syncError||projectionError?"Revisar sincronización":count?(connected?"Sincronizando ":"Sin conexión · ")+count+" pendiente(s)":connected?(busy?"Guardando…":"Conectado a Firebase"):shift()?"Sin conexión · turno local":"Sin conexión"):"";$("pending-info").textContent=mode==="live"?(count+" venta(s) pendientes de confirmar"+(syncError||projectionError?" · "+(syncError||projectionError):"")):"Modo demostración: sin sincronización comercial.";$("retry-sync").disabled=mode!=="live"||!connected||!count||syncing;$("export-pending").disabled=!count;}
function view(id){if(!document.getElementById(id)?.matches("[data-page]"))return;document.getElementById("mobile-view").value=id;document.querySelectorAll("[data-page]").forEach(e=>e.hidden=e.id!==id);document.querySelectorAll("[data-view]").forEach(e=>e.dataset.view===id?e.setAttribute("aria-current","page"):e.removeAttribute("aria-current"));if(id!=="p1")closeCamera();window.scrollTo(0,0);}
$("mobile-view").addEventListener("change",e=>view(e.target.value));
let storeId=null,owner=false,cloud=null,opening=false;
const localUser={uid:"demo",displayName:"Demostración"};
const setSaving=value=>{
  busy=value;
  for(const id of ["logout","switch-store","reload-stores","back-store","directory-demo"]) $(id).disabled=value;
  $("stores").inert=value;
  status();
};
const chooser=setupDirectory({
  enter:id=>{if(!busy&&user)void enterStore(mode,user,id);},
  openSample:()=>{if(!busy)void enterStore("demo",localUser,SAMPLE);},
  setSaving
});
function identify(){
  $("identity").textContent=mode==="demo"?"Demostración · solo en este dispositivo":(user.email||user.uid)+" · "+(owner?"Titular":memberRole)+(authPersistenceLimited?" · Sesión limitada por el navegador":"");
}
function show(){
  $("login").hidden=true;$("workspace").hidden=false;
  $("logout").hidden=$("switch-store").hidden=false;
  $("sync-panel").hidden=mode==="demo";
  $("sample-note").hidden=mode!=="demo"||storeId!==SAMPLE;
  identify();view("p0");render();$("manual-entry").open=!prods().length;
}
function clear(){
  epoch++;
  unsub.forEach(fn=>fn());unsub=[];
  chooser.reset();closeCamera();pageState.clear();resetImport();
  for(const d of document.querySelectorAll("dialog[open]")){
    if(d.classList.contains("pwa-native-dialog"))d.querySelector("#pwa-dialog-cancel")?.click();
    else d.close();
  }
  // Remove all form values and rendered records before another account or shop can be shown.
  for(const f of document.querySelectorAll("#workspace form, dialog form, #login-form")) f.reset();
  $("email-details").open=false;
  for(const input of document.querySelectorAll("#workspace input:not(form input), #workspace textarea, #workspace input[type=hidden], dialog form input[type=hidden]"))input.value="";
  for(const select of document.querySelectorAll("#workspace select"))select.selectedIndex=0;
  for(const box of document.querySelectorAll("#workspace details[open]"))box.open=false;
  for(const box of document.querySelectorAll("#workspace .paged-list,#workspace .pager,#recent-sales,#manual-report,#metrics,#shift,#total,#change,#cart-heading + #cart,#preview,#day-preview,#quick-items,#cashier-names,#report-summary,#report-methods,#business-name,#business-type,#identity,#shift-state,#shift-detail,#sale-shift,#sale-feedback,#handover-info,#count-expected,#count-product,#camera-message,#product-form select,#purchase-product,#purchase-supplier,#lot-product,#bulk-cat,#filter-cat"))box.replaceChildren();
  $("login-message").textContent="";msg("");
  $("inventory-direction").dataset.direction="asc";$("inventory-direction").textContent="↑ Ascendente";
  $("inventory-direction").setAttribute("aria-label","Orden ascendente. Cambiar a descendente");
  data=serverData=null; pending=[]; queueReady=false;queueKey="";
  syncError=projectionError="";syncing=false;cart={};mode=null;user=null;storeId=null;owner=false;opening=false;
  memberRole="operador";connected=false;
  $("login").hidden=false;$("workspace").hidden=$("logout").hidden=$("switch-store").hidden=true;
  $("brand").textContent="Gestión comercial";setSaving(false);
}
function remember(uid,id){
  try{if(id)localStorage.setItem("agora:store:"+uid,id);else localStorage.removeItem("agora:store:"+uid);}catch{}
}
function lastStore(uid){try{return localStorage.getItem("agora:store:"+uid);}catch{return null;}}
function showDirectory(kind,account,previous,message=""){
  clear();mode=kind;user=account;status();
  void chooser.show({cloud:kind==="live"?cloud:null,uid:user.uid,user,email:user.email,previous,message});
}
async function canLeave(){
  if(busy||syncing||pending.length){
    msg("Hay operaciones pendientes. Sincronizá las ventas antes de cambiar de comercio o de cuenta.",true);
    return false;
  }
  const e=epoch;
  if(Object.keys(cart).length&&!await window.PWADialogs.confirm("El carrito tiene productos sin cobrar. ¿Descartarlo y salir del comercio?"))return false;
  return e===epoch&&!busy&&!syncing&&!pending.length;
}
$("switch-store").onclick=async()=>{if(await canLeave())showDirectory(mode,user,storeId);};
$("bazar").onclick=()=>enterStore("demo",localUser,SAMPLE);
$("demo").onclick=()=>enterStore("demo",localUser,LEGACY);
function refStore(){return api.ref(db,"negocios/"+storeId+"/operacion");}
function openLive(u){
  if(mode==="demo"||user?.uid===u.uid&&mode==="live")return;
  if(!u.emailVerified){
    clear();$("login-message").textContent="Verificá tu correo antes de ingresar.";$("logout").hidden=false;return;
  }
  const id=lastStore(u.uid);
  if(id&&validCloudId(id))void enterStore("live",u,id);
  else showDirectory("live",u,null);
}
async function enterStore(kind,account,id){
  if(busy||!account||!id)return;
  clear();
  const e=epoch, current=()=>e===epoch;
  const fail=message=>{
    if(!current())return;
    if(kind==="live"){
      remember(account.uid,null);showDirectory(kind,account,null,message);
    }else{clear();$("login-message").textContent=message;}
  };
  mode=kind;user=account;storeId=id;opening=true;
  $("login").hidden=true;$("logout").hidden=false;$("brand").textContent="Abriendo comercio…";status();
  try{
    if(kind==="demo"){
      const snapshot=await localStore(id);
      if(!current())return;
      data=snapshot;opening=false;show();return;
    }
    if(!validCloudId(id)||!account.emailVerified||auth.currentUser?.uid!==account.uid)
      throw Error("Volvé a ingresar con tu cuenta verificada.");
    const base="negocios/"+id+"/", memberPath=base+"miembros/"+account.uid;
    const member=await cloud.read(memberPath);
    if(!current())return;
    if(member?.activo!==true)throw Error("Tu cuenta no tiene acceso a este comercio.");
    const k=id+"/"+account.uid;
    const [holder,items]=await Promise.all([id===LEGACY?null:cloud.read(base+"titular"),loadQueue(k)]);
    if(!current())return;
    memberRole=member.rol==="administrador"?"administrador":"operador";
    owner=holder===account.uid;queueKey=k;pending=items;queueReady=true;
    const lost=()=>fail("Se interrumpió el acceso. Los pendientes se conservan en este dispositivo para la cuenta y el comercio de origen.");
    unsub.push(cloud.listen(memberPath,m=>{
      if(!current())return;
      if(m?.activo!==true){lost();return;}
      memberRole=m.rol==="administrador"?"administrador":"operador";
      if(data){identify();render();}
    },lost));
    if(owner)unsub.push(watchTeam(cloud,id,user,{current,setSaving,canEdit:uid=>canWrite()&&(!uid||shift()?.uid!==uid)}));
    unsub.push(cloud.listen(".info/connected",online=>{
      if(!current())return;
      connected=online===true;status();if(data)render();if(connected&&serverData)flushQueue();
    },lost));
    unsub.push(cloud.listen(base+"operacion",snapshot=>{
      if(!current())return;
      if(!snapshot&&id!==LEGACY){fail("Este comercio no tiene configuración.");return;}
      serverData=snapshot||fresh();reproject();
      if(opening){opening=false;remember(account.uid,id);show();}else render();
      if(!snapshot&&!pending.length)msg("Inventario nuevo. Podés empezar a cargar productos.");
      if(connected)flushQueue();
    },lost));
  }catch(err){fail("No se pudo abrir el comercio. "+(err.code||err.message));}
}
async function init(){if(authLoading)return authLoading;if(auth)return;authLoading=(async()=>{const [a,b,c]=await Promise.all([import("https://www.gstatic.com/firebasejs/12.14.0/firebase-app.js"),import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js"),import("https://www.gstatic.com/firebasejs/12.14.0/firebase-database.js")]);const app=a.getApps().length?a.getApp():a.initializeApp(firebaseConfig);const session=b.getAuth(app);try{await b.setPersistence(session,b.browserLocalPersistence);}catch(e){authPersistenceLimited=true;console.warn("Persistencia de sesión limitada",e);}authApi=b;api=c;db=c.getDatabase(app);cloud=cloudAccess(c,db);auth=session;b.onAuthStateChanged(auth,u=>{if(mode==="demo")return;if(u)openLive(u);else if(mode==="live")clear();},e=>{$("login-message").textContent="No se pudo recuperar la sesión: "+(e.code||e.message);});})().finally(()=>{authLoading=null;});return authLoading;}
async function login(kind,fields){try{$("login-message").textContent="Conectando…";await init();const provider=new authApi.GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});const r=kind==="google"?await authApi.signInWithPopup(auth,provider):await authApi.signInWithEmailAndPassword(auth,fields.get("email"),fields.get("password"));if(mode!=="demo")openLive(r.user);}catch(e){$("login-message").textContent="No se pudo ingresar: "+(e.code||e.message);}}
$("google").onclick=()=>login("google");
$("login-form").onsubmit=e=>{e.preventDefault();login("email",new FormData(e.currentTarget));};
$("logout").onclick=async()=>{
  if(!await canLeave())return;
  if(mode==="live"&&user)remember(user.uid,null);
  clear();
  if(location.search)window.history.replaceState(null,"",location.pathname);
  try{if(auth)await authApi.signOut(auth);}
  catch{$("login-message").textContent="No se confirmó el cierre de sesión. Volvé a intentar.";$("logout").hidden=false;}
};
$("reset-sample").onclick=action(async()=>{
  if(busy||mode!=="demo"||storeId!==SAMPLE)return;
  const e=epoch;
  if(!await PWADialogs.confirm("¿Volver a la muestra inicial del bazar? Se reemplazarán únicamente sus ventas, turnos e inventario de prueba.",{accept:"Reiniciar bazar"})||e!==epoch)return;
  setSaving(true);
  try{await localStore(SAMPLE,{type:"reset"});}
  finally{if(e===epoch)setSaving(false);}
  if(e===epoch)await enterStore("demo",localUser,SAMPLE);
});
const canWrite=()=>!!data&&!busy&&(mode==="demo"||mode==="live"&&connected&&queueReady&&!pending.length&&!syncing&&!syncError);
const canSell=()=>!!data&&!busy&&(mode==="demo"||mode==="live"&&queueReady&&!!serverData&&!syncError&&!projectionError);
function reproject(){if(!serverData)return;const p=project(serverData,pending,apply);data=p.data;projectionError=p.error;}
async function transaction(op){
 // Read then atomically update only changed records. Rules compare the revision and forbid overwrites of journals.
 const target=refStore(),account=user,generation=epoch;
 const valid=()=>{if(epoch!==generation||auth.currentUser?.uid!==account.uid)throw Error("Cambió la sesión.");};
 let base=(await api.get(target)).val();
 for(let attempt=0;attempt<4;attempt++){
  valid();
  const plan=planCommit(base,{...op,email:account.email||"",actor:op.actor||account.displayName||account.email||account.uid},api.serverTimestamp());
  if(!plan.patch)return base;
  try{await api.update(target,plan.patch);try{return (await api.get(target)).val()||plan.data;}catch{return plan.data;}}
  catch(err){valid();const newer=(await api.get(target)).val();if(newer?.operaciones?.[op.id])return newer;if((newer?.control?.revision||0)===(base?.control?.revision||0)||!connected)throw Error("No se confirmó la operación: "+(err.code||err.message)+". Revisá la conexión y los permisos de tu comercio.");base=newer;}
 }
 throw Error("El inventario cambió varias veces. Reintentá.");
}
async function flushQueue(){
 if(mode!=="live"||!connected||!queueReady||!serverData||syncing||syncError||busy)return;const e=epoch,k=queueKey;syncing=true;status();
 try{while(e===epoch&&connected){const queued=await loadQueue(k);if(e!==epoch)return;pending=queued;reproject();if(!pending.length)break;const op=pending[0];const next=await transaction(op);if(e!==epoch)return;serverData=next;const left=await acknowledge(k,op.id);queueChannel?.postMessage(k);if(e!==epoch)return;pending=left;reproject();render();}}
 catch(err){if(e===epoch){syncError=err.message||"No se pudo confirmar la venta";refreshSyncNotice();}}
 finally{if(e===epoch){syncing=false;render();}}
}
queueChannel?.addEventListener("message",async e=>{if(mode!=="live"||e.data!==queueKey)return;const current=epoch,k=queueKey;try{const items=await loadQueue(k);if(current!==epoch)return;pending=items;reproject();render();flushQueue();}catch(err){msg(err.message,true);}});
$("retry-sync").onclick=()=>{syncError="";flushQueue();};
$("export-pending").onclick=()=>downloadJSON({version:1,storeId,uid:user?.uid,pending}, "ventas-pendientes");
async function operate(o){
 const isSale=o.type==="sale";
 if(mode==="live"&&o.type==="restore")throw Error("La restauración comercial se realiza fuera de la PWA para conservar el historial.");
 if(mode==="live"&&["bulk","archive","rename","inventoryImport","inventoryRestock","categoryArchive"].includes(o.type)&&memberRole!=="administrador")throw Error("Esta operación requiere permiso de administrador.");
 if(!(isSale?canSell():canWrite()))throw Error("No hay conexión o hay operaciones pendientes. Revisá la sincronización.");
 busy=true;status();const e=epoch,op={...o,id:crypto.randomUUID(),uid:user.uid,actor:o.name||(shift()?.uid===user.uid?shift().operador:user.displayName)||user.email||user.uid,email:user.email||"",at:now(),day:day()};
 try{if(mode==="demo"){const next=await localStore(storeId,op);if(e!==epoch)throw Error("Cambió el comercio.");data=next;return "demo";}
 if(isSale){const k=queueKey,base=serverData;const items=await enqueue(k,op,prior=>{const p=project(base,prior,apply);if(p.error)throw Error(p.error);apply(p.data,op);});if(e!==epoch)return "pending";pending=items;queueChannel?.postMessage(k);reproject();return "pending";}
 const next=await transaction(op);if(e===epoch){serverData=next;reproject();}return "confirmed";
 }finally{if(e===epoch){busy=false;render();if(mode==="live")flushQueue();}}
}
function action(fn){return async e=>{e?.preventDefault();try{await fn(e);}catch(err){msg(err.message,true);}};}
const prods=()=>list(data?.productos),allCats=()=>list(data?.categorias),cats=()=>allCats().filter(c=>!c.archivado),shift=()=>data?.turnos?.activo;
const match=productMatches;
function renderOverview(active,s,t) {
  const mine=s&&s.uid===user.uid;
  const next=mine?"p1":"p4";
  $("business-name").textContent=data.config?.name||"Comercio";
  $("business-type").textContent=[data.config?.rubro||"Comercio",displayDay(s?.jornada||pendingDays(data)[0]||day())].join(" · ");
  $("shift-state").textContent=s?"Turno de "+(s.operador||"caja"):"Caja cerrada";
  $("shift-detail").textContent=s?t.count+(t.count===1?" venta":" ventas")+" · "+money((s.saldoInicialCentavos||0)+t.cash)+" en efectivo esperado":pendingDays(data).length?"Podés iniciar el siguiente turno o finalizar la jornada.":active.length?"Abrí un turno para empezar a vender.":"Podés vender por importe o cargar tus productos en Inventario.";
  $("main-cta").dataset.go=next;
  $("main-cta").textContent=mine?"Nueva venta":s?"Ver turno":"Abrir turno";
  $("recent-sales").innerHTML=list(data.ventas).sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp))).slice(0,4).map(sale=>{
    const articles=Object.values(sale.lineas||{}).map(l=>(l.sinInventario?"Por importe · ":l.cantidad+" × ")+l.nombre).join(", ");
    return row(articles||"Venta",[sale.operador,paymentNames[sale.medio],fmt(sale.timestamp)].filter(Boolean).join(" · "),"<strong>"+esc(money(sale.totalCentavos))+"</strong>");
  }).join("")||empty("Acá vas a ver las últimas ventas del comercio.");
}
function renderSaleTools(query,total,cash){
  const s=shift(), mine=s?.uid===user.uid;
  $("sale-shift").innerHTML="<span>"+esc(!s?"Abrí la caja para registrar ventas.":mine?"Turno de "+s.operador:"Turno a cargo de "+s.operador+". Solo su cuenta puede vender.")+'</span><button data-go="p4">'+(s?"Ver caja":"Abrir turno")+'</button>';
  $("exact-cash").hidden=!cash||!Object.keys(cart).length;
  $("exact-cash").onclick=()=>{$("received").value=(total/100).toFixed(2);pos();};
  const quick=prods().filter(p=>!p.archivado&&!p.precioPendiente).slice(0,6);
  $("shortcuts").hidden=!!query||!quick.length;
  $("pos-list").hidden=!query&&quick.length>0;
  $("quick-items").innerHTML=quick.map(p=>{
    const n=available(data,p.id,day())-(cart[p.id]?.qty||0);
    return '<button type="button" data-action="quick" data-id="'+esc(p.id)+'" '+(n<=0?"disabled":"")+'><span>'+esc(p.nombre)+'</span><small>'+esc(n<=0?"Sin stock":money(price(p)))+'</small></button>';
  }).join("");
  if(Object.keys(cart).length)$("sale-feedback").textContent="";
  $("sell").textContent=Object.keys(cart).length?"Registrar venta · "+money(total):"Registrar venta";
}
function previousCashier(){
  const date=pendingDays(data)[0];
  if(!date||shift())return;
  return list(data.historialTurnos).filter(x=>x.jornada===date).sort((a,b)=>String(b.fin).localeCompare(String(a.fin)))[0];
}
function renderHandover(){
  const previous=previousCashier();
  $("handover").hidden=!previous;
  $("handover-info").textContent=previous?previous.operador+" cerró con "+money(previous.efectivoContadoCentavos)+" en efectivo. Confirmá el fondo que recibe el próximo turno.":"";
  const s=shift();
  $("count-expected").textContent=s?"Efectivo esperado al cierre · "+money((s.saldoInicialCentavos||0)+totals(s).cash):"";
}
$("handover-cash").onclick=()=>{
  const last=previousCashier();if(!last)return;
  $("open").elements.cash.value=(last.efectivoContadoCentavos/100).toFixed(2);
  $("open").elements.name.focus();
};
function render(){if(!data)return;status();$("brand").textContent=data.config?.name||"Comercio";const active=prods().filter(p=>!p.archivado),low=active.filter(p=>p.cantidad<=(p.stockMinimo||0)),t=totals(shift());renderOverview(active,shift(),t);$("metrics").innerHTML=[["Ventas del turno",money(t.total)],["Ganancia de productos",money(t.profit)],["Productos activos",active.length],["Stock bajo",low.length]].map(([a,b])=>'<div class="metric">'+esc(a)+'<strong>'+esc(b)+'</strong></div>').join("");paged("low",low,p=>row(p.nombre,"Stock "+p.cantidad),"Sin alertas.");const c=$("filter-cat"),v=c.value;c.innerHTML='<option value="">Todas</option>'+cats().map(x=>'<option value="'+esc(x.id)+'">'+esc(x.nombre)+'</option>').join("");c.value=v;renderCategories();if(document.activeElement!==$("name-form").elements.name)$("name-form").elements.name.value=data.config?.name||"Comercio";inventory();pos();cash();history();renderExtra();renderAudit();refreshImport();$("restore-panel").hidden=mode!=="demo";for(const el of document.querySelectorAll("[data-manager]"))el.hidden=mode==="live"&&memberRole!=="administrador";}
function inventory(){
 if(!data)return;const q=$("inventory-search").value,c=$("filter-cat").value,s=$("filter-state").value,field=$("inventory-sort").value,dir=$("inventory-direction").dataset.direction;
 const filtered=prods().filter(p=>productMatches(p,q)&&(!c||p.categoriaId===c)&&(s==="all"||s==="archived"&&p.archivado||s==="active"&&!p.archivado||s==="low"&&!p.archivado&&p.cantidad<=(p.stockMinimo||0)||s==="pending"&&!p.archivado&&p.precioPendiente));
 const products=sortedProducts(filtered,field,dir,data.categorias||{});
 $("inventory-count").textContent=products.length+" de "+prods().length+" productos";
 paged("inventory",products,p=>row(p.nombre,p.codigo+" · "+(data.categorias?.[p.categoriaId]?.nombre||"Sin categoría")+" · Stock "+p.cantidad+" · "+(p.precioPendiente?"Precio pendiente":money(price(p)))+" · Costo "+(p.costoPendiente?"pendiente":money(cents(p.precioCosto||0)))+" · Recargo "+(p.recargoPendiente?"pendiente":new Intl.NumberFormat("es-AR",{maximumFractionDigits:2}).format(p.porcentajeGanancia??30)+" %"),button("Editar","edit",p.id)+button("Stock","stock",p.id)+button("Recuento","count",p.id)+(mode==="demo"||memberRole==="administrador"?button(p.archivado?"Reactivar":"Archivar","archive",p.id):"")),"No hay productos que coincidan.",JSON.stringify([q,c,s,field,dir]));
}
function pos(){if(!data)return;const q=$("search").value.trim(),results=saleMatches(prods(),q);
 $("pos-count").textContent=q?results.length+" coincidencia(s)":"";
 paged("pos-list",results,p=>{const remaining=available(data,p.id,day())-(cart[p.id]?.qty||0);return row(p.nombre,p.codigo+" · "+available(data,p.id,day())+" u. vendibles · "+money(price(p)),remaining>0?button("Agregar","pick",p.id):'<button disabled>Sin stock disponible</button>');},q?"No hay resultados. Probá otro nombre o código.":"Escribí un nombre o código para buscar un producto.",q);
 const lines=Object.entries(cart).map(([id,l])=>({id,...l,p:data.productos?.[id]}));paged("cart",lines,l=>row(l.manual?l.label:l.p?.nombre||"Producto no disponible",(l.manual?"Sin inventario · ":l.qty+" × ")+money(l.price),(l.manual?"":button("−","minus",l.id)+button("+","add",l.id))+button("Quitar","remove",l.id)),"Carrito vacío.");const t=lines.reduce((a,l)=>a+l.qty*l.price,0),cash=$("method").value==="efectivo";$("total").textContent=money(t);$("cash-label").hidden=!cash;let r=0;try{r=cents($("received").value||0);}catch{}$("change").textContent=cash?(r>=t?"Vuelto: ":"Faltante: ")+money(Math.abs(r-t)):"";$("sell").disabled=!canSell()||shift()?.uid!==user?.uid||!lines.length;renderSaleTools(q,t,cash);}

function paymentRows(s){const p=paymentBreakdown(s);return Object.entries(paymentNames).map(([key,label])=>row(label+(key==="efectivo"?" vendido":""),money(p[key]))).join("");}
function cash(){const s=shift(),t=totals(s);$("shift").innerHTML=s?row("Cajero: "+(s.operador||"Operador"),fmt(s.inicio)+(s.jornada?" · Jornada "+displayDay(s.jornada):" · Turno anterior sin jornada asignada"))+row("Ventas",money(t.total)+" · "+t.count+" compras")+row("Efectivo inicial",money(s.saldoInicialCentavos||0))+row("Efectivo esperado en caja",money((s.saldoInicialCentavos||0)+t.cash))+'<h2 class="payment-heading">Ventas por medio de pago</h2>'+paymentRows(s)+'<p class="muted">Transferencia, tarjeta y otro: importes esperados según ventas, no pagos verificados por el banco.</p>':empty("No hay turno abierto.");$("open").hidden=!!s;$("close").hidden=!s||s.uid!==user?.uid;$("open").querySelector("button.primary").disabled=!canWrite();$("handover-cash").disabled=!canWrite();$("close").querySelector("button").disabled=!canWrite();renderDay();renderHandover();}
function history(){if(!data)return;const sort=(a,b)=>String(b.timestamp||b.fin||b.at||"").localeCompare(String(a.timestamp||a.fin||a.at||""));
 const common={from:$("history-from").value,to:$("history-to").value},sf={...common,query:$("sales-search").value,method:$("sales-method").value},mf={...common,query:$("moves-search").value},tf={...common,query:$("shifts-search").value};
 const shifts=historyFilter(list(data.historialTurnos).sort(sort),tf,s=>[s.operador,actorFor(s.uid)]);
 renderDayHistory(common);
 const sales=historyFilter(list(data.ventas).sort(sort),sf,s=>[s.operador,actorFor(s.uid),s.medio,...Object.values(s.lineas||{}).map(l=>l.nombre)]);
 const moves=historyFilter(list(data.movimientos).sort(sort),mf,m=>[m.nombre,data.productos?.[m.productoId]?.nombre,m.motivo,m.tipo,m.operador,actorFor(m.uid)]).filter(m=>!$("moves-type").value||m.tipo===$("moves-type").value);
 $("shifts-count").textContent=shifts.length;$("sales-count").textContent=sales.length;$("moves-count").textContent=moves.length;
 paged("shifts",shifts,s=>'<details class="history-item"><summary>'+esc(s.operador||"Turno anterior")+' · '+esc(fmt(s.fin))+' · '+esc(money(s.totalCentavos??totals(s).total))+'</summary>'+row("Jornada comercial",s.jornada?displayDay(s.jornada):"Sin asignar (versión anterior)")+row("Inicio",fmt(s.inicio))+row("Efectivo esperado",money(s.efectivoEsperadoCentavos||0))+row("Efectivo contado",money(s.efectivoContadoCentavos||0))+row("Diferencia",money(s.diferenciaCentavos||0))+paymentRows(s)+'</details>',"Sin turnos coincidentes.",JSON.stringify(tf));
 paged("sales",sales,s=>'<details class="history-item"><summary>'+esc(money(s.totalCentavos)+" · "+(paymentNames[s.medio]||s.medio))+'<small>'+esc(fmt(s.timestamp)+" · "+(s.operador||actorFor(s.uid)))+'</small></summary><div class="sale-lines">'+Object.values(s.lineas||{}).map(l=>row((l.sinInventario?"Por importe · ":l.cantidad+" × ")+l.nombre,typeof l.subtotalCentavos==="number"?money(l.subtotalCentavos):"")).join("")+'</div></details>',"Sin ventas coincidentes.",JSON.stringify(sf));
 paged("moves",moves,m=>row(m.cantidad+" · "+(m.nombre||data.productos?.[m.productoId]?.nombre||m.productoId),[m.motivo,fmt(m.at),m.operador||actorFor(m.uid),m.tipo==="recuento"?"Esperado "+m.anterior+" / contado "+m.contado+" / diferencia "+m.diferencia:m.anterior!==undefined?m.anterior+" → "+m.posterior:""].filter(Boolean).join(" · ")),"Sin movimientos coincidentes.",JSON.stringify([mf,$("moves-type").value]));
}
function renderCategories(){const q=$("category-search").value,showArchived=$("category-status").value==="archived";const items=allCats().filter(c=>!!c.archivado===showArchived&&matchesText(q,c.nombre)).sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"));paged("categories",items,c=>{const count=prods().filter(p=>p.categoriaId===c.id).length,admin=mode==="demo"||memberRole==="administrador";return row(c.nombre,count+" productos"+(c.archivado?" · Eliminada":""),button("Editar","category",c.id)+(admin?button(c.archivado?"Restaurar":"Eliminar","category-archive",c.id):""));},"Sin categorías coincidentes.",JSON.stringify([q,showArchived]));}
function add(id){if(busy)throw Error("Hay una operación pendiente.");const p=data.productos?.[id];if(p?.precioPendiente)throw Error("Precio pendiente. Completalo en Inventario.");if(!p||p.archivado||(cart[id]?.qty||0)>=available(data,id,day()))throw Error("Stock insuficiente.");cart[id]={qty:(cart[id]?.qty||0)+1,price:price(p)};pos();}
function barcode(code){const p=prods().find(p=>p.codigo===code&&!p.archivado);if(!p)throw Error("Código no encontrado. Cargalo en Inventario.");add(p.id);$("search").value="";pos();}
function edit(id){const p=data.productos?.[id],f=$("product-form");f.reset();f.elements.id.value=id||"";f.elements.categoriaId.innerHTML=cats().map(c=>'<option value="'+esc(c.id)+'">'+esc(c.nombre)+'</option>').join("");$("initial").hidden=!!p;if(p)for(const k of ["codigo","nombre","categoriaId","cantidad","precioCosto","porcentajeGanancia","stockMinimo"])f.elements[k].value=p[k]??0;if(p?.precioPendiente){if(p.costoPendiente)f.elements.precioCosto.value="";if(p.recargoPendiente)f.elements.porcentajeGanancia.value="";}preview();if(p?.precioSugerido)$("preview").textContent+=" · Precio de venta informado: "+money(cents(p.precioSugerido));$("product").showModal();}
function preview(){const f=$("product-form");try{$("preview").textContent="Precio de venta: "+money(Math.round(cents(f.elements.precioCosto.value)*(1+Number(f.elements.porcentajeGanancia.value)/100)));}catch{$("preview").textContent="Revisá los importes.";}}
$("product-form").oninput=preview;$("new-product").onclick=()=>edit("");
const form=id=>Object.fromEntries(new FormData($(id)));
$("product-form").onsubmit=action(async()=>{const p=form("product-form");await operate({type:"product",productId:p.id,product:p});$("product").close();msg("Producto guardado.");});
$("stock-form").onsubmit=action(async()=>{const p=form("stock-form");await operate({type:"stock",productId:p.id,delta:p.delta,reason:p.reasonType+" · "+p.reason,reasonType:p.reasonType,lotId:p.lot||""});$("stock").close();msg("Movimiento registrado.");});
$("category-form").onsubmit=action(async()=>{const p=form("category-form");await operate({type:"category",categoryId:p.id,name:p.name});$("category-form").reset();msg("Categoría guardada.");});
$("name-form").onsubmit=action(async()=>{await operate({type:"rename",name:form("name-form").name});msg("Nombre actualizado.");});
$("open").onsubmit=action(async()=>{const p=form("open");await operate({type:"open",cash:p.cash,name:p.name,jornada:p.jornada});$("open").elements.name.value="";msg("Turno abierto.");});
$("close").onsubmit=action(async()=>{const s=shift(),counted=form("close").counted,expected=(s?.saldoInicialCentavos||0)+totals(s).cash;
 if(Object.keys(cart).length)throw Error("Terminá o vaciá el carrito antes de cerrar el turno.");
 if(!await window.PWADialogs.confirm("¿Cerrar el turno de "+s.operador+"?\nEfectivo contado "+money(cents(counted))+" · Diferencia "+money(cents(counted)-expected)+".\nLa jornada sigue abierta para el próximo cajero."))return;
 if(shift()?.id!==s.id||totals(shift()).count!==totals(s).count)throw Error("El turno cambió. Revisá el arqueo.");
 await operate({type:"close",shiftId:s.id,counted});$("close").reset();msg("Turno cerrado. Ya podés iniciar el siguiente o finalizar el día.");});
$("manual-form").onsubmit=action(()=>{
 if(busy||!data)throw Error("Esperá a que se complete la operación.");
 const {amount,label}=form("manual-form"),price=cents(amount);
 if(!price)throw Error("Ingresá un importe mayor que cero.");
 cart["manual-"+crypto.randomUUID()]={manual:true,qty:1,price,label:label.trim()||"Venta por importe"};
 $("manual-form").reset();$("manual-entry").open=false;pos();
 $("cart-heading").focus();
});
$("sale-form").onsubmit=action(async()=>{const sum=Object.values(cart).reduce((t,l)=>t+l.qty*l.price,0),change=$("method").value==="efectivo"?cents($("received").value)-sum:null;
 const token=epoch;
 const result=await operate({type:"sale",shiftId:shift()?.id,lines:Object.entries(cart).filter(([,l])=>!l.manual).map(([id,l])=>({id,qty:l.qty})),
 amounts:Object.values(cart).filter(l=>l.manual).map(l=>({label:l.label,cents:l.price})),
 expected:Object.fromEntries(Object.entries(cart).filter(([,l])=>!l.manual).map(([id,l])=>[id,l.price])),method:$("method").value,received:$("received").value});if(token!==epoch)return;cart={};$("received").value="";pos();
 const detail=money(sum)+(change===null?"":" · Vuelto "+money(change));
 $("sale-feedback").textContent=(result==="pending"?"Total de la última venta · ":"Venta registrada en la demo · ")+detail;
 if(result==="pending"){msg("");refreshSyncNotice();}else msg("Venta registrada · "+detail);});
$("scan-form").onsubmit=action(()=>{const q=$("search").value.trim();if(!q)return;const exact=prods().find(p=>!p.archivado&&p.codigo===q);if(exact){barcode(q);$("search").focus();return;}pos();const results=saleMatches(prods(),q);if(!results.length)throw Error("No hay productos disponibles con esa búsqueda.");$("pos-list").querySelector("button:not(:disabled)")?.focus();});
for(const k of ["search","method","received"])$(k).oninput=pos;
for(const k of ["inventory-search","filter-cat","filter-state","inventory-sort"])$(k).oninput=inventory;
$("inventory-direction").onclick=()=>{const b=$("inventory-direction"),desc=b.dataset.direction!=="desc";b.dataset.direction=desc?"desc":"asc";b.textContent=desc?"↓ Descendente":"↑ Ascendente";b.setAttribute("aria-label",desc?"Orden descendente; cambiar a ascendente":"Orden ascendente; cambiar a descendente");inventory();};
document.addEventListener("click",async e=>{try{const v=e.target.closest("[data-view],[data-go]");if(v){view(v.dataset.view||v.dataset.go);return;}const c=e.target.closest("[data-close]");if(c){$(c.dataset.close).close();return;}const b=e.target.closest("[data-action]");if(!b||!data)return;const id=b.dataset.id;if(busy&&["add","pick","quick","minus","remove"].includes(b.dataset.action))throw Error("La compra está siendo registrada.");switch(b.dataset.action){case "edit":edit(id);break;case "count":openCount(id);break;case "supplier":editSupplier(id);break;case "dispose":openDisposal(id);break;case "stock":$("stock-form").reset();$("stock-form").elements.id.value=id;$("stock-form").elements.lot.value="";$("stock-form").elements.delta.removeAttribute("max");$("stock").showModal();break;case "archive":if(await window.PWADialogs.confirm("¿Cambiar disponibilidad?"))await operate({type:"archive",productId:id,archived:!data.productos[id].archivado});break;case "category-archive":{const c=data.categorias[id];if(!c)break;const restoring=!!c.archivado;if(await window.PWADialogs.confirm(restoring?"¿Restaurar la categoría?":"¿Eliminar la categoría? No se borrará su registro histórico. Debe estar vacía.")){await operate({type:"categoryArchive",categoryId:id,archived:!restoring,reason:(restoring?"Restauración de ":"Eliminación de ")+c.nombre});$("category-form").reset();msg(restoring?"Categoría restaurada.":"Categoría eliminada.");}break;}case "category":$("category-form").elements.id.value=id;$("category-form").elements.name.value=data.categorias[id].nombre;break;case "quick":add(id);break;case "pick":add(id);$("search").value="";pos();$("search").focus();break;case "add":add(id);break;case "minus":if(cart[id]&&--cart[id].qty<=0)delete cart[id];pos();break;case "remove":delete cart[id];pos();break;}}catch(err){msg(err.message,true);}});

let scanGeneration=0,zxingControls=null,zxingLoad=null;
const ZXING_URL="https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/umd/zxing-browser.min.js";
function closeCamera(){scanGeneration++;clearTimeout(timer);zxingControls?.stop();zxingControls=null;stream?.getTracks().forEach(t=>t.stop());stream=null;$("camera-box").hidden=true;$("video").srcObject=null;}
function loadZXing(){if(window.ZXingBrowser)return Promise.resolve(window.ZXingBrowser);if(!zxingLoad)zxingLoad=new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=ZXING_URL;s.onload=()=>window.ZXingBrowser?resolve(window.ZXingBrowser):reject(Error("Lector alternativo no disponible"));s.onerror=()=>{zxingLoad=null;reject(Error("No se pudo descargar el lector alternativo."));};document.head.append(s);});return zxingLoad;}
$("camera-close").onclick=closeCamera;
$("camera").onclick=action(async()=>{
 if(!navigator.mediaDevices?.getUserMedia){$("camera-message").textContent="La cámara no está disponible. Usá búsqueda manual.";return;}
 closeCamera();const g=scanGeneration;const video=$("video");$("camera-box").hidden=false;$("camera-message").textContent="Preparando cámara…";
 const found=code=>{if(g!==scanGeneration)return;closeCamera();try{barcode(code);$("camera-message").textContent="Código leído: "+code;}catch(e){$("search").value=code;pos();$("camera-message").textContent=e.message;}};
 try{
  let detector=null;if("BarcodeDetector" in window){try{const formats=(await BarcodeDetector.getSupportedFormats()).filter(x=>["ean_13","ean_8","upc_a","upc_e","code_128","code_39","itf"].includes(x));if(formats.length)detector=new BarcodeDetector({formats});}catch{}}
  if(g!==scanGeneration)return;
  if(detector){const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});if(g!==scanGeneration){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();$("camera-message").textContent="Acercá el código de barras.";const tick=async()=>{if(g!==scanGeneration)return;try{const codes=await detector.detect(video);if(codes.length){found(codes[0].rawValue);return;}}catch(e){if(g===scanGeneration){closeCamera();$("camera-message").textContent=e.message;}return;}timer=setTimeout(tick,250);};tick();}
  else{const lib=await loadZXing();if(g!==scanGeneration)return;const reader=new lib.BrowserMultiFormatReader();const controls=await reader.decodeFromConstraints({video:{facingMode:{ideal:"environment"}},audio:false},video,(result,error,ctl)=>{if(g!==scanGeneration){ctl?.stop();return;}if(result){ctl?.stop();found(result.getText());}});if(g!==scanGeneration){controls.stop();return;}zxingControls=controls;$("camera-message").textContent="Lector alternativo listo. Acercá el código.";}
 }catch(e){if(g===scanGeneration){closeCamera();$("camera-message").textContent="No se pudo usar la cámara: "+e.message+" Usá búsqueda manual.";}}
});
function downloadJSON(value,name){const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download=name+"-"+now().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
$("export").onclick=()=>{if(pending.length){msg("Primero sincronizá las ventas. Podés exportar las pendientes por separado.",true);return;}downloadJSON({version:2,mode,storeId,exportedAt:now(),data},"agora-"+storeId);};
window.addEventListener("pagehide",closeCamera);window.addEventListener("online",status);window.addEventListener("offline",status);
if("serviceWorker" in navigator){navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(console.warn);$("update").onclick=action(async()=>{const r=await navigator.serviceWorker.getRegistration();if(!r)return;const offered=await PWALatest.check(r);if(offered&&!busy&&!pending.length&&!syncing&&await window.PWADialogs.confirm("¿Actualizar? El carrito sin confirmar se perderá.")){const latest=await PWALatest.check(r);if(latest!==offered||busy||pending.length||syncing){$("update-message").textContent="Revisá las novedades y sincronizá pendientes antes de actualizar.";return;}navigator.serviceWorker.addEventListener("controllerchange",()=>location.reload(),{once:true});offered.postMessage({type:"SKIP_WAITING"});}else $("update-message").textContent=r.waiting?"Hay una actualización lista. Sincronizá pendientes y volvé a buscarla.":"Comprobación realizada. Si se está descargando una nueva versión, volvé a comprobar cuando termine.";});}
function restoreAuth(){if(!navigator.onLine||mode==="demo"||mode==="live"||auth)return;void init().catch(()=>{if(!mode)$("login-message").textContent="La conexión con Firebase no está disponible. Podés abrir la demo local.";});}
window.addEventListener("online",restoreAuth);document.addEventListener("visibilitychange",()=>{if(!document.hidden)restoreAuth();});status();
if(new URLSearchParams(location.search).get("demo")==="bazar"){
 queueMicrotask(()=>enterStore("demo",localUser,SAMPLE));
}else restoreAuth();

function day(){return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Argentina/Cordoba",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function selectOptions(id,items,all){const el=$(id),prior=el.value;el.innerHTML=(all?'<option value="">Todas</option>':'<option value="">Seleccionar</option>')+items.map(([k,n])=>'<option value="'+esc(k)+'">'+esc(n)+'</option>').join("");if([...el.options].some(o=>o.value===prior))el.value=prior;}
function renderExtra(){
 const suppliers=list(data.proveedores),products=prods().filter(p=>!p.archivado),options=products.map(p=>[p.id,p.nombre]);
 selectOptions("purchase-supplier",suppliers.map(p=>[p.id,p.name]),false);selectOptions("purchase-product",options,false);selectOptions("lot-product",options,false);selectOptions("bulk-cat",cats().map(c=>[c.id,c.nombre]),true);
 paged("suppliers",suppliers.filter(s=>matchesText($("supplier-search").value,s.name,s.phone,s.email)),s=>row(s.name,[s.phone,s.email].filter(Boolean).join(" · "),button("Editar","supplier",s.id)),"Sin proveedores coincidentes.",$("supplier-search").value);
 paged("purchases",list(data.compras).filter(p=>matchesText($("purchase-search").value,p.nombre,p.proveedor,p.lote)).sort((a,b)=>String(b.at).localeCompare(String(a.at))),p=>row(p.nombre,p.proveedor+" · "+p.cantidad+" u. · "+money(p.totalCentavos)+" · "+fmt(p.at)),"Sin compras coincidentes.",$("purchase-search").value);
 const today=day(),soon=new Date(today+"T12:00:00Z");soon.setUTCDate(soon.getUTCDate()+30);const limit=soon.toISOString().slice(0,10);
 paged("lots",list(data.lotes).filter(l=>l.cantidad>0&&matchesText($("lot-search").value,l.codigo,data.productos?.[l.productoId]?.nombre)&&(!$("lot-status").value||$("lot-status").value==="expired"&&l.vence&&l.vence<today||$("lot-status").value==="soon"&&l.vence&&l.vence>=today&&l.vence<=limit||$("lot-status").value==="valid"&&(!l.vence||l.vence>=today))).sort((a,b)=>(a.vence||"9999").localeCompare(b.vence||"9999")),l=>row((data.productos?.[l.productoId]?.nombre||"Producto")+" · "+l.codigo,l.cantidad+" u. · "+(l.vence||"Sin vencimiento")+(l.vence&&l.vence<today?" · VENCIDO":l.vence&&l.vence<=limit?" · Próximo a vencer":""),button("Retirar unidades","dispose",l.id)),"Sin lotes coincidentes.",JSON.stringify([$("lot-search").value,$("lot-status").value]));
 renderReport();bulkPreview();
}
function editSupplier(id){const s=data.proveedores?.[id],f=$("supplier-form");f.reset();f.elements.id.value=id||"";if(s)for(const k of ["name","phone","email","notes"])f.elements[k].value=s[k]||"";}
$("supplier-new").onclick=()=>editSupplier("");
$("supplier-form").onsubmit=action(async()=>{const p=form("supplier-form");await operate({type:"supplier",supplierId:p.id,supplier:p});editSupplier("");msg("Proveedor guardado.");});
$("purchase-form").onsubmit=action(async()=>{const p=form("purchase-form");await operate({type:"purchase",...p});$("purchase-form").reset();msg("Compra registrada y stock actualizado.");});
$("lot-form").onsubmit=action(async()=>{await operate({type:"lot",...form("lot-form")});$("lot-form").reset();msg("Lote asignado.");});
function openDisposal(id){const l=data.lotes?.[id];if(!l)return;const f=$("stock-form");f.reset();f.elements.id.value=l.productoId;f.elements.lot.value=id;f.elements.delta.value=-l.cantidad;f.elements.delta.max=-1;f.elements.reasonType.value="vencimiento";f.elements.reason.value="Retiro de lote "+l.codigo;$("stock").showModal();}
function bulkPreview(){if(!data)return;const p=form("bulk-form"),n=prods().filter(x=>!x.archivado&&!x.precioPendiente&&(!p.category||x.categoriaId===p.category)).length;$("bulk-preview").textContent=n+" productos alcanzados. Revisá el porcentaje antes de aplicar.";}
$("bulk-form").oninput=bulkPreview;$("bulk-form").onsubmit=action(async()=>{const p=form("bulk-form");if(!await window.PWADialogs.confirm("¿Aplicar la variación de "+p.percent+" % a los productos seleccionados?"))return;await operate({type:"bulk",...p});$("bulk-form").reset();msg("Precios actualizados.");});
function renderReport(){if(!data)return;const from=$("report-from").value,to=$("report-to").value;if(from&&to&&from>to){$("manual-report").textContent="";$("report-summary").textContent="El rango de fechas no es válido.";$("report-methods").replaceChildren();paged("report-products",[],()=>"", "Revisá el rango de fechas.");return;}const r=report(data,from,to);$("manual-report").textContent=r.manual?"Incluye "+money(r.manual)+" de ventas por importe sin costo registrado.":"";$("report-summary").innerHTML=[["Ventas",money(r.total)],["Ganancia de productos",money(r.profit)],["Compras de clientes",r.count],["Ticket promedio",money(r.count?Math.round(r.total/r.count):0)]].map(([a,b])=>'<div class="metric">'+esc(a)+'<strong>'+esc(b)+'</strong></div>').join("");$("report-methods").innerHTML=Object.entries(r.methods).map(([k,v])=>row(k,money(v))).join("")||empty("Sin ventas.");paged("report-products",r.products.filter(p=>matchesText($("report-search").value,p.nombre)),p=>row(p.nombre,p.qty+" unidades · "+money(p.total)),"Sin ventas coincidentes.",JSON.stringify([from,to,$("report-search").value]));}
$("report-from").oninput=$("report-to").oninput=renderReport;
$("restore").onclick=action(async()=>{if(mode!=="demo")throw Error("Restauración disponible solo en demostración.");if(!data||shift())throw Error("Cerrá el turno antes de restaurar.");const file=$("import-file").files[0];if(!file||file.size>10*1024*1024)throw Error("Elegí un respaldo de hasta 10 MB.");const e=epoch,raw=JSON.parse(await file.text());if(e!==epoch)return;if(raw.version!==2||raw.mode!==mode||(raw.storeId??LEGACY)!==storeId)throw Error("Respaldo de otro entorno o comercio.");const backup=validateBackup(raw.data);if(await window.PWADialogs.prompt("Esto reemplazará todo el inventario e historial. Exportá una copia actual antes de continuar. Escribí RESTAURAR para confirmar.")!=="RESTAURAR"||e!==epoch)return;await operate({type:"restore",backup});$("import-file").value="";msg("Respaldo restaurado.");});

function actorFor(uid){if(!uid)return "Sin usuario registrado";if(uid===user?.uid)return user.displayName||user.email||uid;const a=list(data?.auditoria).find(x=>x.uid===uid);return a?.email||a?.actor||uid;}
function openCount(id){const p=data.productos?.[id];if(!p)return;const f=$("count-form");f.reset();f.elements.id.value=id;f.elements.expected.value=p.cantidad;$("count-product").textContent=p.nombre;$("count-dialog").showModal();}
$("count-form").onsubmit=action(async()=>{const p=form("count-form");await operate({type:"count",productId:p.id,expectedCount:p.expected,counted:p.counted,reason:p.reason});$("count-dialog").close();msg("Recuento registrado. No se modificó el stock; cualquier corrección requiere un movimiento separado.");});
function renderAudit(){if(!data)return;const search=$("audit-search").value,type=$("audit-type").value,from=$("history-from").value,to=$("history-to").value;const items=historyFilter(list(data.auditoria).map(a=>({...a,at:a.fechaLocal})),{query:search,from,to},a=>[JSON.stringify(a)]).filter(a=>!type||a.tipo===type).sort((a,b)=>b.revision-a.revision);$("audit-count").textContent=items.length; paged("audit-list",items,a=>auditEntryHtml(a,data),"Sin registros coincidentes. Las operaciones anteriores a 2.3 no tienen bitácora detallada.",JSON.stringify([search,type,from,to]));}
$("audit-search").oninput=$("audit-type").onchange=()=>{if(data)renderAudit();};

let importSource=null,importReviewedText="",importReviewedMode="",importReading=false,importGeneration=0;
function resetImport(){importReviewedMode="";$("inventory-import-mode").value="new";importGeneration++;importReading=false;importSource=null;importReviewedText="";$("inventory-import-text").value="";$("inventory-import-file").value="";$("inventory-import-result").replaceChildren();$("inventory-import-confirm").disabled=true;if($("inventory-import-dialog").open)$("inventory-import-dialog").close();}
function refreshImport(){const b=$("inventory-import-confirm");if(!b)return;b.disabled=!importSource||!canWrite()||!!shift()||mode==="live"&&memberRole!=="administrador";}
function showImportError(message){importSource=null;importReviewedText="";$("inventory-import-result").innerHTML='<p class="error">'+esc(message)+'</p>';refreshImport();}
const importMode=()=>$("inventory-import-mode").value;
const previewImport=(source)=>importMode()==="restock"?restockPreview(data,source):inventoryPreview(data,source);
$("inventory-import-mode").onchange=()=>{importSource=null;importReviewedText="";importReviewedMode="";$("inventory-import-result").replaceChildren();refreshImport();};
function reviewImport(){try{if(!data)throw Error("No hay inventario disponible.");const raw=$("inventory-import-text").value;if(raw.length>1024*1024)throw Error("El archivo supera 1 MB.");const source=JSON.parse(raw.replace(/^\uFEFF/,"")),plan=previewImport(source);importSource=plan.errors.length?null:source;importReviewedText=raw;importReviewedMode=importMode();const restock=importMode()==="restock";const details=plan.products.map(p=>row(p.nombre,restock?p.codigo+" · "+p.antes+" → "+p.despues+" u. (+"+p.cantidad+")":p.codigo+" · "+p.categoria+" · "+p.cantidad+" u. · "+(p.precioPendiente?"Precio pendiente":money(cents(p.precioTotal))))).join("");$("inventory-import-result").innerHTML='<h3>Vista previa</h3><p>'+esc(plan.products.length+" productos · "+plan.units+" unidades"+(restock?" a sumar":" · "+plan.pending+" con precio pendiente"))+'</p>'+(plan.categories?.length?'<p>Nuevas categorías: '+esc(plan.categories.join(", "))+'</p>':"")+(plan.errors.length?'<p class="error">Corregí los errores antes de importar:</p><ul>'+plan.errors.map(e=>'<li>'+esc(e)+'</li>').join("")+'</ul>':"")+'<div class="import-preview">'+details+'</div>';refreshImport();}catch(e){showImportError(e.message);}}
$("inventory-import-open").onclick=()=>{resetImport();$("inventory-import-dialog").showModal();};
$("inventory-import-text").oninput=()=>{importGeneration++;importReading=false;importSource=null;importReviewedText="";$("inventory-import-result").replaceChildren();refreshImport();};
$("inventory-import-file").onchange=async()=>{const token=++importGeneration,session=epoch,file=$("inventory-import-file").files[0];if(!file)return;importReading=true;importSource=null;refreshImport();try{if(file.size>1024*1024)throw Error("El archivo supera 1 MB.");const t=await file.text();if(token!==importGeneration||session!==epoch)return;$("inventory-import-text").value=t;reviewImport();}catch(e){if(token===importGeneration&&session===epoch)showImportError(e.message);}finally{if(token===importGeneration)importReading=false;}};
$("inventory-import-preview").onclick=()=>{if(!importReading)reviewImport();};
$("inventory-template").onclick=()=>importMode()==="restock"?downloadJSON({formato:"laesquinita-reposicion-v1",productos:[{codigo:"000123",cantidad:10},{nombre:"Helado de ejemplo",cantidad:5}]},"plantilla-reposicion"):downloadJSON({formato:"laesquinita-inventario-v1",productos:[{nombre:"Alfajor de ejemplo",cantidad:12,codigo:"000123",categoria:"Galletitas y snacks",precioCosto:1000,porcentajeGanancia:30,stockMinimo:3},{nombre:"Helado de ejemplo",cantidad:20,categoria:"Helados"}]},"plantilla-inventario");
$("inventory-import-confirm").onclick=async()=>{if(!importSource||importReviewedText!==$("inventory-import-text").value||importReviewedMode!==importMode()||!canWrite()||shift())return;const source=importSource;try{const restock=importMode()==="restock",p=previewImport(source);if(p.errors.length)throw Error(p.errors.join("\n"));if(!await window.PWADialogs.confirm(restock?"¿Sumar "+p.units+" unidades a "+p.products.length+" productos existentes? No se modifican precios ni historial.":"¿Importar "+p.products.length+" productos nuevos y "+p.units+" unidades? El historial existente no se modifica."))return;$("inventory-import-confirm").disabled=true;await operate({type:restock?"inventoryRestock":"inventoryImport",source,reason:(restock?"Reposición de ":"Importación de ")+p.products.length+" productos · "+p.units+" unidades"});resetImport();msg(restock?"Reposición registrada: "+p.units+" unidades agregadas.":"Inventario importado: "+p.products.length+" productos nuevos.");}catch(e){showImportError(e.message+" Volvé a revisar el archivo.");}};

function paged(id,items,make,emptyText,key=""){
 const host=$(id);if(!host)return;
 const size=matchMedia("(max-width:800px)").matches?5:10,old=pageState.get(id),p=paginate(items,old?.key===key?old.page:1,size);
 const opened=new Set([...host.querySelectorAll(".audit-entry[open]")].map(x=>x.dataset.auditId));
 pageState.set(id,{page:p.page,key,items,make,emptyText});
 host.classList.add("paged-list");host.setAttribute("tabindex","0");host.innerHTML=p.items.map(make).join("")||empty(emptyText);
 for(const e of host.querySelectorAll(".audit-entry"))if(opened.has(e.dataset.auditId))e.open=true;
 let bar=$("pager-"+id);if(!bar){bar=document.createElement("div");bar.id="pager-"+id;bar.className="pager";host.after(bar);}
 bar.hidden=p.pages<=1;bar.innerHTML='<button type="button" data-pager="'+id+'" data-step="-1" '+(p.page===1?"disabled":"")+'>← Anterior</button><span aria-live="polite">'+p.start+'–'+p.end+' de '+p.total+'<small>Página '+p.page+' / '+p.pages+'</small></span><button type="button" data-pager="'+id+'" data-step="1" '+(p.page===p.pages?"disabled":"")+'>Siguiente →</button>';
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-pager]");if(!b)return;const id=b.dataset.pager,s=pageState.get(id);if(!s)return;s.page+=Number(b.dataset.step);paged(id,s.items,s.make,s.emptyText,s.key);$(id).scrollTop=0;const target=$("pager-"+id).querySelector('[data-step="'+b.dataset.step+'"]:not(:disabled)')||$("pager-"+id).querySelector("button:not(:disabled)");target?.focus({preventScroll:true});});
for(const k of ["sales-search","sales-method","moves-search","moves-type","shifts-search"])$(k).oninput=history;
for(const k of ["history-from","history-to"])$(k).oninput=()=>{history();renderAudit();};
for(const k of ["category-search","category-status"])$(k).oninput=renderCategories;
for(const k of ["supplier-search","purchase-search","lot-search","lot-status"])$(k).oninput=()=>{if(data)renderExtra();};
$("report-search").oninput=renderReport;
matchMedia("(max-width:800px)").addEventListener("change",()=>{if(data)render();});

function displayDay(date){return String(date||"").split("-").reverse().join("/");}
function knownCashiers(){return [...new Set([...list(data?.historialTurnos).map(s=>s.operador),shift()?.operador].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));}
function dailyRows(s){return row("Ventas totales",money(s.totalCentavos)+" · "+s.compras+" compras")+Object.entries(paymentNames).map(([k,label])=>row(label,money(s.medios?.[k]||0))).join("")+row("Ganancia estimada de productos",money(s.gananciaCentavos))+row("Efectivo inicial del primer turno",money(s.saldoInicialCentavos))+row("Efectivo contado del último turno",money(s.efectivoFinalCentavos))+row("Diferencia acumulada de arqueos",money(s.diferenciaCentavos))+row("Variación de efectivo entre relevos",money(s.variacionRelevoCentavos))+'<p class="muted">Los fondos iniciales no se suman a las ventas. Una variación entre turnos puede deberse a retiros o aportes; debe verificarse.</p>';}
function dailyShiftRow(s){return row(s.operador,fmt(s.inicio)+" — "+fmt(s.fin)+" · "+money(s.totalCentavos)+" · Diferencia "+money(s.diferenciaCentavos));}
function renderDay(){
 const pending=pendingDays(data),s=shift(),j=s?.jornada||pending[0]||"",input=$("open").elements.jornada;
 $("cashier-names").innerHTML=knownCashiers().map(n=>'<option value="'+esc(n)+'"></option>').join("");
 if(j){input.value=j;input.readOnly=true;}else{input.readOnly=false;if(!input.value||data.jornadas?.[input.value])input.value=day();}
 input.max=day();
 const date=j||pending[0],summary=date?dailySummary(data,date):null;
 $("day-panel").hidden=!date;
 $("day-title").textContent=date?"Jornada comercial · "+displayDay(date):"Jornada comercial";
 $("day-state").textContent=s?"Hay un turno abierto. Cerralo antes de finalizar el día.":"La jornada sigue abierta. Podés iniciar otro turno o finalizar el día.";
 $("day-preview").innerHTML=summary?.cantidadTurnos?dailyRows(summary):empty("Todavía no hay turnos cerrados en esta jornada.");
 paged("day-shifts",summary?.turnos||[],dailyShiftRow,"Sin turnos cerrados.",date||"");
 $("day-close").hidden=!!s||!summary?.cantidadTurnos;
 $("day-close").querySelector("button").disabled=!canWrite()||!!s||!summary?.cantidadTurnos;
 $("day-close").elements.jornada.value=date||"";
}
$("day-close").onsubmit=action(async()=>{const p=form("day-close"),s=dailySummary(data,p.jornada);if(!await window.PWADialogs.confirm("¿Finalizar la jornada "+displayDay(p.jornada)+" con "+s.cantidadTurnos+" turno(s) cerrado(s)? "+(s.cantidadTurnos<2?"Solo hay un turno cerrado. ":"")+"El informe quedará archivado y no se podrá reabrir."))return;await operate({type:"dayClose",jornada:p.jornada,name:p.name,reason:"Cierre de jornada "+p.jornada});$("day-close").reset();$("open").elements.jornada.value="";cash();msg("Jornada finalizada y archivada.");});
function renderDayHistory(common){const q=$("days-search").value;const entries=list(data.jornadas).filter(s=>(!common.from||s.jornada>=common.from)&&(!common.to||s.jornada<=common.to)&&matchesText(q,s.jornada,displayDay(s.jornada),s.operador,...Object.values(s.turnos||{}).map(t=>t.operador))).sort((a,b)=>b.jornada.localeCompare(a.jornada));$("days-count").textContent=entries.length;paged("days",entries,s=>'<details class="history-item"><summary>'+esc(displayDay(s.jornada)+" · "+money(s.totalCentavos)+" · "+s.cantidadTurnos+" turno(s)")+'</summary><p class="muted">'+esc("Finalizó "+s.operador+" · "+fmt(s.fin))+'</p>'+dailyRows(s)+'<div class="sale-lines">'+Object.values(s.turnos||{}).map(dailyShiftRow).join("")+'</div></details>',"Sin jornadas finalizadas.",JSON.stringify([common,q]));}
$("days-search").oninput=history;
