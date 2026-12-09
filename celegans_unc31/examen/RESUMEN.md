# Examen unc-31 — ¿la memoria WT le ahorra pulsos a una IA en un mutante? (9/12/2026, apertura única 02:58-03:09)

Criterio congelado y público antes de abrir: `pavone-lab` commit `2e522ea` (`criterio.md`). Código: `memoria_unc31.py
examen`. Salidas: `examen_resumen.json`, `examen_por_gusano.csv`.

## Veredicto: NO CONCLUYENTE
- **D = +0,0016** de AUC (CON − SIN, promedio de N = 0/5/10/15), **IC 95% −0,0028 a +0,0058**; **7 de 12** gusanos a
  favor. Permutación exacta de signos: p(D ≤ 0) = **0,25** → no confirma. Contra d_WT = 0,005: p = **0,077** → tampoco
  llega a "MENOR QUE EN WT" (queda cerca). p(D < 0) = 0,75: no hay señal de que la memoria empeore.
- Igual en cada N: CON − SIN = +0,0015 / +0,0015 / +0,0015 / +0,0018 (6, 7, 7 y 7 de 12 a favor).
- Lectura: en los mutantes la memoria WT ayuda, si ayuda, **menos de un tercio de lo que ayudaba en los WT** (+0,0050),
  y con 12 gusanos eso no se distingue de cero. La prueba del programa ya avisaba: con el efecto a la mitad la potencia
  caía a ~10%.

## Secundarias (descriptivas)
- **Rival al azar:** con la identidad de A barajada (200 veces), D medio −0,0043; **el D real supera a las 200**. O sea:
  la memoria del par **correcto** es mucho mejor que una memoria equivocada; lo que no alcanza es a ganarle con claridad a
  no tener memoria del par (SIN ya sabe cómo responde cada B en general).
- **Ahorro en pulsos:** no medible de forma útil. SIN casi no mejora con pulsos propios (AUC 0,6264 con 0 pulsos y
  0,6277 con 15), así que "cuántos pulsos necesita SIN para igualar a CON" sale "> 15" para CON(0) por lo plana que es la
  curva, no porque la memoria valga mucho. CON(0) − SIN(15) = +0,0002 (−0,0068 a +0,0075).
- **Memoria de los otros unc-31 (11 donantes):** −0,0021 (−0,0052 a +0,0006). **Comparación pareja: memoria WT recortada
  a 11 donantes:** −0,0016 (20 sorteos, de −0,0026 a −0,0008). Las dos empeoran igual: con 11 donantes la memoria es
  demasiado ruidosa. **No hay señal de que el mutante sea "otro animal"** para esta medida: la memoria de mutantes rinde
  como la de WT con la misma cantidad de donantes.
- **Filtro de blanco:** sobreviven el 73% de los pulsos estructurales en los 12 unc-31 incluidos (373 de 510) contra el
  82% en los WT (2.594 de 3.167); 118 neuronas A distintas en unc-31 (183 en WT). Tasa de respuesta con pulso 0,443 y
  sin pulso 0,416 en unc-31 (WT: 0,428 y 0,389).
- Gusanos: 14 unc-31 con filas; 12 con ≥ 20 pulsos válidos (los mismos 12 que en el paso 0); los 12 con las dos clases
  en la prueba; 13.211 filas de prueba.

## Rivales del proyecto
- IA normal (SIN, misma IA sin memoria del par): CON le gana por +0,0016, no significativo.
- Azar (memoria barajada): CON le gana 200/200.
- Reservorio clásico: no aplica a esta pregunta.

## Qué entra al licuado
Nada (no es un módulo de cómputo).

## Dos máquinas (regla 7)
Espacio de Claude y GitHub Actions (run 48239984502, datos bajados de OSF con sha256 verificado; salida en la rama
`resultados-unc31`, commit `cf77f86`): **160 valores, diferencia máxima 0**. La prueba del programa también se lanzó
en Actions (run 48239538095).
