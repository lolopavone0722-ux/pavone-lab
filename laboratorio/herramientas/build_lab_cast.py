#!/usr/bin/env python3
"""Personajes reales de Fichazo HQ.  Uso: python3 -I build_cast.py <id> <carpeta_salida>
Cuerpo base y formas de MakeHuman (CC0), esqueleto y pesos del rig game_engine de MPFB2.
Ropa, zapatos, pelo, barba y accesorios se generan acá sobre el cuerpo. Sale un GLB compacto + la textura del iris."""
import numpy as np, json, struct, sys, math, io
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags
MH = '/tmp/mh/mhm/makehuman/data'; RIGD = '/tmp/mh/mpfb/src/mpfb/data/rigs/standard'

CAST = dict(
    varela=dict(sex='female', height=1.66, seed=101, old=.35, body=[('averagemuscle-minweight', .15, 0)], face=[('head/head-oval', .35), ('head/head-age-incr', .3)],
                skin=0xc99a7e, lip=0x9e4c55, lipk=.8, blush=.2, eye=dict(h=95, s=.4, v=1.3), brow=0x6b6258, browthin=.8,
                hair=dict(style='bob', col=0x9a948c, vol=.012, n=260, length=.15, hairline=.072), glasses=0x2b2b33, earrings=0xc9c9cf,
                layers=[dict(kind='turtleneck', col=0x22414f), dict(kind='labcoat', col=0xf3f4f1, lapel=0xe9ebe7, pocket=0xeceeea, badge=0x0072B2, pen=0x1d1d22)],
                pants=dict(col=0x2a2d36), shoes=dict(col=0x2a2224, sole=0x121014)),
    rios=dict(sex='male', height=1.80, seed=113, body=[('averagemuscle-averageweight', .25, .5)], face=[('head/head-square', .3), ('chin/chin-width-incr', .25)],
              skin=0xb98563, lip=0x93564c, lipk=.6, eye=dict(h=30, s=.55, v=1.15), brow=0x2b1d14,
              hair=dict(style='short', col=0x2b1d14, vol=.004, n=120, low=260, hairline=.064), beard=0x2e2017, goggles=True,
              layers=[dict(kind='shirt', col=0x3b5f8a, sleeve=.9, notch=True, buttons=0x223a55), dict(kind='labcoat', col=0xf2f3f0, lapel=0xe8eae6, pocket=0xeceeea, pen=0xCC79A7)],
              pants=dict(col=0x2f2f38, belt=0x16120f, buckle=0xa8acb4), shoes=dict(col=0x332419, sole=0x100c09)),
    quiroga=dict(sex='female', height=1.68, seed=127, body=[('averagemuscle-minweight', .2, 0)], face=[('head/head-oval', .4), ('nose/nose-point-up', .2)],
                 skin=0xa86f4f, lip=0x8e3b45, lipk=.9, blush=.35, eye=dict(h=28, s=.6, v=1.0), brow=0x1b120e, browthin=.75,
                 hair=dict(style='long', col=0x1c120d, vol=.012, n=320, length=.36, hairline=.074), earrings=0xF0E442,
                 layers=[dict(kind='shirt', col=0xF0E442, sleeve=.9, vneck=True), dict(kind='labcoat', col=0xf3f4f1, lapel=0xe9ebe7, pocket=0xeceeea, badge=0xF0E442, pen=0x0072B2)],
                 pants=dict(col=0x1f2230), shoes=dict(col=0x1d1a22, sole=0x0e0c10)),
    sosa=dict(sex='male', height=1.77, seed=131, body=[('averagemuscle-minweight', .25, 0)], face=[('head/head-oval', .3)],
              skin=0xd0a184, lip=0x9a5a50, lipk=.7, stubble=.25, eye=dict(h=200, s=.35, v=1.3), brow=0x3a2718,
              hair=dict(style='curly', col=0x3a2718, vol=.018, n=260, low=160, hairline=.07), glasses=0x15161c, watch=0x0e0e11,
              layers=[dict(kind='shirt', col=0x26303d, sleeve=.9, notch=True, buttons=0x151a22), dict(kind='labcoat', col=0xf2f3f0, lapel=0xe8eae6, pocket=0xeceeea, badge=0x009E73, pen=0x009E73)],
              pants=dict(col=0x3b3f4a, belt=0x17130f, buckle=0xb9bcc4), shoes=dict(col=0xeeeeee, sole=0xb8b8b8)),
    brandt=dict(sex='female', height=1.64, seed=149, old=.6, body=[('averagemuscle-minweight', .2, 0)], face=[('head/head-age-incr', .55), ('head/head-diamond', .3), ('chin/chin-width-incr', .1)],
                skin=0xd7b29b, lip=0x8f4a50, lipk=.7, eye=dict(h=200, s=.35, v=1.4), brow=0xb9b8bc, browthin=.7,
                hair=dict(style='swept', col=0xd9d9dc, vol=.01, n=280, low=300, hairline=.066, temple=.03, templew=.04), glasses=0xD55E00,
                layers=[dict(kind='turtleneck', col=0x1c1c24), dict(kind='labcoat', col=0xf3f4f1, lapel=0xe9ebe7, pocket=0xeceeea, badge=0xD55E00, pen=0x1d1d22)],
                pants=dict(col=0x2b2b33), shoes=dict(col=0x1d1a1a, sole=0x0d0c0c)),
)
cid, outdir = sys.argv[1], sys.argv[2]; C = CAST[cid]; rng = np.random.default_rng(C['seed']); SX = C['sex']; HS = C['height'] / 1.79
unit = lambda v: v / (np.linalg.norm(v) + 1e-12)

def lin(hexc):
    c = np.array([(hexc >> 16) & 255, (hexc >> 8) & 255, hexc & 255]) / 255.0
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def load_obj(p):
    Vv, VT, F, FT, G, g = [], [], [], [], [], None
    for l in open(p):
        if l.startswith('v '): Vv.append([float(a) for a in l.split()[1:4]])
        elif l.startswith('vt '): VT.append([float(a) for a in l.split()[1:3]])
        elif l.startswith('g '): g = l.split()[1]
        elif l.startswith('f '):
            ps = [a.split('/') for a in l.split()[1:]]
            F.append([int(a[0]) - 1 for a in ps]); FT.append([int(a[1]) - 1 if len(a) > 1 and a[1] else -1 for a in ps]); G.append(g)
    return np.array(Vv), np.array(VT), F, FT, G

def target(name):
    idx, d = [], []
    for l in open(f'{MH}/targets/{name}.target'):
        if l[0] == '#' or not l.strip(): continue
        a = l.split(); idx.append(int(a[0])); d.append([float(a[1]), float(a[2]), float(a[3])])
    return np.array(idx, dtype=np.int64), np.array(d, dtype=np.float64).reshape(-1, 3)

def tris_of(faces):
    o = []
    for f in faces:
        for k in range(1, len(f) - 1): o.append([f[0], f[k], f[k + 1]])
    return np.array(o, dtype=np.int64).reshape(-1, 3)

def vnormals(P, T):
    n = np.zeros_like(P); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], fn)
    l = np.linalg.norm(n, axis=1, keepdims=True); l[l < 1e-12] = 1
    return n / l

# ------------------------------------------------------------------ forma
V, VT, F, FT, G = load_obj(f'{MH}/3dobjs/base.obj'); NV = len(V)
def shape(name, w):
    i, d = target(name); V[i] += w * d
old = C.get('old', 0)
shape(f'macrodetails/caucasian-{SX}-young', 1 - old)
if old: shape(f'macrodetails/caucasian-{SX}-old', old)
wj = json.load(open(f'{RIGD}/weights.game_engine.json'))['weights']; headw = np.zeros(NV)
for b_ in ('head', 'neck_01'):
    a_ = np.array(wj[b_]); headw[a_[:, 0].astype(int)] += a_[:, 1]
headw = np.clip(headw, 0, 1)
for tn, w_, hk in C.get('body', []):
    i_, d_ = target(f'macrodetails/universal-{SX}-young-{tn}'); V[i_] += w_ * d_ * (1 - (1 - hk) * headw[i_])[:, None]
for tn, w_ in C.get('face', []): shape(tn, w_)
morphs = {}
for mname, files in dict(mouthOpen=['mouth-open'], blink=['eye-left-closure', 'eye-right-closure'], smile=['mouth-corner-puller']).items():
    d = np.zeros_like(V)
    for fn_ in files:
        i, dd = target('expression/units/caucasian/' + fn_); d[i] += dd
    morphs[mname] = d
purse_i, purse_d = target('expression/units/caucasian/mouth-pursing')
MN = sorted(morphs)

grp_faces = {}
for f, g in zip(F, G): grp_faces.setdefault(g, []).append(f)
grp_verts = {g: sorted({v for f in fs for v in f}) for g, fs in grp_faces.items()}
ground = V[grp_verts['joint-ground']].mean(0)[1]; body_v = np.array(grp_verts['body'])
S = C['height'] / (V[body_v][:, 1].max() - ground); V = (V - np.array([0, ground, 0])) * S
for k in morphs: morphs[k] *= S
J = {g[6:]: V[vs].mean(0) for g, vs in grp_verts.items() if g.startswith('joint-')}

