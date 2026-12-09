# Cribado de mapas — SEEG humano con estimulación (Parmigiani et al. 2022) · criterio antes de leer señal (9/12/2026, ~04:35)

Contexto: norte "una lente que la evolución ya afinó para el mundo real". **Cribado exploratorio**: decide si vale una
fase de confirmación. Es el análogo humano del mapa del gusano: ¿"si estimulo esta zona, responde aquella", aprendido en
otros pacientes, ayuda a predecir a un paciente nuevo con pocos pulsos?

## Datos
Parmigiani et al. 2022 (*Brain Stimulation* 15:664), OSF WSGZP, `ccepcoreg-bids` (zip partido, 24 GB), **CC BY-NC-SA
4.0** (uso no comercial; citar). 36 pacientes con epilepsia, SEEG con estimulación de pulso simple. Épocas cortadas por
los autores (−0,3 a +0,7 s, 1000 Hz, bipolar). El proyecto miró antes (8/12, otro espacio) solo fichas y épocas de 7
pacientes para una pregunta distinta (variación del estímulo, regla 9); **ninguna respuesta se usó para esta pregunta**.
- **Examen guardado:** 9 pacientes (25%) con sha256(participant_id) más chico **entre los que nunca se tocaron**
  (el 8/12 se usaron sub-02, sub-15, sub-21 y las tandas de intensidad de sub-05, sub-07 y sub-12; esos 6 van solo a
  desarrollo). Lista en `reparto.txt`, fijada por código antes de leer señal.
- **Desarrollo:** el resto, dejando un paciente afuera por vez.

## Respuesta (etiqueta)
Para cada tanda (un sitio estimulado, un tipo de estímulo, 15-60 pulsos) y cada canal de registro (excluidos los que
comparten contacto con el sitio estimulado y los marcados como malos por los autores):
- z = máx |media de las épocas| entre 15 y 300 ms ÷ desvío de esa media entre −300 y −15 ms.
- **Verdad:** "responde" si z ≥ 6 calculado con la **segunda mitad** de los pulsos de la tanda.
- Lo propio del paciente: el mismo z con los **primeros N pulsos**, N = 0, 1, 2, 4, 8.

## Modelos (logística L2, C = 1, rasgos estandarizados; entrenados en los pacientes de desarrollo menos el que se mide)
- **DISTANCIA (rival simple, pregunta 2):** log de la distancia entre el punto medio del sitio estimulado y el canal,
  intensidad del estímulo, y lo propio (z con N pulsos, N).
- **MAPA (lente biológica):** lo mismo + probabilidad de respuesta en **otros pacientes** para pares con el sitio
  estimulado a ≤ 10 mm del sitio y el canal a ≤ 10 mm del canal (coordenadas MNI), encogida hacia la tasa por
  distancia (α = 5), y log de cuántos pares la sostienen.
- **MAPA_ESPEJO (control):** el mapa construido con los otros pacientes reflejados izquierda-derecha cuando caen en el
  hemisferio opuesto no se usa; en su lugar, mapa con las coordenadas de los otros pacientes **rotadas al azar** dentro
  del cerebro (20 rotaciones, semillas 0-19), que conserva distancias y destruye "qué zona es".
Si faltan coordenadas MNI en los archivos, se informa y el cribado se rehace con las etiquetas anatómicas que traigan.

## Medida y lectura
AUC por paciente (pares canal × tanda) para cada N. MAPA − DISTANCIA por paciente, IC 95% bootstrap (2.000, semilla 0).
- **Pasa a confirmación** si con N ≤ 2: MAPA − DISTANCIA con IC > 0 **y** MAPA supera a ≥ 19 de 20 rotaciones.
- Si empata con DISTANCIA: no hay mapa más allá de "lo cercano responde" (la biología no agrega nada propio acá).
