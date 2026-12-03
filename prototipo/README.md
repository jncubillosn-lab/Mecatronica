# Prototipo aislado · planeación de oferta 2027-1S

Este directorio es experimental y no cambia el contrato de `datos/programas/*/academico.json` ni la publicación principal. Se abre `index.html` directamente en un navegador; es autocontenido. La copia incrustada de datos corresponde a `datos/mecanica.json` y `datos/mecatronica.json`.

## Datos y límites
- Fuente prioritaria: programación departamental 20/11/2026. La oferta 2027-1 ya importada en main se complementa con cupo total e inscritos verificados frente al Excel. Se cotejaron 127 claves de grupo departamental relevantes a ambos catálogos, incluyendo cupos, inscritos, horarios, salones y profesores; dos salones de Mecanismos se recuperaron directamente del Excel. No se incorpora posgrado ajeno a los dos catálogos.
- La oferta externa de referencia se recupera de las dos bases anteriores y se etiqueta por periodo. Capacidad experimental: máximo de 35 y cupo disponible histórico, no capacidad real. En ella, inscritos desconocidos no se restan (supuesto de simulación). Los nombres de departamento externos inferidos quedan por confirmar; otros permanecen vacíos.
- Identidad de grupo: código de asignatura, actividad y grupo; los grupos compartidos se cuentan una vez. No se importan identificadores personales de docentes del Excel.
- Se exige una actividad por tipo registrado y se descartan cruces; no se certifican emparejamientos no documentados. El motor de primíparos excluye nivelación y conserva 16 semanas como bloque. No incluye reservas institucionales de cupo ni otras carreras, ni garantiza disponibilidad de salones o profesores desconocida.
- Búsqueda con poda y reinicios deterministas. Un resultado completo o que alcanza una cota superior de capacidad prueba máximo en el modelo; si no alcanza la cota, es una solución válida sin prueba de máximo. El resultado incluye validación de capacidad conjunta y de ausencia de cruces.
- El informe identifica pares de grupos, no el número real de estudiantes afectados por cruces curriculares fuera de primer semestre. Alternativas automáticas: desplazamientos de 1–3 horas, no optimización exhaustiva ni creación de grupos. Comparación con demanda constante.
- El sitio principal permanece sin modificaciones. La rama no tiene un despliegue Pages propio; se puede descargar el HTML y abrirlo sin servidor. No se redirige el Pages principal.

## Ejecución y pruebas
```sh
node prototipo/pruebas.cjs
```
Los resultados del motor ejecutados durante la preparación constan en `resultados-pruebas.json`. Las seis vistas fueron ejecutadas con DOM simulado; la interacción y presentación todavía requieren una prueba manual en navegador.

## Biblioteca pública
Se copia el transporte exacto del cliente Fractalear; la API actual del Fractal rechaza escenarios que no sean diagramas. No se usa su carpeta ni su despliegue. El servicio separado del directorio cloud conserva el contrato guardar/listar/leer, pero valida escenarios académicos. El propietario debe autorizar una carpeta independiente y desplegarlo como Apps Script, después configurar su URL en la pestaña Biblioteca. La exportación/importación local funciona sin red. La publicación excluye actividades docentes y notas para evitar difundir información no autorizada.
