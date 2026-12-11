// La tripulación: cada científico tiene una rutina propia, camina por la plataforma esquivando muebles,
// se sienta a teclear, revisa el tanque, va a buscar café, mira el mar y visita a los colegas.
// Lo que hacen es animación (personajes ficticios): los datos del proyecto están en data.js.
import * as THREE from 'three';
import { attachAvatar } from './rig.js';
import { ENC } from './stark.js';

const PI = Math.PI, s = Math.sin, c = Math.cos;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- poses (mismos canales que la Oficina de Fichazo)
const DEF = { hipsY: .9, lean: 0, twist: 0, hx: 0, hy: 0, hz: 0, LsX: 0, LsZ: .11, LeX: -.12, RsX: 0, RsZ: .11, ReX: -.12, LtX: 0, LkX: 0, RtX: 0, RkX: 0, LtZ: 0, RtZ: 0 };
const sit = (t, p) => { t.hipsY = p.seatH; t.LtX = t.RtX = -1.52; t.LkX = t.RkX = 1.5; t.LtZ = .05; t.RtZ = .05; };
const lap = t => { t.LsX = t.RsX = -.32; t.LeX = t.ReX = -.75; t.LsZ = t.RsZ = -.02; };
const ANIM = {
  stand(t, p, T) { t.lean = s(T * .9 + p.ph) * .008; t.hy = s(T * .21 + p.ph) * .16 + s(T * .083 + p.ph * 2) * .1; t.hx = s(T * .17 + p.ph) * .02; },
  walk(t, p, T) { const a = p.walkPh; t.LsX = -s(a) * .3; t.RsX = s(a) * .3; t.LeX = t.ReX = -.35; t.lean = .03; },
  idleSit(t, p, T) { sit(t, p); lap(t); t.hy = s(T * .19 + p.ph) * .22 + s(T * .07 + p.ph) * .1; t.hx = .03 + s(T * .23) * .02; t.lean = s(T * .5 + p.ph) * .01 - .03; },
  type(t, p, T) { sit(t, p); t.LsX = t.RsX = -.2; t.LeX = t.ReX = -1.35; t.LsZ = t.RsZ = .04; t.hx = .16; t.hy = s(T * .31 + p.ph) * .06; t.lean = .06; },
  read(t, p, T) { sit(t, p); t.LsX = -.4; t.LeX = -1.2; t.RsX = -.45; t.ReX = -1.1 + s(T * .7) * .03; t.hx = .32; t.hy = -.1 + s(T * .27) * .05; t.lean = .1; },
  write(t, p, T) { sit(t, p); t.RsX = -.5; t.ReX = -1.15 + s(T * 4) * .012; t.RsZ = -.1 + s(T * 1.3) * .03; t.LsX = -.45; t.LeX = -1.0; t.hx = .34; t.lean = .1; },
  talk(t, p, T) { if (p.seated) sit(t, p); t.LsX = -.3; t.LeX = -.95 + s(T * .83 + 1) * .08; t.RsX = -.7 + s(T * 1.05) * .14; t.RsZ = .2 + s(T * .7) * .06; t.ReX = -1.3 + s(T * 1.6 + .6) * .2; t.hy = (p.lookY || 0) + s(T * .55) * .1; t.hz = s(T * .41) * .035; t.hx = s(T * .9) * .03; p.mouthOn = 1; },
  listen(t, p, T) { t.LsX = -.42; t.RsX = -.5; t.LsZ = t.RsZ = -.1; t.LeX = -1.62; t.ReX = -1.78; t.hy = p.lookY || 0; t.hx = .04 + Math.max(0, s(T * 2.6)) * .06; },
  think(t, p, T) { if (p.seated) sit(t, p); t.LsX = -.35; t.LeX = -1.0; t.LsZ = -.15; t.RsX = -.75; t.ReX = -2.15; t.hz = .1; t.hx = .05; t.hy = s(T * .4) * .2; },
  window(t, p, T) { t.LsX = .12; t.RsX = .12; t.LeX = t.ReX = -.5; t.LsZ = t.RsZ = .14; t.lean = -.04; t.hy = s(T * .25 + p.ph) * .35; t.hx = -.03; },
  present(t, p, T) { t.RsX = -.85 + s(T * 1.0) * .16; t.RsZ = .3; t.ReX = -1.1 + s(T * 1.5) * .2; t.LsX = -.3; t.LeX = -1.15 + c(T * 1.1) * .12; t.LsZ = .16; t.hy = s(T * .5) * .16; p.mouthOn = 1; },
  inspect(t, p, T) { t.LsX = t.RsX = -1.05; t.LeX = t.ReX = -1.3; t.LsZ = t.RsZ = -.14; t.hx = .22; t.hz = s(T * 1.2) * .06; t.lean = .12; },
  pin(t, p, T) { t.RsX = -1.9 + s(T * 1.1) * .12; t.ReX = -.35; t.LsX = -.2; t.LeX = -.9; t.hx = -.12; t.hy = s(T * .5) * .1; t.lean = .03; },
  scope(t, p, T) { t.lean = .35; t.hx = .1; t.LsX = t.RsX = -1.05; t.LeX = t.ReX = -1.1; t.LsZ = t.RsZ = -.06; t.twist = s(T * .5) * .06; },
  pour(t, p, T) { t.RsX = -.8; t.ReX = -.9; t.LsX = -.55; t.LeX = -1.0; t.hx = .25; t.lean = .08; },
  sip(t, p, T) { ANIM.stand(t, p, T); const k = Math.max(0, s(T * .7 + p.ph)); t.RsX = -.6 - k * .6; t.ReX = -1.3 - k * .8; t.hx = -k * .1; t.hy = s(T * .2 + p.ph) * .4; },
  holoStand(t, p, T) { t.RsX = -1.15 + s(T * .8) * .16; t.ReX = -.6 + s(T * 1.2) * .16; t.RsZ = .2 + s(T * .6) * .1; t.LsX = -.6; t.LeX = -1.0 + s(T * .9) * .1; t.hx = -.03; t.hy = s(T * .4) * .12; },
  arms(t, p, T) { t.LsX = -.42; t.RsX = -.5; t.LsZ = t.RsZ = -.1; t.LeX = -1.62; t.ReX = -1.78; t.hy = s(T * .2 + p.ph) * .25; t.lean = -.03; },
  stretch(t, p, T) { const k = .5 - .5 * c(T * 1.6); t.LsZ = t.RsZ = .6 + 1.95 * k; t.LsX = t.RsX = -.15 * k; t.LeX = t.ReX = -.25 - .5 * (1 - k); t.hx = -.22 * k; t.lean = -.06 * k; },
  eureka(t, p, T) { if (p.seated) sit(t, p); t.RsX = -1.45; t.RsZ = .25; t.ReX = -1.6; t.LsX = p.seated ? -.3 : 0; t.LeX = -.6; t.hx = -.18; t.hy = .15; t.lean = -.05; p.grin = .5; p.mouthOn = 1; },
  watch(t, p, T) { t.LsX = -.8; t.LsZ = -.25; t.LeX = -1.75; t.hx = .32; t.hy = .2; t.RsX = .05; t.ReX = -.25; },
  wave(t, p, T) { t.RsX = 0; t.RsZ = 2.45 + s(T * 7.5) * .2; t.ReX = -.5; t.hy = p.camY || 0; t.hx = -.08; p.grin = .5; },
};
const SEATED = new Set(['idleSit', 'type', 'read', 'write']);

