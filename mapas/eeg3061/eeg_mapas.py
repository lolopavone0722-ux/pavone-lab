"""Cribado de mapas en EEG de sorpresa (ds003061). Regla en criterio.md (misma carpeta).

Uso:
  python eeg_mapas.py rasgos  --bids DIR --cache DIR          # solo personas de desarrollo
  python eeg_mapas.py cribado --bids DIR --cache DIR --salida DIR
"""
import argparse
import hashlib
import json
import os

import numpy as np
import pandas as pd

TODAS = [f"sub-{i:03d}" for i in range(1, 14)]
EXAMEN = sorted(TODAS, key=lambda s: hashlib.sha256(s.encode()).hexdigest())[:3]
DESARROLLO = sorted(set(TODAS) - set(EXAMEN))
NS = (5, 10, 20, 40)
VENTANAS = [(0.1 * k, 0.1 * (k + 1)) for k in range(8)]  # 0-800 ms
RARO = {"oddball", "oddball_with_reponse"}
DISTRACTOR = {"noise", "noise_with_reponse"}


def rasgos_corrida(bids, sub, run):
    import mne
    base = os.path.join(bids, sub, "eeg", f"{sub}_task-P300_run-{run}")
    raw = mne.io.read_raw_eeglab(base + "_eeg.set", preload=True, verbose="error")
    ch = pd.read_csv(base + "_channels.tsv", sep="\t")
    eeg = ch.loc[ch.type == "EEG", "name"].tolist()[:64]
    raw.pick(eeg)
    raw.set_eeg_reference("average", verbose="error")
    raw.filter(1.0, 20.0, verbose="error")
    x = raw.get_data() * 1e6
    sf = raw.info["sfreq"]
    ev = pd.read_csv(base + "_events.tsv", sep="\t")
    ev = ev[ev.trial_type == "stimulus"]
    clase = np.where(ev.value.isin(RARO), 1, np.where(ev.value == "standard", 0,
                     np.where(ev.value.isin(DISTRACTOR), 2, -1)))
    ok = clase >= 0
    ev, clase = ev[ok], clase[ok]
    t0 = (ev.onset.to_numpy() * sf).round().astype(int)
    pre, post = int(0.2 * sf), int(0.8 * sf)
    dentro = (t0 - pre >= 0) & (t0 + post < x.shape[1])
    t0, clase = t0[dentro], clase[dentro]
    feats = []
    for s in t0:
        seg = x[:, s - pre: s + post]
        seg = seg - seg[:, :pre].mean(1, keepdims=True)
        f = [seg[:, pre + int(a * sf): pre + int(b * sf)].mean(1) for a, b in VENTANAS]
        feats.append(np.stack(f, 1).ravel())  # canal x ventana
    return np.array(feats), clase, t0 / sf, eeg


def cmd_rasgos(a):
    os.makedirs(a.cache, exist_ok=True)
    for sub in DESARROLLO:  # el examen nunca se lee
        for run in (1, 3):
            out = os.path.join(a.cache, f"{sub}_run{run}.npz")
            if os.path.exists(out):
                continue
            X, y, t, eeg = rasgos_corrida(a.bids, sub, run)
            np.savez_compressed(out, X=X, y=y, t=t, canales=np.array(eeg))
            print(sub, run, X.shape, flush=True)


def lda_w(X, y):
    from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
    m = LinearDiscriminantAnalysis(solver="lsqr", shrinkage="auto").fit(X, y)
    return m.coef_[0]


def unit(w):
    n = np.linalg.norm(w)
    return w / n if n > 0 else w


def plantilla(bids, canales):
    el = pd.read_csv(os.path.join(bids, "sub-002", "eeg", "sub-002_task-P300_run-1_electrodes.tsv"), sep="\t")
    el = el.set_index("name").loc[list(canales)]
    xyz = el[["x", "y", "z"]].to_numpy(float)
    pz, fpz = el.loc["Pz", ["x", "y", "z"]].to_numpy(float), None
    allel = pd.read_csv(os.path.join(bids, "sub-002", "eeg", "sub-002_task-P300_run-1_electrodes.tsv"),
                        sep="\t").set_index("name")
    fpz = allel.loc["Fpz", ["x", "y", "z"]].to_numpy(float)
    sig = 0.35 * np.linalg.norm(pz - fpz)
    esp = np.exp(-np.sum((xyz - pz) ** 2, 1) / (2 * sig ** 2))
    tmp = np.zeros(len(VENTANAS))
    tmp[[2, 3, 4]] = 1.0  # ventanas 3, 4 y 5 = 200-500 ms
    return np.outer(esp, tmp).ravel()


