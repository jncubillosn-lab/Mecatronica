const GestorEngine = (function engine(){
 const minutes=t=>{const [h,m]=String(t).split(":").map(Number);return h*60+m};
 const overlaps=(a,b)=>a.day===b.day&&minutes(a.start)<minutes(b.end)&&minutes(b.start)<minutes(a.end);
 const intersect=(a,b)=>a.some(x=>b.some(y=>overlaps(x,y)));
 const validTime=t=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
 const validSlot=s=>s&&["L","M","X","J","V","S","D"].includes(s.day)&&validTime(s.start)&&(validTime(s.end)||s.end==="24:00")&&minutes(s.start)<minutes(s.end);
 const norm=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
 function model(db,changes={}){
  const groups={},courses={},careers={};
  for(const d of db){careers[d.career]={name:d.name,first:d.courses.filter(c=>c.first).map(c=>c.code),courses:d.courses};
   for(const c of d.courses){const course=courses[c.code]??={code:c.code,name:c.name,activities:{},careers:[],semesters:{}};course.careers.push(d.career);course.semesters[d.career]=c.semesters;
    for(const a of c.activities){const ac=course.activities[a.kind]??={kind:a.kind,name:a.name,keys:[]};for(const g of a.groups){if(!ac.keys.includes(g.key))ac.keys.push(g.key);if(!groups[g.key]){const p=changes[g.key]||{};groups[g.key]={...g,...p,code:c.code,course:c.name,kind:a.kind,professors:g.professors,slots:p.slots||g.slots,capacity:Math.max(0,Math.floor(Number(p.capacity??g.capacity))),department:p.department??g.department};}}}
   }
  }return {groups,courses,careers};
 }
 const residual=g=>Math.max(0,g.capacity-(g.enrolled??0));
 const usable=g=>g&&g.slots.length>0&&g.slots.every(validSlot)&&!g.slots.some((a,i)=>g.slots.slice(i+1).some(b=>overlaps(a,b)))&&residual(g)>0;
 function solve(db,changes,demand,options={}){
  const m=model(db,changes),ids=Object.keys(m.careers);
  const N=Object.fromEntries(ids.map(c=>[c,demand[c]??0]));
  if(Object.values(N).some(n=>!Number.isSafeInteger(n)||n<0))throw Error("Demanda inválida");
  const groups=m.groups,capacity=Object.fromEntries(Object.values(groups).map(g=>[g.key,residual(g)])),requirements={},diagnostics=[],upper={};
  for(const c of ids){requirements[c]=[];for(const code of m.careers[c].first){const course=m.courses[code],acts=Object.values(course?.activities||{});if(!acts.length){requirements[c].push({code,kind:"?",keys:[]});diagnostics.push({career:c,code,reason:"Sin oferta"});}
   for(const a of acts){const keys=a.keys.filter(k=>usable(groups[k]));requirements[c].push({code,kind:a.kind,keys});const count=keys.reduce((s,k)=>s+capacity[k],0);if(count<N[c])diagnostics.push({career:c,code,kind:a.kind,reason:"Capacidad nominal utilizable insuficiente",capacity:count,demand:N[c]});}}
   upper[c]=Math.min(N[c],...requirements[c].map(a=>a.keys.reduce((s,k)=>s+capacity[k],0)));
  }
  let bound=ids.reduce((s,c)=>s+upper[c],0);
  for(const key of new Set(ids.flatMap(c=>requirements[c].map(a=>a.code+"|"+a.kind)))){const cs=ids.filter(c=>requirements[c].some(a=>a.code+"|"+a.kind===key));const keys=new Set(cs.flatMap(c=>requirements[c].find(a=>a.code+"|"+a.kind===key).keys));const cap=[...keys].reduce((s,k)=>s+capacity[k],0),outside=ids.filter(c=>!cs.includes(c)).reduce((s,c)=>s+upper[c],0);bound=Math.min(bound,cap+outside);}
  let best=null,searchLimited=false;const restarts=options.restarts||8,steps=options.searchSteps||24000;
  for(let run=0;run<restarts;run++){
   let seed=(run+1)*17389;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const remaining={...capacity},assigned=Object.fromEntries(ids.map(c=>[c,0])),alloc={},blocked=new Set();
   function one(c){const req=requirements[c].map(a=>({...a,keys:a.keys.filter(k=>remaining[k]>0).map(k=>({k,score:remaining[k]/Math.max(1,capacity[k])+rnd()*(run?1.2:0.01)})).sort((a,b)=>b.score-a.score).map(x=>x.k)})).sort((a,b)=>a.keys.length-b.keys.length);
    let nodes=0,cut=false;function dfs(i,slots,selected){if(i===req.length)return selected;if(++nodes>steps){cut=true;return null;}for(const k of req[i].keys){const g=groups[k];if(!intersect(slots,g.slots)){const x=dfs(i+1,slots.concat(g.slots),selected.concat(k));if(x)return x;if(cut)return null;}}return null;}
    const x=dfs(0,[],[]);if(cut)searchLimited=true;return x;}
   while(true){const cs=ids.filter(c=>assigned[c]<N[c]&&!blocked.has(c)).sort((a,b)=>(assigned[a]/Math.max(1,N[a]))-(assigned[b]/Math.max(1,N[b]))||(run%2?b.localeCompare(a):a.localeCompare(b)));if(!cs.length)break;const c=cs[0],keys=one(c);if(!keys){blocked.add(c);continue;}const id=c+"::"+keys.slice().sort().join(";");alloc[id]??={career:c,keys:keys.slice().sort(),count:0};alloc[id].count++;assigned[c]++;for(const k of keys)remaining[k]--;}
   const total=Object.values(assigned).reduce((a,b)=>a+b,0),minRatio=Math.min(...ids.filter(c=>N[c]>0).map(c=>assigned[c]/N[c]),1);
   const out={assigned,total,allocations:Object.values(alloc),used:Object.fromEntries(Object.keys(capacity).map(k=>[k,capacity[k]-remaining[k]]).filter(x=>x[1]>0)),minRatio};
   if(!best||out.total>best.total||out.total===best.total&&out.minRatio>best.minRatio)best=out;if(best.total===bound)break;
  }
  const result={...best,demand:N,upperBound:bound,diagnostics,searchLimited,certified:best.total===bound,method:"Búsqueda con poda y reinicios deterministas; cota superior por capacidad"};
  const errors=validate(db,changes,result);if(errors.length)throw Error("Validación de asignación: "+errors.join("; "));return result;
 }
 function validate(db,changes,result){
  const m=model(db,changes),use={},counts={},errors=[];for(const a of result.allocations||[]){const career=m.careers[a.career];if(!career||!Number.isInteger(a.count)||a.count<=0){errors.push("Asignación inválida");continue;}const gs=a.keys.map(k=>m.groups[k]);if(gs.some(g=>!usable(g))){errors.push("Grupo no utilizable");continue;}
   const expected=career.first.flatMap(code=>Object.values(m.courses[code]?.activities||{}).map(x=>code+"|"+x.kind)).sort(),actual=gs.map(g=>g.code+"|"+g.kind).sort();if(JSON.stringify(expected)!==JSON.stringify(actual))errors.push("Actividades incompletas");if(gs.some((g,i)=>gs.slice(i+1).some(h=>intersect(g.slots,h.slots))))errors.push("Cruce");counts[a.career]=(counts[a.career]||0)+a.count;for(const k of a.keys)use[k]=(use[k]||0)+a.count;}
  for(const [k,n] of Object.entries(use))if(n>residual(m.groups[k]))errors.push("Cupo excedido "+k);for(const [c,n] of Object.entries(result.demand||{}))if((counts[c]||0)>n||(counts[c]||0)!==result.assigned[c])errors.push("Demanda "+c);return [...new Set(errors)];
 }
 function professorList(m,extras,results){const out={};for(const g of Object.values(m.groups))for(const name of g.professors){const id=norm(name);const p=out[id]??={id,name,groups:[],hours:0,assigned:0,knownEnrolled:0,unknownGroups:0,capacity:0,extras:extras[id]||[]};p.groups.push(g);p.hours+=g.slots.reduce((a,s)=>a+(minutes(s.end)-minutes(s.start))/60,0);p.capacity+=g.capacity;p.assigned+=results?.used?.[g.key]||0;if(g.enrolled===null)p.unknownGroups++;else p.knownEnrolled+=g.enrolled;}return Object.values(out).sort((a,b)=>a.name.localeCompare(b.name,"es"));}
 function audit(m,extras={}){const all=Object.values(m.groups).filter(g=>g.slots.length),pairs=[];for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i],b=all[j];if(!intersect(a.slots,b.slots))continue;const teacher=a.professors.some(p=>b.professors.some(q=>norm(p)===norm(q)));const room=a.slots.some(s=>s.room&&b.slots.some(t=>t.room===s.room&&overlaps(s,t)));const cs=a.code!==b.code?Object.keys(m.careers).filter(c=>{const ca=m.courses[a.code],cb=m.courses[b.code];return (ca.semesters[c]||[]).some(s=>Number.isInteger(s)&&s>0&&(cb.semesters[c]||[]).includes(s));}):[];if(teacher||room||cs.length)pairs.push({a:a.key,b:b.key,teacher,room,careers:cs});}
  const unavailable=[];for(const g of all)for(const p of g.professors)for(const e of extras[norm(p)]||[])if(e.type!=="available"&&e.slots&&intersect(g.slots,e.slots))unavailable.push({group:g.key,professor:p,activity:e.name,type:e.type});return {pairs,unavailable,counts:{teacher:pairs.filter(p=>p.teacher).length,room:pairs.filter(p=>p.room).length,curricular:pairs.filter(p=>p.careers.length).length,unavailable:unavailable.length}};}
 return {minutes,overlaps,intersect,validSlot,norm,model,residual,solve,validate,professorList,audit};
})();
if(typeof module!=="undefined")module.exports=GestorEngine;
