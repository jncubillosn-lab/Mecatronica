'use strict';

/**
 * Interfaz: estado de consulta, escenarios personales y ocho vistas.
 * El motor puro está en js/analisis.js, cargado antes de esta interfaz.
 * No consulta datos académicos originales ni define el algoritmo de choques.
 */
const CONTEXTO = window.CONTEXTO_ACADEMICO;
const SIN_DATOS = !!CONTEXTO?.sinDatos;
if (!CONTEXTO || !CONTEXTO.estadoBase) throw new Error('No existe un contexto académico inicializado');
const OPCIONES = CONTEXTO.opciones;
const PROGRAMA = CONTEXTO.programa;
const METADATOS = CONTEXTO.metadatos;
const CALENDARIO = new CalendarioAcademico(CONTEXTO.calendario);
const DAYS = CALENDARIO.ids();
const DAY_NAMES = Object.fromEntries(DAYS.map(id => [id, CALENDARIO.nombre(id)]));
const DAY_SHORT = Object.fromEntries(DAYS.map(id => [id, CALENDARIO.corto(id)]));
const H_MIN = CALENDARIO.inicio, H_MAX = CALENDARIO.fin;

/* ===== APLICACIÓN: estado, utilidades, cabecera, Inicio, Interferencias, panel lateral ===== */
const KEY = CONTEXTO.almacenamiento.clave;
// Autocompletado para ediciones PERSONALES, no asignaciones institucionales.
// Opción libre: algunas materias pueden tener unidades fuera de estas sugerencias.
const UNIDADES_SUGERIDAS=[
  'Departamento de Ingeniería Civil y Agrícola · Facultad de Ingeniería',
  'Departamento de Ingeniería Eléctrica y Electrónica · Facultad de Ingeniería',
  'Departamento de Ingeniería de Sistemas e Industrial · Facultad de Ingeniería',
  'Departamento de Ingeniería Mecánica y Mecatrónica · Facultad de Ingeniería',
  'Departamento de Ingeniería Química y Ambiental · Facultad de Ingeniería',
  'Facultad de Artes','Facultad de Ciencias','Facultad de Ciencias Agrarias',
  'Facultad de Ciencias Económicas','Facultad de Ciencias Humanas',
  'Facultad de Derecho, Ciencias Políticas y Sociales','Facultad de Enfermería',
  'Facultad de Medicina','Facultad de Medicina Veterinaria y de Zootecnia',
  'Facultad de Odontología'
];
const SIN_UNIDAD='__sin_unidad__';

const puedePlanear=typeof OfertaPlaneacion!=='undefined'&&OfertaPlaneacion.programas.includes(PROGRAMA.id);
const PAGES_ORDER = [...window.ProgramasUniversitarios.paginas,...(puedePlanear?
  [['docentes','Profesores'],['primer','Primer semestre'],['propuestas','Diagnóstico y propuestas'],['espacio','Espacio personal']]:[])];
let planeacion=null, cargaPlaneacion=null, errorPlaneacion='';
function solicitarPlaneacion(){
  if(!puedePlanear||planeacion||cargaPlaneacion||errorPlaneacion)return;
  const otro=OfertaPlaneacion.programas.find(id=>id!==PROGRAMA.id);
  cargaPlaneacion=fetch(window.ProgramasUniversitarios.fuentePara(otro)+'?v=1.2.4').then(r=>{
    if(!r.ok)throw Error('HTTP '+r.status);
    return r.json();
  }).then(contrato=>{
    if(contrato.programa.id!==otro)throw Error('Contrato de otro programa');
    const db=OfertaPlaneacion.programas.map(id=>OfertaPlaneacion.proyectar(id===otro?contrato:CONTEXTO.contrato));
    planeacion=crearPlaneacion(db,{refrescar(){render();if($('#guardar-dialog')?.open)contenidoGuardar();},
      abrir:go,mostrarPropuesta:aplicarPropuestaDePlaneacion,contenidoInformeCambios,datosInformeCambios});
  }).catch(error=>{errorPlaneacion=error.message;}).finally(()=>{cargaPlaneacion=null;render();if($('#guardar-dialog')?.open)contenidoGuardar();});
}
function paginaPlaneacion(id){
  solicitarPlaneacion();
  if(planeacion)return planeacion.vista(id);
  return '<p role="status">'+(errorPlaneacion?'No se pudo cargar la planeación: '+esc(errorPlaneacion):'Cargando oferta para la planeación…')+'</p>';
}
function contenidoGuardar(){
  const dialog=$('#guardar-dialog');
  if(!dialog)return;
  dialog.innerHTML='<h2 id="guardar-titulo">Guardar escenario</h2><div class="row">'+
    '<button class="btn" data-act="export">Descargar escenario académico</button>'+
    '<button class="btn" data-act="guardar-cerrar">Cerrar</button></div>'+
    (puedePlanear?paginaPlaneacion('biblioteca'):'');
}
/** Aplica horarios y cierres identificados al escenario personal, preservando S0. */
function aplicarPropuestaDePlaneacion(cambios,grupos){
  if(!confirm('¿Aplicar los horarios y cierres identificados al escenario personal de '+PROGRAMA.nombre+'?'))return;
  const contrato=CONTEXTO.contrato, lector=new EntradaAcademica(contrato);
  let aplicados=0;
  for(const [key, cambio] of Object.entries(cambios)){
    const grupo=grupos[key];if(!grupo)continue;
    const indicio=grupo.activityId+':G'+grupo.id.replace(/^G/i,'');
    const posiciones=new Set(contrato.malla.filter(p=>p.codigoAsignatura===grupo.code).map(p=>p.id));
    let aplicado=false;
    for(const agrupacion of contrato.agrupaciones.filter(a=>posiciones.has(a.posicionId))){
      for(const parte of agrupacion.componentes.filter(p=>p.id===indicio)){
        if(cambio.capacity!==undefined&&cambio.capacity<=(grupo.enrolled??0)){
          const g=S.grupos.find(g=>g.ref===agrupacion.id);
          if(g){g.on=false;aplicado=true;}
        }
        if(!cambio.slots)continue;
        parte.bloques.forEach((b,i)=>{
          const original=grupo.slots.findIndex(s=>s.day===b.dia&&s.start===b.inicio&&s.end===b.fin);
          const horario=cambio.slots[original];
          if(!horario||!DAYS.includes(horario.day))return;
          const ref=[agrupacion.posicionId,...(agrupacion.componentes.length>2?[agrupacion.etiqueta]:[]),parte.id,i].join('\u0001');
          const bloque=S.bloques.find(x=>x.ref===ref);
          if(bloque){Object.assign(bloque,{d:horario.day,s:lector.hora(horario.start),e:lector.hora(horario.end)});aplicado=true;}
        });
      }
    }
    if(aplicado)aplicados++;
  }
  commit();
  go('inter');
  toast('Grupos aplicados: '+aplicados+' de '+Object.keys(cambios).length+'.');
}

// S0 = referencia reconstruida desde el contrato; S = copia editable personal.
// Mantener separadas estas identidades al importar, guardar y restablecer.
let S0 = clone(CONTEXTO.estadoBase), S = clone(S0), restored = false, datosGuardados = null;
// Sin grupos en el contrato no significa ausencia institucional de choques.
// No altera el motor: solo impide presentar cálculos sin muestra como 0 real.
const SIN_GRUPOS_CARGADOS = !SIN_DATOS && S0.grupos.length === 0;
try {
  const texto = !SIN_DATOS && KEY ? localStorage.getItem(KEY) : null;
  if (texto) {
    const o = JSON.parse(texto);
    if (EscenarioPersonal.esFormatoVigente(o)) datosGuardados = o;
  }
} catch (e) { /* la herramienta funciona sin almacenamiento */ }
/**
 * El escenario personal vigente contiene diferencias sobre S0. El archivo
 * no constituye una segunda entrada académica ni modifica la referencia.
 */
