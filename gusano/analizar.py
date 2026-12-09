"""Aplica la regla de criterio_fase1.md. Uso: python analizar.py DIR_CON_JSONL SALIDA.json [--tw]"""
import glob, json, sys
import numpy as np

METS = ['lazo', 'lazo_ruido', 'lazo_cortes_media', 'mse_valida']


def cargar(d):
    filas = []
    for a in glob.glob(f'{d}/**/*.jsonl', recursive=True):
        filas += [json.loads(l) for l in open(a) if l.strip()]
    vistos, out = set(), []
    for f in filas:                      # sin duplicados (grafo, semilla)
        k = (f['grafo'], f['semilla'])
        if k not in vistos:
            vistos.add(k); out.append(f)
    return out


def regla(m, nulos, margen=0.10, menor_mejor=False):
    nulos = np.asarray(nulos)
    if menor_mejor:
        m, nulos = -m, -nulos
    K, med = len(nulos), float(np.median(nulos))
    p_arr = (1 + np.sum(nulos >= m)) / (K + 1)
    p_ab = (1 + np.sum(nulos <= m)) / (K + 1)
    if p_arr <= 0.05 and m - med >= margen:
        v = 'GANA'
    elif p_ab <= 0.05 and med - m >= margen:
        v = 'PIERDE'
    else:
        v = 'NO SE DISTINGUE'
    return {'media': float(-m if menor_mejor else m), 'mediana_barajados': float(-med if menor_mejor else med),
            'p_arriba': float(p_arr), 'p_abajo': float(p_ab), 'veredicto': v}


def main(d, salida, con_tw):
    filas = cargar(d)
    por = {}
    for f in filas:
        por.setdefault(f['grafo'], []).append(f)
    baraj = {g: v for g, v in por.items() if g.startswith('baraj_')}
    res = {'n_filas': len(filas), 'n_barajados': len(baraj),
           'semillas_por_barajado': sorted({len(v) for v in baraj.values()})}
    medias = {g: {m: float(np.mean([f[m] for f in v])) for m in METS} for g, v in por.items()}
    B = np.array([[f['lazo'] for f in sorted(v, key=lambda r: r['semilla'])] for v in baraj.values()])
    mb = B.mean(1)
    sd_dentro = float(np.sqrt(np.mean(B.var(1, ddof=1))))
    sd_entre = float(mb.std(ddof=1))
    se5 = sd_dentro / np.sqrt(B.shape[1])
    var_g = max(sd_entre ** 2 - se5 ** 2, 0)
    res['varianza'] = {'sd_dentro_cableado': sd_dentro, 'sd_entre_medias': sd_entre, 'error_media_5': float(se5),
                       'icc_cableado': float(var_g / (var_g + sd_dentro ** 2)),
                       'separa': bool(sd_entre > se5)}
    srt = np.sort(mb)
    res['barajados'] = {'media': float(mb.mean()), 'mediana': float(np.median(mb)), 'min': float(mb.min()),
                        'max': float(mb.max()), 'p90': float(np.percentile(mb, 90))}
    res['umbral_gana'] = float(max(srt[-2] + 1e-9, np.median(mb) + 0.10))  # supera a 39 de 40 y margen
    # prueba del programa
    pp = {}
    for b in ['denso', 'tramposo']:
        if b in medias:
            pp[b] = regla(medias[b]['lazo'], mb)
    fa = [regla(mb[i], np.delete(mb, i))['veredicto'] == 'GANA' for i in range(len(mb))]
    pp['falsas_alarmas'] = float(np.mean(fa))
    pp['pasa'] = bool(pp.get('denso', {}).get('veredicto') == 'GANA' and
                      pp.get('tramposo', {}).get('veredicto') == 'PIERDE' and
                      pp['falsas_alarmas'] <= 0.10 and res['varianza']['separa'])
    res['prueba_programa'] = pp
    res['medias'] = {k: v for k, v in medias.items() if not k.startswith('baraj_')}
    if con_tw and 'tw' in medias:
        tw = {m: regla(medias['tw'][m], [medias[g][m] for g in baraj], margen=(0.10 if m != 'mse_valida' else 0.0),
                       menor_mejor=(m == 'mse_valida')) for m in METS}
        res['tw'] = tw
        twf = {f['semilla']: f['lazo'] for f in por['tw']}
        par = []
        for s in sorted(twf):
            otros = [f['lazo'] for v in baraj.values() for f in v if f['semilla'] == s]
            par.append({'semilla': s, 'tw': twf[s], 'media_barajados': float(np.mean(otros)),
                        'puesto_tw_de_41': int(1 + np.sum(np.array(otros) > twf[s]))})
        res['tw_por_semilla'] = par
    json.dump(res, open(salida, 'w'), indent=1)
    print(json.dumps({k: res[k] for k in res if k not in ('medias',)}, indent=1))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], '--tw' in sys.argv)