# ------------------------------------------------------------------ esqueleto y pesos
rig = json.load(open(f'{RIGD}/rig.game_engine.json'))
def jpos(e):
    if e['strategy'] == 'CUBE': return J[e['cube_name'][6:]]
    if e['strategy'] == 'MEAN': return V[e['vertex_indices']].mean(0)
    raise SystemExit('estrategia ' + e['strategy'])
bones, order = {}, []
def addb(b):
    if b in bones: return
    p = rig[b]['parent']
    if p: addb(p)
    bones[b] = dict(parent=p or None, head=jpos(rig[b]['head']), tail=jpos(rig[b]['tail'])); order.append(b)
for b in rig: addb(b)
for s_ in 'lr':
    bones['eye_' + s_] = dict(parent='head', head=J[s_ + '-eye'].copy(), tail=J[s_ + '-eye'] + np.array([0, 0, .02])); order.append('eye_' + s_)
BI = {b: i for i, b in enumerate(order)}; NB = len(order)
W = np.zeros((NV, NB), dtype=np.float32)
for b, lst in wj.items():
    if lst and b in BI:
        a = np.array(lst); W[a[:, 0].astype(int), BI[b]] += a[:, 1]
W[W.sum(1) < 1e-6, BI['head']] = 1.0
def wsum(names): return W[:, [BI[n] for n in names if n in BI]].sum(1) / np.maximum(W.sum(1), 1e-9)
fing = [b for b in order if b[:5] in ('index', 'middl', 'pinky', 'ring_', 'thumb')]
wArm = {s: wsum([f'upperarm_{s}', f'lowerarm_{s}', f'hand_{s}'] + [b for b in fing if b.endswith('_' + s)]) for s in 'lr'}
wLeg = wsum(['thigh_l', 'thigh_r', 'calf_l', 'calf_r']); wFoot = wsum(['foot_l', 'foot_r', 'ball_l', 'ball_r'])
wTorso = wsum(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r']); wHead = wsum(['head']); wNeck = wsum(['neck_01']); wfing = wsum(fing)
hW = np.zeros(NB, np.float32); hW[BI['head']] = 1

body_faces = grp_faces['body']; BT = tris_of(body_faces)
isbody = np.zeros(NV, bool); isbody[body_v] = True
adj = [set() for _ in range(NV)]; rows, cols = [], []
for f in body_faces:
    for a in range(len(f)):
        i, j = f[a], f[(a + 1) % len(f)]; adj[i].add(j); adj[j].add(i); rows += [i, j]; cols += [j, i]
Am = coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(NV, NV)).tocsr(); deg = np.asarray(Am.sum(1)).ravel(); deg[deg == 0] = 1; Aavg = diags(1 / deg) @ Am
for sx in (-1, 1):
    reg = isbody & (V[:, 0] * sx > .04 * HS) & (V[:, 0] * sx < .15 * HS) & (V[:, 1] > J['neck'][1] - .30 * HS) & (V[:, 1] < J['neck'][1] - .13 * HS) & (V[:, 2] > J['pelvis'][2]) & (wTorso > .5)
    kk = int(np.argmax(np.where(reg, V[:, 2], -9))); d2 = ((V - V[kk]) ** 2).sum(1)
    for rad_, its in (((.062, 14), (.03, 30)) if SX == 'female' else ((.034, 30),)):
        selv = isbody & (d2 < (rad_ * HS) ** 2)
        for _ in range(its): V[selv] = (V + .6 * (Aavg @ V - V))[selv]
Nb = vnormals(V, BT)
_hs = {}
def hsm(it):  # cuánto se separa la piel de su versión alisada (>0 = hueco)
    if it not in _hs:
        Sm = V.copy()
        for _ in range(it): Sm[body_v] = (Sm + .5 * (Aavg @ Sm - Sm))[body_v]
        _hs[it] = np.einsum('ij,ij->i', Sm - V, Nb)
    return _hs[it]

# ------------------------------------------------------------------ medidas
X, Y, Z = V[:, 0], V[:, 1], V[:, 2]
AND = lambda *a: np.minimum.reduce(np.broadcast_arrays(*a)); OR = lambda *a: np.maximum.reduce(np.broadcast_arrays(*a))
side = {'l': 1 if J['l-shoulder'][0] > 0 else -1}; side['r'] = -side['l']
tarm = np.zeros(NV)
for s_ in 'lr':
    A_, B_ = J[f'{s_}-shoulder'], J[f'{s_}-hand']; d = B_ - A_
    tarm = np.where(wArm[s_] > .5, ((V - A_) @ d) / (d @ d), tarm)
armw = np.maximum(wArm['l'], wArm['r']); armdom = armw > .5
waist = J['pelvis'][1] + .085 * HS; neckC = J['neck']; ankle = min(J['l-ankle'][1], J['r-ankle'][1]); kneeY = (J['l-knee'][1] + J['r-knee'][1]) / 2; zmid = J['pelvis'][2]
collar0 = (Y - (neckC[1] - .012)) + .5 * (Z - neckC[2])
def notch(w, depth): return np.where(Z > neckC[2], np.abs(X) - w * np.clip(1 - (neckC[1] - .03 - Y) / depth, 0, 1), 1.0)
eL = J['l-eye']; ex, ey, ez = abs(eL[0]), eL[1], eL[2]
hd = isbody & (wHead + wNeck > .5); hdo = isbody & (wHead > .5)
pm = np.zeros(NV); pm[purse_i] = np.linalg.norm(purse_d, axis=1); pm /= pm.max()
lipsel = np.where((pm > .55) & isbody)[0]; mouth = V[lipsel].mean(0); mouth[2] = V[lipsel][:, 2].max()
skullx = np.percentile(np.abs(X[hd & (Y > ey + .05)]), 99)
earv = hd & (np.abs(X) > skullx * .985) & (Y < ey + .06) & (Y > ey - .08); ear_z = Z[earv].mean(); ear_top = Y[earv].max()
e2 = hdo & (np.abs(X) > skullx + .004) & (Y < ey + .045) & (Y > ey - .07)
if e2.sum() < 6: e2 = earv
ear2 = dict(z=Z[e2].mean(), top=Y[e2].max(), bot=Y[e2].min(), x=np.abs(X[e2]).max())
chin_y = Y[hdo & (np.abs(X) < .02) & (Z > mouth[2] - .035)].min()
head_front = np.where(hdo & (Z > ez - .03))[0]
def surf(x, y):
    d = (X[head_front] - x) ** 2 + (Y[head_front] - y) ** 2; k = np.argsort(d)[:4]; w = 1 / (d[k] + 1e-7)
    return (Z[head_front[k]] * w).sum() / w.sum()
def mdelta(p):  # cómo se mueve con los gestos el punto de la cara más cercano
    k = head_front[np.argmin(((V[head_front] - p) ** 2).sum(1))]
    return {m: morphs[m][k] for m in MN}

# ------------------------------------------------------------------ piezas
parts = []
def part(P, T, col, Wt, mat, morph=None, uv=None):
    P = np.asarray(P, np.float32); T = np.asarray(T, np.int64).reshape(-1, 3)
    if not len(T): return
    col = np.broadcast_to(np.asarray(col, np.float32), (len(P), 3)).copy()
    parts.append(dict(P=P, T=T, C=col, W=np.asarray(Wt, np.float32), mat=mat, morph=morph, uv=uv))

class Bag:  # junta muchas piezas chicas (mechones, aros, botones) en una
    def __init__(s): s.P, s.T, s.C, s.W, s.M, s.n = [], [], [], [], [], 0
    def add(s, P, T, col, Wt=None, md=None):
        P = np.asarray(P, float); s.T += [[a + s.n, b + s.n, c + s.n] for a, b, c in T]; s.n += len(P); s.P.append(P)
        s.C.append(np.broadcast_to(np.asarray(col, float), (len(P), 3)).copy()); s.W.append(np.tile(hW, (len(P), 1)) if Wt is None else (np.tile(Wt, (len(P), 1)) if np.ndim(Wt) == 1 else Wt)); s.M.append(md)
    def flush(s, mat):
        if not s.P: return
        morph = None
        if any(m is not None for m in s.M): morph = {k: np.vstack([np.tile(m[k], (len(p), 1)) if m is not None else np.zeros((len(p), 3)) for m, p in zip(s.M, s.P)]) for k in MN}
        part(np.vstack(s.P), s.T, np.vstack(s.C), np.vstack(s.W), mat, morph=morph)

