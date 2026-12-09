"""Lector mínimo de un zip partido (z01, z02, ..., zip) sin unirlo en disco.

Python no abre zips que ocupan varios discos. Acá se lee el índice central (con zip64) del último pedazo y cada
archivo se busca en su pedazo por (disco, desplazamiento). Solo métodos 0 (guardado) y 8 (deflate).
Los pedazos se ubican por número de disco: .z01 = disco 0, .z02 = disco 1, ...; .zip = último disco.
"""
import os
import struct
import zlib


class ZipPartido:
    def __init__(self, base):
        d = os.path.dirname(base) or "."
        b = os.path.basename(base)
        self.partes = {}
        for p in os.listdir(d):
            if p.startswith(b + ".z") and p[-2:].isdigit():
                self.partes[int(p[-2:]) - 1] = os.path.join(d, p)
        self.ultima = base + ".zip"
        self.disco_ultimo = None
        self.entradas = {}
        self._leer_indice()

    def _ruta(self, disco):
        if disco == self.disco_ultimo:
            return self.ultima
        if disco not in self.partes:
            raise IOError(f"falta el pedazo del disco {disco}")
        return self.partes[disco]

    def _leer_d(self, disco, off, n):
        out = b""
        while n > 0:
            ruta = self._ruta(disco)
            tam = os.path.getsize(ruta)
            if off >= tam:
                disco, off = disco + 1, off - tam
                continue
            with open(ruta, "rb") as f:
                f.seek(off)
                b = f.read(min(n, tam - off))
            out += b
            off += len(b)
            n -= len(b)
        return out

    def _leer_indice(self):
        tam_ult = os.path.getsize(self.ultima)
        with open(self.ultima, "rb") as f:
            f.seek(max(0, tam_ult - 70000))
            cola = f.read()
        i = cola.rfind(b"PK\x05\x06")
        (_, disco, disco_cd, n_disco, n_tot, tam_cd, off_cd, _) = struct.unpack("<IHHHHIIH", cola[i:i + 22])
        self.disco_ultimo = disco
        if 0xFFFFFFFF in (tam_cd, off_cd) or 0xFFFF in (n_tot, disco_cd, disco):
            j = cola.rfind(b"PK\x06\x07")
            _, disco_z64, off_z64, total_discos = struct.unpack("<IIQI", cola[j:j + 20])
            self.disco_ultimo = total_discos - 1
            rec = self._leer_d(disco_z64, off_z64, 56)
            (_, _, _, _, _, disco_cd, _, n_tot, tam_cd, off_cd) = struct.unpack("<IQHHIIQQQQ", rec)
        cd = self._leer_d(disco_cd, off_cd, tam_cd)
        p = 0
        while p < len(cd) and cd[p:p + 4] == b"PK\x01\x02":
            (_, _, _, _, metodo, _, _, _, csize, usize, ln, le, lc, dsk, _, _, off) = struct.unpack(
                "<IHHHHHHIIIHHHHHII", cd[p:p + 46])
            nombre = cd[p + 46:p + 46 + ln].decode("utf-8", "replace")
            extra = cd[p + 46 + ln:p + 46 + ln + le]
            q = 0
            while q + 4 <= len(extra):
                hid, hlen = struct.unpack("<HH", extra[q:q + 4])
                if hid == 1:
                    vals = extra[q + 4:q + 4 + hlen]
                    k = 0
                    if usize == 0xFFFFFFFF:
                        usize = struct.unpack("<Q", vals[k:k + 8])[0]; k += 8
                    if csize == 0xFFFFFFFF:
                        csize = struct.unpack("<Q", vals[k:k + 8])[0]; k += 8
                    if off == 0xFFFFFFFF:
                        off = struct.unpack("<Q", vals[k:k + 8])[0]; k += 8
                    if dsk == 0xFFFF:
                        dsk = struct.unpack("<I", vals[k:k + 4])[0]; k += 4
                q += 4 + hlen
            self.entradas[nombre] = (metodo, csize, usize, dsk, off)
            p += 46 + ln + le + lc

    def nombres(self):
        return list(self.entradas)

    def tamano(self, nombre):
        return self.entradas[nombre][2]

    def leer(self, nombre):
        metodo, csize, usize, dsk, off = self.entradas[nombre]
        lh = self._leer_d(dsk, off, 30)
        if lh[:4] != b"PK\x03\x04":
            raise IOError(f"encabezado local inválido en {nombre}")
        ln, le = struct.unpack("<HH", lh[26:30])
        datos = self._leer_d(dsk, off + 30 + ln + le, csize)
        if metodo == 0:
            return datos
        if metodo == 8:
            return zlib.decompress(datos, -15)
        raise NotImplementedError(f"método {metodo}")