function recuperarEscenarioGuardado(archivo, almacenadoLocalmente = false) {
  return EscenarioPersonal.recuperar(S0, archivo, CALENDARIO, almacenadoLocalmente);
}
if (datosGuardados) {
  try {
    S = recuperarEscenarioGuardado(datosGuardados, true);
    restored = true;
  } catch (e) {
    console.error('No se pudo cargar el escenario personal:', e);
    S = clone(S0);
  }
}
// R: resultados completos del escenario S; R0: referencia S0.
 // RV/RV0 son proyecciones filtradas de esos resultados, nunca nuevas
 // fuentes ni ediciones persistentes. La vista puede mostrar menos que S.
// RV/RV0 son consultas filtradas y NUNCA reemplazan al escenario S/S0.
const RESULTADO_SIN_DATOS=()=>({
  names:[],pairs:[],stats:[],st:{},levels:[],totalPairs:0,
  totalClash:0,totalCombos:0,groupClash:new Map(),groupsOf:{},
  allGroupsOf:{},gBlocks:{},closure:{}
});
let R = SIN_DATOS?RESULTADO_SIN_DATOS():compute(S);
let R0 = SIN_DATOS?RESULTADO_SIN_DATOS():compute(S0);

/**
 * Estado TRANSITORIO de navegación, selección y paneles. Se distingue de S:
 * los filtros de visualización no se persistirán como cambios académicos.
 */
const ui = {
  page: 'inicio',
  componentes: new Set(PlanCurricular.componentesConsulta(OPCIONES.componentesComparables || [])),
  unidad: '', // filtro de vista, nunca edición del contrato
  inter: { view: 'lista', grav: new Set(), sems: new Set(), asig: '', soloChoque: true, q: '', sort: 'idx' },
  asig: { sort: 'idx', open: null },
  grp: { sel: null },
  hor: { a: S.asg.includes(OPCIONES.asignaturaInicial) ? OPCIONES.asignaturaInicial : S.asg[0], comp: null, ov: [] },
  heat: { off: new Set() }, // asignaturas excluidas del mapa; por defecto entran todas
  demanda: { orden:'porGrupo', semestre:'', seleccion:'', puntoActivo:'', sinDato:false, vistaEjemplo:false, metricaMalla:'porGrupo', confirmarEjemplo:false, confirmarBorrar:false },
  malla: { sel: null, edges: 'all', soloHor: false, zoom: 1, ampliado: false,
    libres: true, equilibrar: true, libresFijas: new Set(), ubicacionesLibres: new Map() },
  drawer: null, // {type:'pair', key, ga, gb} | {type:'cambios'}
};

/* El filtro es solo de visualización: grupos, horarios, malla y escenarios se conservan. */
let RV, RV0;
/**
 * Recalcula resultados de CONSULTA para los componentes seleccionados.
 * Se aplica a copias superficiales con `asg` filtrada; no se borran grupos,
 * ni bloques, ni ediciones personales de S o S0.
 */
/**
 * Los filtros globales limitan CONSULTAS, nunca modifican el escenario.
 * Unidad desconocida permanece vacía: no se infiere desde el profesor.
 */
function pasaFiltros(m) {
  return !!m && ui.componentes.has(m.comp || '') &&
    (!ui.unidad || (ui.unidad===SIN_UNIDAD ? !m.unidad : m.unidad===ui.unidad));
}
function nombresVisibles(estado, candidatos=estado.asg) {
  const indice=new Map(estado.malla.map(m=>[m.n,m]));
  return candidatos.filter(n=>pasaFiltros(indice.get(n)));
}
function actualizarVistaComponentes() {
  const nombres=nombresVisibles(S),seleccion=new Set(nombres);
  RV=SIN_DATOS?RESULTADO_SIN_DATOS():compute({...S,asg:nombres});
  // Misma selección de asignaturas contra la referencia, aunque la unidad
  // solo se haya registrado como modificación personal en S.
  RV0=SIN_DATOS?RESULTADO_SIN_DATOS():compute({...S0,asg:S0.asg.filter(n=>seleccion.has(n))});
}
actualizarVistaComponentes();

/* ---------- utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';

// Editor de unidad responsable. No supone relación permanente con un docente;
// admite datos incompletos y una opción fuera del autocompletado.
function editorUnidad(nombre) {
  const m=S.malla.find(x=>x.n===nombre);
  if(!m)return '';
  return `<div class="unidad-editor"><label>Departamento / facultad responsable</label><input type="text" list="unidades-academicas" data-chg="unidad-asig" data-n="${esc(nombre)}" value="${esc(m.unidad||'')}" placeholder="Sin información · elegir o escribir" maxlength="180" aria-label="Unidad responsable de ${esc(nombre)}"><span class="hint">Dato opcional del escenario; no se deduce del docente.</span></div>`;
}

const planActual = () => new PlanCurricular(S);
const compName = id => planActual().nombreComponente(id);
const carName = id => planActual().nombreCaracter(id);
const creditRuleFor = n => planActual().requisitoCreditos(n);
const creditStatus = (m, r) => planActual().evaluarCreditos(m, r);
function creditRequirementNote(m) {
  const r = creditRuleFor(m.n);
  if (!r) return m.nota ? '<div class="note">' + esc(m.nota) + '.</div>' : '';
  const q = creditStatus(m, r);
  const which = (r.componentes || []).map(compName).join(' + ') || 'sin especificar';
  // Si no hay información suficiente, se presenta únicamente la regla conocida,
  // sin total parcial ni aviso de inconsistencia.
  if (q.unknown) return '<div class="note"><b>Requisito mínimo:</b> ' + r.min + ' créditos. Se cuentan: ' + esc(which) + '.</div>';
  const statement = q.low ? 'Inconsistencia en la distribución por semestres: faltan ' + (r.min - q.total) + ' créditos.' : 'No se detecta inconsistencia en la distribución por semestres.';
  return '<div class="note ' + (q.low ? 'heat' : '') + '"><b>Requisito mínimo:</b> ' + r.min + ' créditos. <span>Se cuentan: ' + esc(which) + '.</span><div style="margin-top:5px">Créditos anteriores: <b>' + q.total + '</b>. ' + esc(statement) + '</div><small style="display:block;margin-top:6px">Comprobación de distribución curricular, no de asignaturas aprobadas por un estudiante.</small></div>';
}
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const fmtB = b => `${DAY_SHORT[b.d]} ${b.s}–${b.e}`;
const heatBg = t => `color-mix(in srgb,var(--heat) ${Math.round(Math.min(1, Math.sqrt(t)) * 92)}%,var(--surface2))`;
const nextId = () => S.bloques.reduce((m, b) => Math.max(m, b.id), 0) + 1;
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
function dlt(now, before, d = 0, lowerBetter = true) {
  const diff = +(now - before).toFixed(6);
  if (Math.abs(diff) < 1e-9) return '';
  const good = lowerBetter ? diff < 0 : diff > 0;
  return `<span class="delta ${good ? 'down' : 'up'}" title="Antes: ${d ? pct(before, d) : before}">${d ? (diff > 0 ? '+' : '−') + Math.abs(diff * 100).toFixed(d) + ' pp' : signed(diff)}</span>`;
}
function toast(msg) {
  /* aviso accesible */
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 4200);
}
/**
 * Persistencia local: solo `{tipo,version,cambios}` generados por
 * EscenarioPersonal.empaquetar(S0,S), no otra fuente académica ni un S0 nuevo.
 * No depende del servidor ni altera el archivo normalizado.
 */
