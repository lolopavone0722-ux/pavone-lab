"""¿La memoria de otros gusanos (WT) le ahorra pulsos a una IA en un gusano nuevo (unc-31)?  Regla en criterio.md.

Reúsa sin cambios, del repo privado `cerebro-vivo` (rama experimento/celegans-001075-k7q2):
  confirma_examen.extraer_tercios  -> etiqueta de respuesta (10 s, σ del mismo tercio) y ventanas sin pulso
  tipo_cambio.preparar / rasgos     -> rango de pulsos (≥ 20) y rasgos SIN / CON
Uso:
  python memoria_unc31.py extraer  --k7q2 RUTA --wt DIR --unc31 DIR --cache DIR
  python memoria_unc31.py prueba   --k7q2 RUTA --cache DIR --salida DIR [--k 60]
  python memoria_unc31.py examen   --k7q2 RUTA --cache DIR --salida DIR
`extraer` con --unc31 solo guarda las filas en el cache (no calcula nada sobre ellas). `prueba` nunca lee unc-31.
"""
import argparse
import itertools
import json
import os
import sys
import time

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.preprocessing import StandardScaler

NS, FUTURO, MIN_PULSOS = (0, 5, 10, 15), 15, 20
D_WT = 0.0050           # media de CON−SIN en la exploración WT (N = 0, 5, 10, 15)
OFFSET_UNC = 1000
SEMILLA_PRUEBA = 20261209


def importar(k7q2):
    sys.path.insert(0, k7q2)
    sys.path.insert(0, os.path.join(k7q2, "exploracion_par"))
    import confirma_examen as CE  # noqa: E402
    import tipo_cambio as TC  # noqa: E402
    import explora_par as X  # noqa: E402
    return CE, TC, X


# ---------------------------------------------------------------- extracción
def extraer_todo(CE, datos):
    """Todos los gusanos de la carpeta (extraer_tercios separa por el hash de examen: se llama con los dos)."""
    Rs, Fs = [], []
    for ex in (False, True):
        R, F = CE.extraer_tercios(datos, examen=ex)
        Rs.append(R)
        Fs.append(F)
    return pd.concat(Rs, ignore_index=True), pd.concat(Fs, ignore_index=True)


def cmd_extraer(a):
    CE, _, _ = importar(a.k7q2)
    os.makedirs(a.cache, exist_ok=True)
    for nombre, datos in (("wt", a.wt), ("unc31", a.unc31)):
        if datos is None:
            continue
        t0 = time.time()
        R, F = extraer_todo(CE, datos)
        R.to_csv(os.path.join(a.cache, f"{nombre}_R.csv.gz"), index=False)
        F.to_csv(os.path.join(a.cache, f"{nombre}_F.csv.gz"), index=False)
        print(f"{nombre}: guardado ({time.time() - t0:.0f} s)", flush=True)
        if nombre == "wt":
            print(f"  WT filas {len(R)}, gusanos {R.gusano.nunique()}", flush=True)


def cargar(cache, nombre):
    R = pd.read_csv(os.path.join(cache, f"{nombre}_R.csv.gz"))
    F = pd.read_csv(os.path.join(cache, f"{nombre}_F.csv.gz"))
    if nombre == "unc31":
        R["gusano"] += OFFSET_UNC
        F["gusano"] += OFFSET_UNC
    return R, F


# ---------------------------------------------------------------- modelo
def predecir(TC, R, F, train_w, test_w, par_alt=None):
    """Entrena SIN y CON con las filas futuras de train_w y predice las de test_w. R ya pasó por preparar()."""
    y = R.y.to_numpy()
    fut = (R.rango >= FUTURO).to_numpy()
    tr = fut & R.gusano.isin(train_w).to_numpy()
    te = fut & R.gusano.isin(test_w).to_numpy()
    pred = {}
    for N in NS:
        comun, con, _ = TC.rasgos(R, F, train_w, N)
        modelos = {"sin": comun, "con": con}
        for nom_alt, (par, npar) in (par_alt or {}).items():
            modelos[nom_alt] = np.column_stack([comun, TC.L(par), TC.L(par) * np.log1p(npar)])
        fit = {}
        for nombre in ("sin", "con"):
            Z = modelos[nombre]
            sc = StandardScaler().fit(Z[tr])
            m = LogisticRegression(C=1.0, max_iter=3000).fit(sc.transform(Z[tr]), y[tr])
            fit[nombre] = (sc, m)
            pred[(nombre, N)] = m.predict_proba(sc.transform(Z[te]))[:, 1]
        for nom_alt in (par_alt or {}):   # mismo modelo CON (pesos de WT), otra memoria del par
            sc, m = fit["con"]
            pred[(nom_alt, N)] = m.predict_proba(sc.transform(modelos[nom_alt][te]))[:, 1]
    return R[te].reset_index(drop=True), pred