// ---------------------------------------------------------------- navegación: grilla + A* + atajos en línea recta
export function makeNav(obst) {
  const S = .35, H = Math.ceil(ENC / Math.cos(PI / 8) / S) + 1, N = H * 2, free = new Uint8Array(N * N), pad = .3, lim = ENC - .7;
  const toI = v => clamp(Math.round(v / S) + H, 0, N - 1), toW = i => (i - H) * S;
  const inside = (x, z) => Math.abs(x) < lim && Math.abs(z) < lim && Math.abs(x + z) / Math.SQRT2 < lim && Math.abs(x - z) / Math.SQRT2 < lim;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = toW(i), z = toW(j); let ok = inside(x, z);
    if (ok) for (const [x0, z0, x1, z1] of obst) if (x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad) { ok = false; break; }
    free[i * N + j] = ok ? 1 : 0;
  }
  const isFree = (x, z) => free[toI(x) * N + toI(z)] === 1;
  function nearestFree(x, z) { const i0 = toI(x), j0 = toI(z); for (let r = 0; r < 12; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const i = i0 + di, j = j0 + dj; if (i >= 0 && j >= 0 && i < N && j < N && free[i * N + j]) return [i, j]; } return [i0, j0]; }
  function los(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (S * .5)); for (let k = 1; k < n; k++) { const t = k / n; if (!isFree(ax + (bx - ax) * t, az + (bz - az) * t)) return false; } return true; }
  function path(ax, az, bx, bz) {
    if (los(ax, az, bx, bz)) return [[bx, bz]];
    const [si, sj] = nearestFree(ax, az), [ti, tj] = nearestFree(bx, bz), start = si * N + sj, goal = ti * N + tj;
    const g = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), open = [[0, start]]; g[start] = 0;
    const hfun = k => Math.hypot((k / N | 0) - ti, (k % N) - tj);
    let it = 0;
    while (open.length && it++ < 20000) {
      let bi = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[bi][0]) bi = q;
      const [, cur] = open.splice(bi, 1)[0]; if (cur === goal) break;
      const ci = cur / N | 0, cj = cur % N;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= N || j >= N) continue; const k = i * N + j; if (!free[k]) continue;
        if (di && dj && (!free[ci * N + j] || !free[i * N + cj])) continue;
        const ng = g[cur] + (di && dj ? 1.414 : 1); if (ng < g[k]) { g[k] = ng; from[k] = cur; open.push([ng + hfun(k), k]); }
      }
    }
    if (from[goal] < 0 && goal !== start) return [[bx, bz]];
    const pts = []; for (let k = goal; k !== -1 && k !== start; k = from[k]) pts.push([toW(k / N | 0), toW(k % N)]); pts.reverse(); pts.push([bx, bz]);
    const out = []; let ax2 = ax, az2 = az, i = 0;   // atajos: saltar puntos mientras haya línea libre
    while (i < pts.length) { let j = pts.length - 1; while (j > i && !los(ax2, az2, pts[j][0], pts[j][1])) j--; out.push(pts[j]); [ax2, az2] = pts[j]; i = j + 1; }
    return out;
  }
  return { path, isFree, S, N, H, free };
}

