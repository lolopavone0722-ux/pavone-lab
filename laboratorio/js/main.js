// Estación Pavone — laboratorio virtual en el medio del mar.
// Escena, cámara, tripulación, Claude, Pulso, paneles, herramientas de trabajo, paleta de comandos, minimapa y modo cine.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildWorld, makePulso, makeClaude, drawScreen, moodForHour, MOODS, DECK_R, bakeStatic } from './world.js';
import { loadAvatar } from './rig.js';
import { makeCrew } from './crew.js';
import { SALAS, CIENTIFICOS, ESTADOS, GLOSARIO, RECORRIDO, COLORS } from './data.js';
import { prefs, localAnswer, answer, geminiModels, groqModels } from './chat.js';
import { store, QUIEN, quienNombre, FUENTES, RIVALES, REGLAS, PEDIDOS, buildPrompt, expText, expProblems, searchAll, fmtDate } from './work.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), panel = $('#panel'), canvas = $('#gl');
const last2 = n => n.split(' ').slice(-1)[0];
let modo = prefs.get('modo', 'simple');
const salaOf = id => SALAS.find(s => s.id === id);
const colorSala = s => s.color || ESTADOS[s.estado].color;

// ================================================================ escena
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let pr = Math.min(devicePixelRatio || 1, prefs.get('pr', 1.25)); renderer.setPixelRatio(pr); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x0e2236, 40, 140);
const camera = new THREE.PerspectiveCamera(42, 1, .1, 900);
const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x0b1218, .7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 60 }); sun.shadow.bias = -.0004; scene.add(sun, sun.target);
const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5;
const world = buildWorld(scene);
const baked = bakeStatic(scene, world); console.info('estación: piezas fundidas', baked);
// brillo (bloom): le da el resplandor a las luces y hologramas; se puede apagar en Configuración
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .55, .5, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());
let useBloom = prefs.get('bloom', innerWidth > 820);

let moodPref = prefs.get('mood', 'auto'), moodNow = null;
function applyMood() {
  const name = moodPref === 'auto' ? moodForHour(new Date().getHours()) : moodPref; if (name === moodNow) return; moodNow = name;
  const m = MOODS[name]; world.setMood(name); scene.fog.color.set(m.hor); hemi.color.set(m.amb); hemi.intensity = m.hemi; sun.color.set(m.sun); sun.intensity = m.sunI;
  sun.position.set(...m.sunDir).normalize().multiplyScalar(30); renderer.toneMappingExposure = name === 'noche' ? 1.15 : 1.05; scene.environmentIntensity = name === 'dia' ? .55 : name === 'tarde' ? .38 : .22; bloom.strength = name === 'dia' ? .35 : name === 'tarde' ? .5 : .6;
  $('#bMood').textContent = (moodPref === 'auto' ? 'Auto · ' : '') + { dia: '☀ Día', tarde: '🌅 Atardecer', noche: '🌙 Noche' }[name];
}
$('#bMood').onclick = () => { const o = ['auto', 'dia', 'tarde', 'noche']; moodPref = o[(o.indexOf(moodPref) + 1) % 4]; prefs.set('mood', moodPref); moodNow = null; applyMood(); };
applyMood(); setInterval(applyMood, 60000);
const clockEl = $('#clock'); const tickClock = () => clockEl.textContent = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); tickClock(); setInterval(tickClock, 15000);

// ================================================================ cámara: girar (arrastrar), mover (clic derecho / shift / WASD), zoom (rueda / pellizco)
const cam = { target: new THREE.Vector3(0, .6, 1), yaw: .35, pitch: .72, dist: 30 };
const camGoal = { target: cam.target.clone(), yaw: .35, pitch: .72, dist: 30 };
let follow = null;
const placeCam = () => { const cp = Math.cos(cam.pitch); camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * cp * cam.dist); camera.lookAt(cam.target); };
function flyTo(pos, dist = 8, pitch = .5, yaw) { follow = null; camGoal.target.set(pos.x, pos.y || 1.0, pos.z); camGoal.dist = dist; camGoal.pitch = pitch; if (yaw !== undefined) camGoal.yaw = nearYaw(yaw); }
// cámara de primer plano: los módulos están abiertos hacia +z, así que nunca la ponemos detrás de la pared del fondo
const frontYaw = h => Math.cos(h) > -.15 ? h : (Math.sin(h) >= 0 ? .55 : -.55);
const nearYaw = y => camGoal.yaw + Math.atan2(Math.sin(y - camGoal.yaw), Math.cos(y - camGoal.yaw));
function overview() { follow = null; camGoal.target.set(0, .6, .8); camGoal.dist = innerWidth < 820 ? 46 : 35; camGoal.pitch = .78; }
const ptrs = new Map(); let drag = null, moved = 0, pinch0 = 0, panMode = false;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; moved = 0; panMode = e.button === 2 || e.shiftKey; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } canvas.style.cursor = 'grabbing'; stopCine(); });
canvas.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); camGoal.dist = THREE.MathUtils.clamp(camGoal.dist * pinch0 / Math.max(d, 1), 2.5, 55); pinch0 = d; moved = 99; return; }
  const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
  if (panMode) { follow = null; pan(-dx * camGoal.dist * .0016, -dy * camGoal.dist * .0016); }
  else { camGoal.yaw -= dx * .005; camGoal.pitch = THREE.MathUtils.clamp(camGoal.pitch + dy * .004, .08, 1.45); }
});
function pan(dx, dz) { const s = Math.sin(camGoal.yaw), c = Math.cos(camGoal.yaw); camGoal.target.x = THREE.MathUtils.clamp(camGoal.target.x + dx * c + dz * s, -20, 20); camGoal.target.z = THREE.MathUtils.clamp(camGoal.target.z - dx * s + dz * c, -20, 24); }
const up = e => { ptrs.delete(e.pointerId); canvas.style.cursor = 'grab'; if (e.type === 'pointerup' && moved < 6) pick(e); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); stopCine(); camGoal.dist = THREE.MathUtils.clamp(camGoal.dist * (1 + Math.sign(e.deltaY) * .1), 2.5, 55); }, { passive: false });
const keys = new Set();
addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); return; }
  if (e.key === 'Escape') { if (!$('#pal').hidden) return closePal(); closePanel(); endTour(); stopCine(); overview(); return; }
  if (typing) return;
  const k = e.key.toLowerCase();
  if (k === 't') openTablero(); else if (k === 'e') openExp(); else if (k === 'c') openClaude(); else if (k === 'm') openPlano();
  else if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

// ================================================================ tripulación, Pulso y Claude
const tags = $('#tags'), people = {};
const feedLog = [];
function feed(who, text, color) {
  const t = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  feedLog.unshift({ t, who, text, color }); if (feedLog.length > 60) feedLog.pop();
  const f = $('#feed'); const el = document.createElement('div'); el.className = 'ev'; el.innerHTML = `<time>${t}</time><span>${who ? `<b style="color:${color || 'inherit'}">${esc(who)}</b> · ` : ''}${esc(text)}</span>`;
  f.prepend(el); while (f.children.length > 4) f.lastChild.remove();
}
const crew = makeCrew(scene, world, (p, label) => { if (Math.random() < .55 || label.startsWith('Trabajando')) feed(last2(p.sci.nombre), label, colorSala(salaOf(p.sci.sala))); });
function makeTag(id, name, color, cls = '') {
  const b = document.createElement('button'); b.className = 'tag ' + cls; b.innerHTML = `<i style="background:${color};color:${color}"></i><div><b>${esc(name)}</b><small></small></div>`;
  b.onclick = () => id === 'claude' ? openClaude() : openSci(id); tags.appendChild(b); return b;
}
const pulso = makePulso(); pulso.root.position.copy(world.pulsoHome); scene.add(pulso.root); pulso.goTo(world.pulsoHome);
const claude = makeClaude(); claude.root.position.copy(world.claudeHome); scene.add(claude.root); claude.goTo(world.claudeHome);
people.pulso = { obj: pulso, sci: CIENTIFICOS.find(c => c.id === 'pulso'), tag: makeTag('pulso', 'Pulso', '#56B4E9'), status: () => 'Guía de la base' };
people.claude = { obj: claude, sci: { id: 'claude', nombre: 'Claude' }, tag: makeTag('claude', 'Claude', '#E8A17A', 'claude'), status: () => claudeStatus };
let claudeStatus = 'En su puesto, en el Hall';
for (const k of ['pulso', 'claude']) { const o = people[k].obj; o.root.traverse(m => { if (m.isMesh) m.userData.sci = k; }); const hit = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 1.2), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 1.5; hit.userData = { sci: k }; o.root.add(hit); world.pick.push(hit); }

