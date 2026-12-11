// El edificio: piso, salas abiertas con mamparas de vidrio, mesas, carteles, el tanque de neuronas que late,
// la cabeza con electrodos del EEG y Pulso, el robot guía.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SALAS, ESTADOS, COLORS } from './data.js';

const std = (c, r = .6, m = 0, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
const glow = (c, i = 1.5) => new THREE.MeshStandardMaterial({ color: 0x050a10, emissive: c, emissiveIntensity: i, roughness: .4 });
function mk(geo, mat, parent, x = 0, y = 0, z = 0, sh = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh; m.receiveShadow = true; parent.add(m); return m; }
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

function sign(texto, estado, acc) {
  const e = ESTADOS[estado];
  const t = canvasTex(1024, 200, (x, w, h) => {
    x.fillStyle = 'rgba(12,20,29,.92)'; x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 36); x.fill();
    x.strokeStyle = acc || '#2b3a4a'; x.lineWidth = 6; x.stroke();
    x.fillStyle = e.color; x.beginPath(); x.arc(70, h / 2, 26, 0, 7); x.fill();
    x.fillStyle = '#dce6ef'; x.font = '600 58px "Instrument Sans", system-ui, sans-serif'; x.textBaseline = 'middle';
    let s = texto; while (x.measureText(s).width > w - 150 && s.length > 4) s = s.slice(0, -2); if (s !== texto) s += '…';
    x.fillText(s, 120, h / 2 + 2);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .66), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }));
  return m;
}

