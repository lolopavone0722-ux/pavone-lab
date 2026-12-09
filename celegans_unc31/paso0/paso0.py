"""Paso 0 de "¿la memoria biológica le ahorra ejemplos a una IA?" con los mutantes unc-31 de Randi et al. 2023.

SOLO ESTRUCTURA. De la señal GCaMP usa: (a) dónde hay NaN (neurona seguida o no) y (b) para el ruido, únicamente los
10 s ANTES de cada pulso. Ninguna ventana posterior a un estímulo entra en ningún número.

Datos (OSF e2syt, mismos autores; los unc-31 NO están en DANDI 001075):
  exported_data_unc31.tar.gz  sha256 8b99f6610dbb2d6ab0b8dd6ad15646fe1c120da25dd9bb725f36f530b2af321a (10/5/2023)
  exported_data.tar.gz (WT)   sha256 d6e7b3d93175b40b7ae17bde2182835e9c2144388142c522ee9be3832f6ce836
Cada carpeta de datos debe tener exported_data/ y conectoma/aconnectome_ids.txt (formato de comun.py).

Uso: python paso0.py --unc31 DIR --wt DIR --k7q2 RUTA/celegans_001075_k7q2 --salida DIR
"""
import argparse
import json
import os
import sys

import numpy as np
import pandas as pd
from scipy.stats import norm

PRE, VENT, MIN_OBS = 10.0, 10.0, 0.7  # ventanas de la confirmación del par (explora_par / confirma_examen)


def estructura(dir_datos, grupo, C):
    validos = C.nombres_validos(dir_datos)
    G, P, F = [], [], []
    for gi in C.lista_gusanos(dir_datos):
        w = C.leer_gusano(dir_datos, gi, validos)
        t, lab = w["t"], w["etiquetas"]
        obs = ~np.isnan(w["g"])
        dur = float(t[-1] + w["dt"])
        nval = 0
        for k, (v, col) in enumerate(zip(w["stim_vol"], w["stim_col"])):
            if not (0 <= v < len(t)):
                continue
            ts = t[v]
            A = lab[col] if 0 <= col < len(lab) else None
            pre = np.where((t >= ts - PRE) & (t < ts))[0]
            post = np.where((t > ts) & (t <= ts + VENT))[0]
            valido, Bs = False, []
            if A and ts - PRE >= 0 and ts + VENT <= dur and len(pre) >= 3 and len(post) >= 3:
                ok = (obs[pre].mean(0) >= MIN_OBS) & (obs[post].mean(0) >= MIN_OBS)
                if ok[col]:
                    valido = True
                    Bs = [lab[c] for c in np.where(ok)[0] if c != col and lab[c] is not None]
            P.append(dict(grupo=grupo, gusano=gi, k=k, t_s=float(ts), dur_s=dur, A=A or "", valido=int(valido),
                          nB=len(Bs)))
            if valido:
                F += [(grupo, gi, nval, A, B) for B in Bs]
                nval += 1
        G.append(dict(grupo=grupo, gusano=gi, ds_name=w["ds_name"], sesion=w["sesion_dandi"], n_vol=len(t),
                      dt_s=w["dt"], dur_min=dur / 60, n_col=len(lab), n_etiq=sum(x is not None for x in lab),
                      n_estim=len(w["stim_vol"]), n_pulsos_validos=nval, frac_nan=float(1 - obs.mean())))
    return pd.DataFrame(G), pd.DataFrame(P), pd.DataFrame(F, columns=["grupo", "gusano", "rango", "A", "B"])


