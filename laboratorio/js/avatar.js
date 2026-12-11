// Científicos 3D. Los modelos salen de herramientas/build_lab_cast.py (mismo método que los personajes de Fichazo HQ:
// cuerpo base CC0 de MakeHuman, esqueleto game_engine de MPFB2, ropa y pelo generados encima, colores por vértice).
// Acá solo se les da vida: respiran, parpadean, miran, mueven la boca al hablar y gesticulan.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
class Spring { constructor(x = 0) { this.x = x; this.v = 0; } to(t, w, dt) { const e = Math.exp(-w * dt), d = this.x - t, k = (this.v + w * d) * dt; this.v = (this.v - w * k) * e; this.x = t + (d + k) * e; return this.x; } }

export function loadAvatar(id, base = 'avatars/') {
  return new Promise((res, rej) => loader.load(base + id + '.glb', g => res({ gltf: g, eye: base + id + '_eye.png' }), undefined, rej));
}

export function makeScientist({ gltf, eye }, opt = {}) {
  const model = gltf.scene, ex = gltf.parser.json.extras, B = {};
  model.traverse(o => {
    if (ex.heads[o.name]) B[o.name] = o;
    if (!o.isMesh) return;
    o.geometry.computeVertexNormals(); o.castShadow = o.material.name !== 'glass'; o.frustumCulled = false;
    o.material.flatShading = false;
    if (o.material.name === 'skin') { o.material.emissive = new THREE.Color(0x3a1208); o.material.emissiveIntensity = .1; }
    if (o.material.name === 'eye') { const t = new THREE.TextureLoader().load(eye); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; o.material.map = t; }
    o.material.needsUpdate = true;
  });
  const morph = []; model.traverse(o => { if (o.isMesh && o.morphTargetDictionary) morph.push(o); });
  const setM = (n, v) => { for (const m of morph) { const i = m.morphTargetDictionary[n]; if (i !== undefined) m.morphTargetInfluences[i] = v; } };
  const root = new THREE.Group(); root.add(model);
  // en reposo los brazos están en "A": los bajamos para que queden a los costados
  const ua = { l: B.upperarm_l, r: B.upperarm_r }, la = { l: B.lowerarm_l, r: B.lowerarm_r };
  const sgn = k => Math.sign(ex.heads['upperarm_' + k][0]);
  const st = { blink: new Spring(0), mouth: new Spring(0), smile: new Spring(.25), yaw: new Spring(0), pitch: new Spring(0), gest: new Spring(0), turn: new Spring(0) };
  const ph = Math.random() * 10; let nextBlink = 1 + Math.random() * 3, talkUntil = 0, talkSeed = 0, look = null, nextGlance = 2;
  const api = {
    root, ex, height: ex.height,
    talk(seconds) { talkUntil = performance.now() / 1000 + seconds; talkSeed = Math.random() * 100; },
    lookAt(v) { look = v; },
    update(dt, T) {
      // respiración y balanceo
      const br = Math.sin(T * 1.6 + ph);
      if (B.spine_02) B.spine_02.rotation.x = .012 * br;
      if (B.spine_03) B.spine_03.rotation.x = .01 * br;
      if (B.pelvis) B.pelvis.rotation.z = .012 * Math.sin(T * .35 + ph);
      const talking = performance.now() / 1000 < talkUntil;
      const g = st.gest.to(talking ? 1 : 0, 3, dt);
      for (const k of ['l', 'r']) {
        const s = sgn(k);
        if (ua[k]) { ua[k].rotation.set(.12 + g * (k === 'r' ? .55 : .15) * (.6 + .4 * Math.sin(T * 2.1 + ph)), 0, -s * (.62 - g * (k === 'r' ? .2 : .05)) + .02 * br * s); }
        if (la[k]) { la[k].rotation.set(0, 0, 0); la[k].rotation.x = -(.1 + g * (k === 'r' ? .9 : .3)); }
      }
      // mirada: hacia la cámara o hacia algo que pase
      nextGlance -= dt;
      let yaw = 0, pitch = 0;
      if (look) {
        const hp = new THREE.Vector3(); (B.head || model).getWorldPosition(hp);
        const d = look.clone().sub(hp); const rootYaw = root.rotation.y;
        yaw = clamp(Math.atan2(d.x, d.z) - rootYaw, -1.2, 1.2); if (Math.abs(yaw) > Math.PI) yaw -= Math.sign(yaw) * Math.PI * 2;
        pitch = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -.4, .35);
      }
      if (nextGlance < 0) { nextGlance = 3 + Math.random() * 5; }
      const y = st.yaw.to(clamp(yaw, -.9, .9), 4, dt), p = st.pitch.to(pitch, 4, dt);
      if (B.neck_01) B.neck_01.rotation.set(p * .4, y * .4, 0);
      if (B.head) B.head.rotation.set(p * .6 + (talking ? .03 * Math.sin(T * 7 + talkSeed) : 0), y * .6, (talking ? .025 * Math.sin(T * 3.3) : 0));
      // parpadeo y boca
      nextBlink -= dt; let bt = 0; if (nextBlink < 0) { bt = 1; if (nextBlink < -.12) nextBlink = 2 + Math.random() * 4; }
      setM('blink', st.blink.to(bt, 40, dt));
      const mo = talking ? clamp(.35 + .35 * Math.sin(T * 13 + talkSeed) * Math.sin(T * 4.7), 0, .75) : 0;
      setM('mouthOpen', st.mouth.to(mo, 25, dt));
      setM('smile', st.smile.to(talking ? .35 : .22, 3, dt));
    },
  };
  return api;
}
