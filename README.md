# Pavone Lab — simulador del circuito del gusano

Simulación del circuito de retirada al toque (TW) de *C. elegans* (11 neuronas) como controlador de un carro con
péndulo, comparado contra cableados barajados que conservan los grados de cada neurona, los signos y los caminos
sensor → motora. Cada cableado se entrena con las mismas semillas y se examina con los mismos arranques.

- `gusano/gusano_f1.py`: modelo LTC con uniones eléctricas, tarea, cableados y entrenamiento.
- `gusano/analizar.py`: regla de decisión por rango contra los barajados.
- `.github/workflows/gusano.yml`: corre en GitHub Actions cuando cambia `gusano/lanzar.txt`
  (línea 1: brazos; línea 2: mapeo de sensores).

Circuito y código de referencia: Lechner, Hasani y Grosu (2018), arXiv 1803.08554,
[`mlech26l/neuronal_circuit_policies`](https://github.com/mlech26l/neuronal_circuit_policies) (GPL-3.0).
Este repositorio se distribuye bajo la misma licencia (GPL-3.0). Simulación pura: no contiene datos biológicos.


## Otras carpetas
- `laboratorio/` — **Laboratorio virtual** (app instalable): salas con los resultados del proyecto, 5 científicos ficticios en 3D y charla con Gemini. Abrir: https://lolopavone0722-ux.github.io/pavone-lab/laboratorio/ — solo textos y números agregados, sin datos crudos.
- `celegans_unc31/` — C. elegans: ¿la memoria de otros gusanos le ahorra pulsos a una IA? (criterio, código, prueba del programa y resultados agregados; los datos se bajan de OSF, nunca se guardan acá).
