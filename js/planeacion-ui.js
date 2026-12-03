'use strict';
function validLibraryUrl(value){
 try{const url=new URL(value);return url.origin==='https://script.google.com'&&/^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(url.pathname)&&!url.search&&!url.hash;}
 catch{return false;}
}

// On-demand requests only. A readable receipt is mandatory for success.
function createPublicLibrary({url,fetcher=fetch,timeoutMs=15000,
 pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),uuid=()=>crypto.randomUUID()}={}){
 if(!validLibraryUrl(url))throw Error('La biblioteca todavía no está configurada.');
 async function request(payload){
  let lastError;
  for(let attempt=0;attempt<3;attempt++){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
   try{
    const response=await fetcher(url,{method:'POST',body:JSON.stringify(payload),
     headers:{'Content-Type':'text/plain;charset=UTF-8'},credentials:'omit',mode:'cors',redirect:'follow',signal:controller.signal});
    if(!response.ok)throw Error('La biblioteca no respondió correctamente.');
    const data=await response.json();
    if(data?.ok===true)return data;
    const error=new Error(data?.error?.message||'La biblioteca no confirmó la operación.');
    error.retryable=data?.error?.retryable===true;throw error;
   }catch(error){
    lastError=error;
    if(error.retryable===false||attempt===2)throw error;
   }finally{clearTimeout(timer);}
   await pause(500*2**attempt+Math.random()*250);
  }
  throw lastError;
 }
 return {
  save:({name,content,requestId=uuid()})=>request({action:'save',name,content,requestId}),
  list:cursor=>request({action:'list',...(cursor?{cursor}:{})}),
  read:id=>request({action:'read',id}),
  newRequestId:uuid
 };
}


