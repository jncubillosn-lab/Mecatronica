'use strict';

/**
 * DAT-01: nueve fuentes académicas independientes; los contratos preliminares
 * no convierten ausencia de oferta en horarios ni grupos imaginarios.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {EntradaAcademica} = require('../js/entrada.js');
const identidad = require('../js/identidad.js');
const programas = require('../js/programas.js');
const {aplicarAjustes} = require('../scripts/aplicar-ajustes-academicos.js');
const raiz = path.resolve(__dirname, '..');
const leer = p => JSON.parse(fs.readFileSync(path.join(raiz,p), 'utf8'));
const ids = Object.keys(identidad.catalogo);
assert.equal(ids.length,9);
assert.deepEqual(Object.keys(programas.fuentes).sort(), ids.sort());
const esperado = {
 agricola:[66,61,0,0], civil:[66,60,0,0], electrica:[65,54,0,0],
 electronica:[63,56,23,93], industrial:[67,49,34,20],
 mecanica:[59,58,59,417], quimica:[72,63,29,54], sistemas:[96,55,0,0]
};
const ofertaDocumentada = new Set(['electronica','industrial','mecanica','quimica']);
for(const id of ids){
 const ruta = programas.fuentePara(id);
 assert.equal(ruta, 'datos/programas/'+id+'/academico.json');
 const data = leer(ruta);
 assert.equal(data.versionEsquema,1);
 assert.equal(data.programa.id,id);
 assert(new Set(data.malla.map(p=>p.id)).size===data.malla.length);
 const posiciones = new Set(data.malla.map(p=>p.id));
 const componentes = new Set(data.componentes.map(c=>c.id));
 for(const p of data.malla){
   assert(p.id.startsWith(id+':pos:') || id==='mecatronica');
   assert(Number.isInteger(p.semestre) && p.semestre>=0);
   assert(p.creditos==null || Number.isFinite(p.creditos));
   assert(!p.componente || componentes.has(p.componente));
 }
 for(const r of data.requisitos?.prerrequisitos || []){
   assert(posiciones.has(r.desde)&&posiciones.has(r.hasta),
     'Referencia de prerrequisito inexistente: '+id);
 }
 for(const r of data.requisitos?.minimosCreditos || []){
   assert(posiciones.has(r.destino),'Destino de créditos inexistente: '+id);
   assert((r.componentes||[]).every(c=>componentes.has(c)));
 }
 const proyeccion=new EntradaAcademica(data).generarEscenarioBase();
 assert.equal(proyeccion.malla.length,data.malla.length);
 assert.equal(proyeccion.programa.id,id);
 if(id!=='mecatronica'){
   assert.deepEqual([data.catalogo.length,data.malla.length,
     data.oferta.length,data.agrupaciones.length],esperado[id]);
   const idsAgrupaciones=data.agrupaciones.map(g=>g.id);
   assert.equal(new Set(idsAgrupaciones).size,idsAgrupaciones.length,
     'Agrupaciones duplicadas: '+id);
   for(const g of data.agrupaciones){
     assert(posiciones.has(g.posicionId),'Agrupación sin malla: '+id);
     assert(g.componentes?.length>0,'Sin componentes: '+id);
     const dias=new Set(data.configuracion.calendario.dias.map(d=>d.id));
     for(const c of g.componentes)for(const b of c.bloques||[]){
       assert(dias.has(b.dia),'Día fuera de calendario: '+id);
       assert(/^\d{2}:\d{2}$/.test(b.inicio)&&/^\d{2}:\d{2}$/.test(b.fin),
         'Franja inválida: '+id);
     }
   }
   assert.equal(proyeccion.gr.length,data.agrupaciones.length);
   if(ofertaDocumentada.has(id)){
     assert(data.oferta.length>0&&data.agrupaciones.length>0,
       'Falta oferta verificada: '+id);
     assert(proyeccion.bl.length>0,'No aparecen los bloques: '+id);
     const revision=leer('data/programas/'+id+'/revision-oferta-2026.json');
     assert.equal(revision.programa,id);
     assert(Array.isArray(revision.alertas));
     assert(Array.isArray(revision.condicionesPrerrequisitosPendientes));
   } else {
     assert.deepEqual(data.oferta,[],'No se debe inventar oferta: '+id);
     assert.deepEqual(data.agrupaciones,[],'No se deben inferir grupos: '+id);
     assert.deepEqual(proyeccion.bl,[]);
   }
 }
 const ajuste=leer('data/programas/'+id+'/ajustes.json');
 assert.equal(ajuste.versionAjustes,1);
 assert.equal(ajuste.programaId,id);
 assert(Array.isArray(ajuste.ajustes));
 if (['mecanica', 'quimica', 'electronica'].includes(id)) {
   const horarios = [
     {dia: 'L', inicio: '14:00', fin: '16:00'},
     {dia: 'X', inicio: '14:00', fin: '16:00'}
   ];
   const actividades = data.oferta.filter(o => o.codigoAsignatura === '2024045')
     .flatMap(o => o.actividades);
   const grupos = actividades.flatMap(a => a.grupos);
   assert.deepEqual(grupos.map(g => g.id), ['1'], 'Oferta única de TPI en ' + id);
   assert.deepEqual(grupos[0].horarios, horarios);
   const prefijo = actividades[0].id + ':G';
   const agrupacionesTpi = data.agrupaciones.filter(g =>
     g.componentes.some(c => c.id.startsWith(prefijo)));
   assert.equal(agrupacionesTpi.length, id === 'quimica' ? 0 : 1, 'Agrupaciones de TPI en ' + id);
   for (const grupo of agrupacionesTpi) {
     assert.equal(grupo.etiqueta, 'G1');
     assert.deepEqual(grupo.componentes.map(c => c.id), [prefijo + '1']);
     assert.deepEqual(grupo.componentes[0].bloques.map(({dia, inicio, fin}) =>
       ({dia, inicio, fin})), horarios);
   }
   assert(ajuste.ajustes.some(a => a.id === 'tpi-horario-grupo-unico'));
   assert.deepEqual(aplicarAjustes(data, ajuste).cambios, []);
 } else if (id !== 'mecatronica') {
   assert.deepEqual(ajuste.ajustes, []);
 }
}
// Regresión del contrato de Mecánica con la actualización departamental sobre la referencia anterior.
const mecanica=leer('datos/programas/mecanica/academico.json');
const suma={B:0,C:0,L:0,N:0};
for(const p of mecanica.malla)suma[p.componente]+=p.creditos;
assert.deepEqual(suma,{B:58,C:86,L:36,N:12});
assert.equal(mecanica.requisitos.prerrequisitos.length,43);
assert.equal(new Set(mecanica.requisitos.prerrequisitos.map(r=>r.desde+'|'+r.hasta)).size,43);
assert.equal(mecanica.programa.planId,'acuerdo-10-2023');
const indiceMecanica=new Map(mecanica.malla.map(p=>[p.codigoAsignatura,p.id]));
const arista=(desde,hasta)=>mecanica.requisitos.prerrequisitos.some(r=>
  r.desde===indiceMecanica.get(desde)&&r.hasta===indiceMecanica.get(hasta));
assert(!arista('1000004-B','1000003-B'));
assert(arista('1000003-B','1000007-B'));
assert(arista('1000005-B','1000007-B'));
assert(arista('2017265','2024045'));
assert.deepEqual(mecanica.requisitos.minimosCreditos,[
  {destino:indiceMecanica.get('2024045'),minimo:47,componentes:['C']},
  {destino:indiceMecanica.get('2017275'),minimo:65,componentes:['C']},
  {destino:indiceMecanica.get('2017295'),minimo:69,componentes:['C']}
]);
const conocidos=new Set(mecanica.malla.map(p=>p.id));
const optativas=mecanica.malla.filter(p=>!p.codigoAsignatura&&p.caracter==='opt');
const termicas=optativas.filter(p=>p.componente==='C');
const fisicas=optativas.filter(p=>p.componente==='B');
assert.deepEqual(termicas.map(p=>p.semestre),[7,8]);
assert.deepEqual(fisicas.map(p=>p.semestre),[3,5]);
for (const p of termicas){
  assert.match(p.nota,/Turbomaquinaria/);
  assert.deepEqual(mecanica.requisitos.prerrequisitos.filter(r=>r.hasta===p.id),[
    {desde:indiceMecanica.get('2017262'),hasta:p.id,metodo:'Acuerdo 10 de 2023, art. 1'}
  ]);
}
for (const p of fisicas){
  assert.match(p.nota,/Física de Radiaciones: Matemáticas Básicas/);
  assert(!mecanica.requisitos.prerrequisitos.some(r=>r.hasta===p.id));
}
for(const r of mecanica.requisitos.prerrequisitos){
  assert(conocidos.has(r.desde)&&conocidos.has(r.hasta));
}
const gruposMecanica=mecanica.oferta.flatMap(a=>a.actividades.flatMap(t=>t.grupos));
assert.equal(mecanica.procedencia.oferta.periodo,null);
assert.equal(new Set(mecanica.oferta.map(o=>o.codigoAsignatura)).size,59);
assert.equal(mecanica.oferta.filter(o=>o.periodo==='2027-1').length,29);
assert.deepEqual(mecanica.oferta.filter(o=>o.periodo==='2026-2').map(o=>o.codigoAsignatura).sort(),
  ['1000001-B','1000002-B','1000003-B','1000004-B','1000005-B','1000006-B','1000007-B','1000013-B','1000017-B','1000018-B','1000019-B','1000020-B','1000021-B','1000024-B','1000044-B','1000045-B','1000046-B','1000047-B','1000052-B','1000053-B','2015702','2015703','2015734','2015970','2016506','2017266','2024045']);
assert.equal(gruposMecanica.length,634);
assert.equal(gruposMecanica.filter(g=>g.horarios.length===0).length,34);
assert.equal(mecanica.agrupaciones.filter(g=>g.analizable!==false).length,80);
assert.equal(mecanica.agrupaciones.filter(g=>g.analizable===false).length,337);
assert.deepEqual(mecanica.exclusionesAgrupacion.map(x=>x.codigoAsignatura).sort(),
  ['2015942','2017262','2017266','2017274','2017293']);
const ofertaComun = leer('datos/programas/mecatronica/academico.json').oferta;
for (const codigo of ['1000003-B','1000004-B','1000006-B','1000005-B','1000007-B','1000017-B','1000018-B','1000019-B','1000021-B','1000020-B','2015702','2015703','1000044-B','1000045-B','1000049-B','1000046-B','1000050-B','1000052-B','1000053-B','1000047-B','1000051-B','1000002-B','1000001-B','2015970','1000024-B','1000013-B','2015734']) {
  const destino = mecanica.oferta.find(o => o.codigoAsignatura === codigo);
  const fuente = ofertaComun.find(o => o.codigoAsignatura === codigo);
  assert.deepEqual(destino.actividades, fuente.actividades, codigo + ' conserva todos sus grupos y franjas');
  assert.notEqual(destino.periodo, '2027-1');
}
for (const [i, posicion] of mecanica.malla.filter(p => p.componente === 'N').entries()) {
  assert.equal(posicion.codigoAsignatura, `${1000044 + i}-B`);
  const consultas = mecanica.agrupaciones.filter(g => g.posicionId === posicion.id);
  assert(consultas.length > 0 && consultas.every(g => g.analizable === false));
}
const transferencia=mecanica.oferta.find(o=>o.codigoAsignatura==='2017262');
assert.equal(transferencia.actividades.flatMap(a=>a.grupos).find(g=>g.id==='1M').cuposDisponibles,9);
const electronica=mecanica.oferta.find(o=>o.codigoAsignatura==='2017260');
const magistral=electronica.actividades.flatMap(a=>a.grupos).find(g=>g.id==='1M');
assert.equal(magistral.profesor.split(' / ').length,2);
assert.equal(magistral.horarios.length,2);
for(const c of ['2017278','2017265'])
  assert.equal(mecanica.malla.find(x=>x.codigoAsignatura===c).componente,'C');
const revisionMecanica=leer('data/programas/mecanica/revision-prerrequisitos-2026.json');
assert.equal(revisionMecanica.condicionesOriginalesSIA.length,30);
assert.equal(revisionMecanica.evidenciaRelaciones.length,41);
assert.deepEqual(revisionMecanica.porcentajesSinConversionAReglaDeCreditos
  .map(r=>r.porcentajePlan),[55,75,80]);
assert.equal(programas.contextoSinDatos('civil').sinDatos,true,
 'El estado sin fuente sigue disponible como estado visual futuro');
console.log('OK: nueve contratos aislados; cuatro ofertas verificadas sin inferir combinaciones.');
