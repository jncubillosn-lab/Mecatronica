# Guía de trabajo para agentes y colaboradores

**Referencia rectora obligatoria:** [ARQ-01 — arquitectura, funcionamiento real, principios, requisitos, no-requisitos y criterios de mantenimiento](docs/ARQUITECTURA.md), vigente para la versión 1.1.19 (ARQ-01 permanece cerrada). Antes de proponer un cambio, localizar el requisito RF/RC o la decisión expresa correspondiente y clasificar si es fallo, deuda, incertidumbre, historia o no requisito. [DEC-01](docs/DECISIONES-Y-ALCANCE.md) fija el alcance actual y [EST-01](docs/ESTADO-Y-PUBLICACION.md) describe la entrega vigente. Los antecedentes de otras versiones no se consultan para decidir cambios.

La [revisión de agrupaciones de 2026-2](docs/AGRUPACIONES-OFERTA-2026.md) documenta las relaciones de ese periodo. La [programación departamental 2027-1](docs/CONTRATOS-POR-PROGRAMA.md#6-programación-departamental-2027-1) complementa la oferta de referencia de Mecánica y Mecatrónica. Usar el contrato actual del programa seleccionado y el periodo de cada asignatura cuando conste.

**REGLA DE NO CONSULTA:** no buscar, abrir ni interpretar documentos eliminados, ramas `archivo/*`, commits históricos o registros de correcciones de versiones previas como fuente de verdad. Solo acceder a ellos ante una solicitud expresa de investigación histórica. Una evidencia antigua no puede restaurar decisiones descartadas. Para actuar, comprobar contratos académicos, pruebas y documentos presentes en `main`.

## Antes de cualquier cambio

- Leer ARQ-01 y verificar qué capa del sistema se verá afectada.
- **ARQ-01 está cerrada:** FuentesAcadémicas sigue siendo la única entrada académica **por sesión**. Las fuentes actualmente registradas están en `datos/programas/<id>/academico.json`; Mecatrónica, Electrónica, Industrial, Mecánica y Química tienen oferta de grupos, con periodos de captura distintos; `js/programas.js` registra rutas, no fuentes institucionales adicionales. `fromRaw` es el adaptador interno de S0. No reintroducir lectores de formatos retirados.
- La extracción y conversión desde catálogo, oferta de horarios y malla sucede **íntegramente fuera del sistema**. No incorporar lectores, conversores, cargadores ni conexiones paralelas desde esos archivos a la aplicación.
- **Conservar** la normalización externa del SIA (`scripts/normalizar_oferta.py`), sus datos y sus pruebas porque sirven a la preparación de fuentes actuales.
- Los nombres, créditos, requisitos, tipologías, componentes, calendarios y vínculos académicos son **datos**, no constantes universales programadas. Las relaciones de prerrequisitos y los mínimos de créditos deben referenciar IDs válidos; una referencia rota es un error técnico, no un valor académico faltante.
- **Resiliencia obligatoria:** aceptar información incompleta sin inventar valores ni generar avisos por su ausencia. Mantener controles defensivos para riesgos técnicos reales; no retirarlos por no haber experimentado todavía un incidente. Distinguir un vacío académico válido de un error técnico del contrato; el dato ausente no bloquea ni crea falsos choques.
- Los grupos de actividad no se combinan salvo relación explícita del contrato.
- Los grupos de otras sedes se conservan; `agrupaciones[].analizable === false` los excluye de cálculos sin borrarlos. No inferir esa propiedad por prefijos dentro del programa.
- Mantener separadas las modificaciones personales del escenario y los datos de referencia académica. No modificar nombres, horas, grupos, créditos o referencias académicas sin evidencia y sin justificar cualquier diferencia.
- La encuesta de demanda DEM-01 es una **anotación personal opcional** por `posicionId`: sin cupos ni históricos, sin convertir formularios dentro del sistema. No confundir ausencia con cero ni solicitudes por grupo con cupos faltantes. Ver `docs/DEM-01.md`.
- La **unidad académica responsable** es una anotación **opcional y manual** por asignatura dentro del escenario personal (`malla[].unidad`). No deducirla a partir del profesor ni de una contratación temporal; no introducirla como requisito de la única entrada JSON. Debe recuperarse al cargar un escenario exportado.
- Los filtros de tipología/componente y unidad académica aparecen en las **ocho** vistas y cambian los resultados visibles, **sin mutar** la malla, grupos, bloques, relaciones ni datos personales. Todas las vistas, cuadros de detalle, cálculos y exportaciones analíticas respetan la misma selección activa; la descarga del escenario personal conserva las modificaciones completas, no solo la consulta.
- **REG-01 (escenarios):** los mínimos personales se guardan por ID y propiedad mediante `reqCredCambios`. Solo se acepta el formato de escenario vigente; no restablecer snapshots `{S}`, listas completas `reqCred` ni UI de conciliación. No añadir excepciones por carrera ni alterar la fuente; ver [REG-01](docs/REG-01.md).
- **REQ-C-01 (Mecatrónica):** TPI (SIA 2024045) exige 52 créditos aprobados de C y PAI (SIA 2017275) exige 65 créditos aprobados de C. Reglas desde la entrada normalizada, no constantes del motor. No modificar Trabajo de Grado; ver [REQ-C-01](docs/REQ-C-01.md).
- **TEMA-ALTURA-01 (UI):** modo oscuro predeterminado en todos los dispositivos, claro mediante `js/tema.js`/botón global con preferencia separada de escenarios, y altura intrínseca de la malla fuera de pantalla completa, según el semestre más largo. No inferir requisitos distintos de los indicados explícitamente en REQ-C-01; ver `docs/TEMA-ALTURA-01.md`.
- **LIB-01 (malla):** [Libre elección y distribución visual](docs/LIB-01.md). El filtro L solo vive en Prerrequisitos, los totales salen de posiciones de la entrada y la distribución sugerida excluye nivelación, no modifica S/S0 ni certifica requisitos por porcentaje. Los umbrales TPI 52 C y PAI 65 C se corrigieron por decisión explícita documentada en REQ-C-01; no cambiar 69 de Trabajo de Grado ni inferir reglas 70% Prog sin evidencia.
- **RESP-01 (pantallas):** consultar [adaptación de pantallas](docs/RESP-01.md). Mantener scroll interno en visualizaciones anchas, ejes completos y controles de zoom/ampliación de malla como estado UI (no académico). `jsdom` no sustituye una revisión de geometría real.
- **TONO-01 (presentación):** señales de asignatura por `S.malla[].comp` mediante `data-tipologia` y colores derivados de tokens existentes; una tipología desconocida queda neutra. Incrementar ligeramente `--line` y `--line2` sin tocar estados de choque/selección/demanda ni identidad de carrera. Consultar [TONO-01](docs/TONO-01.md).
- **UNI-UI-01 (estilo):** usar el selector de nueve programas de `js/programas.js` y la identidad por ID de `js/identidad.js`, separados de los resultados analíticos. Las nueve carreras tienen contratos académicos; Mecatrónica, Electrónica, Industrial, Mecánica y Química cuentan con oferta de grupos; las otras cuatro muestran sus mallas sin horarios verificados, no como planes u ofertas institucionales cargadas. Ver `docs/ESTILO-UNIVERSITARIO.md`.
- El cierre 1.0.0 retiró controladores de acciones sin controles reales; mantener la prueba `tests/rutas-ui.js` antes de crear o retirar botones, selectores y manejadores.
- Preservar funcionamiento estático y los escenarios personales del formato vigente. Mantener las ocho secciones, filtros, edición, mapa de calor, CSV, exportación/importación y restablecimiento. El motor puro está en `js/analisis.js`, las vistas curriculares en `js/vistas.js`, demanda en `js/demanda.js` y el estado/eventos en `js/app.js`.

## Ejecución y revisión

1. Partir del **estado actual documentado en ARQ-01**, no de una supuesta migración aún en curso. Un nuevo cambio de arquitectura requiere necesidad explícita, no reabrir fases ya cerradas.
2. Preferir actualizar únicamente los datos normalizados cuando cambie información académica.
3. Justificar cualquier cambio del contrato o de la frontera arquitectónica **antes de implementarlo** y actualizar ARQ-01.
4. Verificar integridad de cobertura fuente normalizada → escenario → resultados y comparar días/horas, no solo números de registros.
5. No modificar automáticamente la arquitectura ni añadir nuevos componentes por interpretación; mantener POO como separación de responsabilidades, no como proliferación de clases.
6. **No atribuir objetivos que el proyecto no ha establecido.** La falta de funciones no solicitadas no es un defecto; cualquier recomendación técnica debe demostrar efecto real sobre el alcance existente.
7. Ejecutar `npm ci && npm test` cuando corresponda y comprobar el resultado de GitHub Actions (PR y `main`) antes de dar por aceptada la publicación. Una prueba `jsdom` no reemplaza la revisión visual cuando cambie una vista.
8. **Incrementar y sincronizar la versión pública** si cambian recursos HTML, JS, CSS o JSON; comprobar el pie de página, el `<meta name="version">` y los parámetros `?v=` del HTML y de `js/iniciar.js`. La CI incluye `tests/versionado.js`; los cambios solo documentales no requieren incremento.
9. Tras fusionar, distinguir CI, `main`, Pages y contenido realmente servido. `package.json` es la versión pública de referencia. Ejecutar `npm run version:verificar` para comprobar pie/metadato/recursos y `npm run version:publicada` para certificar las respuestas HTTP contra la revisión local; el workflow `certificar-publicacion.yml` realiza este segundo control al integrar en `main`. Una pestaña antigua puede necesitar recarga; no atribuirle automáticamente la versión actual.
10. **Documentar en el propio código** las responsabilidades de clases y métodos importantes, formatos vigentes de entrada/salida, decisiones de cálculo, manejo de datos ausentes y límites de las vistas. Usar JSDoc para interfaces relevantes y comentarios próximos a reglas no obvias. No duplicar documentación evidente ni dejar comentarios desactualizados al modificar funciones.
11. **Comprobar los tres niveles de coherencia:** guías (ARQ-01, DEC-01, EST-01, REG-01), comentarios del código y pruebas reales. Una función antigua retirada no constituye requisito presente. `tests/solo-formatos-vigentes.js` protege la frontera de la entrada académica y la persistencia personal actuales.
12. **Comentar las unidades lógicas sin ruido:** en cada método crítico describir propósito, entrada/salida, efecto sobre S/S0 y criterios de ausencia. En las ramas particulares explicar el porqué. No añadir un comentario por cada asignación trivial; mantener comentarios con suficiente información para entender el código y actualizarlos junto a la implementación.

Si hay contradicción entre README o código heredado y ARQ-01, **ARQ-01 gobierna la arquitectura**. DEC-01 registra decisiones de alcance y EST-01 refleja el estado real; ninguna propuesta futura se considera aprobada por aparecer en un ejemplo. El funcionamiento existente solo puede reemplazarse mediante una modificación consciente, justificada y probada.

## Controles que ejecuta el propio repositorio

Antes de afirmar que una limpieza está completa, consultar el reporte generado por `npm run mantenimiento:auditar` y la ejecución correspondiente de [MNT-01](docs/MANTENIMIENTO-CONTINUO.md). No sustituir el inventario y las pruebas por una inspección de texto propia, ni interpretar "archivos clasificados" como "código sin errores". Los avisos necesitan una decisión con evidencia; el auditor no elimina código automáticamente. Si CI falla, no fusionar la PR.


## Regla de conservación documental

No reintroducir relatos de versiones, informes de migración terminada ni actas de corrección dentro de las guías operativas. Las modificaciones futuras se explican por su contrato actual, evidencia y prueba de regresión. La evidencia académica de `data/programas/` permanece disponible para verificar incertidumbres, pero **no** se carga como entrada paralela en el sitio.

## ARCHIVO HISTÓRICO — NO CONSULTAR NI HEREDAR

**Etiqueta obligatoria:** `HISTÓRICO | NO CONSULTAR | NO VIGENTE`.

**Destino de nuevos registros históricos:** rama `archivo/no-consulta-2026-11-18-v1.1.14`, carpeta `registros/no-consulta/AAAA-MM-DD/`. Conservar allí cada documento íntegro, identificado por fecha y ruta de procedencia. Los registros retirados anteriormente se recuperan en esa misma rama, en sus rutas originales.

**Protocolo de envío:** cuando una corrección, informe, explicación de fallos, plan descartado o registro de un proceso deje de ser vigente, primero copiar el documento completo a ese destino y comprobar que puede recuperarse; después retirarlo de la documentación de consulta de `main`, actualizando los enlaces. No archivar código operativo, pruebas de regresión, contratos o evidencia aún necesaria para decisiones vigentes. Nunca fusionar la rama de archivo con `main`.

**Prohibición de lectura por defecto:** no buscar, recorrer, indexar como contexto, citar ni aplicar documentos con esa etiqueta, ramas `archivo/*` o commits anteriores para desarrollar o corregir el proyecto. Solo consultarlos ante una petición explícita de investigación histórica. La información histórica nunca prevalece sobre el contrato, código, pruebas y documentación actuales de `main`.

Esta es una **política documental para colaboradores y agentes**, no un bloqueo de permisos de GitHub: los archivos pueden abrirse deliberadamente desde el historial público.