function crearPlaneacion(DB,{refrescar,abrir,mostrarPropuesta,contenidoInformeCambios,datosInformeCambios}){

 const E=GestorEngine, baseCommit="d93947a86c2bbbebc25d6ee7dc58d115c00118a1", key="gestor-prototipo-2027-v1";
 const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const h=(s)=>esc(s), days=["L","M","X","J","V","S","D"], dayNames={L:"Lunes",M:"Martes",X:"Miércoles",J:"Jueves",V:"Viernes",S:"Sábado",D:"Domingo"}, kindNames={T:"Teórica",M:"Magistral",L:"Laboratorio",W:"Taller",P:"Práctica"};
 const defaultEndpoint="https://script.google.com/macros/s/AKfycbyyHRzc8cvhqTUO8OBhO1_31BK8xjxBe7oRauzZ07r8Cd0z-jGLJYBQk7-SC9sMW4Rt/exec";
 const initial=()=>({format:"gestor-prototipo-1",baseCommit,demand:{mecanica:0,mecatronica:0},changes:{},extras:{},panels:["coverage","capacity","professor","diagnosis"],panelWidth:2,usarEstimaciones:false,notes:"",endpoint:defaultEndpoint});
 let state=initial(), storageWarning="";
 try{const raw=localStorage.getItem(key);if(raw)state=decode(raw);}catch(e){storageWarning="No se pudo recuperar el escenario local: "+e.message;}
 let page="courses", result=null, compare=null, suggested=null, working=false, chosenGroup="", selectedTeacher="", selectedCareer="all", search="", dept="", courseOpen="", teacherSearch="", teacherDept="", reportFilter="", catalogue=[], cursor=null, error="", msg=storageWarning;
 let model=E.model(DB,state.changes), baseline=E.model(DB,{}), auditCache=null;
 let consultaModo="original", consultaCarrera="mecatronica";
 const nav=[["legacy","Vistas anteriores"],["courses","Asignaturas y grupos"],["professors","Profesores"],["students","Primer semestre"],["report","Diagnóstico y propuestas"],["dashboard","Espacio personal"],["library","Biblioteca"]];
 const panels={coverage:"Cobertura de primer semestre",capacity:"Ocupación compartida",professor:"Carga docente",diagnosis:"Diagnóstico de cruces",courses:"Asignaturas por carrera",changes:"Cambios del escenario"};
 function decode(raw){
  const s=JSON.parse(raw), clean=initial();
  if(s.format!==clean.format||s.baseCommit!==baseCommit)throw Error("Formato o versión de oferta incompatible");
  for(const c of Object.keys(clean.demand)){const n=s.demand?.[c];if(!Number.isSafeInteger(n)||n<0)throw Error("Demanda inválida");clean.demand[c]=n;}
  const original=E.model(DB);
  for(const [k,p] of Object.entries(s.changes||{})){if(!original.groups[k])throw Error("Grupo desconocido "+k);if(typeof p!=="object"||!p)throw Error("Cambio inválido");
   const v={};if(p.capacity!==undefined){if(!Number.isInteger(p.capacity)||p.capacity<0||p.capacity>100000)throw Error("Capacidad inválida");v.capacity=p.capacity;}
   if(p.slots!==undefined){if(!Array.isArray(p.slots)||p.slots.length!==original.groups[k].slots.length||!p.slots.every(E.validSlot)||p.slots.some((a,i)=>p.slots.slice(i+1).some(b=>E.overlaps(a,b))))throw Error("Horario inválido");v.slots=p.slots.map(x=>({day:x.day,start:x.start,end:x.end,room:typeof x.room==="string"?x.room:null}));}
   if(p.department!==undefined)v.department=String(p.department).slice(0,160);clean.changes[k]=v;
  }
  const known=new Set(E.professorList(original,{},null).map(p=>p.id));for(const [id,items] of Object.entries(s.extras||{})){if(!known.has(id)||!Array.isArray(items)||items.length>1000)throw Error("Profesor o actividades inválidas");clean.extras[id]=items.map(x=>{if(!["unavailable","research","meeting","other","available"].includes(x.type)||typeof x.name!=="string"||!Array.isArray(x.slots)||!x.slots.length||!x.slots.every(E.validSlot))throw Error("Actividad docente inválida");return {name:x.name.slice(0,150),type:x.type,slots:x.slots.map(z=>({day:z.day,start:z.start,end:z.end}))};});}
  clean.panels=Array.isArray(s.panels)?[...new Set(s.panels.filter(x=>["coverage","capacity","professor","diagnosis","courses","changes"].includes(x)))]:clean.panels;
  clean.usarEstimaciones=s.usarEstimaciones===true;clean.panelWidth=Number(s.panelWidth)===1?1:2;clean.notes=String(s.notes||"").slice(0,10000);clean.endpoint=validLibraryUrl(s.endpoint)?s.endpoint:defaultEndpoint;return clean;
 }
 function persist(){try{localStorage.setItem(key,JSON.stringify(state));}catch(e){msg="No se pudo guardar localmente: "+e.message;}}
 function invalidate(){model=E.model(DB,state.changes);result=null;compare=null;suggested=null;auditCache=null;persist();}
 function notify(s){msg=s;error="";render();}
 function fail(e){error=e?.message||String(e);render();}
 const num=n=>Number(n||0).toLocaleString("es-CO");
 const titleCase=s=>s==="mecanica"?"Mecánica":"Mecatrónica";
 const slotText=s=>`${dayNames[s.day]||s.day} ${s.start}–${s.end}${s.room?" · "+s.room:""}`;
 const groupLabel=g=>`${g.course} · ${kindNames[g.kind]||g.kind} ${g.id}`;
 const getAudit=()=>auditCache??=E.audit(model,state.extras);
 function table(headers,rows,numeric=[]){
  if(!rows.length)return '<p class="hint plan-empty">Sin registros</p>';
  const cls=i=>numeric.includes(i)?' class="num"':'';
  return `<div class="table-wrap" role="region" aria-label="${h(headers.join(", "))}" tabindex="0"><table><thead><tr>${headers.map((x,i)=>`<th scope="col"${cls(i)}>${h(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((x,i)=>`<td${cls(i)}>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
 }
 const btn=(label,action,value="",cls="")=>`<button type="button" class="btn ${cls}" data-plan-act="${action}" data-value="${h(value)}">${h(label)}</button>`;
 const stat=(label,value,sub="",tone="")=>`<div class="metric ${tone}"><span>${h(label)}</span><strong class="num">${h(value)}</strong>${sub?`<small>${h(sub)}</small>`:""}</div>`;
 const select=(id,opts,selected)=>`<select id="${id}">${opts.map(([v,t])=>`<option value="${h(v)}" ${String(v)===String(selected)?"selected":""}>${h(t)}</option>`).join("")}</select>`;
 const field=(label,control)=>`<label class="field"><span>${h(label)}</span>${control}</label>`;
 const note=t=>`<p class="muted">${h(t)}</p>`;
 const capacityLabel=g=>g.capacitySource;
 function render(){ refrescar(); }
 function vista(id){
  page=id;
  const funciones={docentes:renderProfessors,primer:renderStudents,propuestas:renderReport,espacio:renderDashboard,biblioteca:renderLibrary};
  return '<div class="planeacion" id="planeacion-'+id+'">'+(error?'<p role="alert">'+h(error)+'</p>':msg?'<p role="status">'+h(msg)+'</p>':'')+funciones[id]()+'</div>';
 }
 function schedule(entries){
  const start=6,end=22,dur=(end-start)*60;
  return `<div class="schedule-wrap"><div class="schedule"><div class="timecol"><strong>Hora</strong><div class="daybody">${Array.from({length:end-start},(_,i)=>`<span style="top:${i/(end-start)*100}%">${String(start+i).padStart(2,"0")}:00</span>`).join("")}</div></div>${days.map(d=>`<div class="daycol"><strong>${dayNames[d]}</strong><div class="daybody">${entries.filter(x=>x.slot.day===d).map(x=>{const top=Math.max(0,(E.minutes(x.slot.start)-start*60)/dur*100),height=Math.max(1,(E.minutes(x.slot.end)-E.minutes(x.slot.start))/dur*100);return `<div class="block ${h(x.type)}" style="top:${top}%;height:${Math.min(100-top,height)}%" title="${h(x.label+" · "+slotText(x.slot))}">${h(x.label)}<small>${h(x.slot.start+"–"+x.slot.end)}</small></div>`}).join("")}</div></div>`).join("")}</div></div><div class="legend"><span class="legend-class">Docencia</span><span class="legend-unavailable">Indisponibilidad</span><span class="legend-other">Investigación / otras</span><span class="legend-available">Disponibilidad declarada</span></div>`;
 }
 function renderProfessors(){
  const ps=E.professorList(model,state.extras,result);
  const departmentOf=g=>g.department||"Sin confirmar";
  const departments=[...new Set(Object.values(model.groups).map(departmentOf))].sort((a,b)=>a.localeCompare(b,"es"));
  const scoped=Object.values(model.groups).filter(g=>!teacherDept||departmentOf(g)===teacherDept);
  const filtered=ps.filter(p=>(!teacherDept||p.groups.some(g=>departmentOf(g)===teacherDept))&&E.norm(p.name).includes(E.norm(teacherSearch)));
  if(!filtered.some(p=>p.id===selectedTeacher))selectedTeacher=filtered[0]?.id||"";
  const p=filtered.find(x=>x.id===selectedTeacher);
  const types={unavailable:"No disponible",research:"Investigación",meeting:"Reunión",other:"Otra actividad",available:"Disponible"};
  return `<header class="page-title"><div><h1>Profesores</h1><p>El departamento filtra por los grupos que dicta cada profesor. La ficha conserva su carga docente completa de la oferta.</p></div></header><div class="toolbar">${field("Departamento responsable de los grupos",select("teacher-department",[["","Todos"],...departments.map(d=>[d,d])],teacherDept))}${field("Buscar profesor",`<input id="teacher-search" value="${h(teacherSearch)}" placeholder="Nombre">`)}${btn("Buscar","teacher-filter")}${field("Profesor",select("teacher",filtered.map(x=>[x.id,x.name]),selectedTeacher))}</div><div class="metrics">${stat("Profesores en la lista",filtered.length)}${stat("Grupos sin profesor",scoped.filter(g=>!g.professors.length).length)}${stat("Con datos complementarios",filtered.filter(p=>p.extras.length).length)}</div>${p?`<article class="panel"><h3>${h(p.name)}</h3><div class="metrics">${stat("Horas de docencia/semana",p.hours.toFixed(1))}${stat("Grupos",p.groups.length)}${stat("Cupos bajo responsabilidad",p.capacity,"No son estudiantes inscritos")}${stat("Inscripciones simuladas",p.assigned,"Por grupo; no personas únicas")}${stat("Inscritos conocidos",p.knownEnrolled,`${p.unknownGroups} grupos sin dato`)}</div>${schedule([...p.groups.flatMap(g=>g.slots.map(slot=>({slot,type:"class",label:groupLabel(g)}))),...p.extras.flatMap(x=>x.slots.map(slot=>({slot,type:x.type,label:x.name})) )])}${note("Los espacios vacíos no se interpretan como disponibilidad. Las coincidencias de bloques se detallan en diagnóstico.")}<h3>Actividades y disponibilidad</h3><div class="toolbar">${field("Tipo",select("extra-type",Object.entries(types),"unavailable"))}${field("Descripción",`<input id="extra-name" maxlength="150" placeholder="Actividad">`)}${field("Día",select("extra-day",days.map(d=>[d,dayNames[d]]),"L"))}${field("Inicio",`<input id="extra-start" type="time" value="08:00">`)}${field("Fin",`<input id="extra-end" type="time" value="10:00">`)}${btn("Añadir","extra-add")}</div>${table(["Actividad","Tipo","Horario",""],p.extras.map((x,i)=>[h(x.name),h(types[x.type]),x.slots.map(s=>h(slotText(s))).join("<br>"),btn("Retirar","extra-remove",i)]))}<div class="toolbar">${btn("Exportar actividades","export-extras")}<label class="file-label">Cargar JSON de actividades<input id="import-extras" type="file" accept=".json,application/json"></label></div><h3>Asignaciones docentes</h3>${table(["Asignatura y grupo","Horario","Cupos","Inscritos conocidos","Asignaciones simuladas"],p.groups.map(g=>[materia(g.code,groupLabel(g)),g.slots.map(s=>h(slotText(s))).join("<br>"),num(g.capacity),g.enrolled===null?"Sin dato":num(g.enrolled),num(result?.used?.[g.key])]))}</article>`:note("Seleccione un profesor.")}`;
 }
 function coverage(){
  const total=Object.values(state.demand).reduce((a,b)=>a+BigInt(b),0n);
  const faltan=result?total-BigInt(result.total):null;
  const asignados=result?.total;
  const estadoCota=!result?"":result.upperBound===0&&total>0n?"Oferta insuficiente para un horario completo":result.certified?"Máximo comprobado":"Máximo aún sin comprobar";
  const pendiente=n=>n>0?`<span class="tag heat">${num(n)}</span>`:num(n);
  return `<div class="metrics">${stat("Demanda",total.toLocaleString("es-CO"))}${stat("Con horario completo",asignados??"—","",asignados>0?"ok":"")}${stat("Sin horario",faltan?.toLocaleString("es-CO")??"—","",faltan>0n?"heat":"")}${stat("Cota superior",result?.upperBound??"—",estadoCota)}</div>${table(["Carrera","Demanda","Asignados","Pendientes"],Object.entries(state.demand).map(([c,n])=>[h(titleCase(c)),num(n),result?num(result.assigned[c]):"—",result?pendiente(n-result.assigned[c]):"—"]),[1,2,3])}`;
 }
 const orderText=(a,b)=>String(a??"").localeCompare(String(b??""),"es",{numeric:true,sensitivity:"base"});
 const orderGroup=(a,b)=>orderText(a.course,b.course)||orderText(kindNames[a.kind]||a.kind,kindNames[b.kind]||b.kind)||orderText(a.id,b.id)||orderText(a.key,b.key);
 function planSections(){
  let nextStudent=1;
  return Object.entries(model.careers).map(([career,{name}])=>{
   const rows=result.allocations.filter(a=>a.career===career).map((a,i)=>{
    const row={...a,label:"Horario "+(i+1),first:nextStudent,groups:a.keys.map(k=>model.groups[k]).sort(orderGroup)};
    nextStudent+=a.count;
    return row;
   });
   return {career,name,rows};
  }).filter(section=>section.rows.length);
 }
 function renderPlan(){
  const sections=planSections();
  if(!sections.length)return note("No hay horarios completos en este resultado.");
  const minimal=result.physicalCount===result.physicalLowerBound;
  return `<article class="panel"><div class="section-head"><h3>Plan para cargar horarios</h3></div>
   <div class="plan-meta"><span class="tag">${num(result.physicalCount)} grupos físicos</span>
   <span class="tag">${num(result.allocations.length)} horarios distintos</span></div>
   ${note(minimal?"Mínimo de grupos físicos comprobado para esta cobertura.":"Menor cantidad de grupos encontrada. Mínimo teórico por capacidad: "+result.physicalLowerBound+".")}
   <div class="toolbar">${btn("Descargar plan agrupado CSV","csv-grouped","","primary")}${btn("Descargar detalle por estudiante CSV","csv")}</div>
   ${sections.map(({career,name,rows})=>`<section class="career-plan"><div class="section-head">
    <h4>${h(name)}</h4><span class="muted">${num(result.assigned[career])} estudiantes · ${rows.length} ${rows.length===1?"horario":"horarios"}</span></div>
    ${rows.map(a=>`<details class="course"><summary><strong>${h(a.label)}</strong><span>${a.count} ${a.count===1?"estudiante":"estudiantes"}</span></summary>
     <div class="details-body">${table(["Asignatura","Actividad","Grupo","Horario"],a.groups.map(g=>
      [materia(g.code,g.course),h(kindNames[g.kind]||g.kind),h(g.id),g.slots.map(s=>h(slotText(s))).join("<br>")]))}
      ${schedule(a.groups.flatMap(g=>g.slots.map(slot=>({slot,type:"class",label:groupLabel(g)}))))}</div></details>`).join("")}</section>`).join("")}</article>`;
 }
 function occupancy(){
  if(!result)return note("Ejecuta el plan para calcular ocupación compartida.");
  const used=Object.values(model.groups).filter(g=>result.used[g.key]).sort(orderGroup);
  const inicial=g=>result.capacityUsed[g.key].initial;
  const fuente=g=>result.capacityUsed[g.key].estimated?' <span class="tag warn">Estimado</span>':"";
  return table(["Grupo","Mecánica","Mecatrónica","Capacidad residual inicial","Restantes"],used.map(g=>[materia(g.code,groupLabel(g)),...["mecanica","mecatronica"].map(c=>num(result.allocations.filter(a=>a.career===c&&a.keys.includes(g.key)).reduce((s,a)=>s+a.count,0))),num(inicial(g))+fuente(g),num(inicial(g)-result.used[g.key])]),[1,2,3,4]);
 }
 const porTipologia=new Map();
 for(const d of DB)for(const c of d.courses){
  if(c.component&&!porTipologia.has(c.code))porTipologia.set(c.code,c.component);
  else if(c.component&&porTipologia.get(c.code)!==c.component)porTipologia.set(c.code,"");
 }
 function materia(codigo,nombre){
  const tipo=porTipologia.get(codigo);
  if(!["B","C","L","N"].includes(tipo))return h(nombre);
  const etiqueta={B:"Fundamentación",C:"Disciplinar",L:"Libre elección",N:"Nivelación"};
  return `<span class="asig-etiqueta" data-tipologia="${tipo}" title="${etiqueta[tipo]}">${h(nombre)}</span>`;
 }
 function shortageDetail(){
  if(!result.pending.length)return "";
  const causeName=(code,kind)=>[model.courses[code]?.name||code,kindNames[kind]].filter(Boolean).join(" · ");
  const limits=[...result.diagnostics].sort((a,b)=>BigInt(a.shortage)>BigInt(b.shortage)?-1:BigInt(a.shortage)<BigInt(b.shortage)?1:0);
  const rows=limits.map(x=>[h(x.careers.map(titleCase).join(" + ")),materia(x.code,model.courses[x.code]?.name||x.code)+` <small class="plan-activity">${h(kindNames[x.kind]||x.kind)}</small>`,
   `<span class="tag ${x.capacity===0?"warn":"heat"}">${h(x.reason)}</span>`,h(num(x.capacity)),h(BigInt(x.demand).toLocaleString("es-CO")),`<strong class="tag heat">${h(BigInt(x.shortage).toLocaleString("es-CO"))}</strong>`,
   btn("Ver grupos","inspect-shortage",x.code)]);
  const reasons=result.pending.map(p=>{
   const detail=p.requirements.map(a=>causeName(a.code,a.kind)).join("; ");
   const text={
    cupos:`Sin cupos utilizables en el resultado para: ${detail}.`,
    cruces:"Quedan cupos por actividad, pero no hay un horario completo sin cruces con los grupos que aún tienen cupo.",
    limite:"La búsqueda se detuvo antes de comprobar si los grupos restantes permiten otro horario.",
    redistribucion:"Quedan grupos que permiten otra combinación. La asignación es factible, pero la búsqueda no certificó la cobertura máxima."
   }[p.reason];
   return `<li><strong>${h(titleCase(p.career))} · ${num(result.demand[p.career]-result.assigned[p.career])} pendientes</strong>. ${h(text)}</li>`;
  }).join("");
  return `<article class="panel"><h3>Por qué faltan horarios</h3>${rows.length?table(
   ["Carrera","Asignatura y actividad","Límite de oferta","Cupos utilizables","Solicitados","Faltante mínimo","Grupos"],rows,[3,4,5]):""}
   ${rows.length?note("Cada fila explica un límite de la oferta. Los faltantes pueden corresponder a los mismos estudiantes y no se suman."):""}
   <ul class="shortage-note">${reasons}</ul></article>`;
 }
 function renderStudents(){
  const demand=state.demand;
  return `<header class="page-title"><div><h1>Horarios para estudiantes de primer semestre</h1><p>Asignación conjunta, sin nivelación ni cruces, sobre un inventario único de cupos.</p></div></header><div class="toolbar">${field("Mecánica",`<input id="demand-m" type="number" min="0" step="1" value="${demand.mecanica}">`)}${field("Mecatrónica",`<input id="demand-t" type="number" min="0" step="1" value="${demand.mecatronica}">`)}${btn(working?"Calculando…":"Generar plan","solve","","primary")}${btn("Cancelar cálculo","cancel")}</div><div class="notice">Los grupos sin cupos confirmados se conservan. En simulación, Cálculo Diferencial y Programación de Computadores tienen 20 cupos por grupo. En las demás asignaturas se conserva el criterio histórico de estimación. Para asignar un grupo, debe tener horario.
   <label class="check"><input type="checkbox" id="plan-estimaciones" ${state.usarEstimaciones?"checked":""}> Simular con horarios de referencia de Bogotá y cupos estimados</label></div><article class="panel">${coverage()}${result&&result.total>0?note(result.certified?"El resultado alcanza la cota superior del modelo.":`Solución factible; máximo no demostrado. Cota superior: ${result.upperBound}. ${result.searchLimited?"Se alcanzó un límite de búsqueda.":""}`):""}</article><article class="panel"><h3>Asignaturas requeridas</h3>${table(["Carrera","Asignaturas del primer semestre"],Object.entries(model.careers).map(([c,x])=>[h(titleCase(c)),`<ul class="plan-subjects">${x.first.map(k=>`<li>${materia(k,model.courses[k].name)}</li>`).join("")}</ul>`]))}</article>${result?`${shortageDetail()}${renderPlan()}<article class="panel"><h3>Ocupación conjunta de grupos</h3>${occupancy()}</article>`:""}`;
 }
 function auditSummary(a=getAudit()){
  return `<div class="metrics">${stat("Pares con cruce curricular",a.counts.curricular,"Alternativas de grupos, no estudiantes")}${stat("Pares con docente coincidente",a.counts.teacher)}${stat("Pares con salón coincidente",a.counts.room)}${stat("Choques con otras actividades",a.counts.unavailable)}</div>`;
 }
 function changesTable(){
  const lines=value=>value.length?value.map(x=>h(slotText(x))).join("<br>"):"Sin horario";
  const value=x=>h(x??"Sin confirmar");
  const rows=[];
  for(const k of Object.keys(state.changes)){
   const a=baseline.groups[k],b=model.groups[k];
   if(!a||!b)continue;
   const changes=[];
   if(a.capacity!==b.capacity)changes.push(["Cupo total",value(a.capacity),value(b.capacity)]);
   if((a.department||"Sin confirmar")!==(b.department||"Sin confirmar"))
    changes.push(["Departamento",value(a.department),value(b.department)]);
   if(JSON.stringify(a.slots)!==JSON.stringify(b.slots))
    changes.push(["Horario",lines(a.slots),lines(b.slots)]);
   changes.forEach(([campo,antes,despues],i)=>rows.push([h(groupLabel(b)),h(campo),antes,despues,
    i===0?btn("Revertir grupo","revert",k):""]));
  }
  return rows.length?table(["Grupo","Cambio","Antes","Después","Acción"],rows):note("No hay cambios de cupo, departamento u horario en la simulación de grupos.");
 }
 function renderReport(){
  const g=model.groups[chosenGroup];
  const opts=reportFilter.trim()?Object.values(model.groups).filter(x=>E.norm(groupLabel(x)+" "+x.code+" "+(x.department||"")).includes(E.norm(reportFilter))).sort(orderGroup):[];
  if(g&&!opts.some(x=>x.key===g.key))opts.unshift(g);
  const editorAbierto=g||reportFilter;
  const audit=g?getAudit():null;
  const pairs=audit?.pairs.filter(p=>p.a===g.key||p.b===g.key)||[];
  return `<header class="page-title"><div><h1>Diagnóstico y propuestas</h1><p>Cambios del escenario respecto a los datos de referencia.</p></div></header>
  <article class="panel"><h3>Informe de cambios</h3>${contenidoInformeCambios()}</article>
  <article class="panel"><h3>Cambios de planeación</h3>${changesTable()}</article>
  <details class="course editor-propuesta" ${editorAbierto?"open":""}><summary><strong>Simular un cambio de grupo</strong></summary><div class="details-body">
  <div class="toolbar">${field("Filtrar grupo",`<input id="report-filter" value="${h(reportFilter)}" placeholder="Asignatura, código, departamento">`)}${btn("Filtrar","report-filter")}${field("Grupo",select("report-group",[["","Selecciona un grupo"],...opts.map(x=>[x.key,groupLabel(x)])],chosenGroup))}</div>${g?`<div class="toolbar">${field("Cupo total simulado",`<input id="edit-capacity" type="number" min="${g.enrolled??0}" max="100000" value="${g.capacity}">`)}${field("Departamento responsable",`<input id="edit-department" value="${h(g.department||"")}" maxlength="160">`)}</div>${table(["Día","Inicio","Fin","Salón"],g.slots.map((s,i)=>[select("edit-day-"+i,days.map(d=>[d,dayNames[d]]),s.day),`<input id="edit-start-${i}" type="time" value="${h(s.start)}">`,`<input id="edit-end-${i}" type="time" value="${h(s.end)}">`,`<input id="edit-room-${i}" value="${h(s.room||"")}" placeholder="Sin confirmar">`]))}<div class="toolbar">${btn("Aplicar al escenario","apply-change","","primary")}${btn("Revertir grupo","revert",g.key)}${btn("Buscar alternativa","suggest",g.key)}</div>${suggested?`<div class="notice">${h(suggested.message)}<br>${suggested.slots.map(s=>h(slotText(s))).join(" · ")}<br>${btn("Adoptar alternativa","adopt")}</div>`:""}${note("Disponibilidad docente y de salón se revisan contra lo conocido. Los cambios de cupos no confirman capacidad física.")}`:note("Seleccione un grupo para editar y analizar su incidencia.")}
  ${g?`<h3>Cruces del grupo seleccionado</h3>${table(["Grupo A","Grupo B","Docente","Salón","Curricular"],pairs.map(p=>[h(groupLabel(model.groups[p.a])),h(groupLabel(model.groups[p.b])),p.teacher?"Sí":"—",p.room?"Sí":"—",h(p.careers.map(titleCase).join(", ")||"—")]))}
  ${table(["Grupo","Profesor","Actividad adicional"],audit.unavailable.filter(x=>x.group===g.key).map(x=>[h(groupLabel(model.groups[x.group])),h(x.professor),h(x.activity)]))}`:""}
  </div></details>
  <article class="panel"><h3>Comparación de planeación</h3>
  <div class="toolbar">${btn("Comparar oferta y escenario","compare","","primary")}${btn("Ver propuesta en Interferencias","ver-propuesta")}</div>
  ${compare?`${table(["Indicador","Oferta original","Escenario","Diferencia"],[...Object.keys(compare.beforeAudit.counts).map(k=>[h(({teacher:"Cruces docentes",room:"Cruces salones",curricular:"Cruces curriculares",unavailable:"Cruces actividades adicionales"})[k]),num(compare.beforeAudit.counts[k]),num(compare.afterAudit.counts[k]),num(compare.afterAudit.counts[k]-compare.beforeAudit.counts[k])]),...Object.keys(state.demand).map(c=>[h("Horario completo · "+titleCase(c)),num(compare.before.assigned[c]),num(compare.after.assigned[c]),num(compare.after.assigned[c]-compare.before.assigned[c])]),["Total horario completo",num(compare.before.total),num(compare.after.total),num(compare.after.total-compare.before.total)]])}${note(`Demanda comparada: ${JSON.stringify(state.demand)}. Certificación por cota: original ${compare.before.certified?"sí":"no"}, escenario ${compare.after.certified?"sí":"no"}.`)} `:note("Ejecuta la comparación para cuantificar el impacto.")}
  </article>
  <article class="panel"><h3>Notas y exportación</h3>${field("Notas para el acuerdo departamental",`<textarea id="report-notes" rows="4" placeholder="Justificación, condiciones pendientes y oferta">${h(state.notes)}</textarea>`)}${btn("Guardar notas","notes")}
  <div class="toolbar">${btn("Imprimir informe","print")}${btn("Exportar informe JSON","export-report")}</div></article>`;
 }
 function panelContent(p){
  if(p==="coverage")return coverage();if(p==="capacity")return occupancy();if(p==="diagnosis")return auditSummary();if(p==="changes")return contenidoInformeCambios()+changesTable();if(p==="professor"){const ps=E.professorList(model,state.extras,result).sort((a,b)=>b.hours-a.hours);return table(["Profesor","Horas","Grupos","Asignaciones simuladas"],ps.slice(0,15).map(x=>[h(x.name),x.hours.toFixed(1),num(x.groups.length),num(x.assigned)]));}
  return table(["Carrera","Asignaturas","Grupos"],DB.map(d=>[h(d.name),d.courses.length,new Set(d.courses.flatMap(c=>c.activities.flatMap(a=>a.groups.map(g=>g.key)))).size]));
 }
 function renderDashboard(){
  return `<header class="section-head"><div><p class="eyebrow">Vista configurable</p><h1>Espacio personal</h1><p>Selecciona, ordena y dimensiona paneles que consultan el mismo estado del escenario.</p></div></header><div class="toolbar">${Object.entries(panels).map(([k,n])=>`<label class="check"><input type="checkbox" data-panel="${k}" ${state.panels.includes(k)?"checked":""}>${h(n)}</label>`).join("")}${field("Columnas",select("panel-width",[["1","Una"],["2","Dos"]],state.panelWidth))}</div><div class="dashboard" style="--cols:${state.panelWidth}">${state.panels.map((p,i)=>`<article class="panel"><div class="section-head"><h3>${h(panels[p])}</h3><div>${btn("↑","panel-up",i)}${btn("↓","panel-down",i)}</div></div>${panelContent(p)}</article>`).join("")||note("Añade algún panel.")}</div>`;
 }
 function renderLibrary(){
  const configured=validLibraryUrl(state.endpoint);
  return `<header class="section-head"><div><h2>Biblioteca</h2><p>Guarda y recupera escenarios de Mecánica y Mecatrónica.</p></div></header><article class="panel"><h3>Archivo local</h3><div class="toolbar">${btn("Exportar escenario JSON","export")}<label class="file-label">Importar escenario<input type="file" id="import" accept=".json,application/json"></label>${btn("Restablecer escenario","reset")}</div>${note("El archivo contiene demanda, cambios, actividades docentes, paneles y notas. Los resultados se recalculan sobre la misma versión de la oferta.")}</article><article class="panel"><h3>Biblioteca pública</h3>${configured?`<div class="toolbar">${field("Nombre del escenario",`<input id="public-name" maxlength="160" value="${h(publicDraft)}">`)}${btn(publicSaving?"Guardando…":"Guardar copia pública","save-public","","primary")}${btn("Consultar biblioteca","list-public")}</div><label class="check"><input id="public-consent" type="checkbox" ${publicConsent?"checked":""}>Acepto que la copia sea pública. Se omiten las actividades docentes y las notas.</label>${table(["Nombre","Fecha",""],catalogue.map(x=>[h(x.name),h(x.createdTime),btn("Abrir","open-public",x.id)]))}${cursor?btn("Más archivos","more-public"):""}`:note("Configura la URL para usar la biblioteca pública.")}<details><summary>Configuración de la biblioteca</summary><div class="toolbar">${field("URL de Apps Script",`<input type="url" id="endpoint" value="${h(state.endpoint)}">`)}${btn("Configurar","endpoint")}${btn("Restaurar biblioteca del prototipo","default-endpoint")}</div></details></article>`;
 }
 function datosParaCalculo(){
  return state.usarEstimaciones?OfertaPlaneacion.conEstimaciones(DB):DB;
 }
 let worker=null;
 function runWorker(mode,changes=state.changes,demand=state.demand){
  if(working)return Promise.reject(Error("Hay un cálculo activo"));
  working=true;render();
  return new Promise((resolve,reject)=>{
      let url;
   const done=(err,val)=>{if(worker)worker.terminate();worker=null;if(url)URL.revokeObjectURL(url);working=false;pendingCancel=null;render();err?reject(err):resolve(val);};
   try{worker=new Worker("js/planeacion-worker.js?v=1.2.4");worker.onmessage=e=>e.data.error?done(Error(e.data.error)):done(null,e.data);worker.onerror=e=>done(Error(e.message||"Error en el motor"));pendingCancel=()=>done(Error("Cálculo cancelado"));worker.postMessage({mode,db:datosParaCalculo(),changes,demand,extras:state.extras});}
   catch(e){done(Error("El navegador bloqueó el motor en segundo plano: "+e.message));}
  });
 }
 let pendingCancel=null;
 const val=id=>document.getElementById(id)?.value;
 function readDemand(){
  const next=Object.fromEntries([["mecanica","demand-m"],["mecatronica","demand-t"]].map(([career,id])=>{
   const input=val(id), count=Number(input);
   if(input===""||!Number.isSafeInteger(count)||count<0)throw Error("Introduce un entero válido, mayor o igual a cero, para cada carrera");
   return [career,count];
  }));
  state.demand=next;persist();
 }
 function download(name,text,type="application/json"){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function snapshot(publicCopy=false){const s=JSON.parse(JSON.stringify(state));delete s.endpoint;if(publicCopy){s.extras={};s.notes="";}return JSON.stringify(s,null,2);}
 function publicClient(){return createPublicLibrary({url:state.endpoint});}
 let pendingSubmission=null, publicSaving=false, publicDraft="", publicConsent=false;
 function localCost(g){
  let count=0,hard=0,uncertain=!g.professors.length||g.slots.some(s=>!s.room);
  for(const b of Object.values(model.groups)){if(b.key===g.key||!E.intersect(g.slots,b.slots))continue;
   if(g.professors.some(p=>b.professors.some(q=>E.norm(p)===E.norm(q))))hard++;
   if(g.slots.some(s=>s.room&&b.slots.some(t=>s.room===t.room&&E.overlaps(s,t))))hard++;
   if(g.code!==b.code&&Object.keys(model.careers).some(c=>(model.courses[g.code].semesters[c]||[]).some(s=>(model.courses[b.code].semesters[c]||[]).includes(s))))count++;
  }
  for(const p of g.professors){const extra=state.extras[E.norm(p)]||[];if(!extra.some(x=>x.type==="available"&&g.slots.every(s=>x.slots.some(t=>s.day===t.day&&E.minutes(t.start)<=E.minutes(s.start)&&E.minutes(t.end)>=E.minutes(s.end)))))uncertain=true;for(const x of extra)if(x.type!=="available"&&E.intersect(g.slots,x.slots))hard++;}
  return {count,hard,uncertain};
 }
 async function suggest(k){
  const g=model.groups[k];if(!g.slots.length)throw Error("No hay horario base para desplazar");
  const original=localCost(g), options=[], fmt=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  for(const delta of [-180,-120,-60,60,120,180]){const slots=g.slots.map(s=>({...s,start:fmt(E.minutes(s.start)+delta),end:fmt(E.minutes(s.end)+delta)}));if(slots.some(s=>!E.validSlot(s)||E.minutes(s.start)<420||E.minutes(s.end)>1260))continue;const cost=localCost({...g,slots});if(cost.hard===0&&cost.count<original.count)options.push({slots,cost,delta});}
  options.sort((a,b)=>a.cost.count-b.cost.count||Math.abs(a.delta)-Math.abs(b.delta));if(!options.length)throw Error("No se encontró desplazamiento de ±1–3 horas que reduzca los cruces y evite choques conocidos. Prueba un cambio manual.");
  let best=null;for(const o of options.slice(0,3)){const changes={...state.changes,[k]:{...state.changes[k],slots:o.slots}},r=await runWorker("solve",changes);if(!best||r.total>best.r.total||r.total===best.r.total&&o.cost.count<best.cost.count)best={...o,r};}
  suggested={key:k,slots:best.slots,message:`Cruces curriculares del grupo: ${original.count} → ${best.cost.count}; horario completo calculado: ${best.r.total}. Sin choques conocidos de profesor o salón; ${best.cost.uncertain?"disponibilidad no confirmada.":"disponibilidad declarada."}`};render();
 }
 document.addEventListener("input",e=>{if(e.target.id==="public-name")publicDraft=e.target.value;});
 document.addEventListener("change",async e=>{
  if(!e.target.closest(".planeacion"))return;
  if(e.target.id==="plan-estimaciones"){state.usarEstimaciones=e.target.checked;invalidate();render();}
  if(e.target.id==="public-consent")publicConsent=e.target.checked;
  try{
   if(e.target.id==="teacher-department"){teacherDept=e.target.value;teacherSearch=val("teacher-search");render();}
   if(e.target.id==="consulta-carrera"){consultaCarrera=e.target.value;render();}
   if(e.target.id==="consulta-modo"){consultaModo=e.target.value;render();}
   if(e.target.id==="teacher"){selectedTeacher=e.target.value;render();}
   if(e.target.id==="report-group"){chosenGroup=e.target.value;suggested=null;render();}
   if(e.target.id==="panel-width"){state.panelWidth=Number(e.target.value);persist();render();}
   if(e.target.dataset.panel){const p=e.target.dataset.panel;state.panels=e.target.checked?[...new Set([...state.panels,p])]:state.panels.filter(x=>x!==p);persist();render();}
   if(e.target.id==="import"){if(!e.target.files[0])return;const s=decode(await e.target.files[0].text());if(confirm("¿Reemplazar el escenario actual?")){state=s;invalidate();notify("Escenario recuperado. Recalcula los resultados.");}}
   if(e.target.id==="import-extras"){if(!e.target.files[0])return;const x=JSON.parse(await e.target.files[0].text());state=decode(JSON.stringify({...state,extras:{...state.extras,...x}}));invalidate();notify("Actividades cargadas.");}
  }catch(err){fail(err);}
 });
 document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-plan-act]");if(!b)return;const act=b.dataset.planAct,v=b.dataset.value;error="";msg="";
  try{
   if(working&&act!=="cancel")throw Error("Hay un cálculo activo. Cancélalo antes de modificar el escenario.");
   if(act==="filter"){selectedCareer=val("career");search=val("search");dept=val("dept");render();}
   else if(act==="teacher-filter"){teacherSearch=val("teacher-search");selectedTeacher="";render();}
   else if(act==="inspect-shortage"){reportFilter=v;chosenGroup="";page="propuestas";suggested=null;abrir("propuestas");}
   else if(act==="edit-group"){chosenGroup=v;reportFilter="";page="propuestas";suggested=null;abrir("propuestas");}
   else if(act==="ver-propuesta"){mostrarPropuesta(state.changes,baseline.groups);}
   else if(act==="report-filter"){reportFilter=val("report-filter");render();}
   else if(act==="extra-add"){const x={type:val("extra-type"),name:val("extra-name").trim()||val("extra-type"),slots:[{day:val("extra-day"),start:val("extra-start"),end:val("extra-end")}]};if(!E.validSlot(x.slots[0]))throw Error("Intervalo inválido");(state.extras[selectedTeacher]??=[]).push(x);invalidate();notify("Actividad añadida al escenario.");}
   else if(act==="extra-remove"){state.extras[selectedTeacher].splice(Number(v),1);invalidate();render();}
   else if(act==="export-extras"){download("actividades-docentes.json",JSON.stringify(state.extras,null,2));}
   else if(act==="solve"){readDemand();result=null;compare=null;result=await runWorker("solve");notify("Asignación verificada: "+result.total+" horarios completos.");}
   else if(act==="cancel"){pendingCancel?.();}
   else if(act==="csv"||act==="csv-grouped"){
    if(!result)return;
    const grouped=act==="csv-grouped";
    const detail=["carrera","configuración","código","asignatura","actividad","grupo","horario del grupo"];
    const rows=[grouped?["estudiantes","desde","hasta",...detail]:["estudiante","carrera","asignatura","actividad","grupo","horario"]];
    const student=id=>"E"+String(id).padStart(5,"0");
    for(const {name,rows:plans} of planSections())for(const plan of plans){
     const ordered=plan.groups.map(g=>[g.course,kindNames[g.kind]||g.kind,g.id,g.slots.map(slotText).join(" | ")]);
     if(grouped){
      plan.groups.forEach((g,i)=>rows.push([plan.count,student(plan.first),student(plan.first+plan.count-1),name,plan.label,g.code,...ordered[i]]));
     }else{
      for(let j=0;j<plan.count;j++)for(const group of ordered)rows.push([student(plan.first+j),titleCase(plan.career),...group]);
     }
    }
    const csv=rows.map(r=>r.map(x=>'"'+String(x??"").replace(/"/g,'""')+'"').join(";")).join("\n");
    download(grouped?"plan-agrupado-primer-semestre.csv":"plan-primer-semestre.csv","\ufeff"+csv,"text/csv;charset=utf-8");
   }
   else if(act==="apply-change"){const g=model.groups[chosenGroup],n=val("edit-capacity")===""?null:Number(val("edit-capacity"));if(n!==null&&(!Number.isInteger(n)||n<(g.enrolled??0)||n>100000))throw Error("Capacidad inválida");const slots=g.slots.map((s,i)=>({day:val("edit-day-"+i),start:val("edit-start-"+i),end:val("edit-end-"+i),room:val("edit-room-"+i).trim()||null}));if(!slots.every(E.validSlot)||slots.some((s,i)=>slots.slice(i+1).some(t=>E.overlaps(s,t))))throw Error("Horario inválido o cruce interno");state.changes[g.key]={...(n===null?{}:{capacity:n}),department:val("edit-department").trim()||"Sin confirmar",slots};invalidate();notify("Cambio aplicado únicamente al escenario.");}
   else if(act==="revert"){delete state.changes[v];invalidate();render();}
   else if(act==="suggest"){await suggest(v);}
   else if(act==="adopt"){if(!suggested)return;state.changes[suggested.key]={...state.changes[suggested.key],slots:suggested.slots};invalidate();notify("Alternativa adoptada. Recalcula la comparación.");}
   else if(act==="compare"){const r=await runWorker("compare");compare=r;result=r.after;notify("Comparación calculada con idéntica demanda.");}
   else if(act==="notes"){state.notes=val("report-notes");persist();notify("Notas guardadas.");}
   else if(act==="print"){window.print();}
   else if(act==="export-report"){download("informe-oferta.json",JSON.stringify({baseCommit,state:JSON.parse(snapshot()),informeCambios:(()=>{
    const {cambios,pares,resultado,anterior}=datosInformeCambios();
    const indicadores=r=>({paresConChoque:r.totalPairs,choques:r.totalClash,combinaciones:r.totalCombos});
    return {cambios,antes:indicadores(anterior),despues:indicadores(resultado),pares:pares.map(x=>({
      asignaturas:[x.p.A,x.p.B],indiceAntes:x.bi,indiceDespues:x.ni,choquesAntes:x.bc,choquesDespues:x.nc
    }))};
   })(),comparison:compare},null,2));}
   else if(act==="panel-up"||act==="panel-down"){const i=Number(v),j=i+(act==="panel-up"?-1:1);if(j>=0&&j<state.panels.length){[state.panels[i],state.panels[j]]=[state.panels[j],state.panels[i]];persist();render();}}
   else if(act==="export"){download("escenario-gestor.json",snapshot());}
   else if(act==="reset"){if(confirm("¿Descartar los cambios locales de este escenario?")){state=initial();invalidate();notify("Escenario restablecido.");}}
    else if(act==="endpoint"||act==="default-endpoint"){
     const u=act==="default-endpoint"?defaultEndpoint:val("endpoint").trim();
     if(!validLibraryUrl(u))throw Error("URL de Apps Script inválida");
     state.endpoint=u;persist();catalogue=[];cursor=null;pendingSubmission=null;notify("Biblioteca configurada.");
    }
   else if(act==="list-public"||act==="more-public"){const r=await publicClient().list(act==="more-public"?cursor:undefined);if(!Array.isArray(r.files))throw Error("Catálogo inválido");catalogue=act==="more-public"?catalogue.concat(r.files):r.files;cursor=r.nextCursor;notify("Catálogo recibido.");}
    else if(act==="save-public"){
     if(publicSaving)return;
     const name=publicDraft.trim();
     if(!name)throw Error("Escribe el nombre del escenario");
     if(!publicConsent)throw Error("Confirma que aceptas publicar la copia");
     const content=snapshot(true), client=publicClient();
     if(!pendingSubmission||pendingSubmission.name!==name||pendingSubmission.content!==content)pendingSubmission={name,content,requestId:client.newRequestId()};
     publicSaving=true;render();
     let receipt;
     try{receipt=await client.save(pendingSubmission);}finally{publicSaving=false;}
     if(!receipt.file?.id)throw Error("La biblioteca no confirmó el guardado");
     pendingSubmission=null;publicDraft="";publicConsent=false;
     catalogue=[receipt.file,...catalogue.filter(file=>file.id!==receipt.file.id)];
     notify("Copia pública confirmada: "+receipt.file.name);
    }
   else if(act==="open-public"){if(!confirm("¿Reemplazar el escenario actual con esta copia pública?"))return;const r=await publicClient().read(v);const endpoint=state.endpoint;state=decode(r.content);state.endpoint=endpoint;invalidate();notify("Escenario recuperado.");}
  }catch(err){fail(err);}
 });
 return {vista};

}
