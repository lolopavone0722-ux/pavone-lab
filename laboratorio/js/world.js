// Estación Pavone: una base de investigación en el medio del mar.
// Mar con olas, cielo que sigue la hora, plataforma sobre pilotes, módulos de laboratorio, faro, helipuerto,
// lancha amarrada, gaviotas, boyas, y adentro la utilería de cada sala. También arma la grilla para caminar.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SALAS, ESTADOS, COLORS } from './data.js';

const std = (c, r = .6, m = 0, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
const glow = (c, i = 1.5) => new THREE.MeshStandardMaterial({ color: 0x050a10, emissive: c, emissiveIntensity: i, roughness: .4 });
function mk(geo, mat, parent, x = 0, y = 0, z = 0, sh = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh; m.receiveShadow = true; parent.add(m); return m; }
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export const DECK_R = 15.5;
import { addStark, ENC } from './stark.js';
export { ENC };

// ---------------------------------------------------------------- hora del día
export const MOODS = {
  dia: { top: 0x2f6fb5, hor: 0xbfdcef, sun: 0xfff3dc, sunI: 2.6, hemi: 1.3, amb: 0xcfe6ff, sea: 0x0a4a6e, seaHi: 0x2f8fb8, lamps: .5, stars: 0, sunDir: [6, 14, 8], bio: 0 },
  tarde: { top: 0x1c2b57, hor: 0xf3a066, sun: 0xffc59a, sunI: 2.4, hemi: 1.3, amb: 0xffd2b0, sea: 0x0b2a44, seaHi: 0x2c5a7c, lamps: 1.1, stars: .25, sunDir: [-14, 4, -10], bio: .25 },
  noche: { top: 0x030814, hor: 0x0e2236, sun: 0xa9c8ff, sunI: 1.0, hemi: 1.05, amb: 0x6f8fc0, sea: 0x020c17, seaHi: 0x1c4d7a, lamps: 1.8, stars: 1, sunDir: [8, 12, -12], bio: 1 },
};
export function moodForHour(h) { return h >= 8 && h < 18 ? 'dia' : (h >= 18 && h < 20) || (h >= 6 && h < 8) ? 'tarde' : 'noche'; }

function sign(texto, estado, acc) {
  const e = ESTADOS[estado];
  const t = canvasTex(1024, 220, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(6,14,22,.92)'); g.addColorStop(1, 'rgba(10,24,36,.82)');
    x.fillStyle = g; x.beginPath(); x.roundRect(6, 6, w - 12, h - 12, 40); x.fill();
    x.strokeStyle = acc; x.globalAlpha = .9; x.lineWidth = 5; x.stroke(); x.globalAlpha = 1;
    x.fillStyle = acc; x.fillRect(40, h - 34, 120, 6);
    x.fillStyle = e.color; x.beginPath(); x.arc(78, h / 2 - 8, 22, 0, 7); x.fill();
    x.fillStyle = '#eef4fa'; x.font = '700 60px "Instrument Sans", system-ui, sans-serif'; x.textBaseline = 'middle';
    let s = texto; while (x.measureText(s).width > w - 170 && s.length > 4) s = s.slice(0, -2); if (s !== texto) s += '…';
    x.fillText(s, 124, h / 2 - 6);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(3.3, .71), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false }));
}