function save() {
  if(SIN_DATOS) return;
  try { localStorage.setItem(KEY, JSON.stringify(EscenarioPersonal.empaquetar(S0, S))); }
  catch (e) { /* El escenario funciona sin almacenamiento. */ }
}

/**
 * Consolida una acción VOLUNTARIA de edición en S: recalcula R y RV,
 * guarda el delta personal y actualiza la interfaz. No es un commit de Git
 * ni debe llamarse desde filtros que solo cambian la selección de consulta.
 */
function commit(extraMsg) {
  if(SIN_DATOS) return;
  const prev = R; R = compute(S); actualizarVistaComponentes(); save();
  const flips = [];
  R.pairs.forEach(p => { const q = prev.pairs.find(x => x.key === p.key); if (q && q.enRango !== p.enRango && (p.clash || q.clash)) flips.push(`${p.A} ⇄ ${p.B} ${p.enRango ? 'ahora cuenta' : 'deja de contar'}`); });
  const msg = [extraMsg, flips.slice(0, 2).join(' · ') + (flips.length > 2 ? ` (+${flips.length - 2} más)` : '')].filter(Boolean).join(' — ');
  render();
  if (msg) toast(msg);
}

/* ---------- diferencias respecto a la fuente inicial del programa ---------- */
/**
 * Resumen legible de cambios para paneles de la UI. La representación
 * persistida/autoritativa de las ediciones es EscenarioPersonal.diferencias,
 * no las etiquetas de esta función.
 */
function changes() {
  const out = [];
  if (S.params.dists.join() !== S0.params.dists.join()) out.push(['Parámetro', `Distancia entre semestres: ${distNames(S0.params.dists)} → ${distNames(S.params.dists)}`]);
  if (S.params.indirect !== S0.params.indirect) out.push(['Parámetro', `Excluir prerrequisitos indirectos: ${S0.params.indirect ? 'sí' : 'no'} → ${S.params.indirect ? 'sí' : 'no'}`]);
  S.malla.forEach(m => { const o = S0.malla.find(x => x.n === m.n); if (!o) out.push(['Malla', `Asignatura nueva: ${m.n} (sem ${m.s})`]); else { if (o.s !== m.s) out.push(['Semestre', `${m.n}: semestre ${o.s} → ${m.s}`]); if (o.cr !== m.cr) out.push(['Créditos', `${m.n}: ${o.cr} → ${m.cr} créditos`]); if (o.comp !== m.comp) out.push(['Tipología', `${m.n}: ${compName(o.comp)} → ${compName(m.comp)}`]); if (o.car !== m.car) out.push(['Tipología', `${m.n}: ${carName(o.car) || '—'} → ${carName(m.car) || '—'}`]); if ((o.unidad||'') !== (m.unidad||'')) out.push(['Unidad', `${m.n}: ${o.unidad||'Sin información'} → ${m.unidad||'Sin información'}`]); } });
  for (const m of S.malla) {
    const opcion = PlanCurricular.optativa(m);
    if (opcion) out.push(['Optativa', `${m.tituloOptativa}: ${opcion.nombre}`]);
  }
  const semestresOrdenados = new Set(S.malla.filter(m => m.orden != null).map(m => m.s));
  for (const semestre of semestresOrdenados) out.push(['Malla', `Orden personal del semestre ${semestre}`]);
  const pk = p => p.r + ' → ' + p.t;
  const a0 = new Set(S0.pre.map(pk)), a1 = new Set(S.pre.map(pk));
  a1.forEach(k => { if (!a0.has(k)) out.push(['Prerrequisito', `Agregado: ${k}`]); });
  a0.forEach(k => { if (!a1.has(k)) out.push(['Prerrequisito', `Quitado: ${k}`]); });
  S.asg.forEach(n => { if (!S0.asg.includes(n)) out.push(['Asignatura', `Se agregó al análisis: ${n}`]); });
  S0.asg.forEach(n => { if (!S.asg.includes(n)) out.push(['Asignatura', `Se quitó del análisis: ${n}`]); });
  const gk = g => g.a + '·' + g.g;
  const g0 = new Map(S0.grupos.map(g => [gk(g), g])), g1 = new Map(S.grupos.map(g => [gk(g), g]));
  g1.forEach((g, k) => { const o = g0.get(k); if (!o) out.push(['Grupo', `Nuevo grupo ${g.a} ${g.g}`]); else { if (o.on !== g.on) out.push(['Grupo', `${g.a} ${g.g}: ${g.on ? 'se vuelve a ofertar' : 'se deja de ofertar'}`]); if (o.c1 !== g.c1 || o.c2 !== g.c2) out.push(['Grupo', `${g.a} ${g.g}: componentes cambiaron`]); } });
  g0.forEach((g, k) => { if (!g1.has(k)) out.push(['Grupo', `Grupo eliminado: ${g.a} ${g.g}`]); });
  const b0 = new Map(S0.bloques.map(b => [b.id, b])), b1 = new Map(S.bloques.map(b => [b.id, b]));
  b1.forEach((b, id) => { const o = b0.get(id); if (!o) out.push(['Horario', `${b.a} · ${b.c}: nuevo bloque ${fmtB(b)}`]); else if (o.d !== b.d || o.s !== b.s || o.e !== b.e) out.push(['Horario', `${b.a} · ${b.c}: ${fmtB(o)} → ${fmtB(b)}`]); else if (o.c !== b.c) out.push(['Horario', `${b.a}: componente ${o.c} → ${b.c}`]); });
  b0.forEach((b, id) => { if (!b1.has(id)) out.push(['Horario', `${b.a} · ${b.c}: bloque quitado (${fmtB(b)})`]); });
  // Una encuesta es una anotación personal separada, nunca un cambio académico.
  if (JSON.stringify(S.demanda??null)!==JSON.stringify(S0.demanda??null))
    out.push(['Demanda', 'Datos de preinscripción: '+(S.demanda?.solicitudes?.length||0)+' asignaturas registradas'+(S.demanda?.simulado?' (simulación)':'')]);
  return out;
}
function pairDeltas() {
  const out = [];
  RV.pairs.forEach(p => {
    const q = RV0.pairs.find(x => x.key === p.key);
    const before = q && q.enRango ? q : null, now = p.enRango ? p : null;
    const bi = before ? before.idx : 0, ni = now ? now.idx : 0;
    const bc = before ? before.clash : 0, nc = now ? now.clash : 0;
    if (Math.abs(bi - ni) > 1e-9 || bc !== nc || (before ? 1 : 0) !== (now ? 1 : 0)) out.push({ p, q, bi, ni, bc, nc });
  });
  out.sort((x, y) => Math.abs(y.ni - y.bi) - Math.abs(x.ni - x.bi));
  return out;
}