let loaded = 0; const toLoad = CIENTIFICOS.filter(c => c.avatar);
toLoad.forEach((c, i) => {
  loadAvatar(c.avatar).then(a => {
    const p = crew.add(c, a.gltf, a.eye, i);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 1.8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .9; hit.userData = { sci: c.id }; p.root.add(hit); world.pick.push(hit);
    people[c.id] = { obj: p, sci: c, tag: makeTag(c.id, c.nombre, colorSala(salaOf(c.sala))), status: () => p.status };
    loaded++; $('#bootmsg').textContent = `Subió a bordo: ${c.nombre} (${loaded} de ${toLoad.length})`; if (loaded === toLoad.length) hideBoot();
  }).catch(e => { console.warn('avatar', c.id, e); loaded++; if (loaded === toLoad.length) hideBoot(); });
});
function hideBoot() { bootT = performance.now(); const b = $('#boot'); if (!b) return; b.style.opacity = 0; setTimeout(() => b.remove(), 800); feed('Pulso', 'Bienvenido a bordo. Todos a sus puestos.', '#56B4E9'); syncAssign(); if (!prefs.get('vioTour2', false)) setTimeout(startTour, 1200); }
setTimeout(() => { if ($('#boot')) hideBoot(); }, 15000);

// ================================================================ elegir cosas en la escena
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(world.pick, false); if (!hits.length) return;
  const sciHit = hits.find(h => h.object.userData.sci); if (sciHit && sciHit.distance < hits[0].distance + .8) { const id = sciHit.object.userData.sci; return id === 'claude' ? openClaude() : openSci(id); }
  if (hits[0].object.userData.sala) openSala(hits[0].object.userData.sala);
}

// ================================================================ glosario
const GT = Object.keys(GLOSARIO).sort((a, b) => b.length - a.length);
function gloss(text) {
  let h = esc(text); const used = new Set();
  for (const t of GT) { if (used.has(t)) continue; const re = new RegExp(`(^|[^\\wáéíóúñ])(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\wáéíóúñ])`, 'i'); if (re.test(h)) { h = h.replace(re, `$1<abbr class="g" tabindex="0" data-g="${esc(t)}">$2</abbr>`); used.add(t); } }
  return h;
}
const tip = $('#tip');
function showTip(el) { const [d, ej] = GLOSARIO[el.dataset.g] || ['', '']; tip.innerHTML = `<b>${esc(el.dataset.g)}</b>${esc(d)}${ej ? '<br><i>' + esc(ej) + '</i>' : ''}`; tip.hidden = false; const r = el.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - 310, Math.max(8, r.left)) + 'px'; tip.style.top = (r.bottom + 8 + 130 > innerHeight ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + 'px'; }
document.addEventListener('mouseover', e => { const a = e.target.closest && e.target.closest('abbr.g'); if (a) showTip(a); else tip.hidden = true; });
document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('abbr.g')) showTip(e.target); });
document.addEventListener('focusout', () => tip.hidden = true);

// ================================================================ panel
let current = null;
function openPanel(html, sel) {
  panel.innerHTML = html; panel.hidden = false; app.classList.add('with-panel'); current = sel; resize();
  const x = panel.querySelector('.x'); if (x) x.onclick = () => { closePanel(); overview(); };
  $$('#rail button').forEach(b => b.classList.toggle('on', b.dataset.p === sel.tipo));
  for (const id in people) if (people[id].obj.selected !== undefined || true) people[id].obj.selected = sel.tipo === 'sci' && sel.id === id;
}
function closePanel() {
  panel.hidden = true; app.classList.remove('with-panel'); if (current && current.tipo === 'sci') crew.hold(current.id, false);
  current = null; resize(); $$('#rail button').forEach(b => b.classList.remove('on')); for (const id in people) people[id].obj.selected = false; claude.thinking(false);
}
const st = e => `<span class="st"><i style="background:${ESTADOS[e].color}"></i>${modo === 'simple' ? ESTADOS[e].simple : ESTADOS[e].cient}</span>`;
const head = (dot, title, sub, crumb) => `<div class="ph"><div class="dot" style="background:${dot}">${dot.startsWith('url') ? '' : ''}</div><div class="pt"><h2>${esc(title)}</h2><p>${sub}</p></div><button class="x" aria-label="Cerrar">✕</button></div><div class="crumb">Estación Pavone › ${esc(crumb)}</div>`;
const headFace = (id, title, sub, crumb) => `<div class="ph"><div class="dot face ${id === 'claude' ? 'orb' : ''}">${id === 'claude' ? '' : faceImg(id)}</div><div class="pt"><h2>${esc(title)}</h2><p>${sub}</p></div><button class="x" aria-label="Cerrar">✕</button></div><div class="crumb">Estación Pavone › ${esc(crumb)}</div>`;
const faceImg = id => id === 'pulso' ? '<div style="width:100%;height:100%;background:radial-gradient(circle at 40% 35%,#fff,#cfe3f2 45%,#56B4E9)"></div>' : `<img alt="" src="${portraits[id] || ''}">`;
const face = id => id === 'claude' ? '<div class="face orb"></div>' : id === 'lorenzo' ? '<div class="face" style="background:#2b3a4a">LP</div>' : `<div class="face">${faceImg(id)}</div>`;

