import {LEGACY, validCloudId,localDirectory,localStore,business,rubros,memberPatch,registration} from "./businesses.js";
const $=id=>document.getElementById(id);
const element=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};

export function cloudAccess(api,db) {
  const read=async path=>(await api.get(api.ref(db,path))).val();
  const write=patch=>api.update(api.ref(db),patch);
  const listen=(path,fn,fail)=>api.onValue(api.ref(db,path),s=>fn(s.val()),fail);
  return {read,write,listen};
}

async function cloudDirectory(cloud,uid) {
  // No list or query on /negocios. The per-user index contains IDs only, never privileges.
  let index={},warning="";
  try{index=await cloud.read("misNegocios/"+uid)||{};}
  catch{
    warning="No se pudo leer el índice de comercios. Revisá la conexión y las reglas de Ágora en Firebase. Podés usar la demostración.";
  }
  const entries=await Promise.all([LEGACY,...Object.keys(index).filter(id=>validCloudId(id)&&id!==LEGACY)].map(async id=>{
    try {
      const base="negocios/"+id+"/";
      const member=await cloud.read(base+"miembros/"+uid);
      if(!member?.activo)return null;
      const config=await cloud.read(base+"operacion/config");
      const holder=id!==LEGACY && await cloud.read(base+"titular")===uid;
      return {id,name:config?.name||(id===LEGACY?"La Esquinita":"Sin nombre"),
        kind:config?.rubro||"Comercio",role:holder?"Titular":member.rol==="administrador"?"Administrador":"Operador"};
    } catch {
      if(id!==LEGACY&&!warning)warning="Un comercio no está disponible. Actualizá la lista para revisar tus accesos.";
      return null;
    }
  }));
  return {entries:entries.filter(Boolean),warning,canCreate:!!index&&!warning};
}

export function setupDirectory({enter,openSample,setSaving}) {
  const kind=$("store-kind"), form=$("create-store"), feedback=$("directory-status");
  for(const label of Object.keys(rubros))kind.add(new Option(label,label));
  let session=null;
  const hint=()=>{$("store-hint").textContent="Categorías iniciales para editar a tu gusto. "+rubros[kind.value].join(" · ");};
  kind.onchange=hint;
  $("copy-uid").onclick=async()=>{
    const s=session;
    try{await navigator.clipboard.writeText(s.uid);if(s===session)feedback.textContent="ID copiado.";}
    catch{if(s===session)feedback.textContent="Seleccioná tu ID para copiarlo manualmente.";}
  };
  $("directory-demo").onclick=openSample;
  $("back-store").onclick=()=>{if(session?.previous)enter(session.previous);};
  $("reload-stores").onclick=()=>{if(session)show(session);};
  function reset(){
    session=null;
    $("directory").hidden=true;
    $("stores").replaceChildren();
    $("account-label").textContent=$("account-uid").textContent=feedback.textContent="";
    $("account-tools").querySelector("details").open=false;
    form.reset();form.querySelector("button").disabled=false;
  }
  async function show(options) {
    session={...options};
    const s=session,{cloud,uid,email,previous}=s;
    $("login").hidden=true;
    $("logout").hidden=false;
    $("directory").hidden=false;
    $("back-store").hidden=!previous;
    $("directory-demo").hidden=$("account-tools").hidden=!cloud;
    $("account-label").textContent=email||"";
    $("account-uid").textContent=uid||"";
    $("directory-info").textContent=cloud?"Elegí el comercio en el que vas a trabajar.":"Demostración local. Cada comercio guarda su propio inventario, ventas y caja en este navegador. Usá datos de prueba.";
    $("stores").replaceChildren();
    feedback.textContent="Buscando comercios…";
    form.hidden=true;
    hint();
    $("stores-heading").focus(); window.scrollTo(0,0);
    try {
      const result=cloud?await cloudDirectory(cloud,uid):{entries:await localDirectory(),canCreate:true};
      if(session!==s)return;
      form.hidden=!result.canCreate;
      feedback.textContent=result.warning||s.message||"";
      if(!result.entries.length)$("stores").append(element("p","Todavía no tenés comercios. Creá el primero o pedí acceso al titular."));
      for(const entry of result.entries) {
        const item=element("button",""), info=element("span","");
        info.append(element("strong",entry.name),element("small",[entry.kind,entry.role,entry.id===previous?"Actual":""].filter(Boolean).join(" · ")));
        item.append(info,element("span","→"));item.dataset.store=entry.id;
        item.onclick=()=>{if(s===session)enter(entry.id);};
        $("stores").append(item);
      }
    } catch(err){if(session===s)feedback.textContent="No se pudo abrir la lista. "+err.message;}
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const s=session,button=form.querySelector("button");
    if(!s||button.disabled||form.hidden)return;
    try {
      const store=business(form.elements.name.value,kind.value);
      const id=(s.cloud?"ag-":"local-")+crypto.randomUUID();
      setSaving(true);button.disabled=true;
      feedback.textContent="Creando comercio…";
      if(s.cloud)await s.cloud.write(registration(id,s.user,store));
      else await localStore(id,null,store);
      if(session===s){setSaving(false);enter(id);}
    } catch(err){
      if(session===s)feedback.textContent="No se confirmó el alta. "+(err.code||err.message);
    } finally{
      if(session===s){button.disabled=false;setSaving(false);}
    }
  };
  return {show,reset};
}

