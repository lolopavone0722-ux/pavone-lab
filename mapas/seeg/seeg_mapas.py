"""Cribado de mapas en SEEG humano (Parmigiani et al. 2022). Regla en criterio.md (misma carpeta).

Uso:
  python seeg_mapas.py filas   --zip BASE --cache DIR [--pacientes sub-xx,...]   # solo desarrollo
  python seeg_mapas.py cribado --cache DIR --salida DIR
"""
import argparse
import io
import json
import os
import re

import numpy as np
import pandas as pd

AQUI = os.path.dirname(os.path.abspath(__file__))
import sys  # noqa: E402
sys.path.insert(0, AQUI)
REP = dict(l.split(" ", 1) for l in open(os.path.join(AQUI, "reparto.txt")).read().strip().splitlines())
EXAMEN = REP["examen"].split()
DESARROLLO = REP["desarrollo"].split()
NS = (0, 1, 2, 4)
BASE_MS, VENT_MS = (0, 285), (315, 600)  # épocas de -300 a +700 ms a 1000 Hz: muestra 300 = pulso
Z_UMBRAL = 6.0


def contactos(nombre):
    """'R'6-7' -> ('R'', {6, 7})"""
    m = re.match(r"^(.*?)(\d+)-(\d+)$", nombre)
    return (m.group(1), {int(m.group(2)), int(m.group(3))}) if m else (nombre, set())


def zscore(ep):
    """ep: pulsos x canales x muestras -> z por canal sobre la media de los pulsos."""
    m = ep.mean(0)
    base = m[:, BASE_MS[0]:BASE_MS[1]]
    sd = base.std(1) + 1e-12
    return np.abs(m[:, VENT_MS[0]:VENT_MS[1]]).max(1) / sd


def cmd_filas(a):
    from zip_partido import ZipPartido
    z = ZipPartido(a.zip)
    os.makedirs(a.cache, exist_ok=True)
    pac = a.pacientes.split(",") if a.pacientes else DESARROLLO
    for sub in pac:
        if sub in EXAMEN:
            raise SystemExit(f"{sub} es de examen: no se lee")
        out = os.path.join(a.cache, f"{sub}.csv.gz")
        if os.path.exists(out):
            continue
        D = f"ccepcoreg/derivatives/epochs/{sub}/ieeg/{sub}_task-ccepcoreg_"
        el = pd.read_csv(io.BytesIO(z.leer(D + "space-MNI152NLin2009aSym_electrodes.tsv")), sep="\t")
        xyz = {r.name_: np.array([r.x, r.y, r.z]) * 1000 for r in el.rename(columns={"name": "name_"}).itertuples()}
        runs = sorted({re.search(r"run-(\d+)_epochs\.npy", n).group(1) for n in z.nombres()
                       if n.startswith(D) and n.endswith("_epochs.npy")})
        filas = []
        for run in runs:
            tt = pd.read_csv(io.BytesIO(z.leer(D + f"run-{run}_epochs.tsv")), sep="\t").trial_type.iloc[0]
            partes = tt.split()
            sitio, ma = partes[0], partes[1].lower().replace("ma", "")
            try:
                ma = float(ma)
            except ValueError:
                ma = np.nan
            ch = pd.read_csv(io.BytesIO(z.leer(D + f"run-{run}_channels.tsv")), sep="\t")
            ep = np.load(io.BytesIO(z.leer(D + f"run-{run}_epochs.npy")))
            if ep.ndim != 3 or ep.shape[1] != len(ch):
                print(sub, run, "forma inesperada", ep.shape, len(ch), flush=True)
                continue
            n = ep.shape[0]
            mitad = n // 2
            z_true = zscore(ep[mitad:])
            zN = {N: (zscore(ep[:N]) if N > 0 else np.full(len(ch), np.nan)) for N in NS}
            if sitio not in xyz:
                print(sub, run, "sin coordenadas del sitio", sitio, flush=True)
                continue
            es, cs = contactos(sitio)
            for k, r in enumerate(ch.itertuples()):
                if r.status != "good" or r.name not in xyz:
                    continue
                ec, cc = contactos(r.name)
                if ec == es and cc & cs:
                    continue  # comparte contacto con el sitio estimulado
                d = float(np.linalg.norm(xyz[r.name] - xyz[sitio]))
                fila = dict(paciente=sub, run=run, sitio=sitio, ma=ma, n_pulsos=n, canal=r.name,
                            sx=xyz[sitio][0], sy=xyz[sitio][1], sz=xyz[sitio][2],
                            cx=xyz[r.name][0], cy=xyz[r.name][1], cz=xyz[r.name][2], dist=d,
                            z_true=float(z_true[k]), y=int(z_true[k] >= Z_UMBRAL))
                for N in NS:
                    fila[f"z{N}"] = float(zN[N][k])
                filas.append(fila)
        pd.DataFrame(filas).to_csv(out, index=False)
        print(sub, len(runs), "tandas", len(filas), "pares", flush=True)