function whoIsHere(salaId) {
  const g = world.spots[salaId].pos; const here = Object.values(people).filter(p => p.obj.root && p.obj.root.position.distanceTo(g) < 3.2 && p.sci.id !== 'pulso');
  return here.length ? here.map(p => `<button class="tm sm" data-sci="${p.sci.id}" style="min-height:52px">${face(p.sci.id)}<div><b style="font-size:14px">${esc(p.sci.nombre)}</b><span>${esc(p.status())}</span></div></button>`).join('') : '<p class="empty">Ahora no hay nadie en esta sala.</p>';
}
function openSala(id) {
  const s = salaOf(id); if (!s) return; stopCine();
  flyTo(world.spots[id].pos, 8.5, .55); claude.goTo(world.spots[id].pos.clone().add(new THREE.Vector3(2.0, 0, 1.6))); claudeStatus = 'Acompañándote en ' + s.nombre;
  const sci = CIENTIFICOS.find(c => c.id === s.cientifico);
  const txt = (modo === 'simple' ? s.simple : s.cient).map(p => `<p>${gloss(p)}</p>`).join('');
  let extra = '';
  if (s.reglas) extra += `<div class="card"><h3>Reglas de oro</h3><ul class="l">${s.reglas.map(r => `<li>${gloss(r)}</li>`).join('')}</ul></div>`;
  if (s.aviso) extra += `<div class="warn">⚠️ ${esc(s.aviso)}</div>`;
  if (s.tabla && modo === 'cient') extra += `<div class="card"><h3>${esc(s.tabla.titulo)}</h3><div class="tbl"><table><tr>${s.tabla.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${s.tabla.filas.map(f => `<tr>${f.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div><span class="src">${esc(s.tabla.fuente)} · n en cada fila</span></div>`;
  if (s.tabla && modo === 'simple') extra += `<div class="card"><h3>En números, sin vueltas</h3><p>Con 10 caras propias, el kit acierta <b>76 de cada 100</b> comparaciones; la IA normal, 66; y una red "eco" (reservorio), 62. Probado en 25 personas que el modelo nunca había visto.</p><span class="src">Datos: ERP CORE (Kappenman et al. 2021) · n = 25 personas</span></div>`;
  if (s.lista) extra += `<div class="card"><h3>Lo que archivamos</h3><ul class="l">${s.lista.map(([a, b]) => `<li><b>${esc(a)}:</b> ${gloss(b)}</li>`).join('')}</ul></div>`;
  if (s.adentro) extra += `<div class="card"><h3>Adentro (${s.adentro.length})</h3><ul class="l">${s.adentro.map(([a, b]) => `<li><b>${esc(a)}:</b> ${gloss(b)}</li>`).join('')}</ul></div><div class="card"><h3>Afuera, con motivo</h3><ul class="l">${s.afuera.map(([a, b]) => `<li><b>${esc(a)}:</b> ${gloss(b)}</li>`).join('')}</ul></div><div class="card"><h3>Próximos pasos</h3><ul class="l">${s.proximos.map(p => `<li>${gloss(p)} <button class="sm ghost" data-task="${esc(p)}" title="Pasarlo al tablero">＋ tarea</button></li>`).join('')}</ul></div>`;
  const tools = { mesa: `<button class="go" data-go="exp">Diseñar un experimento</button>`, cuaderno: `<button class="go" data-go="notas">Abrir mis notas</button>`, archivo: `<button data-go="bitacora">Bitácora rápida</button>`, licuado: `<button data-go="claudeFase" class="cl">Pedirle a Claude la próxima fase</button>` }[id] || '';
  openPanel(head(colorSala(s), s.nombre, st(s.estado), s.nombre) +
    `<div class="pb">${tools ? `<div class="row">${tools}</div>` : ''}${txt}${extra}
    <div class="card"><h3>Quién está acá ahora</h3><div class="team" id="here">${whoIsHere(id)}</div></div>
    ${sci && sci.id !== 'pulso' ? `<button class="tm" id="toSci">${face(sci.id)}<div><b>Hablar con ${esc(sci.nombre)}</b><span>${esc(sci.cargo)}</span></div></button>` : ''}</div>`, { tipo: 'sala', id });
  wireCommon();
  const b = $('#toSci'); if (b) b.onclick = () => openSci(sci.id);
  panel.querySelectorAll('[data-task]').forEach(b => b.onclick = () => { store.addTask(b.dataset.task, 'lorenzo', 'licuado'); toast('Agregado al tablero.'); });
}
function wireCommon() {
  panel.querySelectorAll('[data-sci]').forEach(b => b.onclick = () => b.dataset.sci === 'claude' ? openClaude() : openSci(b.dataset.sci));
  panel.querySelectorAll('[data-go]').forEach(b => b.onclick = () => ({ exp: () => openExp(), notas: () => openTablero('notas'), bitacora: () => openTablero('bitacora'), claudeFase: () => openClaude({ tipo: 'fase' }) })[b.dataset.go]());
}

// ================================================================ científicos y charla
const chats = prefs.get('chats', {});
function openSci(id, pregunta) {
  const P = people[id]; if (!P) return; stopCine(); const c = P.sci;
  const r = P.obj.root.position; const yaw = (P.obj.heading ?? P.obj.root.rotation.y);
  flyTo(new THREE.Vector3(r.x, 1.25, r.z), 3.8, .2, frontYaw(yaw)); follow = P.obj.root;
  const motor = { gemini: 'Gemini (Groq de respaldo)', groq: 'Groq (Gemini de respaldo)', local: 'local (sin internet)' }[prefs.get('motor', 'local')];
  const sala = salaOf(c.sala);
  openPanel(headFace(id, c.nombre, esc(c.cargo), c.nombre) + `<div class="pb">
    <div class="card"><p>${esc(c.especialidad)}</p><p><i>${esc(c.frase)}</i></p><p class="src">Ahora: <b id="nowSt" style="color:var(--ink)">${esc(P.status())}</b></p><p class="src">Personaje ficticio · motor: ${motor}</p>
      <div class="row">${id !== 'pulso' ? '<button class="sm" id="llamar">Llamarlo</button><button class="sm" id="seguir">Seguir con la cámara</button>' : ''}<button class="sm" id="asignar">＋ Darle una tarea</button></div></div>
    <div class="chips"><button data-q="Explicame esto">Explicame esto</button><button data-q="Proponé un experimento">Proponé un experimento</button><button data-q="Criticá mi idea">Criticá mi idea</button><button data-q="¿Qué estás haciendo?">¿Qué estás haciendo?</button></div>
    <div class="msgs" id="msgs"></div></div>
    <div class="comp"><textarea id="q" rows="2" placeholder="Preguntale a ${esc(c.nombre.split(' ').slice(-2).join(' '))}…"></textarea><div class="row"><button class="go" id="send" style="flex:1">Enviar</button><button id="reu" title="Los 5 opinan en ronda">Reunión de laboratorio</button></div></div>`, { tipo: 'sci', id });
  const msgs = $('#msgs'), hist = chats[id] || (chats[id] = []);
  const draw = (typing) => { msgs.innerHTML = hist.map(m => `<div class="msg ${m.de}">${m.quien && m.quien !== c.nombre ? `<b>${esc(m.quien)}</b>\n` : ''}${m.de === 'ellos' ? gloss(m.text) : esc(m.text)}${m.fuente ? `<small>${esc(m.fuente)}</small>` : ''}</div>`).join('') + (typing ? '<div class="typing"><i></i><i></i><i></i></div>' : '') || `<p class="empty">Todavía no hablaron. Probá un botón de arriba.</p>`; const pb = panel.querySelector('.pb'); pb.scrollTop = pb.scrollHeight; };
  draw();
  const ask = async (q, quien = c) => {
    if (!q.trim()) return; if (quien === c) hist.push({ de: 'yo', text: q }); draw(true);
    let a;
    const pp = people[quien.id];
    if (q === '¿Qué estás haciendo?') a = { text: `${pp ? pp.status() + '.' : ''} ${quien.haciendo || ''}`.trim(), fuente: 'Tarjeta de trabajo de ' + quien.nombre };
    else if (prefs.get('motor', 'local') !== 'local') { a = await answer(quien, q, modo, hist, quien._motor); if (a.aviso) toast(a.aviso + ' Respondí con el motor local.'); }
    else { await new Promise(r => setTimeout(r, 450)); a = localAnswer(quien, q, modo); }
    hist.push({ de: 'ellos', text: a.text, fuente: a.fuente, quien: quien.nombre }); if (hist.length > 80) hist.splice(0, hist.length - 80); prefs.set('chats', chats);
    if (pp) { const o = pp.obj; const secs = Math.min(9, 1.5 + a.text.length / 40); if (o.talk) o.talk(secs); else o.speak = secs; pp.tag.classList.add('talk'); setTimeout(() => pp.tag.classList.remove('talk'), 4000); }
    if (current && current.id === id) draw();
  };
  panel.querySelectorAll('.chips button').forEach(b => b.onclick = () => ask(b.dataset.q));
  const q = $('#q'); $('#send').onclick = () => { ask(q.value); q.value = ''; };
  q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#send').click(); } };
  $('#reu').onclick = async () => {
    const idea = q.value.trim() || 'Usar el gemelo evocado en FS369 mirando antes la actividad del día.'; q.value = '';
    hist.push({ de: 'yo', text: 'Reunión de laboratorio: ' + idea }); draw();
    // dos cerebros: si tenés Gemini y Groq, la mitad de la mesa piensa con cada uno (opiniones más variadas)
    const both = prefs.get('geminiKey', '') && prefs.get('groqKey', '');
    let i = 0; for (const k of ['varela', 'rios', 'quiroga', 'sosa', 'brandt']) if (people[k]) { const sc = { ...people[k].sci, _motor: both ? (i++ % 2 ? 'groq' : 'gemini') : undefined }; await ask(`Opiná en dos frases sobre esta idea: ${idea}`, sc); }
  };
  const ll = $('#llamar'); if (ll) ll.onclick = () => { crew.hold(id, true); P.obj.wave = 2.2; toast(`${last2(c.nombre)} dejó lo que hacía y te escucha.`); };
  const sg = $('#seguir'); if (sg) sg.onclick = () => { follow = P.obj.root; camGoal.dist = 6; camGoal.pitch = .45; toast('La cámara lo sigue. Arrastrá para soltarla.'); };
  $('#asignar').onclick = () => { const t = prompt(`¿Qué tarea le das a ${c.nombre}?`); if (t && t.trim()) { store.addTask(t.trim(), id, c.sala, 'curso'); toast(`${last2(c.nombre)} se pone con eso.`); } };
  if (pregunta) ask(pregunta);
}
setInterval(() => { const n = $('#nowSt'); if (n && current && current.tipo === 'sci' && people[current.id]) n.textContent = people[current.id].status(); const h = $('#here'); if (h && current && current.tipo === 'sala') { h.innerHTML = whoIsHere(current.id); wireCommon(); } }, 2000);

function openEquipo() {
  stopCine(); overview();
  const list = ['claude', ...CIENTIFICOS.map(c => c.id)].filter(id => people[id]);
  openPanel(head('#56B4E9', 'La tripulación', 'Personajes ficticios; los datos, reales', 'Equipo') + `<div class="pb"><div class="team">${list.map(id => { const P = people[id]; const s = P.sci.id === 'claude' ? 'Tu socio técnico (IA)' : P.sci.cargo + ' · ' + salaOf(P.sci.sala).nombre; return `<button class="tm" data-sci="${id}">${face(id)}<div><b>${esc(P.sci.nombre)}</b><span>${esc(s)}</span><em>${esc(P.status())}</em></div></button>`; }).join('')}</div></div>`, { tipo: 'equipo' });
  wireCommon();
}
function openPlano() {
  stopCine(); overview();
  openPanel(head('#56B4E9', 'Plano de la base', 'Tocá un módulo para ir', 'Plano') + `<div class="pb"><div class="team">${SALAS.map(s => `<button class="tm" data-sala="${s.id}"><div class="face" style="background:${colorSala(s)};opacity:.9"></div><div><b>${esc(s.nombre)}</b><span>${modo === 'simple' ? ESTADOS[s.estado].simple : ESTADOS[s.estado].cient}</span></div></button>`).join('')}</div>
  <div class="card"><h3>Qué significan los colores</h3>${Object.keys(ESTADOS).map(e => st(e)).join('<br>')}</div>
  <div class="card"><h3>Afuera de los módulos</h3><p class="src">Faro con radar, helipuerto, grúa, la lancha <b>Pavone I</b> en el muelle sur, boyas y bancos para mirar el mar. Es decorado: no hay datos ahí.</p></div></div>`, { tipo: 'plano' });
  panel.querySelectorAll('[data-sala]').forEach(b => b.onclick = () => openSala(b.dataset.sala));
}

// ================================================================ tablero de trabajo
let tabTab = 'tareas';
function openTablero(tab) {
  stopCine(); if (tab) tabTab = tab;
  const tabs = [['tareas', 'Tareas'], ['exps', 'Experimentos'], ['notas', 'Notas'], ['bitacora', 'Bitácora']];
  openPanel(head('#3ecf8e', 'Tablero de trabajo', 'Lo tuyo, guardado en este navegador', 'Tablero') + `<div class="tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${k === tabTab ? 'on' : ''}">${n}</button>`).join('')}</div><div class="pb" id="tb"></div>`, { tipo: 'tablero' });
  panel.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tabTab = b.dataset.tab; panel.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); drawTab(); });
  drawTab();
}
const sel = (opts, v, id) => `<select id="${id}">${opts.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
function drawTab() {
  const tb = $('#tb'); if (!tb) return; const w = store.w;
  if (tabTab === 'tareas') {
    const col = (est, tit) => { const L = w.tasks.filter(t => t.estado === est); return `<div class="kcol"><h4>${tit}<span>${L.length}</span></h4>${L.map(t => `<div class="task ${est}" data-id="${t.id}">${t.quien === 'lorenzo' ? '<div class="who">LP</div>' : t.quien === 'claude' ? '<div class="who orb"></div>' : `<div class="who">${faceImg(t.quien)}</div>`}<div class="tx"><b>${esc(t.t)}</b><span>${esc(quienNombre(t.quien))}${t.sala ? ' · ' + esc((salaOf(t.sala) || {}).nombre || '') : ''} · ${fmtDate(t.cambio || t.creado)}</span></div><div class="ac">${est !== 'hecha' ? `<button data-mv="${est === 'pend' ? 'curso' : 'hecha'}" title="${est === 'pend' ? 'Empezar' : 'Terminar'}">${est === 'pend' ? '▶' : '✓'}</button>` : `<button data-mv="pend" title="Reabrir">↺</button>`}<button data-cl title="Mandársela a Claude">✦</button><button data-del title="Borrar">✕</button></div></div>`).join('') || '<p class="empty">Nada por acá.</p>'}</div>`; };
    tb.innerHTML = `<div class="card"><h3>Nueva tarea</h3><input id="nt" placeholder="Ej: preparar la demo 'persona nueva sin calibrar'"><div class="row" style="flex-wrap:nowrap">${sel(QUIEN, 'lorenzo', 'nq')}${sel([['', 'Sin sala'], ...SALAS.map(s => [s.id, s.nombre])], '', 'ns')}</div><button class="go" id="addT">Agregar</button>
      <p class="src">Si se la das a un científico y la ponés "en curso", lo vas a ver trabajando en eso en su puesto (es animación: el trabajo real lo hacés vos o Claude).</p></div>
      ${col('curso', 'En curso')}${col('pend', 'Pendientes')}${col('hecha', 'Hechas')}`;
    const add = () => { const t = $('#nt').value.trim(); if (!t) return; store.addTask(t, $('#nq').value, $('#ns').value, $('#nq').value === 'lorenzo' ? 'pend' : 'curso'); drawTab(); };
    $('#addT').onclick = add; $('#nt').onkeydown = e => { if (e.key === 'Enter') add(); };
    tb.querySelectorAll('.task').forEach(el => { const id = el.dataset.id; const t = w.tasks.find(x => x.id === id);
      el.querySelector('[data-mv]').onclick = () => { store.moveTask(id, el.querySelector('[data-mv]').dataset.mv); if (el.querySelector('[data-mv]').dataset.mv === 'hecha') { const P = people[t.quien]; if (P && P.obj.wave !== undefined) { P.obj.wave = 2; } feed(quienNombre(t.quien), 'terminó: ' + t.t, '#3ecf8e'); } drawTab(); };
      el.querySelector('[data-del]').onclick = () => { store.delTask(id); drawTab(); };
      el.querySelector('[data-cl]').onclick = () => openClaude({ tipo: 'libre', texto: 'Tarea: ' + t.t }); });
  }
  if (tabTab === 'exps') {
    tb.innerHTML = `<button class="go" id="newE">＋ Nuevo experimento</button>` + (w.exps.map(e => `<div class="task" data-id="${e.id}"><div class="who" style="background:${(FUENTES.find(f => f[0] === e.fuente) || [0, 0, '#56B4E9'])[2]}"></div><div class="tx"><b>${esc(e.pregunta || '(sin pregunta)')}</b><span>${e.locked ? '🔒 criterio fijado ' + fmtDate(e.locked) : 'borrador · criterio sin fijar'}</span></div><div class="ac"><button data-op title="Abrir">→</button></div></div>`).join('') || '<p class="empty">Todavía no diseñaste ninguno. Cada experimento queda con su criterio fijado antes de mirar, como pide la regla.</p>');
    $('#newE').onclick = () => openExp(); tb.querySelectorAll('.task').forEach(el => el.querySelector('[data-op]').onclick = () => openExp(el.dataset.id));
  }
  if (tabTab === 'notas') {
    tb.innerHTML = `<div class="card"><textarea id="nn" rows="3" placeholder="Anotá una idea, una duda o algo que viste…"></textarea><button class="go" id="addN">Guardar nota</button></div>` + (w.notas.map(n => `<div class="card" data-id="${n.id}"><textarea rows="3">${esc(n.txt)}</textarea><div class="row"><span class="src" style="flex:1">${fmtDate(n.t)}</span><button class="sm" data-tk>→ tarea</button><button class="sm" data-cl>✦ Claude</button><button class="sm" data-del>Borrar</button></div></div>`).join('') || '<p class="empty">Sin notas todavía.</p>');
    $('#addN').onclick = () => { const t = $('#nn').value.trim(); if (t) { store.addNota(t); drawTab(); } };
    tb.querySelectorAll('.card[data-id]').forEach(el => { const id = el.dataset.id, ta = el.querySelector('textarea'); ta.oninput = () => store.updNota(id, ta.value);
      el.querySelector('[data-del]').onclick = () => { store.delNota(id); drawTab(); }; el.querySelector('[data-tk]').onclick = () => { store.addTask(ta.value.split('\n')[0].slice(0, 120)); toast('Pasada al tablero.'); };
      el.querySelector('[data-cl]').onclick = () => openClaude({ tipo: 'libre', texto: ta.value }); });
  }
  if (tabTab === 'bitacora') {
    tb.innerHTML = `<div class="card"><h3>Entrada de hoy</h3><textarea id="nl" rows="4" placeholder="Qué se hizo, números con su fuente, qué entró o salió del licuado, próximo paso."></textarea><div class="row"><button class="go" id="addL">Guardar</button><button class="cl" id="toCl">Que Claude la pase a la bitácora</button></div><p class="src">La bitácora oficial vive en el proyecto CEREBRO; esto es tu borrador rápido.</p></div>` +
      (w.log.map(l => `<div class="card" data-id="${l.id}"><span class="src">${fmtDate(l.fecha)}</span><p style="white-space:pre-wrap">${esc(l.txt)}</p><div class="row"><button class="sm" data-del>Borrar</button></div></div>`).join('') || '<p class="empty">Sin entradas todavía.</p>');
    $('#addL').onclick = () => { const t = $('#nl').value.trim(); if (t) { store.addLog(t); drawTab(); } };
    $('#toCl').onclick = () => openClaude({ tipo: 'bitacora', texto: $('#nl').value || (w.log[0] || {}).txt || '' });
    tb.querySelectorAll('.card[data-id]').forEach(el => el.querySelector('[data-del]').onclick = () => { store.delLog(el.dataset.id); drawTab(); });
  }
}
function syncAssign() { const m = {}; for (const t of store.w.tasks) if (t.estado === 'curso' && people[t.quien] && people[t.quien].obj.rig && !m[t.quien]) m[t.quien] = t.t; crew.assign(m); }
store.on(() => { syncAssign(); if (current && current.tipo === 'tablero') { /* el panel se redibuja por acción */ } });

// ================================================================ diseñador de experimentos
function openExp(id) {
  stopCine(); const e = id ? store.w.exps.find(x => x.id === id) : { pregunta: '', fuente: 'humano', metrica: '', criterio: '', rivales: ['v0', 'reservorio', 'ia'], secretos: true };
  flyTo(world.spots.mesa.pos, 7.5, .5); const L = !!(e && e.locked);
  openPanel(head(COLORS.humano, id ? 'Experimento' : 'Nuevo experimento', L ? '🔒 Criterio fijado ' + fmtDate(e.locked) : 'Primero el criterio, después los datos', 'Mesa de estimulación') + `<div class="pb">
    <div class="card"><label class="fl">La pregunta, en una frase<textarea id="ep" rows="2" ${L ? 'disabled' : ''} placeholder="Ej: ¿El gemelo de rata con estímulo predice la respuesta mejor que una IA normal?">${esc(e.pregunta)}</textarea></label>
      <label class="fl">Fuente de datos${sel(FUENTES.map(f => [f[0], f[1]]), e.fuente, 'ef')}</label>
      <label class="fl">Qué se mide<input id="em" ${L ? 'disabled' : ''} value="${esc(e.metrica)}" placeholder="Ej: acierto en el 20% secreto"></label>
      <label class="fl">Criterio de aprobación (antes de mirar)<textarea id="ec" rows="2" ${L ? 'disabled' : ''} placeholder="Ej: gana si supera a los tres rivales en el examen, en las 3 semillas">${esc(e.criterio)}</textarea></label>
      <div class="fl">Rivales${RIVALES.map(([k, n]) => `<label class="ck"><input type="checkbox" data-r="${k}" ${(e.rivales || []).includes(k) ? 'checked' : ''} ${L ? 'disabled' : ''}> ${esc(n)}</label>`).join('')}</div>
      <label class="ck"><input type="checkbox" id="es" ${e.secretos ? 'checked' : ''} ${L ? 'disabled' : ''}> El último 20% queda secreto para el examen</label></div>
    <div id="eprob"></div>
    <div class="row">${L ? '' : `<button class="go" id="esave">Guardar</button><button id="elock">🔒 Fijar criterio</button>`}<button class="cl" id="ecl">✦ Que lo corra Claude</button><button id="ebr">Que lo critique Brandt</button>${id ? '<button class="ghost" id="edel">Borrar</button>' : ''}</div>
    <div class="card"><h3>Reglas que tiene que cumplir</h3><ul class="l">${REGLAS.map(r => `<li>${gloss(r)}</li>`).join('')}</ul></div></div>`, { tipo: 'exp', id });
  const read = () => ({ pregunta: $('#ep').value, fuente: $('#ef').value, metrica: $('#em').value, criterio: $('#ec').value, rivales: $$('[data-r]').filter(x => x.checked).map(x => x.dataset.r), secretos: $('#es').checked });
  const prob = () => { const p = expProblems(L ? e : read()); $('#eprob').innerHTML = p.length ? `<div class="warn">${p.map(esc).join('<br>')}</div>` : '<div class="okb">✓ Cumple las reglas de oro. Podés fijar el criterio.</div>'; return p; };
  prob(); panel.querySelectorAll('input,textarea,select').forEach(x => x.addEventListener('input', prob));
  let cur = id ? e : null;
  const save = () => { if (cur) store.updExp(cur.id, read()); else cur = store.addExp(read()); return cur; };
  const sv = $('#esave'); if (sv) sv.onclick = () => { save(); toast('Experimento guardado.'); };
  const lk = $('#elock'); if (lk) lk.onclick = () => { if (prob().filter(x => !x.startsWith('Ojo')).length) return toast('Antes de fijar, completá lo que falta.'); save(); store.lockExp(cur.id); feed('Varela', 'firmó el criterio del experimento: ya no se cambia.', COLORS.eeg); world.fx.tank && world.fx.tank.kick(); openExp(cur.id); };
  $('#ecl').onclick = () => { const x = L ? e : save(); openClaude({ tipo: 'exp', exp: x }); };
  $('#ebr').onclick = () => { const x = L ? e : read(); openSci('brandt', 'Criticá este diseño de experimento, punto por punto:\n' + expText(x)); };
  const dl = $('#edel'); if (dl) dl.onclick = () => { store.delExp(id); openTablero('exps'); };
}

// ================================================================ Claude en la base
function openClaude(pre = {}) {
  stopCine(); claude.goTo(world.claudeHome); claudeStatus = 'Armando un pedido con vos';
  flyTo(world.claudeHome.clone().setY(1.4), 4.6, .22, .35); follow = claude.root;
  const myTasks = store.w.tasks.filter(t => t.quien === 'claude' && t.estado !== 'hecha');
  const l = salaOf('licuado');
  openPanel(headFace('claude', 'Claude', 'Tu socio técnico · en la base', 'Claude') + `<div class="pb">
    <div class="card claudeC"><p>Acá adentro soy una luz que te acompaña: <b>no pienso en vivo dentro de la app</b>. Para que trabaje de verdad, armamos el pedido acá (con el contexto del proyecto) y lo llevás al chat del proyecto CEREBRO.</p></div>
    <div class="card"><h3>Pedido</h3>
      <label class="fl">Qué necesitás${sel(PEDIDOS.map(p => [p[0], p[1]]), pre.tipo || 'fase', 'ct')}</label>
      <label class="fl">Detalle<textarea id="cx" rows="3" placeholder="Contame qué querés (opcional)">${esc(pre.texto || '')}</textarea></label>
      <div class="row" style="gap:12px"><label class="ck"><input type="checkbox" id="c1" checked> Reglas de oro</label><label class="ck"><input type="checkbox" id="c2" checked> Estado del lab</label><label class="ck"><input type="checkbox" id="c3"> Tareas abiertas</label><label class="ck"><input type="checkbox" id="c4"> Mis notas</label></div>
      <div class="row"><button class="cl" id="copen" style="flex:1">Abrir en Claude</button><button id="ccopy">Copiar</button></div>
      <details><summary class="src" style="cursor:pointer">Ver el pedido completo</summary><div class="prompt" id="cprev"></div></details></div>
    <div class="card"><h3>Mis tareas (${myTasks.length})</h3>${myTasks.map(t => `<div class="task"><div class="who orb"></div><div class="tx"><b>${esc(t.t)}</b><span>${fmtDate(t.creado)}</span></div><div class="ac"><button data-tt="${esc(t.t)}" title="Armar el pedido">✦</button></div></div>`).join('') || '<p class="empty">No me diste ninguna. En el tablero, elegí "Claude" como responsable.</p>'}</div>
    <div class="card"><h3>Lo que tengo anotado para seguir</h3><ul class="l">${(l.proximos || []).map(p => `<li>${gloss(p)}</li>`).join('')}</ul><span class="src">Sale del Tablero del Licuado (bitácora).</span></div></div>`, { tipo: 'claude' });
  const build = () => buildPrompt({ tipo: $('#ct').value, texto: $('#cx').value, reglas: $('#c1').checked, estado: $('#c2').checked, tareas: $('#c3').checked, notas: $('#c4').checked, exp: pre.exp });
  const upd = () => { $('#cprev').textContent = build(); claude.thinking(true); clearTimeout(upd.t); upd.t = setTimeout(() => claude.thinking(false), 900); };
  upd(); panel.querySelectorAll('#ct,#cx,#c1,#c2,#c3,#c4').forEach(x => x.addEventListener('input', upd));
  const copy = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } ta.remove(); return ok; } };
  $('#ccopy').onclick = async () => { toast(await copy(build()) ? 'Pedido copiado. Pegalo en el chat de Claude.' : 'No pude copiar: seleccioná el texto de "Ver el pedido completo".'); claude.talk(2); };
  $('#copen').onclick = async () => { const t = build(); claude.talk(3); feed('Claude', 'recibió un pedido: ' + (PEDIDOS.find(p => p[0] === $('#ct').value) || [0, ''])[1], '#E8A17A');
    if (t.length < 6000) window.open('https://claude.ai/new?q=' + encodeURIComponent(t), '_blank', 'noopener'); else { await copy(t); window.open('https://claude.ai/new', '_blank', 'noopener'); toast('Era largo: lo copié. Pegalo con Ctrl+V.'); } };
  panel.querySelectorAll('[data-tt]').forEach(b => b.onclick = () => { $('#ct').value = 'libre'; $('#cx').value = 'Tarea: ' + b.dataset.tt; $('#c3').checked = true; upd(); });
}

// ================================================================ ayuda y configuración
function openAyuda() {
  openPanel(head('#F0E442', 'Ayuda y glosario', 'Cómo usar la base', 'Ayuda') + `<div class="pb">
  <div class="card"><h3>Moverte</h3><ul class="l"><li>Arrastrá para girar · clic derecho, Shift o WASD para moverte · rueda o pellizco para acercarte.</li><li>Tocá un módulo, un científico, Claude o el minimapa.</li><li><b>Ctrl K</b> busca todo: salas, personas, datos, tareas, notas y acciones.</li><li>Atajos: <b>T</b> tablero · <b>E</b> experimento · <b>C</b> Claude · <b>M</b> plano · <b>Esc</b> volver.</li><li><b>Modo cine</b> pasea la cámara por la tripulación mientras trabajan.</li></ul></div>
  <div class="card"><h3>Qué es real y qué no</h3><p>Los textos y números de las salas salen de la bitácora del proyecto, con su fuente. Los científicos, sus caminatas y lo que "hacen" son animación: personajes ficticios. Claude acá adentro no piensa en vivo: te arma el pedido para el chat.</p></div>
  <div class="card"><h3>Glosario</h3>${Object.entries(GLOSARIO).map(([t, [d, e]]) => `<p><b>${esc(t)}:</b> ${esc(d)} <i class="src">${esc(e)}</i></p>`).join('')}</div>
  <div class="card"><h3>De dónde salen los datos</h3><p class="src">DANDI 001603 (van der Molen et al. 2025; Sharf et al. 2022; Alam El Din et al. 2025), DANDI 002020 y 001611, OpenNeuro ds003061, ERP CORE (Kappenman et al. 2021), SEEG (Parmigiani et al. 2022), CC-BY-4.0 o CC0 según la fuente. FinalSpark: solo resultados resumen, datos cedidos para uso no comercial. Personajes 3D sobre el cuerpo base CC0 de MakeHuman y el esqueleto de MPFB2.</p></div></div>`, { tipo: 'ayuda' });
}
function openConf() {
  stopCine(); const key = prefs.get('geminiKey', ''), model = prefs.get('geminiModel', ''), motor = prefs.get('motor', 'local');
  openPanel(head('#56B4E9', 'Configuración', 'Motores, datos y ambiente', 'Configuración') + `<div class="pb">
  <div class="card"><h3>Cómo piensan los científicos</h3>
    <label class="ck"><input type="radio" name="motor" value="local" ${motor === 'local' ? 'checked' : ''}> Motor local (gratis, sin internet, nunca inventa números)</label>
    <label class="ck"><input type="radio" name="motor" value="gemini" ${motor === 'gemini' ? 'checked' : ''}> Gemini primero, Groq de respaldo</label>
    <label class="ck"><input type="radio" name="motor" value="groq" ${motor === 'groq' ? 'checked' : ''}> Groq primero (más rápido), Gemini de respaldo</label>
    <p class="src">Con las dos claves, en la "Reunión de laboratorio" la mitad de la mesa piensa con cada cerebro. Si fallan los dos, contesta el motor local.</p></div>
  <div class="card"><h3>Gemini (Google)</h3><p class="src">Clave gratis de Google AI Studio. Se guarda <b>solo en este navegador</b>: no va al código ni a ningún servidor nuestro.</p>
    <input id="gk" type="password" autocomplete="off" placeholder="Pegá tu clave de Gemini" value="${esc(key)}">
    <div class="row"><button class="go" id="gtest" style="flex:1">Guardar y probar</button><button id="gdel">Borrar</button></div>
    <select id="gm" ${key ? '' : 'disabled'}><option value="${esc(model)}">${esc(model || 'Primero probá la clave')}</option></select><p class="src" id="gmsg"></p></div>
  <div class="card"><h3>Groq (segundo cerebro)</h3><p class="src">Clave gratis de console.groq.com. También queda solo en este navegador.</p>
    <input id="qk" type="password" autocomplete="off" placeholder="Pegá tu clave de Groq" value="${esc(prefs.get('groqKey', ''))}">
    <div class="row"><button class="go" id="qtest" style="flex:1">Guardar y probar</button><button id="qdel">Borrar</button></div>
    <select id="qm" ${prefs.get('groqKey', '') ? '' : 'disabled'}><option>${esc(prefs.get('groqModel', 'openai/gpt-oss-120b'))}</option></select><p class="src" id="qmsg"></p></div>
  <div class="card"><h3>Calidad visual</h3><label class="ck"><input type="checkbox" id="qb" ${useBloom ? 'checked' : ''}> Brillo de luces y hologramas (apagalo si la PC va lenta)</label></div>
  <div class="card"><h3>Tus datos</h3><p class="src">Tareas, experimentos, notas, bitácora y charlas quedan en este navegador.</p><div class="row"><button id="exp">Exportar todo</button><button id="imp">Importar</button><button id="rst">Ver el recorrido otra vez</button></div></div></div>`, { tipo: 'conf' });
  const qm = $('#qm'), qmsg = $('#qmsg');
  $('#qtest').onclick = async () => { const k = $('#qk').value.trim(); if (!k) return; prefs.set('groqKey', k); qmsg.textContent = 'Probando…'; try { const l = await groqModels(k); qm.innerHTML = l.map(x => `<option ${x.id === prefs.get('groqModel', '') ? 'selected' : ''}>${esc(x.id)}</option>`).join(''); qm.disabled = false; if (!l.some(x => x.id === prefs.get('groqModel', ''))) { const p = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b'].map(id => l.find(x => x.id === id)).find(Boolean) || l[0]; if (p) { prefs.set('groqModel', p.id); qm.value = p.id; } } if (prefs.get('motor', 'local') === 'local') { prefs.set('motor', 'gemini'); } qmsg.textContent = `Anda: ${l.length} modelos. Queda como segundo cerebro.`; } catch (e) { qmsg.textContent = e.message; } };
  qm.onchange = () => prefs.set('groqModel', qm.value);
  $('#qdel').onclick = () => { prefs.set('groqKey', ''); $('#qk').value = ''; qmsg.textContent = 'Clave de Groq borrada.'; };
  $('#qb').onchange = e => { useBloom = e.target.checked; prefs.set('bloom', useBloom); };
  panel.querySelectorAll('input[name=motor]').forEach(r => r.onchange = () => { prefs.set('motor', r.value); toast({ gemini: 'Gemini primero, Groq de respaldo', groq: 'Groq primero, Gemini de respaldo', local: 'Motor local' }[r.value]); });
  const gm = $('#gm'), msg = $('#gmsg');
  const fill = list => { gm.innerHTML = list.map(m => `<option value="${esc(m.id)}" ${m.id === prefs.get('geminiModel', '') ? 'selected' : ''}>${esc(m.nombre)} (${esc(m.id)})</option>`).join(''); gm.disabled = false; if (!list.some(m => m.id === prefs.get('geminiModel', ''))) { const pref = list.find(m => /flash/.test(m.id) && !/lite/.test(m.id)) || list[0]; if (pref) { prefs.set('geminiModel', pref.id); gm.value = pref.id; } } };
  $('#gtest').onclick = async () => { const k = $('#gk').value.trim(); if (!k) return; prefs.set('geminiKey', k); msg.textContent = 'Probando…'; try { const l = await geminiModels(k); fill(l); prefs.set('motor', 'gemini'); panel.querySelector('input[value=gemini]').checked = true; msg.textContent = `Anda: ${l.length} modelos disponibles. El "flash" es rápido y rinde en el plan gratis.`; } catch (e) { msg.textContent = e.message; } };
  gm.onchange = () => prefs.set('geminiModel', gm.value);
  $('#gdel').onclick = () => { prefs.set('geminiKey', ''); prefs.set('motor', 'local'); $('#gk').value = ''; msg.textContent = 'Clave borrada. Motor local.'; panel.querySelector('input[value=local]').checked = true; };
  $('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(store.export(), null, 1)], { type: 'application/json' })); a.download = 'estacion_pavone_' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); };
  $('#imp').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); store.import(d); if (d.chats) Object.assign(chats, d.chats); toast('Importado.'); } catch { toast('Ese archivo no es una exportación del laboratorio.'); } }; i.click(); };
  $('#rst').onclick = () => { closePanel(); startTour(); };
}

// ================================================================ recorrido con Pulso
const TOUR = [{ sala: 'hall', texto: '¡Bienvenido a la Estación Pavone! Soy Pulso. Esta base flota en el medio del mar y acá adentro vive el Segundo cerebro VIVO. Arrastrá para mirar alrededor.' }, ...RECORRIDO.slice(1),
  { sala: 'hall', texto: 'Y este es tu puesto de mando: en el riel de la izquierda tenés el Tablero (tareas, experimentos, notas), el diseñador de experimentos y a Claude, que te arma los pedidos con todo el contexto. Probá Ctrl K para buscar lo que sea.' }];
let tourI = -1;
function startTour() { stopCine(); tourI = 0; closePanel(); showStep(); $('#tour').hidden = false; }
function showStep() { const s = TOUR[tourI]; $('#tourTxt').textContent = s.texto; $('#tourStep').textContent = `Paso ${tourI + 1} de ${TOUR.length}`; const p = world.spots[s.sala].pos; flyTo(p, 10, .55); pulso.goTo(p.clone().add(new THREE.Vector3(-1.6, 0, 1.4))); pulso.talk(4); $('#tourPrev').disabled = tourI === 0; $('#tourNext').textContent = tourI === TOUR.length - 1 ? 'Empezar a laburar' : 'Seguir'; }
function endTour() { if (tourI < 0) return; tourI = -1; $('#tour').hidden = true; prefs.set('vioTour2', true); pulso.goTo(world.pulsoHome); overview(); }
$('#tourNext').onclick = () => { if (tourI >= TOUR.length - 1) return endTour(); tourI++; showStep(); };
$('#tourPrev').onclick = () => { if (tourI > 0) { tourI--; showStep(); } };
$('#tourEnd').onclick = endTour;

// ================================================================ modo cine
let cine = null;
function startCine() { closePanel(); endTour(); cine = { i: -1, t: 0 }; app.classList.add('cine'); $('#rCine').classList.add('on'); $('#cineCap').hidden = false; nextShot(); }
function stopCine() { if (!cine) return; cine = null; app.classList.remove('cine'); $('#rCine').classList.remove('on'); $('#cineCap').hidden = true; follow = null; }
function nextShot() {
  const ids = ['rios', 'quiroga', 'claude', 'sosa', 'varela', 'brandt', 'mar'].filter(id => id === 'mar' || people[id]); cine.i = (cine.i + 1) % ids.length; cine.t = 0; const id = ids[cine.i];
  const cap = $('#cineCap');
  if (id === 'mar') { follow = null; camGoal.target.set(0, 1, 0); camGoal.dist = 38; camGoal.pitch = .25; camGoal.yaw += 1.2; cap.querySelector('b').textContent = 'Estación Pavone'; cap.querySelector('span').textContent = 'En el medio del mar · ' + new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); return; }
  const P = people[id]; follow = P.obj.root; camGoal.dist = 4.6 + Math.random() * 2; camGoal.pitch = .25 + Math.random() * .25; camGoal.yaw = nearYaw(frontYaw((P.obj.heading ?? 0) + (Math.random() - .5) * 1.4));
  cap.querySelector('b').textContent = P.sci.nombre; cap.querySelector('span').textContent = P.status();
}

// ================================================================ paleta de comandos
const COMANDOS = [['Abrir el tablero', 'tareas, experimentos, notas, bitácora', () => openTablero('tareas')], ['Nueva tarea', 'tablero', () => { openTablero('tareas'); setTimeout(() => $('#nt') && $('#nt').focus(), 50); }],
  ['Nuevo experimento', 'con criterio fijado antes', () => openExp()], ['Nueva nota', 'cuaderno', () => { openTablero('notas'); setTimeout(() => $('#nn') && $('#nn').focus(), 50); }],
  ['Pedirle a Claude la próxima fase', 'arma el pedido con el contexto', () => openClaude({ tipo: 'fase' })], ['Reunión de laboratorio', 'los 5 opinan', () => openSci('varela')],
  ['Modo cine', 'mirá trabajar a la tripulación', () => startCine()], ['Recorrido con Pulso', '', () => startTour()], ['Plano de la base', '', () => openPlano()], ['Cambiar la hora del mar', 'día, atardecer, noche', () => $('#bMood').click()],
  ['Configuración', 'Gemini, exportar', () => openConf()], ['Vista general', '', () => { closePanel(); overview(); }]];
let palRes = [], palI = 0;
function openPal() { $('#pal').hidden = false; const q = $('#palQ'); q.value = ''; q.focus(); renderPal(); }
function closePal() { $('#pal').hidden = true; }
function renderPal() {
  palRes = searchAll($('#palQ').value, { comandos: COMANDOS, sala: openSala, sci: openSci, tablero: openTablero, exp: openExp, dato: e => openSci((CIENTIFICOS.find(c => c.id !== 'pulso' && c.especialidad && e.k.some(k => c.especialidad.toLowerCase().includes(k))) || { id: 'varela' }).id, e.k[0]) });
  palI = 0; $('#palL').innerHTML = palRes.map((r, i) => `<li data-i="${i}" class="${i === 0 ? 'on' : ''}"><span class="tp">${esc(r.tipo)}</span><div><b>${esc(r.titulo)}</b>${r.sub ? `<span>${esc(r.sub)}</span>` : ''}</div></li>`).join('') || '<li><div><b>Nada con eso.</b><span>Probá otra palabra.</span></div></li>';
  $$('#palL li[data-i]').forEach(li => li.onclick = () => runPal(+li.dataset.i));
}
function runPal(i) { const r = palRes[i]; if (!r) return; closePal(); r.run(); }
$('#palQ').addEventListener('input', renderPal);
$('#palQ').addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); palI = (palI + (e.key === 'ArrowDown' ? 1 : -1) + palRes.length) % Math.max(1, palRes.length); $$('#palL li').forEach((l, i) => l.classList.toggle('on', i === palI)); } if (e.key === 'Enter') runPal(palI); if (e.key === 'Escape') closePal(); });
$('#pal').addEventListener('click', e => { if (e.target.id === 'pal') closePal(); });

// ================================================================ botones
const setModo = m => { modo = m; prefs.set('modo', m); $('#mSimple').classList.toggle('on', m === 'simple'); $('#mCient').classList.toggle('on', m === 'cient'); $('#mSimple').setAttribute('aria-pressed', m === 'simple'); $('#mCient').setAttribute('aria-pressed', m === 'cient'); if (current?.tipo === 'sala') openSala(current.id); else if (current?.tipo === 'plano') openPlano(); };
$('#mSimple').onclick = () => setModo('simple'); $('#mCient').onclick = () => setModo('cient'); setModo(modo);
const railMap = { rPlano: ['plano', openPlano], rEquipo: ['equipo', openEquipo], rTablero: ['tablero', () => openTablero()], rExp: ['exp', () => openExp()], rClaude: ['claude', () => openClaude()], rConf: ['conf', openConf] };
for (const k in railMap) { const b = $('#' + k); b.dataset.p = railMap[k][0]; b.onclick = () => { if (current && current.tipo === railMap[k][0]) { closePanel(); overview(); } else railMap[k][1](); }; }
$('#rTour').onclick = startTour; $('#rCine').onclick = () => cine ? stopCine() : startCine();
$('#bAyuda').onclick = openAyuda; $('#bBuscar').onclick = openPal;
let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3400); }

// sonido del mar (ruido filtrado que respira; sin archivos)
let audio = null;
$('#bSound').onclick = () => {
  if (!audio) { const ac = new (window.AudioContext || window.webkitAudioContext)(); const n = ac.sampleRate * 4, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; const g = ac.createGain(); g.gain.value = 0;
    const lfo = ac.createOscillator(); lfo.frequency.value = .11; const lg = ac.createGain(); lg.gain.value = .18; lfo.connect(lg).connect(g.gain); src.connect(lp).connect(g).connect(ac.destination); src.start(); lfo.start(); audio = { ac, g, on: false }; }
  audio.on = !audio.on; audio.g.gain.setTargetAtTime(audio.on ? .28 : 0, audio.ac.currentTime, .6); if (audio.on) audio.ac.resume(); $('#bSound').textContent = (audio.on ? '🔊' : '🔇') + ' Mar';
};

// instalar como app
let deferred = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#bInstalar').hidden = false; });
$('#bInstalar').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#bInstalar').hidden = true; };
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });

// ================================================================ retratos
const portraits = {};
function makePortraits() {
  const S = 160, rt = new THREE.WebGLRenderTarget(S, S, { colorSpace: THREE.SRGBColorSpace }), pc = new THREE.PerspectiveCamera(22, 1, .05, 20), px = new Uint8Array(S * S * 4);
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d');
  for (const id in people) {
    const P = people[id]; if (!P.obj.rig) continue; const hb = P.obj.headBone; const hp = new THREE.Vector3(); hb.getWorldPosition(hp); hp.y += .05;
    const fw = new THREE.Vector3(Math.sin(P.obj.heading), 0, Math.cos(P.obj.heading)); pc.position.copy(hp).addScaledVector(fw, 1.05).add(new THREE.Vector3(0, .04, 0)); pc.lookAt(hp);
    renderer.setRenderTarget(rt); renderer.render(scene, pc); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); renderer.setRenderTarget(null);
    const im = cx.createImageData(S, S); for (let y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); cx.putImageData(im, 0, 0); portraits[id] = cv.toDataURL('image/png');
  }
}

// ================================================================ minimapa
const mc = $('#miniC'), mx = mc.getContext('2d'); const MS = mc.width / (DECK_R * 2 + 3);
const w2m = (x, z) => [mc.width / 2 + x * MS, mc.height / 2 + z * MS];
function drawMini() {
  mx.clearRect(0, 0, mc.width, mc.height);
  mx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2; const [x, y] = w2m(Math.cos(a) * DECK_R, Math.sin(a) * DECK_R); i ? mx.lineTo(x, y) : mx.moveTo(x, y); } mx.closePath();
  mx.fillStyle = 'rgba(30,45,60,.85)'; mx.fill(); mx.strokeStyle = 'rgba(86,180,233,.7)'; mx.lineWidth = 2; mx.stroke();
  for (const s of SALAS) { const [x, y] = w2m(s.pos[0] - 2.4, s.pos[2] - 1.9); mx.fillStyle = colorSala(s) + '33'; mx.strokeStyle = colorSala(s); mx.lineWidth = current && current.id === s.id ? 3 : 1.4; mx.beginPath(); mx.roundRect(x, y, 4.8 * MS, 3.8 * MS, 6); mx.fill(); mx.stroke(); }
  for (const id in people) { const r = people[id].obj.root.position, [x, y] = w2m(r.x, r.z); mx.fillStyle = id === 'claude' ? '#E8A17A' : id === 'pulso' ? '#ffffff' : colorSala(salaOf(people[id].sci.sala)); mx.beginPath(); mx.arc(x, y, id === 'claude' ? 6 : 5, 0, 7); mx.fill(); mx.strokeStyle = '#08121c'; mx.lineWidth = 1.5; mx.stroke(); }
  const [cx2, cy2] = w2m(cam.target.x, cam.target.z), a = -cam.yaw - Math.PI / 2; mx.fillStyle = 'rgba(255,255,255,.18)'; mx.beginPath(); mx.moveTo(cx2, cy2); mx.arc(cx2, cy2, 34, a + Math.PI - .5, a + Math.PI + .5); mx.closePath(); mx.fill();
  $('#miniN').textContent = `${Object.keys(people).length - 2} a bordo`;
}
mc.onclick = e => { const r = mc.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width * mc.width - mc.width / 2) / MS, z = ((e.clientY - r.top) / r.height * mc.height - mc.height / 2) / MS;
  const s = SALAS.find(s => Math.abs(x - s.pos[0]) < 2.4 && Math.abs(z - s.pos[2]) < 1.9); if (s) openSala(s.id); else { stopCine(); follow = null; camGoal.target.set(x, .6, z); } };

// ================================================================ bucle
let viewR = { width: 1, height: 1 };
function resize() { const r = viewR = $('#view').getBoundingClientRect(); renderer.setSize(r.width, r.height, false); composer.setSize(r.width, r.height); bloom.resolution.set(r.width / 2, r.height / 2); camera.aspect = r.width / Math.max(r.height, 1); camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize(); overview(); Object.assign(cam, { yaw: camGoal.yaw, pitch: camGoal.pitch, dist: camGoal.dist }); cam.target.copy(camGoal.target);
const perf = { acc: 0, n: 0, prev: performance.now() }; let bootT = 1e12; let last = performance.now(), T = 0, portraitsDone = false, miniT = 0; const tmp = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
  if (keys.size) { stopCine(); const sp = camGoal.dist * .9 * dt; pan((keys.has('d') || keys.has('arrowright') ? sp : 0) - (keys.has('a') || keys.has('arrowleft') ? sp : 0), (keys.has('s') || keys.has('arrowdown') ? sp : 0) - (keys.has('w') || keys.has('arrowup') ? sp : 0)); follow = null; }
  if (follow) { camGoal.target.x = follow.position.x; camGoal.target.z = follow.position.z; camGoal.target.y = 1.2; }
  if (cine) { cine.t += dt; camGoal.yaw += dt * .06; if (cine.t > 11) nextShot(); else { const cap = $('#cineCap span'); const ids = ['rios', 'quiroga', 'claude', 'sosa', 'varela', 'brandt', 'mar'].filter(id => id === 'mar' || people[id]); const id = ids[cine.i]; if (id !== 'mar' && people[id]) cap.textContent = people[id].status(); } }
  const k = 1 - Math.exp(-dt * 3); cam.target.lerp(camGoal.target, k); cam.yaw += (camGoal.yaw - cam.yaw) * k; cam.pitch += (camGoal.pitch - cam.pitch) * k; cam.dist += (camGoal.dist - cam.dist) * k; placeCam();
  sun.target.position.copy(cam.target); sun.position.copy(cam.target).add(new THREE.Vector3(...MOODS[moodNow].sunDir).normalize().multiplyScalar(30));
  for (const f of world.tick) f(dt, T);
  crew.update(dt, T);
  for (const id of ['pulso', 'claude']) people[id].obj.update(dt, T);
  // Claude visita a la tripulación cuando no estás con él
  if (!current || current.tipo !== 'claude') { claude._wander = (claude._wander || 18) - dt; if (claude._wander < 0 && !(current && current.tipo === 'sala')) { claude._wander = 22 + Math.random() * 18; const ids = Object.keys(people).filter(i => people[i].obj.rig); if (ids.length && Math.random() < .7) { const P = people[ids[Math.random() * ids.length | 0]]; const r = P.obj.root.position; claude.goTo(new THREE.Vector3(r.x + .9, 0, r.z + .9)); claudeStatus = 'Mirando lo que hace ' + last2(P.sci.nombre); } else { claude.goTo(world.claudeHome); claudeStatus = 'En su puesto, en el Hall'; } } }
  // pantallas: se mueven más cuando alguien está trabajando en ese puesto
  for (const sid in world.screens) { const busy = Object.values(people).some(P => P.obj.rig && P.obj.seated && P.sci.sala === sid && crew.busy(P.sci.id)) || Object.values(people).some(P => P.obj.rig && crew.busy(P.sci.id) && P.obj.root.position.distanceTo(world.spots[sid].pos) < 2.5); for (const S of world.screens[sid]) drawScreen(S, dt, T, busy); }
  // carteles y paredes que tapan lo que mirás se desvanecen
  const close = cam.dist < 14;
  for (const fd of world.fade) { const between = close && fd.z > cam.target.z + .5 && camera.position.z > fd.z - .5 && Math.abs(fd.x - camera.position.x) < 5.5; fd.k += ((between ? 0 : 1) - fd.k) * Math.min(1, dt * 6); for (const { m, o } of fd.mats) { m.opacity = o * fd.k; m.visible = fd.k > .02; } }
  // etiquetas
  const r = viewR;
  for (const id in people) {
    const P = people[id], o = P.obj; if (o.rig) o.camY = Math.atan2(Math.sin(Math.atan2(camera.position.x - o.pos.x, camera.position.z - o.pos.z) - o.heading), Math.cos(Math.atan2(camera.position.x - o.pos.x, camera.position.z - o.pos.z) - o.heading));
    tmp.copy(o.root.position); tmp.y += (o.height || 1.75) + .32; const d = tmp.distanceTo(camera.position); tmp.project(camera);
    const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && d < 48; P.tag.style.display = vis ? '' : 'none';
    if (vis) { P.tag.style.transform = `translate(${(tmp.x * .5 + .5) * r.width}px,${(-tmp.y * .5 + .5) * r.height}px) translate(-50%,-100%)`; P.tag.classList.toggle('far', d > 22); const sm = P.tag.querySelector('small'); const s = P.status(); if (sm.textContent !== s) sm.textContent = s; }
  }
  miniT -= dt; if (miniT < 0 && innerWidth > 820) { miniT = .2; drawMini(); }
  // paredes del edificio que quedan entre vos y el laboratorio: se vuelven casi invisibles (corte tipo maqueta)
  for (const sh of world.shell) { const out = (camera.position.x - sh.c.x) * sh.n.x + (camera.position.z - sh.c.z) * sh.n.z > -.5; sh.k += ((out ? .06 : 1) - sh.k) * Math.min(1, dt * 5); for (const { m, o } of sh.mats) { m.opacity = o * sh.k; m.visible = sh.k > .07 || m.blending === THREE.NormalBlending && o * sh.k > .02; } }
  if (useBloom) composer.render(); else renderer.render(scene, camera);
  // calidad adaptativa: si la compu no llega a ~40 cuadros por segundo, baja la calidad sola, de a un paso
  perf.acc += (now - perf.prev); perf.prev = now; perf.n++;
  if (perf.acc > 2500) { const ms = perf.acc / perf.n; perf.acc = 0; perf.n = 0;
    if (ms > 26 && !document.hidden && T > 4) { if (useBloom) { useBloom = false; toast('Bajé el brillo para que ande más fluido (lo volvés a prender en Configuración).'); } else if (pr > 1) { pr = 1; renderer.setPixelRatio(1); composer.setPixelRatio(1); resize(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } else if (pr > .75) { pr = .75; renderer.setPixelRatio(.75); resize(); } } }
  if (!portraitsDone && loaded === toLoad.length && now - bootT > 1500) { portraitsDone = true; try { makePortraits(); } catch (e) { console.warn(e); } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__lab = { scene, camera, people, crew, world, closePanel, openSala, openSci, openPlano, openEquipo, openConf, openTablero, openExp, openClaude, startCine, flyTo, overview, camGoal, store };
