"""Gusano, plan B, fase 1: ¿el circuito de retirada al toque (TW) le gana a cableados barajados justos?

Diseño: cada cableado se entrena con LA MISMA lista de semillas (pesos iniciales y orden de lotes),
se promedia dentro de cada cableado y después se compara el TW contra la distribución de cableados barajados distintos.
Todos se examinan con la misma lista nueva de arranques del péndulo (no la de calibración, default_rng(7)).

Modelo: LTC propio (ecuaciones de ncps / 1803.08554) con uniones eléctricas dirigidas como en pybnn de los autores
(neuron.cpp: lhs += w_gj; rhs += w_gj * v_src). Signos fijos (erev = +1 exc, -1 inh; no se entrenan).
Sensores como los autores (twcenterpend.py): ángulo -> PLM(+)/AVM(-), posición del carro -> ALM(+)/PVD(-).
Motoras FWD(9) y REV(10) -> lectura lineal a la fuerza.

Uso:
  python gusano_f1.py correr --brazos barajado --desde 0 --hasta 40 --salida DIR   (una tanda de trabajos)
  python gusano_f1.py lista                                                       (imprime los trabajos)
"""
import argparse, json, os, sys, time
import numpy as np
import torch

torch.set_num_threads(1)
AQUI = os.path.dirname(os.path.abspath(__file__))
BNN = os.path.join(AQUI, 'tw_pure_lechner2018.bnn')

# ---------------- parámetros congelados (fijados antes de cada corrida) ----------------
N = 11
NOMBRES = ['PVD', 'PLM', 'AVA', 'AVD', 'PVC', 'AVB', 'AVM', 'ALM', 'DVA', 'FWD', 'REV']
SENS = [1, 6, 7, 0]          # canal 0: ángulo+ -> PLM, 1: ángulo- -> AVM, 2: x+ -> ALM, 3: x- -> PVD
MOT = [9, 10]
INTER = [2, 3, 4, 5, 8]
SEMILLAS = [101, 102, 103, 104, 105]        # pesos iniciales + orden de lotes, iguales para todos los cableados
K_BARAJADOS = 40
SEM_GRAFO = 5000                            # semillas de los barajados: 5000, 5001, ...
SEM_ARRANQUES = 20261208                    # arranques NUEVOS de examen (la calibración usó default_rng(7))
EPOCAS = int(os.environ.get('EPOCAS', 100))
DT, G, MC, MP, L = 0.02, 9.8, 1.0, 0.1, 0.5
ESC_TH, ESC_X = 0.1, 0.5
MAPEO = os.environ.get('MAPEO', 'bi')   # 'bi' (v1, autores) o 'cuatro' (v2: x, xd, th, thd uno a uno)
ESC4 = np.array([0.5, 0.5, 0.1, 0.5])


# ---------------- péndulo y experto (idéntico al paso 0) ----------------
def paso(s, f):
    x, xd, th, thd = s.T
    tot = MC + MP
    tmp = (f + MP * L * thd ** 2 * np.sin(th)) / tot
    tha = (G * np.sin(th) - np.cos(th) * tmp) / (L * (4 / 3 - MP * np.cos(th) ** 2 / tot))
    xa = tmp - MP * L * tha * np.cos(th) / tot
    return np.stack([x + DT * xd, xd + DT * xa, th + DT * thd, thd + DT * tha], 1)


def lqr():
    import scipy.linalg as la
    eps, A, B = 1e-5, np.zeros((4, 4)), np.zeros((4, 1))
    s0 = np.zeros((1, 4))
    for i in range(4):
        d = np.zeros((1, 4)); d[0, i] = eps
        A[:, i] = (paso(s0 + d, 0.0) - paso(s0 - d, 0.0))[0] / (2 * eps)
    B[:, 0] = (paso(s0, eps) - paso(s0, -eps))[0] / (2 * eps)
    Q, R = np.diag([1, 1, 10, 1]), np.array([[0.1]])
    P = la.solve_discrete_are(A, B, Q, R)
    return np.linalg.solve(R + B.T @ P @ B, B.T @ P @ A)[0]


K_LQR = lqr()
experto = lambda s: np.clip(-(s @ K_LQR), -10, 10)  # noqa: E731


