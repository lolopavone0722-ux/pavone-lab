# C. elegans unc-31 — ¿la memoria de otros gusanos le ahorra pulsos a una IA?

Parte del proyecto "Segundo cerebro vivo" de Lorenzo Pavone. Pregunta: si un modelo ya sabe cómo respondió cada par
neurona estimulada (A) → neurona que responde (B) en otros gusanos, ¿aprende un gusano nuevo con menos pulsos de
estimulación? La memoria se aprende en gusanos normales (WT) y se prueba en mutantes **unc-31** que nunca se usaron.

## Datos (no están en este repo)
Randi, F., Sharma, A. K., Dvali, S. & Leifer, A. M. (2023). Neural signal propagation atlas of *Caenorhabditis
elegans*. *Nature* 623, 406–414. Datos exportados por los autores en OSF (doi:10.17605/OSF.IO/E2SYT):
- `exported_data.tar.gz` (WT, 113 gusanos), sha256 `d6e7b3d93175b40b7ae17bde2182835e9c2144388142c522ee9be3832f6ce836`
- `exported_data_unc31.tar.gz` (unc-31, 18 gusanos), sha256 `8b99f6610dbb2d6ab0b8dd6ad15646fe1c120da25dd9bb725f36f530b2af321a`
- Lista de nombres de neuronas: `leiferlab/pumpprobe` (GPL-3), commit `1dbc5e0`, `aconnectome_ids.txt`.

Los WT también están en DANDI 001075 (CC-BY-4.0, solo imágenes crudas); **los unc-31 están solo en OSF**, que no declara
licencia en ese nodo. Por eso acá van código, criterio y resúmenes agregados; nunca los datos ni tablas por pulso.

## Archivos
- `criterio.md` — la regla, escrita antes de mirar respuestas de los unc-31.
- `memoria_unc31.py` — extracción, prueba del programa (solo WT) y examen (unc-31).
- `paso0/` — paso 0, solo estructura (cuántos gusanos y pulsos sirven, ruido de base, potencia).
- `vendor_k7q2/` — copia sin cambios del código del análisis anterior (repo privado `cerebro-vivo`, rama
  `experimento/celegans-001075-k7q2`, commit `b76486a`) que define la etiqueta de respuesta y los modelos.
- `extraer_tar.py` y `.github/workflows/celegans_unc31.yml` — segunda máquina: GitHub Actions baja los datos de OSF con
  sha256 fijo, corre y sube los resultados a la rama `resultados-unc31`. Se lanza cambiando la primera línea de
  `lanzar.txt` (`prueba` o `examen`).

## Cómo repetirlo
```
pip install numpy==2.5.3 pandas==3.0.5 scipy==1.18.1 scikit-learn==1.9.1
# bajar los dos tar y la lista de neuronas (ver arriba), luego:
python -I extraer_tar.py exported_data.tar.gz datos/wt_std datos/conectoma
python -I extraer_tar.py exported_data_unc31.tar.gz datos/unc31_std datos/conectoma
python memoria_unc31.py extraer --k7q2 vendor_k7q2 --wt datos/wt_std --unc31 datos/unc31_std --cache cache
python memoria_unc31.py prueba  --k7q2 vendor_k7q2 --cache cache --salida salida/prueba --k 200
python memoria_unc31.py examen  --k7q2 vendor_k7q2 --cache cache --salida salida/examen
```