// ---------------------------------------------------------------- rutinas: [peso, estación, animación, duración, etiqueta]
const ROUTINES = {
  varela: [[5, 'licuado:licuadora', 'inspect', [14, 24], 'Revisando qué módulo entra al licuado'], [4, 'licuado:tablero', 'holoStand', [12, 20], 'Repasando el tablero de piezas'],
    [2, 'archivo:estante', 'inspect', [10, 16], 'Buscando un resultado viejo en el Archivo'], [2, 'visit', 'talk', [10, 14], 'Charlando con'], [1, 'hall:cafe', 'pour', [6, 8], 'Sirviéndose café'], [1, 'mar:n', 'window', [10, 16], 'Mirando el mar (pensando)']],
  rios: [[5, 'mesa:desk', 'type', [16, 28], 'Analizando ráfagas en la Mesa'], [4, 'mesa:tank', 'inspect', [10, 18], 'Mirando el tanque de neuronas'], [3, 'mesa:consola', 'holoStand', [10, 16], 'Ajustando el protocolo de estímulo'],
    [2, 'finalspark:incubadora', 'inspect', [8, 14], 'Chequeando la incubadora'], [2, 'finalspark:desk', 'type', [12, 20], 'Leyendo el resumen de FinalSpark'], [1, 'hall:cafe', 'pour', [6, 8], 'Sirviéndose café'], [1, 'visit', 'talk', [8, 12], 'Charlando con']],
  quiroga: [[5, 'mapas:desk', 'type', [16, 28], 'Comparando mapas de EEG'], [4, 'mapas:holo', 'holoStand', [12, 18], 'Girando el mapa de cuero cabelludo'], [3, 'mapas:cabeza', 'inspect', [8, 14], 'Acomodando los electrodos'],
    [2, 'visit', 'talk', [10, 14], 'Charlando con'], [1, 'cuaderno:pizarra', 'pin', [8, 12], 'Anotando una idea en la pizarra'], [1, 'hall:cafe', 'pour', [6, 8], 'Sirviéndose café']],
  sosa: [[5, 'gusano:desk', 'type', [16, 28], 'Corriendo el circuito del gusano'], [4, 'gusano:microscopio', 'scope', [10, 18], 'Mirando el gusano al microscopio'], [3, 'gusano:placa', 'inspect', [8, 12], 'Revisando la placa'],
    [1, 'mar:o', 'window', [10, 14], 'Tomando aire en la baranda'], [2, 'visit', 'talk', [8, 12], 'Charlando con'], [1, 'hall:cafe', 'pour', [6, 8], 'Sirviéndose café']],
  brandt: [[5, 'archivo:desk', 'read', [16, 28], 'Auditando un resultado'], [3, 'archivo:estante2', 'pin', [8, 14], 'Archivando lo que no sirvió'], [3, 'cuaderno:pizarra', 'pin', [8, 12], 'Tachando una idea floja en la pizarra'],
    [2, 'visit', 'arms', [10, 14], 'Pidiéndole el criterio a'], [1, 'mar:e', 'window', [10, 14], 'Mirando el horizonte'], [1, 'hall:cafe', 'pour', [6, 8], 'Sirviéndose café']],
};
const HOME_DESK = { varela: 'licuado:tablero', rios: 'mesa:desk', quiroga: 'mapas:desk', sosa: 'gusano:desk', brandt: 'archivo:desk' };

