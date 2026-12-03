'use strict';
const assert=require('node:assert/strict');
const O=require('../js/oferta-planeacion'), E=require('../js/motor-planeacion');
const base=O.programas.map(id=>O.proyectar(require('../datos/programas/'+id+'/academico.json')));
const demand={mecanica:65,mecatronica:65};
const asignaturas=['1000004-B','2015734'];
assert.equal(E.solve(base,{},demand).total,0,'La simulación requiere autorización explícita');
const sim=O.conEstimaciones(base);
for(const db of [sim,[...sim].reverse()]){
 const plan=E.solve(db,{},demand);
 assert.deepEqual(plan.assigned,{mecanica:45,mecatronica:45});
 for(const [k,n] of Object.entries(plan.used)){
  assert(!/\|(?:AMAZ|CARI|MED|ORIN|SUMA|TUMA)-/.test(k),'Asignación fuera de Bogotá');
  if(asignaturas.includes(k.split('|')[0])){
   assert.equal(plan.capacityUsed[k].initial,20);
   assert.equal(plan.capacityUsed[k].estimated,true);
   assert(n<=20);
  }
 }
}
const consultOnly={key:'compartido',consultOnly:true,capacity:1,enrolled:0,professors:[],
 slots:[{day:'L',start:'07:00',end:'08:00'}]};
const fixture=O.programas.map((career,i)=>({career,courses:[{code:'x',first:true,activities:[
 {kind:'T',groups:[{...consultOnly,consultOnly:i===0}]}
]}]}));
for(const db of [fixture,[...fixture].reverse()])
 assert.deepEqual(E.solve(db,{}, {mecanica:1,mecatronica:1}).assigned,{mecanica:0,mecatronica:1});
