"""Segunda apertura de los 25 gusanos de examen, solo para el par A→B (y el mapa como secundaria).
Regla fija en criterio_examen.md. Entrena con las grabaciones ENTERAS de todos los gusanos de desarrollo y mide en
la grabación entera de cada gusano de examen. En los dos, el umbral de respuesta usa σ del MISMO TERCIO de la
grabación (regla 24), así "responde" significa lo mismo al entrenar y al medir. Uso: python confirma_examen.py DATOS SALIDA
"""
import json
import os
import sys

import numpy as np
import pandas as pd

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import confirma as C  # noqa: E402
import explora_par as X  # noqa: E402
import experimento as E  # noqa: E402
from comun import leer_gusano, lista_gusanos, nombres_validos  # noqa: E402
from experimento import Mapa  # noqa: E402

VENT, PRE, N_BAR, N_BAR_PAR = X.VENT, X.PRE, 20, 200
DERIVA = []


def extraer_tercios(datos, examen=True, semilla=2):
    rng = np.random.default_rng(semilla)
    validos = nombres_validos(datos)
    reales, falsas = [], []
    for gi in lista_gusanos(datos):
        w = leer_gusano(datos, gi, validos)
        if bool(w["examen"]) != examen:
            continue
        g, t, lab = w["g"], w["t"], w["etiquetas"]
        dur = float(t[-1] + w["dt"])
        obs = ~np.isnan(g)
        st = [(t[v], c, k) for k, (v, c) in enumerate(zip(w["stim_vol"], w["stim_col"])) if 0 <= v < len(t)]
        tst = np.array([s[0] for s in st])
        tercio = lambda x: min(int(3 * x / dur), 2)  # noqa: E731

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
            if ts - PRE < 0 or ts + VENT > dur or not (0 <= col < len(lab)) or lab[col] is None:
                continue
            r = ventana(ts)
            if r is None or not r[0][col]:
                continue
            ev.append((ts, col, k) + r)
        if len(ev) < 2:
            continue
        # σ por tercio (bases de los pulsos del mismo tercio); si un tercio tiene < 2 pulsos, σ de toda la grabación
        sig_tot = np.nanmedian(np.vstack([np.where(e[3], e[5], np.nan) for e in ev]), 0)
        sig = {}
        for b in range(3):
            eb = [e for e in ev if tercio(e[0]) == b]
            sig[b] = np.nanmedian(np.vstack([np.where(e[3], e[5], np.nan) for e in eb]), 0) if len(eb) >= 2 else sig_tot
        if examen:
            with np.errstate(invalid="ignore", divide="ignore"):
                DERIVA.append(float(np.nanmedian(sig[2] / sig[0])))
        for ts, col, k, ok, pk, sd, last in ev:
            sigma = sig[tercio(ts)]
            umbral = np.maximum(E.Z_UMBRAL * sigma, E.PISO)
            if not (np.isfinite(pk[col]) and pk[col] >= umbral[col] and pk[col] > 0):
                continue
            for c, i in enumerate(lab):
                if i is None or c == col or not ok[c] or not (np.isfinite(pk[c]) and np.isfinite(sigma[c]) and sigma[c] > 0):
                    continue
                reales.append((gi, k, tercio(ts), lab[col], i, int(abs(pk[c]) >= umbral[c]), sd[c] / sigma[c],
                               last[c] / sigma[c]))
        for _ in range(6 * len(st) + 20):
            x = rng.uniform(PRE + 30, dur - 30)
            if len(tst) and np.any((tst >= x - 40) & (tst <= x + 30)):
                continue
            r = ventana(x)
            if r is None:
                continue
            ok, pk, sd, last = r
            sigma = sig[tercio(x)]
            umbral = np.maximum(E.Z_UMBRAL * sigma, E.PISO)
            for c, i in enumerate(lab):
                if i is None or not ok[c] or not (np.isfinite(pk[c]) and np.isfinite(sigma[c])):
                    continue
                falsas.append((gi, i, int(abs(pk[c]) >= umbral[c])))
    R = pd.DataFrame(reales, columns=["gusano", "pulso", "bloque", "j", "i", "y", "pre_sd_z", "pre_last_z"])
    F = pd.DataFrame(falsas, columns=["gusano", "i", "y"])
    return R, F


def correr_examen(A, F, mapa=None, solo_par=False):
    y = A["y"].to_numpy()
    trm = (A.tramo == "dev").to_numpy()
    te = (A.tramo == "exam").to_numpy()
    out = {k: np.full(len(A), np.nan) for k in ("base", "par", "mapa")}
    base, conpar, trm = C.rasgos_mask(A, F, trm)
    if not solo_par:
        out["base"][te] = C.ajustar(base, y, trm, te)
    out["par"][te] = C.ajustar(conpar, y, trm, te)
    if mapa is not None:
        M = mapa.rasgos(A["j"].to_numpy(), A["i"].to_numpy()).to_numpy()
        out["mapa"][te] = C.ajustar(np.column_stack([conpar, M]), y, trm, te)
    return out


