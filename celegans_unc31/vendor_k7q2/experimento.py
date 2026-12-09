"""Experimento C. elegans k7q2: ¿predecir quién responde en un gusano nuevo mejor que el promedio por par?

Modos:
  prueba      respuestas INVENTADAS sobre la estructura real de desarrollo (no lee fluorescencia)
  validacion  5 pliegues por gusanos, solo desarrollo, primer 80% de cada grabación
  examen      entrena con todo desarrollo y evalúa los 25 gusanos de examen (una sola vez)

Todo lo fijo está en criterio.md. Uso: python experimento.py MODO --datos DIR --salida DIR
"""
import argparse
import json
import os
import sys
import time
import warnings
from collections import deque

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import leer_gusano, lista_gusanos, nombres_validos  # noqa: E402

warnings.filterwarnings("ignore", category=RuntimeWarning)  # medias de columnas todo-NaN (neuronas no seguidas)

PRE_S, POST_S, MIN_OBS = 10.0, 30.0, 0.7
Z_UMBRAL, PISO = 3.0, 0.10
ALFAS = [0.5, 1, 2, 5, 10, 20]
CES = [0.01, 0.1, 1, 10]
ALFA_RS = 5.0
N_BARAJADAS = 20
N_BOOT = 2000
MIN_GANA, MIN_MAPA = 0.02, 0.01
EPS = 1e-4


# ----------------------------------------------------------------------------------------------- respuestas
def suavizar3(x):
    """Media móvil centrada de 3 volúmenes, ignorando NaN (columnas = neuronas)."""
    pad = np.vstack([np.full((1, x.shape[1]), np.nan), x, np.full((1, x.shape[1]), np.nan)])
    pila = np.stack([pad[:-2], pad[1:-1], pad[2:]])
    n = np.sum(~np.isnan(pila), axis=0)
    s = np.nansum(pila, axis=0)
    out = np.where(n > 0, s / np.maximum(n, 1), np.nan)
    out[np.isnan(x)] = np.nan
    return out


def filas_gusano(w, usar_estimulo, con_respuesta):
    """Filas (estímulo k, estimulada j, neurona i). Con con_respuesta=False solo usa la máscara de NaN."""
    g, t, lab = w["g"], w["t"], w["etiquetas"]
    obs = ~np.isnan(g)
    dur = float(t[-1] + w["dt"])
    eventos = []
    for k, (vol, col) in enumerate(zip(w["stim_vol"], w["stim_col"])):
        if not (0 <= vol < len(t)) or not (0 <= col < len(lab)) or lab[col] is None:
            continue
        ts = t[vol]
        en80 = ts <= 0.8 * dur
        if not usar_estimulo(en80):
            continue
        pre = np.where((t >= ts - PRE_S) & (t < ts))[0]
        post = np.where((t > ts) & (t <= ts + POST_S))[0]
        if len(pre) < 3 or len(post) < 3:
            continue
        ok = (obs[pre].mean(0) >= MIN_OBS) & (obs[post].mean(0) >= MIN_OBS)
        eventos.append((k, ts, en80, col, pre, post, ok))
    if not eventos:
        return []
    picos, sds = {}, {}
    if con_respuesta:
        for (k, ts, en80, col, pre, post, ok) in eventos:
            seg = np.arange(pre[0], post[-1] + 1)
            with np.errstate(invalid="ignore", divide="ignore"):
                f0 = np.nanmean(g[pre], axis=0)
                d = g[seg] / f0 - 1.0
            d[:, ~(f0 > 0)] = np.nan
            d = suavizar3(d)
            dpre, dpost = d[pre - seg[0]], d[post - seg[0]]
            with np.errstate(invalid="ignore"):
                sds[k] = np.nanstd(dpre, axis=0, ddof=1)
            ab = np.abs(np.where(np.isnan(dpost), -np.inf, dpost))
            idx = np.argmax(ab, axis=0)
            pk = dpost[idx, np.arange(d.shape[1])]
            pk[~np.isfinite(ab.max(0))] = np.nan
            picos[k] = pk
        sd_mat = np.vstack([np.where(e[6], sds[e[0]], np.nan) for e in eventos])
        with np.errstate(invalid="ignore"):
            sigma = np.nanmedian(sd_mat, axis=0) if np.any(~np.isnan(sd_mat)) else np.full(len(lab), np.nan)
    filas = []
    for (k, ts, en80, col, pre, post, ok) in eventos:
        if not ok[col]:
            continue
        j = lab[col]
        if con_respuesta:
            pk = picos[k]
            umbral = np.maximum(Z_UMBRAL * sigma, PISO)
            resp = (np.abs(pk) >= umbral) & np.isfinite(pk) & np.isfinite(sigma)
            valido = bool(resp[col] and pk[col] > 0)
        for c, i in enumerate(lab):
            if i is None or c == col or not ok[c]:
                continue
            fila = {"gusano": w["i"], "k": k, "t_s": round(float(ts), 2), "en_primer_80": int(en80), "j": j, "i": i}
            if con_respuesta:
                if not (np.isfinite(pk[c]) and np.isfinite(sigma[c])):
                    continue
                fila.update({"responde": int(resp[c]), "pico": round(float(pk[c]), 4),
                             "z": round(float(abs(pk[c]) / sigma[c]), 3) if sigma[c] > 0 else np.nan,
                             "blanco_valido": int(valido)})
            filas.append(fila)
    return filas


