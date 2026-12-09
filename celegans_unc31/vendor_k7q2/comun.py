"""Lectura común de los datos exportados de Randi et al. 2023 (OSF e2syt, exported_data.tar.gz).

Archivos por gusano i (escritos por pumpprobe.Funatlas.export_to_txt, commit 1dbc5e0):
  i_gcamp.txt          matriz volúmenes x neuronas (señal GCaMP; NaN = neurona no seguida en ese volumen)
  i_t.txt              tiempo de cada volumen en segundos (índice * Dt)
  i_labels.txt         etiqueta NeuroPAL de cada columna ("" = sin identificar)
  i_stim_neurons.txt   columna de la neurona estimulada en cada estímulo (negativo = no ubicada)
  i_stim_volume_i.txt  volumen en que arranca cada estímulo
  i_ds_name.txt        carpeta original; trae fecha y hora de la sesión (enlace con DANDI)
"""
import hashlib
import os
import re

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))


def nombres_validos(dir_datos):
    ruta = os.path.join(dir_datos, "conectoma", "aconnectome_ids.txt")
    with open(ruta) as f:
        return {ln.split()[1] for ln in f if ln.strip()}


def es_examen(ds_name):
    """Reparto fijo, decidido antes de mirar respuestas: 1 de cada 4 gusanos, por hash del nombre."""
    return int(hashlib.sha256(ds_name.strip().encode()).hexdigest()[:8], 16) % 4 == 0


def sesion_dandi(ds_name):
    m = re.search(r"pumpprobe_(\d{8})_(\d{6})", ds_name)
    return f"ses-{m.group(1)}-{m.group(2)}" if m else ""


def leer_gusano(dir_datos, i, validos, con_senal=True):
    base = os.path.join(dir_datos, "exported_data", f"{i}_")
    with open(base + "ds_name.txt") as f:
        ds = f.read().strip()
    with open(base + "labels.txt") as f:
        crudas = [ln.rstrip("\n") for ln in f]
    t = np.loadtxt(base + "t.txt", ndmin=1)
    stim_vol = np.loadtxt(base + "stim_volume_i.txt", dtype=int, ndmin=1)
    stim_col = np.loadtxt(base + "stim_neurons.txt", dtype=int, ndmin=1)
    # Etiqueta limpia: sin espacios, mayúsculas, debe estar en la lista maestra de neuronas; repetidas = dudosas.
    norm = [c.strip().upper() for c in crudas]
    norm = [n if n in validos else None for n in norm]
    cuenta = {}
    for n in norm:
        if n:
            cuenta[n] = cuenta.get(n, 0) + 1
    repetidas = {n for n, c in cuenta.items() if c > 1}
    norm = [None if (n in repetidas) else n for n in norm]
    g = None
    if con_senal:
        g = np.loadtxt(base + "gcamp.txt", ndmin=2)
    n_col = g.shape[1] if g is not None else len(crudas)
    if len(norm) < n_col:
        norm += [None] * (n_col - len(norm))
    return {
        "i": i, "ds_name": ds, "sesion_dandi": sesion_dandi(ds), "examen": es_examen(ds),
        "t": t, "dt": float(np.median(np.diff(t))) if len(t) > 1 else np.nan,
        "etiquetas": norm[:n_col], "etiquetas_crudas": crudas, "repetidas": sorted(repetidas),
        "stim_vol": stim_vol, "stim_col": stim_col, "g": g,
    }


def lista_gusanos(dir_datos):
    d = os.path.join(dir_datos, "exported_data")
    return sorted({int(f.split("_")[0]) for f in os.listdir(d) if f.endswith("_ds_name.txt")})
