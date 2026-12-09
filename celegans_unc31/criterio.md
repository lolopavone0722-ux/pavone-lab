# Criterio — ¿la memoria de otros gusanos le ahorra pulsos a una IA en un gusano nuevo? (unc-31)

Escrito el 9/12/2026 a las ~02:45, **antes de escribir el código de la corrida y antes de mirar cualquier respuesta de
los unc-31**. Del unc-31 solo se miró la estructura (paso 0: huecos, etiquetas, tiempos y σ de las bases previas a cada
pulso; `paso0/RESUMEN.md`). Pedido de Lorenzo (02:26): seguir con los 12 gusanos útiles y "una vara justa a la cantidad de
gusanos". No se copian ni multiplican gusanos como evidencia (copiar no suma información, y elegir "los que responden
bien" obliga a mirar las respuestas); los gusanos repetidos y re-muestreados se usan solo en la prueba del programa,
con los WT ya gastados.

## Qué se confirma
La exploración del "tipo de cambio" en los WT de desarrollo (`celegans_001075_k7q2/exploracion_par/criterio_tipo_cambio.md`,
8/12): con la memoria del par A→B aprendida en otros gusanos, el modelo CON le ganó al modelo SIN por +0,0053 / +0,0053 /
+0,0049 / +0,0047 de AUC con N = 0 / 5 / 10 / 15 pulsos propios (64 gusanos), y CON(0) rindió como SIN con ~10-15 pulsos.
Acá se repite **la misma medida** en datos nunca vistos: los mutantes unc-31 del mismo estudio, con la memoria aprendida
**solo en los WT**. Es una transferencia más dura (otro genotipo).

## Datos
- **Entrenamiento (todo):** los 113 WT (`exported_data.tar.gz`, sha256 `d6e7b3d9…f6ce836`), grabación entera, ya
  gastados. Pesos de los modelos, tasas espontáneas, respuesta general de B, potencia de A y memoria del par: todo sale
  de acá.
- **Examen (se abre una vez):** los unc-31 (`exported_data_unc31.tar.gz`, sha256 `8b99f661…2af321a`, OSF e2syt), grabación
  entera. Ningún número de los unc-31 entra en ningún peso, tasa ni elección.
- **Etiqueta de respuesta:** la del examen del par (`confirma_examen.extraer_tercios`, sin cambios): respuesta de 10 s,
  base de 10 s, |pico de ΔF/F suavizado| ≥ max(3σ, 0,10), con **σ del mismo tercio de la grabación** (regla 24); pulso
  válido = blanco identificado, seguido y que responde a su propia estimulación; filas solo donde B está seguida.
  Ventanas sin pulso al azar (semilla 2, como en el examen) para la tasa espontánea (reglas 21 y 25).
- **Inclusión (igual que en la exploración):** gusanos con **≥ 20 pulsos válidos**; pulsos en orden temporal; rango 0
  = primer pulso válido. Si después del filtro de blanco quedan menos de 12 gusanos unc-31, se sigue con los que queden
  y se informa (el paso 0 contó 12 con ≥ 34 pulsos estructurales, antes del filtro de blanco).
- Los ids de los gusanos unc-31 se corren +1000 para que no choquen con los WT.

## Modelos (sin cambios respecto de `tipo_cambio.py`)
Logística L2, C = 1, rasgos estandarizados con los WT, encogimiento α = 5.
- **Común (SIN):** tasa espontánea de B, respuesta general de B y potencia de A (de los WT); actividad previa de B en el
  ensayo; cuántas veces se estudió el par en los WT (log); lo propio del gusano en sus primeros **N = 0, 5, 10, 15**
  pulsos: respuesta de B (encogida hacia la de los WT) y su cantidad, respuesta del par en ese gusano (encogida hacia la
  de B) y su cantidad. **SIN ya incluye la memoria "genérica"** (cómo responde B a cualquier estímulo en otros gusanos),
  así que CON − SIN mide solo lo que aporta saber **qué neurona se estimuló** (el tercer modelo del plan queda adentro).
- **CON:** común + respuesta del par A→B en los WT (y su interacción con la cantidad).
- Pulsos de prueba: rango ≥ 15 (los mismos para todos los N). Los WT con ≥ 20 pulsos aportan sus filas de rango ≥ 15
  para entrenar (rasgos de otros gusanos dejando afuera al propio, como en la exploración).