def auc_gusanos(Rt, p):
    out = {}
    for gw, d in Rt.assign(p=p).groupby("gusano"):
        if d.y.nunique() == 2:
            out[gw] = roc_auc_score(d.y, d.p)
    return pd.Series(out, dtype=float)


def resumir(Rt, pred):
    auc = {k: auc_gusanos(Rt, v) for k, v in pred.items()}
    difs = pd.concat({N: auc[("con", N)] - auc[("sin", N)] for N in NS}, axis=1)
    Dw = difs.mean(axis=1).dropna()
    return auc, difs, Dw


def signos_exacto(x):
    """p de una cola hacia arriba y hacia abajo para la media, con todas las 2^n inversiones de signo."""
    x = np.asarray(x, float)
    n = len(x)
    if n == 0:
        return np.nan, np.nan
    if n <= 20:
        S = np.array(list(itertools.product([1, -1], repeat=n)))
    else:
        S = np.random.default_rng(0).choice([1, -1], size=(1 << 18, n))
    m = (S * np.abs(x)).mean(1)
    obs = x.mean()
    return float(np.mean(m >= obs - 1e-15)), float(np.mean(m <= obs + 1e-15))


def veredicto(Dw):
    p_arriba, _ = signos_exacto(Dw.values)
    _, p_abajo_wt = signos_exacto(Dw.values - D_WT)
    D = float(Dw.mean())
    if D > 0 and p_arriba < 0.05:
        v = "CONFIRMA"
    elif p_abajo_wt < 0.05:
        v = "MENOR QUE EN WT"   # renombrado tras la revisión externa (antes "NO TRANSFIERE"); misma regla
    else:
        v = "NO CONCLUYENTE"
    return v, D, p_arriba, p_abajo_wt


def barajar_test(X, R, test_w, semilla):
    """Identidad de A barajada entre pulsos del mismo gusano y tercio, solo en los gusanos de examen."""
    m = R.gusano.isin(test_w).to_numpy()
    S = R.copy()
    S.loc[m, "j"] = X.barajar(R[m], semilla)["j"].to_numpy()
    return S


def boot_ic(x, semilla=0, n=2000):
    rng = np.random.default_rng(semilla)
    x = np.asarray(x, float)
    b = [rng.choice(x, len(x), replace=True).mean() for _ in range(n)]
    return [float(np.percentile(b, 2.5)), float(np.percentile(b, 97.5))]


