# DAT-01 — Contratos independientes y ajustes académicos

Cada oferta declara su periodo cuando la fuente lo informa. Véase la [programación departamental 2027-1](#6-programación-departamental-2027-1) para Mecánica y Mecatrónica y la [revisión de agrupaciones de 2026-2](AGRUPACIONES-OFERTA-2026.md) para las ofertas de ese periodo.

**Estado vigente:** 1.2.6. Esta guía documenta la preparación académica por programa sin modificar ARQ-01 ni el lector web.

## 1. Propiedad y ubicación

Cada carrera **con datos verificados** publica un solo contrato normalizado:

- `datos/programas/mecatronica/academico.json`: contrato vigente de Mecatrónica.
- `datos/programas/<id>/academico.json`: convención para cualquier otra carrera que se habilite en el futuro.
- `data/programas/<id>/ajustes.json`: registro externo de correcciones verificadas y particulares de esa carrera; no es una fuente que consulte la web.

No se crean contratos de contenido ficticio. Los nombres `<id>` corresponden exactamente a las claves de `js/identidad.js`. Las rutas de las carreras habilitadas se registran en `js/programas.js`. `js/iniciar.js` valida que el `programa.id` del archivo corresponda al ID elegido. Un error de lectura nunca carga datos de otra carrera como respaldo.

El motor, filtros, horario, escenarios personales y vistas son comunes. El contrato conserva el esquema `versionEsquema: 1`: programa, componentes, caracteres, catálogo, malla, requisitos, oferta, agrupaciones, exclusiones, configuración y procedencia. Las colecciones y campos opcionales pueden permanecer vacíos, sin crear datos académicos.

## 2. Preparación y correcciones excepcionales

Los archivos de `data/programas/` son materiales de preparación externos. La app únicamente consulta el `academico.json` normalizado ya corregido. Las excepciones verificadas (por ejemplo, un cambio de horario o un mínimo de créditos aprobado) pueden guardarse en el registro separado de su carrera. **El registro no contiene instrucciones de programación, solo identificadores y valores.**

Ejemplo ilustrativo de una entrada nueva; no modifica ningún registro real:

```json
{
  "id": "correccion-documentada",
  "motivo": "Fuente verificada y decisión registrada",
  "ruta": ["oferta", {"codigoAsignatura": "CODIGO"}, "actividades", {"id": "ACTIVIDAD"}, "grupos", {"id": "GRUPO"}],
  "campo": "horarios",
  "anterior": [],
  "valor": [{"dia": "L", "inicio": "08:00", "fin": "10:00"}]
}
```

`ruta` atraviesa propiedades o busca **exactamente una entidad** por sus identificadores; nunca usa índices de lista. `campo` designa la propiedad existente que se corrige. `valor` es el valor académico verificado; `anterior` es obligatorio **para aplicar un cambio nuevo**, a menos que el contrato ya tenga el valor corregido. Esto impide sobrescribir una actualización posterior desconocida. Los IDs de ajuste deben ser únicos.

## 3. Aplicación y publicación

Desde la raíz del repositorio:

```bash
node scripts/aplicar-ajustes-academicos.js mecatronica --verificar
node scripts/aplicar-ajustes-academicos.js mecatronica --aplicar
npm test
```

`--verificar` no escribe archivos: confirma que los ajustes documentados ya se reflejan en el contrato. `--aplicar` solo modifica el contrato **de la carrera indicada**, tras validar todo el registro; si hay un ID inexistente, una coincidencia ambigua o un valor anterior inesperado, falla antes de escribir. Si todo coincide, el archivo se mantiene idéntico, sin reformateo ni cambios de bytes.

Después de una corrección se revisan contenido, integridad de referencias y días/horas, se incrementa la versión pública de los recursos publicados y se verifica GitHub Actions y Pages. El registro de ajustes no sustituye las pruebas académicas ni justifica modificar datos sin evidencia.

**Diferencia importante:** `analizable:false` y la ausencia de horarios son atributos **del contrato académico**. El registro externo sirve para decisiones de corrección, no para inventar combinaciones ni reglas específicas del motor. Los escenarios personales importados/exportados son independientes de ambas capas.

## 4. Cobertura y clasificación actuales

Cada una de las nueve carreras tiene un contrato normalizado propio. Mecatrónica, Electrónica, Industrial, Mecánica y Química disponen de oferta de grupos; las otras cuatro conservan la estructura del plan sin horarios cargados. El vacío no es un valor cero ni una prueba de que no existen clases.

Los registros externos `data/programas/<id>/revision-oferta-2026.json` y `revision-prerrequisitos-2026.json` conservan incertidumbres de las fuentes, pero **no son archivos consumidos por la aplicación**. Las condiciones sin equivalencia curricular acreditada no generan aristas ni parejas por suposición. Los cupos disponibles no se interpretan como capacidad total.

La [cobertura actual](AGRUPACIONES-OFERTA-2026.md) distingue grupos ofertados, agrupaciones proyectadas, grupos solo informativos y alternativas analizables. Los IDs, horarios y relaciones de `datos/programas/<id>/academico.json` prevalecen frente a recuentos de trabajos anteriores.

## 5. Grupo único de TPI

En los contratos con oferta 2026-2 de Química y Electrónica, TPI (`2024045`) dispone de un único grupo G1, lunes y miércoles de 14:00 a 16:00. Química conserva la posición curricular con código 2015737 sin declarar equivalencia normativa automática con 2024045. La prueba de contratos comprueba identidad y franjas. No regenerar grupos duplicados desde capturas antiguas.


## 6. Programación departamental 2027-1

Mecánica y Mecatrónica incorporan el Excel oficial «Programación 2027-1S Ingeniería Mecánica y Mecatrónica» del 20 de noviembre de 2026. Es un corte departamental parcial. La asignación por programa usa los códigos que tienen correspondencia en sus catálogos. En conjunto se incorporaron 39 de los 82 códigos del archivo, 12 de ellos en ambos programas. Los 43 códigos sin correspondencia quedan pendientes de clasificación. El Excel actualiza únicamente las actividades y grupos que documenta. Se conservan las demás ofertas, grupos y exclusiones de la referencia, con sus identidades y fechas. Dentro de una asignatura actualizada, los grupos previos ausentes del nuevo corte conservan su procedencia en el detalle y se consultan fuera del análisis. Un vacío de fecha sigue siendo un vacío.

| Programa | Códigos actualizados del Excel | Códigos de referencia | Total de asignaturas con registro de oferta |
|---|---:|---:|---:|
| Mecánica | 29 | 30 | 59 |
| Mecatrónica | 22 | 42 | 64 |

En Mecánica se incluyen 27 códigos de referencia de la Sede Bogotá que coinciden en ambos catálogos. Sus horarios y grupos se incorporan al JSON propio de Mecánica y se presentan como solo consulta en las posiciones curriculares correspondientes. El periodo figura cuando está respaldado por las fechas de la oferta. Los cuatro niveles semestrales de inglés están vinculados a sus códigos de catálogo. Las alternativas sin una posición asignada permanecen en `oferta`.

Una fila por docente puede repetir la misma sesión. El grupo conserva los docentes informados y una franja por día e intervalo, con las aulas en `detalleHorario`. `cuposDisponibles` es la diferencia entre cupo e inscritos al corte del Excel. Las fechas de cada grupo proceden del archivo.

La programación informa actividades y franjas. Se conservaron relaciones explícitas del contrato inmediatamente anterior únicamente cuando coincidían los grupos constituyentes y sus franjas en la nueva programación. Conservar una relación con esos datos mantiene la identidad de sus bloques. Las actividades sin relación respaldada se consultan por separado. TPI (2024045) queda con su único grupo de referencia de lunes y miércoles de 14:00 a 16:00 en las dos carreras. El Excel departamental no informa un horario para TPI en 2027-1.


## 7. Vigencia y prerrequisitos de Mecánica y Mecatrónica

| Carrera y norma | Expedición | Entrada en vigencia según Régimen Legal | Aplicación de sus prerrequisitos |
|---|---|---|---|
| Mecatrónica · [Acuerdo 6 de 2022](https://legal.unal.edu.co/rlunal/home/doc.jsp?d_i=100648) | 2 de junio de 2022 | 2 de junio de 2022 | Desde 2023-1 por el Acuerdo 9 |
| Mecatrónica · [Acuerdo 9 de 2022](https://legal.unal.edu.co/rlunal/home/doc.jsp?d_i=101786) | 28 de julio de 2022 | 17 de agosto de 2022 | Durante 2022-2 se aplicaron aún los del Acuerdo 18 de 2014 |
| Mecánica · [Acuerdo 10 de 2023](https://legal.unal.edu.co/rlunal/home/doc.jsp?d_i=109293) | 26 de octubre de 2023, Acta 31 | 1 de octubre de 2024 | Desde 2025-1S, según su artículo 4 |

El Acuerdo 10 de Mecánica cierra con la fecha del 5 de septiembre de 2024. Se conserva esa fecha como la que figura al pie del acto. Los artículos 4 y 5 distinguen el periodo de transición 2024-2S de la entrada en vigencia por publicación. El 2 de diciembre de 2026 que figura en los PDF consultados es la fecha de impresión.

**Mecatrónica.** El artículo 1 confirma los 52 créditos de C y el prerrequisito de Ingeniería y Desarrollo Sostenible para TPI, los 65 de C para Proyecto Aplicado de Ingeniería y los 69 de C para Trabajo de Grado. La versión del Gestor aplica 69 C a la posición existente (2017297). La modalidad 2017298 comparte ese requisito y los seis créditos del Trabajo de Grado. El contrato conserva los requisitos comunes de las optativas de Informática, Materiales y Procesos y Automatización y Control. Cada casilla de optativa documentada permite proyectar los créditos y los requisitos de la alternativa elegida.

**Mecánica.** El artículo 1 fija Álgebra Lineal y Cálculo Integral como prerrequisitos de Ecuaciones Diferenciales. La tabla de Álgebra Lineal carece de requisito. Se cargan los 65 créditos C de Proyecto Aplicado de Ingeniería (2017275) y los 69 créditos C de Trabajo de Grado (2017295). La modalidad 2017296 comparte el umbral de 69 C. Para TPI el artículo 1 enumera 2017276, 47 créditos C e Ingeniería y Desarrollo Sostenible. El Gestor conserva la oferta de referencia asociada al código 2024045, con su vínculo a Ingeniería y Desarrollo Sostenible. La equivalencia administrativa de códigos continúa pendiente. Para la simulación curricular se aplica el mínimo de 47 C a la posición existente del TPI de Mecánica, sin cambiar el código de oferta ni declarar equivalencia administrativa.

**Condiciones adicionales.** Ambos acuerdos indican Matemáticas Básicas para Cálculo Diferencial. Se muestra como nota porque la nivelación depende de la clasificación individual, según la [Dirección Nacional de Admisiones](https://admisiones.unal.edu.co/otras-pruebas/examen-final-de-matematicas-basicas/). El 70 % del plan se exige para las asignaturas de profundización y las prácticas especificadas por cada acuerdo. La regla corresponde a esas opciones de libre elección, cuyos créditos y requisitos se consultan en las tablas respectivas del acuerdo. En Mecánica, el Acuerdo 10 marca Fundamentos de Electricidad y Magnetismo (1000017) como obligatorio y exige Fundamentos de Mecánica y Cálculo Integral. La malla gráfica de referencia conserva una casilla flexible de Física y el catálogo capturado tenía otra tipología. Su ubicación por semestre queda pendiente de conciliar la distribución curricular con la Coordinación.

El [programa de Mecánica](https://ingenieria.bogota.unal.edu.co/es/programas-academicos/ingenieria-mecanica/) y el [programa de Mecatrónica](https://ingenieria.bogota.unal.edu.co/es/programas-academicos/ingenieria-mecatronica/) publican sus acuerdos de referencia. La malla gráfica aporta la distribución sugerida por semestre. Las tablas de los acuerdos respaldan los requisitos cotejados en esta sección.


### Optativas de Mecánica

La malla gráfica identifica las casillas de Física en III y V y de Ingeniería Térmica y Fluidos en VII y VIII. Los requisitos siguientes provienen del artículo 1 del Acuerdo 10. Las casillas conservan los créditos de referencia. La elección concreta debe cubrir los créditos exigidos en la agrupación.

| Agrupación | Alternativa | Prerrequisitos |
|---|---|---|
| Física | 1000020 · Fundamentos de Oscilaciones, Ondas y Óptica | Fundamentos de Mecánica y Cálculo Integral |
| Física | 1000018 · Fundamentos de Física Moderna | Ecuaciones Diferenciales |
| Física | 1000021 · Fundamentos de Mecánica de Fluidos | Fundamentos de Mecánica |
| Física | 2020122 · Física de Radiaciones | Matemáticas Básicas según clasificación individual |
| Ingeniería Térmica y Fluidos | 2017270 · Plantas Térmicas | Fundamentos de Transferencia de Calor |
| Ingeniería Térmica y Fluidos | 2017269 · Motores de Combustión Interna | Fundamentos de Transferencia de Calor |
| Ingeniería Térmica y Fluidos | 2017263 · Fundamentos de Turbomaquinaria | Fundamentos de Transferencia de Calor |
| Ingeniería Térmica y Fluidos | 2027953 · Termodinámica de Sistemas Energéticos | Fundamentos de Transferencia de Calor |

Las casillas de Física permiten seleccionar una alternativa y mostrar sus propios prerrequisitos. Para las dos posiciones de Ingeniería Térmica y Fluidos, el mapa representa el prerrequisito común de las cuatro opciones. [Artículo 1 del Acuerdo 10 de 2023](https://legal.unal.edu.co/rlunal/home/doc.jsp?d_i=109293) · [Malla gráfica de Mecánica](https://ingenieria.bogota.unal.edu.co/images/recursos/pregrado/IngMecanica/MallaCurricular-IngenieraMecnicaUNAL_Ac_86_-18_.pdf)


### Alternativas en el contrato

En las posiciones flexibles con alternativas verificadas, `optativas` contiene el código institucional, el nombre,
los créditos y los IDs curriculares de los prerrequisitos de cada opción. `nota` expresa condiciones que no tienen
una posición propia, como la nivelación según clasificación individual. `tituloOptativa` identifica la agrupación
en la malla. Mecánica y Mecatrónica incorporan las opciones comprobadas en los acuerdos citados.

## Planeación de la oferta

En la versión de esquema 1, los grupos de oferta pueden incluir el objeto opcional `planeacion`. Contiene `cuposTotales` e `inscritos` como enteros no negativos o nulos, `periodo`, `fuente` y una `clave` física compartida para desduplicar el mismo grupo entre carreras. `departamento` es opcional. Un cupo desconocido conserva el grupo y sus horarios. El campo previo `cuposDisponibles` conserva su significado y su vigencia. La simulación con cupos históricos es explícita y nunca modifica el contrato.

El cotejo con la programación departamental del 20 de noviembre de 2026 enriqueció 127 grupos físicos existentes. Para verificar integridad, al retirar exclusivamente `planeacion` deben recuperarse los contratos originales sin diferencias en ninguna colección.

En la simulación de primer semestre, Cálculo Diferencial (`1000004-B`) y Programación de Computadores (`2015734`) usan 20 cupos estimados por grupo de Bogotá sin capacidad confirmada. La simulación admite horarios históricos de Bogotá de estas dos asignaturas, incluidos los registros históricos de Mecánica marcados solo para consulta. Los grupos sin horario y los de otras sedes quedan fuera del cálculo. La elegibilidad de cada carrera se calcula aparte y el cupo físico se comparte cuando corresponde.