def barajar_examen(A, semilla):
    """Baraja la identidad de A entre los pulsos de cada gusano de examen y del mismo tercio (pulsos enteros)."""
    rng = np.random.default_rng(semilla)
    S = A.copy()
    c = S.tramo == "exam"
    P = S.loc[c, ["gusano", "bloque", "pulso", "j"]].drop_duplicates(["gusano", "pulso"])
    nuevo = {}
    for _, d in P.groupby(["gusano", "bloque"]):
        js = d["j"].to_numpy().copy()
        rng.shuffle(js)
        nuevo.update({(gw, k): jj for gw, k, jj in zip(d["gusano"], d["pulso"], js)})
    S.loc[c, "j"] = [nuevo[(gw, k)] for gw, k in zip(S.loc[c, "gusano"], S.loc[c, "pulso"])]
    return S


def main(datos, salida):
    os.makedirs(salida, exist_ok=True)
    Rd, Fd = extraer_tercios(datos, examen=False)   # desarrollo entero, misma definición (σ por tercio)
    Re, Fe = extraer_tercios(datos, examen=True)
    A = pd.concat([Rd.assign(tramo="dev"), Re.assign(tramo="exam")], ignore_index=True)
    c = (A.tramo == "exam").to_numpy()
    res = {"filas_examen": int(c.sum()), "pulsos_examen": int(Re[["gusano", "pulso"]].drop_duplicates().shape[0]),
           "gusanos_examen": int(Re.gusano.nunique()),
           "deriva_sigma_tercio3_sobre_tercio1": {"mediana": float(np.nanmedian(DERIVA)), "p10": float(np.nanpercentile(DERIVA, 10)),
                                                  "p90": float(np.nanpercentile(DERIVA, 90))}}
    from scipy.stats import binomtest
    pg, sg = Re.groupby("gusano").y.mean(), Fe.groupby("gusano").y.mean()
    com = pg.index.intersection(sg.index)
    dd = pg[com] - sg[com]
    res["M0"] = {"tasa_con_pulso": float(Re.y.mean()), "tasa_sin_pulso": float(Fe.y.mean()), "gusanos": int(len(dd)),
                 "gusanos_con_pulso_mayor": int((dd > 0).sum()),
                 "p_signos": float(binomtest(int((dd > 0).sum()), int((dd != 0).sum()), 0.5, alternative="greater").pvalue)
                 if (dd != 0).sum() else float("nan")}
    res["M0"]["veredicto"] = "CONFIRMA" if res["M0"]["p_signos"] < 0.05 else "NO CONFIRMA"
    print("M0", res["M0"], flush=True)
    rng = np.random.default_rng(0)
    p = correr_examen(A, Fd, mapa=Mapa(datos))
    Cx = A[c].assign(base=p["base"][c], par=p["par"][c], mapa=p["mapa"][c])
    Cx.to_csv(os.path.join(salida, "predicciones_examen.csv.gz"), index=False)
    res["auc"] = {k: float(X.auc_por_gusano(Cx, Cx[k].to_numpy()).mean()) for k in ("base", "par", "mapa")}
    res["P_par"] = C.dif(Cx, "base", "par", rng)
    res["P_mapa"] = C.dif(Cx, "par", "mapa", rng)
    print("par", res["P_par"], "mapa", res["P_mapa"], flush=True)
    bar_par = []
    for s in range(N_BAR_PAR):
        ps = correr_examen(barajar_examen(A, s), Fd, solo_par=True)
        bar_par.append(float(X.auc_por_gusano(Cx, ps["par"][c]).mean()))
    bar_mapa = []
    for s in range(N_BAR):
        pm = correr_examen(A, Fd, mapa=Mapa(datos, semilla=s))
        bar_mapa.append(float(X.auc_por_gusano(Cx, pm["mapa"][c]).mean()))
    res["par_barajadas"], res["mapa_barajados"] = bar_par, bar_mapa
    res["par_supera"] = int(sum(res["auc"]["par"] > b for b in bar_par))
    res["mapa_supera"] = int(sum(res["auc"]["mapa"] > b for b in bar_mapa))
    res["P_par"]["veredicto"] = C.veredicto(res["P_par"], res["par_supera"], 190)
    res["P_mapa"]["veredicto"] = C.veredicto(res["P_mapa"], res["mapa_supera"], 19)
    json.dump(res, open(os.path.join(salida, "resumen_examen.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps({k: v for k, v in res.items() if k not in ("par_barajadas", "mapa_barajados")}, indent=1,
                     ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