## Medida principal y vara (fija, pensada para 12 gusanos)
- Por gusano w: **D_w = media sobre N ∈ {0, 5, 10, 15} de [AUC_CON(N) − AUC_SIN(N)]** en sus filas de prueba. Cuentan
  los gusanos con las dos clases en la prueba (los demás se informan, no se reemplazan). **D = media de D_w.**
- Prueba: **permutación exacta de signos sobre gusanos** (las 2^n combinaciones; de una cola). No supone normalidad y es
  válida con n chico; la unidad es el gusano (regla 18).
- Referencia WT: **d_WT = +0,0050** (media de las cuatro diferencias de la exploración).
- **Veredictos:**
  - **CONFIRMA:** D > 0 y p(D ≤ 0) < 0,05.
  - **NO TRANSFIERE** (renombrado **"MENOR QUE EN WT"** tras la revisión externa, misma regla): la prueba de signos sobre (D_w − d_WT) da p < 0,05 hacia abajo (la memoria WT ayuda en unc-31
    claramente menos que en los WT). No dice que la memoria "no sirva": dice que no viaja igual al mutante.
  - **NO CONCLUYENTE:** ninguna de las dos. Se informa el efecto mínimo detectable (de la prueba del programa).
- IC 95% de D por bootstrap de gusanos (2.000, semilla 0), informativo.

## Secundarias (descriptivas, no deciden)
1. **Ahorro en pulsos:** curvas de AUC media SIN(N) y CON(N); para CON(0), CON(5) y CON(10), cuántos pulsos necesita SIN
   para igualarlo (interpolación lineal en la grilla 0/5/10/15; "> 15" si no llega). Diferencias CON(0) − SIN(N) con IC.
2. **Rival al azar:** identidad de A barajada entre los pulsos de cada gusano unc-31 y del mismo tercio (pulsos
   enteros), con modelos y memoria sin cambios; 200 barajadas (semillas 0-199). Se informa en qué puesto queda D real.