/* ---------- cabecera ---------- */
function resetLabel(long) { return ui.confirmReset ? '¿Seguro? Clic otra vez' : (long ? 'Restablecer a datos de referencia' : 'Restablecer'); }
function renderTop() {
  const modoClaro = typeof TemaVisual !== 'undefined' && TemaVisual.actual() === 'light';
  const nChg = changes().length;
  const estado = nChg ? `Escenario personal · ${nChg} cambio${nChg === 1 ? '' : 's'}`
    : SIN_DATOS ? 'Sin datos académicos' : 'Datos de referencia';
  const nav = PAGES_ORDER.map(([id, nombre]) => [
    id, `<button type="button" data-act="nav" data-p="${id}" ${ui.page === id ? 'aria-current="page"' : ''}>${nombre}</button>`
  ]);
  const enlaces = new Map(nav);
  const grupo = (id, nombre, paginas) => {
    const actual = paginas.includes(ui.page);
    return `<details class="cab-desplegable" id="${id}">
      <summary id="${id}-boton" class="btn sm ${actual ? 'nav-grupo-activo' : ''}">${nombre}</summary>
      <div class="cab-panel">${paginas.map(p => enlaces.get(p) || '').join('')}</div>
    </details>`;
  };
  return `<div class="top-in">
    ${window.ProgramasUniversitarios.cabecera(PROGRAMA.id)}
    <div class="cab-acciones">
      <details class="cab-desplegable" id="cab-escenario">
        <summary id="cab-escenario-boton" class="btn sm" aria-label="Escenario: ${estado}">${estado}</summary>
        <div class="cab-panel">
          ${nChg ? `<p>Parejas con choque <b class="num">${RV0.totalPairs} → ${RV.totalPairs}</b> ${dlt(RV.totalPairs, RV0.totalPairs)}</p>
            <button id="cab-ver-cambios" class="btn sm" data-act="drawer-cambios">Ver cambios</button>
            <button id="cab-reset" class="btn sm danger" data-act="reset">${resetLabel(true)}</button>` : ''}
          <button class="btn sm" data-act="guardar-abrir" ${SIN_DATOS?'disabled':''}>Descargar escenario</button>
          <button class="btn sm" data-act="import" ${SIN_DATOS?'disabled':''}>Cargar escenario</button>
        </div>
      </details>
      ${nChg ? '<button class="btn sm" data-act="guardar-abrir">Descargar escenario</button>' : ''}
      <button type="button" class="btn sm tema-toggle" data-act="tema-cambiar"
        aria-label="${!modoClaro?'Activar modo claro':'Activar modo oscuro'}"
        aria-pressed="${modoClaro}">${!modoClaro?'☀ Modo claro':'☾ Modo oscuro'}</button>
      <input type="file" id="file-in" accept=".json,application/json" class="sr" tabindex="-1">
    </div>
    <button type="button" class="btn sm cab-nav-toggle" id="cab-nav-boton" aria-controls="cab-nav" aria-expanded="false">
      Secciones · ${PAGES_ORDER.find(([id]) => id === ui.page)?.[1] || 'Inicio'}
    </button>
    <nav class="nav" id="cab-nav" aria-label="Secciones">
      ${enlaces.get('inicio')}
      ${grupo('cab-oferta','Oferta',['asig','hor','docentes'])}
      ${grupo('cab-analisis','Análisis',['inter','heat','demanda','propuestas'])}
      ${enlaces.get('malla')}
      ${enlaces.get('primer') || ''}
      ${enlaces.get('espacio') || ''}
    </nav>
  </div>`;
}

/** Controles de consulta compartidos. Su estado vive en ui y no forma parte del escenario. */
function renderFiltrosGlobales() {
  const plan = new PlanCurricular(S);
  const ids = PlanCurricular.componentesConsulta(OPCIONES.componentesComparables || [])
    .filter(id => id !== '' || S.malla.some(m => !m.comp));
  const componentes = ids.map((id, i) => {
    const tipo = plan.componente(id);
    const nombre = tipo?.nombre || (id === '' ? 'Sin clasificar' : id);
    const total = plan.seleccionarPorComponentes(S.asg, [id]).length;
    return `<button type="button" id="filtro-tipologia-${i}" class="component-toggle" data-tipologia="${esc(id)}" data-act="comp-toggle" data-comp="${esc(id)}" aria-pressed="${ui.componentes.has(id)}" ${SIN_DATOS?'disabled':''} title="${SIN_DATOS?'Filtro pendiente de datos académicos':total+' asignaturas de '+nombre+' incorporadas al análisis'}">${esc(nombre)}</button>`;
  }).join('');
  const seleccionados = ids.filter(id => ui.componentes.has(id));
  const tipologias = seleccionados.length === ids.length ? ''
    : seleccionados.length === 1 ? plan.componente(seleccionados[0])?.nombre || seleccionados[0] || 'Sin clasificar'
    : `${seleccionados.length} tipologías`;
  const unidad = ui.unidad === SIN_UNIDAD ? 'Sin información' : ui.unidad;
  const resumen = [tipologias, unidad].filter(Boolean).join(' · ') || 'Todos';
  return `<details class="cab-desplegable filtros-globales" id="filtros-globales">
    <summary id="filtros-globales-boton" class="btn sm">Filtros globales · ${esc(resumen)}</summary>
    <div class="componentes-bar" role="group" aria-label="Filtros globales de tipología y unidad académica">
      <span class="componentes-label">Tipología:</span>${componentes}
      <label class="unidad-filtro" for="filtro-unidad">Departamento / facultad
        <select id="filtro-unidad" data-chg="unidad-filtro" ${SIN_DATOS?'disabled':''} aria-label="Filtrar por departamento o facultad">
          <option value="">Todas las unidades</option>
          <option value="${SIN_UNIDAD}" ${ui.unidad===SIN_UNIDAD?'selected':''}>Sin información</option>
          ${[...new Set(S.malla.map(m=>m.unidad).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')).map(u=>`<option value="${esc(u)}" ${ui.unidad===u?'selected':''}>${esc(u)}</option>`).join('')}
        </select>
      </label>
      <button class="btn sm ghost" id="filtro-restablecer" data-act="filtro-reset" ${SIN_DATOS?'disabled':''} title="Mostrar todos los componentes y unidades">Restablecer filtros</button>
      <datalist id="unidades-academicas">${UNIDADES_SUGERIDAS.map(u=>`<option value="${esc(u)}"></option>`).join('')}</datalist>
    </div>
  </details>`;
}

/* Las ocho vistas se componen desde js/vistas.js y js/demanda.js. */

/* ===== RENDER ===== */
const PAGES = { inicio: pageInicio, inter: pageInter, asig: pageOferta, hor: pageHor, heat: pageHeat, demanda: pageDemanda, malla: pageMalla, docentes:()=>paginaPlaneacion("docentes"),primer:()=>paginaPlaneacion("primer"),propuestas:()=>paginaPlaneacion("propuestas"),espacio:()=>paginaPlaneacion("espacio") };
/**
 * Redibuja la vista activa a partir de resultados existentes y preserva,
 * cuando es posible, desplazamiento y foco de interacción. La selección
 * pertenece a `ui`; las modificaciones académicas simuladas pertenecen a S.
 */
function render() {
  const ae = document.activeElement, fid = ae && ae.id, ss = ae && ae.selectionStart, se = ae && ae.selectionEnd;
  // Preservar la posición de lectura al filtrar o seleccionar una asignatura.
  // También se mantiene el desplazamiento de gráficos y horarios en móvil.
  const desplazables = ['#canvas', '.mxwrap', '.weekgrid-scroll', '.dem-grafico-wrap'];
  const keep = desplazables.map(selector => {
    const el = $(selector);
    return el ? { selector, x:el.scrollLeft, y:el.scrollTop } : null;
  }).filter(Boolean);
  const sideEl = $('.sidelist'), sideTop = sideEl ? sideEl.scrollTop : 0;
  const navMovilAbierto = $('#cab-nav-boton')?.getAttribute('aria-expanded') === 'true';
  const desplegables = $$('.cab-desplegable[open]').map(el => el.id);
  $('#top').innerHTML = renderTop();
  if (navMovilAbierto) $('#cab-nav-boton').setAttribute('aria-expanded', 'true');
  $('#view').innerHTML = (SIN_DATOS
    ? '<p class="sin-datos-banner" role="status"><b>Sin datos académicos de '+
      esc(PROGRAMA.nombre)+'.</b> Se muestra la estructura de consulta, sin resultados académicos.</p>'
    : SIN_GRUPOS_CARGADOS
      ? '<p class="hint oferta-no-informada" role="status"><b>Sin oferta de grupos cargada para '+
        esc(PROGRAMA.nombre)+'.</b> El plan curricular está disponible, pero no hay horarios de grupos verificados para determinar interferencias. Los indicadores de choques son desconocidos, no cero.</p>'
      : '') + PAGES[ui.page]();
  const titulo = $('#view h1')?.parentElement;
  titulo?.insertAdjacentHTML('afterend', renderFiltrosGlobales());
  desplegables.forEach(id => { const panel = document.getElementById(id); if (panel) panel.open = true; });
  renderDrawer();
  if(SIN_DATOS){
    document.body.dataset.sinDatos='true';
    // Los controles aparecen, pero sin datos no permiten guardar ni importar.
    $$('#view .dem-panel button, #view .dem-panel select, #view .dem-panel input')
      .forEach(el=>{el.disabled=true;});
    $$('#view .dem-metricas strong').forEach(el=>{el.textContent='—';});
  }else{
    delete document.body.dataset.sinDatos;
  }
  keep.forEach(({ selector, x, y }) => {
    const el = $(selector);
    if (el) { el.scrollLeft = x; el.scrollTop = y; }
  });
  document.body.classList.toggle('mapa-ampliado', ui.page === 'malla' && ui.malla.ampliado);
  if ($('.sidelist')) $('.sidelist').scrollTop = sideTop;
  if (ui.page === 'malla') drawEdges();
  if (fid) { const n = document.getElementById(fid); if (n) { n.focus(); try { if (ss != null && n.setSelectionRange) n.setSelectionRange(ss, se); } catch (e) { } } }
}