# ---------------------------------------------------------------- prueba del programa (solo WT)
def cmd_prueba(a):
    _, TC, X = importar(a.k7q2)
    os.makedirs(a.salida, exist_ok=True)
    R, F = cargar(a.cache, "wt")
    R = TC.preparar(R).reset_index(drop=True)
    gus = np.array(sorted(R.gusano.unique()))
    print(f"WT con ≥ {MIN_PULSOS} pulsos: {len(gus)}", flush=True)
    rng = np.random.default_rng(SEMILLA_PRUEBA)
    filas = []
    for k in range(a.k):
        test_w = rng.choice(gus, 12, replace=False)
        train_w = np.setdiff1d(gus, test_w)
        for caso in ("real", "nulo"):
            Ru = R if caso == "real" else barajar_test(X, R, test_w, 1000 + k)
            Rt, pred = predecir(TC, Ru, F, train_w, test_w)
            _, _, Dw = resumir(Rt, pred)
            v, D, pa, pb = veredicto(Dw)
            filas.append(dict(rep=k, caso=caso, n=len(Dw), D=D, p_arriba=pa, p_abajo_wt=pb, veredicto=v,
                              a_favor=int((Dw > 0).sum())))
        print(k, filas[-2]["veredicto"], round(filas[-2]["D"], 4), "|", filas[-1]["veredicto"],
              round(filas[-1]["D"], 4), flush=True)
    T = pd.DataFrame(filas)
    T.to_csv(os.path.join(a.salida, "prueba_repeticiones.csv"), index=False)
    res = {}
    for caso, d in T.groupby("caso"):
        res[caso] = {"repeticiones": int(len(d)), "D_medio": float(d.D.mean()), "D_desvio": float(d.D.std()),
                     **{f"frac_{v.replace(' ', '_')}": float((d.veredicto == v).mean())
                        for v in ("CONFIRMA", "MENOR QUE EN WT", "NO CONCLUYENTE")}}
    # Efecto mínimo detectable (aprox.): D a mitad entre el menor que confirmó y el mayor que no, + 0,84 desvíos del caso
    # real. (Corregido el 9/12 ~03:30: la versión anterior usaba el cuantil 95 del nulo barajado, que no está centrado
    # en 0 porque la memoria barajada empeora a CON; daba 0,0027, un número que no mide lo que dice.)
    r = T[T.caso == "real"]
    umbral = (r[r.veredicto == "CONFIRMA"].D.min() + r[r.veredicto != "CONFIRMA"].D.max()) / 2
    res["umbral_aprox_confirma"] = float(umbral)
    res["efecto_minimo_detectable_80"] = float(umbral + 0.8416 * r.D.std())
    res["pasa"] = bool(res["nulo"]["frac_CONFIRMA"] <= 0.10 and res["real"]["frac_MENOR_QUE_EN_WT"] <= 0.10)
    json.dump(res, open(os.path.join(a.salida, "prueba_resumen.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))


# ---------------------------------------------------------------- examen (unc-31, se abre una vez)
def cmd_examen(a):
    _, TC, X = importar(a.k7q2)
    os.makedirs(a.salida, exist_ok=True)
    Rw, Fw = cargar(a.cache, "wt")
    Ru, Fu = cargar(a.cache, "unc31")
    R0 = pd.concat([Rw, Ru], ignore_index=True)
    F = pd.concat([Fw, Fu], ignore_index=True)
    R = TC.preparar(R0).reset_index(drop=True)
    train_w = np.array(sorted(R.gusano[R.gusano < OFFSET_UNC].unique()))
    test_w = np.array(sorted(R.gusano[R.gusano >= OFFSET_UNC].unique()))
    unc_pulsos = Ru.groupby("gusano").pulso.nunique()
    print(f"WT entrenamiento {len(train_w)} · unc-31 con ≥ {MIN_PULSOS} pulsos {len(test_w)} "
          f"(unc-31 con filas: {Ru.gusano.nunique()})", flush=True)
    # memoria alternativa: par sacado de los OTROS unc-31 (todas sus filas, dejando afuera al propio)
    rb_wt = None
    esp, rb, pa, par, npar = TC.previos(R, F, train_w)
    rb_wt = rb
    m_unc = (R.gusano >= OFFSET_UNC)
    Rall_unc = R.copy()
    par_unc, npar_unc = X.tasa_loo(Rall_unc, ["j", "i"], m_unc, rb_wt)
    # comparación pareja (revisión externa): memoria WT recortada a 11 donantes al azar, 20 sorteos (semillas 0-19)
    alt = {"con_unc": (par_unc, npar_unc)}
    n_don = len(test_w) - 1
    rng11 = np.random.default_rng(0)
    for s in range(20):
        don = rng11.choice(train_w, n_don, replace=False)
        alt[f"con_wt11_{s}"] = X.tasa_loo(R, ["j", "i"], R.gusano.isin(don), rb_wt)
    Rt, pred = predecir(TC, R, F, train_w, test_w, par_alt=alt)
    auc, difs, Dw = resumir(Rt, pred)
    v, D, pa_, pb_ = veredicto(Dw)
    _, p_bajo_cero = signos_exacto(Dw.values)
    res = {"veredicto": v, "D": D, "D_ic95": boot_ic(Dw.values), "p_arriba": pa_, "p_abajo_vs_dWT": pb_,
           "p_D_menor_que_0": p_bajo_cero, "gusanos_con_auc": int(len(Dw)), "a_favor": int((Dw > 0).sum()),
           "gusanos_unc31_con_filas": int(Ru.gusano.nunique()), "gusanos_unc31_incluidos": int(len(test_w)),
           "pulsos_validos_por_gusano_unc31": {int(k): int(v_) for k, v_ in unc_pulsos.items()},
           "filas_prueba": int(len(Rt)), "tasa_con_pulso_unc31": float(Ru.y.mean()),
           "tasa_sin_pulso_unc31": float(Fu.y.mean())}
    res["auc_media"] = {f"{k[0]}_{k[1]}": float(s.mean()) for k, s in auc.items()}
    res["con_menos_sin_por_N"] = {str(N): {"media": float(difs[N].dropna().mean()), "ic95": boot_ic(difs[N].dropna()),
                                           "a_favor": int((difs[N].dropna() > 0).sum())} for N in NS}
    # ahorro: pulsos que necesita SIN para igualar CON(n)
    sin = np.array([res["auc_media"][f"sin_{N}"] for N in NS])
    aho = {}
    for n in (0, 5, 10):
        meta = res["auc_media"][f"con_{n}"]
        if sin[0] >= meta:
            aho[str(n)] = 0.0
        elif sin[-1] < meta:
            aho[str(n)] = "> 15"
        else:
            k = int(np.argmax(sin >= meta))
            aho[str(n)] = float(NS[k - 1] + (meta - sin[k - 1]) / (sin[k] - sin[k - 1]) * (NS[k] - NS[k - 1]))
    res["ahorro_pulsos_SIN_para_igualar_CON"] = aho
    res["con0_menos_sinN"] = {str(N): {"media": float((auc[("con", 0)] - auc[("sin", N)]).dropna().mean()),
                                       "ic95": boot_ic((auc[("con", 0)] - auc[("sin", N)]).dropna())} for N in NS[1:]}
    du = pd.concat({N: auc[("con_unc", N)] - auc[("sin", N)] for N in NS}, axis=1).mean(axis=1).dropna()
    res["memoria_unc31_menos_sin"] = {"media": float(du.mean()), "ic95": boot_ic(du.values),
                                      "a_favor": int((du > 0).sum()), "donantes": int(n_don)}
    d11 = [float(pd.concat({N: auc[(f"con_wt11_{s}", N)] - auc[("sin", N)] for N in NS}, axis=1).mean(axis=1)
                 .dropna().mean()) for s in range(20)]
    res["memoria_wt_11_donantes_menos_sin"] = {"media_de_20_sorteos": float(np.mean(d11)),
                                               "min": float(np.min(d11)), "max": float(np.max(d11))}
    pd.DataFrame({"D_w": Dw, "D_w_memoria_unc31": du}).join(difs.add_prefix("con_menos_sin_N")).to_csv(
        os.path.join(a.salida, "examen_por_gusano.csv"))
    # rival al azar: 200 barajadas de A en los unc-31
    bar = []
    for s in range(200):
        S = barajar_test(X, R, test_w, s)
        Rt_s, pred_s = predecir(TC, S, F, train_w, test_w)
        _, _, Dw_s = resumir(Rt_s, pred_s)
        bar.append(float(Dw_s.mean()))
        if s % 20 == 0:
            print(f"  barajada {s}: {bar[-1]:.4f}", flush=True)
    res["barajadas"] = {"n": 200, "media": float(np.mean(bar)), "p95": float(np.percentile(bar, 95)),
                        "real_supera_a": int(np.sum(np.array(bar) < D))}
    json.dump(res, open(os.path.join(a.salida, "examen_resumen.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("modo", choices=["extraer", "prueba", "examen"])
    p.add_argument("--k7q2", required=True)
    p.add_argument("--wt")
    p.add_argument("--unc31")
    p.add_argument("--cache", required=True)
    p.add_argument("--salida")
    p.add_argument("--k", type=int, default=60)
    a = p.parse_args()
    {"extraer": cmd_extraer, "prueba": cmd_prueba, "examen": cmd_examen}[a.modo](a)
