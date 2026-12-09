"""Extrae solo los .txt de un tar de Randi et al. 2023 a DEST/exported_data y enlaza la lista de neuronas.
Uso: python -I extraer_tar.py TAR DEST DIR_CONECTOMA"""
import os
import sys
import tarfile

tgz, dest, con = sys.argv[1:4]
tmp = dest + "_crudo"
with tarfile.open(tgz, "r:gz") as t:
    ms = [m for m in t.getmembers() if m.isfile() and m.name.endswith(".txt")]
    t.extractall(tmp, members=ms, filter="data")
sub = [d for d in os.listdir(tmp) if os.path.isdir(os.path.join(tmp, d))]
os.makedirs(dest, exist_ok=True)
os.symlink(os.path.join(tmp, sub[0]), os.path.join(dest, "exported_data"))
os.symlink(con, os.path.join(dest, "conectoma"))
print(dest, len(ms), "archivos")
