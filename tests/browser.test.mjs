import {chromium} from "playwright";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
const server=spawn("python3",["-m","http.server","8765","--bind","127.0.0.1"],{stdio:"ignore"});
const base="http://127.0.0.1:8765/";
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 for(const viewport of [{width:1366,height:768},{width:390,height:844},{width:320,height:640}]){
  const context=await browser.newContext({viewport,acceptDownloads:true,...(viewport.width<=800?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{})});
  // No real business data or accounts. Block all remote requests.
  await context.route("**/*",route=>route.request().url().startsWith(base)?route.continue():route.abort());
  const p=await context.newPage(),errors=[];p.on("pageerror",e=>{console.error(e.stack);errors.push(e.message);});p.on("dialog",d=>d.accept());
  const assertFits=async(label="")=>{const result=await p.evaluate(()=>{const width=document.documentElement.clientWidth,scroll=document.documentElement.scrollWidth;const overflow=Array.from(document.querySelectorAll("body *")).filter(e=>{const r=e.getBoundingClientRect();if(!r.width||r.right<=width+1&&r.left>=-1)return false;let a=e.parentElement;while(a&&a!==document.body){const s=getComputedStyle(a);if(["auto","scroll","hidden","clip"].includes(s.overflowX)&&a.getBoundingClientRect().right<=width+1)return false;a=a.parentElement;}return true;}).slice(0,15).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className),right:e.getBoundingClientRect().right,left:e.getBoundingClientRect().left}));return {width,scroll,overflow};});assert.ok(result.scroll<=result.width+1&&!result.overflow.length,"Overflow "+label+" "+JSON.stringify(result));};
  const go=async id=>{if(viewport.width<=800){await p.locator("#mobile-view").selectOption(id);}else await p.locator('[data-view="'+id+'"]').click();await assertFits();};
  await p.goto(base);await assertFits("login");
  assert.equal(await p.locator("#pwa-dock").evaluate(e=>getComputedStyle(e).position),"fixed");
  assert.ok(Math.abs(await p.locator("#pwa-dock").evaluate(e=>innerHeight-e.getBoundingClientRect().bottom))<2);
  await p.locator("#pwa-settings-open").click();await p.locator("#pwa-settings-menu[open]").waitFor();await assertFits("preferencias");await p.locator("#pwa-settings-close").click();
  await p.locator("#pwa-share-open").click();await p.locator("#pwa-share-dialog[open]").waitFor();await assertFits("compartir");await p.locator("#pwa-share-close").click();await p.locator("#demo").click();await p.locator("#workspace").waitFor({state:"visible"});await assertFits("workspace");
  for(const id of ["p0","p1","p2","p3","p4","p5","p6","p7","p8","p9"])await go(id);
  await go("p2");await p.locator("#new-product").click();
  const form=p.locator("#product-form");await form.locator('[name="codigo"]').fill("000123");await form.locator('[name="nombre"]').fill("Producto prueba");await form.locator('[name="cantidad"]').fill("5");await form.locator('[name="precioCosto"]').fill("100");await form.locator('[name="porcentajeGanancia"]').fill("0");await form.locator('button.primary').click();await p.locator("#product").waitFor({state:"hidden"});
  await go("p4");await p.locator("#open [name=name]").fill("Cajero A");await p.locator("#open [name=cash]").fill("500");await p.locator("#open button").click();await p.locator("#close").waitFor({state:"visible"});
  await go("p1");assert.equal(await p.locator("#pos-list [data-action=pick]").count(),0);await p.locator("#search").fill("PRODUCTO");assert.equal(await p.locator("#pos-list [data-action=pick]").count(),1);await p.locator("#pos-list [data-action=pick]").click();assert.equal(await p.locator("#search").inputValue(),"");assert.equal(await p.locator("#pos-list [data-action=pick]").count(),0);await p.locator("#search").fill("000123");await p.locator("#scan-form button").first().click();await p.locator("#received").fill("300");await p.locator("#sell").click();await p.waitForFunction(()=>document.getElementById("cart").textContent.includes("Carrito vacío"));
  await go("p2");assert.match(await p.locator("#inventory").innerText(),/Stock 3/);await p.locator(".filter-options summary").click();await p.locator("#inventory-sort").selectOption("stock");await p.locator("#inventory-direction").click();assert.equal(await p.locator("#inventory-direction").getAttribute("data-direction"),"desc");await assertFits();
  await go("p4");assert.match(await p.locator("#shift").innerText(),/Transferencia/);assert.match(await p.locator("#shift").innerText(),/Tarjeta/);await p.locator("#close [name=counted]").fill("700");await p.locator("#close button").click();await p.locator("#pwa-dialog-accept").click();await p.locator("#open").waitFor({state:"visible"});
  await go("p5");await p.locator(".history-group").filter({has:p.locator("#sales")}).locator("summary").first().click();await p.locator("#sales .history-item summary").first().click();assert.match(await p.locator("#sales").innerText(),/Producto prueba/);await p.locator("#sales-method").selectOption("tarjeta");assert.match(await p.locator("#sales").innerText(),/Sin ventas/);await p.locator("#sales-method").selectOption("");await p.locator(".history-group").filter({has:p.locator("#shifts")}).locator("summary").first().click();await p.locator("#shifts .history-item summary").first().click();assert.match(await p.locator("#shifts").innerText(),/Diferencia/);await p.locator(".history-group").filter({has:p.locator("#moves")}).locator("summary").first().click();assert.match(await p.locator("#moves").innerText(),/Venta/);await p.locator(".history-group").filter({has:p.locator("#audit-list")}).locator("summary").first().click();assert.match(await p.locator("#audit-list").innerText(),/Venta/);const entry=p.locator(".audit-entry").filter({has:p.locator(".audit-heading",{hasText:/^Venta$/})}).first();await entry.locator("summary").first().click();assert.match(await entry.innerText(),/Producto prueba/);assert.equal(await entry.locator(".audit-technical").evaluate(e=>e.open),false);await assertFits();
  await go("p9");assert.match(await p.locator("#report-products").innerText(),/2 unidades/);
  // Stress the UI using a real 120-item demo import, never the live database.
  await go("p2");await p.locator("#inventory-import-open").click();await p.locator("#inventory-import-text").fill(JSON.stringify({formato:"laesquinita-inventario-v1",productos:Array.from({length:120},(_,i)=>({nombre:"Carga "+String(i+1).padStart(3,"0"),cantidad:1,codigo:"C"+String(i+1).padStart(3,"0"),precioCosto:100,porcentajeGanancia:30,stockMinimo:3}))}));await p.locator("#inventory-import-preview").click();await p.locator("#inventory-import-confirm").click();await p.locator("#pwa-dialog-accept").click();await p.locator("#inventory-import-dialog").waitFor({state:"hidden"});
  const limit=viewport.width<=800?5:10;
  const bounded=async id=>{const result=await p.locator("#"+id).evaluate(el=>({count:el.children.length,height:el.getBoundingClientRect().height}));assert.ok(result.count<=limit,"Too many visible rows "+id);assert.ok(result.height<=521,"Unbounded list "+id);};
  await p.locator("#inventory-search").fill("Carga");await bounded("inventory");assert.match(await p.locator("#inventory-count").innerText(),/120 de 121/);await p.locator("#pager-inventory [data-step='1']").click();assert.match(await p.locator("#pager-inventory").innerText(),/Página 2/);
  await go("p0");await bounded("low");
  await go("p1");await p.locator("#search").fill("Carga");await bounded("pos-list");await p.locator("#search").fill("");
  await go("p5");const movesGroup=p.locator(".history-group").filter({has:p.locator("#moves")});if(!await movesGroup.evaluate(e=>e.open))await movesGroup.locator("summary").first().click();await bounded("moves");
  await go("p3");await p.locator("#category-search").fill("Vinos");await p.locator("#categories [data-action=category-archive]").click();await p.locator("#pwa-dialog-accept").click();await p.locator("#categories [data-action=category-archive]").waitFor({state:"hidden"});await p.locator("#category-status").selectOption("archived");await p.locator("#categories [data-action=category-archive]").click();await p.locator("#pwa-dialog-accept").click();await p.locator("#categories [data-action=category-archive]").waitFor({state:"hidden"});await p.locator("#category-status").selectOption("active");
  await go("p2");await p.locator("#inventory-search").fill("Producto prueba");
  await assertFits("large catalog");
  // Respaldo real del entorno ficticio: nunca acceder a datos comerciales.
  await go("p6");
  const download=p.waitForEvent("download");await p.locator("#export").click();
  const file=await download,stream=await file.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(Buffer.from(chunk));const raw=Buffer.concat(chunks),backup=JSON.parse(raw.toString("utf8"));
  assert.equal(backup.mode,"demo");assert.equal(backup.version,2);assert.equal(Object.keys(backup.data.productos).length,121);
  const upload=async content=>p.locator("#import-file").setInputFiles({name:"respaldo.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(content))});
  await upload({...backup,mode:"live"});await p.locator("#restore").click();
  await p.getByText("Respaldo de otro entorno o comercio.",{exact:true}).waitFor();
  await upload(backup);await p.locator("#restore").click();await p.locator("#pwa-dialog-cancel").click();
  await upload(backup);await p.locator("#restore").click();await p.locator("#pwa-dialog-input").fill("RESTAURAR");await p.locator("#pwa-dialog-accept").click();
  await p.getByText("Respaldo restaurado.",{exact:true}).waitFor();
  await go("p2");await p.locator("#inventory-search").fill("Producto prueba");assert.match(await p.locator("#inventory").innerText(),/Stock 3/);

  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);await p.reload();await p.locator("#demo").click();await p.locator("#workspace").waitFor({state:"visible"});await go("p2");await p.locator("#inventory-search").fill("Producto prueba");assert.match(await p.locator("#inventory").innerText(),/Stock 3/);
  // Open the exact shareable demo URL from a cold page with no network.
  await p.goto(base+"?demo=bazar");
  await p.getByRole("heading",{name:"Bazar del Centro",exact:true}).waitFor();
  await assertFits("bazar");
  const amount=async id=>(await p.locator(id).innerText()).replace(/[\s.$]/g,"");
  assert.match(await amount("#shift-detail"),/13000,00/);
  assert.match(await amount("#metrics"),/9000,00/);
  await p.locator("#main-cta").click();
  const cup=p.locator("#quick-items button").filter({hasText:"Taza de cerámica"});
  await cup.click();await p.locator("#received").fill("5000");
  assert.match(await amount("#change"),/Vuelto:500,00/);
  await p.locator("#switch-store").click();await p.locator("#pwa-dialog-cancel").click();
  assert.match(await p.locator("#cart").innerText(),/cerámica/);
  await p.locator("#sell").click();await p.locator("#sale-feedback").filter({hasText:/registrada/}).waitFor();
  await go("p2");await p.locator("#inventory-search").fill("cerámica");
  assert.match(await p.locator("#inventory").innerText(),/Stock 14/);
  await go("p4");assert.match(await amount("#shift"),/17500,00/);
  await p.locator("#close [name=counted]").fill("17500");await p.locator("#close button").click();
  await p.locator("#pwa-dialog-accept").click();await p.locator("#handover-cash").click();
  assert.equal(await p.locator("#open [name=cash]").inputValue(),"17500.00");
  await p.locator("#open [name=name]").fill("Camila");await p.locator("#open button").click();
  await p.locator("#close").waitFor({state:"visible"});
  await p.locator("#switch-store").click();await p.locator("#create-store").waitFor();
  await assertFits("directorio");
  await p.locator("#create-store [name=name]").fill("Librería de prueba");await p.locator("#store-kind").selectOption("Librería");
  await p.locator("#create-store button").click();await p.getByRole("heading",{name:"Librería de prueba"}).waitFor();
  assert.match(await p.locator("#shift-state").innerText(),/cerrada/);
  await go("p2");assert.match(await p.locator("#inventory-count").innerText(),/^0 de 0/);
  assert.equal(await p.locator("#inventory-search").inputValue(),"");
  await go("p3");assert.match(await p.locator("#categories").innerText(),/Papelería/);
  await go("p5");assert.equal(await p.locator("#sales-count").textContent(),"0");
  await go("p6");await upload(backup);await p.locator("#restore").click();
  await p.getByText("Respaldo de otro entorno o comercio.",{exact:true}).waitFor();
  await p.locator("#switch-store").click();await p.locator('[data-store="bazar"]').click();
  await p.locator("#shift-state").filter({hasText:/Camila/}).waitFor();
  await go("p4");assert.match(await amount("#shift"),/17500,00/);
  await go("p0");await p.locator("#reset-sample").click();await p.locator("#pwa-dialog-accept").click();
  await p.locator("#shift-state").filter({hasText:/Sofía/}).waitFor();
  assert.match(await amount("#metrics"),/9000,00/);
  await p.locator("#switch-store").click();await p.locator("#stores button").filter({hasText:"Librería de prueba"}).waitFor();
  await p.locator('[data-store="laesquinita"]').click();
  await go("p2");assert.match(await p.locator("#inventory-count").innerText(),/^121 de 121/);
  await p.locator("#logout").click();await p.locator("#bazar").waitFor();
  await p.locator("#bazar").click();await p.locator("#workspace").waitFor();
  assert.match(await p.locator("#business-name").innerText(),/Bazar del Centro/);
  console.log("Ágora: venta, cambio de turno, tres comercios aislados y reinicio offline OK",viewport);
  assert.deepEqual(errors,[]);await context.close();console.log("Navegador OK:",viewport);
 }
}finally{await browser?.close();server.kill();}