export function watchTeam(cloud,id,user,{current,canEdit,setSaving}) {
  const form=$("member-form"),list=$("team-list"),feedback=$("team-status");
  let roster={};
  $("team").hidden=false;
  const change=async(uid,alias,role)=>{
    if(!current())return;
    if(!canEdit()){feedback.textContent="Esperá la conexión y la sincronización de las ventas.";return;}
    if(uid===user.uid){feedback.textContent="El acceso del titular es permanente.";return;}
    let saving=false;
    try{
      const patch=memberPatch(id,uid,alias,role);
      const question=role?"¿Dar acceso de "+role+" a "+alias+"?":"¿Quitar el acceso de "+alias+"?";
      if(!await window.PWADialogs.confirm(question+"\nCuenta "+uid+"\nComercio "+$("business-name").textContent))return;
      if(!current()||!canEdit())return;
      setSaving(true);saving=true;
      feedback.textContent="Guardando…";
      await cloud.write(patch);
      if(!current())return;
      form.reset();$("team-editor").open=false;
      feedback.textContent=role?"Acceso guardado. La persona ya puede actualizar su lista.":"Acceso retirado.";
    }catch(err){if(current())feedback.textContent="No se pudo cambiar el acceso. "+(err.code||err.message);}
    finally{if(saving&&current())setSaving(false);}
  };
  form.onsubmit=e=>{
    e.preventDefault();const {uid,alias,role}=form.elements;
    void change(uid.value.trim(),alias.value.trim(),role.value);
  };
  const cancel=cloud.listen("negocios/"+id+"/miembros",members=>{
    if(!current())return;
    roster=members||{}; list.replaceChildren();
    for(const [uid,member] of Object.entries(roster)){
      const line=element("div",""),info=element("div","");
      line.className="line";
      info.append(element("strong",member.alias+" · "+(uid===user.uid?"Titular":member.rol)),element("small",uid));
      line.append(info);
      if(uid!==user.uid){
        const edit=element("button","Editar"),remove=element("button","Quitar");
        edit.onclick=()=>{
          $("team-editor").open=true;
          form.elements.uid.value=uid;form.elements.alias.value=member.alias;
          form.elements.role.value=member.rol;form.elements.role.focus();
        };
        remove.onclick=()=>{
          if(!canEdit(uid)){feedback.textContent="Verificá la conexión y pedile que cierre su turno antes de quitar el acceso.";return;}
          void change(uid,member.alias,null);
        };
        line.append(edit,remove);
      }
      list.append(line);
    }
  },()=>{if(current()){list.replaceChildren();feedback.textContent="No se pudo consultar el equipo."; }});
  return ()=>{cancel();list.replaceChildren();form.onsubmit=null;form.reset();feedback.textContent="";$("team-editor").open=false;$("team").hidden=true;};
}