def obs(s, ruido=0.0, rng=None):
    """v1 'bi': ángulo y posición partidos en + y - (AddBiSensoryNeuron de los autores).
    v2 'cuatro': canal 0 ángulo -> PLM, 1 vel. angular -> AVM, 2 posición -> ALM, 3 velocidad -> PVD (con signo)."""
    if MAPEO == 'cuatro':
        z = s[..., [2, 3, 0, 1]] / ESC4[[2, 3, 0, 1]]
        if ruido > 0:
            z = z + rng.normal(0, ruido, z.shape)
        return z
    th, x = s[..., 2] / ESC_TH, s[..., 0] / ESC_X
    if ruido > 0:
        th = th + rng.normal(0, ruido, th.shape); x = x + rng.normal(0, ruido, x.shape)
    return np.stack([np.maximum(th, 0), np.maximum(-th, 0), np.maximum(x, 0), np.maximum(-x, 0)], -1)


def datos(n, T, rng, ruido=1.5):
    s = rng.uniform([-0.5, -0.5, -0.2, -0.5], [0.5, 0.5, 0.2, 0.5], (n, 4))
    X, Y = np.zeros((n, T, 4)), np.zeros((n, T, 1))
    for t in range(T):
        a = experto(s)
        X[:, t], Y[:, t, 0] = obs(s), a
        s = paso(s, a + rng.normal(0, ruido, n))
    return torch.tensor(X, dtype=torch.float32), torch.tensor(Y / 10, dtype=torch.float32)


# ---------------- cableados ----------------
def leer_tw():
    quim, gj = [], []
    for linea in open(BNN):
        p = linea.split()
        if p and p[0] in ('ex', 'inh'):
            quim.append((int(p[1]), int(p[2]), 1 if p[0] == 'ex' else -1))
        elif p and p[0] == 'gj':
            gj.append((int(p[1]), int(p[2])))
    return quim, gj


def caminos_ok(quim, gj):
    """Cada sensor llega a alguna motora y cada motora es alcanzable desde algún sensor (aristas dirigidas)."""
    ady = {i: set() for i in range(N)}
    for a, b, _ in quim:
        ady[a].add(b)
    for a, b in gj:
        ady[a].add(b)
    def alcanza(o):
        vis, pila = {o}, [o]
        while pila:
            u = pila.pop()
            for v in ady[u]:
                if v not in vis:
                    vis.add(v); pila.append(v)
        return vis
    alc = {s: alcanza(s) for s in SENS}
    return all(any(m in alc[s] for m in MOT) for s in SENS) and all(any(m in alc[s] for s in SENS) for m in MOT)


def valido(quim, gj):
    pares = [(a, b) for a, b, _ in quim] + list(gj)
    if any(a == b for a, b in pares) or len(set(pares)) != len(pares):
        return False
    return caminos_ok(quim, gj)


def barajar(quim, gj, rng, n_int=400):
    """Intercambio de destinos entre dos aristas del MISMO tipo (exc, inh o eléctrica): conserva grados de entrada y
    salida por neurona y por tipo, el signo de cada salida y que nada entre a los sensores ni salga de las motoras."""
    q, g = [list(e) for e in quim], [list(e) for e in gj]
    for _ in range(n_int):
        if rng.random() < 0.9:
            i, j = rng.choice(len(q), 2, replace=False)
            if q[i][2] != q[j][2]:
                continue
            nq = [e[:] for e in q]
            nq[i][1], nq[j][1] = q[j][1], q[i][1]
            if valido([tuple(e) for e in nq], [tuple(e) for e in g]):
                q = nq
        else:
            i, j = 0, 1
            ng = [e[:] for e in g]
            ng[i][1], ng[j][1] = g[j][1], g[i][1]
            if valido([tuple(e) for e in q], [tuple(e) for e in ng]):
                g = ng
    return [tuple(e) for e in q], [tuple(e) for e in g]


def clave(quim, gj):
    return tuple(sorted(quim)), tuple(sorted(gj))