def construir_tabla(datos, grupo, con_respuesta):
    validos = nombres_validos(datos)
    filas = []
    for gi in lista_gusanos(datos):
        w = leer_gusano(datos, gi, validos)
        if grupo == "desarrollo" and w["examen"]:
            continue
        if grupo == "examen" and not w["examen"]:
            continue
        usar = (lambda en80: en80) if grupo == "desarrollo" else (lambda en80: True)
        filas += filas_gusano(w, usar, con_respuesta)
    return pd.DataFrame(filas)


# ------------------------------------------------------------------------------------------------- mapa
class Mapa:
    def __init__(self, datos, semilla=None):
        d = os.path.join(datos, "conectoma")
        tablas = []
        for n in ("7", "8"):
            x = pd.read_csv(os.path.join(d, f"aconnectome_witvliet_2020_{n}.csv"), sep="\t")
            x["adulto"] = n
            tablas.append(x)
        x = pd.concat(tablas)
        nombres = sorted(set(x["pre"]) | set(x["post"]))
        if semilla is not None:  # barajar identidades: misma red, nombres permutados
            perm = np.random.default_rng(semilla).permutation(len(nombres))
            ren = {a: nombres[b] for a, b in zip(nombres, perm)}
            x["pre"], x["post"] = x["pre"].map(ren), x["post"].map(ren)
        self.idx = {n: k for k, n in enumerate(nombres)}
        m = len(nombres)
        chem, gap = np.zeros((m, m)), np.zeros((m, m))
        for r in x.itertuples():
            a, b = self.idx[r.pre], self.idx[r.post]
            if r.type == "chemical":
                chem[a, b] += r.synapses / 2.0
            else:
                gap[a, b] += r.synapses / 2.0
                gap[b, a] += r.synapses / 2.0 if a != b else 0
        gap = np.maximum(gap, gap.T)
        self.chem, self.gap = chem, gap
        a = chem + gap
        self.dos = a @ a
        und = (a + a.T) > 0
        self.dist = np.full((m, m), 5)
        for s in range(m):
            dd = np.full(m, -1)
            dd[s] = 0
            q = deque([s])
            while q:
                u = q.popleft()
                for v in np.where(und[u])[0]:
                    if dd[v] < 0:
                        dd[v] = dd[u] + 1
                        q.append(v)
            ok = dd >= 0
            self.dist[s, ok] = np.minimum(dd[ok], 4)

    def rasgos(self, j, i):
        J = np.array([self.idx.get(x, -1) for x in j])
        I = np.array([self.idx.get(x, -1) for x in i])
        dentro = (J >= 0) & (I >= 0)
        Jc, Ic = np.where(dentro, J, 0), np.where(dentro, I, 0)
        f = {
            "m_quim_ji": np.log1p(self.chem[Jc, Ic]),
            "m_elec": np.log1p(self.gap[Jc, Ic]),
            "m_quim_ij": np.log1p(self.chem[Ic, Jc]),
            "m_dos_pasos": np.log1p(self.dos[Jc, Ic]),
            "m_directa": ((self.chem[Jc, Ic] + self.gap[Jc, Ic]) > 0).astype(float),
            "m_dist": self.dist[Jc, Ic].astype(float),
        }
        for kk in f:
            f[kk] = np.where(dentro, f[kk], 5.0 if kk == "m_dist" else 0.0)
        f["m_fuera"] = (~dentro).astype(float)
        return pd.DataFrame(f)


# ---------------------------------------------------------------------------------------------- modelos
def logit(p):
    p = np.clip(p, EPS, 1 - EPS)
    return np.log(p / (1 - p))


