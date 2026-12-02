import {chromium} from "playwright";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
const server=spawn("python3",["-m","http.server","8765","--bind","127.0.0.1"],{stdio:"ignore"});
const base="http://127.0.0.1:8765/";
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch();
 for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
  const context=await browser.newContext({viewport,acceptDownloads:true});
  // No real business data or accounts. Block all remote requests.
  await context.route("**/*",route=>route.request().url().startsWith(base)?route.continue():route.abort());
  const p=await context.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.on("dialog",d=>d.accept());
  await p.goto(base);await p.locator("#demo").click();await p.locator("#workspace").waitFor({state:"visible"});
  await p.locator('[data-view="p2"]').click();await p.locator("#new-product").click();
  const form=p.locator("#product-form");await form.locator('[name="codigo"]').fill("000123");await form.locator('[name="nombre"]').fill("Producto prueba");await form.locator('[name="cantidad"]').fill("5");await form.locator('[name="precioCosto"]').fill("100");await form.locator('[name="porcentajeGanancia"]').fill("0");await form.locator('button.primary').click();await p.locator("#product").waitFor({state:"hidden"});
  await p.locator('[data-view="p4"]').click();await p.locator("#open [name=cash]").fill("500");await p.locator("#open button").click();await p.locator("#close").waitFor({state:"visible"});
  await p.locator('[data-view="p1"]').click();await p.locator("#search").fill("000123");await p.locator("#scan-form button").first().click();await p.locator("#cart [data-action=add]").click();await p.locator("#received").fill("300");await p.locator("#sell").click();await p.waitForFunction(()=>document.getElementById("cart").textContent.includes("Carrito vacío"));
  await p.locator('[data-view="p2"]').click();assert.match(await p.locator("#inventory").innerText(),/Stock 3/);
  await p.locator('[data-view="p4"]').click();await p.locator("#close [name=counted]").fill("700");await p.locator("#close button").click();await p.locator("#open").waitFor({state:"visible"});
  await p.locator('[data-view="p5"]').click();assert.match(await p.locator("#sales").innerText(),/Producto prueba/);assert.match(await p.locator("#shifts").innerText(),/Diferencia/);
  await p.locator('[data-view="p9"]').click();assert.match(await p.locator("#report-products").innerText(),/2 unidades/);
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);await p.reload();await p.locator("#demo").click();await p.locator("#workspace").waitFor({state:"visible"});await p.locator('[data-view="p2"]').click();assert.match(await p.locator("#inventory").innerText(),/Stock 3/);
  assert.deepEqual(errors,[]);await context.close();console.log("Navegador OK:",viewport);
 }
}finally{await browser?.close();server.kill();}