export function buildWorld(scene) {
  const W = { pick: [], tick: [], salas: {}, spots: {}, fade: [], obst: [], stations: {}, lamps: [], screens: {}, fx: {}, deskTops: {} };
  const R = rng(20261211);
  const tick = f => W.tick.push(f);

  // ================================================================ cielo
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, hor, sunDir, sunC; varying vec3 vP;
      void main(){ float h = max(vP.y, 0.); vec3 c = mix(hor, top, pow(h, .55)); if (vP.y < 0.) c = hor * .8;
        float s = max(dot(normalize(vP), normalize(sunDir)), 0.); c += sunC * (pow(s, 900.) * 3. + pow(s, 12.) * .35);
        gl_FragColor = vec4(c, 1.); }`,
  }));
  sky.renderOrder = -2; scene.add(sky);
  const starG = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 1400; i++) { const u = R() * 2 - 1, a = R() * 6.283, y = Math.abs(u) * .95 + .05, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380); }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starG, new THREE.PointsMaterial({ size: 1.6, color: 0xdfeaff, transparent: true, opacity: 0, fog: false, depthWrite: false, sizeAttenuation: false }));
  scene.add(stars);
  const moon = mk(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8efff, fog: false }), scene, -170, 140, -260, false);

  // ================================================================ mar
  const seaU = { T: { value: 0 }, deep: { value: new THREE.Color() }, hi: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() }, bio: { value: 0 }, fogC: { value: new THREE.Color() } };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700, 140, 140), new THREE.ShaderMaterial({
    uniforms: seaU, fog: false,
    vertexShader: `uniform float T; varying vec3 vW; varying vec3 vN; varying float vH;
      vec3 wave(vec2 p, vec2 d, float A, float L, float S, inout vec3 tg, inout vec3 bt){ float k = 6.2831/L; float f = k*(dot(d,p) - S*T); float q = .55/(k*A*4.);
        tg += vec3(-q*d.x*d.x*k*A*sin(f), d.x*k*A*cos(f), -q*d.x*d.y*k*A*sin(f)); bt += vec3(-q*d.x*d.y*k*A*sin(f), d.y*k*A*cos(f), -q*d.y*d.y*k*A*sin(f));
        return vec3(q*A*d.x*cos(f), A*sin(f), q*A*d.y*cos(f)); }
      void main(){ vec3 p = (modelMatrix*vec4(position,1.)).xyz; vec2 xz = p.xz; vec3 tg = vec3(1.,0.,0.), bt = vec3(0.,0.,1.);
        float fade = smoothstep(260., 60., length(xz)); vec3 o = vec3(0.);
        o += wave(xz, normalize(vec2(1.,.3)), .32, 18., 2.2, tg, bt); o += wave(xz, normalize(vec2(-.4,1.)), .2, 9., 1.6, tg, bt);
        o += wave(xz, normalize(vec2(.7,-.6)), .1, 4.6, 1.2, tg, bt); o += wave(xz, normalize(vec2(-.9,-.2)), .05, 2.3, .9, tg, bt);
        p += o*fade; vH = o.y; vN = normalize(cross(bt, tg)); vW = p; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 deep, hi, sky, sunDir, sunC, fogC; uniform float T, bio; varying vec3 vW; varying vec3 vN; varying float vH;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN + vec3(sin(vW.x*1.7+T*1.3)*.04, 0., cos(vW.z*1.9-T*1.1)*.04));
        float fr = pow(1. - max(dot(N, V), 0.), 4.); vec3 c = mix(deep, hi, clamp(vH*1.4 + .35, 0., 1.)*.55);
        c = mix(c, sky*.85, .04 + fr*.45); vec3 Hh = normalize(normalize(sunDir) + V); c += sunC * pow(max(dot(N, Hh), 0.), 320.) * 1.4;
        float foam = smoothstep(.42, .7, vH); c = mix(c, vec3(.8,.9,1.), foam*.22);
        vec2 g = floor(vW.xz*2.2); vec2 fc = fract(vW.xz*2.2) - .5; float tw = step(.985, h(g)) * smoothstep(.12, .0, length(fc)) * (.5 + .5*sin(T*2.4 + h(g+3.)*40.)); c += vec3(.15,.75,1.)*tw*bio*smoothstep(40., 8., length(vW.xz));
        float d = length(vW - cameraPosition); c = mix(c, fogC, smoothstep(60., 260., d)); gl_FragColor = vec4(c, 1.); }`,
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -3.2; sea.renderOrder = -1; scene.add(sea);
  tick((dt, T) => { seaU.T.value = T; });

  // ================================================================ plataforma
  const deckT = canvasTex(1024, 1024, (x, w, h) => {
    x.fillStyle = '#18232d'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 52 + R() * 14; x.fillStyle = `rgb(${v},${v + 12},${v + 22})`; x.fillRect(i * 128 + 2, j * 128 + 2, 124, 124);
      x.fillStyle = 'rgba(160,190,210,.12)'; for (const [a, b] of [[10, 10], [114, 10], [10, 114], [114, 114]]) { x.beginPath(); x.arc(i * 128 + a, j * 128 + b, 3, 0, 7); x.fill(); } }
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 4; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); }
  });
  deckT.wrapS = deckT.wrapT = THREE.RepeatWrapping; deckT.repeat.set(6, 6);
  const oct = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2, x = Math.cos(a) * DECK_R, z = Math.sin(a) * DECK_R; i ? oct.lineTo(x, z) : oct.moveTo(x, z); }
  const deckGeo = new THREE.ExtrudeGeometry(oct, { depth: .6, bevelEnabled: true, bevelSize: .12, bevelThickness: .08, bevelSegments: 2 });
  deckGeo.rotateX(Math.PI / 2); deckGeo.translate(0, 0, 0);
  const uvA = deckGeo.attributes.uv; const posA = deckGeo.attributes.position; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, posA.getX(i) / 26, posA.getZ(i) / 26);
  const deck = mk(deckGeo, std(0xffffff, .55, .35, { map: deckT }), scene, 0, -.08, 0); deck.castShadow = false;
  // borde con franja de luz
  const rimPts = []; for (let i = 0; i <= 8; i++) { const a = (i % 8 + .5) / 8 * Math.PI * 2; rimPts.push(new THREE.Vector3(Math.cos(a) * (DECK_R + .1), .02, Math.sin(a) * (DECK_R + .1))); }
  const rimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(rimPts), new THREE.LineBasicMaterial({ color: 0x56B4E9, transparent: true, opacity: .8, toneMapped: false })); scene.add(rimLine);
  // pilotes y riostras
  const steel = std(0x3a4b5a, .45, .7), steelD = std(0x22303c, .55, .6), white = std(0xe8edf1, .4, .2), yellow = std(0xf2c230, .5, .2);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2, x = Math.cos(a) * (DECK_R - 1.2), z = Math.sin(a) * (DECK_R - 1.2);
    mk(new THREE.CylinderGeometry(.55, .65, 8, 20), steel, scene, x, -4.4, z);
    mk(new THREE.CylinderGeometry(.72, .72, .5, 20), yellow, scene, x, -3.1, z);
    const ring = mk(new THREE.TorusGeometry(.95, .05, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .4 }), scene, x, -3.15, z, false); ring.rotation.x = Math.PI / 2;
    tick((dt, T) => { const k = (T * .5 + i * .37) % 1; ring.scale.setScalar(1 + k * .6); ring.material.opacity = .45 * (1 - k); });
    const b = (i + 1.5) / 8 * Math.PI * 2, x2 = Math.cos(b) * (DECK_R - 1.2), z2 = Math.sin(b) * (DECK_R - 1.2);
    const mid = new THREE.Vector3((x + x2) / 2, -1.6, (z + z2) / 2), len = Math.hypot(x2 - x, z2 - z);
    const br = mk(new THREE.CylinderGeometry(.09, .09, len), steelD, scene, mid.x, mid.y, mid.z); br.lookAt(x2, -1.6, z2); br.rotateX(Math.PI / 2);
  }
  mk(new THREE.CylinderGeometry(1.6, 1.9, 8, 24), steel, scene, 0, -4.4, 0);
  // barandas
  const railM = std(0xcfd8df, .35, .8);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2, b = (i + 1.5) / 8 * Math.PI * 2, r = DECK_R - .15;
    const A = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), B = new THREE.Vector3(Math.cos(b) * r, 0, Math.sin(b) * r), L = A.distanceTo(B);
    if (i === 1) continue;   // hueco de la escalera al muelle (lado sur)
    for (const y of [.55, 1.05]) { const t = mk(new THREE.CylinderGeometry(.025, .025, L, 8), railM, scene, (A.x + B.x) / 2, y, (A.z + B.z) / 2, false); t.lookAt(B.x, y, B.z); t.rotateX(Math.PI / 2); }
    for (let k = 0; k <= 6; k++) { const P = A.clone().lerp(B, k / 6); mk(new THREE.CylinderGeometry(.03, .03, 1.08, 8), railM, scene, P.x, .54, P.z, false);
      if (k === 3) { const lm = mk(new THREE.SphereGeometry(.07, 10, 8), glow(0xbfe6ff, 1.2), scene, P.x, 1.12, P.z, false); W.lamps.push({ material: lm.material, base: 1.2 }); } }
  }
  // grilla de obstáculos del borde: la caminata queda dentro del octógono (ver nav)

  // ================================================================ faro / mástil de antenas
  const mast = new THREE.Group(); mast.position.set(9.6, 0, -8.6); scene.add(mast);
  mk(new THREE.CylinderGeometry(.75, 1.05, 1.0, 20), white, mast, 0, .5, 0);
  for (let i = 0; i < 4; i++) { const leg = mk(new THREE.CylinderGeometry(.06, .08, 7.4, 8), railM, mast, 0, 4.4, 0); leg.position.set(Math.cos(i * 1.57 + .78) * .45, 4.6, Math.sin(i * 1.57 + .78) * .45); leg.rotation.set(Math.sin(i * 1.57 + .78) * .06, 0, -Math.cos(i * 1.57 + .78) * .06); }
  mk(new THREE.CylinderGeometry(.5, .5, .5, 20), std(0xd55e00, .5, .2), mast, 0, 8.3, 0);
  const lamp = mk(new THREE.CylinderGeometry(.32, .32, .5, 16), new THREE.MeshStandardMaterial({ color: 0x223, emissive: 0xfff2c0, emissiveIntensity: 2.5 }), mast, 0, 8.8, 0, false);
  mk(new THREE.ConeGeometry(.5, .45, 16), white, mast, 0, 9.3, 0);
  const beamG = new THREE.ConeGeometry(1.6, 26, 24, 1, true); beamG.translate(0, -13, 0); beamG.rotateZ(Math.PI / 2);
  const beam = mk(beamG, new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: .07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), mast, 0, 8.8, 0, false);
  const radar = new THREE.Group(); radar.position.set(0, 6.4, 0); mast.add(radar);
  mk(new THREE.BoxGeometry(1.7, .14, .2), std(0xe8edf1, .4, .3), radar, 0, 0, 0);
  const dish = new THREE.Group(); dish.position.set(.55, 3.8, 0); mast.add(dish);
  mk(new THREE.SphereGeometry(.5, 20, 10, 0, Math.PI * 2, 0, 1.1), white, dish).rotation.z = -1.2;
  const blink = mk(new THREE.SphereGeometry(.08, 8, 6), glow(0xff3b30, 3), mast, 0, 9.6, 0, false);
  tick((dt, T) => { beam.rotation.y = T * .55; radar.rotation.y = T * 1.6; dish.rotation.y = Math.sin(T * .2) * .6; blink.material.emissiveIntensity = (T % 1.4) < .15 ? 5 : .2; });
  W.fx.beam = beam;

  // ================================================================ helipuerto
  const hp = new THREE.Group(); hp.position.set(-10.9, .03, -9.9); scene.add(hp);
  mk(new THREE.CylinderGeometry(2.95, 2.95, .3, 48), std(0x3a4b5a, .45, .7), hp, 0, -.16, 0); mk(new THREE.CylinderGeometry(.6, .8, 8, 20), std(0x3a4b5a, .45, .7), hp, 0, -4.3, 0);
  const hpT = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#1e2b36'; x.beginPath(); x.arc(256, 256, 250, 0, 7); x.fill(); x.strokeStyle = '#f2c230'; x.lineWidth = 16; x.beginPath(); x.arc(256, 256, 210, 0, 7); x.stroke();
    x.fillStyle = '#eef4fa'; x.font = '900 230px "Instrument Sans", system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 256, 268); });
  const hpad = mk(new THREE.CircleGeometry(2.6, 48), new THREE.MeshStandardMaterial({ map: hpT, roughness: .7, transparent: true }), hp, 0, .01, 0, false); hpad.rotation.x = -Math.PI / 2;
  const hpl = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; hpl.push(mk(new THREE.SphereGeometry(.05, 8, 6), glow(0x3ecf8e, 1), hp, Math.cos(a) * 2.75, .05, Math.sin(a) * 2.75, false)); }
  tick((dt, T) => hpl.forEach((l, i) => l.material.emissiveIntensity = .4 + 2.5 * Math.max(0, Math.sin(T * 3 - i * .52)) ** 8));

  // ================================================================ grúa
  const crane = new THREE.Group(); crane.position.set(9.8, 0, 7.8); scene.add(crane);
  mk(new THREE.CylinderGeometry(.5, .7, .6, 16), yellow, crane, 0, .3, 0); mk(new THREE.BoxGeometry(.4, 4.2, .4), yellow, crane, 0, 2.6, 0);
  const jib = new THREE.Group(); jib.position.y = 4.6; crane.add(jib);
  mk(new THREE.BoxGeometry(5.5, .3, .3), yellow, jib, 1.9, 0, 0); mk(new THREE.BoxGeometry(.9, .7, .8), std(0x2b3a4a, .6), jib, -.6, -.1, 0);
  const cable = mk(new THREE.CylinderGeometry(.015, .015, 3), std(0x111, .5), jib, 4.3, -1.5, 0, false);
  const crate = mk(new RoundedBoxGeometry(.7, .5, .7, 2, .04), std(0x0072b2, .6), jib, 4.3, -3.2, 0);
  tick((dt, T) => { jib.rotation.y = -1.9 + Math.sin(T * .09) * .9; crate.rotation.y = Math.sin(T * .6) * .1; });

  // ================================================================ muelle y lancha
  const dock = new THREE.Group(); dock.position.set(0, 0, DECK_R + .2); scene.add(dock);
  for (let k = 0; k < 7; k++) mk(new THREE.BoxGeometry(2.2, .08, .5), std(0x6b5a48, .8), dock, 4.95, -.3 - k * .38, .25 + k * .48);   // escalera
  mk(new THREE.BoxGeometry(2.4, .14, 5.2), std(0x6b5a48, .8), dock, 4.95, -2.85, 5.2);
  for (const [x, z] of [[3.8, 3], [6.1, 3], [3.8, 7.6], [6.1, 7.6]]) mk(new THREE.CylinderGeometry(.12, .12, 2.4), std(0x4a3d30, .9), dock, x, -3.3, z);
  const boat = new THREE.Group(); boat.position.set(8.1, -3.0, 6.2); dock.add(boat);
  const hull = new THREE.Shape(); hull.moveTo(0, -3.1); hull.quadraticCurveTo(1.15, -1.6, 1.1, 1.6); hull.lineTo(.9, 2.1); hull.lineTo(-.9, 2.1); hull.lineTo(-1.1, 1.6); hull.quadraticCurveTo(-1.15, -1.6, 0, -3.1);
  const hg = new THREE.ExtrudeGeometry(hull, { depth: .9, bevelEnabled: true, bevelSize: .08, bevelThickness: .08 }); hg.rotateX(-Math.PI / 2);
  mk(hg, white, boat, 0, -.25, 0); mk(new THREE.BoxGeometry(2.25, .1, 5.1), std(0x0072b2, .5), boat, 0, .02, -.45);
  mk(new RoundedBoxGeometry(1.4, .8, 1.5, 2, .1), white, boat, 0, 1.0, .2); mk(new THREE.BoxGeometry(1.3, .35, 1.4), new THREE.MeshStandardMaterial({ color: 0x0b1a26, roughness: .05, metalness: .8 }), boat, 0, 1.15, .18);
  const boatName = canvasTex(512, 96, (x, w, h) => { x.fillStyle = '#0072b2'; x.font = '800 56px "Instrument Sans", system-ui'; x.textBaseline = 'middle'; x.fillText('PAVONE I', 18, 50); });
  const bn = mk(new THREE.PlaneGeometry(1.4, .27), new THREE.MeshBasicMaterial({ map: boatName, transparent: true }), boat, 1.17, .45, 1.0, false); bn.rotation.y = Math.PI / 2;
  tick((dt, T) => { boat.position.y = -3.0 + Math.sin(T * 1.1) * .12; boat.rotation.z = Math.sin(T * .9) * .04; boat.rotation.x = Math.sin(T * .7 + 1) * .025; });
  W.fx.boat = boat;

  // ================================================================ boyas y gaviotas
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * 6.283 + .3, r = 26 + R() * 14, by = new THREE.Group(); by.position.set(Math.cos(a) * r, -3.2, Math.sin(a) * r); scene.add(by);
    mk(new THREE.CylinderGeometry(.35, .5, .9, 12), std(i % 2 ? 0xd55e00 : 0xf2c230, .5), by, 0, .2, 0, false); mk(new THREE.CylinderGeometry(.05, .05, .8), steelD, by, 0, 1, 0, false);
    const l = mk(new THREE.SphereGeometry(.12, 8, 6), glow(i % 2 ? 0xff5a3c : 0x3ecf8e, 2), by, 0, 1.45, 0, false);
    tick((dt, T) => { by.position.y = -3.2 + Math.sin(T * 1.3 + i) * .25; by.rotation.z = Math.sin(T + i) * .12; l.material.emissiveIntensity = (T + i * .4) % 2 < .2 ? 5 : .3; });
  }
  const gullG = new THREE.BufferGeometry(); gullG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -.55, .12, -.1, -.1, 0, .12, 0, 0, 0, .55, .12, -.1, .1, 0, .12], 3)); gullG.computeVertexNormals();
  const gulls = []; for (let i = 0; i < 6; i++) { const g = mk(gullG, new THREE.MeshStandardMaterial({ color: 0xf4f6f8, side: THREE.DoubleSide, roughness: .8 }), scene, 0, 8, 0, false); gulls.push({ g, r: 14 + R() * 10, h: 6 + R() * 5, s: .12 + R() * .1, o: R() * 6.28 }); }
  tick((dt, T) => gulls.forEach(q => { const a = T * q.s + q.o; q.g.position.set(Math.cos(a) * q.r, q.h + Math.sin(T * .7 + q.o) * .8, Math.sin(a) * q.r); q.g.rotation.set(0, -a, Math.sin(a) * .3); const fl = Math.sin(T * 7 + q.o) * .35; const p = q.g.geometry.attributes.position; }));
  // aleteo: escalamos en y
  tick((dt, T) => gulls.forEach(q => { q.g.scale.y = 1 + Math.sin(T * 8 + q.o) * 1.5; }));

  // ================================================================ módulos de laboratorio
  const frameM = std(0x2b3a4a, .5, .6), deskTop = std(0xe6ebef, .3, .05), darkM = std(0x0b1118, .3, .4), chairM = std(0x1d2a36, .5, .3), seatM = std(0x30475b, .7);
  const wallM = std(0x2a3b4a, .6, .3);
  function desk(g, x, z, w = 2.2, d = .75, rot = 0) {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = rot; g.add(t);
    mk(new RoundedBoxGeometry(w, .05, d, 2, .015), deskTop, t, 0, .9, 0);
    for (const sx of [-1, 1]) mk(new THREE.BoxGeometry(.05, .9, d - .1), frameM, t, sx * (w / 2 - .06), .45, 0);
    return t;
  }
  function chair(g, x, z, rot) {
    const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = rot; g.add(c);
    mk(new THREE.CylinderGeometry(.03, .03, .4, 8), frameM, c, 0, .22, 0); mk(new THREE.CylinderGeometry(.24, .24, .03, 5), frameM, c, 0, .03, 0);
    mk(new RoundedBoxGeometry(.46, .07, .44, 2, .03), seatM, c, 0, .46, 0); mk(new RoundedBoxGeometry(.44, .5, .06, 2, .03), seatM, c, 0, .78, -.22);
    return c;
  }
  function screenTex(draw) { const c = document.createElement('canvas'); c.width = 512; c.height = 300; const x = c.getContext('2d'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x, t, draw }; }
  function monitor(t, x, z, col, kind, id) {
    const s = screenTex(); const m = mk(new THREE.BoxGeometry(.66, .4, .03), darkM, t, x, 1.2, z);
    mk(new THREE.PlaneGeometry(.62, .36), new THREE.MeshBasicMaterial({ map: s.t, toneMapped: false }), t, x, 1.2, z + .017, false);
    mk(new THREE.BoxGeometry(.04, .2, .04), frameM, t, x, 1.0, z - .02); mk(new THREE.BoxGeometry(.42, .015, .14), darkM, t, x, .93, z + .28);
    const S = { ...s, col, kind, k: R() * 10 }; (W.screens[id] = W.screens[id] || []).push(S); return S;
  }
  // estaciones: dónde se sienta o se para cada uno (coordenadas del mundo)
  const station = (sala, name, g, lx, lz, heading, anim, extra = {}) => {
    const v = new THREE.Vector3(lx, 0, lz).add(g.position);
    const st = { sala, name, x: v.x, z: v.z, heading, anim, ...extra };
    if (extra.kb) { const k = new THREE.Vector3(extra.kb[0], 0, extra.kb[1]).add(g.position); st.kb = { x: k.x, y: .925, z: k.z }; }
    if (extra.stand) { const k = new THREE.Vector3(extra.stand[0], 0, extra.stand[1]).add(g.position); st.stand = { x: k.x, z: k.z }; }
    W.stations[sala + ':' + name] = st; return st;
  };
  const obstLocal = (g, x0, z0, x1, z1) => W.obst.push([g.position.x + x0, g.position.z + z0, g.position.x + x1, g.position.z + z1]);
  const workDesk = (s, g, monCol, kind) => { const t = desk(g, 0, -.9); W.deskTops[s.id] = t; chair(g, -.5, -.15, 0); monitor(t, -.5, -.12, monCol, kind, s.id); obstLocal(g, -1.15, -1.3, 1.15, -.5);
    station(s.id, 'desk', g, -.5, -.18, Math.PI, 'type', { seat: true, seatH: .5, kb: [-.5, -.66], stand: [-.5, .45] }); return t; };

  for (const s of SALAS) {
    const g = new THREE.Group(); g.position.set(s.pos[0], 0, s.pos[2]); scene.add(g); W.salas[s.id] = g;
    const acc = s.color || ESTADOS[s.estado].color, accC = new THREE.Color(acc);
    // piso del módulo con luz de borde
    mk(new RoundedBoxGeometry(4.8, .06, 3.8, 2, .02), std(0x243444, .5, .25), g, 0, .03, 0, false);
    const ledM = new THREE.MeshStandardMaterial({ color: 0x050a10, emissive: accC, emissiveIntensity: 1.2, toneMapped: false });
    for (const [w, d, x, z] of [[4.8, .04, 0, 1.9], [.04, 3.8, -2.4, 0], [.04, 3.8, 2.4, 0]]) mk(new THREE.BoxGeometry(w, .03, d), ledM, g, x, .065, z, false);
    W.lamps.push({ material: ledM, base: 1.2 });
    const fadeMs = [];
    if (s.id !== 'hall') {
      // pared de fondo con costillas y franja de luz
      const wm = wallM.clone(); wm.transparent = true; fadeMs.push(wm);
      mk(new RoundedBoxGeometry(4.8, 1.25, .14, 2, .05), wm, g, 0, .625, -1.95);
      const gl = new THREE.MeshStandardMaterial({ color: 0x9fd6ff, transparent: true, opacity: .16, roughness: .05, metalness: .3, depthWrite: false }); fadeMs.push(gl);
      mk(new THREE.BoxGeometry(4.6, 1.3, .04), gl, g, 0, 1.9, -1.95, false);
      const capM = frameM.clone(); capM.transparent = true; fadeMs.push(capM); mk(new THREE.BoxGeometry(4.8, .08, .18), capM, g, 0, 2.58, -1.95);
      const strip = new THREE.MeshStandardMaterial({ color: 0x050a10, emissive: accC, emissiveIntensity: 1.6, transparent: true, toneMapped: false }); fadeMs.push(strip);
      mk(new THREE.BoxGeometry(4.6, .05, .02), strip, g, 0, 1.27, -1.87, false);
      const rib = frameM.clone(); rib.transparent = true; fadeMs.push(rib);
      for (const x of [-2.35, 2.35]) mk(new THREE.BoxGeometry(.12, 2.8, .2), rib, g, x, 1.4, -1.95);
      obstLocal(g, -2.45, -2.1, 2.45, -1.8);
    }
    const sg = sign(s.nombre, s.estado, acc); sg.position.set(0, s.id === 'hall' ? 2.6 : 3.05, -1.9); g.add(sg); s._sign = sg; fadeMs.push(sg.material);
    W.fade.push({ z: s.pos[2] - 1.9, x: s.pos[0], mats: fadeMs.map(m => ({ m, o: m.opacity })), k: 1 });
    const hit = mk(new THREE.BoxGeometry(4.8, 2.6, 3.8), new THREE.MeshBasicMaterial({ visible: false }), g, 0, 1.3, 0, false); hit.userData = { sala: s.id }; W.pick.push(hit);
    W.spots[s.id] = { pos: new THREE.Vector3(s.pos[0], 0, s.pos[2]) };
    // luz de la sala (más fuerte de noche)
    props(s, g, acc);
  }

  function props(s, g, acc) {
    if (s.id === 'mesa') {
      workDesk(s, g, COLORS.humano, 'raster');
      const tank = new THREE.Group(); tank.position.set(.5, .95, -.95); g.add(tank);
      mk(new THREE.CylinderGeometry(.34, .34, .55, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xaee3ff, transparent: true, opacity: .14, roughness: .02, side: THREE.DoubleSide, depthWrite: false }), tank, 0, .27, 0, false);
      mk(new THREE.CylinderGeometry(.36, .38, .06, 32), frameM, tank, 0, .02, 0); mk(new THREE.CylinderGeometry(.36, .36, .04, 32), frameM, tank, 0, .56, 0);
      const N = 180, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), base = new THREE.Color(COLORS.humano);
      for (let i = 0; i < N; i++) { const r = .28 * Math.sqrt(R()), a = R() * 6.283; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = .08 + R() * .4; pos[i * 3 + 2] = Math.sin(a) * r; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      tank.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: .03, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
      const lvl = new Float32Array(N), rate = Array.from({ length: N }, () => Math.exp(-2 + R() * 2.5)); let burst = 0, nextBurst = 3;
      const light = { intensity: 0 };
      W.fx.tank = { kick() { burst = .7; } };
      tick((dt) => {
        nextBurst -= dt; if (nextBurst < 0) { burst = .6; nextBurst = 4 + Math.random() * 8; } burst = Math.max(0, burst - dt); let sum = 0;
        for (let i = 0; i < N; i++) { if (Math.random() < rate[i] * dt * (burst > 0 ? 25 : 1)) lvl[i] = 1; lvl[i] *= Math.exp(-dt * 6); sum += lvl[i];
          const b = .12 + lvl[i] * 1.6; col[i * 3] = base.r * b + lvl[i] * .5; col[i * 3 + 1] = base.g * b + lvl[i] * .5; col[i * 3 + 2] = base.b * b + lvl[i] * .4; }
        geo.attributes.color.needsUpdate = true; light.intensity = .2 + sum * .035;
      });
      obstLocal(g, .1, -1.35, .9, -.55);
      station(s.id, 'tank', g, .5, -.2, Math.PI, 'inspect');
      // estímulo: anillo de electrodos (consola de pie)
      const con = new THREE.Group(); con.position.set(1.7, 0, .2); con.rotation.y = -1.2; g.add(con);
      mk(new THREE.CylinderGeometry(.06, .1, 1.0, 10), frameM, con, 0, .5, 0); const pan = mk(new RoundedBoxGeometry(.6, .4, .05, 2, .02), darkM, con, 0, 1.12, 0); pan.rotation.x = -.6;
      const sc = screenTex(); const sm = mk(new THREE.PlaneGeometry(.54, .34), new THREE.MeshBasicMaterial({ map: sc.t, toneMapped: false }), con, 0, 1.13, .03, false); sm.rotation.x = -.6; (W.screens[s.id] = W.screens[s.id] || []).push({ ...sc, col: COLORS.rataEst, kind: 'pulse', k: 0 });
      station(s.id, 'consola', g, 1.25, .42, 2.0, 'holoStand');
    }
    if (s.id === 'mapas') {
      workDesk(s, g, COLORS.eeg, 'curve');
      const hd = new THREE.Group(); hd.position.set(.55, 1.12, -.95); g.add(hd);
      mk(new THREE.SphereGeometry(.17, 32, 24), std(0xd8dde2, .5), hd).scale.set(.85, 1.05, 1);
      mk(new THREE.CylinderGeometry(.06, .08, .14, 16), std(0xd8dde2, .5), hd, 0, -.2, 0); mk(new THREE.CylinderGeometry(.11, .13, .05, 24), frameM, hd, 0, -.29, 0);
      const els = [];
      for (let i = 0; i < 32; i++) { const th = Math.acos(1 - R() * .95), phi = R() * 6.283; const v = new THREE.Vector3(Math.sin(th) * Math.cos(phi) * .85 * .172, Math.cos(th) * 1.05 * .172, Math.sin(th) * Math.sin(phi) * .172);
        const e = mk(new THREE.SphereGeometry(.013, 10, 8), glow(COLORS.eeg, .2), hd, v.x, v.y, v.z, false); e.userData.d = v.z * 2 + v.y; els.push(e); }
      tick((dt, T) => { hd.rotation.y = Math.sin(T * .3) * .5; const t = (T % 3) / .7; for (const e of els) { const k = Math.exp(-((t - 1 - e.userData.d * .6) ** 2) * 6); e.material.emissiveIntensity = .15 + 2.5 * k; } });
      station(s.id, 'cabeza', g, .55, -.2, Math.PI, 'inspect');
      // holograma de topografía (mapa de cuero cabelludo flotante)
      const holo = new THREE.Group(); holo.position.set(-1.6, 1.45, .3); g.add(holo);
      const disc = mk(new THREE.CircleGeometry(.45, 48), new THREE.MeshBasicMaterial({ color: COLORS.eeg, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), holo, 0, 0, 0, false);
      const ring = mk(new THREE.TorusGeometry(.45, .008, 6, 48), new THREE.MeshBasicMaterial({ color: COLORS.eeg, toneMapped: false }), holo, 0, 0, 0, false);
      mk(new THREE.CylinderGeometry(.18, .22, .9, 16), frameM, g, -1.6, .45, .3); mk(new THREE.CylinderGeometry(.2, .2, .03, 24), glow(COLORS.eeg, 1), g, -1.6, .91, .3, false);
      tick((dt, T) => { holo.rotation.y = T * .6; disc.material.opacity = .12 + .08 * Math.sin(T * 2); ring.rotation.x = Math.PI / 2; disc.rotation.x = Math.PI / 2; });
      obstLocal(g, -1.85, .05, -1.35, .55);
      station(s.id, 'holo', g, -1.05, .35, -1.57, 'holoStand');
    }
    if (s.id === 'finalspark') {
      workDesk(s, g, COLORS.finalspark, 'raster');
      const pl = new THREE.Group(); pl.position.set(.55, .93, -.9); g.add(pl); mk(new THREE.BoxGeometry(.5, .02, .3), std(0x203040, .4, .5), pl);
      const leds = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) leds.push(mk(new THREE.CylinderGeometry(.012, .012, .01, 10), glow(COLORS.finalspark, .2), pl, -.2 + j * .057, .015, -.1 + i * .066, false));
      tick((dt) => { for (const l of leds) l.material.emissiveIntensity = Math.max(.15, l.material.emissiveIntensity - dt * 3); if (Math.random() < dt * 5) leds[(Math.random() * leds.length) | 0].material.emissiveIntensity = 2.6; });
      // incubadora (caja con puerta de vidrio y luz)
      const inc = new THREE.Group(); inc.position.set(1.75, 0, -.7); g.add(inc);
      mk(new RoundedBoxGeometry(.8, 1.5, .7, 2, .04), white, inc, 0, .75, 0); mk(new THREE.BoxGeometry(.6, .9, .02), new THREE.MeshStandardMaterial({ color: 0x9fd6ff, transparent: true, opacity: .35, roughness: .05, emissive: 0x56B4E9, emissiveIntensity: .3 }), inc, 0, .95, .36, false);
      for (let k = 0; k < 3; k++) mk(new THREE.CylinderGeometry(.08, .08, .02, 16), glow(COLORS.finalspark, .8), inc, -.15 + k * .15, .7 + (k % 2) * .3, .1, false);
      obstLocal(g, 1.3, -1.1, 2.2, -.3);
      station(s.id, 'incubadora', g, 1.75, .05, Math.PI, 'inspect');
      station(s.id, 'placa', g, .55, -.2, Math.PI, 'inspect');
    }
    if (s.id === 'gusano') {
      workDesk(s, g, COLORS.raton, 'curve');
      const dish = new THREE.Group(); dish.position.set(.55, .93, -.9); g.add(dish);
      mk(new THREE.CylinderGeometry(.22, .22, .03, 32), new THREE.MeshStandardMaterial({ color: 0xbfe8d2, transparent: true, opacity: .35, roughness: .05 }), dish, 0, .015, 0);
      const worm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 1, 2, 3, 4, 5].map(i => new THREE.Vector3(-.12 + i * .05, .035, 0))), 24, .008, 6), glow(COLORS.raton, 1)); dish.add(worm);
      const p0 = worm.geometry.attributes.position.array.slice();
      tick((dt, T) => { const a = worm.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 3) a[i + 2] = p0[i + 2] + .025 * Math.sin(p0[i] * 40 - T * 3); worm.geometry.attributes.position.needsUpdate = true; dish.rotation.y = T * .1; });
      // microscopio
      const mic = new THREE.Group(); mic.position.set(-1.7, .9, -.85); g.add(mic);
      mk(new THREE.BoxGeometry(.5, .9, .5), frameM, g, -1.7, .45, -.85); mk(new THREE.BoxGeometry(.3, .04, .25), white, mic, 0, .03, 0);
      const arm = mk(new THREE.BoxGeometry(.06, .4, .06), white, mic, 0, .22, -.09); mk(new THREE.CylinderGeometry(.04, .03, .2, 12), white, mic, 0, .35, 0).rotation.x = -.5;
      obstLocal(g, -2.0, -1.15, -1.4, -.55);
      station(s.id, 'microscopio', g, -1.7, -.3, Math.PI, 'scope');
      station(s.id, 'placa', g, .55, -.2, Math.PI, 'inspect');
    }
    if (s.id === 'archivo') {
      const bookM = [0x3d5a73, 0x6b7f8f, 0x2f4a5e, 0x8a5a3c].map(c => std(c, .8));
      for (let k = 0; k < 3; k++) { const sh = new THREE.Group(); sh.position.set(-1.45 + k * 1.45, 0, -1.45); g.add(sh);
        mk(new THREE.BoxGeometry(1.25, 2.0, .42), std(0x1a2733, .7), sh, 0, 1.0, 0);
        for (let r = 0; r < 4; r++) for (let b = 0; b < 6; b++) mk(new THREE.BoxGeometry(.14, .32, .3), bookM[(R() * 4) | 0], sh, -.42 + b * .17, .38 + r * .44, .04); }
      obstLocal(g, -2.15, -1.75, 2.15, -1.15);
      const t = desk(g, .9, .35, 1.4, .7); chair(g, .9, .95, Math.PI); monitor(t, .2, -.12, '#aab4c0', 'list', s.id);
      obstLocal(g, .15, 0, 1.65, .7);
      station(s.id, 'desk', g, .9, 1.0, 0, 'read', { seat: true, seatH: .5, kb: [.9, .5], stand: [.9, 1.55] });
      station(s.id, 'estante', g, -1.45, -.65, Math.PI, 'inspect');
      station(s.id, 'estante2', g, 0, -.65, Math.PI, 'pin');
    }
    if (s.id === 'licuado') {
      const L = new THREE.Group(); L.position.set(0, 0, -.6); g.add(L);
      mk(new THREE.CylinderGeometry(.5, .6, .9, 32), std(0x1d2b39, .4, .5), L, 0, .45, 0);
      mk(new THREE.CylinderGeometry(.45, .35, 1.1, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: .16, roughness: .03, side: THREE.DoubleSide, depthWrite: false }), L, 0, 1.45, 0, false);
      const mod = mk(new THREE.IcosahedronGeometry(.16, 1), new THREE.MeshStandardMaterial({ color: 0x302a00, emissive: COLORS.eeg, emissiveIntensity: 1.3, roughness: .3, flatShading: true }), L, 0, 1.3, 0, false);
      const empties = [0, 1, 2].map(i => mk(new THREE.IcosahedronGeometry(.09, 0), new THREE.MeshStandardMaterial({ color: 0x2b3a4a, transparent: true, opacity: .35, wireframe: true }), L, Math.cos(i * 2.1) * .22, 1.6 + i * .12, Math.sin(i * 2.1) * .22, false));
      const pl = new THREE.PointLight(COLORS.eeg, 1.2, 3); pl.position.set(0, 1.3, 0); L.add(pl);
      // anillos de energía
      const rings = [0, 1].map(i => { const r = mk(new THREE.TorusGeometry(.62 + i * .1, .01, 6, 64), new THREE.MeshBasicMaterial({ color: COLORS.eeg, transparent: true, opacity: .5, toneMapped: false }), L, 0, .95, 0, false); r.rotation.x = Math.PI / 2; return r; });
      tick((dt, T) => { mod.rotation.y += dt * .6; mod.position.y = 1.3 + .05 * Math.sin(T * 1.4); empties.forEach((e, i) => { e.rotation.x += dt * .3; e.position.y = 1.65 + i * .12 + .03 * Math.sin(T + i); });
        rings.forEach((r, i) => { r.position.y = .95 + ((T * .35 + i * .5) % 1) * .9; r.material.opacity = .5 * (1 - ((T * .35 + i * .5) % 1)); }); });
      obstLocal(g, -.7, -1.3, .7, .1);
      station(s.id, 'licuadora', g, 0, .55, Math.PI, 'inspect');
      const t = desk(g, 1.55, .5, 1.1, .6, -Math.PI / 2); monitor(t, 0, -.1, COLORS.eeg, 'bars', s.id);
      obstLocal(g, 1.2, -.1, 1.9, 1.1);
      station(s.id, 'tablero', g, .95, .5, Math.PI / 2, 'holoStand');
    }
    if (s.id === 'cuaderno') {
      // pizarra de ideas
      const wb = new THREE.Group(); wb.position.set(-.9, 0, -1.4); g.add(wb);
      mk(new THREE.BoxGeometry(1.8, 1.1, .05), std(0xf4f6f8, .35), wb, 0, 1.55, 0); for (const x of [-.85, .85]) mk(new THREE.CylinderGeometry(.025, .025, 1.6), frameM, wb, x, .8, 0);
      const wbt = canvasTex(512, 300, (x, w, h) => { x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, w, h); x.strokeStyle = '#0072B2'; x.lineWidth = 4; x.font = '600 30px "Instrument Sans"'; x.fillStyle = '#16222e'; x.fillText('Idea → criterio → rivales', 24, 50);
        x.strokeRect(24, 80, 130, 70); x.strokeRect(190, 80, 130, 70); x.strokeRect(356, 80, 130, 70); x.beginPath(); x.moveTo(154, 115); x.lineTo(190, 115); x.moveTo(320, 115); x.lineTo(356, 115); x.stroke();
        x.fillStyle = '#D55E00'; x.fillText('¡fijar antes!', 200, 220); for (let i = 0; i < 5; i++) { x.fillStyle = ['#F0E442', '#56B4E9', '#009E73', '#CC79A7', '#E69F00'][i]; x.fillRect(24 + i * 34, 240, 26, 26); } });
      mk(new THREE.PlaneGeometry(1.74, 1.04), new THREE.MeshBasicMaterial({ map: wbt }), wb, 0, 1.55, .03, false);
      obstLocal(g, -1.85, -1.6, .05, -1.2);
      station(s.id, 'pizarra', g, -.9, -.75, Math.PI, 'pin');
      const t = desk(g, 1.1, -.6, 1.4, .7); chair(g, 1.1, 0, 0); mk(new THREE.BoxGeometry(.42, .02, .3), std(0xF0E442, .7), t, -.2, .93, 0).rotation.y = .2; mk(new THREE.BoxGeometry(.4, .015, .28), std(0xf4f2ec, .8), t, .3, .93, .05);
      obstLocal(g, .35, -1.0, 1.85, -.2);
      station(s.id, 'desk', g, 1.1, -.02, Math.PI, 'write', { seat: true, seatH: .5, kb: [1.1, -.48], stand: [1.1, .55] });
    }
    if (s.id === 'hall') {
      // recepción + barra de café + puesto de Claude
      mk(new RoundedBoxGeometry(2.4, 1.0, .6, 3, .08), std(0x1b2a38, .5, .3), g, .4, .5, -1.1); mk(new THREE.BoxGeometry(2.2, .06, .5), glow(0x56B4E9, .6), g, .4, 1.02, -1.1, false);
      obstLocal(g, -.85, -1.5, 1.65, -.7);
      const bar = new THREE.Group(); bar.position.set(-1.75, 0, -.8); g.add(bar);
      mk(new RoundedBoxGeometry(.9, 1.0, .6, 2, .05), std(0x5b4636, .7), bar, 0, .5, 0); const cm = mk(new RoundedBoxGeometry(.4, .45, .32, 2, .04), std(0x2b2b30, .3, .7), bar, 0, 1.23, -.05);
      const cl = mk(new THREE.SphereGeometry(.025, 8, 6), glow(0xff8a3c, 2), bar, .12, 1.34, .12, false); const steam = [];
      for (let i = 0; i < 4; i++) steam.push(mk(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .2, depthWrite: false }), bar, 0, 1.5, .05, false));
      tick((dt, T) => steam.forEach((p, i) => { const k = (T * .4 + i / 4) % 1; p.position.y = 1.5 + k * .5; p.position.x = Math.sin(T + i) * .04; p.material.opacity = .22 * (1 - k); p.scale.setScalar(1 + k * 2); }));
      obstLocal(g, -2.25, -1.15, -1.25, -.45);
      station(s.id, 'cafe', g, -1.75, -.15, Math.PI, 'pour');
      // letrero de bienvenida
      const wt = canvasTex(1024, 180, (x, w, h) => { x.fillStyle = '#eef4fa'; x.font = '700 96px "Source Serif 4", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Estación Pavone', w / 2, h / 2); });
      const wl = mk(new THREE.PlaneGeometry(3.6, .63), new THREE.MeshBasicMaterial({ map: wt, transparent: true, toneMapped: false, depthWrite: false }), g, .4, 1.5, -1.42, false);
      W.claudeHome = new THREE.Vector3(s.pos[0] + 1.75, 0, s.pos[2] + .6);
      mk(new THREE.CylinderGeometry(.42, .5, .25, 32), std(0x1b2a38, .4, .6), g, 1.75, .12, .6); mk(new THREE.TorusGeometry(.45, .02, 8, 48), glow(0xE8A17A, 1.2), g, 1.75, .26, .6, false).rotation.x = Math.PI / 2;
      W.pulsoHome = new THREE.Vector3(s.pos[0] - 2.2, 0, s.pos[2] + 1.3);
    }
  }
  // bancos y lugares para mirar el mar
  for (const [x, z, ry] of [[-10.3, 1.6, Math.PI / 2], [10.3, -1.0, -Math.PI / 2], [-3.6, -10.1, 0]]) {
    const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry; scene.add(b);
    mk(new RoundedBoxGeometry(1.6, .08, .45, 2, .02), std(0x6b5a48, .8), b, 0, .46, 0); for (const sx of [-.65, .65]) mk(new THREE.BoxGeometry(.06, .46, .4), frameM, b, sx, .23, 0);
    W.obst.push([x - .6, z - .6, x + .6, z + .6]);
  }
  for (const [n, x, z, h] of [['o', -10.4, -.6, -Math.PI / 2], ['e', 10.4, 1.4, Math.PI / 2], ['n', 3.4, -9.9, Math.PI], ['s', -4.6, 9.9, 0]])
    W.stations['mar:' + n] = { sala: 'mar', name: n, x, z, heading: h, anim: 'window' };
  addStark(scene, W, R);
  W.setMood = (name, sun, hemi) => {
    const m = MOODS[name];
    skyU.top.value.set(m.top); skyU.hor.value.set(m.hor); skyU.sunC.value.set(name === 'noche' ? 0x000000 : m.sun); skyU.sunDir.value.set(...m.sunDir);
    seaU.deep.value.set(m.sea); seaU.hi.value.set(m.seaHi); seaU.sky.value.set(m.hor); seaU.sunDir.value.set(...m.sunDir); seaU.sunC.value.set(m.sun); seaU.bio.value = m.bio; seaU.fogC.value.set(m.hor);
    stars.material.opacity = m.stars; moon.visible = name === 'noche';
    for (const l of W.lamps) { if (l.light) l.light.intensity = l.base * (name === 'dia' ? .55 : name === 'tarde' ? 1 : 1.4); else if (l.material) l.material.emissiveIntensity = l.base * (name === 'dia' ? .6 : 1.4); }
    beam.material.opacity = name === 'dia' ? .02 : name === 'tarde' ? .06 : .11;
  };
  return W;
}

// ---------------------------------------------------------------- pantallas vivas (se dibujan de a poco)
export function drawScreen(S, dt, T, busy) {
  S.k += dt; if (S.k < (busy ? .25 : .9)) return; S.k = Math.random() * .08;
  const { x, c } = S, w = c.width, h = c.height; x.fillStyle = '#07101a'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(120,150,180,.08)'; for (let i = 0; i < 10; i++) x.fillRect(0, i * 30, w, 1);
  if (S.kind === 'raster') { for (let i = 0; i < 40; i++) for (let j = 0; j < 30; j++) if (Math.random() < (busy ? .14 : .05)) { x.fillStyle = S.col; x.fillRect(10 + j * 16, 10 + i * 7, 3, 4); } }
  if (S.kind === 'curve') { x.strokeStyle = S.col; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 120; i++) { const xx = 10 + i * (w - 20) / 119, yy = h / 2 + Math.sin(i * .25 + T * 4) * 30 * Math.sin(i * .05 + T) + (Math.random() - .5) * 10; i ? x.lineTo(xx, yy) : x.moveTo(xx, yy); } x.stroke(); }
  if (S.kind === 'pulse') { x.strokeStyle = S.col; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 100; i++) { const xx = 10 + i * (w - 20) / 99, sp = ((i + Math.floor(T * 20)) % 25) === 0; const yy = h * .6 - (sp ? 110 : (Math.random() - .5) * 8); i ? x.lineTo(xx, yy) : x.moveTo(xx, yy); } x.stroke(); }
  if (S.kind === 'bars') { for (let i = 0; i < 4; i++) { const v = i === 0 ? .76 : [.66, .62, .5][i - 1]; x.fillStyle = i === 0 ? S.col : '#4a5a6a'; x.fillRect(40 + i * 110, h - 30 - v * 220, 70, v * 220); } }
  if (S.kind === 'list') { x.fillStyle = '#aab4c0'; for (let i = 0; i < 9; i++) x.fillRect(20, 20 + i * 30, 120 + ((i * 97 + Math.floor(T)) % 300), 10); }
  if (busy) { x.fillStyle = '#3ecf8e'; x.beginPath(); x.arc(w - 20, 20, 7 + Math.sin(T * 8) * 2, 0, 7); x.fill(); }
  S.t.needsUpdate = true;
}

// ---------------------------------------------------------------- Pulso: dron guía (diseño propio)
export function makePulso() {
  const shell = std(0xeef2f5, .35, .05), joint = std(0x1b2a38, .5, .35), dark = std(0x060b10, .15, .6), eyeM = glow(0x56B4E9, 2.4), coreM = new THREE.MeshStandardMaterial({ color: 0x0c1c2a, emissive: COLORS.humano, emissiveIntensity: 1.6, roughness: .2, flatShading: true });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = 1.4;
  const RB = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
  mk(RB(.42, .36, .34, .14), shell, body, 0, 0, 0);
  const core = mk(new THREE.IcosahedronGeometry(.06, 0), coreM, body, 0, .02, .175, false); mk(new THREE.TorusGeometry(.075, .01, 8, 24), joint, body, 0, .02, .172);
  mk(RB(.3, .12, .05, .05), dark, body, 0, .12, .16);
  const eyes = [-1, 1].map(s => { const e = mk(new THREE.CylinderGeometry(.026, .026, .01, 20), eyeM, body, s * .06, .12, .186, false); e.rotation.x = Math.PI / 2; return e; });
  const rotors = [];
  for (const [x, z] of [[-.32, -.2], [.32, -.2], [-.32, .2], [.32, .2]]) { mk(new THREE.CylinderGeometry(.015, .015, .14), joint, body, x * .7, .08, z * .7); const r = mk(new THREE.BoxGeometry(.32, .006, .03), new THREE.MeshStandardMaterial({ color: 0x9fb3c4, transparent: true, opacity: .6 }), body, x, .16, z, false); rotors.push(r); mk(new THREE.TorusGeometry(.17, .012, 6, 24), joint, body, x, .16, z).rotation.x = Math.PI / 2; }
  const shadow = mk(new THREE.CircleGeometry(.3, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .3, depthWrite: false }), root, 0, .02, 0, false); shadow.rotation.x = -Math.PI / 2;
  let talkUntil = 0; const goal = new THREE.Vector3(), cur = new THREE.Vector3(); let hasGoal = false;
  return {
    root, height: 1.6, isDrone: true,
    talk(s) { talkUntil = performance.now() / 1000 + s; },
    goTo(v) { goal.copy(v); hasGoal = true; },
    update(dt, T) {
      const talking = performance.now() / 1000 < talkUntil;
      if (hasGoal) { cur.copy(root.position); const d = goal.clone().sub(cur); const L = d.length(); if (L > .05) { root.position.addScaledVector(d, Math.min(1, dt * 1.4)); const yaw = Math.atan2(d.x, d.z); root.rotation.y += (Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y))) * Math.min(1, dt * 4); body.rotation.x = Math.min(.25, L * .1); } else body.rotation.x *= .9; }
      body.position.y = 1.4 + .08 * Math.sin(T * 2.2); body.rotation.z = talking ? .08 * Math.sin(T * 6) : .03 * Math.sin(T * 1.3);
      rotors.forEach((r, i) => r.rotation.y += dt * (40 + i));
      core.rotation.y += dt * 1.5; coreM.emissiveIntensity = 1.2 + (talking ? .9 * Math.abs(Math.sin(T * 9)) : .3 * Math.sin(T * 3));
      const blink = (T % 4) < .1 ? .1 : 1; eyes.forEach(e => e.scale.set(1, 1, blink)); shadow.material.opacity = .25 - .05 * Math.sin(T * 2.2);
    },
  };
}

// ---------------------------------------------------------------- Claude: holograma de luz cálida (forma abstracta propia)
export function makeClaude() {
  const C = new THREE.Color(0xE8A17A);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = 1.5;
  const coreM = new THREE.MeshStandardMaterial({ color: 0x2a140a, emissive: C, emissiveIntensity: 2.2, roughness: .3 });
  const core = mk(new THREE.SphereGeometry(.17, 32, 24), coreM, body, 0, 0, 0, false);
  const shellM = new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: .14, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const shellMesh = mk(new THREE.SphereGeometry(.3, 32, 24), shellM, body, 0, 0, 0, false);
  const rings = [0, 1, 2].map(i => { const r = mk(new THREE.TorusGeometry(.36 + i * .06, .007, 6, 96), new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: .7 - i * .15, toneMapped: false }), body, 0, 0, 0, false); r.rotation.set(1.2 + i * .5, i * .9, 0); return r; });
  const N = 60, pp = new Float32Array(N * 3), seeds = Array.from({ length: N }, () => [Math.random() * 6.28, Math.random() * 6.28, .4 + Math.random() * .35]);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  body.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: C, size: .025, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
  const light = new THREE.PointLight(C, 2.5, 4); body.add(light);
  const beam = mk(new THREE.CylinderGeometry(.03, .35, 1.3, 24, 1, true), new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: .08, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), root, 0, .65, 0, false);
  let talkUntil = 0, think = 0; const goal = new THREE.Vector3(); let hasGoal = false;
  return {
    root, height: 1.9, isHolo: true,
    talk(s) { talkUntil = performance.now() / 1000 + s; },
    thinking(on) { think = on ? 1 : 0; },
    goTo(v) { goal.copy(v); hasGoal = true; },
    update(dt, T) {
      const talking = performance.now() / 1000 < talkUntil, busy = talking || think;
      if (hasGoal) { const d = goal.clone().sub(root.position); if (d.length() > .03) root.position.addScaledVector(d, Math.min(1, dt * 1.1)); }
      body.position.y = 1.5 + .07 * Math.sin(T * 1.7);
      rings.forEach((r, i) => { r.rotation.x += dt * (.4 + i * .3) * (busy ? 3 : 1); r.rotation.y += dt * (.25 + i * .2) * (busy ? 3 : 1); });
      const pulse = busy ? .5 + .5 * Math.abs(Math.sin(T * 7)) : .5 + .5 * Math.sin(T * 1.6);
      coreM.emissiveIntensity = 1.6 + pulse * 1.4; shellMesh.scale.setScalar(1 + pulse * .12); light.intensity = 1.8 + pulse * 1.8; beam.material.opacity = .05 + pulse * .05;
      for (let i = 0; i < N; i++) { const s = seeds[i], a = s[0] + T * (busy ? 1.6 : .5), b = s[1] + T * .3; pp[i * 3] = Math.cos(a) * Math.sin(b) * s[2]; pp[i * 3 + 1] = Math.cos(b) * s[2] * .8; pp[i * 3 + 2] = Math.sin(a) * Math.sin(b) * s[2]; }
      pg.attributes.position.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- fundir lo que no se mueve: cientos de piezas pasan a ser unas pocas
// (misma pinta, muchísimo menos trabajo para la placa de video). Detecta solo qué está quieto corriendo la animación un rato.
export function bakeStatic(scene, W) {
  scene.updateMatrixWorld(true);
  const pick = new Set(W.pick), cand = [];
  scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.visible && o.material && !Array.isArray(o.material) && o.material.visible !== false && !o.material.isShaderMaterial && !pick.has(o) && !o.userData.noBake && !o.geometry.morphAttributes.position) cand.push(o); });
  const before = cand.map(o => o.matrixWorld.clone());
  const mats = [...new Set(cand.map(o => o.material))], msig = m => [m.color && m.color.getHexString(), m.emissive && m.emissive.getHexString(), m.emissiveIntensity, m.opacity, m.visible].join('|');
  const m0 = new Map(mats.map(m => [m, msig(m)]));
  let T = 0; for (let i = 0; i < 45; i++) { T += .137; for (const f of W.tick) f(.137, T); } scene.updateMatrixWorld(true);
  const lampMats = new Set(W.lamps.map(l => l.material).filter(Boolean)); for (const f of W.fade) for (const { m } of f.mats) lampMats.add(m); for (const f of W.shell || []) for (const { m } of f.mats) lampMats.add(m);
  // materiales quietos e iguales se comparten (así se pueden fundir juntos); los que cambian se quedan solos
  const shareKey = m => [m.type, m.color && m.color.getHexString(), m.emissive && m.emissive.getHexString(), m.emissiveIntensity, m.roughness, m.metalness, m.map && m.map.uuid, m.emissiveMap && m.emissiveMap.uuid, m.transparent, m.opacity, m.side, m.blending, m.depthWrite, m.toneMapped, m.wireframe, m.flatShading].join('|');
  const canon = new Map();
  const groups = new Map();
  cand.forEach((o, i) => { if (!o.matrixWorld.equals(before[i])) return; let m = o.material;
    if (!lampMats.has(m) && msig(m) === m0.get(m)) { const k = shareKey(m); if (!canon.has(k)) canon.set(k, m); m = canon.get(k); }
    const k = m.uuid + (o.castShadow ? 'S' : ''); o.userData._m = m; (groups.get(k) || groups.set(k, []).get(k)).push(o); });
  let removed = 0, made = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map(m => { let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals(); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.clearGroups(); g.applyMatrix4(m.matrixWorld); return g; });
    let merged; try { merged = mergeGeometries(geos, false); } catch { merged = null; } if (!merged) continue;
    const mesh = new THREE.Mesh(merged, list[0].userData._m || list[0].material); mesh.castShadow = list.some(m => m.castShadow); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh);
    for (const m of list) m.parent.remove(m); removed += list.length; made++;
  }
  // sombras: solo las proyectan las cosas grandes (las chiquitas casi no se notan y cuestan)
  scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.castShadow) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < .3) o.castShadow = false; } });
  return { removed, made };
}