def tasas(entr, objetivo, alfa, alfa_rs, loo):
    """Rasgos de entrenamiento para filas `objetivo`. Si loo, resta el aporte del propio gusano."""
    g = entr["responde"].mean()
    out = {}
    for nombre, claves, a in (("par", ["j", "i"], alfa), ("resp", ["i"], alfa_rs), ("prop", ["j"], alfa_rs)):
        tot = entr.groupby(claves)["responde"].agg(["sum", "count"])
        m = objetivo[claves].merge(tot, left_on=claves, right_index=True, how="left").fillna(0)
        K, N = m["sum"].to_numpy(float), m["count"].to_numpy(float)
        if loo:
            pw = entr.groupby(["gusano"] + claves)["responde"].agg(["sum", "count"])
            mw = objetivo[["gusano"] + claves].merge(pw, left_on=["gusano"] + claves, right_index=True,
                                                    how="left").fillna(0)
            K, N = K - mw["sum"].to_numpy(float), N - mw["count"].to_numpy(float)
        out[nombre] = (K + a * g) / (N + a)
        out["n_" + nombre] = N
    return out, g


def rasgos_gemelo(entr, objetivo, alfa, loo, mapa, solo_mapa=False):
    t, _ = tasas(entr, objetivo, alfa, ALFA_RS, loo)
    lp = logit(t["par"])
    ln = np.log1p(t["n_par"])
    base = pd.DataFrame({"lpar": lp, "ln_par": ln, "lpar_x_n": lp * ln, "lresp": logit(t["resp"]),
                         "lprop": logit(t["prop"]), "no_visto": (t["n_par"] == 0).astype(float)})
    if mapa is None:
        return base
    mf = mapa.rasgos(objetivo["j"].to_numpy(), objetivo["i"].to_numpy())
    return mf if solo_mapa else pd.concat([base.reset_index(drop=True), mf], axis=1)


def pliegues(gusanos, n, sal=""):
    import hashlib
    orden = sorted(gusanos, key=lambda g: hashlib.sha256(f"{g}{sal}".encode()).hexdigest())
    return {g: k % n for k, g in enumerate(orden)}


def logloss(y, p):
    p = np.clip(p, EPS, 1 - EPS)
    return -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))


def predecir_rival(entr, test, alfa):
    t, g = tasas(entr, test, alfa, ALFA_RS, loo=False)
    return t["par"], t["n_par"]


def elegir_alfa(entr):
    f = pliegues(entr["gusano"].unique(), 4, sal="interno")
    pl = entr["gusano"].map(f)
    mejor = None
    for a in ALFAS:
        ll = np.mean([logloss(entr.loc[pl == q, "responde"].to_numpy(),
                              predecir_rival(entr[pl != q], entr[pl == q], a)[0]) for q in range(4)])
        if mejor is None or ll < mejor[0]:
            mejor = (ll, a)
    return mejor[1]


def ajustar(X, y, C):
    sc = StandardScaler().fit(X)
    m = LogisticRegression(C=C, max_iter=2000).fit(sc.transform(X), y)
    return sc, m


def predecir_gemelo(entr, test, alfa, mapa, solo_mapa=False):
    f = pliegues(entr["gusano"].unique(), 4, sal="interno")
    pl = entr["gusano"].map(f).to_numpy()
    y = entr["responde"].to_numpy()
    puntaje = {C: [] for C in CES}
    for q in range(4):
        e_in, v_in = entr[pl != q], entr[pl == q]
        Xe = rasgos_gemelo(e_in, e_in, alfa, True, mapa, solo_mapa)
        Xv = rasgos_gemelo(e_in, v_in, alfa, False, mapa, solo_mapa)
        for C in CES:
            sc, m = ajustar(Xe, e_in["responde"].to_numpy(), C)
            puntaje[C].append(logloss(v_in["responde"].to_numpy(), m.predict_proba(sc.transform(Xv))[:, 1]))
    C = min(CES, key=lambda c: np.mean(puntaje[c]))
    sc, m = ajustar(rasgos_gemelo(entr, entr, alfa, True, mapa, solo_mapa), y, C)
    p = m.predict_proba(sc.transform(rasgos_gemelo(entr, test, alfa, False, mapa, solo_mapa)))[:, 1]
    coef = dict(zip(rasgos_gemelo(entr, test.head(1), alfa, False, mapa, solo_mapa).columns, m.coef_[0]))
    return p, C, coef