/* ===== ACCIONES ===== */
function go(p) {
  if (p === 'grupos') { p = 'asig'; ui.ofertaGrupos = true; }
  $$('.cab-desplegable[open]').forEach(el => { el.open = false; });
  $('#cab-nav-boton')?.setAttribute('aria-expanded', 'false');
  ui.page = p;
  ui.drawer = null;
  ui.malla.ampliado = false;
  window.scrollTo(0, 0);
  try { history.replaceState(null, '', '#' + p); } catch (e) { }
  render();
}
/**
 * Zoom local de presentación de la malla (60–160 %).
 * Mantiene el centro visible sin alterar posiciones ni créditos académicos.
 */
function ajustarZoomMapa(nuevo) {
  const anterior = ui.malla.zoom;
  const escala = Math.max(.6, Math.min(1.6, Math.round(nuevo*10)/10));
  if (escala === anterior) return;
  const antes = $('#canvas');
  const centroX = antes ? (antes.scrollLeft + antes.clientWidth/2)/anterior : 0;
  const centroY = antes ? (antes.scrollTop + antes.clientHeight/2)/anterior : 0;
  ui.malla.zoom = escala;
  render();
  const despues = $('#canvas');
  if (despues) {
    despues.scrollLeft = Math.max(0, centroX*escala - despues.clientWidth/2);
    despues.scrollTop = Math.max(0, centroY*escala - despues.clientHeight/2);
  }
  drawEdges();
}
function findGroup(a, g) { return S.grupos.find(x => x.a === a && x.g === g); }
/* tras borrar un grupo, un componente queda huérfano si ningún grupo lo usa */
function compsGone(a, c) { return !S.grupos.some(g => g.a === a && (g.c1 === c || g.c2 === c)); }
function download(name, text, type) { const u = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }

/**
 * Acciones delegadas desde `data-act`. Las ediciones ordinarias de S
 * pasan por commit; `reset` tiene su ruta propia para limpiar el almacenamiento.
 * Navegación y filtros solo redibujan. No leer archivos originales de oferta,
 * malla o catálogo desde eventos de interfaz.
 */
/**
 * Despachador de acciones de usuario identificadas por `data-act`.
 * Modifica S solo mediante acciones explícitas y commit/save; los filtros,
 * la navegación y la vista previa de demanda solo cambian la consulta o UI.
 * Las ramas de importación conservan sus validaciones y no exigen que un
 * escenario personal sea una fuente académica.
 */