def tube(pts, rad, sides=5, tip=True):
    pts = np.asarray(pts, float); n = len(pts); P, T = [], []
    for i in range(n):
        t = unit(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]); a = np.cross(t, [0, 1., 0])
        if np.linalg.norm(a) < 1e-3: a = np.cross(t, [1., 0, 0])
        a = unit(a); b = np.cross(t, a); r = rad[i] if hasattr(rad, '__len__') else rad
        for k in range(sides): an = k / sides * 2 * np.pi; P.append(pts[i] + (a * math.cos(an) + b * math.sin(an)) * r)
    for i in range(n - 1):
        for k in range(sides):
            p0, p1, p2, p3 = i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k
            T += [[p0, p2, p1], [p0, p3, p2]]
    if tip:
        P.append(pts[-1] + (pts[-1] - pts[-2]) * .5); q = len(P) - 1
        for k in range(sides): T.append([(n - 1) * sides + k, q, (n - 1) * sides + (k + 1) % sides])
    return np.array(P), T
def disc(c, nrm, r, seg=16):
    nrm = unit(np.asarray(nrm, float)); a = unit(np.cross(nrm, [0, 1., 0]) if abs(nrm[1]) < .95 else np.cross(nrm, [1., 0, 0])); b = np.cross(nrm, a)
    P = [np.asarray(c, float)] + [c + (a * math.cos(t) + b * math.sin(t)) * r for t in np.linspace(0, 2 * np.pi, seg, endpoint=False)]
    return np.array(P), [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]

def clip_mesh(T, fl):  # recorta una malla justo donde el campo fl cruza cero (bordes limpios)
    n0 = len(fl); ia = list(range(n0)); ib = list(ia); tt = [0.0] * n0; cache = {}; out = []
    def cut(a, b):
        k = (a, b)
        if k not in cache: cache[k] = len(ia); ia.append(a); ib.append(b); tt.append(fl[a] / (fl[a] - fl[b]))
        return cache[k]
    for tri in T:
        ins = fl[tri] > 0; n = int(ins.sum())
        if n == 3: out.append(list(tri))
        elif n == 1:
            k = int(np.argmax(ins)); a, b, c = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]; out.append([a, cut(a, b), cut(a, c)])
        elif n == 2:
            k = int(np.argmin(ins)); a, b, c = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]; pb, pc = cut(b, a), cut(c, a); out += [[b, c, pc], [b, pc, pb]]
    ia, ib, tt = np.array(ia), np.array(ib), np.array(tt)
    out = np.array(out, dtype=np.int64).reshape(-1, 3); keep = np.unique(out); r2 = -np.ones(len(ia), int); r2[keep] = np.arange(len(keep))
    return (lambda Q: ((Q[ia].T * (1 - tt) + Q[ib].T * tt).T)[keep]), r2[out]

layer = np.zeros(NV); covered = np.zeros(NV, bool)
def inner(mask):
    m = mask.copy()
    for v in np.where(mask)[0]:
        if any(not mask[u] for u in adj[v]): m[v] = False
    return m
def garment(field, d_base, d_min, extra=None, it=6, floor=.0025, over=None, hide=False):
    """Copia la piel donde field > 0 y la separa del cuerpo; 'over' la deja por fuera de lo ya puesto."""
    global covered
    mask = field > 0; fs = [f for f in body_faces if any(mask[v] for v in f)]
    if not fs: return np.zeros((0, 3)), np.zeros((0, 3), int), (lambda Q: Q[:0])
    used = np.array(sorted({v for f in fs for v in f})); rm = -np.ones(NV, int); rm[used] = np.arange(len(used))
    disp = np.maximum(d_min, hsm(it)[used] + d_base) + (extra[used] if extra is not None else 0)
    if over is not None: disp = np.maximum(disp, layer[used] + over)
    disp = np.maximum(disp, floor); ins = field[used] > 0; layer[used[ins]] = np.maximum(layer[used[ins]], disp[ins])
    if hide: covered |= inner(mask)
    PO = V[used] + Nb[used] * disp[:, None]; mixf, T = clip_mesh(rm[tris_of(fs)], field[used])
    return mixf(PO), T, (lambda Q: mixf(Q[used]))
def shaded(col, P, T): return np.tile(col, (len(P), 1)) * (.88 + .12 * np.clip(vnormals(P, T)[:, 1] * .5 + .8, 0, 1))[:, None]
def sleeve_wr(amp=.0028): return amp * np.sin(tarm * 2 * np.pi / .075) * np.exp(-((tarm - .47) / .08) ** 2) * armdom

# ------------------------------------------------------------------ prenda de abajo: camisa / remera / polera
L0 = C['layers'][0]; outer = C['layers'][1:]; thin = bool(outer); sl = L0.get('sleeve', .93); k0 = L0['kind']
f0 = AND(np.where(armdom, (sl - tarm) * .37, 1.0), np.where(armdom, 1.0, AND(wTorso + wNeck - .5, Y - (waist + .002))))
if k0 == 'turtleneck': f0 = AND(f0, (neckC[1] + .05 * HS - Y) - .1 * (Z - neckC[2]), .62 - wHead)
else:
    f0 = AND(f0, -collar0, .3 - wHead)
    if L0.get('vneck'): f0 = AND(f0, notch(.05, .16))
    elif L0.get('notch'): f0 = AND(f0, notch(.03, .09))
xs = np.where(armdom & (tarm > sl - .085) & (sl < .8), .0055, 0.0) - .0065 * np.clip(1 - (Y - (waist + .002)) / .03, 0, 1) * (~armdom) + sleeve_wr()
if k0 == 'shirt': xs = xs + np.where((collar0 > -.03) & ~armdom, .004, 0.0)
if k0 == 'turtleneck': xs = xs + np.where(Y > neckC[1] - .012, .0045, 0.0)
P, T, g = garment(f0, .006 if thin else .009, .004 if thin else .005, xs, 9, hide=True); Ws = g(W); Ns = vnormals(P, T)
part(P, T, shaded(lin(L0['col']), P, T), Ws, 'cloth')
if L0.get('buttons') is not None:
    bag = Bag(); front = np.where((np.abs(P[:, 0]) < .02) & (Ns[:, 2] > .6))[0]
    for y in np.arange(neckC[1] - .135, waist + .03, -.075):
        k = front[np.argmin(np.abs(P[front, 1] - y) + np.abs(P[front, 0]) * 2)]; c0 = P[k] + Ns[k] * .002; c0[0] = 0
        dp, dt = disc(c0 + [0, 0, .0022], [0, 0, 1.], .0055, 8); bag.add(dp, dt, lin(L0['buttons']), Wt=Ws[k])
    bag.flush('cloth')

# ------------------------------------------------------------------ pantalón
PZ = C['pants']
F_pants = AND(.5 - armw, OR(wLeg - .5, AND(wTorso - .5, waist + .014 - Y), AND(wLeg + wTorso - .5, waist - Y)), Y - (ankle + .035), .5 - wFoot)
xs = np.where(Y < ankle + .07, .003, 0.0) + .013 * np.clip((kneeY + .14 - Y) / .36, 0, 1) + .0032 * np.sin((Y - ankle) * 2 * np.pi / .055) * np.clip(1 - (Y - (ankle + .03)) / .17, 0, 1) * (wLeg > .5)
if 'belt' in PZ: xs = xs + np.where(Y > waist - .032, .0045, 0.0)
P, T, g = garment(F_pants, .010, .006, xs, 14, over=.003, hide=True); Wp = g(W); pc = shaded(lin(PZ['col']), P, T)
if 'belt' in PZ: pc[P[:, 1] > waist - .03] = lin(PZ['belt'])
part(P, T, pc, Wp, 'cloth')
if 'buckle' in PZ:
    kb = int(np.argmax(np.where((P[:, 1] > waist - .03) & (np.abs(P[:, 0]) < .02), P[:, 2], -9))); c0 = P[kb].copy(); c0[0] = 0; c0[1] = waist - .008
    part(np.array([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]]) * [.02, .014, 0] + c0 + [0, 0, .004], [[0, 1, 2], [0, 2, 3]], lin(PZ['buckle']), np.tile(Wp[kb], (4, 1)), 'metal')

