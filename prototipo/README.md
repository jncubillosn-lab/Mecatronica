# Prototipo aislado · planeación de oferta 2027-1S

Este directorio es experimental y no cambia el contrato de `datos/programas/*/academico.json` ni la publicación principal. Se abre `index.html` directamente en un navegador; es autocontenido. La copia incrustada de datos corresponde a `datos/mecanica.json` y `datos/mecatronica.json`.

[Abrir versión de evaluación](https://rawcdn.githack.com/jncubillosn-lab/Mecatronica/b0c87b629849b536482e91277219040a7ca9249b/prototipo/index.html). El visor puede mostrar el aviso **Open the page** antes de cargar el HTML.

## Datos y límites
- Fuente prioritaria: programación departamental 20/11/2026. La oferta 2027-1 ya importada en main se complementa con cupo total e inscritos verificados frente al Excel. Se cotejaron 127 claves de grupo departamental relevantes a ambos catálogos, incluyendo cupos, inscritos, horarios, salones y profesores; dos salones de Mecanismos se recuperaron directamente del Excel. No se incorpora posgrado ajeno a los dos catálogos.
- La oferta externa de referencia se recupera de las dos bases anteriores y se etiqueta por periodo. Capacidad experimental: se usa el mayor valor entre 35 y el cupo disponible histórico como capacidad experimental. En ella, inscritos desconocidos no se restan (supuesto de simulación). Los nombres de departamento externos inferidos quedan por confirmar; otros permanecen vacíos.
- Identidad de grupo: código de asignatura, actividad y grupo; los grupos compartidos se cuentan una vez. No se importan identificadores personales de docentes del Excel.
- Se exige una actividad por tipo registrado y se descartan cruces; no se certifican emparejamientos no documentados. El motor de primíparos excluye nivelación y conserva 16 semanas como bloque. No incluye reservas institucionales de cupo ni otras carreras, ni garantiza disponibilidad de salones o profesores desconocida.
- Búsqueda con poda y reinicios deterministas. Un resultado completo o que alcanza una cota superior de capacidad prueba máximo en el modelo; si no alcanza la cota, es una solución válida sin prueba de máximo. El resultado incluye validación de capacidad conjunta y de ausencia de cruces.
- El informe identifica pares de grupos, no el número real de estudiantes afectados por cruces curriculares fuera de primer semestre. Alternativas automáticas: desplazamientos de 1–3 horas, no optimización exhaustiva ni creación de grupos. Comparación con demanda constante.
- El sitio principal permanece sin modificaciones. La vista de evaluación sirve el HTML de esta rama fijado a un commit mediante un visor externo de archivos públicos de GitHub. El HTML también se puede descargar y abrir sin servidor.

## Ejecución y pruebas
```sh
node prototipo/pruebas.cjs
```
Los resultados del motor ejecutados durante la preparación constan en `resultados-pruebas.json`. La prueba del motor cubre demanda cero, una sola carrera, demanda conjunta, saturación, demanda mayor que 100.000 y horarios inválidos. El navegador ejecuta el plan en un Worker cancelable. Se verificaron en navegador las seis funciones, incluida una asignación conjunta de 40 estudiantes y el guardado, listado y recuperación de un escenario en la biblioteca real.

## Biblioteca pública
Se copia el transporte exacto del cliente Fractalear; la API actual del Fractal rechaza escenarios que no sean diagramas. No se usa su carpeta ni su despliegue. El servicio separado del directorio cloud conserva el contrato guardar/listar/leer, pero valida escenarios académicos. El prototipo apunta por defecto a una instancia autorizada de Apps Script con carpeta propia. Para otra instancia, se debe configurar la carpeta privada en `cloud/Code.gs`, habilitar Drive v3 y actualizar la URL en Biblioteca. Las operaciones de guardado, listado y lectura se confirman con respuestas JSON del servicio. La exportación/importación local funciona sin red. La publicación excluye actividades docentes y notas para evitar difundir información no autorizada.