const ACCIONES_VISUALES_SIN_DATOS=new Set([
  'nav','tema-cambiar','i-view','a-sort','i-clear',
  'm-edges','m-libres','m-equilibrar','m-zoom','m-zoom-reset','m-ampliar',
  'hm-all','hm-none'
]);
function onAct(act, d, el, ev) {
  // Con la estructura sin fuente solo están operativas las herramientas
  // visuales. Nunca se guardan escenarios, importan datos ni simulan valores.
  if(SIN_DATOS && !ACCIONES_VISUALES_SIN_DATOS.has(act)) return;
  const f = ui.inter;
  switch (act) {
    case 'tema-cambiar': if (typeof TemaVisual !== 'undefined') TemaVisual.alternar(); return render();
    case 'nav': {
      ev.preventDefault();
      go(d.p);
      const titulo = $('#view h1');
      if (titulo) { titulo.tabIndex = -1; titulo.focus({ preventScroll: true }); }
      return;
    }
    case 'dem-sel': {
      // Sincronizar el detalle con la identificación junto a la gráfica.
      ui.demanda.seleccion=d.pos;
      ui.demanda.puntoActivo=d.pos;
      render();
      // Al seleccionar con teclado, conservar el foco después del redibujado.
      if(ev?.type==='keydown'&&el?.classList?.contains('dem-marca'))
        Array.from(document.querySelectorAll('.dem-marca')).find(x=>x.dataset.pos===d.pos)?.focus();
      return;
    }
    case 'dem-vista': ui.demanda.vistaEjemplo=!ui.demanda.vistaEjemplo;
      ui.demanda.confirmarEjemplo=false;ui.demanda.seleccion='';ui.demanda.puntoActivo='';return render();
    case 'dem-plantilla': return download('plantilla-demanda.json',JSON.stringify({tipo:'demanda-preinscripcion',version:1,solicitudes:[]},null,2),'application/json');
    case 'dem-export': if(S.demanda)return download('demanda-preinscripcion.json',JSON.stringify(S.demanda,null,2),'application/json');return;
    case 'dem-import': return $('#demanda-file')?.click();
    case 'dem-ejemplo': {
      if(S.demanda&&!ui.demanda.confirmarEjemplo){ui.demanda.confirmarEjemplo=true;return render();}
      ui.demanda.confirmarEjemplo=false;
      ui.demanda.vistaEjemplo=false;
      S.demanda=DemandaEstadistica.ejemplo(S.malla,S.grupos);
      ui.demanda.seleccion='';ui.demanda.puntoActivo='';
      return commit('Datos simulados cargados y claramente identificados.');
    }
    case 'dem-borrar': {
      if(!S.demanda)return;
      if(!ui.demanda.confirmarBorrar){ui.demanda.confirmarBorrar=true;return render();}
      ui.demanda.confirmarBorrar=false; S.demanda=null;ui.demanda.seleccion='';ui.demanda.puntoActivo='';
      return commit('Se retiraron los datos de demanda del escenario.');
    }
    case 'dem-guardar': {
      const pos=ui.demanda.seleccion, entrada=$('#dem-cantidad');
      if(!pos||!entrada||!S.demanda||ui.demanda.vistaEjemplo)return;
      if(S.demanda.respuestasAnonimas&&!S.demanda.simulado)
        return toast('Con respuestas anónimas reales, importa un archivo actualizado para mantener los conteos consistentes.');
      const texto=entrada.value.trim();
      if(!/^\d+$/.test(texto)||!Number.isSafeInteger(Number(texto)))return toast('Escribe un entero no negativo. Para dato desconocido usa «Marcar desconocido».');
      try{
        const o=DemandaEstadistica.normalizar(S.demanda);
        // Editar cantidades ficticias las convierte en agregados, pues una
        // muestra anónima anterior ya no respaldaría los nuevos conteos.
        if(o.simulado&&o.respuestasAnonimas)o.respuestasAnonimas=null;
        o.solicitudes=o.solicitudes.filter(x=>x.posicionId!==pos);
        o.solicitudes.push({posicionId:pos,cantidad:Number(texto)});
        S.demanda=DemandaEstadistica.normalizar(o);
        return commit('Se registró la solicitud observada.');
      }catch(e){return toast(e.message);}
    }
    case 'dem-quitar': {
      const pos=ui.demanda.seleccion;if(!pos||!S.demanda||ui.demanda.vistaEjemplo)return;
      if(S.demanda.respuestasAnonimas&&!S.demanda.simulado)
        return toast('Con respuestas anónimas reales, carga un archivo actualizado para cambiar las solicitudes.');
      S.demanda=DemandaEstadistica.normalizar({...S.demanda,
        respuestasAnonimas:null,solicitudes:S.demanda.solicitudes.filter(x=>x.posicionId!==pos)});
      return commit('La cantidad quedó desconocida, no en cero.');
    }
    case 'filtro-reset': {
      ui.componentes=new Set(PlanCurricular.componentesConsulta(OPCIONES.componentesComparables||[]));
      ui.unidad='';
      actualizarVistaComponentes();
      return render();
    }
    case 'comp-toggle': {
      if (!PlanCurricular.componentesConsulta(OPCIONES.componentesComparables || []).includes(d.comp)) return;
      if (ui.componentes.has(d.comp)) ui.componentes.delete(d.comp);
      else ui.componentes.add(d.comp);
      actualizarVistaComponentes();
      if (ui.inter.asig && !RV.names.includes(ui.inter.asig)) ui.inter.asig = '';
      if (ui.asig.open && !RV.names.includes(ui.asig.open)) ui.asig.open = null;
      return render();
    }
    case 'dist': { const x = +d.d, ds = S.params.dists; if (ds.includes(x)) { if (ds.length === 1) return toast('Deja al menos una distancia elegida.'); S.params.dists = ds.filter(v => v !== x); } else S.params.dists = [...ds, x].sort(); return commit(); }
    case 'i-view': f.view = d.v; return render();
    case 'i-grav': f.grav.has(d.k) ? f.grav.delete(d.k) : f.grav.add(d.k); return render();
    case 'a-go': ui.asig.open = d.n; go('asig'); { const c = $$('.arow').find(x => x.dataset.aname === d.n); if (c) c.scrollIntoView({ block: 'center' }); } return;
    case 'i-sem': { const s = +d.s; f.sems.has(s) ? f.sems.delete(s) : f.sems.add(s); return render(); }
    case 'i-clear': Object.assign(f, { grav: new Set(), sems: new Set(), asig: '', soloChoque: true, q: '' }); return render();
    case 'i-csv': {
      const L = sortPairs(RV.pairs.filter(p => pairMatches(p)));
      const q = v => '"' + String(v).replace(/"/g, '""') + '"';
      const rows = [['Nivel', 'Sem. A', 'Asignatura A', 'Grupos A', 'Sem. B', 'Asignatura B', 'Grupos B', 'Parejas de grupos', 'Parejas en choque', 'Índice de solape', 'Distancia', 'Prerrequisito', 'Aplica', 'En rango'], ...L.map(p => [p.nivel, p.sA, p.A, p.nA, p.sB, p.B, p.nB, p.total, p.clash, p.idx.toFixed(4), p.dist, p.pre, p.aplica, p.enRango])];
      return download('interferencias.csv', '﻿' + rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
    }
    case 'pair-open': ui.drawer = { type: 'pair', key: d.k }; return render();
    case 'cell': ui.drawer.ga = d.ga; ui.drawer.gb = d.gb; return render();
    case 'gtoggle': { const g = findGroup(d.a, d.g); g.on = !g.on; return commit(`${d.a} ${d.g}: ${g.on ? 'vuelve a ofertarse' : 'ya no se oferta'}`); }
    case 'drawer-close': ui.drawer = null; return render();
    case 'drawer-cambios': ui.drawer = { type: 'cambios' }; return render();
    case 'hor-go': ui.hor.a = d.n; ui.hor.comp = d.c || null; return go('hor');
    case 'oferta-datos': ui.ofertaGrupos=false; return render();
    case 'oferta-grupos': ui.ofertaGrupos=true; return render();
    case 'guardar-abrir': contenidoGuardar(); return $('#guardar-dialog').showModal();
    case 'guardar-cerrar': return $('#guardar-dialog').close();
    case 'grp-go': ui.grp.sel = null; go('grupos'); { const c = $$('.gcard').find(x => x.querySelector('h3').textContent.startsWith(d.n)); if (c) c.scrollIntoView({ block: 'center' }); } return;
    case 'inter-go': f.asig = d.n; f.soloChoque = false; f.view = 'lista'; return go('inter');
    case 'a-sort': ui.asig.sort = d.s; return render();
    case 'a-open': ui.asig.open = ui.asig.open === d.n ? null : d.n; return render();
    case 'g-sel': ui.grp.sel = ui.grp.sel && ui.grp.sel.a === d.a && ui.grp.sel.g === d.g ? null : { a: d.a, g: d.g }; return render();
    case 'g-toggle': { const g = findGroup(d.a, d.g); g.on = !g.on; return commit(); }
    case 'g-del': {
      S.grupos = S.grupos.filter(x => !(x.a === d.a && x.g === d.g));
      S.bloques = S.bloques.filter(b => b.a !== d.a || !compsGone(d.a, b.c));
      ui.grp.sel = null; return commit('Grupo eliminado');
    }
    case 'g-add': {
      const row = el.closest('.addrow'), a = row.dataset.a, name = $('.ng-n', row).value.trim();
      if (!name) return toast('Escribe el nombre del grupo (ej. G7).');
      if (S.grupos.some(g => g.a === a && (g.g === name || glabel(g) === name))) return toast('Ya existe un grupo con ese nombre.');
      let c = name; while (compsOf(a).includes(c)) c += '*';
      S.bloques.push({ id: nextId(), a, c, d: 'L', s: 7, e: 9, o: '' });
      S.grupos.push({ a, g: name, c1: c, c2: '', on: true }); ui.grp.sel = { a, g: name };
      return commit(`Grupo ${name} creado con un bloque de prueba (Lun 7–9): ajústalo en Horarios.`);
    }
    case 'asg-add': { const v = $('#asg-new').value; if (!v) return toast('Elige una asignatura de la lista.'); S.asg.push(v); ui.hor.a = v; return commit(`${v} entra al análisis. Agrégale grupos y horarios.`); }
    case 'asg-del': S.asg = S.asg.filter(x => x !== d.n); S.grupos = S.grupos.filter(g => g.a !== d.n); S.bloques = S.bloques.filter(b => b.a !== d.n); if (ui.grp.sel && ui.grp.sel.a === d.n) ui.grp.sel = null; return commit(`${d.n} salió del análisis`);
    /* horarios */
    case 'h-sel': ui.hor.a = d.n; ui.hor.comp = null; ui.hor.ov = []; return render();
    case 'h-comp': ui.hor.comp = ui.hor.comp === d.c ? null : d.c; render(); { const c = $$('.compcard').find(x => x.dataset.comp === d.c); if (c && ui.hor.comp) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } return;
    case 'h-ov-del': ui.hor.ov = ui.hor.ov.filter(x => x !== d.n); return render();
    case 'h-ov-none': ui.hor.ov = []; return render();
    case 'h-ov-clash': ui.hor.ov = RV.pairs.filter(p => p.enRango && p.clash && (p.A === ui.hor.a || p.B === ui.hor.a)).map(p => p.A === ui.hor.a ? p.B : p.A); return render();
    case 'h-addb': S.bloques.push({ id: nextId(), a: ui.hor.a, c: d.c, d: 'L', s: 7, e: 9, o: '' }); ui.hor.comp = d.c; return commit();
    case 'h-delb': S.bloques = S.bloques.filter(b => b.id !== +d.id); return commit();
    case 'h-delc': S.bloques = S.bloques.filter(b => !(b.a === ui.hor.a && b.c === d.c)); return commit();
   /* mapa de calor */
    case 'hm-toggle': { if (ui.heat.off.has(d.n)) ui.heat.off.delete(d.n); else ui.heat.off.add(d.n); return render(); }
    case 'hm-all': ui.heat.off.clear(); return render();
    case 'hm-none': S.asg.forEach(n => ui.heat.off.add(n)); return render();
    /* malla: los controles de escala y ampliación son solo estado de interfaz */
    case 'm-zoom': return ajustarZoomMapa(ui.malla.zoom + Number(d.dx));
    case 'm-zoom-reset': return ajustarZoomMapa(1);
    case 'm-ampliar': ui.malla.ampliado = !ui.malla.ampliado; return render();
    case 'm-libres': ui.malla.libres = !ui.malla.libres; return render();
    case 'm-equilibrar': ui.malla.equilibrar = !ui.malla.equilibrar; return render();
    case 'm-sel': ui.malla.sel = ui.malla.sel === d.n ? null : d.n; return render();
    case 'm-orden': {
      const plan = planActual(), m = plan.asignatura(ui.malla.sel);
      if (!m) return;
      const columna = ordenVisibleMalla(m.s), paso = Number(d.dx);
      const indice = columna.indexOf(m), destino = columna[indice + paso];
      if (indice < 0 || !destino || !plan.ubicar(m.n, m.s, destino.n, paso > 0)) return;
      if (m.comp === idComponenteLibre(S.tipos)) ui.malla.libresFijas.add(m.n);
      save();
      return render();
    }
    case 'm-edges': ui.malla.edges = d.v; return render();
    case 'm-cr': { if (!planActual().ajustarCreditos(ui.malla.sel, +d.dx)) return; return commit(); }
    case 'm-sem': { const m = planActual().asignatura(ui.malla.sel); if (!m) return; const o = m.s; planActual().moverSemestre(m.n, m.s + +d.dx); if (m.comp === idComponenteLibre(S.tipos)) ui.malla.libresFijas.add(m.n); return commit(`${m.n}: semestre ${o} → ${m.s}`); }
    case 'm-del': S.pre = S.pre.filter(p => !(p.r === d.r && p.t === d.t)); return commit(`Quitado: ${d.r} → ${d.t}`);
    case 'reset': if (!ui.confirmReset) { ui.confirmReset = true; render(); setTimeout(() => { if (ui.confirmReset) { ui.confirmReset = false; render(); } }, 4000); return; } ui.confirmReset = false; S = clone(S0); ui.unidad=''; try { localStorage.removeItem(KEY); } catch (e) { } ui.drawer = null; ui.malla.libresFijas.clear(); R = compute(S); actualizarVistaComponentes(); render(); return toast('Volviste a los datos de referencia del programa.');
    case 'export': return download('escenario-horarios.json', JSON.stringify(EscenarioPersonal.empaquetar(S0, S), null, 1), 'application/json');
    case 'import': return $('#file-in').click();
  }
}
/**
 * Cambios de formularios (`data-chg`) y archivo de escenario personal.
 * Al importar se reconstruye y valida un escenario ANTES de asignarlo a S;
 * cargar cambios personales NO equivale a cargar otra entrada académica.
 */
/**
 * Cambios de formularios `data-chg`. Distingue edición personal de controles
 * de presentación, protege el escenario base S0 y evita convertir ausencia
 * académica en datos completados por el programa.
 */
function onChange(k, el) {
  if(SIN_DATOS) return;
  const f = ui.inter;
  switch (k) {
    case 'unidad-filtro': ui.unidad=el.value; actualizarVistaComponentes(); return render();
    case 'dem-orden': ui.demanda.orden=el.value;return render();
    case 'dem-mapa': ui.demanda.metricaMalla=el.value;return render();
    case 'dem-semestre': ui.demanda.semestre=el.value;ui.demanda.seleccion='';ui.demanda.puntoActivo='';return render();
    case 'dem-elegir': ui.demanda.seleccion=el.value;return render();
    case 'dem-sindato': ui.demanda.sinDato=el.checked;return render();
    case 'dem-import-file': {
      const archivo=el.files?.[0];if(!archivo)return;
      const lector=new FileReader();
      lector.onload=()=>{
        try{
          const datos=DemandaEstadistica.normalizar(JSON.parse(lector.result));
          S.demanda=datos;ui.demanda.seleccion='';ui.demanda.puntoActivo='';ui.demanda.confirmarEjemplo=false;ui.demanda.vistaEjemplo=false;
          commit('Encuesta importada: '+datos.solicitudes.length+' asignaturas.');
        }catch(e){toast('No se pudo cargar la demanda: '+e.message);}
      };
      lector.readAsText(archivo);el.value='';return;
    }
    case 'unidad-asig': {
      const m=S.malla.find(x=>x.n===el.dataset.n);
      if(!m)return;
      const valor=el.value.trim();
      if(valor.length>180)return toast('Unidad académica demasiado extensa.');
      if((m.unidad||'')===valor)return;
      m.unidad=valor;
      // Una unidad ya no registrada no debe quedar seleccionada invisible
      // mientras el desplegable aparenta mostrar «Todas».
      if(ui.unidad && ui.unidad!==SIN_UNIDAD &&
        !S.malla.some(x=>x.unidad===ui.unidad))ui.unidad='';
      return commit(m.n+': unidad '+(valor||'sin información'));
    }
    case 'indirect': S.params.indirect = el.checked ? 1 : 0; return commit();
    case 'i-asig': f.asig = el.value; return render();
    case 'i-sort': f.sort = el.value; return render();
    case 'i-choque': f.soloChoque = !el.checked; return render();
    case 'm-solo': ui.malla.soloHor = el.checked; return render();
    case 'h-day': case 'h-s': case 'h-e': {
      const b = S.bloques.find(x => x.id === +el.dataset.id); if (!b) return;
      if (k === 'h-day') b.d = el.value; else if (k === 'h-s') { b.s = +el.value; if (b.e <= b.s) b.e = Math.min(H_MAX, b.s + 1); } else { b.e = +el.value; if (b.e <= b.s) b.s = b.e - 1; }
      ui.hor.comp = b.c; return commit();
    }
    case 'h-pick': ui.hor.a = el.value; ui.hor.comp = null; ui.hor.ov = []; return render();
    case 'h-ov-add': if (el.value) { ui.hor.ov.push(el.value); } return render();
    case 'm-comp': { const m = planActual().cambiarComponente(ui.malla.sel, el.value); if (!m) return; return commit('Componente de ' + m.n + ': ' + compName(m.comp)); }
    case 'm-car': { const m = planActual().cambiarCaracter(ui.malla.sel, el.value); if (!m) return; return commit('Carácter de ' + m.n + ': ' + (carName(m.car) || 'No aplica')); }
    case 'm-optativa': {
      const m = planActual().asignatura(el.dataset.n);
      if (!m?.optativas?.length) return;
      const codigo = el.value;
      const opcion = m.optativas.find(o => o.codigo === codigo);
      if (codigo && (!opcion || S.malla.some(p => p !== m && p.optativa === codigo))) {
        render();
        return toast('Esa optativa ya está elegida o no está disponible para esta casilla.');
      }
      if (opcion?.prerrequisitos.some(id => {
        const requisito = S.malla.find(p => p.idPos === id);
        return requisito && wouldCycle(S, requisito.n, m.n);
      })) {
        render();
        return toast('Esta optativa formaría un ciclo con los prerrequisitos del escenario.');
      }
      if (opcion) m.optativa = codigo;
      else delete m.optativa;
      ui.malla.sel = m.n;
      return commit();
    }
    case 'm-addreq': if (el.value) { S.pre.push({ r: el.value, t: ui.malla.sel, m: 'agregado' }); return commit(`Agregado: ${el.value} → ${ui.malla.sel}`); } return;
    case 'm-addopen': if (el.value) { S.pre.push({ r: ui.malla.sel, t: el.value, m: 'agregado' }); return commit(`Agregado: ${ui.malla.sel} → ${el.value}`); } return;
    case 'import-file': {
      const file = el.files && el.files[0]; if (!file) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const o = JSON.parse(rd.result);
          const recuperado = recuperarEscenarioGuardado(o);
          S = recuperado; ui.drawer = null; commit('Escenario cargado.');
        } catch (e) { toast('Ese archivo no es un escenario válido.'); }
      };
      rd.readAsText(file); el.value = ''; return;
    }
  }
}

