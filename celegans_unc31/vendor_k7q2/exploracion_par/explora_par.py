"""Exploración: ¿saber qué neurona se estimuló (A) ayuda a predecir a B, descontada la actividad espontánea?
Regla fija en criterio.md (misma carpeta). Solo desarrollo, solo primer 80%. Uso: python explora_par.py DATOS SALIDA
"""
import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.preprocessing import StandardScaler

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
import experimento as E  # noqa: E402
from comun import leer_gusano, lista_gusanos, nombres_validos  # noqa: E402

VENT, PRE, ALFA, N_BAR = 10.0, 10.0, 5.0, 20


def extraer(datos, semilla=0):
    rng = np.random.default_rng(semilla)
    validos = nombres_validos(datos)
    reales, falsas = [], []
    for gi in lista_gusanos(datos):
        w = leer_gusano(datos, gi, validos)
        if w["examen"]:
            continue
        g, t, lab = w["g"], w["t"], w["etiquetas"]
        corte = 0.8 * float(t[-1] + w["dt"])
        obs = ~np.isnan(g)
        st = [(t[v], c, k) for k, (v, c) in enumerate(zip(w["stim_vol"], w["stim_col"])) if 0 <= v < len(t)]
        tst = np.array([s[0] for s in st])
        sham = []
        for _ in range(6 * len(st)):
            x = rng.uniform(PRE + 30, corte - 30)
            if len(tst) == 0 or not np.any((tst >= x - 40) & (tst <= x + 30)):
                sham.append((x, -1, -1))

        def ventana(ts):
            pre = np.where((t >= ts - PRE) & (t < ts))[0]
            post = np.where((t > ts) & (t <= ts + VENT))[0]
            if len(pre) < 3 or len(post) < 3:
                return None
            ok = (obs[pre].mean(0) >= E.MIN_OBS) & (obs[post].mean(0) >= E.MIN_OBS)
            seg = np.arange(pre[0], post[-1] + 1)
            with np.errstate(invalid="ignore", divide="ignore"):
                f0 = np.nanmean(g[pre], 0)
                d = g[seg] / f0 - 1
            d[:, ~(f0 > 0)] = np.nan
            d = E.suavizar3(d)
            dpre, dpost = d[pre - seg[0]], d[post - seg[0]]
            with np.errstate(invalid="ignore"):
                sd = np.nanstd(dpre, 0, ddof=1)
            a = np.where(np.isnan(dpost), -np.inf, np.abs(dpost))
            pk = dpost[a.argmax(0), np.arange(d.shape[1])]
            pk[~np.isfinite(a.max(0))] = np.nan
            return ok, pk, sd, dpre[-1]

        ev = []
        for ts, col, k in st:
            if ts + 30 > corte or not (0 <= col < len(lab)) or lab[col] is None:
                continue
            r = ventana(ts)
            if r is None or not r[0][col]:
                continue
            ev.append((ts, col, k) + r)
        if not ev:
            continue
        sigma = np.nanmedian(np.vstack([np.where(e[3], e[5], np.nan) for e in ev]), 0)
        umbral = np.maximum(E.Z_UMBRAL * sigma, E.PISO)
        for ts, col, k, ok, pk, sd, last in ev:
            if not (np.isfinite(pk[col]) and pk[col] >= umbral[col] and pk[col] > 0):
                continue  # blanco no válido
            bloque = min(int(3 * ts / corte), 2)
            for c, i in enumerate(lab):
                if i is None or c == col or not ok[c] or not (np.isfinite(pk[c]) and np.isfinite(sigma[c]) and sigma[c] > 0):
                    continue
                reales.append((gi, k, bloque, lab[col], i, int(abs(pk[c]) >= umbral[c]), sd[c] / sigma[c],
                               last[c] / sigma[c]))
        for ts, _, _ in sham:
            r = ventana(ts)
            if r is None:
                continue
            ok, pk, sd, last = r
            for c, i in enumerate(lab):
                if i is None or not ok[c] or not (np.isfinite(pk[c]) and np.isfinite(sigma[c])):
                    continue
                falsas.append((gi, i, int(abs(pk[c]) >= umbral[c])))
    R = pd.DataFrame(reales, columns=["gusano", "pulso", "bloque", "j", "i", "y", "pre_sd_z", "pre_last_z"])
    F = pd.DataFrame(falsas, columns=["gusano", "i", "y"])
    return R, F


def tasa_loo(df, claves, train_mask, prior, alfa=ALFA):
    """Tasa encogida por claves con gusanos de entrenamiento; filas de entrenamiento dejan afuera a su gusano."""
    tr = df[train_mask]
    tot = tr.groupby(claves)["y"].agg(["sum", "count"])
    own = tr.groupby(claves + ["gusano"])["y"].agg(["sum", "count"])
    ix = pd.MultiIndex.from_frame(df[claves]) if len(claves) > 1 else pd.Index(df[claves[0]])
    k = tot["sum"].reindex(ix).fillna(0).to_numpy(float)
    n = tot["count"].reindex(ix).fillna(0).to_numpy(float)
    idx = pd.MultiIndex.from_frame(df[claves + ["gusano"]])
    ko = own["sum"].reindex(idx).fillna(0).to_numpy()
    no = own["count"].reindex(idx).fillna(0).to_numpy()
    tm = train_mask.to_numpy() if hasattr(train_mask, "to_numpy") else train_mask
    k = np.where(tm, k - ko, k)
    n = np.where(tm, n - no, n)
    return (k + alfa * prior) / (n + alfa), n


def logit(p):
    p = np.clip(p, 1e-4, 1 - 1e-4)
    return np.log(p / (1 - p))