def cargar(cache):
    T = pd.concat([pd.read_csv(os.path.join(cache, f)) for f in sorted(os.listdir(cache)) if f.endswith(".csv.gz")],
                  ignore_index=True)
    assert not set(T.paciente) & set(EXAMEN)
    return T


def mapa_rasgos(objetivo, fuente, alfa=5.0, radio=10.0, rot=None, rng=None):
    """Probabilidad de respuesta en pares de 'fuente' con sitio y canal a <= radio mm de los del objetivo,
    encogida hacia la tasa por distancia de la fuente. rot: si se da, rota las coordenadas de la fuente."""
    from scipy.spatial import cKDTree
    S = fuente[["sx", "sy", "sz", "cx", "cy", "cz"]].to_numpy(float)
    if rot is not None:
        c0 = np.array([0.0, -18.0, 18.0])  # centro aproximado del cerebro en MNI (mm)
        S = np.hstack([(S[:, :3] - c0) @ rot.T + c0, (S[:, 3:] - c0) @ rot.T + c0])
    yS = fuente.y.to_numpy()
    bins = np.quantile(fuente.dist, np.linspace(0, 1, 11))
    bS = np.clip(np.digitize(fuente.dist, bins[1:-1]), 0, 9)
    tasa_d = np.array([yS[bS == b].mean() if (bS == b).any() else yS.mean() for b in range(10)])
    bO = np.clip(np.digitize(objetivo.dist, bins[1:-1]), 0, 9)
    prior = tasa_d[bO]
    tree = cKDTree(S)
    O = objetivo[["sx", "sy", "sz", "cx", "cy", "cz"]].to_numpy(float)
    vec = tree.query_ball_point(O, r=radio * np.sqrt(2))
    k = np.zeros(len(O)); n = np.zeros(len(O))
    for i, idx in enumerate(vec):
        if not idx:
            continue
        idx = np.array(idx)
        ok = (np.linalg.norm(S[idx, :3] - O[i, :3], axis=1) <= radio) & \
             (np.linalg.norm(S[idx, 3:] - O[i, 3:], axis=1) <= radio)
        k[i] = yS[idx[ok]].sum(); n[i] = ok.sum()
    return (k + alfa * prior) / (n + alfa), n


def logit(p):
    p = np.clip(p, 1e-4, 1 - 1e-4)
    return np.log(p / (1 - p))


def rasgos(T, N, mapa=None):
    base = [np.log(T.dist.to_numpy() + 1), T.ma.fillna(T.ma.median()).to_numpy()]
    if N > 0:
        base += [np.log1p(T[f"z{N}"].to_numpy())]
    X = np.column_stack(base)
    if mapa is not None:
        p, n = mapa
        X = np.column_stack([X, logit(p), np.log1p(n)])
    return X


def rot_azar(rng):
    q, r = np.linalg.qr(rng.normal(size=(3, 3)))
    return q * np.sign(np.diag(r))


