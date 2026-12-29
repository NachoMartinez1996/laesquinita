// The browser suite intercepts the SDK. Real authorization is checked separately in rules.test.mjs.
import assert from "node:assert/strict";
const sdk={
 "firebase-app.js":'export const getApps=()=>[],initializeApp=()=>({});',
 "firebase-auth.js":`
 const session={currentUser:{uid:"owner_1",displayName:"Titular de prueba",email:"a@example.test",emailVerified:true}};
 export const getAuth=()=>session,setPersistence=async()=>{},browserLocalPersistence={};
 export function onAuthStateChanged(auth,fn){session.notify=fn;queueMicrotask(()=>fn(auth.currentUser));}
 export function signOut(){session.currentUser=null;session.notify(null);}
 `,
 "firebase-database.js":`
 const data={".info":{connected:true}},subscriptions=new Set();
 export const ref=(db,path="")=>path,getDatabase=()=>data,serverTimestamp=()=>Date.now();
 const parts=path=>path.split("/").filter(Boolean);
 function snap(path){
  const value=structuredClone(parts(path).reduce((r,k)=>r?.[k],data)??null);
  return {val:()=>value,exists:()=>value!=null};
 }
 export const get=async path=>snap(path);
 export const onValue=(path,fn)=>{
  const watch={path,fn};subscriptions.add(watch);
  queueMicrotask(()=>{if(subscriptions.has(watch))fn(snap(path));});
  return ()=>subscriptions.delete(watch);
 };
 export async function update(path,changes){
  const changed=[];
  for(const [suffix,value] of Object.entries(changes)){
   const keys=parts(path+"/"+suffix);changed.push(keys.join("/"));
   const last=keys.pop(),parent=keys.reduce((r,k)=>r[k]??={},data);
   if(value===null)delete parent[last];else parent[last]=structuredClone(value);
  }
  for(const watch of subscriptions)if(changed.some(x=>x===watch.path||x.startsWith(watch.path+"/")||watch.path.startsWith(x+"/")))watch.fn(snap(watch.path));
 }
 `
};

export async function checkAccounts(browser,base) {
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.route("**/*",route=>{
  const url=route.request().url();
  if(url.startsWith(base))return route.continue();
  const file=url.split("/").at(-1);
  if(url.startsWith("https://www.gstatic.com/firebasejs/")&&Object.hasOwn(sdk,file))return route.fulfill({
   status:200,contentType:"application/javascript",headers:{"Access-Control-Allow-Origin":"*"},body:sdk[file]
  });
  return route.abort();
 });
 const p=await context.newPage(),errors=[];
 p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
 const $=id=>p.locator("#"+id);
 p.setDefaultTimeout(8500);
 try {
  await p.goto(base);
  await $("directory").waitFor();
  assert.equal(await $("account-uid").textContent(),"owner_1");
  const create=async name=>{
   await $("create-store [name=name]").fill(name);
   await $("create-store button").click();
   await $("business-name").filter({hasText:name}).waitFor();
  };
  const go=id=>$("mobile-view").selectOption(id);
  await create("Bazar Norte");
  await go("p6");
  await $("team-editor summary").click();
  await $("member-form [name=uid]").fill("employee_2");
  await $("member-form [name=alias]").fill("Operadora de prueba");
  await $("member-form button").click();
  await $("pwa-dialog-accept").click();
  await $("team-list").filter({hasText:"Operadora de prueba"}).waitFor();
  await go("p4");
  await $("open [name=name]").fill("Ana");await $("open button.primary").click();
  await $("close").waitFor();
  await go("p1");
  await $("manual-form [name=amount]").fill("200");await $("manual-form button").click();
  await $("method").selectOption("transferencia");await $("sell").click();
  await $("sale-notice").filter({hasText:/sincronizadas/}).waitFor();
  await go("p0");
  assert.match(await $("recent-sales").innerText(),/200,00/);
  await $("switch-store").click();await create("Bazar Sur");
  assert.doesNotMatch(await $("recent-sales").innerText(),/200,00/);
  await go("p6");await $("team-list").filter({hasText:"Titular de prueba"}).waitFor();
  assert.doesNotMatch(await $("team-list").innerText(),/Operadora de prueba/);
  await $("switch-store").click();
  await $("stores button").filter({hasText:"Bazar Norte"}).click();
  await $("shift-state").filter({hasText:"Ana"}).waitFor();
  await go("p6");
  await $("team-list button").filter({hasText:"Quitar"}).click();
  await $("pwa-dialog-accept").click();await $("team-status").filter({hasText:"retirado"}).waitFor();
  assert.doesNotMatch(await $("team-list").innerText(),/Operadora de prueba/);
  await $("logout").click();await $("login").waitFor();
  assert.equal(await $("recent-sales").textContent(),"");
  assert.equal(await $("team-list").textContent(),"");
  assert.deepEqual(errors,[]);
  console.log("Ágora: sesión simulada, alta de dos comercios, equipo, venta y cierre de sesión OK");
 }finally{await context.close();}
}
