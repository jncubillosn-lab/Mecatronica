'use strict';

const consultaParams = new URLSearchParams(location.search);
const esPropuesta = consultaParams.get('modo') === 'propuesta';
const programasConsulta = ['mecanica', 'mecatronica'];
const programaConsulta = programasConsulta.includes(consultaParams.get('programa'))
  ? consultaParams.get('programa') : 'mecatronica';
const motorConsulta = window.ProgramasUniversitarios;

// Reuse the existing headers and navigation, limiting this instance to the
// two academic programs of the evaluation.
window.ProgramasUniversitarios = Object.freeze({
  ...motorConsulta,
  cabecera(id) {
    const template = document.createElement('template');
    template.innerHTML = motorConsulta.cabecera(id);
    for (const option of template.content.querySelectorAll('option'))
      if (!programasConsulta.includes(option.value)) option.remove();
    return template.innerHTML;
  }
});

function recibirContexto() {
  if (parent === window || !consultaParams.has('integrada')) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      removeEventListener('message', recibir);
      reject(new Error('El prototipo no respondió a la vista académica.'));
    }, 6000);
    function recibir(event) {
      if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'consulta-prototipo') return;
      clearTimeout(timer);
      removeEventListener('message', recibir);
      resolve(event.data);
    }
    addEventListener('message', recibir);
    parent.postMessage({type:'consulta-lista', programa:programaConsulta}, location.origin);
  });
}

const firmaBloque = (dia, inicio, fin) => [dia, inicio, fin].join('|');
const firmaParte = bloques => bloques.map(b => firmaBloque(b.dia,b.inicio,b.fin)).sort().join(';');
const firmaGrupo = slots => slots.map(s => firmaBloque(s.day,s.start,s.end)).sort().join(';');

/**
 * Complementa únicamente posiciones identificadas por código. Conserva las
 * agrupaciones aprobadas y agrega la referencia experimental como consulta
 * cuando no hay una agrupación analizable para actividades múltiples.
 */
function prepararReferencia(contrato, cursos) {
  const enlace = new Map();
  const porCodigo = new Map(cursos.map(c => [c.code,c]));
  for (const pos of contrato.malla) {
    const curso = porCodigo.get(pos.codigoAsignatura);
    if (!curso) continue;
    // A repeated curriculum position keeps its own documented grouping.
    const repetida = contrato.malla.some(otra => otra !== pos && otra.codigoAsignatura === pos.codigoAsignatura);
    const partes = new Map(contrato.agrupaciones.filter(a => a.posicionId === pos.id)
      .flatMap(a => a.componentes.map(p => [p.id,p])));
    for (const grupo of curso.activities.flatMap(a => a.groups.map(g => ({...g,tipo:a.kind})))) {
      const exacto = partes.get(grupo.activityId + ':G' + grupo.id.replace(/^G/i,''));
      const candidatos = [...partes.values()].filter(p =>
        p.id.endsWith(':G' + grupo.id.replace(/^G/i,'')) &&
        grupo.slots.length && firmaParte(p.bloques) === firmaGrupo(grupo.slots));
      let parte = exacto || (candidatos.length === 1 ? candidatos[0] : null);
      if (!parte && !repetida && !candidatos.length) {
        // An activity present in the contract but with a different
        // timetable belongs to that source. Avoid duplicating its group.
        const sufijo = ':G' + grupo.id.replace(/^G/i,'');
        if ([...partes.keys()].some(id => id.endsWith(sufijo) && !id.startsWith('prototipo:'))) continue;
        const id = 'prototipo:' + grupo.key;
        parte = {id,bloques:grupo.slots.map(s => ({
          dia:s.day,inicio:s.start,fin:s.end,nota:[s.room,grupo.period].filter(Boolean).join(' · ')
        }))};
        contrato.agrupaciones.push({
          id:pos.id+'|'+id,posicionId:pos.id,etiqueta:'G'+grupo.id.replace(/^G/i,'')+' · '+grupo.tipo+' · '+(grupo.period||'referencia'),
          componentes:[parte],analizable:curso.activities.length === 1 && parte.bloques.length > 0,
          procedencia:grupo.period||'referencia del prototipo'
        });
      }
      if (!parte) continue;
      if (!enlace.has(grupo.key)) enlace.set(grupo.key,[]);
      enlace.get(grupo.key).push({pos:pos.id,parte,grupo});
    }
  }
  return enlace;
}