export function buildWorld(scene) {
  const W = { pick: [], tick: [], salas: {}, spots: {}, fade: [] };
  const R = rng(20261211);
  // piso y paredes de fondo
  const floorT = canvasTex(1024, 1024, (x, w, h) => {
    x.fillStyle = '#0f1923'; x.fillRect(0, 0, w, h);
    for (let i = 0; i <= 16; i++) { x.strokeStyle = i % 4 ? 'rgba(120,150,180,.06)' : 'rgba(120,150,180,.13)'; x.lineWidth = 2; x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); }
  });
  floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(4, 4);
  mk(new THREE.PlaneGeometry(26, 22), std(0xffffff, .35, .1, { map: floorT }), scene).rotation.x = -Math.PI / 2;
  const wallM = std(0x16222e, .9);
  mk(new THREE.BoxGeometry(26, 3.4, .2), wallM, scene, 0, 1.7, -11);
  mk(new THREE.BoxGeometry(.2, 3.4, 22), wallM, scene, -13, 1.7, 0); mk(new THREE.BoxGeometry(.2, 3.4, 22), wallM, scene, 13, 1.7, 0);
  // ventanales de fondo con "ciudad" de neuronas (puntos en el vidrio)
  const winT = canvasTex(1024, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1a2b'); g.addColorStop(1, '#13283a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const c = [COLORS.humano, COLORS.raton, COLORS.eeg, COLORS.finalspark][i % 4]; x.fillStyle = c; x.globalAlpha = .25 + R() * .6; x.beginPath(); x.arc(R() * w, R() * h, 1 + R() * 2.4, 0, 7); x.fill(); }
    x.globalAlpha = 1;
  });
  mk(new THREE.PlaneGeometry(22, 2.2), new THREE.MeshBasicMaterial({ map: winT, toneMapped: false }), scene, 0, 1.9, -10.88, false);

  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd6ff, transparent: true, opacity: .1, roughness: .05, metalness: .2, depthWrite: false });
  const frameM = std(0x2b3a4a, .5, .6), deskM = std(0xe9edf1, .45), deskTop = std(0xdfe6ec, .3, .05), darkM = std(0x0b1118, .3, .4);

  for (const s of SALAS) {
    const g = new THREE.Group(); g.position.set(s.pos[0], 0, s.pos[2]); scene.add(g); W.salas[s.id] = g;
    const acc = s.color || ESTADOS[s.estado].color;
    // alfombra de la sala con el color del estado
    const pad = mk(new RoundedBoxGeometry(4.6, .03, 3.6, 2, .02), std(0x132131, .8), g, 0, .015, 0, false);
    const edge = mk(new THREE.PlaneGeometry(4.5, 3.5), new THREE.MeshBasicMaterial({ color: acc, transparent: true, opacity: .1, toneMapped: false, depthWrite: false }), g, 0, .034, 0, false); edge.rotation.x = -Math.PI / 2;
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(4.5, 3.5)), new THREE.LineBasicMaterial({ color: acc, transparent: true, opacity: .55, toneMapped: false })); rim.rotation.x = -Math.PI / 2; rim.position.y = .036; g.add(rim);
    // cartel colgante
    const sg = sign(s.nombre, s.estado, acc); sg.position.set(0, 2.75, -1.6); g.add(sg); s._sign = sg;
    mk(new THREE.CylinderGeometry(.008, .008, .6), frameM, g, -1.4, 3.35, -1.6, false); mk(new THREE.CylinderGeometry(.008, .008, .6), frameM, g, 1.4, 3.35, -1.6, false);
    // mampara de vidrio detrás
    const fadeMs = [sg.material];
    if (s.id !== 'hall' && s.id !== 'cuaderno') { const gm = glass.clone(), fm = frameM.clone(); fm.transparent = true; mk(new THREE.BoxGeometry(4.4, 2.2, .04), gm, g, 0, 1.1, -1.85, false); mk(new THREE.BoxGeometry(4.44, .05, .06), fm, g, 0, 2.2, -1.85); fadeMs.push(gm, fm); }
    W.fade.push({ z: s.pos[2] - 1.7, x: s.pos[0], mats: fadeMs.map(m => ({ m, o: m.opacity })), k: 1 });
    // zona clicable
    const hit = mk(new THREE.BoxGeometry(4.6, 2.6, 3.6), new THREE.MeshBasicMaterial({ visible: false }), g, 0, 1.3, 0, false); hit.userData = { sala: s.id }; W.pick.push(hit);
    W.spots[s.id] = { pos: new THREE.Vector3(s.pos[0], 0, s.pos[2]) };
    props(s, g, acc);
  }

  function desk(g, x, z, w = 1.8, d = .75, rot = 0) {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = rot; g.add(t);
    mk(new RoundedBoxGeometry(w, .05, d, 2, .015), deskTop, t, 0, .9, 0);
    for (const sx of [-1, 1]) mk(new THREE.BoxGeometry(.05, .9, d - .1), frameM, t, sx * (w / 2 - .06), .45, 0);
    return t;
  }
  function monitor(t, x, z, col, draw) {
    const tex = canvasTex(512, 300, (c, w, h) => { c.fillStyle = '#07101a'; c.fillRect(0, 0, w, h); if (draw) draw(c, w, h, col); });
    const m = mk(new THREE.BoxGeometry(.62, .38, .03), darkM, t, x, 1.18, z); const sc = mk(new THREE.PlaneGeometry(.58, .34), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), t, x, 1.18, z + .017, false);
    mk(new THREE.BoxGeometry(.04, .2, .04), frameM, t, x, 1.0, z - .02); return sc;
  }
  function curve(c, w, h, col) { c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); for (let i = 0; i < 60; i++) { const xx = 20 + i * (w - 40) / 59, yy = h * .75 - (h * .5) * (1 - Math.exp(-i / 14)); i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); } c.stroke(); c.strokeStyle = '#5f6b78'; c.beginPath(); c.moveTo(20, h * .62); c.lineTo(w - 20, h * .45); c.stroke(); }
  function raster(c, w, h, col) { for (let i = 0; i < 40; i++) for (let j = 0; j < 30; j++) if (R() < .12) { c.fillStyle = col; c.fillRect(10 + j * 16, 10 + i * 7, 3, 4); } }

  function props(s, g, acc) {
    if (s.id === 'mesa') {
      const t = desk(g, 0, -.9, 2.2); monitor(t, -.7, -.15, COLORS.humano, raster);
      // el tanque: una red de neuronas que dispara (estética "cerebro vivo")
      const tank = new THREE.Group(); tank.position.set(.45, .95, -.95); g.add(tank);
      mk(new THREE.CylinderGeometry(.34, .34, .5, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xaee3ff, transparent: true, opacity: .14, roughness: .02, side: THREE.DoubleSide, depthWrite: false }), tank, 0, .25, 0, false);
      mk(new THREE.CylinderGeometry(.36, .38, .06, 32), frameM, tank, 0, .02, 0);
      const N = 160, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), base = new THREE.Color(COLORS.humano);
      for (let i = 0; i < N; i++) { const r = .28 * Math.sqrt(R()), a = R() * 6.283; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = .08 + R() * .36; pos[i * 3 + 2] = Math.sin(a) * r; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .028, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); tank.add(pts);
      const lvl = new Float32Array(N), rate = Array.from({ length: N }, () => Math.exp(-2 + R() * 2.5)); let burst = 0, nextBurst = 3;
      const light = new THREE.PointLight(COLORS.humano, 0, 2.2); light.position.set(0, .3, 0); tank.add(light);
      W.tick.push((dt, T) => {
        nextBurst -= dt; if (nextBurst < 0) { burst = .6; nextBurst = 4 + Math.random() * 8; }
        burst = Math.max(0, burst - dt);
        let sum = 0;
        for (let i = 0; i < N; i++) {
          const p = rate[i] * dt * (burst > 0 ? 25 : 1); if (Math.random() < p) lvl[i] = 1;
          lvl[i] *= Math.exp(-dt * 6); sum += lvl[i];
          const b = .12 + lvl[i] * 1.6; col[i * 3] = base.r * b + lvl[i] * .5; col[i * 3 + 1] = base.g * b + lvl[i] * .5; col[i * 3 + 2] = base.b * b + lvl[i] * .4;
        }
        geo.attributes.color.needsUpdate = true; light.intensity = .2 + sum * .03;
      });
    }
    if (s.id === 'mapas') {
      const t = desk(g, 0, -.9, 2.2); monitor(t, .6, -.15, COLORS.eeg, curve);
      // cabeza de maniquí con el gorro de EEG: los electrodos se encienden como la "respuesta al raro"
      const hd = new THREE.Group(); hd.position.set(-.45, 1.12, -.95); g.add(hd);
      mk(new THREE.SphereGeometry(.17, 32, 24), std(0xd8dde2, .5), hd, 0, 0, 0).scale.set(.85, 1.05, 1);
      mk(new THREE.CylinderGeometry(.06, .08, .14, 16), std(0xd8dde2, .5), hd, 0, -.2, 0); mk(new THREE.CylinderGeometry(.11, .13, .05, 24), frameM, hd, 0, -.29, 0);
      const els = [];
      for (let i = 0; i < 28; i++) { const th = Math.acos(1 - R() * .95), phi = R() * 6.283; const v = new THREE.Vector3(Math.sin(th) * Math.cos(phi) * .85 * .172, Math.cos(th) * 1.05 * .172, Math.sin(th) * Math.sin(phi) * .172);
        const e = mk(new THREE.SphereGeometry(.013, 10, 8), glow(COLORS.eeg, .2), hd, v.x, v.y, v.z, false); e.userData.d = v.z * 2 + v.y; els.push(e); }
      W.tick.push((dt, T) => { const t = (T % 3) / .7; for (const e of els) { const k = Math.exp(-((t - 1 - e.userData.d * .6) ** 2) * 6); e.material.emissiveIntensity = .15 + 2.5 * k; } });
    }
    if (s.id === 'finalspark') {
      const t = desk(g, 0, -.9, 2.2); monitor(t, -.55, -.15, COLORS.finalspark, raster);
      // placa de 4 x 8 electrodos (el MEA de FinalSpark), solo ilustrativa
      const pl = new THREE.Group(); pl.position.set(.55, .93, -.9); g.add(pl); mk(new THREE.BoxGeometry(.5, .02, .3), std(0x203040, .4, .5), pl);
      const leds = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) leds.push(mk(new THREE.CylinderGeometry(.012, .012, .01, 10), glow(COLORS.finalspark, .2), pl, -.2 + j * .057, .015, -.1 + i * .066, false));
      W.tick.push((dt, T) => { for (const l of leds) l.material.emissiveIntensity = Math.max(.15, l.material.emissiveIntensity - dt * 3); if (Math.random() < dt * 4) leds[(Math.random() * leds.length) | 0].material.emissiveIntensity = 2.4; });
    }
    if (s.id === 'gusano') {
      const t = desk(g, 0, -.9, 2.2); monitor(t, .6, -.15, COLORS.raton, curve);
      const dish = new THREE.Group(); dish.position.set(-.45, .93, -.9); g.add(dish);
      mk(new THREE.CylinderGeometry(.22, .22, .03, 32), new THREE.MeshStandardMaterial({ color: 0xbfe8d2, transparent: true, opacity: .35, roughness: .05 }), dish, 0, .015, 0);
      const worm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 1, 2, 3, 4, 5].map(i => new THREE.Vector3(-.12 + i * .05, .035, 0))), 24, .008, 6), glow(COLORS.raton, 1)); dish.add(worm);
      const p0 = worm.geometry.attributes.position.array.slice();
      W.tick.push((dt, T) => { const a = worm.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 3) a[i + 2] = p0[i + 2] + .025 * Math.sin(p0[i] * 40 - T * 3); worm.geometry.attributes.position.needsUpdate = true; });
    }
    if (s.id === 'archivo') {
      for (let k = 0; k < 3; k++) { const sh = new THREE.Group(); sh.position.set(-1.4 + k * 1.4, 0, -1.3); g.add(sh);
        mk(new THREE.BoxGeometry(1.2, 1.9, .4), std(0x1a2733, .7), sh, 0, .95, 0);
        for (let r = 0; r < 4; r++) for (let b = 0; b < 6; b++) mk(new THREE.BoxGeometry(.14, .32, .3), std(new THREE.Color().setHSL(.55 + R() * .1, .15, .3 + R() * .2), .8), sh, -.42 + b * .17, .35 + r * .44, .03); }
    }
    if (s.id === 'licuado') {
      // la licuadora: un vaso con un solo módulo brillando adentro (la memoria de la especie)
      const L = new THREE.Group(); L.position.set(0, 0, -.6); g.add(L);
      mk(new THREE.CylinderGeometry(.5, .6, .9, 32), std(0x1d2b39, .4, .5), L, 0, .45, 0);
      mk(new THREE.CylinderGeometry(.45, .35, 1.1, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: .16, roughness: .03, side: THREE.DoubleSide, depthWrite: false }), L, 0, 1.45, 0, false);
      const mod = mk(new THREE.IcosahedronGeometry(.16, 1), new THREE.MeshStandardMaterial({ color: 0x302a00, emissive: COLORS.eeg, emissiveIntensity: 1.3, roughness: .3, flatShading: true }), L, 0, 1.3, 0, false);
      const empties = [0, 1, 2].map(i => mk(new THREE.IcosahedronGeometry(.09, 0), new THREE.MeshStandardMaterial({ color: 0x2b3a4a, transparent: true, opacity: .35, wireframe: true }), L, Math.cos(i * 2.1) * .22, 1.6 + i * .12, Math.sin(i * 2.1) * .22, false));
      const pl = new THREE.PointLight(COLORS.eeg, 1.2, 3); pl.position.set(0, 1.3, 0); L.add(pl);
      W.tick.push((dt, T) => { mod.rotation.y += dt * .6; mod.position.y = 1.3 + .05 * Math.sin(T * 1.4); empties.forEach((e, i) => { e.rotation.x += dt * .3; e.position.y = 1.65 + i * .12 + .03 * Math.sin(T + i); }); });
    }
    if (s.id === 'cuaderno') { const t = desk(g, 0, -.4, 1.6); mk(new THREE.BoxGeometry(.42, .02, .3), std(0xF0E442, .7), t, -.2, .93, 0).rotation.y = .2; mk(new THREE.BoxGeometry(.4, .015, .28), std(0xf4f2ec, .8), t, .3, .93, .05); }
    if (s.id === 'hall') { mk(new RoundedBoxGeometry(2.2, 1.0, .6, 3, .08), std(0x1b2a38, .5, .3), g, 0, .5, -1.0); mk(new THREE.BoxGeometry(2.0, .06, .5), glow(0x56B4E9, .5), g, 0, 1.0, -1.0, false); }
  }
  return W;
}

