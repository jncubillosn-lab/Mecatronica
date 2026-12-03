'use strict';
// RESP-01: guardas de estructura responsive y contratos de presentación.
// Las verificaciones de tamaño real requieren además revisión en navegador.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const css=fs.readFileSync(path.join(root,'css/estilos.css'),'utf8');
const vistas=fs.readFileSync(path.join(root,'js/vistas.js'),'utf8');
const demanda=fs.readFileSync(path.join(root,'js/demanda.js'),'utf8');
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
assert.match(css,/\/\* RESP-01/,'Existe una capa de reglas globales para tamaños');
assert.match(css,/main\{width:100%;max-width:/,'El contenido principal respeta el ancho disponible');
assert.match(css,/\.top\{position:static\}/,'La cabecera no tapa los títulos durante la lectura');
assert.match(css,/\.weekgrid-scroll\{[^}]*overflow-x:auto/,'Las semanas usan scroll local');
assert.match(css,/\.dem-grafico\{[^}]*max-width:950px;min-width:730px;height:auto/,
  'El gráfico no crece verticalmente sin límite ni recorta sus ejes');
assert.match(css,/\.malla-panel--ampliado\{position:fixed/,'La malla dispone de una vista que cubre el viewport');
assert.match(css,/@media\(max-width:720px\)/,'Hay reglas de pantalla móvil');
assert.match(css,/@media\(hover:none\),\(pointer:coarse\)/,'Hay dimensiones apropiadas para el tacto');
assert.equal((vistas.match(/class="weekgrid-scroll"/g)||[]).length,2,
  'Horarios y mapa de calor conservan sus cuadrículas dentro de un scroll propio');
assert.match(vistas,/data-act="m-zoom-reset"/);
assert.match(vistas,/data-act="m-ampliar"/);
assert.match(vistas,/id="malla-stage"/);
assert.match(demanda,/role="region" tabindex="0" aria-label="Gráfica de demanda desplazable"/);
assert.match(app,/ui\.malla\.ampliado = false/);
assert.match(app,/centroX\*escala/);
// MALLA-ALTURA-01: el flujo normal no debe recortar la columna más larga.
const regla=/\.malla-panel:not\(\.malla-panel--ampliado\) \.canvas\{([^}]+)\}/;
const normal=css.match(regla);
assert(normal,'El visor normal declara sus dimensiones independientes del viewport');
assert.match(normal[1],/height:max-content/,'La altura depende del contenido');
assert.match(normal[1],/max-height:none/,'No se impone altura máxima por vh/dvh');
assert.match(css,/\.malla-panel:not\(\.malla-panel--ampliado\) \.malla-stage\{[^}]*height:max-content/,
  'La etapa crece con la columna semestral de mayor altura');
assert.match(css,/\.malla-panel--ampliado \.canvas\{[^}]*overflow:auto/,
  'Pantalla completa preserva el desplazamiento del contenido');
console.log('OK: base responsive y altura de malla sin recortes ni límite fijo.');


 // NAV-FILA-01: navegación completa, sin reestructurar la cabecera.
const navFila=css.match(/\.top-in > \.nav\{([^}]+)\}/);
assert(navFila,'La navegación debe tener una fila independiente');
assert.match(navFila[1],/flex:0 0 100%/);
assert.match(navFila[1],/flex-wrap:wrap/);
assert.match(navFila[1],/overflow:visible/);
assert.match(css,/\.top-in > \.chg\{order:3\}/);
assert.match(css,/\.top-in > \.tema-toggle\{order:1\}/);
assert.match(css,/\.top-in > \.nav > button\{[^}]*white-space:normal/);
assert.match(css,/\.top-in > \.nav > button \+ button::before\{[^}]*width:1px;height:16px/);
assert.match(css,/@media\(min-width:1024px\)\{\s*\.top-in > \.nav\{flex-wrap:nowrap\}/);
for(const accion of ['tema-cambiar','guardar-abrir','import','comp-toggle','filtro-reset','drawer-cambios','reset']){
  assert(app.includes('data-act="'+accion+'"'),'Se conserva el control '+accion);
}
assert(app.includes('data-chg="unidad-filtro"'));
console.log('OK: navegación en fila propia, separadores y controles originales.');
