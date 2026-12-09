"""Confirmación del par A→B y del mapa en el último 20% virgen de los gusanos de desarrollo.
Regla fija en criterio_confirmacion.md. Entrena con el primer 80% de los OTROS gusanos (5 pliegues por gusano) y mide en
el último 20% de los gusanos de cada pliegue. Uso: python confirma.py DATOS SALIDA
"""
import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import explora_par as X  # noqa: E402
import experimento as E  # noqa: E402
from comun import leer_gusano, lista_gusanos, nombres_validos  # noqa: E402
from experimento import Mapa  # noqa: E402

VENT, PRE, N_BAR, N_BAR_PAR = X.VENT, X.PRE, 20, 200
DERIVA = []


def extraer_20(datos, semilla=1):
    """Pulsos y ventanas sin pulso del último 20%: ventana entera (base y respuesta) después del corte."""
    rng = np.random.default_rng(semilla)
    validos = nombres_validos(datos)
    reales, falsas = [], []
    for gi in lista_gusanos(datos):
        w = leer_gusano(datos, gi, validos)
        if w["examen"]:
            continue
        g, t, lab = w["g"], w["t"], w["etiquetas"]
        dur = float(t[-1] + w["dt"])
        corte = 0.8 * dur
        obs = ~np.isnan(g)
        st = [(t[v], c, k) for k, (v, c) in enumerate(zip(w["stim_vol"], w["stim_col"])) if 0 <= v < len(t)]
        tst = np.array([s[0] for s in st])
        sham = []
        for _ in range(6 * len(st) + 20):
            x = rng.uniform(corte + 40, dur - 30) if dur - 30 > corte + 40 else None
            if x is not None and (len(tst) == 0 or not np.any((tst >= x - 40) & (tst <= x + 30))):
                sham.append(x)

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

        ev, ev80 = [], []
        for ts, col, k in st:
            if not (0 <= col < len(lab)) or lab[col] is None:
                continue
            en20 = ts - PRE >= corte and ts + VENT <= dur
            en80 = ts + 30 <= corte
            if not (en20 or en80):
                continue
            r = ventana(ts)
            if r is None or not r[0][col]:
                continue
            (ev if en20 else ev80).append((ts, col, k) + r)
        if len(ev) < 2 or not ev80:  # criterio: al menos 2 pulsos válidos en el 20%
            continue
        sigma = np.nanmedian(np.vstack([np.where(e[3], e[5], np.nan) for e in ev80]), 0)   # sigma del 80%
        sigma20 = np.nanmedian(np.vstack([np.where(e[3], e[5], np.nan) for e in ev]), 0)
        with np.errstate(invalid="ignore", divide="ignore"):
            DERIVA.append(float(np.nanmedian(sigma20 / sigma)))
        umbral = np.maximum(E.Z_UMBRAL * sigma, E.PISO)
        for ts, col, k, ok, pk, sd, last in ev:
            if not (np.isfinite(pk[col]) and pk[col] >= umbral[col] and pk[col] > 0):
                continue
            for c, i in enumerate(lab):
                if i is None or c == col or not ok[c] or not (np.isfinite(pk[c]) and np.isfinite(sigma[c]) and sigma[c] > 0):
                    continue
                reales.append((gi, k, 0, lab[col], i, int(abs(pk[c]) >= umbral[c]), sd[c] / sigma[c], last[c] / sigma[c]))
        for x in sham:
            r = ventana(x)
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