export function makeCrew(scene, world, onEvent) {
  const nav = makeNav(world.obst), actors = {}, list = [];
  const assigned = {};   // id -> título de tarea en curso (del tablero)
  function add(sci, gltf, eye, idx) {
    const root = new THREE.Group(), hips = new THREE.Object3D(); root.add(hips);
    const LA = { hand: new THREE.Group() }, RA = { hand: new THREE.Group() }; hips.add(LA.hand, RA.hand);
    const p = { id: sci.id, sci, root, hips, LA, RA, props: {}, upright: [], eyes: [{ scale: { y: 1 } }], cur: { ...DEF }, vel: {}, pos: new THREE.Vector3(), heading: 0, ph: idx * 1.7, seated: false, seatH: .5, seatName: null, seat: null, kb: null,
      act: null, anim: 'stand', queue: [], walkPh: 0, spd: 0, blink: 2 + idx, status: 'Llegando', speak: 0, wave: 0, height: gltf.parser.json.extras.height || 1.75 };
    const cup = new THREE.Group(); const cm = new THREE.Mesh(new THREE.CylinderGeometry(.034, .028, .08, 12), new THREE.MeshStandardMaterial({ color: 0xfaf8f4, roughness: .45 })); cm.position.set(0, -.02, .04); cup.add(cm); RA.hand.add(cup); cup.visible = false; p.props.cup = cup; p.upright.push(cup);
    const tab = new THREE.Group(); const tm = new THREE.Mesh(new THREE.BoxGeometry(.2, .27, .012), new THREE.MeshStandardMaterial({ color: 0x1d1d24, roughness: .4 })); tm.position.set(0, -.02, .09); tm.rotation.x = -.5; tab.add(tm);
    const ts = new THREE.Mesh(new THREE.PlaneGeometry(.17, .23), new THREE.MeshBasicMaterial({ color: 0x56B4E9 })); ts.position.set(0, -.016, .1); ts.rotation.x = -.5; tab.add(ts); LA.hand.add(tab); tab.visible = false; p.props.tab = tab;
    const rig = attachAvatar(p, gltf, { eyeURL: eye, smile: .25 });
    p.rig = rig; p.headBone = rig.bones.head;
    const home = world.stations[HOME_DESK[sci.id]] || { x: 0, z: 5 };
    p.pos.set(home.stand ? home.stand.x : home.x, 0, home.stand ? home.stand.z : home.z + .6); p.heading = PI;
    scene.add(root); root.traverse(o => { o.userData.sci = sci.id; });
    actors[sci.id] = p; list.push(p); return p;
  }
  const plan = p => {
    let seat = p.seatName; const q = p.queue;
    const api = {
      at(st, anim, dur, label, prop) {
        if (st.seat) { if (seat !== st.name) { if (seat) q.push({ type: 'unsit' }); q.push({ type: 'walk', x: st.stand.x, z: st.stand.z, label }, { type: 'sit', st, label }); seat = st.name; } }
        else { if (seat) { q.push({ type: 'unsit' }); seat = null; } q.push({ type: 'walk', x: st.x, z: st.z, face: st.heading, label }); }
        q.push({ type: 'anim', name: anim, dur, label, prop }); return api;
      },
      do(anim, dur, label, prop) { q.push({ type: 'anim', name: anim, dur, label, prop }); return api; },
    }; return api;
  };
  const rnd = ([a, b]) => a + Math.random() * (b - a);
  function routine(p) {
    const P = plan(p), task = assigned[p.id];
    if (task && Math.random() < .6) { const st = world.stations[HOME_DESK[p.id]]; P.at(st, st.anim || 'type', 20 + Math.random() * 15, 'Trabajando en: ' + task); if (Math.random() < .2) P.do('eureka', 2, 'Trabajando en: ' + task); return; }
    const R = ROUTINES[p.id]; const tot = R.reduce((a, r) => a + r[0], 0); let x = Math.random() * tot, r = R[0]; for (const it of R) { x -= it[0]; if (x <= 0) { r = it; break; } }
    const [, key, anim, dur, label] = r;
    if (key === 'visit') {
      const others = list.filter(o => o !== p && !(o.act && o.act.type === 'walk') && !o.visitor); if (!others.length) return P.do('stand', 3, 'Pensando');
      const o = others[Math.random() * others.length | 0]; const ang = o.heading, vx = o.pos.x + Math.sin(ang) * .95, vz = o.pos.z + Math.cos(ang) * .95;
      const tgt = nav.isFree(vx, vz) ? [vx, vz] : [o.pos.x + .9, o.pos.z + .6];
      p.queue.push({ type: 'walk', x: tgt[0], z: tgt[1], lookAt: o, label: 'Yendo a ver a ' + o.sci.nombre.split(' ').slice(-1)[0] });
      p.queue.push({ type: 'anim', name: anim, dur: rnd(dur), label: label + ' ' + o.sci.nombre.split(' ').slice(-1)[0], peer: o });
      if (Math.random() < .5) p.queue.push({ type: 'anim', name: 'listen', dur: 4, label: label + ' ' + o.sci.nombre.split(' ').slice(-1)[0], peer: o });
      return;
    }
    const st = world.stations[key]; if (!st) return P.do('stand', 3, 'Pensando');
    P.at(st, anim, rnd(dur), label, anim === 'pour' ? null : null);
    if (anim === 'pour') P.do('sip', 8, 'Tomando un café', 'cup');
    if (Math.random() < .18) P.do(p.seated || st.seat ? 'think' : 'stretch', 3, label);
  }
  function setProp(p, name) { for (const k in p.props) p.props[k].visible = k === name; p.prop = name; p.propHand = name === 'tab' ? 'L' : 'R'; }
  function start(p, a) {
    a.t = 0;
    if (a.type === 'walk') { a.path = nav.path(p.pos.x, p.pos.z, a.x, a.z); a.i = 0; p.status = a.label ? (a.label.startsWith('Yendo') ? a.label : 'Caminando · ' + a.label.toLowerCase()) : 'Caminando'; }
    if (a.type === 'sit') { a.from = p.pos.clone(); a.toV = new THREE.Vector3(a.st.x, 0, a.st.z); p.seatName = a.st.name; p.seat = a.st.name; p.seated = true; p.seatH = a.st.seatH || .5; p.kb = a.st.kb; p.faceGoal = a.st.heading; }
    if (a.type === 'unsit') { const st = p.seatSt; a.from = p.pos.clone(); a.toV = new THREE.Vector3(p.standX, 0, p.standZ); p.seated = false; p.seatName = null; }
    if (a.type === 'sit') { p.seatSt = a.st; p.standX = a.st.stand.x; p.standZ = a.st.stand.z; }
    if (a.type === 'anim') { setProp(p, a.prop || null); if (a.label && a.label !== p.status) { p.status = a.label; onEvent && onEvent(p, a.label); } if (a.peer) { a.peer.visitor = p; } }
    else setProp(p, null);
  }
  const q1 = new THREE.Quaternion();
  function step(p, dt, T) {
    let a = p.act;
    if (p.hold && (!a || a.type !== 'walk' || a.done)) { if (!a || a.name !== 'hold') { p.act = a = { type: 'anim', name: 'hold', dur: 1e9, t: 0 }; } }
    if (!p.hold && a && a.name === 'hold') a.done = true;
    if (!a || a.done) { if (a && a.peer && a.peer.visitor === p) a.peer.visitor = null; a = p.queue.shift(); if (!a) { routine(p); a = p.queue.shift(); } if (!a) a = { type: 'anim', name: p.seated ? 'idleSit' : 'stand', dur: 2 }; p.act = a; start(p, a); }
    a.t += dt; let anim = p.seated ? 'idleSit' : 'stand';
    if (a.type === 'walk' && !a.done) {
      anim = 'walk'; const tg = a.path[a.i]; if (!tg) { a.done = true; } else {
        const dx = tg[0] - p.pos.x, dz = tg[1] - p.pos.z, d = Math.hypot(dx, dz);
        const sp = (p.spd = Math.min(1.05, (p.spd || 0) + 2.4 * dt, a.i >= a.path.length - 1 ? Math.max(.3, d * 2.4) : 9)) * dt;
        if (d <= sp || d < .012) { p.pos.x = tg[0]; p.pos.z = tg[1]; a.i++; if (a.i >= a.path.length) { a.done = true; if (a.face !== undefined) p.faceGoal = a.face; if (a.lookAt) p.faceGoal = Math.atan2(a.lookAt.pos.x - p.pos.x, a.lookAt.pos.z - p.pos.z); } }
        else { p.pos.x += dx / d * sp; p.pos.z += dz / d * sp; p.faceGoal = Math.atan2(dx, dz); }
        p.walkPh += dt * 7.2;
      }
    } else if (a.type === 'sit' || a.type === 'unsit') {
      const k = clamp(a.t / 1.1, 0, 1), e = k * k * (3 - 2 * k); p.pos.lerpVectors(a.from, a.toV, e); if (k >= 1) a.done = true;
    } else if (a.type === 'anim') {
      anim = a.name === 'hold' ? (p.seated ? 'idleSit' : 'stand') : a.name; if (a.t >= a.dur) a.done = true; if (SEATED.has(anim) && !p.seated) anim = 'stand';
      if (a.peer) { const o = a.peer; p.lookY = clamp(wrap(Math.atan2(o.pos.x - p.pos.x, o.pos.z - p.pos.z) - p.heading), -1.1, 1.1); }
    }
    if (anim !== 'walk') p.spd = 0;
    // si alguien vino a hablarle, lo mira
    if (p.visitor && anim !== 'walk') { const o = p.visitor; p.lookY = clamp(wrap(Math.atan2(o.pos.x - p.pos.x, o.pos.z - p.pos.z) - p.heading), -1.1, 1.1); }
    else if (!(a.peer)) p.lookY = 0;
    const t = { ...DEF }; p.mouthOn = 0; p.mouthWide = null; p.grin = 0; ANIM[anim](t, p, T + p.ph); p.anim = anim;
    if (p.visitor && anim !== 'walk' && !p.seated && anim !== 'talk') t.hy = p.lookY * .85;
    if (p.speak > 0) { p.speak -= dt; p.mouthOn = 1; if (anim !== 'talk' && anim !== 'present' && !p.seated) { t.RsX = -.75 + s(T * 1.05) * .14; t.RsZ = .2; t.ReX = -1.3 + s(T * 1.6) * .2; } }
    if (p.wave > 0) { p.wave -= dt; ANIM.wave(t, p, T); }
    else if (p.selected && anim !== 'walk') { t.hy = clamp(p.camY || 0, -1, 1) * .75 + t.hy * .25; t.hx = Math.min(t.hx, .05); }
    const w = anim === 'walk' ? 12 : 7.5; for (const j in t) { const e = Math.exp(-w * dt), d = p.cur[j] - t[j], vv = p.vel[j] || 0, k2 = (vv + w * d) * dt; p.vel[j] = (vv - w * k2) * e; p.cur[j] = t[j] + (d + k2) * e; }
    if (p.faceGoal !== undefined) { const d = wrap(p.faceGoal - p.heading); p.heading += d * (1 - Math.exp(-5 * dt)); }
    p.root.position.copy(p.pos); p.root.rotation.y = p.heading;
    p.blink -= dt; const bl = p.blink < .12; if (p.blink < 0) p.blink = 2 + Math.random() * 4; p.eyes[0].scale.y = bl ? .12 : 1;
    p.rig.update(dt, T);
    if (p.prop && p.upright.includes(p.props[p.prop])) { p.root.updateMatrixWorld(true); const o = p.props[p.prop]; o.parent.getWorldQuaternion(q1); o.quaternion.copy(q1.invert()); }
  }
  return {
    actors, list, nav, add,
    update(dt, T) { for (const p of list) step(p, dt, T); },
    assign(map) { for (const k in assigned) delete assigned[k]; Object.assign(assigned, map); },
    hold(id, on) { const p = actors[id]; if (p) p.hold = on; },
    busy(id) { const p = actors[id]; return !!p && ['type', 'read', 'write', 'holoStand', 'inspect', 'scope'].includes(p.anim); },
  };
}
