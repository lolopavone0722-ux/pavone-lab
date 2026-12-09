# Paso 0 — mutantes unc-31 de Randi et al. 2023 (9/12/2026, 02:00 a 02:40)

**Solo estructura.** De la señal se usó únicamente dónde hay huecos (neurona seguida o no) y, para el ruido, los 10 s
**antes** de cada pulso. Ninguna ventana posterior a un estímulo entró en ningún número. Script: `paso0.py`
(probado de punta a punta); salidas en `resultados/`.

## De dónde salen los datos
- **Los unc-31 no están en DANDI 001075** (0 de 18 sesiones aparecen ahí). Están en el OSF de los mismos autores
  (e2syt): `exported_data_unc31.tar.gz`, 84.924.311 bytes, sha256 `8b99f661…2af321a`, 10/5/2023 (hay una versión
  "pre_review" de 2022 que no se usa). Mismo formato que los WT. CC-BY-4.0 (Randi, Sharma, Dvali, Leifer; Nature 2023).
- WT para la memoria: `exported_data.tar.gz` (sha256 `d6e7b3d9…f6ce836`, el mismo de siempre), los 113 gusanos.
- Ningún gusano unc-31 repite nombre de sesión con un WT.

## Números
- **18 gusanos unc-31**, Δt 0,5 s, 37 min de mediana. **3 sin ninguna neurona identificada** (0, 3, 4) y **3
  grabaciones cortas** (5, 6 y 7: 12, 6 y 5 min; 9, 5 y 4 pulsos válidos). Quedan **12 útiles** con 34 a 53 pulsos
  válidos (528 pulsos válidos en total, mediana 38 por gusano contra 31 en los WT).
- **Pulso válido** = blanco identificado y seguido (≥ 70% de los volúmenes en los 10 s antes y los 10 s después) y
  ventana entera dentro de la grabación (definición de la confirmación del par).
- **Pares:** 36.201 filas (pulso × neurona B seguida), 13.185 pares A→B distintos. **El 97% de las filas tiene su par
  visto en los WT** (12.521 pares); mediana de 11 observaciones en 9 gusanos WT por fila; el 86% de las filas tiene el
  par en ≥ 3 gusanos WT. 123 de las 125 neuronas estimuladas y las 163 neuronas B también aparecen en los WT. El 73% de
  las filas tiene el par en otro gusano unc-31 (sirve para la comparación "memoria WT contra memoria unc-31").
- **Factibilidad 0/5/10/20:** con los pulsos 21 en adelante como prueba (los mismos para todos los N), los 12 gusanos
  útiles tienen 14 a 33 pulsos de prueba (18.751 filas de prueba; el 97% con memoria WT). Los otros 6 no alcanzan.
- **Pares de prueba ya vistos en los primeros N pulsos propios** (con B medida): con N = 5, de 0% a 20% según el
  gusano (casi siempre 0%); con N = 10, de 0% a 40%; con N = 20, de 7% a 47%. Con pocos pulsos, lo "propio" del gusano
  es casi solo la respuesta general de B, no la del par.
- **Ruido de base (antes del pulso):** σ de ΔF/F mediana **0,069 en unc-31 contra 0,060 en WT** (~15% más) y deriva
  tercio 3 / tercio 1 de **1,31 contra 1,18**. Dos gusanos derivan mucho: el 16 (3,05) y el 1 (1,96). Regla 24: el
  criterio tiene que usar σ del mismo tercio, como en el examen del par.

## Potencia (aproximada, con el desvío por gusano del "tipo de cambio" en WT)
- Si el efecto de la memoria fuera igual que en los WT (CON − SIN ≈ +0,005 de AUC; desvío por gusano ≈ 0,010), con
  **12 gusanos la potencia es ~40%** y el efecto mínimo detectable al 80% es ~0,008-0,009. Con 9 gusanos (si se
  guardaran 3 para un examen aparte), ~32%.
- Lectura: **un positivo sería informativo; un negativo, casi seguro, no concluyente.** Separar un examen dentro de los
  unc-31 hunde la potencia todavía más.

## Veredicto del paso 0: PASA CON CONDICIONES
La estructura alcanza para 0/5/10/20 pulsos con pulsos de prueba aparte, y la cobertura de memoria es casi total. El
límite es el número de gusanos (12). Decisiones para el criterio (antes de mirar respuestas):
1. Entrenar todo (pesos del modelo, tasas, memoria) **solo con WT** y usar los **12 unc-31 enteros como examen**, abierto
   una vez. La prueba del programa (efecto inventado) se hace con WT o con datos simulados, nunca con unc-31.
2. Fijar de antemano que, sin significancia, el veredicto es **"no concluyente"** (no "la memoria no sirve"), e informar
   el efecto mínimo detectable.
3. σ por tercio (regla 24) y respuesta descontando la espontánea (reglas 21 y 25).
4. Revisor externo del criterio (Gemini 4 Hydrogen por API; la clave `~/.gemini_key` **no está en este espacio de
   Claude**: hay que volver a traerla del Drive).
