# Fase: búsqueda de "mapas" — cribado en paralelo (9/12/2026, madrugada)

**Norte (PRIMORDIAL):** "una lente que la evolución ya afinó para el mundo real". Pregunta de cada prueba:
1. ¿La IA con el mapa biológico hace algo que sola no hace (sobre todo con pocos ejemplos)?
2. ¿Un módulo artificial simple hace lo mismo?

Esto es **cribado**: decide si vale abrir una fase de confirmación. Todo se midió en datos de **desarrollo**, dejando
un sujeto afuera por vez. Los **exámenes están guardados y sin abrir**. Criterios congelados antes de leer la señal
(`mapas/eeg3061/criterio.md`, `mapas/seeg/criterio.md`).

## Resumen en una línea
Los dos estudios corridos **pasan la vara del cribado**. En EEG el mapa de la población ayuda bastante cuando hay pocos
ensayos propios. En SEEG la señal es **real pero chica**, y casi desaparece en cuanto hay 1 o 2 pulsos propios.
Ninguno es todavía un resultado confirmado.

---

## 1. EEG humano — "mapa del P300" de otras personas (ds003061, licencia CC0)
- **Datos:** 13 personas, oddball auditivo, 64 canales. Examen guardado: sub-001, sub-008, sub-009. Desarrollo: 10.
- **Tarea:** distinguir el tono raro del estándar (secundaria: distractor contra estándar). Calibración con N ensayos de
  la tanda 1 (N = 5, 10, 20, 40); prueba en la tanda 3.
- **Modelos (LDA con shrinkage):**
  - SIN: solo lo propio.
  - MAPA: pesos propios + pesos promedio de las otras personas.
  - PLANTILLA: rival "de libro", una campana alrededor de Pz entre 200 y 500 ms.
  - BARAJADO: el mapa poblacional con los canales mezclados, 20 veces.
- **Vara:** con N = 5 o 10, MAPA − PLANTILLA con IC > 0 y MAPA supera ≥ 19 de 20 barajados.

| Tarea principal (raro) | SIN | MAPA | PLANTILLA | MAPA − PLANTILLA (IC 95%) | personas a favor |
|---|---|---|---|---|---|
| N = 5 | 0,636 | 0,695 | 0,673 | +0,023 (−0,008 a +0,051) | 7/10 |
| N = 10 | 0,713 | 0,753 | 0,706 | **+0,046 (+0,014 a +0,079)** | 7/9 |
| N = 20 | 0,718 | 0,762 | 0,708 | +0,053 (+0,018 a +0,090) | 7/9 |
| N = 40 | 0,757 | 0,801 | 0,715 | +0,086 (+0,048 a +0,120) | 8/9 |

- MAPA supera los 20 barajados en todos los N (mediana 20/20).
- El mapa poblacional **solo**, sin ningún dato propio, da AUC 0,745 a 0,768. Le gana a lo propio solo hasta tener ~40
  ensayos (SIN con N = 40: 0,757).
- Tarea secundaria (distractor): MAPA − SIN entre +0,036 y +0,044, siempre con IC > 0.
- Fuente: `mapas/eeg3061/resultados/cribado_resumen.json`.
- **Veredicto del cribado: PASA** (en N = 10).
- **Peros:**
  - La transferencia entre personas ya es conocida en interfaces cerebro-computadora.
  - La plantilla rival era tosca.
  - El examen tiene solo 3 personas.

## 2. SEEG humano con estimulación — "si estimulo acá, responde allá" (Parmigiani et al. 2022, OSF WSGZP, CC BY-NC-SA)
- **Datos:** 36 pacientes con epilepsia. Examen guardado: 9 pacientes nunca tocados (`reparto.txt`).
- **Desarrollo:** 27 pacientes, 31.419 pares canal × tanda, el 33,8% responde.
- **Verdad:** z ≥ 6 con la segunda mitad de los pulsos.
- **Lo propio:** z con los primeros N pulsos.
- **Modelos (logística):**
  - DISTANCIA, el rival simple: distancia, intensidad y lo propio.
  - MAPA: lo mismo + qué tan seguido respondió ese par de zonas en **otros pacientes** (coordenadas MNI, ≤ 10 mm en los
    dos extremos).
  - Control: el mapa con las coordenadas de los otros pacientes rotadas al azar, 20 veces. Conserva las distancias y
    destruye "qué zona es".