def rasgos_mask(R, F, trm):
    """Igual que explora_par.rasgos, pero con la máscara de entrenamiento explícita (filas del primer 80% de otros gusanos)."""
    trm = pd.Series(trm, index=R.index)
    train_w = R.loc[trm, "gusano"].unique()
    g = R.loc[trm, "y"].mean()
    Ftr = F[F["gusano"].isin(train_w)]
    gs = Ftr["y"].mean()
    tot = Ftr.groupby("i")["y"].agg(["sum", "count"])
    own = Ftr.groupby(["i", "gusano"])["y"].agg(["sum", "count"])
    ks = R["i"].map(tot["sum"]).fillna(0).to_numpy()
    ns = R["i"].map(tot["count"]).fillna(0).to_numpy()
    idx = pd.MultiIndex.from_frame(R[["i", "gusano"]])
    ko, no = own["sum"].reindex(idx).fillna(0).to_numpy(), own["count"].reindex(idx).fillna(0).to_numpy()
    ks, ns = np.where(trm, ks - ko, ks), np.where(trm, ns - no, ns)
    esp = (ks + X.ALFA * gs) / (ns + X.ALFA)
    rb, _ = X.tasa_loo(R, ["i"], trm, g)
    pa, _ = X.tasa_loo(R, ["j"], trm, g)
    par, npar = X.tasa_loo(R, ["j", "i"], trm, rb)
    L = X.logit
    base = np.column_stack([L(esp), L(rb), L(pa), R["pre_sd_z"].clip(0, 20), R["pre_last_z"].clip(-20, 20)])
    conpar = np.column_stack([base, L(par), np.log1p(npar), L(par) * np.log1p(npar)])
    return base, conpar, trm.to_numpy()


def ajustar(Z, y, trm, te):
    sc = StandardScaler().fit(Z[trm])
    m = LogisticRegression(C=1.0, max_iter=2000).fit(sc.transform(Z[trm]), y[trm])
    return m.predict_proba(sc.transform(Z[te]))[:, 1]


def correr(A, F, mapa=None, solo_par=False):
    """A: filas del 80% (tramo 'dev') y del 20% (tramo 'conf'). Devuelve predicciones base / par / par+mapa en 'conf'."""
    gus = sorted(A.loc[A.tramo == "dev", "gusano"].unique())
    pl = A["gusano"].map(E.pliegues(gus, 5)).to_numpy()
    y = A["y"].to_numpy()
    out = {k: np.full(len(A), np.nan) for k in ("base", "par", "mapa")}
    M = None if mapa is None else mapa.rasgos(A["j"].to_numpy(), A["i"].to_numpy()).to_numpy()
    for q in range(5):
        trm = (A.tramo.to_numpy() == "dev") & (pl != q)
        te = (A.tramo.to_numpy() == "conf") & (pl == q)
        if te.sum() == 0:
            continue
        base, conpar, trm = rasgos_mask(A, F, trm)
        if not solo_par:
            out["base"][te] = ajustar(base, y, trm, te)
        out["par"][te] = ajustar(conpar, y, trm, te)
        if M is not None:
            out["mapa"][te] = ajustar(np.column_stack([conpar, M]), y, trm, te)
    return out


def barajar_conf(A, semilla):
    """Baraja la identidad de A entre los pulsos del 20% de cada gusano (pulsos enteros); el 80% queda igual."""
    rng = np.random.default_rng(semilla)
    S = A.copy()
    c = S.tramo == "conf"
    P = S.loc[c, ["gusano", "pulso", "j"]].drop_duplicates(["gusano", "pulso"])
    nuevo = {}
    for _, d in P.groupby("gusano"):
        js = d["j"].to_numpy().copy()
        rng.shuffle(js)
        nuevo.update({(gw, k): jj for gw, k, jj in zip(d["gusano"], d["pulso"], js)})
    S.loc[c, "j"] = [nuevo[(gw, k)] for gw, k in zip(S.loc[c, "gusano"], S.loc[c, "pulso"])]
    return S


def dif(C, a, b, rng):
    d = (X.auc_por_gusano(C, C[b].to_numpy()) - X.auc_por_gusano(C, C[a].to_numpy())).dropna()
    boot = [d.sample(len(d), replace=True, random_state=rng.integers(1 << 31)).mean() for _ in range(2000)]
    return {"media": float(d.mean()), "ic95": [float(np.percentile(boot, 2.5)), float(np.percentile(boot, 97.5))],
            "a_favor": int((d > 0).sum()), "gusanos": int(len(d))}