def cmd_cribado(a):
    from sklearn.metrics import roc_auc_score
    os.makedirs(a.salida, exist_ok=True)
    D = {}
    for sub in DESARROLLO:
        r1, r3 = (np.load(os.path.join(a.cache, f"{sub}_run{r}.npz")) for r in (1, 3))
        D[sub] = (r1["X"], r1["y"], r3["X"], r3["y"])
        canales = r1["canales"]
    tmpl = plantilla(a.bids, canales)
    nfeat = len(tmpl)
    rng = np.random.default_rng(0)
    perms = [rng.permutation(64) for _ in range(20)]

    def permutar(w, p):
        return w.reshape(64, -1)[p].ravel()

    filas = []
    for tarea, positivo in (("raro", 1), ("distractor", 2)):
        for sub in DESARROLLO:
            # previo poblacional: otras 9 personas, cada una estandarizada con su corrida 1
            Xp, yp = [], []
            for o in DESARROLLO:
                if o == sub:
                    continue
                X1, y1 = D[o][0], D[o][1]
                m = np.isin(y1, [0, positivo])
                mu, sd = X1.mean(0), X1.std(0) + 1e-9
                Xp.append((X1[m] - mu) / sd)
                yp.append((y1[m] == positivo).astype(int))
            w_pop = unit(lda_w(np.vstack(Xp), np.concatenate(yp)))
            X1, y1, X3, y3 = D[sub]
            mt = np.isin(y3, [0, positivo])
            yt = (y3[mt] == positivo).astype(int)
            for N in NS:
                ip = np.where(y1 == positivo)[0][:N]
                i0 = np.where(y1 == 0)[0][:N]
                if len(ip) < N or len(i0) < N:
                    continue
                idx = np.sort(np.concatenate([ip, i0]))
                Xc, yc = X1[idx], (y1[idx] == positivo).astype(int)
                mu, sd = Xc.mean(0), Xc.std(0) + 1e-9
                Xt = (X3[mt] - mu) / sd
                w_own = unit(lda_w((Xc - mu) / sd, yc))
                res = {"SIN": w_own, "MAPA": w_own + w_pop, "PLANTILLA": w_own + unit(tmpl),
                       "MAPA_solo": w_pop, "PLANTILLA_solo": unit(tmpl)}
                auc = {k: roc_auc_score(yt, Xt @ w) for k, w in res.items()}
                bar = [roc_auc_score(yt, Xt @ (w_own + permutar(w_pop, p))) for p in perms]
                # chequeo de código: etiquetas de prueba barajadas
                yb = rng.permutation(yt)
                nulo = roc_auc_score(yb, Xt @ res["MAPA"])
                filas.append(dict(tarea=tarea, persona=sub, N=N, n_prueba=int(len(yt)), **auc,
                                  BARAJADO_media=float(np.mean(bar)),
                                  MAPA_supera_barajados=int(np.sum(np.array(bar) < auc["MAPA"])),
                                  nulo_etiquetas=nulo))
            print(tarea, sub, flush=True)
    T = pd.DataFrame(filas)
    T.to_csv(os.path.join(a.salida, "cribado_por_persona.csv"), index=False)

    def boot(x):
        x = np.asarray(x)
        b = [np.random.default_rng(1000 + i).choice(x, len(x)).mean() for i in range(2000)]
        return [float(np.percentile(b, 2.5)), float(np.percentile(b, 97.5))]

    res = {"examen_guardado": EXAMEN, "desarrollo": DESARROLLO}
    for (tarea, N), d in T.groupby(["tarea", "N"]):
        r = {"personas": int(len(d))}
        for m in ("SIN", "MAPA", "PLANTILLA", "MAPA_solo", "PLANTILLA_solo", "BARAJADO_media", "nulo_etiquetas"):
            r[f"auc_{m}"] = float(d[m].mean())
        for a_, b_ in (("MAPA", "SIN"), ("MAPA", "PLANTILLA"), ("MAPA", "BARAJADO_media"), ("PLANTILLA", "SIN")):
            dif = d[a_] - d[b_]
            r[f"{a_}_menos_{b_}"] = {"media": float(dif.mean()), "ic95": boot(dif), "a_favor": int((dif > 0).sum())}
        r["MAPA_supera_barajados_mediana_de_20"] = float(d.MAPA_supera_barajados.median())
        res[f"{tarea}_N{N}"] = r
    json.dump(res, open(os.path.join(a.salida, "cribado_resumen.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("modo", choices=["rasgos", "cribado"])
    p.add_argument("--bids", required=True)
    p.add_argument("--cache", required=True)
    p.add_argument("--salida")
    a = p.parse_args()
    {"rasgos": cmd_rasgos, "cribado": cmd_cribado}[a.modo](a)
