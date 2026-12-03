const assert=require("node:assert/strict"); const E=require("./motor.cjs"); const db=["mecanica","mecatronica"].map(c=>require("./datos/"+c+".json")); for(const demand of [{mecanica:0,mecatronica:0},{mecanica:20,mecatronica:0},{mecanica:0,mecatronica:20},{mecanica:50,mecatronica:50},{mecanica:120,mecatronica:120}]){const r=E.solve(db,{},demand);assert.deepEqual(E.validate(db,{},r),[]);assert.ok(r.total<=r.upperBound);if(!demand.mecanica)assert.equal(r.assigned.mecanica,0);if(!demand.mecatronica)assert.equal(r.assigned.mecatronica,0);if(demand.mecanica+demand.mecatronica<=20)assert.equal(r.total,demand.mecanica+demand.mecatronica);console.log(demand,r.assigned,r.upperBound,r.certified)} const model=E.model(db);const g=Object.values(model.groups).find(x=>x.code==="2015711"&&x.id==="1");assert.equal(g.capacity,22);assert.equal(Object.values(model.groups).filter(x=>x.key===g.key).length,1);const r=E.solve(db,{[g.key]:{capacity:0}},{mecanica:20,mecatronica:20});assert.equal(r.used[g.key]||0,0);assert.deepEqual(E.validate(db,{[g.key]:{capacity:0}},r),[]);assert.equal(E.overlaps({day:"L",start:"07:00",end:"09:00"},{day:"L",start:"09:00",end:"11:00"}),false);console.log("Pruebas correctas");
const docente=Object.values(model.groups).find(g=>g.professors.length&&g.slots.length), id=E.norm(docente.professors[0]), ex={name:'Prueba',type:'available',slots:[docente.slots[0]]};assert.equal(E.audit(model,{[id]:[ex]}).unavailable.length,0);assert.ok(E.audit(model,{[id]:[{...ex,type:'unavailable'}]}).unavailable.some(x=>x.group===docente.key));

assert.equal(E.validSlot({day:"L",start:"08:70",end:"10:00"}),false);
assert.equal(E.validSlot({day:"L",start:"23:00",end:"24:00"}),true);
const huge=E.solve(db,{}, {mecanica:100001,mecatronica:200000});
assert.deepEqual(E.validate(db,{},huge),[]);
assert.equal(huge.demand.mecanica,100001);
assert.throws(()=>E.solve(db,{}, {mecanica:-1,mecatronica:0}),/Demanda inválida/);

const cohort = E.solve(db,{}, {mecanica:50,mecatronica:50});
assert.equal(cohort.total,100);
assert.ok(cohort.allocations.length<20);
assert.ok(cohort.allocations.some(a=>a.count>1));
const sharedShortage = E.solve(db,{}, {mecanica:65,mecatronica:65});
assert.equal(sharedShortage.total,120);
assert.deepEqual(sharedShortage.assigned,{mecanica:60,mecatronica:60});
assert.ok(sharedShortage.certified);
assert.ok(sharedShortage.diagnostics.some(a=>a.code==="2017265"&&a.kind==="T"&&a.careers.length===2&&a.shortage==="10"));
const conflictDB=[{career:"mecanica",name:"Mecánica",courses:[1,2].map(n=>({
 code:String(n),name:"Prueba "+n,first:true,semesters:[1],
 activities:[{kind:"T",name:"Teórica",groups:[{key:String(n),capacity:2,enrolled:0,professors:[],slots:[{day:"L",start:"08:00",end:"10:00"}]}]}]
}))}];
const conflict=E.solve(conflictDB,{}, {mecanica:1});
assert.equal(conflict.total,0);
assert.equal(conflict.pending[0].reason,"cruces");

assert.equal(sharedShortage.physicalCount,26);
assert.equal(sharedShortage.physicalLowerBound,26);
assert.ok(sharedShortage.allocations.length<=14);
assert.equal(cohort.physicalCount,22);
assert.equal(cohort.physicalLowerBound,22);
assert.ok(cohort.allocations.length<=10);
for (const r of [cohort,sharedShortage]) {
 const order=r.allocations.map(a=>a.career);
 assert.deepEqual(order,[...order].sort());
 for(const career of ["mecanica","mecatronica"]){
  const counts=r.allocations.filter(a=>a.career===career).map(a=>a.count);
  assert.deepEqual(counts,[...counts].sort((a,b)=>b-a));
 }
 assert.deepEqual(E.validate(db,{},r),[]);
}