// Pulso: robot guía, diseño propio del laboratorio (carcasa clara, visor oscuro, ojos de luz, una neurona en el pecho)
export function makePulso() {
  const shell = std(0xeef2f5, .35, .05), joint = std(0x1b2a38, .5, .35), dark = std(0x060b10, .15, .6), eyeM = glow(0x56B4E9, 2.4), coreM = new THREE.MeshStandardMaterial({ color: 0x0c1c2a, emissive: COLORS.humano, emissiveIntensity: 1.6, roughness: .2, flatShading: true });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = .5;
  const RB = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
  mk(new THREE.CylinderGeometry(.16, .22, .12, 24), joint, root, 0, .06, 0);
  mk(RB(.42, .46, .32, .12), shell, body, 0, .1, 0);
  const core = mk(new THREE.IcosahedronGeometry(.06, 0), coreM, body, 0, .14, .165, false);
  mk(new THREE.TorusGeometry(.075, .01, 8, 24), joint, body, 0, .14, .163);
  const head = new THREE.Group(); head.position.y = .45; body.add(head);
  mk(RB(.36, .28, .3, .1), shell, head, 0, .08, 0); mk(RB(.3, .15, .05, .05), dark, head, 0, .09, .14);
  const eyes = [-1, 1].map(s => mk(new THREE.CylinderGeometry(.028, .028, .01, 20), eyeM, head, s * .06, .1, .168, false)); eyes.forEach(e => e.rotation.x = Math.PI / 2);
  const ant = mk(new THREE.SphereGeometry(.025, 12, 10), glow(0xF0E442, 2), head, .1, .32, 0, false); mk(new THREE.CylinderGeometry(.006, .006, .1), joint, head, .1, .26, 0);
  const arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * .24, .25, 0); body.add(a); mk(new THREE.SphereGeometry(.05, 14, 10), joint, a); mk(new THREE.CapsuleGeometry(.04, .2, 6, 12), shell, a, 0, -.15, 0); return a; });
  let talkUntil = 0;
  return {
    root, height: 1.1,
    talk(s) { talkUntil = performance.now() / 1000 + s; },
    lookAt() { },
    update(dt, T) {
      const talking = performance.now() / 1000 < talkUntil;
      body.position.y = .5 + .03 * Math.sin(T * 2.2); head.rotation.y = .25 * Math.sin(T * .7); head.rotation.z = talking ? .06 * Math.sin(T * 6) : 0;
      arms[0].rotation.z = -.15 - (talking ? .5 + .3 * Math.sin(T * 5) : .05 * Math.sin(T * 2));
      arms[1].rotation.z = .15 + .05 * Math.sin(T * 2 + 1);
      core.rotation.y += dt * 1.5; coreM.emissiveIntensity = 1.2 + (talking ? .8 * Math.abs(Math.sin(T * 9)) : .3 * Math.sin(T * 3));
      const blink = (T % 4) < .1 ? .1 : 1; eyes.forEach(e => e.scale.set(1, 1, blink)); ant.material.emissiveIntensity = 1.5 + Math.sin(T * 4);
    },
  };
}