def barajados(K=K_BARAJADOS):
    tw_q, tw_g = leer_tw()
    vistos, lista, k = {clave(tw_q, tw_g)}, [], 0
    while len(lista) < K:
        q, g = barajar(tw_q, tw_g, np.random.default_rng(SEM_GRAFO + k)); k += 1
        c = clave(q, g)
        if c in vistos:
            continue
        vistos.add(c); lista.append((SEM_GRAFO + k - 1, q, g))
    return lista


def denso():
    tw_q, tw_g = leer_tw()
    rng = np.random.default_rng(1)
    q = [(a, b, int(rng.choice([-1, 1]))) for a in SENS + INTER for b in INTER + MOT if a != b]
    return q, tw_g


def tramposo():
    tw_q, tw_g = leer_tw()
    return [e for e in tw_q if e[1] not in MOT], tw_g


def cableado(brazo, idx):
    if brazo == 'tw':
        q, g = leer_tw(); return 'tw', q, g
    if brazo == 'denso':
        q, g = denso(); return 'denso', q, g
    if brazo == 'tramposo':
        q, g = tramposo(); return 'tramposo', q, g
    sem, q, g = barajados()[idx]
    return f'baraj_{sem}', q, g


# ---------------- LTC con uniones eléctricas ----------------
def u(shape, lo, hi):
    return torch.nn.Parameter(torch.rand(shape) * (hi - lo) + lo)


class LTCGJ(torch.nn.Module):
    def __init__(self, quim, gj, unfolds=6):
        super().__init__()
        self.unfolds = unfolds
        mq, er, mg = torch.zeros(N, N), torch.zeros(N, N), torch.zeros(N, N)
        for a, b, s in quim:
            mq[a, b], er[a, b] = 1, s
        for a, b in gj:
            mg[a, b] = 1
        self.register_buffer('mq', mq); self.register_buffer('erev', er); self.register_buffer('mg', mg)
        sm = torch.zeros(4, N)
        for k, s in enumerate(SENS):
            sm[k, s] = 1
        self.register_buffer('sm', sm)
        # mismo orden de creación para todos los cableados -> misma inicialización con la misma semilla
        self.gleak, self.vleak, self.cm = u(N, 0.001, 1), u(N, -0.2, 0.2), u(N, 0.4, 0.6)
        self.w, self.sigma, self.mu = u((N, N), 0.001, 1), u((N, N), 3, 8), u((N, N), 0.3, 0.8)
        self.g = u((N, N), 0.001, 1)
        self.sw, self.ssig, self.smu = u((4, N), 0.001, 1), u((4, N), 3, 8), u((4, N), 0.3, 0.8)
        self.lec = torch.nn.Linear(2, 1)
        self.cortadas = []

    def forward(self, x, v=None):
        B, T, _ = x.shape
        sp = torch.nn.functional.softplus
        if v is None:
            v = torch.zeros(B, N)
        mq = self.mq.clone(); mg = self.mg.clone()
        for c in self.cortadas:            # neurona cortada: no manda ni recibe nada
            mq[c, :] = 0; mq[:, c] = 0; mg[c, :] = 0; mg[:, c] = 0
        W, Gm = sp(self.w) * mq, sp(self.g) * mg
        SW = sp(self.sw) * self.sm
        cm_t = sp(self.cm) * self.unfolds
        gl = sp(self.gleak)
        ys = []
        for t in range(T):
            xs = x[:, t, :, None]                                        # B,4,1
            sa = SW * torch.sigmoid(self.ssig * (xs - self.smu))          # B,4,N
            num_s, den_s = sa.sum(1), sa.sum(1)                           # erev sensorial = +1
            for _ in range(self.unfolds):
                act = W * torch.sigmoid(self.sigma * (v[:, :, None] - self.mu))   # B,N(pre),N(post)
                num = (act * self.erev).sum(1) + num_s + (Gm * v[:, :, None]).sum(1)
                den = act.sum(1) + den_s + Gm.sum(0)
                v = (cm_t * v + gl * self.vleak + num) / (cm_t + gl + den + 1e-8)
            ys.append(v[:, MOT])
        y = torch.stack(ys, 1)
        return self.lec(y), v


