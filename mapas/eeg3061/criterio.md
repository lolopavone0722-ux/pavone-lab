# Cribado de mapas — EEG de sorpresa (ds003061) · criterio escrito antes de mirar la señal (9/12/2026, ~04:35)

Contexto: norte "una lente que la evolución ya afinó para el mundo real" (`idea_coprocesador_biologico.md`). Esto es
**cribado exploratorio**: decide si vale una fase de confirmación, no confirma nada.

## Datos
OpenNeuro ds003061 (Delorme; Rishikesh), 13 personas × 3 corridas de 13 min, 750 sonidos por corrida: 70% estándar
(500 Hz), 15% raro (1000 Hz, hay que apretar un botón), 15% distractor (ruido blanco). Biosemi 64 canales, 256 Hz.
Nunca usado en el proyecto (solo se verificó la duración al compactarlo el 6/12).
- **Examen guardado (sin tocar):** las 3 personas con sha256(participant_id) más chico: **sub-001, sub-008 y sub-009**
  (elegidas por código antes de leer señal; solo se miraron nombres de archivos y eventos de sub-001 corrida 1). Se abren solo en una fase de confirmación con criterio propio.
- **Desarrollo:** las otras 10, dejando una persona afuera por vez.

## Tarea (lo que la IA tiene que hacer)
Distinguir, ensayo por ensayo, el sonido **raro** del **estándar** en una **persona nueva** con pocos ensayos de
calibración. Calibración: los primeros N raros y N estándares de la corrida 1 (orden temporal), N = 5, 10, 20, 40.
Raro = `oddball` + `oddball_with_reponse`; distractor = `noise` + `noise_with_reponse`. Prueba: todos los raros y estándares de la corrida 3 (otra sesión). Secundaria: distractor contra estándar.

## Señal
Referencia promedio; filtro 1–20 Hz sobre la señal continua; épocas −200 a 800 ms; base −200 a 0. Rasgos: promedio
de 8 ventanas de 100 ms (0–800 ms) × 64 canales = 512. Cada persona se estandariza con sus propios ensayos de
calibración (media y desvío por rasgo).

## Modelos (misma regla de combinación para todos los "previos")
- **SIN (IA normal):** LDA con encogimiento automático, solo con los 2N ensayos propios.
- **MAPA (lente biológica):** dirección discriminante aprendida en las **otras 9 personas** de desarrollo (LDA con
  encogimiento sobre todos sus ensayos, cada persona estandarizada con su corrida 1). Combinación:
  w = w_propio/‖w_propio‖ + w_previo/‖w_previo‖.
- **PLANTILLA (rival simple, pregunta 2):** previo "de libro": positividad máxima en Pz, de 200 a 500 ms (ventanas 3, 4 y 5; corregido a las ~04:40 antes de leer señal: decía "250 a 500", que no coincide con las ventanas de 100 ms); peso espacial
  gaussiano por distancia a Pz en el cuero cabelludo (σ = 0,35 de la distancia Pz–Fpz, coordenadas de electrodes.tsv),
  ventanas 3, 4 y 5 con peso 1, el resto 0. Misma combinación.
- **BARAJADO:** el previo de MAPA con los canales permutados (misma forma temporal, otra topografía; 20 permutaciones,
  semillas 0-19).
- Se informan también los previos solos (sin datos propios).

## Medida y lectura (fijas)
AUC por persona en la corrida 3. Diferencias por persona (MAPA − SIN, MAPA − PLANTILLA, MAPA − BARAJADO) para cada N;
IC 95% por bootstrap de personas (2.000, semilla 0), a favor / en contra.
- **Pasa a confirmación** si con N = 5 o N = 10: MAPA − PLANTILLA con IC > 0 **y** MAPA supera a ≥ 19 de 20 barajados.
- Si MAPA gana a SIN pero empata con PLANTILLA: la biología fue **maestra** (la lente cabe en una regla de libro).
- Si MAPA no gana a SIN: no hay lente útil acá.
Chequeo de código: con las etiquetas de la prueba barajadas, todas las AUC deben quedar ≈ 0,5.