# ------------------------------------------------------------------ zapatos: el pie alisado + puntera lisa que dobla con los dedos
SH = C['shoes']; boot = SH.get('boot', 0) * HS
F_shoe = OR(wFoot - .5, AND(wLeg + wFoot - .5, ankle + .055 + boot - Y))
P, T, g = garment(F_shoe, .007, .005, None, 8, hide=True); Wsh = g(W); bag = Bag()
for s_ in 'lr':
    sel = np.where(P[:, 0] * side[s_] > 0)[0]; Q = P[sel].copy()
    zb = bones[f'ball_{s_}']['head'][2]; ztip = Q[:, 2].max() + .004; near = np.abs(Q[:, 2] - zb) < .012
    cx = Q[near][:, 0].mean(); a0 = (Q[near][:, 0].max() - Q[near][:, 0].min()) / 2 + .003; b0 = np.percentile(Q[near][:, 1], 92) + .004
    u = np.clip((Q[:, 2] - zb) / (ztip - zb), 0, 1); a = a0 * np.sqrt(np.maximum(.04, 1 - u ** 2.4)); b = b0 * (1 - .4 * u ** 2)
    xn = cx + np.clip(Q[:, 0] - cx, -a, a); dome = b * np.maximum(0, 1 - ((xn - cx) / a) ** 2) ** .35
    yn = np.where(Q[:, 1] > .012, np.maximum(dome, .006), Q[:, 1]); t = np.clip((Q[:, 2] - (zb - .02)) / .03, 0, 1)
    Q[:, 0] = Q[:, 0] * (1 - t) + xn * t; Q[:, 1] = Q[:, 1] * (1 - t) + yn * t; P[sel] = Q
    m_, n_ = 14, 10; cap, capT = [], []; ac, bc, Lc, c0 = a0 + .004, b0 + .003, ztip - zb + .03, np.array([cx, .002, zb - .008])
    for i in range(n_ + 1):
        ps = -.9 + (math.pi / 2 + .9) * i / n_; zz = (Lc if ps > 0 else .04) * math.sin(ps); r = max(math.cos(ps), 0) ** .6
        for jx in range(m_ + 1): ph = math.pi * jx / m_; cap.append(c0 + [ac * r * math.cos(ph), bc * r * math.sin(ph) ** .8, zz])
    for i in range(n_):
        for jx in range(m_): v0 = i * (m_ + 1) + jx; capT += [[v0, v0 + 1, v0 + m_ + 1], [v0 + 1, v0 + m_ + 2, v0 + m_ + 1]]
    cap = np.array(cap); wb = np.clip((cap[:, 2] - (zb - .015)) / .03, 0, 1); Wc = np.zeros((len(cap), NB), np.float32); Wc[:, BI[f'foot_{s_}']] = 1 - wb; Wc[:, BI[f'ball_{s_}']] = wb
    cc = np.tile(lin(SH['col']), (len(cap), 1)); cc[cap[:, 1] < .014] = lin(SH['sole']); bag.add(cap, capT, cc, Wt=Wc)
P[:, 1] = np.maximum(P[:, 1], .002); shc = np.tile(lin(SH['col']), (len(P), 1)); shc[P[:, 1] < .016] = lin(SH['sole'])
part(P, T, shc, Wsh, 'leather'); bag.flush('leather')
if 'watch' in C:
    P, T, g = garment(AND(wArm['l'] - .5, (tarm - .915) * .37, (.965 - tarm) * .37, .2 - wfing), .004, .0035, None, 2)
    part(P, T, lin(C['watch']), g(W), 'leather')