# ------------------------------------------------------------------------------------------- evaluación
def por_gusano(df, col):
    filas = []
    for g, d in df.groupby("gusano"):
        y = d["responde"].to_numpy()
        auc = roc_auc_score(y, d[col]) if 0 < y.sum() < len(y) else np.nan
        filas.append({"gusano": g, "auc": auc, "logloss_mnats": 1000 * logloss(y, d[col].to_numpy()),
                      "brier": float(np.mean((d[col] - y) ** 2)), "n": len(d), "positivas": int(y.sum())})
    return pd.DataFrame(filas).set_index("gusano")


def comparar(pg_a, pg_b, semilla=0):
    d = (pg_a["auc"] - pg_b["auc"]).dropna()
    rng = np.random.default_rng(semilla)
    boots = np.array([rng.choice(d.to_numpy(), len(d)).mean() for _ in range(N_BOOT)])
    return {"media": float(d.mean()), "ic_bajo": float(np.percentile(boots, 2.5)),
            "ic_alto": float(np.percentile(boots, 97.5)), "gusanos": int(len(d)), "a_favor": int((d > 0).sum()),
            "dlogloss_mnats": float((pg_b["logloss_mnats"] - pg_a["logloss_mnats"]).mean())}


def veredicto_p1(c):
    if c["ic_bajo"] > 0 and c["media"] >= MIN_GANA:
        return "GANA"
    if c["ic_bajo"] > 0:
        return "MEJORA CHICA"
    if c["ic_alto"] < 0:
        return "PIERDE"
    return "EMPATA"


def veredicto_p2(c, auc_real, aucs_barajadas):
    supera = int(sum(auc_real > a for a in aucs_barajadas))
    pasa_bar = supera >= int(np.ceil(0.95 * len(aucs_barajadas)))
    if c["ic_bajo"] > 0 and pasa_bar and c["media"] >= MIN_MAPA:
        return "AYUDA", supera
    if c["ic_bajo"] > 0 and pasa_bar:
        return "AYUDA POCO", supera
    return "NO AYUDA", supera


def correr_cv(tabla, datos, salida, etiqueta, n_barajadas=N_BARAJADAS):
    t0 = time.time()
    tabla = tabla.reset_index(drop=True)
    gus = sorted(tabla["gusano"].unique())
    f = pliegues(gus, 5)
    pl = tabla["gusano"].map(f).to_numpy()
    mapa_real = Mapa(datos)
    barajados = [Mapa(datos, semilla=s) for s in range(n_barajadas)]
    preds = {k: np.full(len(tabla), np.nan) for k in
             ["rival", "gemelo_real", "gemelo_sin_mapa", "solo_mapa"] + [f"barajado_{s}" for s in range(n_barajadas)]}
    visto = np.zeros(len(tabla))
    elegidos = []
    for q in range(5):
        tr, te = np.where(pl != q)[0], np.where(pl == q)[0]
        entr, test = tabla.iloc[tr], tabla.iloc[te]
        alfa = elegir_alfa(entr)
        p, n = predecir_rival(entr, test, alfa)
        preds["rival"][te], visto[te] = p, (n > 0)
        info = {"pliegue": q, "alfa": alfa, "gusanos_test": int(test["gusano"].nunique())}
        for nombre, mp, solo in (("gemelo_real", mapa_real, False), ("gemelo_sin_mapa", None, False),
                                 ("solo_mapa", mapa_real, True)):
            pr, C, coef = predecir_gemelo(entr, test, alfa, mp, solo)
            preds[nombre][te] = pr
            info["C_" + nombre] = C
            if nombre == "gemelo_real":
                info["coef_gemelo_real"] = {k: round(float(v), 4) for k, v in coef.items()}
        for s, mb in enumerate(barajados):
            preds[f"barajado_{s}"][te] = predecir_gemelo(entr, test, alfa, mb)[0]
        elegidos.append(info)
        print(f"  [{etiqueta}] pliegue {q} listo ({time.time() - t0:.0f} s)", flush=True)
    return evaluar(tabla, preds, visto, salida, etiqueta, {"pliegues": elegidos}, n_barajadas)