def cmd_cribado(a):
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import roc_auc_score
    from sklearn.preprocessing import StandardScaler
    os.makedirs(a.salida, exist_ok=True)
    T = cargar(a.cache)
    pacs = sorted(T.paciente.unique())
    print("pacientes", len(pacs), "pares", len(T), "tasa de respuesta", round(T.y.mean(), 3), flush=True)
    rng = np.random.default_rng(0)
    rots = [rot_azar(rng) for _ in range(20)]
    # mapa de cada fila con los OTROS pacientes (dejando afuera al propio)
    mp = np.zeros(len(T)); mn = np.zeros(len(T))
    mrot = np.zeros((20, len(T))); nrot = np.zeros((20, len(T)))
    for p in pacs:
        o = (T.paciente == p).to_numpy()
        mp[o], mn[o] = mapa_rasgos(T[o], T[~o])
        for j, R in enumerate(rots):
            mrot[j, o], nrot[j, o] = mapa_rasgos(T[o], T[~o], rot=R)
    y = T.y.to_numpy()
    filas = []
    for N in NS:
        Xd, Xm = rasgos(T, N), rasgos(T, N, (mp, mn))
        Xr = [rasgos(T, N, (mrot[j], nrot[j])) for j in range(20)]
        pd_, pm = np.full(len(T), np.nan), np.full(len(T), np.nan)
        pr = np.full((20, len(T)), np.nan)
        for p in pacs:
            te = (T.paciente == p).to_numpy(); tr = ~te
            for X, out in ((Xd, pd_), (Xm, pm)):
                sc = StandardScaler().fit(X[tr])
                m = LogisticRegression(C=1.0, max_iter=2000).fit(sc.transform(X[tr]), y[tr])
                out[te] = m.predict_proba(sc.transform(X[te]))[:, 1]
            for j in range(20):
                sc = StandardScaler().fit(Xr[j][tr])
                m = LogisticRegression(C=1.0, max_iter=2000).fit(sc.transform(Xr[j][tr]), y[tr])
                pr[j, te] = m.predict_proba(sc.transform(Xr[j][te]))[:, 1]
        for p in pacs:
            te = (T.paciente == p).to_numpy()
            if len(np.unique(y[te])) < 2:
                continue
            ad, am = roc_auc_score(y[te], pd_[te]), roc_auc_score(y[te], pm[te])
            ar = [roc_auc_score(y[te], pr[j, te]) for j in range(20)]
            fila = dict(N=N, paciente=p, pares=int(te.sum()), tasa=float(y[te].mean()), DISTANCIA=ad, MAPA=am,
                        ROTADO_media=float(np.mean(ar)), MAPA_supera_rotados=int(np.sum(np.array(ar) < am)))
            fila.update({f"rot{j}": ar[j] for j in range(20)})
            filas.append(fila)
        print("N", N, "listo", flush=True)
    R = pd.DataFrame(filas)
    R.to_csv(os.path.join(a.salida, "cribado_por_paciente.csv"), index=False)

    def boot(x):
        x = np.asarray(x)
        b = [np.random.default_rng(1000 + i).choice(x, len(x)).mean() for i in range(2000)]
        return [float(np.percentile(b, 2.5)), float(np.percentile(b, 97.5))]

    res = {"pacientes": int(len(pacs)), "pares": int(len(T)), "tasa_respuesta": float(T.y.mean()),
           "examen_guardado": EXAMEN}
    for N, d in R.groupby("N"):
        dif = d.MAPA - d.DISTANCIA
        dr = d.MAPA - d.ROTADO_media
        res[f"N{N}"] = {"pacientes": int(len(d)), "auc_DISTANCIA": float(d.DISTANCIA.mean()),
                        "auc_MAPA": float(d.MAPA.mean()), "auc_ROTADO": float(d.ROTADO_media.mean()),
                        "MAPA_menos_DISTANCIA": {"media": float(dif.mean()), "ic95": boot(dif),
                                                 "a_favor": int((dif > 0).sum())},
                        "MAPA_menos_ROTADO": {"media": float(dr.mean()), "ic95": boot(dr), "a_favor": int((dr > 0).sum())},
                        "MAPA_supera_rotados_mediana_de_20": float(d.MAPA_supera_rotados.median()),
                        "rotaciones_con_AUC_media_menor_que_MAPA": int(sum(d[f"rot{j}"].mean() < d.MAPA.mean()
                                                                           for j in range(20)))}
    json.dump(res, open(os.path.join(a.salida, "cribado_resumen.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("modo", choices=["filas", "cribado"])
    p.add_argument("--zip")
    p.add_argument("--cache", required=True)
    p.add_argument("--salida")
    p.add_argument("--pacientes")
    a = p.parse_args()
    {"filas": cmd_filas, "cribado": cmd_cribado}[a.modo](a)
