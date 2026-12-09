"""Exploración "tipo de cambio": ¿cuántos pulsos propios del gusano vale la memoria A→B de otros gusanos?
Regla en criterio_tipo_cambio.md. Uso: python tipo_cambio.py DATOS SALIDA (usa dev_tercios_R/F.csv.gz si existen)."""
import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.preprocessing import StandardScaler

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import explora_par as X  # noqa: E402
import experimento as E  # noqa: E402

ALFA, MIN_PULSOS, FUTURO, NS = 5.0, 20, 15, (0, 5, 10, 15)
L = X.logit


def preparar(R):
    """Rango temporal del pulso dentro de cada gusano; solo gusanos con >= 20 pulsos."""
    P = R[["gusano", "pulso"]].drop_duplicates().sort_values(["gusano", "pulso"])
    P["rango"] = P.groupby("gusano").cumcount()
    n = P.groupby("gusano").size()
    P = P[P.gusano.isin(n[n >= MIN_PULSOS].index)]
    return R.merge(P, on=["gusano", "pulso"])


def previos(R, F, trm_w):
    """Tasas de otros gusanos (sin el propio para los de entrenamiento), sobre todas las filas de esos gusanos."""
    trm = R.gusano.isin(trm_w)
    g = R.loc[trm, "y"].mean()
    Ftr = F[F.gusano.isin(trm_w)]
    gs = Ftr["y"].mean()
    tot = Ftr.groupby("i")["y"].agg(["sum", "count"])
    own = Ftr.groupby(["i", "gusano"])["y"].agg(["sum", "count"])
    ks, ns = R["i"].map(tot["sum"]).fillna(0).to_numpy(), R["i"].map(tot["count"]).fillna(0).to_numpy()
    idx = pd.MultiIndex.from_frame(R[["i", "gusano"]])
    ko, no = own["sum"].reindex(idx).fillna(0).to_numpy(), own["count"].reindex(idx).fillna(0).to_numpy()
    ks, ns = np.where(trm, ks - ko, ks), np.where(trm, ns - no, ns)
    esp = (ks + ALFA * gs) / (ns + ALFA)
    rb, _ = X.tasa_loo(R, ["i"], trm, g)
    pa, _ = X.tasa_loo(R, ["j"], trm, g)
    par, npar = X.tasa_loo(R, ["j", "i"], trm, rb)
    return esp, rb, pa, par, npar


def propios(R, N, rb_otros):
    """Rasgos del propio gusano con sus primeros N pulsos (solo filas donde B se midió)."""
    hist = R[R.rango < N]
    kB = hist.groupby(["gusano", "i"]).y.agg(["sum", "count"])
    kP = hist.groupby(["gusano", "j", "i"]).y.agg(["sum", "count"])
    iB = pd.MultiIndex.from_frame(R[["gusano", "i"]])
    iP = pd.MultiIndex.from_frame(R[["gusano", "j", "i"]])
    sB, nB = kB["sum"].reindex(iB).fillna(0).to_numpy(), kB["count"].reindex(iB).fillna(0).to_numpy()
    sP, nP = kP["sum"].reindex(iP).fillna(0).to_numpy(), kP["count"].reindex(iP).fillna(0).to_numpy()
    rbo = (sB + ALFA * rb_otros) / (nB + ALFA)
    paro = (sP + ALFA * rbo) / (nP + ALFA)
    return rbo, nB, paro, nP


def rasgos(R, F, trm_w, N):
    esp, rb, pa, par, npar = previos(R, F, trm_w)
    rbo, nB, paro, nP = propios(R, N, rb)
    comun = np.column_stack([L(esp), L(rb), L(pa), R.pre_sd_z.clip(0, 20), R.pre_last_z.clip(-20, 20), np.log1p(npar),
                             L(rbo), np.log1p(nB), L(paro), np.log1p(nP)])
    con = np.column_stack([comun, L(par), L(par) * np.log1p(npar)])
    return comun, con, nP


def main(datos, salida):
    os.makedirs(salida, exist_ok=True)
    cache = os.path.join(datos, "explora")
    R = pd.read_csv(os.path.join(cache, "dev_tercios_R.csv.gz"))
    F = pd.read_csv(os.path.join(cache, "dev_tercios_F.csv.gz"))
    R = preparar(R).reset_index(drop=True)
    gus = sorted(R.gusano.unique())
    pl = R.gusano.map(E.pliegues(gus, 5)).to_numpy()
    fut = (R.rango >= FUTURO).to_numpy()
    y = R.y.to_numpy()
    pred, visto = {}, {}
    for N in NS:
        for nombre in ("sin", "con"):
            pred[(nombre, N)] = np.full(len(R), np.nan)
        visto[N] = np.zeros(len(R), bool)
        for q in range(5):
            trm_w = R.loc[pl != q, "gusano"].unique()
            comun, con, nP = rasgos(R, F, trm_w, N)
            tr = fut & (pl != q)
            te = fut & (pl == q)
            visto[N][te] = nP[te] > 0
            for nombre, Z in (("sin", comun), ("con", con)):
                sc = StandardScaler().fit(Z[tr])
                m = LogisticRegression(C=1.0, max_iter=3000).fit(sc.transform(Z[tr]), y[tr])
                pred[(nombre, N)][te] = m.predict_proba(sc.transform(Z[te]))[:, 1]
    Rf = R[fut]
    auc = {k: X.auc_por_gusano(Rf, v[fut]) for k, v in pred.items()}
    rng = np.random.default_rng(0)

    def dif(a, b):
        d = (auc[b] - auc[a]).dropna()
        bs = [d.sample(len(d), replace=True, random_state=rng.integers(1 << 31)).mean() for _ in range(2000)]
        return {"media": float(d.mean()), "ic95": [float(np.percentile(bs, 2.5)), float(np.percentile(bs, 97.5))],
                "a_favor": int((d > 0).sum()), "gusanos": int(len(d))}

    res = {"gusanos": int(R.gusano.nunique()), "filas_futuras": int(fut.sum()),
           "auc_media": {f"{k[0]}_{k[1]}": float(v.mean()) for k, v in auc.items()},
           "con_menos_sin": {N: dif(("sin", N), ("con", N)) for N in NS},
           "con0_menos_sinN": {N: dif(("sin", N), ("con", 0)) for N in NS if N > 0}}
    grupos = {}
    for N in NS:
        for nombre_g, mask in (("vistos", visto[N][fut]), ("nuevos", ~visto[N][fut])):
            yy = y[fut][mask]
            if mask.sum() > 50 and len(np.unique(yy)) == 2:
                grupos[f"N{N}_{nombre_g}"] = {"filas": int(mask.sum()),
                                              "auc_sin": float(roc_auc_score(yy, pred[("sin", N)][fut][mask])),
                                              "auc_con": float(roc_auc_score(yy, pred[("con", N)][fut][mask]))}
            else:
                grupos[f"N{N}_{nombre_g}"] = {"filas": int(mask.sum())}
    res["vistos_vs_nuevos_auc_global"] = grupos
    json.dump(res, open(os.path.join(salida, "resumen_tipo_cambio.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