def evaluar(tabla, preds, visto, salida, etiqueta, extra, n_barajadas):
    os.makedirs(salida, exist_ok=True)
    df = tabla[["gusano", "j", "i", "responde"]].copy()
    for k, v in preds.items():
        df[k] = v
    df["par_visto"] = visto.astype(int)
    pg = {k: por_gusano(df, k) for k in preds}
    res = {"etiqueta": etiqueta, "filas": int(len(df)), "gusanos": int(df["gusano"].nunique()),
           "gusanos_con_auc": int(pg["rival"]["auc"].notna().sum()),
           "pares_distintos": int(df[["j", "i"]].drop_duplicates().shape[0]),
           "tasa_respuesta": float(df["responde"].mean()), "filas_par_no_visto": int((visto == 0).sum()),
           "auc_media": {k: float(v["auc"].mean()) for k, v in pg.items() if not k.startswith("barajado")},
           "logloss_mnats_media": {k: float(v["logloss_mnats"].mean()) for k, v in pg.items()
                                   if not k.startswith("barajado")}}
    c1 = comparar(pg["gemelo_real"], pg["rival"])
    c1s = comparar(pg["gemelo_sin_mapa"], pg["rival"])
    c2 = comparar(pg["gemelo_real"], pg["gemelo_sin_mapa"])
    aucs_b = [float(pg[f"barajado_{s}"]["auc"].mean()) for s in range(n_barajadas)]
    v2, supera = veredicto_p2(c2, res["auc_media"]["gemelo_real"], aucs_b)
    res.update({"P1_gemelo_real_vs_rival": c1, "P1_veredicto": veredicto_p1(c1),
                "gemelo_sin_mapa_vs_rival": c1s, "veredicto_sin_mapa_vs_rival": veredicto_p1(c1s),
                "P2_real_vs_sin_mapa": c2, "P2_barajadas_auc": aucs_b, "P2_real_supera_barajadas": supera,
                "P2_veredicto": v2})
    sub = {}
    for nombre, m in (("pares_vistos", df["par_visto"] == 1), ("pares_no_vistos", df["par_visto"] == 0)):
        d = df[m]
        sub[nombre] = {"filas": int(len(d))}
        if d["responde"].nunique() == 2:
            for k in ("rival", "gemelo_real", "gemelo_sin_mapa", "solo_mapa"):
                sub[nombre]["auc_global_" + k] = float(roc_auc_score(d["responde"], d[k]))
    res["por_tipo_de_par"] = sub
    res.update(extra)
    pd.concat({k: v for k, v in pg.items() if not k.startswith("barajado")}, axis=1).to_csv(
        os.path.join(salida, f"{etiqueta}_por_gusano.csv"))
    with open(os.path.join(salida, f"{etiqueta}_resumen.json"), "w") as fh:
        json.dump(res, fh, indent=2, ensure_ascii=False, default=float)
    print(json.dumps({k: res[k] for k in ("auc_media", "P1_veredicto", "P1_gemelo_real_vs_rival",
                                          "veredicto_sin_mapa_vs_rival", "P2_veredicto",
                                          "P2_real_vs_sin_mapa", "P2_real_supera_barajadas")},
                     indent=1, ensure_ascii=False, default=float), flush=True)
    return res, df


# --------------------------------------------------------------------------------------------- modos
def modo_prueba(datos, salida, n_barajadas):
    estructura = construir_tabla(datos, "desarrollo", con_respuesta=False)
    estructura.to_csv(os.path.join(salida, "estructura_desarrollo.csv.gz"), index=False)
    mapa = Mapa(datos)
    mf = mapa.rasgos(estructura["j"].to_numpy(), estructura["i"].to_numpy())
    rng = np.random.default_rng(123)
    z = lambda v: (v - v.mean()) / (v.std() + 1e-9)  # noqa: E731
    gus = estructura["gusano"].to_numpy()
    ef_g = {g: rng.normal(0, 0.3) for g in np.unique(gus)}
    neur = sorted(set(estructura["i"]) | set(estructura["j"]))
    ef_i = {n: rng.normal(0, 0.5) for n in neur}
    pares = estructura[["j", "i"]].astype(str).agg("|".join, axis=1)
    ef_par = {p: rng.normal(0, 1.0) for p in pares.unique()}
    base_g = np.array([ef_g[g] for g in gus]) + estructura["i"].map(ef_i).to_numpy()
    casos = {
        "A_cableado": -2.0 + 1.2 * z(np.log1p(np.expm1(mf["m_quim_ji"]) + np.expm1(mf["m_elec"])))
        + 0.6 * z(mf["m_dos_pasos"]) + base_g + 0.3 * pares.map(ef_par).to_numpy(),
        "B_pares_propios": -1.5 + 1.5 * pares.map(ef_par).to_numpy() + base_g,
        "C_azar": np.full(len(estructura), logit(np.array([0.2]))[0]),
    }
    esperado = {"A_cableado": {"P2": ["AYUDA"]}, "B_pares_propios": {"P2": ["NO AYUDA"]},
                "C_azar": {"P1": ["EMPATA", "PIERDE"], "P2": ["NO AYUDA"]}}
    informe = {}
    for nombre, lg in casos.items():
        t = estructura.copy()
        t["responde"] = (rng.random(len(t)) < 1 / (1 + np.exp(-lg))).astype(int)
        res, _ = correr_cv(t, datos, salida, f"prueba_{nombre}", n_barajadas)
        ok = all(res[f"{q}_veredicto"] in v for q, v in esperado[nombre].items())
        informe[nombre] = {"P1": res["P1_veredicto"], "P2": res["P2_veredicto"], "esperado": esperado[nombre],
                           "pasa": ok}
    informe["PASA_TODO"] = all(v["pasa"] for v in informe.values() if isinstance(v, dict))
    with open(os.path.join(salida, "prueba_veredicto.json"), "w") as fh:
        json.dump(informe, fh, indent=2, ensure_ascii=False)
    print(json.dumps(informe, indent=1, ensure_ascii=False))


