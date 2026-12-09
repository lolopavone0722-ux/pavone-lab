"""Descargador del experimento C. elegans (Randi et al. 2023, DANDI 001075).

Por qué no se baja de DANDI directo:
  DANDI 001075 (versión 0.240930.1859, CC-BY-4.0) tiene 223 archivos NWB, 4,07 TB en total. Cada archivo trae
  SOLO las imágenes crudas del microscopio (PumpProbeImagingGreen/Red, NeuroPALImaging). Los grupos
  `processing` y `stimulus` están vacíos: no hay trazas por neurona, ni qué neurona se estimuló, ni cuándo.
  Revisado a mano el 7/12/2026 con sub-0, sub-101 y sub-103 (ver LEEME.md).

  Las trazas por neurona, las etiquetas NeuroPAL, la neurona estimulada y el volumen del estímulo están en el
  repositorio oficial de los mismos autores en OSF (doi:10.17605/OSF.IO/E2SYT), citado en la sección "Data
  availability" del artículo (Nature 623:406, 2023). Se baja SOLO `exported_data.tar.gz` (gusanos normales;
  sin mutantes unc-31). Cada gusano se enlaza con su sesión de DANDI por la fecha y hora del nombre del dataset.

Uso:
  python bajar.py osf --dest DIR          # baja y verifica el tar (523 MB), extrae y lista los archivos
  python bajar.py conectoma --dest DIR    # mapa anatómico Witvliet 2020 (adultos 7 y 8), versión fija
  python bajar.py dandi --dest DIR        # catálogo de DANDI (metadatos, sin datos crudos)
  python bajar.py todo --dest DIR
"""
import argparse
import csv
import hashlib
import json
import os
import sys
import tarfile
import urllib.request

OSF = {
    "nodo": "e2syt",
    "archivo": "exported_data.tar.gz",
    "guid": "9mecf",
    "url": "https://osf.io/download/9mecf/",
    "bytes": 523093816,
    "sha256": "d6e7b3d93175b40b7ae17bde2182835e9c2144388142c522ee9be3832f6ce836",
    "fecha_osf": "2023-05-10T18:21:57",
}
CONECTOMA = {
    "repo": "leiferlab/pumpprobe",
    "commit": "1dbc5e0a2b609d54bc9b1c90c73d4e3bf183d3c7",
    "archivos": {
        "aconnectome_witvliet_2020_7.csv": "1370d2a7e26a17e0765edfa834c95ca59ab44d8587efb5fda330432233074165",
        "aconnectome_witvliet_2020_8.csv": "530a6d6b1c0c621d70a019e478ac79c8107cde475b55e79f225582f77b342ce4",
        # lista maestra de nombres de neuronas (White 1986): sirve para limpiar etiquetas, no es mapa
        "aconnectome_ids.txt": "bfcde4c0ccaadce2f69f44c858caddd7c6f5b27aaac878975042b19fa3f7442d",
    },
}
DANDI = {"dandiset": "001075", "version": "0.240930.1859"}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def bajar(url, dest, intentos=3):
    for i in range(intentos):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "cerebro-vivo/1.0"})
            with urllib.request.urlopen(req, timeout=120) as r, open(dest + ".parcial", "wb") as f:
                while True:
                    b = r.read(1 << 20)
                    if not b:
                        break
                    f.write(b)
            os.replace(dest + ".parcial", dest)
            return
        except Exception as e:  # noqa: BLE001
            print(f"  intento {i + 1} falló: {e}", file=sys.stderr)
    raise SystemExit(f"No se pudo bajar {url}")


def cmd_osf(dest):
    os.makedirs(dest, exist_ok=True)
    tgz = os.path.join(dest, OSF["archivo"])
    if not (os.path.exists(tgz) and sha256(tgz) == OSF["sha256"]):
        print("Bajando", OSF["url"])
        bajar(OSF["url"], tgz)
    h = sha256(tgz)
    if h != OSF["sha256"]:
        raise SystemExit(f"sha256 distinto: {h}")
    print("tar verificado:", h)
    filas = []
    with tarfile.open(tgz, "r:gz") as t:
        for m in t.getmembers():
            if not m.isfile():
                continue
            nombre = os.path.basename(m.name)
            if "/" in nombre or nombre.startswith(".") or not nombre.endswith(".txt"):
                continue
            datos = t.extractfile(m).read()
            out = os.path.join(dest, "exported_data", nombre)
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with open(out, "wb") as f:
                f.write(datos)
            filas.append((nombre, len(datos), hashlib.sha256(datos).hexdigest()))
    filas.sort(key=lambda r: (int(r[0].split("_")[0]), r[0]))
    with open(os.path.join(dest, "listado_archivos_osf.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["archivo", "bytes", "sha256"])
        w.writerows(filas)
    print(len(filas), "archivos extraídos")


def cmd_conectoma(dest):
    d = os.path.join(dest, "conectoma")
    os.makedirs(d, exist_ok=True)
    for nombre, h in CONECTOMA["archivos"].items():
        out = os.path.join(d, nombre)
        if not (os.path.exists(out) and sha256(out) == h):
            url = f"https://raw.githubusercontent.com/{CONECTOMA['repo']}/{CONECTOMA['commit']}/pumpprobe/{nombre}"
            bajar(url, out)
        if sha256(out) != h:
            raise SystemExit(f"sha256 distinto en {nombre}")
        print("conectoma verificado:", nombre)


def cmd_dandi(dest):
    os.makedirs(dest, exist_ok=True)
    url = (f"https://api.dandiarchive.org/api/dandisets/{DANDI['dandiset']}/versions/{DANDI['version']}"
           "/assets/?page_size=500")
    filas = []
    while url:
        d = json.load(urllib.request.urlopen(url, timeout=60))
        for a in d["results"]:
            filas.append((a["path"], a["asset_id"], a["size"]))
        url = d["next"]
    filas.sort()
    with open(os.path.join(dest, "dandi_001075_assets.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["path", "asset_id", "bytes"])
        w.writerows(filas)
    print(len(filas), "assets de DANDI listados (solo metadatos)")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("que", choices=["osf", "conectoma", "dandi", "todo"])
    p.add_argument("--dest", default="datos_celegans")
    a = p.parse_args()
    if a.que in ("osf", "todo"):
        cmd_osf(a.dest)
    if a.que in ("conectoma", "todo"):
        cmd_conectoma(a.dest)
    if a.que in ("dandi", "todo"):
        cmd_dandi(a.dest)