def veredicto(r, sup, minimo):
    if r["ic95"][0] > 0 and sup >= minimo:
        return "CONFIRMA Y LLEGA A +0,01" if r["media"] >= 0.01 else "CONFIRMA"
    return "NO CONFIRMA"


def main(datos, salida):
    os.makedirs(salida, exist_ok=True)
    Rd, Fd = X.extraer(datos)
    Rc, Fc = extraer_20(datos)
    A = pd.concat([Rd.assign(tramo="dev"), Rc.assign(tramo="conf")], ignore_index=True)
    c = (A.tramo == "conf").to_numpy()
    res = {"filas_20": int(c.sum()), "pulsos_20": int(Rc[["gusano", "pulso"]].drop_duplicates().shape[0]),
           "gusanos_20": int(Rc.gusano.nunique())}
    # M0: respuesta evocada contra espontánea en el 20% (10 s)
    pg = Rc.groupby("gusano").y.mean()
    sg = Fc.groupby("gusano").y.mean()
    comun = pg.index.intersection(sg.index)
    dd = (pg[comun] - sg[comun])
    from scipy.stats import binomtest
    res["M0"] = {"tasa_con_pulso": float(Rc.y.mean()), "tasa_sin_pulso": float(Fc.y.mean()),
                 "gusanos": int(len(dd)), "gusanos_con_pulso_mayor": int((dd > 0).sum()),
                 "p_signos": float(binomtest(int((dd > 0).sum()), int((dd != 0).sum()), 0.5, alternative="greater").pvalue)}
    res["M0"]["veredicto"] = "CONFIRMA" if res["M0"]["p_signos"] < 0.05 else "NO CONFIRMA"
    print("M0", res["M0"], flush=True)
    rng = np.random.default_rng(0)
    p = correr(A, Fd, mapa=Mapa(datos))
    C = A[c].assign(base=p["base"][c], par=p["par"][c], mapa=p["mapa"][c])
    C.to_csv(os.path.join(salida, "predicciones_20.csv.gz"), index=False)
    res["auc"] = {k: float(X.auc_por_gusano(C, C[k].to_numpy()).mean()) for k in ("base", "par", "mapa")}
    res["P_par"] = dif(C, "base", "par", rng)
    res["P_mapa"] = dif(C, "par", "mapa", rng)
    print("par", res["P_par"], "mapa", res["P_mapa"], flush=True)
    res["deriva_sigma20_sobre_sigma80"] = {"mediana_gusanos": float(np.median(DERIVA)),
                                            "p10": float(np.percentile(DERIVA, 10)), "p90": float(np.percentile(DERIVA, 90))}
    bar_par = []
    for s in range(N_BAR_PAR):
        ps = correr(barajar_conf(A, s), Fd, solo_par=True)
        bar_par.append(float(X.auc_por_gusano(C, ps["par"][c]).mean()))
        if s % 20 == 0:
            print(f"  barajada par {s}: {bar_par[-1]:.4f}", flush=True)
    bar_mapa = []
    for s in range(N_BAR):
        pm = correr(A, Fd, mapa=Mapa(datos, semilla=s))
        bar_mapa.append(float(X.auc_por_gusano(C, pm["mapa"][c]).mean()))
        print(f"  mapa barajado {s}: {bar_mapa[-1]:.4f}", flush=True)
    res["par_barajadas"], res["mapa_barajados"] = bar_par, bar_mapa
    res["par_supera"] = int(sum(res["auc"]["par"] > b for b in bar_par))
    res["mapa_supera"] = int(sum(res["auc"]["mapa"] > b for b in bar_mapa))
    res["P_par"]["veredicto"] = veredicto(res["P_par"], res["par_supera"], 190)
    res["P_mapa"]["veredicto"] = veredicto(res["P_mapa"], res["mapa_supera"], 19)
    json.dump(res, open(os.path.join(salida, "resumen_confirmacion.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps({k: v for k, v in res.items() if k not in ("par_barajadas", "mapa_barajados")}, indent=1,
                     ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