def modo_validacion(datos, salida, n_barajadas):
    tabla = construir_tabla(datos, "desarrollo", con_respuesta=True)
    tabla.to_csv(os.path.join(salida, "tabla_respuestas_desarrollo.csv.gz"), index=False)
    piso = {"tasa_responde_estimulo_valido": float(tabla.loc[tabla.blanco_valido == 1, "responde"].mean()),
            "tasa_responde_estimulo_fallido": float(tabla.loc[tabla.blanco_valido == 0, "responde"].mean()),
            "estimulos_validos": int(tabla.loc[tabla.blanco_valido == 1, ["gusano", "k"]].drop_duplicates().shape[0]),
            "estimulos_con_blanco_seguido": int(tabla[["gusano", "k"]].drop_duplicates().shape[0])}
    with open(os.path.join(salida, "piso_respuestas.json"), "w") as fh:
        json.dump(piso, fh, indent=2, ensure_ascii=False)
    print(piso, flush=True)
    correr_cv(tabla[tabla.blanco_valido == 1], datos, salida, "validacion_principal", n_barajadas)
    correr_cv(tabla, datos, salida, "validacion_todos_los_estimulos", n_barajadas)


def modo_examen(datos, salida, validacion):
    with open(os.path.join(validacion, "validacion_principal_resumen.json")) as fh:
        val = json.load(fh)
    if val["P1_veredicto"] != "GANA":
        raise SystemExit(f"Examen cerrado: la validación dio {val['P1_veredicto']} (hacía falta GANA).")
    dev = construir_tabla(datos, "desarrollo", con_respuesta=True)
    exa = construir_tabla(datos, "examen", con_respuesta=True)
    exa.to_csv(os.path.join(salida, "tabla_respuestas_examen.csv.gz"), index=False)
    dev, exa = dev[dev.blanco_valido == 1].reset_index(drop=True), exa[exa.blanco_valido == 1].reset_index(drop=True)
    mapa_real = Mapa(datos)
    alfa = elegir_alfa(dev)
    preds = {}
    p, n = predecir_rival(dev, exa, alfa)
    preds["rival"] = p
    for nombre, mp, solo in (("gemelo_real", mapa_real, False), ("gemelo_sin_mapa", None, False),
                             ("solo_mapa", mapa_real, True)):
        preds[nombre] = predecir_gemelo(dev, exa, alfa, mp, solo)[0]
    for s in range(N_BARAJADAS):
        preds[f"barajado_{s}"] = predecir_gemelo(dev, exa, alfa, Mapa(datos, semilla=s))[0]
    evaluar(exa, preds, (n > 0), salida, "examen", {"alfa": alfa}, N_BARAJADAS)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("modo", choices=["prueba", "validacion", "examen"])
    ap.add_argument("--datos", required=True)
    ap.add_argument("--salida", required=True)
    ap.add_argument("--validacion", default=os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                         "resultados", "validacion"))
    ap.add_argument("--barajadas", type=int, default=N_BARAJADAS)
    a = ap.parse_args()
    os.makedirs(a.salida, exist_ok=True)
    if a.modo == "prueba":
        modo_prueba(a.datos, a.salida, a.barajadas)
    elif a.modo == "validacion":
        modo_validacion(a.datos, a.salida, a.barajadas)
    else:
        modo_examen(a.datos, a.salida, a.validacion)