def rasgos(R, F, train_w):
    trm = R["gusano"].isin(train_w)
    g = R.loc[trm, "y"].mean()
    # espontánea de B (ventanas sin pulso, solo gusanos de entrenamiento; para filas de entrenamiento sin su gusano)
    Ftr = F[F["gusano"].isin(train_w)]
    gs = Ftr["y"].mean()
    tot = Ftr.groupby("i")["y"].agg(["sum", "count"])
    own = Ftr.groupby(["i", "gusano"])["y"].agg(["sum", "count"])
    ks = R["i"].map(tot["sum"]).fillna(0).to_numpy()
    ns = R["i"].map(tot["count"]).fillna(0).to_numpy()
    idx = pd.MultiIndex.from_frame(R[["i", "gusano"]])
    ko, no = own["sum"].reindex(idx).fillna(0).to_numpy(), own["count"].reindex(idx).fillna(0).to_numpy()
    ks, ns = np.where(trm, ks - ko, ks), np.where(trm, ns - no, ns)
    esp = (ks + ALFA * gs) / (ns + ALFA)
    rb, _ = tasa_loo(R, ["i"], trm, g)
    pa, _ = tasa_loo(R, ["j"], trm, g)
    par, npar = tasa_loo(R, ["j", "i"], trm, rb)
    base = np.column_stack([logit(esp), logit(rb), logit(pa), R["pre_sd_z"].clip(0, 20), R["pre_last_z"].clip(-20, 20)])
    conpar = np.column_stack([base, logit(par), np.log1p(npar), logit(par) * np.log1p(npar)])
    return base, conpar, trm.to_numpy()


def pliegues(R):
    gus = sorted(R["gusano"].unique())
    return R["gusano"].map(E.pliegues(gus, 5)).to_numpy()


def cv(R, F, quiero_base=True):
    pl = pliegues(R)
    pb, pp = np.full(len(R), np.nan), np.full(len(R), np.nan)
    for q in range(5):
        train_w = R.loc[pl != q, "gusano"].unique()
        base, conpar, trm = rasgos(R, F, train_w)
        te = pl == q
        for X, out, hacer in ((base, pb, quiero_base), (conpar, pp, True)):
            if not hacer:
                continue
            sc = StandardScaler().fit(X[trm])
            m = LogisticRegression(C=1.0, max_iter=2000).fit(sc.transform(X[trm]), R["y"].to_numpy()[trm])
            out[te] = m.predict_proba(sc.transform(X[te]))[:, 1]
    return pb, pp


def auc_por_gusano(R, p):
    r = {}
    for gw, d in R.assign(p=p).groupby("gusano"):
        if d["y"].nunique() == 2:
            r[gw] = roc_auc_score(d["y"], d["p"])
    return pd.Series(r)


def barajar(R, semilla):
    rng = np.random.default_rng(semilla)
    P = R[["gusano", "bloque", "pulso", "j"]].drop_duplicates(["gusano", "pulso"])
    nuevo = {}
    for _, d in P.groupby(["gusano", "bloque"]):
        js = d["j"].to_numpy().copy()
        rng.shuffle(js)
        nuevo.update({(gw, k): jj for gw, k, jj in zip(d["gusano"], d["pulso"], js)})
    S = R.copy()
    S["j"] = [nuevo[(gw, k)] for gw, k in zip(S["gusano"], S["pulso"])]
    return S


def main(datos, salida):
    os.makedirs(salida, exist_ok=True)
    R, F = extraer(datos)
    R.to_csv(os.path.join(salida, "filas_reales.csv.gz"), index=False)
    print(f"filas {len(R)} · gusanos {R.gusano.nunique()} · pulsos {R[['gusano','pulso']].drop_duplicates().shape[0]}"
          f" · tasa con pulso {R.y.mean():.3f} · tasa sin pulso {F.y.mean():.3f} ({len(F)} filas)", flush=True)
    pb, pp = cv(R, F)
    ab, ap = auc_por_gusano(R, pb), auc_por_gusano(R, pp)
    dif = (ap - ab).dropna()
    rng = np.random.default_rng(0)
    boot = [dif.sample(len(dif), replace=True, random_state=rng.integers(1 << 31)).mean() for _ in range(2000)]
    bar = []
    for s in range(N_BAR):
        _, pps = cv(barajar(R, s), F, quiero_base=False)
        bar.append(float(auc_por_gusano(R, pps).mean()))
        print(f"  barajada {s}: {bar[-1]:.4f}", flush=True)
    res = {"filas": int(len(R)), "gusanos_con_auc": int(len(dif)), "tasa_con_pulso": float(R.y.mean()),
           "tasa_sin_pulso": float(F.y.mean()), "auc_base": float(ab.mean()), "auc_con_par": float(ap.mean()),
           "dif_media": float(dif.mean()), "dif_ic95": [float(np.percentile(boot, 2.5)), float(np.percentile(boot, 97.5))],
           "gusanos_a_favor": int((dif > 0).sum()), "auc_barajadas": bar,
           "supera_barajadas": int(sum(ap.mean() > b for b in bar))}
    ok_ic = res["dif_ic95"][0] > 0
    ok_bar = res["supera_barajadas"] >= 19
    res["lectura"] = ("SEÑAL DE A" if ok_ic and ok_bar and res["dif_media"] >= 0.01 else
                      "SEÑAL CHICA" if ok_ic and ok_bar else "SIN SEÑAL")
    pd.DataFrame({"auc_base": ab, "auc_con_par": ap}).to_csv(os.path.join(salida, "auc_por_gusano.csv"))
    json.dump(res, open(os.path.join(salida, "resumen.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps({k: v for k, v in res.items() if k != "auc_barajadas"}, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
