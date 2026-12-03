'use strict';

/** Proyección transitoria. La oferta completa sigue en el contrato del programa. */
const OfertaPlaneacion = (() => {
 const programas = ['mecanica','mecatronica'];
 const tipo = a => {
  const nombre = a.nombre.toUpperCase();
  if (nombre.includes('MAGISTRAL')) return 'M';
  if (nombre.includes('LABORATORIO')) return 'L';
  if (nombre.includes('TALLER')) return 'W';
  if (nombre.includes('PRÁCTICA') || nombre.includes('PRACTICA')) return 'P';
  return 'T';
 };
 function proyectar(contrato) {
  const oferta = new Map(contrato.oferta.map(c => [c.codigoAsignatura,c]));
  const posiciones = new Map();
  for(const p of contrato.malla) {
   if(!p.codigoAsignatura)continue;
   if(!posiciones.has(p.codigoAsignatura))posiciones.set(p.codigoAsignatura,[]);
   posiciones.get(p.codigoAsignatura).push(p);
  }
  const courses=[...new Set([...posiciones.keys(),...oferta.keys()])].map(code=>{
   const o=oferta.get(code), ps=posiciones.get(code)||[], p=ps[0];
   return {
    code,name:o?.nombre||p.nombre,component:p?.componente||"",semesters:[...new Set(ps.map(x=>x.semestre))],
    first:ps.some(x=>x.semestre===1&&['B','C'].includes(x.componente)&&x.caracter==='obl'),
    activities:(o?.actividades||[]).map(a=>({kind:tipo(a),name:a.nombre,groups:a.grupos.map(g=>{
     const meta=g.planeacion;
     const period=o.periodo||(/\/2026$/.test(g.fechaInicio||'')?'2026-2':null);
     const component=a.id+':G'+String(g.id).replace(/^G/i,'');
     const linked=contrato.agrupaciones.filter(x=>ps.some(p=>p.id===x.posicionId)&&x.componentes.some(c=>c.id===component));
     return {key:meta?.clave||[code,a.id,g.id].join('|'),id:String(g.id),activityId:a.id,
      consultOnly:linked.length>0&&linked.every(x=>x.analizable===false),
      professors:g.profesor&&!/^no informado$/i.test(g.profesor.trim())?[g.profesor.trim().replace(/\.$/,'')]:[],department:meta?.departamento||null,
      capacity:meta?.cuposTotales??null,enrolled:meta?.inscritos??null,
      capacitySource:meta?.fuente||'Sin dato confirmado',period,
      availableHistorical:period==='2026-2'?g.cuposDisponibles??null:null,
      slots:g.horarios.map(s=>({day:s.dia,start:s.inicio,end:s.fin,room:s.salon??null}))};
    })}))
   };
  });
  return {career:contrato.programa.id,name:contrato.programa.nombre,courses};
 }
 return {programas,proyectar};
})();
if(typeof module!=='undefined')module.exports=OfertaPlaneacion;
