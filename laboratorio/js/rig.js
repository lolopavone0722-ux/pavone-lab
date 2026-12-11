// Esqueleto vivo de los científicos (mismo motor que la Oficina de Fichazo).
// Personajes reales: cuerpo con huesos. La pose de brazos, torso y cabeza sale de los mismos canales que usa la simulación;
// las piernas van con cinemática inversa (los pies quedan apoyados y no patinan), las manos bajan al teclado,
// y todo pasa por resortes para que no haya tirones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
export function loadAvatar(id, base = 'avatars/') {
  return new Promise((res, rej) => loader.load(base + id + '.glb', g => res({ gltf: g, eye: base + id + '_eye.png' }), undefined, rej));
}

const v3 = (a = 0, b = 0, c = 0) => new THREE.Vector3(a, b, c), Qn = () => new THREE.Quaternion();
const AX = v3(1, 0, 0), AY = v3(0, 1, 0), TAU = Math.PI * 2;
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = Qn(), _q2 = Qn(), _a = v3(), _x = v3(), _y = v3(), _z = v3();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
class Spring { constructor(x = 0) { this.x = x; this.v = 0; } to(t, w, dt) { const e = Math.exp(-w * dt), d = this.x - t, k = (this.v + w * d) * dt; this.v = (this.v - w * k) * e; this.x = t + (d + k) * e; return this.x; } }
// giro del antebrazo (palma hacia abajo > 0) y cierre de dedos según lo que hace
const PRON = { type: [.95, .95], write: [.8, .7], read: [.4, .4], holo: [.5, .6], polish: [.8, .9], pin: [.3, .6], talk: [-.25, -.4], present: [-.2, -.4], idleSit: [.55, .55], listen: [.5, .5], inspect: [.2, .2], scope: [.2, .2] };
const ROT = { arms: [1.15, 1.05], idleSit: [.35, .35], listen: [.3, .3], read: [.2, .2], think: [.5, .1] };   // giro del brazo hacia adentro (cruzar brazos, manos en la falda)
const FINGERS = ['index', 'middle', 'ring', 'pinky'], FK = [.8, .95, 1.08, 1.2], JK = [0, .75, 1.05, .7];