document.addEventListener('click', e => {
  const navToggle = $('#cab-nav-boton');
  if (e.target.closest('#cab-nav-boton')) {
    const abrir = navToggle.getAttribute('aria-expanded') === 'false';
    navToggle.setAttribute('aria-expanded', String(abrir));
    $$('.nav .cab-desplegable').forEach(el => { el.open = abrir; });
    $$('.cab-desplegable[open]:not(.nav .cab-desplegable)').forEach(el => { el.open = false; });
    return;
  }
  if (!e.target.closest('.nav')) navToggle?.setAttribute('aria-expanded', 'false');
  const navMovilAbierto = navToggle?.getAttribute('aria-expanded') === 'true';
  $$('.cab-desplegable[open]').forEach(el => {
    if (!el.contains(e.target) && !(navMovilAbierto && el.closest('.nav'))) el.open = false;
  });
});
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; onAct(el.dataset.act, el.dataset, el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el) onChange(el.dataset.chg, el); else if (e.target.id === 'file-in') onChange('import-file', e.target); else if(e.target.id === 'demanda-file') onChange('dem-import-file',e.target); });
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && el.dataset.inp === 'i-q') { ui.inter.q = el.value; render(); } });
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('filters')) ui.fopen = e.target.open; }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !ui.drawer) {
    const desplegable = e.target.closest?.('.cab-desplegable[open]');
    if (desplegable) {
      desplegable.open = false;
      return desplegable.querySelector('summary').focus();
    }
    const navToggle = $('#cab-nav-boton[aria-expanded="true"]');
    if (navToggle) {
      navToggle.setAttribute('aria-expanded', 'false');
      $$('.nav .cab-desplegable').forEach(el => { el.open = false; });
      return navToggle.focus();
    }
  }
  if (e.key === 'Escape' && ui.drawer) { ui.drawer = null; return render(); }
  if (e.key === 'Escape' && ui.page === 'malla' && ui.malla.ampliado) {
    ui.malla.ampliado = false;
    return render();
  }
  // Los puntos SVG de demanda deben poder seleccionarse con teclado.
  if ((e.key === 'Enter' || e.key === ' ') &&
      e.target?.classList?.contains('dem-marca')) {
    e.preventDefault();
    if (e.target.dataset.pos) return onAct('dem-sel',{pos:e.target.dataset.pos},e.target,e);
  }
});
window.addEventListener('resize', () => { if (ui.page === 'malla') drawEdges(); });

