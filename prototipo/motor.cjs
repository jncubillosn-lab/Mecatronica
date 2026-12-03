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
 // Demand is allocated in cohorts. Single-seat search is a fallback when cohort
 // allocation leaves coverage below the known capacity bound.
 function solve(db,changes,demand,options={}){
  const m=model(db,changes),ids=Object.keys(m.careers);
  const N=Object.fromEntries(ids.map(c=>[c,demand[c]??0]));
  if(Object.values(N).some(n=>!Number.isSafeInteger(n)||n<0))throw Error("Demanda inválida");
  const groups=m.groups;
  const capacity=Object.fromEntries(Object.values(groups).map(g=>[g.key,residual(g)]));
  const requirements=Object.fromEntries(ids.map(c=>[c,m.careers[c].first.flatMap(code=>{
   const acts=Object.values(m.courses[code]?.activities||{});
   return acts.length?acts.map(a=>({code,kind:a.kind,offered:a.keys.length,keys:a.keys.filter(k=>usable(groups[k]))})):[{code,kind:"?",offered:0,keys:[]}];
  })]));
  const requirementId=a=>a.code+"|"+a.kind;
  const available=(keys,stock)=>keys.reduce((sum,k)=>sum+stock[k],0);
  const upper=Object.fromEntries(ids.map(c=>[c,Math.min(N[c],...requirements[c].map(a=>available(a.keys,capacity)))]));
  const active=ids.filter(c=>N[c]>0);
  const shared=new Map();
  const diagnostics=[];
  const recordLimit=(a,careers,keys,offered)=>{
   const count=available(keys,capacity);
   const requested=careers.reduce((sum,c)=>sum+BigInt(N[c]),0n);
   if(BigInt(count)>=requested)return;
   const reason=!offered?"Sin grupos registrados":!keys.length?"Sin grupos con horario válido y cupo disponible":"Cupos utilizables insuficientes";
   diagnostics.push({code:a.code,kind:a.kind,careers,reason,capacity:count,demand:requested.toString(),shortage:(requested-BigInt(count)).toString()});
  };
  for(const c of active)for(const a of requirements[c]){
   recordLimit(a,[c],a.keys,a.offered);
   const id=requirementId(a);
   if(!shared.has(id))shared.set(id,[]);
   shared.get(id).push({c,a});
  }
  let bound=ids.reduce((sum,c)=>sum+upper[c],0);
  for(const entries of shared.values()){
   if(entries.length<2)continue;
   const careers=entries.map(x=>x.c),keys=[...new Set(entries.flatMap(x=>x.a.keys))];
   const cap=available(keys,capacity);
   bound=Math.min(bound,cap+ids.filter(c=>!careers.includes(c)).reduce((sum,c)=>sum+upper[c],0));
   // A shared pool contributes a distinct diagnosis only when its joint
   // shortage is stronger than the individual capacity limits already shown.
   if(cap<careers.reduce((sum,c)=>sum+upper[c],0))recordLimit(entries[0].a,careers,keys,entries.some(x=>x.a.offered));
  }
  const steps=options.searchSteps||24000;
  function timetable(req,stock,score){
   const sorted=req.map(a=>a.keys.filter(k=>stock[k]>0).map(k=>({k,rank:score(k)})).sort((a,b)=>b.rank-a.rank).map(x=>x.k))
    .sort((a,b)=>a.length-b.length);
   let nodes=0,limited=false;
   function traverse(i,slots,path){
    if(i===sorted.length)return path;
    if(++nodes>steps){limited=true;return null;}
    for(const key of sorted[i]){
     if(intersect(slots,groups[key].slots))continue;
     const found=traverse(i+1,slots.concat(groups[key].slots),path.concat(key));
     if(found||limited)return found;
    }
    return null;
   }
   return {keys:traverse(0,[],[]),limited};
  }
  const groupUse=Object.fromEntries(active.map(c=>[c,new Set(requirements[c].flatMap(a=>a.keys))]));
  function trial(run,cohort){
   let seed=(run+1)*17389;
   const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const stock={...capacity},assigned=Object.fromEntries(ids.map(c=>[c,0]));
   const allocations=new Map(),blocked=new Set();
   let limited=false,total=0;
   while(total<bound){
    const waiting=active.filter(c=>assigned[c]<upper[c]&&!blocked.has(c))
      .sort((a,b)=>assigned[a]/N[a]-assigned[b]/N[b]||(run%2?b.localeCompare(a):a.localeCompare(b)));
    if(!waiting.length)break;
    const career=waiting[0];
    const competitors=waiting.slice(1);
    const competes=k=>competitors.some(c=>groupUse[c].has(k));
    const rank=k=>cohort?stock[k]+(competes(k)?0:10)+rnd()*(run?16:.01):stock[k]/capacity[k]+rnd()*(run?1.2:.01);
    const next=timetable(requirements[career],stock,rank);
    limited||=next.limited;
    if(!next.keys?.length){blocked.add(career);continue;}
    const keys=next.keys.sort();
    const free=Math.min(upper[career]-assigned[career],bound-total,...keys.map(k=>stock[k]));
    // Reserve a proportional share in any group also needed by another
    // waiting career. Always make progress, even for a one-seat group.
    const share=keys.filter(competes).reduce((batch,k)=>{
     const need=upper[career]-assigned[career];
     const competing=competitors.filter(c=>groupUse[c].has(k)).reduce((sum,c)=>sum+upper[c]-assigned[c],0);
     return Math.min(batch,Math.max(1,Math.ceil(stock[k]*need/(need+competing))));
    },free);
    const count=cohort?share:1;
    const id=JSON.stringify([career,keys]);
    if(!allocations.has(id))allocations.set(id,{career,keys,count:0});
    allocations.get(id).count+=count;
    assigned[career]+=count;
    total+=count;
    for(const k of keys)stock[k]-=count;
   }
   const used=Object.fromEntries(Object.keys(capacity).filter(k=>capacity[k]>stock[k]).map(k=>[k,capacity[k]-stock[k]]));
   const minRatio=Math.min(1,...active.map(c=>assigned[c]/N[c]));
   return {assigned,total,allocations:[...allocations.values()],used,minRatio,stock,limited};
  }
  const restarts=options.restarts||8;
  let best=trial(0,true);
  const retain=out=>{
   if(out.total>best.total||
      (out.total===best.total&&(out.minRatio>best.minRatio||
       (out.minRatio===best.minRatio&&out.allocations.length<best.allocations.length))))best=out;
  };
  for(let run=1;run<restarts;run++)retain(trial(run,true));
  for(let run=0;run<restarts&&best.total<bound;run++)retain(trial(run,false));
  const pending=active.filter(c=>best.assigned[c]<N[c]).map(career=>{
   const req=requirements[career];
   const exhausted=req.filter(a=>available(a.keys,best.stock)===0).map(a=>({code:a.code,kind:a.kind}));
   if(exhausted.length)return {career,reason:"cupos",requirements:exhausted};
   const remaining=timetable(req,best.stock,k=>best.stock[k]);
   return {career,reason:remaining.limited?"limite":remaining.keys?"redistribucion":"cruces",requirements:[]};
  });
  const {stock,limited,...solution}=best;
  const result={...solution,demand:N,upperBound:bound,diagnostics,pending,searchLimited:limited||pending.some(p=>p.reason==="limite"),certified:best.total===bound,method:"Asignación por cohortes con cupos compartidos, reinicios deterministas y respaldo individual"};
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