export function attachAvatar(p, gltf, opt = {}) {
  const model = gltf.scene, ex = gltf.parser.json.extras, B = {}, sc = ex.height / 1.79;
  model.traverse(o => {
    if (ex.heads[o.name]) B[o.name] = o;
    if (!o.isMesh) return;
    o.geometry.computeVertexNormals(); o.material.flatShading = false; o.material.needsUpdate = true; o.castShadow = o.material.name !== 'glass'; o.receiveShadow = false; o.frustumCulled = false; o.raycast = () => { };
    if (o.material.name === 'skin') { o.material.emissive = new THREE.Color(0x3a1208); o.material.emissiveIntensity = .1; }
    if (o.material.name === 'eye' && opt.eyeURL) { const img = new Image(); img.onload = () => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; o.material.map = t; o.material.needsUpdate = true; }; img.src = opt.eyeURL; }
  });
  const Hd = n => v3(...ex.heads[n]), xs = k => Math.sign(ex.heads['upperarm_' + k][0]);
  const KL = xs('l') < 0 ? 'l' : 'r', KR = KL === 'l' ? 'r' : 'l', SIDE = { L: { k: KL, s: -1 }, R: { k: KR, s: 1 } };   // la "L" de la simulación está en −x
  const basis = (x, y, z, out) => out.setFromRotationMatrix(_m.makeBasis(x, y, z));
  // bases anatómicas en reposo: y = −hueso, x = eje de la bisagra (rodilla +x, codo −x)
  const RI = {}, len = {};
  const mk = (name, dir, hinge, sign) => { const y = dir.clone().negate(), x = hinge.clone().multiplyScalar(sign); x.addScaledVector(y, -x.dot(y)).normalize(); RI[name] = basis(x, y, v3().crossVectors(x, y), Qn()).invert(); };
  for (const k of ['l', 'r']) {
    const du = Hd('lowerarm_' + k).sub(Hd('upperarm_' + k)), dl = Hd('hand_' + k).sub(Hd('lowerarm_' + k)); len['ua' + k] = du.length(); len['la' + k] = dl.length(); du.normalize(); dl.normalize();
    const n = v3().crossVectors(du, dl).normalize(); mk('upperarm_' + k, du, n, -1); mk('lowerarm_' + k, dl, n, -1);
    const dt = Hd('calf_' + k).sub(Hd('thigh_' + k)), dc = Hd('foot_' + k).sub(Hd('calf_' + k)); len['th' + k] = dt.length(); len['ca' + k] = dc.length(); dt.normalize(); dc.normalize();
    const nk = v3().crossVectors(dt, dc); if (nk.length() < .02 || nk.x < 0) nk.copy(AX); nk.normalize(); mk('thigh_' + k, dt, nk, 1); mk('calf_' + k, dc, nk, 1);
  }
  const off = {}; for (const n in B) { const par = B[n].parent && B[n].parent.name; if (ex.heads[par]) off[n] = Hd(n).sub(Hd(par)); }
  // el muñeco de control queda invisible (sirve para tocar al personaje) y lo que lleva en la mano pasa al modelo
  const propSet = new Set(Object.values(p.props));
  const hide = o => { if (propSet.has(o)) return; if (o.isMesh) o.visible = false; o.children.forEach(hide); }; hide(p.hips);
  for (const key of ['L', 'R']) {
    const k = SIDE[key].k, hand = key === 'L' ? p.LA.hand : p.RA.hand, holder = new THREE.Object3D(); B['hand_' + k].add(holder);
    holder.position.copy(Hd('middle_01_' + k).sub(Hd('hand_' + k)).multiplyScalar(.75)); holder.quaternion.copy(RI['lowerarm_' + k]).invert();
    [...hand.children].forEach(c => { if (propSet.has(c)) holder.add(c); });
  }
  p.root.add(model);
  const morphMeshes = []; model.traverse(o => { if (o.isMesh && o.morphTargetDictionary) morphMeshes.push(o); });
  const setMorph = (name, v) => { for (const m of morphMeshes) { const i = m.morphTargetDictionary[name]; if (i !== undefined) m.morphTargetInfluences[i] = v; } };
  // dedos: bisagra perpendicular al dedo, cerrando hacia la palma (en reposo las palmas miran hacia abajo)
  const hinge = {};
  for (const k of ['l', 'r']) { const kd = Hd('index_01_' + k).sub(Hd('pinky_01_' + k)).normalize(), f = Hd('middle_02_' + k).sub(Hd('middle_01_' + k)).normalize(); if (_a.crossVectors(kd, f).y > 0) kd.negate(); hinge[k] = kd; }

  const QC = {};
  const set = (name, q) => { const b = B[name]; if (!b) return; (QC[name] || (QC[name] = Qn())).copy(q); const par = QC[b.parent.name]; if (par) b.quaternion.copy(_q2.copy(par).invert()).multiply(q); else b.quaternion.copy(q); };
  const restPel = Hd('pelvis'), aH = ex.heads['foot_' + KL][1], stride = 1.16 * sc, BETA = .6, heel = .055 * sc, ballz = .125 * sc, half = .08 * sc, stW = .1 * sc;
  const st = { sit: new Spring(p.seated ? 1 : 0), walk: new Spring(0), pelY: new Spring(restPel.y), type: new Spring(0), blink: new Spring(.1), mouth: new Spring(0), grin: new Spring(.28), eyeX: new Spring(0), eyeY: new Spring(0), proL: new Spring(0), proR: new Spring(0), rotL: new Spring(0), rotR: new Spring(0), curlL: new Spring(.32), curlR: new Spring(.32), ball: { l: new Spring(0), r: new Spring(0) } };
  let phase = p.ph * 2, lastX = p.pos.x, lastZ = p.pos.z, gazeT = 0, gzx = 0, gzy = 0;
  const gL = { x: 0, y: 0, z: 0, a: 0 }, gR = { x: 0, y: 0, z: 0, a: 0 }, fL = { x: 0, y: 0, z: 0, a: 0 }, fR = { x: 0, y: 0, z: 0, a: 0 }, f0 = {}, f1 = {};
  const stance = (u, o) => {      // tobillo y cabeceo del pie apoyado: entra de talón, queda plano, despega sobre la punta
    const zg = stride * BETA / 2 - stride * u; let a = 0, y = aH, z = zg;
    if (u < .12) { a = -.3 * (1 - sstep(u / .12)); y = aH * Math.cos(a) - heel * Math.sin(a); z = zg - heel + aH * Math.sin(a) + heel * Math.cos(a); }
    else if (u > .36) { a = .8 * Math.pow(sstep((u - .36) / (BETA - .36)), 1.4); y = aH * Math.cos(a) + ballz * Math.sin(a); z = zg + ballz + aH * Math.sin(a) - ballz * Math.cos(a); }
    o.y = y; o.z = z; o.a = a;
  };
  const gait = (u, sgn, o) => {
    if (u < BETA) stance(u, o);
    else { const s = (u - BETA) / (1 - BETA), s2 = s * s, s3 = s2 * s, m = -stride * (1 - BETA); stance(BETA, f0); stance(0, f1);
      o.z = (2 * s3 - 3 * s2 + 1) * f0.z + (s3 - 2 * s2 + s) * m + (-2 * s3 + 3 * s2) * f1.z + (s3 - s2) * m * .4;
      o.y = lerp(f0.y, f1.y, sstep(s)) + .052 * sc * Math.sin(Math.PI * s) * (1 - .45 * s); o.a = lerp(f0.a, f1.a, sstep(s * 1.6)); }
    o.x = sgn * half;
  };
  const pPel = v3(), hip = v3(), ank = v3(), pole = v3(), d = v3(), uD = v3(), lD = v3(), nrm = v3(), knee = v3(), tgt = v3(), sh = v3();
  const qP = Qn(), qC = Qn(), qH = Qn(), qU = Qn(), qLw = Qn(), qA = Qn(), qB = Qn(), qHd = Qn(), qF = Qn(), qT = Qn();
  const frame = (hingeSign, dir, out) => basis(_x.copy(nrm).multiplyScalar(hingeSign), _y.copy(dir).negate(), _z.crossVectors(_x, _y), out);
  const jpos = (name, out) => { if (name === 'pelvis') return out.copy(pPel); const par = B[name].parent.name; jpos(par, out); return out.add(_a.copy(off[name]).applyQuaternion(QC[par])); };
  function solve(from, to, L1, L2, px, py, pz) {   // triángulo de dos huesos: deja uD, lD y nrm
    d.copy(to).sub(from); const c = Math.min(d.length(), (L1 + L2) * .998); d.normalize();
    pole.set(px, py, pz); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const cs = clamp((L1 * L1 + c * c - L2 * L2) / (2 * L1 * c), -1, 1), sn = Math.sqrt(1 - cs * cs);
    uD.copy(d).multiplyScalar(cs).addScaledVector(pole, sn); knee.copy(from).addScaledVector(uD, L1); lD.copy(from).addScaledVector(d, c).sub(knee).normalize(); nrm.crossVectors(pole, d).normalize();
  }
  function update(dt, T) {
    if (!(dt > 0)) return; dt = Math.min(dt, .1);
    const u = p.cur, act = p.act, walking = !!(act && act.type === 'walk' && !act.done), anim = p.anim || 'stand';
    const dist = Math.hypot(p.pos.x - lastX, p.pos.z - lastZ); lastX = p.pos.x; lastZ = p.pos.z;
    if (walking) phase += TAU * Math.min(dist, .2) / stride;               // la fase del paso va con la distancia: los pies no patinan
    const wS = st.sit.to(p.seated ? 1 : 0, 4.5, dt), wW = st.walk.to(walking ? 1 : 0, 8, dt), uL = (phase / TAU) % 1, uR = (uL + .5) % 1;
    gait(uL, -1, gL); gait(uR, 1, gR);
    const sitZ = len['th' + KL] * .93 + (anim === 'sofa' ? .07 : 0);
    for (const [g, sgn, o, e] of [[gL, -1, fL, .03], [gR, 1, fR, -.02]]) {
      o.x = lerp(lerp(sgn * stW, g.x, wW), sgn * stW * .95, wS); o.y = lerp(lerp(aH, g.y, wW), aH, wS); o.z = lerp(lerp(0, g.z, wW), sitZ + e, wS); o.a = lerp(lerp(0, g.a, wW), 0, wS);
    }
    // pelvis: balanceo lento al estar parado; al caminar se corre hacia el pie de apoyo, gira y bascula
    const hb = clamp((.9 - u.hipsY) / Math.max(.05, .9 - p.seatH), 0, 1), sw = Math.sin(TAU * uL - .1 * Math.PI);
    const swx = .014 * sc * Math.sin(T * .23 + p.ph * 2.1) * (1 - wW) * (1 - wS), yawP = .08 * Math.cos(TAU * uL) * wW, rollP = -.045 * sw * wW + 1.6 * swx;
    qP.setFromEuler(_e.set(.03 * wW, yawP, rollP, 'YXZ'));
    let py = lerp(restPel.y, p.seatH - .041 + .1 * sc, hb); const px = swx - .02 * sc * sw * wW;
    for (const [k, o, uu] of [[KL, fL, uL], [KR, fR, uR]]) {       // ninguna pierna apoyada más larga de lo que es (la que va en el aire recién cuenta al llegar)
      _a.copy(off['thigh_' + k]).applyQuaternion(qP); const dx = o.x - (px + _a.x), dz = o.z - _a.z, Lm = (len['th' + k] + len['ca' + k]) * .992;
      const air = uu < BETA ? 0 : (1 - sstep(((uu - BETA) / (1 - BETA) - .6) / .4)) * wW;
      py = Math.min(py, o.y + Math.sqrt(Math.max(0, Lm * Lm - dx * dx - dz * dz)) - _a.y + air * .15);
    }
    py = st.pelY.to(py, 26, dt); pPel.set(restPel.x + px, py, restPel.z); B.pelvis.position.copy(pPel); set('pelvis', qP);
    // torso y cabeza
    const breath = Math.sin(T * 1.55 + p.ph), trans = Math.sin(Math.PI * clamp(wS, 0, 1));
    qC.setFromEuler(_e.set(u.lean + .05 * wW + .3 * trans + .008 * breath, u.twist - .7 * yawP, -.5 * rollP, 'YXZ'));
    set('spine_01', _q.copy(qP).slerp(qC, .34)); set('spine_02', _q.copy(qP).slerp(qC, .67)); set('spine_03', qC);
    qH.setFromEuler(_e.set(u.hx - .25 * trans, u.hy, u.hz, 'YXZ')); qT.copy(qC).multiply(qH); qT.slerp(qH, .55 * wW);
    set('neck_01', _q.copy(qC).slerp(qT, .45)); set('head', qT);
    for (const key of ['L', 'R']) { const s = SIDE[key].s; set('clavicle_' + SIDE[key].k, _q.copy(qC).multiply(_q2.setFromAxisAngle(_z.set(0, 0, 1), s * .012 * (1 + breath)))); }
    // piernas
    for (const [k, sgn, o] of [[KL, -1, fL], [KR, 1, fR]]) {
      jpos('thigh_' + k, hip); ank.set(o.x, o.y, o.z); solve(hip, ank, len['th' + k], len['ca' + k], sgn * .12, .1, 1);
      set('thigh_' + k, frame(1, uD, qA).multiply(RI['thigh_' + k])); set('calf_' + k, frame(1, lD, qB).multiply(RI['calf_' + k]));
      qF.setFromEuler(_e.set(o.a, sgn * .12, 0, 'YXZ')); set('foot_' + k, qF);
      const flat = st.ball[k].to(o.a > .02 && wW > .5 ? 1 : 0, 14, dt); set('ball_' + k, _q.copy(qF).slerp(_q2.setFromAxisAngle(AY, sgn * .12), flat));
    }
    // brazos
    const typing = anim === 'type' && p.kb && p.seated && p.seatName === p.seat, wT = st.type.to(typing ? 1 : 0, 5, dt);
    for (const key of ['L', 'R']) {
      const k = SIDE[key].k, s = SIDE[key].s; let sX = u[key + 'sX'], sZ = u[key + 'sZ'], eX = u[key + 'eX'];
      if (wW > .001) { const cw = Math.cos(TAU * (key === 'L' ? uR : uL)); sX = lerp(sX, -.07 - .27 * cw, wW); eX = lerp(eX, -.28 - .2 * (.5 + .5 * cw), wW); sZ = lerp(sZ, .07, wW); }
      const psi = st['pro' + key].to((PRON[anim] ? PRON[anim][key === 'L' ? 0 : 1] : 0) * (1 - wW), 6, dt);
      const rho = st['rot' + key].to((ROT[anim] ? ROT[anim][key === 'L' ? 0 : 1] : 0) * (1 - wW), 6, dt);
      qU.copy(qC).multiply(_q.setFromEuler(_e.set(sX, 0, s * sZ, 'XYZ'))).multiply(_q.setFromAxisAngle(AY, -s * rho)); qLw.copy(qU).multiply(_q.setFromAxisAngle(AX, eX));
      qA.copy(qU).multiply(RI['upperarm_' + k]); qB.copy(qLw).multiply(_q.setFromAxisAngle(AY, -s * psi * .5)).multiply(RI['lowerarm_' + k]); qHd.copy(qLw).multiply(_q.setFromAxisAngle(AY, -s * psi)).multiply(RI['lowerarm_' + k]);
      if (wT > .002) {        // manos al teclado
        jpos('upperarm_' + k, sh); const ch = Math.cos(-p.heading), shh = Math.sin(-p.heading), wx = p.kb.x - p.pos.x, wz = p.kb.z - p.pos.z;
        tgt.set(wx * ch + wz * shh + s * .1 * sc + .008 * Math.sin(T * .7 + s), p.kb.y + .04, -wx * shh + wz * ch - .06);
        solve(sh, tgt, len['ua' + k], len['la' + k], s * .55, -1, -.35);
        qA.slerp(frame(-1, uD, _q).multiply(RI['upperarm_' + k]), wT); frame(-1, lD, qF);
        qB.slerp(_q.copy(qF).multiply(_q2.setFromAxisAngle(AY, -s * psi * .5)).multiply(RI['lowerarm_' + k]), wT); qHd.slerp(_q.copy(qF).multiply(_q2.setFromAxisAngle(AY, -s * psi)).multiply(RI['lowerarm_' + k]), wT);
      }
      set('upperarm_' + k, qA); set('lowerarm_' + k, qB); set('hand_' + k, qHd);
      const grip = p.prop && p.props[p.prop] && p.props[p.prop].visible && (p.propHand || 'R') === key;
      const c = st['curl' + key].to(grip ? .95 : typing ? .5 : (anim === 'talk' || anim === 'present') ? .16 : .32, 8, dt), h = hinge[k];
      for (let fi = 0; fi < 4; fi++) { const tap = wT * .22 * Math.pow(Math.max(0, Math.sin(T * (10 + fi * 2.3 + (key === 'L' ? 0 : 1.3)) + fi * 1.7 + p.ph)), 3);
        for (let n = 1; n <= 3; n++) { const b = B[FINGERS[fi] + '_0' + n + '_' + k]; if (b) b.quaternion.setFromAxisAngle(h, c * JK[n] * FK[fi] + (n === 1 ? tap : n === 2 ? tap * .5 : 0)); } }
    }
    // cara: parpadeo suave, boca al hablar, mirada
    setMorph('blink', st.blink.to(p.eyes[0].scale.y < .5 ? 1 : .08, 40, dt));
    const talkT = p.mouthOn ? clamp(.1 + .5 * Math.max(0, Math.sin(T * 15.1 + p.ph)) * (.55 + .45 * Math.sin(T * 2.3 + 1.7 * p.ph)) + .16 * Math.max(0, Math.sin(T * 9.7 + 2)), 0, .85) : 0;
    setMorph('mouthOpen', st.mouth.to(p.mouthWide != null ? Math.max(p.mouthWide, talkT) : talkT, p.mouthWide != null ? 9 : 26, dt)); setMorph('smile', st.grin.to((opt.smile ?? .28) + .08 * Math.sin(T * .31 + p.ph) + (p.mouthOn ? .06 : 0) + (p.grin || 0), 6, dt));
    gazeT -= dt; if (gazeT < 0) { gazeT = .9 + Math.random() * 2.6; gzx = (Math.random() - .5) * .34; gzy = (Math.random() - .5) * .12; }
    const look = p.selected || p.mouthOn, ey = st.eyeX.to(look ? clamp((p.camY || 0) - u.hy, -.4, .4) * .6 : gzx, 30, dt), ep = st.eyeY.to(look ? 0 : gzy, 30, dt);
    _q.setFromEuler(_e.set(ep, ey, 0, 'YXZ')); if (B.eye_l) { B.eye_l.quaternion.copy(_q); B.eye_r.quaternion.copy(_q); }
  }
  return { id: ex.id, model, bones: B, update, setMorph, scale: sc, restPel, len, side: SIDE };
}
