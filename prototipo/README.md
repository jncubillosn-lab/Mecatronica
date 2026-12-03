# Prototipo aislado · planeación de oferta 2027-1S

Este directorio es experimental y no cambia el contrato de `datos/programas/*/academico.json` ni la publicación principal. Las funciones experimentales se pueden abrir desde `index.html`. En la versión web, **Vistas anteriores** reutiliza los ocho módulos del Gestor de la misma revisión. La copia incrustada de datos corresponde a `datos/mecanica.json` y `datos/mecatronica.json`.

[Abrir la versión de evaluación](https://rawcdn.githack.com/jncubillosn-lab/Mecatronica/bcf817cf22828323af177d9423f8d5048ff77517/prototipo/index.html). Si aparece el aviso del visor, pulsa **Open the page**.

## Datos y límites
- Fuente prioritaria: programación departamental 20/11/2026. La oferta 2027-1 ya importada en main se complementa con cupo total e inscritos verificados frente al Excel. Se cotejaron 127 claves de grupo departamental relevantes a ambos catálogos, incluyendo cupos, inscritos, horarios, salones y profesores; dos salones de Mecanismos se recuperaron directamente del Excel. No se incorpora posgrado ajeno a los dos catálogos.
- La oferta externa de referencia se recupera de las dos bases anteriores y se etiqueta por periodo. Capacidad experimental: se usa el mayor valor entre 35 y el cupo disponible histórico como capacidad experimental. En ella, inscritos desconocidos no se restan (supuesto de simulación). Los nombres de departamento externos inferidos quedan por confirmar; otros permanecen vacíos.
- Identidad de grupo: código de asignatura, actividad y grupo; los grupos compartidos se cuentan una vez. No se importan identificadores personales de docentes del Excel.
- Se exige una actividad por tipo registrado y se descartan cruces; no se certifican emparejamientos no documentados. El motor de primíparos excluye nivelación y conserva 16 semanas como bloque. No incluye reservas institucionales de cupo ni otras carreras, ni garantiza disponibilidad de salones o profesores desconocida.
- La búsqueda reutiliza un horario completo para varias personas mientras queden cupos en todos sus grupos. Conserva búsqueda individual como respaldo si la asignación por cohortes queda por debajo de la cota. El diagnóstico identifica cupos faltantes por asignatura y actividad, incluidos cupos compartidos, y distingue los cruces y una búsqueda inconclusa. Un resultado completo o que alcanza una cota superior de capacidad prueba máximo en el modelo; si no alcanza la cota, es una solución válida sin prueba de máximo. El resultado incluye validación de capacidad conjunta y de ausencia de cruces.
- El informe identifica pares de grupos, no el número real de estudiantes afectados por cruces curriculares fuera de primer semestre. Alternativas automáticas: desplazamientos de 1–3 horas, no optimización exhaustiva ni creación de grupos. Comparación con demanda constante.
- El sitio principal permanece sin modificaciones. La vista de evaluación sirve el HTML de esta rama fijado a un commit mediante un visor externo de archivos públicos de GitHub. Desde el HTML descargado funcionan las seis funciones experimentales; las vistas anteriores requieren servir el repositorio por HTTP para cargar sus recursos y sus contratos.

## Orden y compactación del plan

El motor prioriza la cobertura y el equilibrio entre carreras. Entre planes equivalentes busca usar menos grupos físicos y, a igualdad de grupos, menos horarios distintos. Busca reutilizar grupos ya abiertos y prueba redistribuciones que conservan la cobertura por carrera. La suma de los mínimos de grupos por asignatura y actividad es una cota inferior por capacidad para esa cobertura. Alcanzarla certifica el mínimo de grupos físicos. La cantidad de horarios distintos se reporta como el mejor resultado encontrado por la búsqueda.

El plan se ordena por carrera y de mayor a menor número de estudiantes, con numeración independiente por carrera. Los grupos se ordenan por asignatura, actividad y número. El CSV agrupado contiene una fila por grupo de cada horario y un rango consecutivo de estudiantes. El CSV detallado conserva una fila por estudiante y grupo.

## Vistas anteriores y propuestas

La consulta reutiliza Inicio, Interferencias, Asignaturas, Grupos, Horarios, Mapa de calor, Demanda y Prerrequisitos. Usa como referencia los contratos ARQ-01 recuperados en `main` (`3024d4b49d56`), complementados en memoria por grupos identificables de la base experimental, sin deducir nuevas agrupaciones de actividades. La copia de la propuesta aplica los horarios y cierres con correspondencia verificable. Los cupos parciales y el departamento por grupo se consultan en Diagnóstico y propuestas.

En Profesores, el filtro de departamento consulta las unidades responsables de los grupos. Este filtro no atribuye una afiliación laboral al profesor y conserva su carga completa en la ficha.

## Ejecución y pruebas
```sh
node prototipo/pruebas.cjs
```
Los resultados del motor ejecutados durante la preparación constan en `resultados-pruebas.json`. La prueba del motor cubre demanda cero, una sola carrera, demanda conjunta, saturación, demanda mayor que 100.000 y horarios inválidos. El navegador ejecuta el plan en un Worker cancelable. Se verificaron en navegador las seis funciones, incluida una asignación conjunta de 40 estudiantes y el guardado, listado y recuperación de un escenario en la biblioteca real.

## Biblioteca pública
Se copia el transporte exacto del cliente Fractalear; la API actual del Fractal rechaza escenarios que no sean diagramas. No se usa su carpeta ni su despliegue. El servicio separado del directorio cloud conserva el contrato guardar/listar/leer, pero valida escenarios académicos. El prototipo apunta por defecto a una instancia autorizada de Apps Script con carpeta propia. Para otra instancia, se debe configurar la carpeta privada en `cloud/Code.gs`, habilitar Drive v3 y actualizar la URL en Biblioteca. Las operaciones de guardado, listado y lectura se confirman con respuestas JSON del servicio. La exportación/importación local funciona sin red. La publicación excluye actividades docentes y notas para evitar difundir información no autorizada.