- **Vara:** con N ≤ 2, MAPA − DISTANCIA con IC > 0 y MAPA supera ≥ 19 de 20 rotaciones.

| Pulsos propios | DISTANCIA | MAPA | MAPA − DISTANCIA (IC 95%) | pacientes a favor | rotaciones superadas |
|---|---|---|---|---|---|
| 0 | 0,750 | 0,762 | **+0,012 (+0,007 a +0,018)** | 22/27 | 20/20 |
| 1 | 0,807 | 0,812 | +0,005 (+0,003 a +0,008) | 22/27 | 20/20 |
| 2 | 0,834 | 0,837 | +0,003 (+0,002 a +0,005) | 21/27 | 20/20 |
| 4 | 0,856 | 0,858 | +0,002 (+0,001 a +0,003) | 22/27 | 20/20 |

- "Rotaciones superadas": AUC media de MAPA contra la de cada rotación. Por paciente, la mediana es 20, 20, 19 y 18 de
  20.
- Fuente: `mapas/seeg/resultados/cribado_resumen.json`, `cribado_por_paciente.csv`.
- **Veredicto del cribado: PASA formalmente, efecto chico.**
- El mapa agrega algo que la distancia no tiene y que se pierde al rotarlo. Eso apunta a que depende de **qué zona
  es**, con el pero de abajo.
- Ayuda sobre todo cuando no hay datos propios: +0,012 de AUC, del orden del mapa del gusano (+0,007).
- Con un pulso propio el aporte cae a la mitad, y con cuatro casi no se nota.

- **Pero honesto:** la rotación puede llevar puntos fuera del cerebro. Entonces el mapa rotado tiene menos vecinos y se
  parece al de distancia, y "supera las rotaciones" casi repite "supera a DISTANCIA". Para confirmar hace falta un
  control que conserve la cantidad de vecinos (propuesta de regla 43).
- Sin revisor externo: la API de Gemini dio 503 y después quedó sin cupo diario. Queda para la confirmación.

### Desvíos declarados (SEEG)
- El criterio listaba N = 0, 1, 2, 4, 8; el código corrió N = 0, 1, 2, 4. N = 8 no entra en la vara (N ≤ 2).
- El bootstrap usó semillas 1000-2999 en lugar de "semilla 0" (2.000 réplicas igual). No cambia la decisión.
- La lectura "supera ≥ 19 de 20 rotaciones" se informa de las dos formas (agregada y mediana por paciente). En N ≤ 2 las
  dos pasan.
- La prueba del código se corrió primero con 17 de los 27 pacientes de desarrollo (mismo resultado en dirección). No es
  examen.

---

## Qué NO se corrió (decirlo directo)
- **Allen (corteza visual de ratón)** y **flyvis (mapa del ojo de la mosca)** quedaron para la próxima. No hubo tiempo
  en este chat.

## Qué sigue (propuesta)
1. **Confirmación EEG:**
   - abrir el examen (3 personas);
   - sumar otros datos P300 públicos para tener más personas;
   - usar una plantilla rival más fuerte (por ejemplo, el promedio de un estudio distinto).
2. **Confirmación SEEG:**
   - abrir el examen (9 pacientes) con exactamente este código.
   - Si el +0,012 con 0 pulsos se repite, es el segundo "mapa" del proyecto, y el primero en humanos.
3. Correr Allen y flyvis con el mismo molde (criterio → desarrollo → examen).

## Archivos
- Código: `mapas/eeg3061/eeg_mapas.py`, `mapas/seeg/seeg_mapas.py`, `mapas/seeg/zip_partido.py`.
- Resultados agregados: `mapas/*/resultados/`. No se suben datos crudos: SEEG es solo para uso no comercial; se
  publican solo el código y los números agregados.

## Fuentes y licencias
- EEG: OpenNeuro ds003061 (CC0).
- SEEG: Parmigiani et al. 2022, Brain Stimulation 15:664, OSF WSGZP (CC BY-NC-SA 4.0). Acá van solo el código y AUCs
  agregadas por paciente (uso no comercial, citar a los autores). Los datos crudos no se redistribuyen.