# ------------------------------------------------------------------ prendas de arriba: saco, cárdigan, chaleco, delantal
for Lo in outer:
    ko = Lo['kind']; colr = lin(Lo['col'])
    if ko in ('blazer', 'cardigan', 'vest'):
        slo = None if ko == 'vest' else .9; hem = waist - dict(blazer=.13, cardigan=.16, vest=.09)[ko] * HS
        ybtn = waist + .07 * HS; top = neckC[1] - .02; g0, lap, cut_ = dict(blazer=(.004, .085, .03), cardigan=(.035, .045, .012), vest=(.03, .04, 0.))[ko]
        up = np.clip((Y - ybtn) / (top - ybtn), 0, 1); dn = np.clip((ybtn - Y) / (ybtn - hem), 0, 1)
        fo = np.where(Z > zmid, np.abs(X) - (g0 + lap * up ** 1.2 + cut_ * dn), 1.0)
        fl = AND(np.where(armdom, ((slo - tarm) if slo else (.045 - tarm)) * .37, 1.0), np.where(armdom, 1.0, AND(wTorso + wNeck + wLeg - .5, Y - hem)), -(collar0 + (0 if ko == 'vest' else .012)), .3 - wHead, fo)
        shj = J['l-shoulder']; pad = .006 * np.exp(-(((np.abs(X) - abs(shj[0])) ** 2 + (Y - shj[1]) ** 2 + (Z - shj[2]) ** 2) / .07 ** 2)) if ko == 'blazer' else 0
        xs = pad + sleeve_wr(.002) + np.where(armdom & (tarm > .86), .002, 0.0)
        P, T, g = garment(fl, dict(blazer=.012, cardigan=.011, vest=.011)[ko], .006, xs, dict(blazer=16, cardigan=11, vest=12)[ko], over=.006)
        Wt = g(W); cc = shaded(colr, P, T); Ns = vnormals(P, T)
        if 'lapel' in Lo: cc[(g(fo) < .03 * (.35 + g(up))) & (P[:, 2] > zmid)] = lin(Lo['lapel'])
        part(P, T, cc, Wt, 'cloth'); bag = Bag(); frontv = np.where((P[:, 2] > zmid) & (Ns[:, 2] > .5))[0]
        def onsurf(x, y):
            k = frontv[np.argmin((P[frontv, 0] - x) ** 2 + (P[frontv, 1] - y) ** 2)]; return k
        if 'button' in Lo:
            for y in ([ybtn] if ko == 'blazer' else list(np.arange(ybtn + .09, hem + .03, -.07))):
                k = onsurf(g0 + .012, y); dp, dt = disc(P[k] + Ns[k] * .003, Ns[k], .0075, 10); bag.add(dp, dt, lin(Lo['button']), Wt=Wt[k])
        if 'pocket' in Lo:
            for (px, py, pw, ph_) in [(.08, waist + .2 * HS, .07, .055), (-.08, waist + .2 * HS, .07, .055), (.095, waist + .02, .085, .07), (-.095, waist + .02, .085, .07)]:
                k = onsurf(px, py); n_ = Ns[k]; u_ = unit(np.array([0, 1., 0]) - n_[1] * n_); r_ = np.cross(u_, n_); c0 = P[k] + n_ * .005
                q = [c0 + r_ * sx * pw / 2 + u_ * sy * ph_ / 2 for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; fq = [c0 + n_ * .003 + r_ * sx * (pw / 2 + .003) + u_ * (ph_ / 2 - sy * .02) for sx, sy in ((-1, 1), (1, 1), (1, 0), (-1, 0))]
                bag.add(q, [[0, 1, 2], [0, 2, 3]], lin(Lo['pocket']) * 1.15, Wt=Wt[k]); bag.add(fq, [[0, 1, 2], [0, 2, 3]], lin(Lo['pocket']), Wt=Wt[k])
        bag.flush('felt')
    if ko == 'labcoat':   # guardapolvo de laboratorio: saco largo + falda que llega a la rodilla, abierta adelante
        hem = waist - .03 * HS; ybtn = waist + .07 * HS; top = neckC[1] - .02
        up = np.clip((Y - ybtn) / (top - ybtn), 0, 1)
        fo = np.where(Z > zmid, np.abs(X) - (.006 + .075 * up ** 1.2), 1.0)
        fl = AND(np.where(armdom, (.9 - tarm) * .37, 1.0), np.where(armdom, 1.0, AND(wTorso + wNeck + wLeg - .5, Y - hem)), -(collar0 + .012), .3 - wHead, fo)
        xs = sleeve_wr(.002) + np.where(armdom & (tarm > .86), .0025, 0.0)
        P, T, g = garment(fl, .013, .007, xs, 14, over=.006)
        Wt = g(W); cc = shaded(colr, P, T); Ns = vnormals(P, T)
        cc[(g(fo) < .028 * (.35 + g(up))) & (P[:, 2] > zmid)] = lin(Lo.get('lapel', Lo['col']))
        part(P, T, cc, Wt, 'cloth')
        sku = np.array(grp_verts['helper-skirt']); r3 = -np.ones(NV, int); r3[sku] = np.arange(len(sku))
        Q = V[sku].copy(); cz = zmid; rr = np.hypot(Q[:, 0], Q[:, 2] - cz); grow = 1.06 + .05 * np.clip((waist - Q[:, 1]) / .3, 0, 1)
        Q[:, 0] *= grow; Q[:, 2] = cz + (Q[:, 2] - cz) * grow
        fsk = AND(np.where(Q[:, 2] > cz, np.abs(Q[:, 0]) - .012 - .02 * np.clip((waist - Q[:, 1]) / .35, 0, 1), 1.0), Q[:, 1] - (kneeY + Lo.get('length', .02)), (waist + .02) - Q[:, 1])
        mixf, T2 = clip_mesh(r3[tris_of(grp_faces['helper-skirt'])], fsk)
        P2 = mixf(Q); Wsk = mixf(W[sku]); part(P2, T2, shaded(colr * .97, P2, T2), Wsk, 'cloth')
        bag = Bag(); frontv = np.where((P[:, 2] > zmid) & (Ns[:, 2] > .5))[0]; N2 = vnormals(P2, T2); front2 = np.where((P2[:, 2] > zmid) & (N2[:, 2] > .4))[0]
        def onsurf2(PP, NN, idx, x, y):
            k = idx[np.argmin((PP[idx, 0] - x) ** 2 + (PP[idx, 1] - y) ** 2)]; return k
        pk = lin(Lo.get('pocket', Lo['col'])) * .93
        for (PP, NN, WW, idx, px, py, pw, ph_) in [(P, Ns, Wt, frontv, .085, neckC[1] - .2 * HS, .07, .06), (P2, N2, Wsk, front2, .11, waist - .14 * HS, .09, .1), (P2, N2, Wsk, front2, -.11, waist - .14 * HS, .09, .1)]:
            if not len(idx): continue
            k = onsurf2(PP, NN, idx, px, py); n_ = NN[k]; u_ = unit(np.array([0, 1., 0]) - n_[1] * n_); r_ = np.cross(u_, n_); c0 = PP[k] + n_ * .004
            q = [c0 + r_ * sx * pw / 2 + u_ * sy * ph_ / 2 for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            bag.add(q, [[0, 1, 2], [0, 2, 3]], pk, Wt=WW[k])
            if px > 0 and PP is P and 'pen' in Lo:   # lapicera en el bolsillo del pecho
                tp, tt_ = tube([c0 + n_ * .004 + u_ * ph_ * .3 + r_ * .015, c0 + n_ * .004 + u_ * (ph_ / 2 + .045) + r_ * .015], .0045, 6); bag.add(tp, tt_, lin(Lo['pen']), Wt=WW[k])
        if 'badge' in Lo:   # credencial del laboratorio
            k = onsurf2(P, Ns, frontv, -.09, neckC[1] - .19 * HS); n_ = Ns[k]; u_ = unit(np.array([0, 1., 0]) - n_[1] * n_); r_ = np.cross(u_, n_); c0 = P[k] + n_ * .006
            q = [c0 + r_ * sx * .028 + u_ * sy * .038 for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; bag.add(q, [[0, 1, 2], [0, 2, 3]], lin(Lo['badge']), Wt=Wt[k])
            q = [c0 + n_ * .001 + r_ * sx * .022 + u_ * (sy * .008 + .02) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; bag.add(q, [[0, 1, 2], [0, 2, 3]], lin(0xf4f2ec), Wt=Wt[k])
        bag.flush('felt')
    if ko == 'apron':
        sku = np.array(grp_verts['helper-skirt']); sk_top = Y[sku].max(); bibTop = neckC[1] - .115 * HS; lowY = min(waist - .03, sk_top - .03)
        bw = .16 * HS - .07 * np.clip((Y - waist) / (bibTop - waist), 0, 1)
        fb = AND(bw - np.abs(X), Z - (zmid + .015), Y - lowY, bibTop - Y, .5 - armw, wTorso + wLeg - .5)
        fst = AND(.012 - np.abs(np.abs(X) - .08 * HS), np.where(Z > zmid, Y - (bibTop - .01), Y - (waist - .012)), -collar0, .5 - armw, wTorso + wNeck - .5)
        fti = AND(.013 - np.abs(Y - (waist - .004)), .5 - armw, wTorso + wLeg - .5)
        P, T, g = garment(OR(fb, fst, fti), .013, .007, None, 12, over=.007); part(P, T, shaded(colr, P, T), g(W), 'felt')
        r3 = -np.ones(NV, int); r3[sku] = np.arange(len(sku)); th_s = np.arctan2(X[sku], Z[sku] - zmid)
        mixf, T2 = clip_mesh(r3[tris_of(grp_faces['helper-skirt'])], AND(np.cos(th_s) - .3, Y[sku] - (kneeY - .03), (lowY + .03) - Y[sku]))
        P2 = mixf(V[sku]); P2[:, 2] += .014; part(P2, T2, shaded(colr * .92, P2, T2), mixf(W[sku]), 'felt')

# ------------------------------------------------------------------ piel
SKIN, LIP = lin(C['skin']), lin(C['lip'])
skin_faces = [f for f in body_faces if not all(covered[v] for v in f)]
used = np.array(sorted({v for f in skin_faces for v in f})); rm = -np.ones(NV, int); rm[used] = np.arange(len(used))
col = np.tile(SKIN, (NV, 1)) * (1 - .2 * np.clip(hsm(5) / .005, 0, 1))[:, None]
lipm = np.clip((pm - .4) / .25, 0, 1) * (((X / (.0235 * HS)) ** 2 + ((Y - mouth[1]) / .015) ** 2) < 1) * (Z > mouth[2] - .012); lk = C.get('lipk', .8)
col = col * (1 - lipm[:, None] * lk) + LIP * lipm[:, None] * lk
def blob(c, r, colr, k):
    global col
    w = np.exp(-((V - c) ** 2).sum(1) / (r * r))[:, None] * k; col = col * (1 - w) + colr * w
rud = 1 + C.get('ruddy', 0) + C.get('blush', 0)
for sx in (-1, 1):
    blob(np.array([sx * ex * 1.5, ey - .045, ez + .012]), .028, lin(0xe08a7a), .3 * rud)
    blob(np.array([sx * ex, ey + .004, ez + .012]), .016, lin(0xb98a76), .32)
    blob(np.array([sx * ear2['x'], (ear2['top'] + ear2['bot']) / 2, ear2['z']]), .03, lin(0xd98a78), .22)
blob(np.array([0, ey - .038, ez + .04]), .014, lin(0xdf9a8a), .28 * rud)
def beard_field(moust=True):
    t = np.clip((Z - (ear2['z'] + .015)) / max(mouth[2] - .045 - (ear2['z'] + .015), 1e-3), 0, 1); t = t * t * (3 - 2 * t)
    yline = (ear2['top'] - .02) * (1 - t) + (mouth[1] + .012) * t
    main = AND(yline - Y, Z - (ear2['z'] + .015), Y - (chin_y - .03), wHead + .5 * wNeck - .35)
    if moust: main = OR(main, AND(.034 - np.abs(X), mouth[1] + .021 - Y, Z - (mouth[2] - .03), Y - (mouth[1] - .002)))
    hole = np.where(Z > mouth[2] - .02, ((X / .027) ** 2 + ((Y - mouth[1]) / .0095) ** 2 - 1) * .01, 1.0)
    return np.where(isbody, AND(main, hole), -1.0)
if C.get('stubble'):
    m = (np.clip(beard_field() / .012, 0, 1) * C['stubble'])[:, None]; col = col * (1 - m * .3) + lin(0x2a2622) * m * .12
cav = isbody & (wHead > .5) & (np.abs(X) < .019) & (np.abs(Y - mouth[1]) < .022) & (Z < mouth[2] - .024) & (Z > mouth[2] - .07) & (Nb[:, 2] < .25)
col[cav] = lin(0x3a1516)
part(V[used], rm[tris_of(skin_faces)], col[used], W[used], 'skin', morph={k: d[used] for k, d in morphs.items()})
HAIRC = lin(C['hair']['col']); LASH = lin(0x120c0a)
lash_groups = ['helper-l-eyelashes-2', 'helper-r-eyelashes-2']   # solo las de arriba
for gname, c, m in [('helper-upper-teeth', lin(0xf2efe6), 'skin'), ('helper-lower-teeth', lin(0xf2efe6), 'skin')] + [(gn, LASH, 'lash') for gn in lash_groups]:
    u = np.array(grp_verts[gname]); r2 = -np.ones(NV, int); r2[u] = np.arange(len(u))
    part(V[u], r2[tris_of(grp_faces[gname])], c, W[u], m, morph={k: d[u] for k, d in morphs.items()})

# ------------------------------------------------------------------ ojos (cada uno con su hueso, para poder mirar)
EV, EVT, EF, EFT, _ = load_obj(f'{MH}/eyes/low-poly/low-poly.obj')
emap = []; inv = False
for l in open(f'{MH}/eyes/low-poly/low-poly.mhclo'):
    if l.startswith('verts'): inv = True; continue
    if inv:
        a = l.split()
        if len(a) == 1 and a[0].lstrip('-').isdigit(): emap.append(int(a[0]))
        elif len(a) > 1 and not a[0].lstrip('-').isdigit(): inv = False
emap = np.array(emap[:len(EV)]); ep, euv, et, key = [], [], [], {}
for f, ft in zip(EF, EFT):
    idx = []
    for v, t in zip(f, ft):
        if (v, t) not in key: key[(v, t)] = len(ep); ep.append(emap[v]); euv.append([EVT[t][0], 1 - EVT[t][1]])
        idx.append(key[(v, t)])
    for k in range(1, len(idx) - 1): et.append([idx[0], idx[k], idx[k + 1]])
ep = np.array(ep); We = np.zeros((len(ep), NB), np.float32)
for s_ in 'lr': We[X[ep] * side[s_] > 0, BI['eye_' + s_]] = 1
part(V[ep], et, [1, 1, 1], We, 'eye', uv=np.array(euv, np.float32))
im = Image.open(f'{MH}/eyes/materials/brown_eye.png').convert('RGB').resize((256, 256), Image.LANCZOS)
E = C.get('eye') or dict(h=20, s=.95, v=1.3)
if True:
    hsv = np.array(im.convert('HSV')).astype(np.float32); irism = (hsv[..., 1] > 60) & (hsv[..., 2] > 25)
    hsv[..., 0] = np.where(irism, E['h'], hsv[..., 0]); hsv[..., 1] = np.where(irism, hsv[..., 1] * E['s'], hsv[..., 1]); hsv[..., 2] = np.where(irism, np.clip(hsv[..., 2] * E['v'] + 30, 0, 255), hsv[..., 2])
    im = Image.fromarray(hsv.astype(np.uint8), 'HSV').convert('RGB')
im.save(f'{outdir}/{cid}_eye.png')

# ------------------------------------------------------------------ cejas: base suave + pelitos
BROW = lin(C['brow']); bt = C.get('browthin', 1.0); bag = Bag()
def brow_y(u): return ey + .0235 + .0065 * math.sin(u * math.pi * .8) - .004 * u
for sx in (-1, 1):
    n = 9; rws = []
    for i in range(n):
        u = i / (n - 1); x = sx * (ex - .021 + u * .052); yc = brow_y(u); th = .0027 * bt * (1 - .6 * u ** 2)
        for dy in (th, 0, -th): rws.append([x, yc + dy, surf(x, yc + dy) + .0009])
    Tq = []
    for i in range(n - 1):
        for j in range(2):
            a, b, c, d = i * 3 + j, i * 3 + j + 1, (i + 1) * 3 + j + 1, (i + 1) * 3 + j
            Tq += [[a, b, c], [a, c, d]] if sx > 0 else [[a, c, b], [a, d, c]]
    bag.add(rws, Tq, SKIN * .2 + BROW * .8)
    for i in range(int(110 * bt)):
        u = rng.random(); x = sx * (ex - .022 + u * .056); th = .0036 * bt * (1 - .6 * u ** 2); yc = brow_y(u) + (rng.random() * 2 - 1) * th
        dv = unit(np.array([sx, .45 * (1 - u) ** 2 - .12 * u, 0])); Ls = .0055 + .003 * rng.random()
        p0 = np.array([x, yc, 0]); p1 = p0 + dv * Ls * .5; p2 = p0 + dv * Ls
        for q, lift in ((p0, .0008), (p1, .0016), (p2, .0011)): q[2] = surf(q[0], q[1]) + lift
        tp, tt_ = tube([p0, p1, p2], [.0011, .0010, .0005], 3); bag.add(tp, tt_, BROW * (.75 + .5 * rng.random()))
bag.flush('lash')

# ------------------------------------------------------------------ pelo
HR = C['hair']; sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
et = (ear2['top'] + .002) if HR['style'] == 'swept' else ear_top   # peinado corto: el pelo baja hasta la oreja (patilla)
yT = et + .004 - .085 * sm((ear_z - .012 - Z) / .05) + (ey + HR.get('hairline', .07) - et - .004) * sm((Z - (ear_z + HR.get('temple', .03))) / HR.get('templew', .045))
F_scalp = AND(wHead + wNeck - .5, Y - yT, OR(skullx * .985 - np.abs(X), Y - (et + .003)))
topn = np.clip((Y - (ey + .045)) / .055, 0, 1); noise = rng.random(NV)
HPo, HT, g = garment(F_scalp, .005, .004, HR['vol'] * topn + .003 * noise, 3)
HN = vnormals(HPo, HT); upness = g(topn); ctr = HPo.mean(0)
part(HPo, HT, np.tile(HAIRC, (len(HPo), 1)) * (.75 + .7 * g(noise))[:, None], np.tile(hW, (len(HPo), 1)), 'hair')
bag = Bag(); style = HR['style']
if style in ('curly', 'short'):
    cand = np.where(upness > .2)[0]; low = np.where(upness <= .2)[0]
    seeds = np.concatenate([rng.choice(cand, size=HR.get('n', 0)), rng.choice(low, size=HR.get('low', 0))])
    for sidx in seeds:
        n0 = HN[sidx]; p = HPo[sidx] + n0 * .002; front = p[2] > ctr[2] + .02; ph = rng.random() * 6.28; shade = .7 + .9 * rng.random()
        if style == 'curly':
            fwd = np.array([np.sign(p[0]) * (.2 + .5 * rng.random()) * (abs(p[0]) > .02), -.1, 1.0 if front else (-.6 if p[2] < ctr[2] - .03 else .2)]) + rng.normal(0, .45, 3)
            Ls = (.038 + .03 * rng.random()) * (.38 + .62 * upness[sidx]); amp = .005 + .005 * rng.random(); r0 = .0085; lift = .011; drop = .014
        else:
            fwd = np.array([np.sign(p[0]) * .25, -1.0, .5 if front else -.5]) + rng.normal(0, .3, 3)
            Ls = .012 + .012 * rng.random(); amp = .0012; r0 = .0055; lift = .0035; drop = .004
        d = unit(fwd - n0 * (fwd @ n0)); sidev = np.cross(n0, d); nseg = 7 if style == 'curly' else 4; pts, rad = [], []
        for i in range(nseg + 1):
            u = i / nseg; pts.append(p + d * (Ls * u) + n0 * (lift * math.sin(u * math.pi) + .003) + sidev * amp * math.sin(u * 8 + ph) + np.array([0, -drop * u * u, 0])); rad.append(r0 * (1 - .5 * u) + .002)
        tp, tt_ = tube(pts, rad, 6 if style == 'curly' else 4); bag.add(tp, tt_, HAIRC * shade)
elif style == 'swept':   # corto y peinado al costado: mechones que siguen el cráneo, con algo de volumen adelante
    tree = cKDTree(HPo); px = HR.get('part', -.03); cand = np.where(upness > .35)[0]; low = np.where(upness <= .35)[0]
    seeds = np.concatenate([rng.choice(cand, size=HR.get('n', 300)), rng.choice(low, size=HR.get('low', 260))])
    for sidx in seeds:
        top = upness[sidx] > .35; q = HPo[sidx].copy(); shade = .75 + .7 * rng.random()
        if top:
            right = q[0] > px; d0 = np.array([1.0, 0, -.6]) if right else np.array([-1.0, -.3, -.35])
            fr = np.clip((q[2] - (ctr[2] + .03)) / .05, 0, 1); Ls = (.05 + .02 * rng.random()) * (1 if right else .6); lift = .004 + .012 * fr; r0 = .0048
        else:
            if q[2] > ear_z + .07 and q[1] > ey + .03: d0 = np.array([1.0 if q[0] > px else -1.0, .25, -.55]); Ls = .03 + .015 * rng.random(); lift = .009; r0 = .0046   # flequillo: hacia el costado y atrás, no caído
            else: d0 = np.array([0, -1.0, -.3 if q[2] < ctr[2] else -.05]); Ls = .014 + .008 * rng.random(); lift = .0015; r0 = .004
        d0 = d0 + rng.normal(0, .18, 3); nseg = 5; pts, rad = [], []
        for i in range(nseg + 1):
            u = i / nseg; k = tree.query(q)[1]; nn = HN[k]; q = q - nn * ((q - HPo[k]) @ nn)
            pts.append(q + nn * (.0025 + lift * math.sin(u * math.pi * .9))); rad.append(r0 * (1 - .55 * u) + .0015)
            q = q + unit(d0 - nn * (d0 @ nn)) * (Ls / nseg)
        tp, tt_ = tube(pts, rad, 4); bag.add(tp, tt_, HAIRC * shade)
else:  # melena: una superficie continua que cae desde la coronilla, abierta en la cara, apoyada en nuca y espalda
    long_ = style == 'long'; ytop = Y[hdo].max() + .018; ylow = (neckC[1] - .17 * HS) if long_ else (chin_y + .005)
    rowsY = np.arange(ytop, ylow - .02, -.011); nR = len(rowsY); nC = 60; th = 2 * np.pi * np.arange(nC) / nC - np.pi
    src = isbody & ~armdom; ang = np.arctan2(X[src], Z[src] - ctr[2]); rad = np.hypot(X[src], Z[src] - ctr[2]); ys = Y[src]; R = np.zeros((nR, nC))
    for j, y in enumerate(rowsY):
        m = np.abs(ys - y) < .016
        if not m.any(): continue
        aj, rj = ang[m], rad[m]
        for i in range(nC):
            mm = np.abs(np.angle(np.exp(1j * (aj - th[i])))) < 2 * np.pi / nC * 1.3
            if mm.any(): R[j, i] = rj[mm].max()
    for _ in range(2): R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
    Hh = np.zeros((nR, nC)); jend = np.full(nC, nR); tk = .017 + HR['vol'] * .4
    for i in range(nC):
        for j in range(nR):
            if j == 0: Hh[j, i] = .014; continue
            want = R[j, i] + tk
            if jend[i] == nR and rowsY[j] < chin_y and want > Hh[j - 1, i] + .006: jend[i] = j      # hombro: el pelo termina apoyado
            Hh[j, i] = max(want, Hh[j - 1, i] - .0035) if jend[i] == nR else Hh[j - 1, i]
    back = sm((np.abs(th) - 1.9) / .8); ybot = (neckC[1] - (.045 + .125 * back) * HS) if long_ else np.full(nC, chin_y + .012) - .012 * back
    yface = ey + (.074 if long_ else .03); YY = np.repeat(rowsY[:, None], nC, 1); TH = np.repeat(th[None, :], nR, 0)
    thf = 1.02 - (0 if long_ else .22) * np.clip((ey - .02 - YY) / .09, 0, 1)
    if not long_: Hh = Hh - .013 * np.clip(1 - (YY - ybot[None, :]) / .04, 0, 1) ** 2 * (np.abs(TH) > .9)   # puntas hacia adentro
    Hh = np.maximum(Hh, np.minimum(R + .006, Hh + 1)) + .0035 * np.sin(TH * 11 + YY * 38) * np.clip((ey - YY) / .06, 0, 1) * long_
    fld = AND(OR(YY - yface, np.abs(TH) - thf), YY - ybot[None, :], (jend[None, :] - np.arange(nR)[:, None] - .5) * .01).reshape(-1)
    PG = np.stack([Hh * np.sin(TH), YY, ctr[2] + Hh * np.cos(TH)], 2).reshape(-1, 3); TG = []
    for j in range(nR - 1):
        for i in range(nC):
            a, b, c, d = j * nC + i, j * nC + (i + 1) % nC, (j + 1) * nC + (i + 1) % nC, (j + 1) * nC + i; TG += [[a, d, c], [a, c, b]]
    mixf, T2 = clip_mesh(np.array(TG), fld); P2 = mixf(PG)
    streak = np.repeat((.72 + .55 * rng.random(nC))[None, :], nR, 0) * (.92 + .16 * rng.random((nR, nC))); c2 = mixf(streak.reshape(-1))
    wsp = np.clip((chin_y - .01 - P2[:, 1]) / .10, 0, .85) * long_; Wl = np.zeros((len(P2), NB), np.float32); Wl[:, BI['head']] = 1 - wsp; Wl[:, BI['spine_03']] = wsp
    part(P2, T2, HAIRC[None, :] * c2[:, None], Wl, 'shell')
bag.flush('hair')

# ------------------------------------------------------------------ bigote y barba (siguen a la boca)
if C.get('moustache'):
    bag = Bag(); mc = lin(C['moustache'])
    P, T, g = garment(np.where(isbody, AND(.033 - np.abs(X), mouth[1] + .02 - Y, Z - (mouth[2] - .03), Y - (mouth[1] + .0035)), -1.0), .003, .0025, .002 * noise, 2)
    part(P, T, np.tile(mc, (len(P), 1)) * (.7 + .5 * g(noise))[:, None], g(W), 'beard', morph={k: g(d) for k, d in morphs.items()})
    for i in range(110):
        u = (i + rng.random()) / 110; sx = -1 if u < .5 else 1; a = abs(u - .5) * 2
        x0 = sx * (.002 + a * .031); y0 = mouth[1] + .012 - a * .003 + (rng.random() - .3) * .008
        p0 = np.array([x0, y0, 0.]); dv = unit(np.array([sx * (.5 + .5 * a), -.75, 0])); Ls = .008 + .005 * rng.random(); p1 = p0 + dv * Ls * .5; p2 = p0 + dv * Ls
        for q, lift in ((p0, .003), (p1, .0052), (p2, .0036)): q[2] = surf(q[0], q[1]) + lift
        tp, tt_ = tube([p0, p1, p2], [.003, .003, .0013], 4); bag.add(tp, tt_, mc * (.7 + .7 * rng.random()), md=mdelta(p0))
    bag.flush('beard')
if C.get('beard'):
    bc_ = lin(C['beard']); fbd = beard_field()
    P, T, g = garment(fbd, .005, .004, .004 * noise + .006 * np.clip((mouth[1] - Y) / .05, 0, 1), 3)
    part(P, T, np.tile(bc_, (len(P), 1)) * (.7 + .6 * g(noise))[:, None], g(W), 'beard', morph={k: g(d) for k, d in morphs.items()})
    BN = vnormals(P, T); bag = Bag(); mdl = {k: g(d) for k, d in morphs.items()}
    for sidx in rng.choice(len(P), size=620):
        n0 = BN[sidx]; p = P[sidx] + n0 * .0005; dv = unit(np.array([0, -1., 0]) + n0 * .22 + rng.normal(0, .2, 3)); longk = np.clip((mouth[1] - p[1]) / .06, 0, 1)
        Ls = .006 + .009 * longk * rng.random() + .004 * rng.random(); ph = rng.random() * 6.28; sd = unit(np.cross(n0, dv)); pts, rad = [], []
        for i in range(5):
            u = i / 4; pts.append(p + dv * Ls * u + sd * .0015 * math.sin(u * 7 + ph)); rad.append(.0032 * (1 - .55 * u) + .001)
        tp, tt_ = tube(pts, rad, 4); bag.add(tp, tt_, bc_ * (.6 + .9 * rng.random()), md={k: mdl[k][sidx] for k in MN})
    bag.flush('beard')

# ------------------------------------------------------------------ accesorios
def ring_profile(y0, dy=.02, n=40, pad=0.0):
    sel = hd & (np.abs(Y - y0) < dy); cz = (Z[sel].max() + Z[sel].min()) / 2; ang = np.arctan2(X[sel], Z[sel] - cz); rad = np.hypot(X[sel], Z[sel] - cz)
    aa = 2 * np.pi * np.arange(n) / n - np.pi; out = np.full(n, np.nan)
    for i in range(n):
        m = np.abs(np.angle(np.exp(1j * (ang - aa[i])))) < 2 * np.pi / n * 1.3
        if m.any(): out[i] = rad[m].max()
    ok = ~np.isnan(out); out = np.interp(aa, aa[ok], out[ok], period=2 * np.pi)
    for _ in range(3): out = (np.roll(out, 1) + 2 * out + np.roll(out, -1)) / 4
    return np.array([0, y0, cz]), aa, out + pad
if C.get('hat'):
    Hh = C['hat']; y0 = ey + .06; c, aa, rr = ring_profile(y0, .022, 40, .011); n = len(aa); P, T, cc = [], [], []
    prof = [(0, 1), (.03, 1.0), (.06, .985), (.085, .95), (.1, .88), (.108, .7), (.112, .35), (.113, 0.001)]
    brim = [(.35, 0), (.7, 0), (1.0, 0)]; tilt = .09
    for h, s in prof:
        for i in range(n): P.append([rr[i] * s * math.sin(aa[i]), h, rr[i] * s * math.cos(aa[i])]); cc.append(lin(Hh['band']) if h < .028 else lin(Hh['col']))
    for t, _ in brim:
        for i in range(n): rb = rr[i] + .068 * t; P.append([rb * math.sin(aa[i]), -.014 * t * t * math.cos(aa[i]) ** 2 + .012 * t * abs(math.sin(aa[i])), rb * math.cos(aa[i])]); cc.append(lin(Hh['col']) * .93)
    rings = list(range(len(prof))); rb_ = [0] + [len(prof) + i for i in range(len(brim))]
    for seq in (rings, rb_):
        for a, b in zip(seq[:-1], seq[1:]):
            for i in range(n): i2 = (i + 1) % n; T += [[a * n + i, a * n + i2, b * n + i2], [a * n + i, b * n + i2, b * n + i]]
    P = np.array(P); P[:, 1] += tilt * P[:, 2]; P += c; part(P, T, np.array(cc), np.tile(hW, (len(P), 1)), 'felt')
if C.get('goggles'):
    yg = ey + .05; c, aa, rr = ring_profile(yg, .02, 40, .013); n = len(aa); P, T = [], []
    for dy in (-.011, .011):
        for i in range(n): P.append(c + [rr[i] * math.sin(aa[i]), dy, rr[i] * math.cos(aa[i])])
    for i in range(n): i2 = (i + 1) % n; T += [[i, i2, n + i2], [i, n + i2, n + i]]
    part(np.array(P), T, lin(0x1c1410), np.tile(hW, (len(P), 1)), 'felt'); bag = Bag(); gb = Bag(); rat = lambda th: np.interp(th, aa, rr, period=2 * np.pi)
    for sx in (-1, 1):
        th = sx * .30; base = c + np.array([rat(th) * math.sin(th), .003, rat(th) * math.cos(th)]); nrm = unit(np.array([math.sin(th) * .7, .1, math.cos(th)]))
        tp, tt_ = tube([base - nrm * .006, base + nrm * .017], .0215, 16, tip=False); bag.add(tp, tt_, lin(0xb08d57))
        dp, dt = disc(base + nrm * .014, nrm, .0205, 16); gb.add(dp, dt, lin(0x1d3f48))
    bag.flush('metal'); gb.flush('leather')
if C.get('glasses'):
    bag = Bag(); gl = Bag(); gc = lin(C['glasses']); zr = max(surf(ex, ey + .022), surf(-ex, ey + .022)) + .009; rx, ry, wrap = .0265, .0205, .12
    for sx in (-1, 1):
        c = np.array([sx * ex * 1.03, ey - .003, zr]); a = np.linspace(0, 2 * np.pi, 25); dx = np.cos(a) * rx
        ring = c + np.stack([dx * math.cos(wrap), np.sin(a) * ry, -sx * dx * math.sin(wrap)], 1)
        tp, tt_ = tube(ring, .0021, 5, tip=False); bag.add(tp, tt_, gc)
        gl.add(np.vstack([c, ring[:-1]]), [[0, 1 + i, 1 + (i + 1) % 24] for i in range(24)], [1, 1, 1])
        hg = c + np.array([sx * rx * .97, ry * .4, -.006]); e1 = np.array([sx * (skullx + .007), ear2['top'] + .006, ear2['z'] + .006]); e2_ = np.array([sx * (skullx + .004), ear2['top'] - .018, ear2['z'] - .016])
        tp, tt_ = tube([hg, (hg + e1) / 2 + [sx * .004, 0, 0], e1, e2_], .0017, 4); bag.add(tp, tt_, gc)
    tp, tt_ = tube([[-.0048, ey + .003, zr - .001], [0, ey + .0065, zr + .001], [.0048, ey + .003, zr - .001]], .002, 5, tip=False); bag.add(tp, tt_, gc)
    bag.flush('leather'); gl.flush('glass')
if C.get('earrings'):
    bag = Bag()
    for sx in (-1, 1):
        sel = e2 & (X * sx > 0); i = int(np.argmin(np.where(sel, Y, 9))); c = V[i] + np.array([sx * .003, -.012, 0]); a = np.linspace(0, 2 * np.pi, 17)
        tp, tt_ = tube(c + np.stack([np.zeros(17), np.cos(a) * .0125, np.sin(a) * .0125], 1), .0016, 4, tip=False); bag.add(tp, tt_, lin(C['earrings']))
    bag.flush('metal')
if C.get('headset'):
    bag = Bag(); hc_ = lin(C['headset']); zc = ear2['z'] + .002; yc0 = ey + .005; sel = hd & (np.abs(Z - zc) < .03); pts = []
    for a in np.linspace(-1.3, 1.3, 15):
        dx_, dy_ = math.sin(a), math.cos(a); proj = X[sel] * dx_ + (Y[sel] - yc0) * dy_; perp = np.abs(X[sel] * dy_ - (Y[sel] - yc0) * dx_)
        r_ = proj[perp < .02].max() + .022; pts.append([dx_ * r_, yc0 + dy_ * r_, zc])
    tp, tt_ = tube(pts, .0045, 5, tip=False); bag.add(tp, tt_, hc_); s1 = side['l']
    for sx, r_, dep in ((s1, .027, .016), (-s1, .016, .01)):
        pe = np.array([sx * (ear2['x'] + .004), (ear2['top'] + ear2['bot']) / 2 + .004, zc]); tp, tt_ = tube([pe - [sx * .008, 0, 0], pe + [sx * dep, 0, 0]], r_, 14, tip=False); bag.add(tp, tt_, hc_)
        dp, dt = disc(pe + [sx * dep, 0, 0], [sx, 0, 0], r_, 14); bag.add(dp, dt, hc_ * 1.6)
        if sx == s1:
            m1 = np.array([sx * ex * 2.0, mouth[1] - .006, mouth[2] - .012]); mid = (pe + m1) / 2 + np.array([sx * .012, -.012, .006])
            tp, tt_ = tube([pe + [sx * .012, -.012, .006], mid, m1], .0027, 5, tip=False); bag.add(tp, tt_, hc_)
            tp, tt_ = tube([m1 - [0, 0, .008], m1, m1 + [-sx * .006, 0, .006]], [.004, .0075, .0045], 6); bag.add(tp, tt_, hc_ * .6)
    bag.flush('leather')

# ------------------------------------------------------------------ GLB compacto (sin normales: se calculan al cargar)
MATS = dict(shell=dict(r=.42, ds=True), skin=dict(r=.5), cloth=dict(r=.85), felt=dict(r=.8, ds=True), leather=dict(r=.35), metal=dict(r=.3, m=1), hair=dict(r=.5), beard=dict(r=.6), lash=dict(r=.6, ds=True), eye=dict(r=.08, tex=True), glass=dict(r=.05, a=.16))
merged = {}
for p in parts: merged.setdefault(p['mat'], []).append(p)
bin_ = bytearray(); views, accs = [], []
def acc(arr, typ, comp, tgt=None, mm=False, nrm=False):
    while len(bin_) % 4: bin_.append(0)
    b = arr.tobytes(); v = dict(buffer=0, byteOffset=len(bin_), byteLength=len(b))
    if tgt: v['target'] = tgt
    views.append(v); bin_.extend(b); a = dict(bufferView=len(views) - 1, componentType=comp, count=len(arr), type=typ)
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    if nrm: a['normalized'] = True
    accs.append(a); return len(accs) - 1
prims, mats, stats = [], [], {}
for mname, ps in merged.items():
    P = np.vstack([p['P'] for p in ps]); Cc = np.vstack([p['C'] for p in ps]); Wt = np.vstack([p['W'] for p in ps]); off = 0; T = []
    for p in ps: T.append(p['T'] + off); off += len(p['P'])
    T = np.vstack(T); k4 = np.argsort(-Wt, axis=1)[:, :4]; w4 = np.take_along_axis(Wt, k4, 1); w4 = w4 / np.maximum(w4.sum(1, keepdims=True), 1e-9)
    w8 = np.round(w4 * 255).astype(np.int64); w8[:, 0] += 255 - w8.sum(1); k4 = np.where(w8 > 0, k4, 0)
    attr = dict(POSITION=acc(P.astype(np.float32), 'VEC3', 5126, 34962, mm=True), JOINTS_0=acc(k4.astype(np.uint8), 'VEC4', 5121, 34962), WEIGHTS_0=acc(w8.astype(np.uint8), 'VEC4', 5121, 34962, nrm=True))
    md = MATS[mname]
    if md.get('tex'): attr['TEXCOORD_0'] = acc(np.vstack([p['uv'] for p in ps]).astype(np.float32), 'VEC2', 5126, 34962)
    else:
        c16 = np.round(np.clip(Cc, 0, 1) * 65535).astype(np.uint16); attr['COLOR_0'] = acc(np.concatenate([c16, np.full((len(c16), 1), 65535, np.uint16)], 1), 'VEC4', 5123, 34962, nrm=True)
    small = len(P) < 65536
    prim = dict(attributes=attr, indices=acc(T.astype(np.uint16 if small else np.uint32).reshape(-1), 'SCALAR', 5123 if small else 5125, 34963), material=len(mats))
    if any(p['morph'] for p in ps):
        prim['targets'] = [dict(POSITION=acc(np.vstack([p['morph'][mn] if p['morph'] else np.zeros_like(p['P']) for p in ps]).astype(np.float32), 'VEC3', 5126, 34962, mm=True)) for mn in MN]
    prims.append((mname, prim)); stats[mname] = len(T)
    m = dict(name=mname, pbrMetallicRoughness=dict(roughnessFactor=md['r'], metallicFactor=md.get('m', 0)), doubleSided=bool(md.get('ds')))
    if 'a' in md: m['alphaMode'] = 'BLEND'; m['pbrMetallicRoughness']['baseColorFactor'] = [1, 1, 1, md['a']]
    mats.append(m)
nodes = [dict(name=b, translation=(bones[b]['head'] - (bones[bones[b]['parent']]['head'] if bones[b]['parent'] else 0)).tolist()) for b in order]
for i, b in enumerate(order):
    ch = [BI[c] for c in order if bones[c]['parent'] == b]
    if ch: nodes[i]['children'] = ch
ibm = np.zeros((NB, 16), np.float32)
for i, b in enumerate(order): m = np.eye(4, dtype=np.float32); m[3, :3] = -bones[b]['head']; ibm[i] = m.reshape(-1)
ibm_acc = acc(ibm, 'MAT4', 5126); meshes = []
for mname, prim in prims:
    me = dict(name=mname, primitives=[prim])
    if 'targets' in prim: me['weights'] = [0.0] * len(MN); me['extras'] = dict(targetNames=MN)
    meshes.append(me)
for i, me in enumerate(meshes): nodes.append(dict(name='mesh_' + me['name'], mesh=i, skin=0))
roots = [BI[b] for b in order if not bones[b]['parent']] + list(range(NB, NB + len(meshes)))
while len(bin_) % 4: bin_.append(0)
info = dict(id=cid, height=C['height'], sex=SX, tails={b: bones[b]['tail'].tolist() for b in order}, heads={b: bones[b]['head'].tolist() for b in order}, mouth=mouth.tolist(), eye=[ex, ey, ez])
gltf = dict(asset=dict(version='2.0', generator='fichazo-cast (base MakeHuman CC0)'), scene=0, scenes=[dict(nodes=roots)], nodes=nodes, meshes=meshes, materials=mats,
            skins=[dict(joints=list(range(NB)), inverseBindMatrices=ibm_acc, skeleton=roots[0])], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(bin_))], extras=info)
js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
with open(f'{outdir}/{cid}.glb', 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))); fh.write(struct.pack('<II', len(js), 0x4E4F534A)); fh.write(js); fh.write(struct.pack('<II', len(bin_), 0x004E4942)); fh.write(bin_)
print(cid, round((20 + len(js) + 8 + len(bin_)) / 1e6, 2), 'MB', sum(stats.values()), 'tris', stats)