def entrenar(red, X, Y, sem, epocas=EPOCAS, lr=0.02):
    opt = torch.optim.Adam(red.parameters(), lr=lr)
    gen = torch.Generator().manual_seed(sem)
    n = len(X)
    for _ in range(epocas):
        perm = torch.randperm(n, generator=gen)
        for b in range(0, n, 64):
            i = perm[b:b + 64]
            opt.zero_grad(); loss = torch.mean((red(X[i])[0] - Y[i]) ** 2); loss.backward(); opt.step()


@torch.no_grad()
def lazo_cerrado(red, sem_arr=SEM_ARRANQUES, n=100, T=500, ruido=0.0):
    rng = np.random.default_rng(sem_arr)
    s = rng.uniform([-0.5, -0.5, -0.2, -0.5], [0.5, 0.5, 0.2, 0.5], (n, 4))
    rng_r = np.random.default_rng(sem_arr + 1)
    vivo, v, pasos = np.ones(n, bool), None, np.zeros(n)
    for _ in range(T):
        a, v = red(torch.tensor(obs(s, ruido, rng_r)[:, None, :], dtype=torch.float32), v)
        s = paso(s, np.clip(a[:, 0, 0].numpy() * 10, -10, 10))
        vivo &= (np.abs(s[:, 2]) < 0.21) & (np.abs(s[:, 0]) < 2.4)
        pasos += vivo
    return float(pasos.mean() / T)


def un_trabajo(brazo, idx, sem, X, Y, Xv, Yv):
    nombre, q, g = cableado(brazo, idx)
    torch.manual_seed(sem)
    red = LTCGJ(q, g)
    t0 = time.time()
    entrenar(red, X, Y, sem)
    with torch.no_grad():
        mse_v = float(torch.mean((red(Xv)[0] - Yv) ** 2))
    fila = {'brazo': brazo, 'grafo': nombre, 'semilla': sem, 'mse_valida': mse_v,
            'lazo': lazo_cerrado(red), 'lazo_ruido': lazo_cerrado(red, ruido=0.3)}
    cortes = []
    for c in INTER:                       # robustez: cortar cada interneurona, sin reentrenar
        red.cortadas = [c]; cortes.append(lazo_cerrado(red))
    red.cortadas = []
    fila['lazo_cortes_media'] = float(np.mean(cortes))
    fila['segundos'] = time.time() - t0
    return fila


def trabajos(brazos):
    out = []
    for b in brazos:
        n = K_BARAJADOS if b == 'barajado' else 1
        for idx in range(n):
            for sem in SEMILLAS:
                out.append((b, idx, sem))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('modo', choices=['correr', 'lista', 'grafos'])
    ap.add_argument('--brazos', default='barajado,denso,tramposo')
    ap.add_argument('--parte', type=int, default=0)
    ap.add_argument('--partes', type=int, default=1)
    ap.add_argument('--salida', default='res_f1')
    a = ap.parse_args()
    lista = trabajos(a.brazos.split(','))
    if a.modo == 'lista':
        print(len(lista)); return
    if a.modo == 'grafos':
        os.makedirs(a.salida, exist_ok=True)
        tw_q, tw_g = leer_tw()
        info = {'tw': {'quim': tw_q, 'gj': tw_g, 'caminos_ok': caminos_ok(tw_q, tw_g)},
                'barajados': [{'semilla': s, 'quim': q, 'gj': g} for s, q, g in barajados()]}
        json.dump(info, open(os.path.join(a.salida, 'grafos.json'), 'w'))
        print('TW caminos ok:', caminos_ok(tw_q, tw_g), '| barajados:', len(info['barajados'])); return
    mia = lista[a.parte::a.partes]
    os.makedirs(a.salida, exist_ok=True)
    X, Y = datos(256, 60, np.random.default_rng(1234))
    Xv, Yv = datos(128, 60, np.random.default_rng(99))
    arch = os.path.join(a.salida, f'filas_{a.brazos.replace(",", "-")}_{a.parte}.jsonl')
    with open(arch, 'a') as f:
        for b, idx, sem in mia:
            fila = un_trabajo(b, idx, sem, X, Y, Xv, Yv)
            f.write(json.dumps(fila) + '\n'); f.flush()
            print(fila, flush=True)


if __name__ == '__main__':
    main()