/* ---- arrastrar y soltar: bloques de horario y asignaturas de la malla ---- */
let dragData = null;
document.addEventListener('dragstart', e => {
  if (e.target.closest?.('select')) return;
  const b = e.target.closest && e.target.closest('.hb[data-bid]'), c = e.target.closest && e.target.closest('.mcard[data-n]');
  if (b) { dragData = { t: 'b', id: +b.dataset.bid }; b.classList.add('dragging'); } else if (c) { dragData = { t: 'c', n: c.dataset.n }; c.classList.add('dragging'); } else return;
  try { e.dataTransfer.setData('text/plain', 'x'); e.dataTransfer.effectAllowed = 'move'; } catch (er) { }
});
const clasesArrastre = ['drop','malla-insercion-antes','malla-insercion-despues'];
function limpiarArrastre() {
  $$('.dragging,.drop,.malla-insercion-antes,.malla-insercion-despues').forEach(x =>
    x.classList.remove('dragging', ...clasesArrastre));
}
/** La mitad de la tarjeta indica si la inserción es anterior o posterior. */
function destinoMalla(e, columna) {
  const tarjeta = e.target.closest('.mcard-opciones') || e.target.closest('.mcard[data-n]');
  if (!tarjeta || !columna.contains(tarjeta)) return { tarjeta:null, despues:true };
  const rect = tarjeta.getBoundingClientRect();
  return { tarjeta, despues:e.clientY > rect.top + rect.height / 2 };
}
document.addEventListener('dragend', () => { dragData = null; limpiarArrastre(); });
document.addEventListener('dragover', e => {
  if (!dragData) return;
  $$('.drop,.malla-insercion-antes,.malla-insercion-despues').forEach(el => el.classList.remove(...clasesArrastre));
  const t = dragData.t === 'b' ? e.target.closest('.hc') : e.target.closest('.mcol');
  if (!t) return;
  e.preventDefault();
  if (dragData.t === 'c') {
    const { tarjeta, despues } = destinoMalla(e,t);
    if (tarjeta) {
      if (tarjeta.dataset.n !== dragData.n)
        tarjeta.classList.add(despues ? 'malla-insercion-despues' : 'malla-insercion-antes');
      return;
    }
  }
  t.classList.add('drop');
});
document.addEventListener('drop', e => {
  if (!dragData) return;
  if (dragData.t === 'b') {
    const cell = e.target.closest('.hc'); if (!cell) return; e.preventDefault();
    const b = S.bloques.find(x => x.id === dragData.id); if (!b) return;
    const dur = b.e - b.s, h = +cell.dataset.h; const old = fmtB(b);
    b.d = cell.dataset.d; b.s = Math.min(h, H_MAX - dur); b.e = b.s + dur; ui.hor.comp = b.c; dragData = null;
    commit(`${b.c}: ${old} → ${fmtB(b)}`);
  } else {
    const col = e.target.closest('.mcol'); if (!col) return; e.preventDefault();
    const { tarjeta, despues } = destinoMalla(e,col);
    const plan = planActual(), m = plan.asignatura(dragData.n), ns = Number(col.dataset.sem);
    dragData = null;
    limpiarArrastre();
    if (!m) return;
    ui.malla.sel = m.n;
    const antes = m.s;
    if (!plan.ubicar(m.n, ns, tarjeta?.dataset.n, despues)) return render();
    if (m.comp === idComponenteLibre(S.tipos)) ui.malla.libresFijas.add(m.n);
    if (m.s !== antes) return commit(`${tituloMalla(m)}: semestre ${antes} → ${m.s}`);
    save();
    render();
  }
});

/* ---- inicio ---- */
(function init() {
  const h = (location.hash || '').replace('#', '');
  if(h==='grupos'){ui.page='asig';ui.ofertaGrupos=true;}
  else if (PAGES_ORDER.some(([id])=>id===h)) ui.page=h;
  render();
  if (PROGRAMA?.nombre) document.title = 'Interferencias de horario · ' + PROGRAMA.nombre;
  const meta = METADATOS || {};
  const pie = document.getElementById('pie-datos');
  if (pie) pie.textContent = SIN_DATOS ? 'Sin datos académicos cargados para '+PROGRAMA.nombre+'.' : ['Malla: ' + (meta.malla || 'fecha no registrada'), 'Tipologías: ' + (meta.tipologias || 'fecha no registrada'), 'Horarios: ' + (meta.horarios || 'fecha no registrada')].join(' · ');
  if (restored && changes().length) toast('Recuperé los cambios que tenías guardados en este navegador.');
})();