3. **Memoria WT contra memoria unc-31:** la memoria del par sacada de los **otros** unc-31 (dejando afuera al propio),
   enchufada en el mismo modelo CON entrenado en WT. Ayuda a leer un negativo ("la memoria no sirve" contra "el mutante
   es otro animal").
4. CON − SIN por N, con a favor / en contra por gusano; tasa con pulso contra sin pulso.
- Rivales del proyecto: la "IA normal" es SIN (mismo modelo sin memoria biológica); el "azar" es la barajada; un
  reservorio clásico **no aplica** a esta pregunta (no hay señal de entrada que procesar) y se dice así.

## Prueba del programa (antes de abrir; reglas 10, 13 y 15)
Con los WT solamente (ya gastados), repitiendo el diseño exacto con grupos de 12:
- **K = 200 repeticiones** (semilla 20261209; cambio declarado a las ~02:55, antes de correrla: el plan decía 60, pero
  una repetición tarda ~9 s y con 200 la tasa de falsas alarmas queda medida con ±1,5% en vez de ±3%. La prueba de humo
  de 1 repetición se miró solo para medir el tiempo y que el código corre): se eligen 12 WT con ≥ 20 pulsos como
  "examen falso"; se entrena con los demás WT; se calcula D, p y el veredicto.
  - **Efecto real (caso ganable, regla 13):** los WT sí tienen el efecto, así que mide la **potencia empírica** con 12
    gusanos.
  - **Nulo (regla 15):** lo mismo, pero con la identidad de A barajada (mismo gusano, mismo tercio) en el examen falso.
    Mide las **falsas alarmas**.
- **Pasa si:** falsas alarmas de CONFIRMA ≤ 10% (esperado ~5%) y, en el caso ganable, NO TRANSFIERE ≤ 10%. La potencia
  se informa tal cual (no tiene mínimo: la decisión de seguir con 12 ya la tomó Lorenzo); también el efecto mínimo
  detectable (D medio con el que CONFIRMA sale en ≥ 80% de las repeticiones, estimado de la distribución).
- Si no pasa, se corrige el código o la vara **antes** de abrir, se declara y se repite la prueba.
- Al probar el script nunca se usan los unc-31 (ni siquiera en una prueba de humo).

## Revisor externo y máquinas
- Gemini 4 Hydrogen por API (esfuerzo máximo) revisa este criterio y la prueba del programa **antes** de abrir (regla
  20). Si marca una falla grave, se corrige antes de abrir y se declara.
- Dos máquinas si se puede (regla 7): espacio de Claude y GitHub Actions del repo público `pavone-lab` (los datos se
  bajan de OSF en la corrida, nunca se guardan en el repo). Si no se puede, una máquina y se declara.

## Qué entra al licuado
Nada, sea cual sea el resultado: esto mide si la biología ahorra ejemplos, no es un módulo de cómputo.

## Prueba del programa — RESULTADO (9/12/2026, ~03:00 a 03:25; antes de abrir el examen): PASA
`prueba_programa/prueba_resumen.json` y `prueba_repeticiones.csv` (200 repeticiones, 80 WT con ≥ 20 pulsos).
- **Caso real (WT con el efecto, grupos de 12):** D medio **+0,0062** (desvío entre repeticiones 0,0025); CONFIRMA en
  **72%**, NO CONCLUYENTE 27%, NO TRANSFIERE **1%** (≤ 10%: pasa). Mediana de 9 de 12 gusanos a favor.
- **Nulo (identidad de A barajada en el examen falso):** D medio **−0,0033** (la memoria equivocada empeora a CON, no lo
  deja igual); CONFIRMA **0%** (≤ 10%: pasa); NO TRANSFIERE 92% (o sea: si la memoria WT no sirviera nada en los unc-31,
  la vara lo detectaría como NO TRANSFIERE 9 de cada 10 veces).
- **Efecto mínimo detectable al 80% ≈ +0,008** (aprox.: D a mitad entre el menor que confirmó, 0,0034, y el mayor que no,
  0,0090, más 0,84 desvíos). **Corrección declarada:** el script primero informó 0,0027 usando el cuantil 95 del nulo
  barajado, que no está centrado en 0; ese número no medía lo que decía y se descartó (queda en el json con ese nombre).
- Aviso: como el nulo barajado queda por debajo de 0, la prueba no mide las falsas alarmas exactamente en D = 0; ahí la
  permutación exacta de signos es válida por construcción si las D_w son simétricas alrededor de 0.
- Lectura: con 12 gusanos la vara detecta un efecto del tamaño WT 7 de cada 10 veces, y una memoria inútil 9 de cada 10.

## Revisión externa (regla 20) — 9/12/2026, ~03:35, antes de abrir
- Gemini 4 Hydrogen **por API: no disponible** (503 nueve veces entre las 03:00 y las 03:25). Respaldo: **Gemini web
  (Hydrogen, pensamiento alto, chat temporal, sin memoria)** con el criterio resumido, el código clave y la prueba del
  programa (el pedido 2 se cargó a mano en la página y no quedó copia textual en archivo; su contenido: el criterio resumido, `signos_exacto`, `veredicto`, `predecir`, `barajar_test` y los números de la prueba del programa. Respuesta textual en `revision/respuesta_revisor_2.txt`).
- **Veredicto global: "correcto con observaciones"** (sin falla grave). Puntos 1 (sin fugas), 2 (signos exactos sobre
  D_w por gusano) y 5 (el filtro de pulso válido no favorece a CON: las dos se miden en las mismas filas): correcto.
- **Cambios aplicados antes de abrir (declarados):**
  1. **Punto 3 (incorrecto según el revisor):** "NO TRANSFIERE" etiquetaba como fracaso una transferencia parcial
     (0 < D < 0,005). **La regla queda igual, pero el veredicto se llama "MENOR QUE EN WT"** y se informa aparte
     p(D < 0) con la misma prueba de signos (solo si eso da < 0,05 se puede decir "no transfiere"), más el IC de D.
  2. **Punto 4 (incierto):** la potencia del 72% es WT→WT y puede ser optimista para WT→unc-31. Aproximación corriendo
     la distribución observada: con el efecto al 75% la potencia cae a ~0,3 y al 50% a ~0,1 (el método es tosco: con el
     efecto entero da 0,55 contra 0,72 observado). Se informa así.
  3. **Punto 6 (incorrecto):** la memoria de 11 unc-31 no es comparable con la de 80 WT (menos donantes → el
     encogimiento la empuja hacia SIN). Se agrega la comparación pareja: **memoria WT recortada a 11 donantes al azar**
     (20 sorteos, semillas 0-19), mismo modelo y mismo α.
  4. Punto 7: se informa cuántos unc-31 tienen las dos clases en la prueba y qué fracción de pulsos sobrevive al filtro
     de blanco. La logística pondera por fila, no por gusano (igual que en la exploración que se confirma); se declara.