def ruido_base(dir_datos, grupo, C):
    """σ de ΔF/F en los 10 s ANTES de cada pulso válido; deriva = mediana tercio 3 / tercio 1."""
    validos = C.nombres_validos(dir_datos)
    filas = []
    for gi in C.lista_gusanos(dir_datos):
        w = C.leer_gusano(dir_datos, gi, validos)
        g, t, lab = w["g"], w["t"], w["etiquetas"]
        obs = ~np.isnan(g)
        dur = float(t[-1] + w["dt"])
        sig = {0: [], 1: [], 2: []}
        for v, col in zip(w["stim_vol"], w["stim_col"]):
            if not (0 <= v < len(t)) or not (0 <= col < len(lab)) or lab[col] is None:
                continue
            ts = t[v]
            if ts - PRE < 0 or ts + VENT > dur:
                continue
            pre = np.where((t >= ts - PRE) & (t < ts))[0]
            post = np.where((t > ts) & (t <= ts + VENT))[0]
            if len(pre) < 3 or len(post) < 3:
                continue
            if not (obs[pre, col].mean() >= MIN_OBS and obs[post, col].mean() >= MIN_OBS):
                continue
            okp = obs[pre].mean(0) >= MIN_OBS
            with np.errstate(invalid="ignore", divide="ignore"):
                import warnings
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    f0 = np.nanmean(g[pre], 0)
                    sd = np.nanstd(g[pre] / f0 - 1, 0, ddof=1)
            sd = sd[okp & (f0 > 0) & np.isfinite(sd)]
            if len(sd):
                sig[min(int(3 * ts / dur), 2)].append(np.median(sd))
        todos = sum(sig.values(), [])
        if todos:
            der = np.median(sig[2]) / np.median(sig[0]) if sig[0] and sig[2] else np.nan
            filas.append(dict(grupo=grupo, gusano=gi, sigma_base_mediana=float(np.median(todos)),
                              deriva_t3_t1=float(der)))
    return pd.DataFrame(filas)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--unc31", required=True)
    p.add_argument("--wt", required=True)
    p.add_argument("--k7q2", required=True)
    p.add_argument("--salida", required=True)
    a = p.parse_args()
    sys.path.insert(0, a.k7q2)
    import comun as C
    os.makedirs(a.salida, exist_ok=True)

    Gu, Pu, Fu = estructura(a.unc31, "unc31", C)
    Gw, _, Fw = estructura(a.wt, "wt", C)
    res = {"ds_name_compartidos_wt_unc31": len(set(Gu.ds_name) & set(Gw.ds_name))}
    for nom, G in (("unc31", Gu), ("wt", Gw)):
        res[nom] = dict(gusanos=len(G), pulsos_validos_total=int(G.n_pulsos_validos.sum()),
                        pulsos_validos_mediana=float(G.n_pulsos_validos.median()),
                        dur_min_mediana=float(G.dur_min.median()), etiquetadas_mediana=float(G.n_etiq.median()))

    wt_par = Fw.groupby(["A", "B"]).agg(n_wt=("gusano", "size"), gus_wt=("gusano", "nunique"))
    U = Fu.merge(wt_par, left_on=["A", "B"], right_index=True, how="left").fillna({"n_wt": 0, "gus_wt": 0})
    U["en_wt"] = U.n_wt > 0
    gus_u = Fu.groupby(["A", "B"]).gusano.nunique()
    U["en_otro_unc"] = U.set_index(["A", "B"]).index.map(gus_u).values >= 2
    Pv = Pu[Pu.valido == 1]
    res["pares"] = dict(
        filas_unc31=int(len(U)), pares_distintos=int(U[["A", "B"]].drop_duplicates().shape[0]),
        frac_filas_con_par_en_wt=float(U.en_wt.mean()),
        pares_vistos_en_wt=int(U[U.en_wt][["A", "B"]].drop_duplicates().shape[0]),
        n_wt_por_fila_mediana=float(U.loc[U.en_wt, "n_wt"].median()),
        gusanos_wt_por_fila_mediana=float(U.loc[U.en_wt, "gus_wt"].median()),
        frac_filas_par_en_3omas_gusanos_wt=float((U.gus_wt >= 3).mean()),
        frac_filas_par_en_otro_unc31=float(U.en_otro_unc.mean()),
        neuronas_A=int(Pv.A.nunique()), A_tambien_estimuladas_en_wt=int(len(set(Pv.A) & set(Fw.A))),
        neuronas_B=int(U.B.nunique()), B_tambien_medidas_en_wt=int(len(set(U.B) & set(Fw.B))))

    por = U.groupby("gusano").agg(filas=("B", "size"), frac_memoria_wt=("en_wt", "mean"),
                                  pulsos=("rango", lambda r: r.max() + 1))
    por["pulsos_prueba_rango20+"] = (por.pulsos - 20).clip(lower=0)
    fut = U[U.rango >= 20]
    por["filas_prueba"] = fut.groupby("gusano").size()
    for N in (5, 10, 20):
        vis = set(map(tuple, U[U.rango < N][["gusano", "A", "B"]].values))
        por[f"prueba_par_visto_en_{N}"] = fut.assign(
            v=[(g, x, y) in vis for g, x, y in fut[["gusano", "A", "B"]].values]).groupby("gusano").v.mean()
    utiles = por[por["pulsos_prueba_rango20+"] >= 10]
    res["factibilidad"] = dict(gusanos_con_30_o_mas_pulsos=int(len(utiles)),
                               filas_prueba=int(utiles.filas_prueba.sum()),
                               frac_filas_prueba_con_memoria_wt=float(fut[fut.gusano.isin(utiles.index)].en_wt.mean()))

    Ru, Rw = ruido_base(a.unc31, "unc31", C), ruido_base(a.wt, "wt", C)
    res["ruido_base"] = {R.grupo.iloc[0]: dict(gusanos=len(R), sigma_mediana=float(R.sigma_base_mediana.median()),
                                               deriva_t3_t1_mediana=float(R.deriva_t3_t1.median()))
                         for R in (Ru, Rw)}

    dandi = pd.read_csv(os.path.join(a.k7q2, "resultados/descarga/dandi_001075_assets.csv"))
    ses_d = set("ses-" + dandi.path.str.extract(r"_ses-([0-9-]+)_")[0])
    res["sesiones_unc31_en_dandi"] = int(Gu.sesion.isin(ses_d).sum())

    tc = json.load(open(os.path.join(a.k7q2, "exploracion_par/resultados_tipo_cambio/resumen_tipo_cambio.json")))
    pot = {}
    for N in ("0", "5", "10"):
        d = tc["con_menos_sin"][N]
        sd_g = (d["ic95"][1] - d["ic95"][0]) / (2 * 1.96) * np.sqrt(d["gusanos"])
        for k in (12, 9):
            se = sd_g / np.sqrt(k)
            pot[f"N{N}_gusanos{k}"] = dict(efecto_wt=d["media"], desvio_por_gusano=float(sd_g), ee=float(se),
                                          potencia=float(1 - norm.cdf(1.96 - d["media"] / se)),
                                          efecto_minimo_80=float(2.8 * se))
    res["potencia_aprox"] = pot

    Gu.to_csv(os.path.join(a.salida, "gusanos_unc31.csv"), index=False)
    Pu.to_csv(os.path.join(a.salida, "pulsos_unc31.csv"), index=False)
    por.reset_index().to_csv(os.path.join(a.salida, "factibilidad_por_gusano.csv"), index=False)
    Ru.to_csv(os.path.join(a.salida, "ruido_base_unc31.csv"), index=False)
    with open(os.path.join(a.salida, "resumen_paso0.json"), "w") as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
