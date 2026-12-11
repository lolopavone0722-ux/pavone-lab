// Capa "taller de alta tecnología": edificio vidriado que encierra los laboratorios, techo con anillo de luz,
// piso pulido, pantallas holográficas, racks, osciloscopios, centrífuga, tanque criogénico, brazo robótico
// y un cerebro holográfico sobre el licuado. Todo es decorado: los datos viven en data.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS } from './data.js';

export const ENC = 11.2;   // apotema del edificio (la caminata queda adentro)
const CY = 0x35d5ff;
const std = (c, r = .5, m = .3, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
const glowM = (c, i = 2) => new THREE.MeshStandardMaterial({ color: 0x03070b, emissive: c, emissiveIntensity: i, roughness: .4, toneMapped: true });
const add = (geo, mat, p, x = 0, y = 0, z = 0, sh = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh; m.receiveShadow = true; p.add(m); return m; };
function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export function addStark(scene, W, R) {
  const tick = f => W.tick.push(f);
  const metal = std(0x9aa8b5, .28, .9), dark = std(0x141c24, .35, .7), graphite = std(0x262f38, .4, .6);
  W.shell = [];

  // ---------------- piso pulido con grilla de luz
  const gridT = tex(1024, 1024, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    for (let i = 0; i <= 16; i++) { x.strokeStyle = i % 4 ? 'rgba(53,213,255,.10)' : 'rgba(53,213,255,.45)'; x.lineWidth = i % 4 ? 1.5 : 3; x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); }
  });
  gridT.wrapS = gridT.wrapT = THREE.RepeatWrapping; gridT.repeat.set(5.5, 5.5);
  const octS = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2, r = ENC / Math.cos(Math.PI / 8); const x = Math.cos(a) * r, z = Math.sin(a) * r; i ? octS.lineTo(x, z) : octS.moveTo(x, z); }
  const fg = new THREE.ShapeGeometry(octS); fg.rotateX(Math.PI / 2); fg.scale(1, 1, 1);
  const pa = fg.attributes.position, ua = fg.attributes.uv; for (let i = 0; i < pa.count; i++) ua.setXY(i, pa.getX(i) / 22 + .5, pa.getZ(i) / 22 + .5);
  const floor = add(fg, new THREE.MeshStandardMaterial({ color: 0x1a2530, roughness: .16, metalness: .55, emissive: 0xffffff, emissiveMap: gridT, emissiveIntensity: .55, side: THREE.DoubleSide }), scene, 0, .012, 0, false);
  W.lamps.push({ material: floor.material, base: .55 });

  // ---------------- edificio: 8 paños (zócalo de metal + vidrio alto + parantes con luz), puerta al sur
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xaee6ff, transparent: true, opacity: .085, roughness: .04, metalness: .1, transmission: 0, depthWrite: false, side: THREE.DoubleSide });
  const H = 4.2, rv = ENC / Math.cos(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2, b = (i + 1.5) / 8 * Math.PI * 2;
    const A = new THREE.Vector3(Math.cos(a) * rv, 0, Math.sin(a) * rv), B = new THREE.Vector3(Math.cos(b) * rv, 0, Math.sin(b) * rv);
    const C = A.clone().add(B).multiplyScalar(.5), L = A.distanceTo(B), n = C.clone().setY(0).normalize();
    const g = new THREE.Group(); g.position.copy(C); g.lookAt(C.clone().add(n)); scene.add(g);
    const mats = [];
    const door = i === 1;   // lado sur: entrada desde el muelle
    const pm = graphite.clone(); pm.transparent = true; mats.push(pm);
    const gm = glass.clone(); mats.push(gm);
    const fm = metal.clone(); fm.transparent = true; mats.push(fm);
    const lm = glowM(CY, 2.2); lm.transparent = true; mats.push(lm);
    if (door) {
      for (const s of [-1, 1]) { add(new THREE.BoxGeometry(L / 2 - 1.3, .9, .18), pm, g, s * (L / 4 + .65), .45, 0); add(new THREE.BoxGeometry(L / 2 - 1.3, H - .9, .05), gm, g, s * (L / 4 + .65), .9 + (H - .9) / 2, 0, false); }
      add(new THREE.BoxGeometry(2.6, .3, .3), fm, g, 0, 3.0, 0); for (const s of [-1, 1]) add(new THREE.BoxGeometry(.16, 3.0, .3), fm, g, s * 1.3, 1.5, 0);
      add(new THREE.BoxGeometry(2.3, .05, .05), lm, g, 0, 2.82, -.16, false);
      add(new THREE.BoxGeometry(2.6, H - 3.15, .05), gm, g, 0, 3.15 + (H - 3.15) / 2, 0, false);
    } else {
      add(new THREE.BoxGeometry(L, .9, .18), pm, g, 0, .45, 0);
      add(new THREE.BoxGeometry(L, H - .9, .05), gm, g, 0, .9 + (H - .9) / 2, 0, false);
      add(new THREE.BoxGeometry(L, .04, .04), lm, g, 0, .92, -.1, false);
    }
    const nM = Math.round(L / 1.6); for (let k = 0; k <= nM; k++) { const x = -L / 2 + k * L / nM; if (door && Math.abs(x) < 1.5) continue; add(new THREE.BoxGeometry(.08, H, .12), fm, g, x, H / 2, 0); }
    add(new THREE.BoxGeometry(L + .1, .18, .26), fm, g, 0, H, 0); add(new THREE.BoxGeometry(L, .04, .04), lm, g, 0, H - .12, -.14, false);
    W.shell.push({ c: C, n, mats: mats.map(m => ({ m, o: m.opacity })), k: 1 });
    W.lamps.push({ material: lm, base: 2.2 });
  }
  // techo abierto: anillo, vigas y el "reactor" de luz en el centro
  const ringY = H + .1;
  const ring = add(new THREE.TorusGeometry(2.2, .07, 10, 80), glowM(CY, 1.8), scene, 0, ringY + .5, -1.2, false); ring.rotation.x = Math.PI / 2;
  const ring2 = add(new THREE.TorusGeometry(1.6, .03, 8, 64), glowM(0xffffff, 2.5), scene, 0, ringY + .5, -1.2, false); ring2.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(2.4, 2.4, .12, 48, 1, true), metal, scene, 0, ringY + .5, -1.2, false);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const cab = add(new THREE.CylinderGeometry(.012, .012, 3), metal, scene, Math.cos(a) * 2.3, ringY + 2.0, -1.2 + Math.sin(a) * 2.3, false); cab.rotation.z = Math.cos(a) * .25; cab.rotation.x = -Math.sin(a) * .25; }
  tick((dt, T) => { ring.material.emissiveIntensity = 1.6 + Math.sin(T * 1.3) * .4; ring2.rotation.z = T * .4; });
  

  // ---------------- tabiques laterales de vidrio en cada módulo
  const frameM = std(0x3a4a58, .35, .8);
  for (const id in W.salas) {
    if (id === 'hall') continue; const g = W.salas[id];
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(.05, 2.4, 1.7), new THREE.MeshPhysicalMaterial({ color: 0xaee6ff, transparent: true, opacity: .13, roughness: .04, depthWrite: false }), g, s * 2.4, 1.2, -1.1, false);
      add(new THREE.BoxGeometry(.1, 2.5, .1), frameM, g, s * 2.4, 1.25, -.25); add(new THREE.BoxGeometry(.1, .1, 1.75), frameM, g, s * 2.4, 2.45, -1.1);
      W.obst.push([g.position.x + s * 2.4 - .08, g.position.z - 1.95, g.position.x + s * 2.4 + .08, g.position.z - .25]);
    }
    // lámpara anillo sobre cada módulo
    const lr = add(new THREE.TorusGeometry(.55, .025, 8, 56), glowM(0xdff6ff, 1.1), g, 0, 3.3, 0, false); lr.rotation.x = Math.PI / 2;
    W.lamps.push({ material: lr.material, base: 1.1 });
  }

  // ---------------- pantallas holográficas
  function holo(parent, x, y, z, w, h, S, ry = 0, tint = CY) {
    const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; parent.add(grp);
    const m = new THREE.MeshBasicMaterial({ map: S.t, color: 0xffffff, transparent: true, opacity: .92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    add(new THREE.PlaneGeometry(w, h), m, grp, 0, 0, 0, false);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h)), new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: .9, toneMapped: false })); grp.add(edge);
    const back = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: .05, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), grp, 0, 0, -.01, false);
    const ph = Math.random() * 6; tick((dt, T) => { grp.position.y = y + Math.sin(T * .9 + ph) * .02; m.opacity = .8 + Math.sin(T * 7 + ph) * .04 + (Math.random() < .004 ? -.4 : 0); });
    return grp;
  }
  function screen(kind, col) { const c = document.createElement('canvas'); c.width = 512; c.height = 300; const x = c.getContext('2d'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x, t, kind, col, k: Math.random(), holo: true }; }
  const holoScreen = (id, kind, col, parent, x, y, z, w, h, ry = 0) => { const S = screen(kind, col); (W.screens[id] = W.screens[id] || []).push(S); return holo(parent, x, y, z, w, h, S, ry, new THREE.Color(col)); };

  // ---------------- instrumentos
  function rack(g, x, z, col = CY, ry = 0) {
    const r = new THREE.Group(); r.position.set(x, 0, z); r.rotation.y = ry; g.add(r);
    add(new RoundedBoxGeometry(.6, 2.0, .6, 2, .03), dark, r, 0, 1.0, 0);
    const lt = tex(128, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) { c.fillStyle = '#1a2a38'; c.fillRect(8, 14 + i * 27, w - 16, 20); for (let j = 0; j < 6; j++) { c.fillStyle = Math.random() < .5 ? col : (Math.random() < .2 ? '#3ecf8e' : '#0a1218'); c.fillRect(14 + j * 9, 20 + i * 27, 5, 5); } } });
    const face = add(new THREE.PlaneGeometry(.52, 1.85), new THREE.MeshStandardMaterial({ color: 0x0b1218, emissive: 0xffffff, emissiveMap: lt, emissiveIntensity: 1.4, roughness: .3, metalness: .5 }), r, 0, 1.0, .305, false);
    const off = Math.random() * 10; tick((dt, T) => { face.material.emissiveIntensity = 1.1 + .5 * Math.max(0, Math.sin(T * 6 + off)) * (Math.sin(T * 1.7 + off) > .3 ? 1 : 0); lt.offset.y = Math.floor(T * 3 + off) % 7 * .002; });
    W.obst.push([g.position.x + x - .4, g.position.z + z - .4, g.position.x + x + .4, g.position.z + z + .4]);
    return r;
  }
  function scope(t, x, z, col = '#3ecf8e') {   // osciloscopio sobre la mesa
    const o = new THREE.Group(); o.position.set(x, .925, z); t.add(o);
    add(new RoundedBoxGeometry(.4, .24, .28, 2, .02), std(0xc9d2da, .35, .4), o, 0, .12, 0);
    const S = screen('pulse', col); (W.screens[t.userData.sala] = W.screens[t.userData.sala] || []).push(S);
    add(new THREE.PlaneGeometry(.22, .15), new THREE.MeshBasicMaterial({ map: S.t, toneMapped: false }), o, -.06, .13, .141, false);
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(.015, .015, .02, 10), dark, o, .1 + (i % 2) * .05, .17 - i * .04, .145, false).rotation.x = Math.PI / 2;
  }
  function centrifuge(g, x, z) {
    const c = new THREE.Group(); c.position.set(x, .925, z); g.add(c);
    add(new THREE.CylinderGeometry(.2, .22, .2, 28), std(0xe8edf1, .3, .2), c, 0, .1, 0);
    const lid = add(new THREE.CylinderGeometry(.17, .17, .03, 28), new THREE.MeshStandardMaterial({ color: 0x9fd6ff, transparent: true, opacity: .45, roughness: .05 }), c, 0, .215, 0, false);
    const rot = new THREE.Group(); rot.position.y = .19; c.add(rot); for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(.015, .01, .08, 8), glowM(COLORS.rataEst, 1.2), rot, Math.cos(i * 1.047) * .1, 0, Math.sin(i * 1.047) * .1, false).rotation.z = .6;
    const led = add(new THREE.SphereGeometry(.012, 8, 6), glowM(0x3ecf8e, 3), c, .16, .12, .12, false);
    tick((dt, T) => { rot.rotation.y += dt * (12 + 10 * Math.sin(T * .2)); led.material.emissiveIntensity = (T % 1) < .5 ? 3 : .3; });
  }
  function cryo(g, x, z) {
    const c = new THREE.Group(); c.position.set(x, 0, z); g.add(c);
    add(new THREE.CylinderGeometry(.32, .34, 1.1, 32), metal, c, 0, .55, 0); add(new THREE.CylinderGeometry(.2, .26, .12, 24), dark, c, 0, 1.16, 0);
    add(new THREE.TorusGeometry(.33, .02, 8, 40), glowM(COLORS.finalspark, 2), c, 0, .9, 0, false).rotation.x = Math.PI / 2;
    const vap = []; for (let i = 0; i < 6; i++) vap.push(add(new THREE.SphereGeometry(.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: .2, depthWrite: false }), c, 0, 1.25, 0, false));
    tick((dt, T) => vap.forEach((p, i) => { const k = (T * .25 + i / 6) % 1; p.position.set(Math.sin(i * 2 + T) * .1 * k, 1.25 + k * .6, Math.cos(i * 3 + T) * .1 * k); p.scale.setScalar(1 + k * 2.5); p.material.opacity = .25 * (1 - k); }));
    W.obst.push([g.position.x + x - .4, g.position.z + z - .4, g.position.x + x + .4, g.position.z + z + .4]);
  }
  function arm(g, x, z, target) {   // brazo robótico de laboratorio (diseño propio)
    const b = new THREE.Group(); b.position.set(x, .925, z); g.add(b);
    add(new THREE.CylinderGeometry(.13, .16, .08, 24), dark, b, 0, .04, 0);
    const yaw = new THREE.Group(); yaw.position.y = .08; b.add(yaw); add(new THREE.CylinderGeometry(.08, .1, .12, 20), std(0xe8edf1, .3, .3), yaw, 0, .06, 0);
    const s1 = new THREE.Group(); s1.position.y = .14; yaw.add(s1); add(new RoundedBoxGeometry(.07, .38, .07, 2, .02), std(0xe8edf1, .3, .3), s1, 0, .19, 0); add(new THREE.SphereGeometry(.05, 14, 10), glowM(CY, 1.5), s1, 0, 0, 0, false);
    const s2 = new THREE.Group(); s2.position.y = .38; s1.add(s2); add(new RoundedBoxGeometry(.06, .3, .06, 2, .02), std(0xe8edf1, .3, .3), s2, 0, .15, 0); add(new THREE.SphereGeometry(.045, 14, 10), glowM(CY, 1.5), s2, 0, 0, 0, false);
    const tool = new THREE.Group(); tool.position.y = .3; s2.add(tool); add(new THREE.CylinderGeometry(.02, .008, .1, 10), metal, tool, 0, .05, 0); const tip = add(new THREE.SphereGeometry(.012, 8, 6), glowM(0xffffff, 3), tool, 0, .1, 0, false);
    tick((dt, T) => { const k = (T * .18) % 1, e = k < .5 ? k * 2 : 2 - k * 2, s = e * e * (3 - 2 * e); yaw.rotation.y = -.8 + s * 1.6 + Math.sin(T * .7) * .05; s1.rotation.x = .3 + s * .5; s2.rotation.x = 1.2 - s * .3; tool.rotation.x = .4; tip.material.emissiveIntensity = s > .95 ? 4 : 1; });
  }
  function holoBrain(g, x, y, z, col, scale = 1) {   // nube de neuronas con forma de cerebro, rotando
    const grp = new THREE.Group(); grp.position.set(x, y, z); grp.scale.setScalar(scale); g.add(grp);
    const N = 420, P = [], C = [], base = new THREE.Color(col);
    for (let i = 0; i < N; i++) { const h = i % 2 ? 1 : -1; let v; do { v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); } while (v.length() > 1);
      v.x = v.x * .42 + h * .2; v.y *= .52; v.z *= .7; if (v.y < -.25 && Math.abs(v.z) > .3) v.y *= .5; P.push(v); C.push(base.r, base.g, base.b); }
    const geo = new THREE.BufferGeometry().setFromPoints(P); const colA = new Float32Array(C); geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    grp.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: .035, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    const L = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < Math.min(N, i + 40); j++) if (P[i].distanceTo(P[j]) < .16 && L.length < 1400) L.push(P[i], P[j]);
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(L), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); grp.add(lines);
    const lvl = new Float32Array(N);
    tick((dt, T) => { grp.rotation.y += dt * .35; if (Math.random() < dt * 1.2) { const c0 = P[Math.random() * N | 0]; for (let i = 0; i < N; i++) if (P[i].distanceTo(c0) < .3) lvl[i] = 1; }
      for (let i = 0; i < N; i++) { lvl[i] *= Math.exp(-dt * 2.5); const b = .45 + lvl[i] * 2; colA[i * 3] = base.r * b + lvl[i] * .6; colA[i * 3 + 1] = base.g * b + lvl[i] * .6; colA[i * 3 + 2] = base.b * b + lvl[i] * .6; }
      geo.attributes.color.needsUpdate = true; lines.material.opacity = .18 + .08 * Math.sin(T * 2); });
    return grp;
  }
  function projector(g, x, z, col, r = .55) {
    const p = new THREE.Group(); p.position.set(x, 0, z); g.add(p);
    add(new THREE.CylinderGeometry(r, r * 1.1, .9, 40), dark, p, 0, .45, 0); add(new THREE.TorusGeometry(r * .95, .03, 8, 64), glowM(col, 2.5), p, 0, .91, 0, false).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(r * .9, r * .9, .02, 40), glowM(col, .6), p, 0, .91, 0, false);
    const cone = add(new THREE.CylinderGeometry(r * .9, r * .5, 1.2, 40, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .06, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), p, 0, 1.52, 0, false);
    tick((dt, T) => { cone.material.opacity = .05 + .03 * Math.sin(T * 2.3); });
    W.obst.push([g.position.x + x - r - .1, g.position.z + z - r - .1, g.position.x + x + r + .1, g.position.z + z + r + .1]);
    return p;
  }

  // ---------------- equipamiento por sala (coordenadas locales de cada módulo)
  const S = W.salas;
  const deskOf = id => { const t = W.deskTops[id]; if (t) t.userData.sala = id; return t; };
  // Mesa de estimulación
  holoScreen('mesa', 'raster', COLORS.humano, S.mesa, -.5, 1.85, -1.15, 1.2, .7);
  rack(S.mesa, -1.95, -1.55); scope(deskOf('mesa'), .05, -.2, '#CC79A7'); centrifuge(S.mesa, 1.6, -1.55); add(new THREE.BoxGeometry(.6, .925, .5), graphite, S.mesa, 1.6, .46, -1.55); W.obst.push([S.mesa.position.x + 1.25, S.mesa.position.z - 1.85, S.mesa.position.x + 1.95, S.mesa.position.z - 1.25]);
  // Mapas EEG
  holoScreen('mapas', 'curve', COLORS.eeg, S.mapas, -.5, 1.85, -1.15, 1.2, .7);
  rack(S.mapas, 1.95, -1.55, '#F0E442'); scope(deskOf('mapas'), .2, -.2, '#F0E442');
  holoBrain(S.mapas, -1.6, 1.95, .3, COLORS.eeg, .55);
  // FinalSpark
  holoScreen('finalspark', 'raster', COLORS.finalspark, S.finalspark, -.5, 1.85, -1.15, 1.2, .7);
  cryo(S.finalspark, -1.85, .2); rack(S.finalspark, -1.95, -1.55, '#56B4E9');
  // Gusano
  holoScreen('gusano', 'curve', COLORS.raton, S.gusano, -.5, 1.85, -1.15, 1.2, .7);
  arm(deskOf('gusano'), .95, -.05); rack(S.gusano, 1.95, -1.55, '#009E73');
  // Archivo: servidores de datos
  rack(S.archivo, -1.95, .9, '#aab4c0', Math.PI / 2); rack(S.archivo, -1.95, .2, '#aab4c0', Math.PI / 2);
  holoScreen('archivo', 'list', '#aab4c0', S.archivo, .9, 1.75, -.05, 1.0, .55);
  // Licuado: proyector holográfico con el cerebro del licuado encima del vaso
  holoBrain(S.licuado, 0, 2.6, -.6, COLORS.eeg, .9);
  holoScreen('licuado', 'bars', COLORS.eeg, S.licuado, 1.55, 1.75, .5, .9, .5, -Math.PI / 2);
  holoScreen('licuado', 'bars', COLORS.eeg, S.licuado, -1.6, 1.6, .2, .9, .5, Math.PI / 2);
  // Cuaderno: pizarra con aura holográfica
  holoScreen('cuaderno', 'curve', '#56B4E9', S.cuaderno, 1.1, 1.7, -.95, .9, .5);
  // Hall: mesa holográfica con la base en miniatura
  const hp = projector(S.hall, -.9, .9, CY, .5);
  const mini = new THREE.Group(); mini.position.set(-.9, 1.55, .9); S.hall.add(mini);
  const mo = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .02, 8), new THREE.MeshBasicMaterial({ color: CY, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); mini.add(mo);
  for (const id in S) { const p = S[id].position; const b = new THREE.Mesh(new THREE.BoxGeometry(.13, .06 + Math.random() * .05, .1), new THREE.MeshBasicMaterial({ color: CY, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); b.position.set(p.x * .034, .05, p.z * .034); mini.add(b); }
  tick((dt, T) => { mini.rotation.y = T * .25; });
  W.stations['hall:holomesa'] = { sala: 'hall', name: 'holomesa', x: S.hall.position.x - .9, z: S.hall.position.z + 1.75, heading: Math.PI, anim: 'holoStand' };
}