/** Projects only verified identities onto a copy of the existing scenario. */
function proyectarPropuesta(base, contrato, enlace, cambios, lector) {
  const propuesto = clone(base);
  let aplicados = 0;
  const pendientes = [];
  for (const [key,cambio] of Object.entries(cambios)) {
    const pares = enlace.get(key) || [];
    let aplicado = false;
    for (const {pos,parte,grupo} of pares) {
      const cierre = cambio.capacity !== undefined && cambio.capacity <= (grupo.enrolled ?? 0);
      if (cierre) {
        const refs = new Set(contrato.agrupaciones.filter(a => a.posicionId === pos &&
          a.componentes.some(p => p.id === parte.id)).map(a => a.id));
        for (const g of propuesto.grupos) if (refs.has(g.ref)) { g.on = false; aplicado = true; }
      }
      if (!cambio.slots || firmaGrupo(cambio.slots) === firmaGrupo(grupo.slots) ||
          firmaParte(parte.bloques) !== firmaGrupo(grupo.slots)) continue;
      parte.bloques.forEach((bloque,i) => {
        const id = [pos,parte.id,i].join("\u0001");
        const posOriginal = grupo.slots.findIndex(s => firmaBloque(s.day,s.start,s.end) ===
          firmaBloque(bloque.dia,bloque.inicio,bloque.fin));
        const horario = cambio.slots[posOriginal];
        for (const b of propuesto.bloques) {
          if (b.ref !== id && !(b.ref?.startsWith(pos+'\u0001') && b.ref.endsWith('\u0001'+parte.id+'\u0001'+i))) continue;
          Object.assign(b,{d:horario.day,s:lector.hora(horario.start),e:lector.hora(horario.end),o:horario.room||''});
          aplicado = true;
        }
      });
    }
    if (aplicado) aplicados++;
    else if (cambio.slots && (!pares.length || pares.some(x => firmaGrupo(x.grupo.slots) !== firmaGrupo(cambio.slots))))
      pendientes.push(key);
  }
  return {propuesto,aplicados,pendientes};
}

(async function iniciarConsulta() {
  const estado = document.getElementById('estado-consulta');
  try {
    // Snapshot of the corrected offer on main at 3024d4b49d56.
    const ruta = 'prototipo/datos/referencia/' + programaConsulta + '.json';
    const [contexto,respuesta] = await Promise.all([recibirContexto(),fetch(ruta+'?v=1.1.23')]);
    if (!respuesta.ok) throw new Error('HTTP '+respuesta.status);
    const contrato = await respuesta.json();
    if (contrato.programa?.id !== programaConsulta) throw new Error('Contrato de otro programa');
    const enlace = prepararReferencia(contrato,contexto?.cursos||[]);
    const lector = new EntradaAcademica(contrato);
    const raw = lector.generarEscenarioBase();
    const base = fromRaw(raw);
    let propuesta;
    if (esPropuesta && contexto) {
      const resultado = proyectarPropuesta(base,contrato,enlace,contexto.cambios,lector);
      propuesta = resultado.propuesto;
      estado.textContent = 'Vista de la propuesta · '+resultado.aplicados+
        (resultado.aplicados===1?' grupo con horario o cierre aplicado.':' grupos con horario o cierre aplicados.')+
        ' Los cupos y departamentos se consultan en Diagnóstico y propuestas.'+
        (resultado.pendientes.length?' Horarios sin correspondencia inequívoca: '+resultado.pendientes.join(', ')+'.':'');
    } else {
      estado.textContent = 'Consulta académica de evaluación · incluye grupos de referencia experimental cuando están identificados.';
    }
    if (!raw.calendario.dias.some(([id]) => id === 'D') &&
        (propuesta||base).bloques.some(b => b.d === 'D')) raw.calendario.dias.push(['D','Domingo','Dom']);
    window.IdentidadUniversitaria.aplicarTema(raw.programa);
    window.CONTEXTO_ACADEMICO = {
      programa:raw.programa,calendario:raw.calendario,opciones:raw.opciones,metadatos:raw.metadatos,
      almacenamiento:{clave:esPropuesta?null:'prototipo:consulta:'+programaConsulta},
      estadoBase:base,estadoInicial:propuesta
    };
    const script = document.createElement('script');
    script.src = 'js/app.js?v=1.1.23';
    script.onerror = () => { estado.textContent = 'No se pudo iniciar la interfaz académica.'; };
    document.body.append(script);
  } catch (error) {
    estado.textContent = 'No se pudo abrir la consulta académica. '+error.message;
  }
})();
