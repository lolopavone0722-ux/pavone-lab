// Laboratorio Virtual de Pavone Lab — escena, cámara, salas, científicos, recorrido, chat e instalación como app.
import * as THREE from 'three';
import { buildWorld, makePulso } from './world.js';
import { loadAvatar, makeScientist } from './avatar.js';
import { SALAS, CIENTIFICOS, ESTADOS, GLOSARIO, RECORRIDO } from './data.js';
import { prefs, localAnswer, geminiAnswer, geminiModels } from './chat.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), panel = $('#panel'), canvas = $('#gl');
let modo = prefs.get('modo', 'simple');

// ---------------------------------------------------------------- escena
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c141d); scene.fog = new THREE.Fog(0x0c141d, 24, 46);
const camera = new THREE.PerspectiveCamera(42, 1, .1, 120);
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x0b1218, .75));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(6, 14, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 40 }); sun.shadow.bias = -.0004; scene.add(sun);
const fill = new THREE.DirectionalLight(0x7fb8ff, .35); fill.position.set(-8, 6, -4); scene.add(fill);
for (const [x, z] of [[-6, -1], [6, -1], [0, -6], [0, 4], [-6, 5], [6, 5]]) { const l = new THREE.PointLight(0xdff0ff, 4, 9, 1.6); l.position.set(x, 3.2, z); scene.add(l); }
const world = buildWorld(scene);

// ---------------------------------------------------------------- cámara (girar arrastrando, zoom con rueda o pellizco)
const cam = { target: new THREE.Vector3(0, .6, .5), yaw: 0, pitch: .78, dist: 21, goal: null };
const camGoal = { target: cam.target.clone(), yaw: 0, pitch: .78, dist: 21 };
function placeCam() { const cp = Math.cos(cam.pitch); camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * cp * cam.dist); camera.lookAt(cam.target); }
function flyTo(pos, dist = 7.5, pitch = .42, yaw = 0) { camGoal.target.set(pos.x, 1.1, pos.z + .3); camGoal.dist = dist; camGoal.pitch = pitch; camGoal.yaw = yaw; }
function overview() { camGoal.target.set(0, .6, .5); camGoal.dist = innerWidth < 760 ? 27 : 21; camGoal.pitch = .78; camGoal.yaw = 0; }
const ptrs = new Map(); let drag = null, moved = 0, pinch0 = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } canvas.style.cursor = 'grabbing'; });
canvas.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); camGoal.dist = THREE.MathUtils.clamp(camGoal.dist * pinch0 / Math.max(d, 1), 4, 32); pinch0 = d; moved = 99; return; }
  const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
  camGoal.yaw -= dx * .005; camGoal.pitch = THREE.MathUtils.clamp(camGoal.pitch + dy * .004, .18, 1.35);
});
const up = e => { ptrs.delete(e.pointerId); canvas.style.cursor = 'grab'; if (e.type === 'pointerup' && moved < 6) pick(e); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); camGoal.dist = THREE.MathUtils.clamp(camGoal.dist * (1 + Math.sign(e.deltaY) * .1), 4, 32); }, { passive: false });
addEventListener('keydown', e => { if (e.key === 'Escape') { closePanel(); endTour(); overview(); } });

// ---------------------------------------------------------------- personajes
const people = {}; const tags = $('#tags');
const SPOT = { varela: [-1.5, .55, .25], rios: [-1.4, -.1, .2], quiroga: [1.5, -.1, -.2], sosa: [1.4, -.1, -.2], brandt: [.9, .1, -.25], pulso: [1.2, .2, -.3] };
function place(sci, obj) {
  const s = SALAS.find(x => x.id === sci.sala), o = SPOT[sci.id] || [0, 0, 0];
  obj.root.position.set(s.pos[0] + o[0], 0, s.pos[2] + o[1]); obj.root.rotation.y = o[2]; scene.add(obj.root);
  obj.root.traverse(m => { if (m.isMesh) m.userData.sci = sci.id; });
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, obj.height || 1.75), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = (obj.height || 1.75) / 2; hit.userData = { sci: sci.id }; obj.root.add(hit); world.pick.push(hit);
  const tg = document.createElement('button'); tg.className = 'tag'; tg.innerHTML = `<i style="background:${(SALAS.find(x => x.id === sci.sala).color) || '#56B4E9'}"></i><b>${esc(sci.nombre)}</b>`; tg.onclick = () => openSci(sci.id); tags.appendChild(tg);
  people[sci.id] = { sci, obj, tag: tg };
}
const pulso = makePulso(); place(CIENTIFICOS.find(c => c.id === 'pulso'), pulso);
let loaded = 0; const toLoad = CIENTIFICOS.filter(c => c.avatar);
for (const c of toLoad) {
  loadAvatar(c.avatar).then(a => { const s = makeScientist(a); place(c, s); loaded++; $('#bootmsg').textContent = `Llegaron ${loaded} de ${toLoad.length} científicos`; if (loaded === toLoad.length) hideBoot(); })
    .catch(e => { console.warn('avatar', c.id, e); loaded++; if (loaded === toLoad.length) hideBoot(); });
}
function hideBoot() { const b = $('#boot'); b.style.opacity = 0; setTimeout(() => b.remove(), 700); if (!prefs.get('vioTour', false)) setTimeout(startTour, 900); }
setTimeout(() => { if ($('#boot')) hideBoot(); }, 12000);

// ---------------------------------------------------------------- elegir cosas en la escena
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(world.pick, false); if (!hits.length) return;
  const sciHit = hits.find(h => h.object.userData.sci); if (sciHit && sciHit.distance < hits[0].distance + .8) return openSci(sciHit.object.userData.sci);
  if (hits[0].object.userData.sala) openSala(hits[0].object.userData.sala);
}

// ---------------------------------------------------------------- glosario y tooltips
const GT = Object.keys(GLOSARIO).sort((a, b) => b.length - a.length);
function gloss(text) {
  let h = esc(text), used = new Set();
  for (const t of GT) { if (used.has(t)) continue; const re = new RegExp(`(^|[^\\wáéíóúñ])(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\wáéíóúñ])`, 'i'); if (re.test(h)) { h = h.replace(re, `$1<abbr class="g" tabindex="0" data-g="${esc(t)}">$2</abbr>`); used.add(t); } }
  return h;
}
const tip = $('#tip');
function showTip(el) { const [d, ej] = GLOSARIO[el.dataset.g]; tip.innerHTML = `<b>${esc(el.dataset.g)}</b>${esc(d)}${ej ? '<br><i>' + esc(ej) + '</i>' : ''}`; tip.hidden = false; const r = el.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - 310, Math.max(8, r.left)) + 'px'; tip.style.top = (r.bottom + 8 + 120 > innerHeight ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + 'px'; }
document.addEventListener('mouseover', e => { const a = e.target.closest && e.target.closest('abbr.g'); if (a) showTip(a); else tip.hidden = true; });
document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('abbr.g')) showTip(e.target); });
document.addEventListener('focusout', () => tip.hidden = true);
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('abbr.g'); if (a) showTip(a); });

// ---------------------------------------------------------------- panel
let current = null;
function openPanel(html, sel) { panel.innerHTML = html; panel.hidden = false; app.classList.add('with-panel'); current = sel; resize(); const x = panel.querySelector('.x'); if (x) x.onclick = () => { closePanel(); overview(); }; }
function closePanel() { panel.hidden = true; app.classList.remove('with-panel'); current = null; resize(); }
const st = e => `<span class="st"><i style="background:${ESTADOS[e].color}"></i>${modo === 'simple' ? ESTADOS[e].simple : ESTADOS[e].cient}</span>`;
const head = (dot, title, sub, crumb) => `<div class="ph"><div class="dot" style="background:${dot}"></div><div class="pt"><h2>${esc(title)}</h2><p>${sub}</p></div><button class="x" aria-label="Cerrar">✕</button></div><div class="crumb">Laboratorio › ${esc(crumb)}</div>`;
const faceOf = id => id === 'pulso' ? '<div class="face" style="background:radial-gradient(circle at 40% 35%,#fff,#cfe3f2 45%,#56B4E9)"></div>' : `<div class="face"><img alt="" src="${portraits[id] || ''}"></div>`;

function openSala(id) {
  const s = SALAS.find(x => x.id === id); if (!s) return;
  flyTo(world.spots[id].pos);
  const sci = CIENTIFICOS.find(c => c.id === s.cientifico);
  const txt = (modo === 'simple' ? s.simple : s.cient).map(p => `<p>${gloss(p)}</p>`).join('');
  let extra = '';
  if (s.reglas) extra += `<div class="card"><h3>Reglas de oro</h3><ul class="l">${s.reglas.map(r => `<li>${gloss(r)}</li>`).join('')}</ul></div>`;
  if (s.aviso) extra += `<div class="warn">⚠️ ${esc(s.aviso)}</div>`;
  if (s.tabla && modo === 'cient') extra += `<div class="card"><h3>${esc(s.tabla.titulo)}</h3><div class="tbl"><table><tr>${s.tabla.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${s.tabla.filas.map(f => `<tr>${f.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div><span class="src">${esc(s.tabla.fuente)} · n en cada fila</span></div>`;
  if (s.tabla && modo === 'simple') extra += `<div class="card"><h3>En números, sin vueltas</h3><p>Con 10 caras propias, el kit acierta <b>76 de cada 100</b> comparaciones; la IA normal, 66; y una red "eco" (reservorio), 62. Probado en 25 personas que el modelo nunca había visto.</p><span class="src">Datos: ERP CORE (Kappenman et al. 2021) · n = 25 personas</span></div>`;
  if (s.lista) extra += `<div class="card"><h3>Lo que archivamos</h3><ul class="l">${s.lista.map(([a, b]) => `<li><b>${esc(a)}:</b> ${gloss(b)}</li>`).join('')}</ul></div>`;
  if (s.adentro) extra += `<div class="card"><h3>Adentro (${s.adentro.length})</h3><ul class="l">${s.adentro.map(([a, b]) => `<li><b>${esc(a)}:</b> ${gloss(b)}</li>`).join('')}</ul></div><div class="card"><h3>Afuera, con motivo</h3><ul class="l">${s.afuera.map(([a, b]) => `<li><b>${esc(a)}:</b> ${gloss(b)}</li>`).join('')}</ul></div><div class="card"><h3>Próximos pasos</h3><ul class="l">${s.proximos.map(p => `<li>${gloss(p)}</li>`).join('')}</ul></div>`;
  if (id === 'cuaderno') extra += `<div class="card"><h3>Mis notas</h3><textarea id="notas" rows="6" placeholder="Anotá una idea de experimento…">${esc(prefs.get('notas', ''))}</textarea><span class="src">Se guarda solo en este navegador.</span></div>`;
  openPanel(head(s.color || ESTADOS[s.estado].color, s.nombre, st(s.estado), s.nombre) +
    `<div class="pb">${txt}${extra}${sci ? `<button class="tm" id="toSci">${faceOf(sci.id)}<div><b>Hablar con ${esc(sci.nombre)}</b><span>${esc(sci.cargo)}</span></div></button>` : ''}</div>`, { tipo: 'sala', id });
  const n = $('#notas'); if (n) n.oninput = () => prefs.set('notas', n.value);
  const b = $('#toSci'); if (b) b.onclick = () => openSci(sci.id);
}

// ---------------------------------------------------------------- científicos y chat
const chats = prefs.get('chats', {});
function openSci(id, pregunta) {
  const p = people[id]; if (!p) return; const c = p.sci;
  flyTo(p.obj.root.position, 4.2, .2, p.obj.root.rotation.y);
  const motor = prefs.get('motor', 'local') === 'gemini' && prefs.get('geminiKey', '') ? 'Gemini' : 'local (sin internet)';
  const sala = SALAS.find(s => s.id === c.sala);
  openPanel(head(sala.color || '#56B4E9', c.nombre, esc(c.cargo), c.nombre) + `<div class="pb">
    <div class="card"><p>${esc(c.especialidad)}</p><p><i>${esc(c.frase)}</i></p><p class="src">Personaje ficticio · motor: ${motor}</p></div>
    <div class="chips"><button data-q="Explicame esto">Explicame esto</button><button data-q="Proponé un experimento">Proponé un experimento</button><button data-q="Criticá mi idea">Criticá mi idea</button><button data-q="¿Qué estás haciendo?">¿Qué estás haciendo?</button></div>
    <div class="msgs" id="msgs"></div></div>
    <div class="comp"><textarea id="q" rows="2" placeholder="Preguntale a ${esc(c.nombre.split(' ').slice(-2).join(' '))}…"></textarea><div class="row"><button class="go" id="send" style="flex:1">Enviar</button><button id="reu" title="Los 5 opinan en ronda">Reunión de laboratorio</button></div></div>`, { tipo: 'sci', id });
  const msgs = $('#msgs'), hist = chats[id] || (chats[id] = []);
  const draw = () => { msgs.innerHTML = hist.map(m => `<div class="msg ${m.de}">${m.quien && m.quien !== c.nombre ? `<b>${esc(m.quien)}</b>\n` : ''}${m.de === 'ellos' ? gloss(m.text) : esc(m.text)}${m.fuente ? `<small>${esc(m.fuente)}</small>` : ''}</div>`).join('') || `<p class="src">Todavía no hablaron. Probá un botón de arriba.</p>`; const pb = panel.querySelector('.pb'); pb.scrollTop = pb.scrollHeight; };
  draw();
  const ask = async (q, quien = c) => {
    if (!q.trim()) return; if (quien === c) hist.push({ de: 'yo', text: q }); draw();
    let a;
    if (q === '¿Qué estás haciendo?') a = { text: quien.haciendo, fuente: 'Tarjeta de trabajo de ' + quien.nombre };
    else if (prefs.get('motor', 'local') === 'gemini' && prefs.get('geminiKey', '')) {
      try { a = await geminiAnswer(quien, q, modo, hist); } catch (err) { toast(err.message); a = localAnswer(quien, q, modo); }
    } else a = localAnswer(quien, q, modo);
    hist.push({ de: 'ellos', text: a.text, fuente: a.fuente, quien: quien.nombre }); if (hist.length > 60) hist.splice(0, hist.length - 60); prefs.set('chats', chats);
    const who = people[quien.id]; if (who) { who.obj.talk(Math.min(9, 1.5 + a.text.length / 40)); who.tag.classList.add('talk'); setTimeout(() => who.tag.classList.remove('talk'), 4000); }
    if (current && current.id === id) draw();
  };
  panel.querySelectorAll('.chips button').forEach(b => b.onclick = () => ask(b.dataset.q));
  const q = $('#q'); $('#send').onclick = () => { ask(q.value); q.value = ''; };
  q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#send').click(); } };
  $('#reu').onclick = async () => {
    const idea = q.value.trim() || 'Usar el gemelo evocado en FS369 mirando antes la actividad del día.'; q.value = '';
    hist.push({ de: 'yo', text: 'Reunión de laboratorio: ' + idea }); draw();
    for (const k of ['varela', 'rios', 'quiroga', 'sosa', 'brandt']) await ask(`Opiná en dos frases sobre esta idea: ${idea}`, people[k].sci);
  };
  if (pregunta) ask(pregunta);
}

function openEquipo() {
  overview();
  openPanel(head('#56B4E9', 'Los científicos', 'Todos ficticios; los datos, reales', 'Científicos') + `<div class="pb"><div class="team">${CIENTIFICOS.map(c => `<button class="tm" data-id="${c.id}">${faceOf(c.id)}<div><b>${esc(c.nombre)}</b><span>${esc(c.cargo)} · ${esc(SALAS.find(s => s.id === c.sala).nombre)}</span></div></button>`).join('')}</div></div>`, { tipo: 'equipo' });
  panel.querySelectorAll('.tm').forEach(b => b.onclick = () => openSci(b.dataset.id));
}
function openPlano() {
  overview();
  openPanel(head('#56B4E9', 'Plano del laboratorio', 'Tocá una sala para entrar', 'Plano') + `<div class="pb"><div class="team">${SALAS.map(s => `<button class="tm" data-id="${s.id}"><div class="face" style="background:${s.color || ESTADOS[s.estado].color};opacity:.85"></div><div><b>${esc(s.nombre)}</b><span>${modo === 'simple' ? ESTADOS[s.estado].simple : ESTADOS[s.estado].cient}</span></div></button>`).join('')}</div>
  <div class="card"><h3>Qué significan los colores</h3>${Object.keys(ESTADOS).map(e => st(e)).join('<br>')}</div></div>`, { tipo: 'plano' });
  panel.querySelectorAll('.tm').forEach(b => b.onclick = () => openSala(b.dataset.id));
}
function openAyuda() {
  openPanel(head('#F0E442', 'Ayuda y glosario', 'Cómo usar el laboratorio', 'Ayuda') + `<div class="pb">
  <div class="card"><h3>Cómo se usa</h3><ul class="l"><li>Arrastrá para girar, rueda o pellizco para acercarte.</li><li>Tocá una sala o un científico para abrirlo.</li><li>Las palabras <abbr class="g" data-g="reservorio" tabindex="0">subrayadas</abbr> tienen explicación.</li><li><b>Modo simple</b> explica con ejemplos; <b>Científico</b> muestra números con su n y su fuente.</li><li>Esc o ✕ vuelve al plano.</li></ul></div>
  <div class="card"><h3>Glosario</h3>${Object.entries(GLOSARIO).map(([t, [d, e]]) => `<p><b>${esc(t)}:</b> ${esc(d)} <i class="src">${esc(e)}</i></p>`).join('')}</div>
  <div class="card"><h3>De dónde salen los datos</h3><p class="src">DANDI 001603 (van der Molen et al. 2025; Sharf et al. 2022; Alam El Din et al. 2025), DANDI 002020 y 001611, OpenNeuro ds003061, ERP CORE (Kappenman et al. 2021), SEEG (Parmigiani et al. 2022), CC-BY-4.0 o CC0 según la fuente. FinalSpark: solo resultados resumen, datos cedidos para uso no comercial. Personajes 3D sobre el cuerpo base CC0 de MakeHuman y el esqueleto de MPFB2.</p></div></div>`, { tipo: 'ayuda' });
}
function openConf() {
  const key = prefs.get('geminiKey', ''), model = prefs.get('geminiModel', ''), motor = prefs.get('motor', 'local');
  openPanel(head('#56B4E9', 'Configuración', 'Motores de los científicos', 'Configuración') + `<div class="pb">
  <div class="card"><h3>Cómo responden los científicos</h3>
    <label><input type="radio" name="motor" value="local" ${motor === 'local' ? 'checked' : ''} style="width:auto"> Motor local (gratis, sin internet, nunca inventa números)</label>
    <label><input type="radio" name="motor" value="gemini" ${motor === 'gemini' ? 'checked' : ''} style="width:auto"> Gemini (Google), con tu clave</label></div>
  <div class="card"><h3>Gemini</h3>
    <p class="src">Sacá una clave gratis en Google AI Studio y pegala acá. Se guarda <b>solo en este navegador</b>: no va al código ni a ningún servidor nuestro. Ojo: quien use esta compu podría verla.</p>
    <input id="gk" type="password" autocomplete="off" placeholder="Pegá tu clave de Gemini" value="${esc(key)}">
    <div style="display:flex;gap:8px"><button class="go" id="gtest" style="flex:1">Guardar y probar</button><button id="gdel">Borrar clave</button></div>
    <select id="gm" ${key ? '' : 'disabled'}><option value="${esc(model)}">${esc(model || 'Primero probá la clave')}</option></select>
    <p class="src" id="gmsg"></p></div>
  <div class="card"><h3>Tus datos</h3><p class="src">Notas y charlas quedan en este navegador.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="exp">Exportar todo</button><button id="imp">Importar</button><button id="rst">Ver el recorrido otra vez</button></div></div></div>`, { tipo: 'conf' });
  panel.querySelectorAll('input[name=motor]').forEach(r => r.onchange = () => { prefs.set('motor', r.value); toast(r.value === 'gemini' ? 'Motor: Gemini' : 'Motor: local'); });
  const gm = $('#gm'), msg = $('#gmsg');
  const fill = list => { gm.innerHTML = list.map(m => `<option value="${esc(m.id)}" ${m.id === prefs.get('geminiModel', '') ? 'selected' : ''}>${esc(m.nombre)} (${esc(m.id)})</option>`).join(''); gm.disabled = false; if (!list.some(m => m.id === prefs.get('geminiModel', ''))) { const pref = list.find(m => /flash/.test(m.id) && !/lite/.test(m.id)) || list[0]; if (pref) { prefs.set('geminiModel', pref.id); gm.value = pref.id; } } };
  $('#gtest').onclick = async () => { const k = $('#gk').value.trim(); if (!k) return; prefs.set('geminiKey', k); msg.textContent = 'Probando…'; try { const l = await geminiModels(k); fill(l); prefs.set('motor', 'gemini'); panel.querySelector('input[value=gemini]').checked = true; msg.textContent = `Anda: ${l.length} modelos disponibles. Elegí uno (el "flash" es rápido y rinde en el plan gratis).`; } catch (e) { msg.textContent = e.message; } };
  gm.onchange = () => prefs.set('geminiModel', gm.value);
  $('#gdel').onclick = () => { prefs.set('geminiKey', ''); prefs.set('motor', 'local'); $('#gk').value = ''; msg.textContent = 'Clave borrada. Motor local.'; panel.querySelector('input[value=local]').checked = true; };
  $('#exp').onclick = () => { const d = { notas: prefs.get('notas', ''), chats: prefs.get('chats', {}), modo: prefs.get('modo', 'simple'), fecha: new Date().toISOString() }; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' })); a.download = 'laboratorio_pavone_lab.json'; a.click(); };
  $('#imp').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); if (typeof d.notas === 'string') prefs.set('notas', d.notas); if (d.chats && typeof d.chats === 'object') { prefs.set('chats', d.chats); Object.assign(chats, d.chats); } toast('Importado.'); } catch { toast('Ese archivo no es una exportación del laboratorio.'); } }; i.click(); };
  $('#rst').onclick = () => { closePanel(); startTour(); };
}

// ---------------------------------------------------------------- recorrido con Pulso
let tourI = -1;
function startTour() { tourI = 0; closePanel(); showStep(); $('#tour').hidden = false; }
function showStep() { const s = RECORRIDO[tourI]; $('#tourTxt').textContent = s.texto; flyTo(world.spots[s.sala].pos, 8.5, .5); pulso.talk(4); $('#tourPrev').disabled = tourI === 0; $('#tourNext').textContent = tourI === RECORRIDO.length - 1 ? 'Empezar a explorar' : 'Seguir'; }
function endTour() { if (tourI < 0) return; tourI = -1; $('#tour').hidden = true; prefs.set('vioTour', true); overview(); }
$('#tourNext').onclick = () => { if (tourI >= RECORRIDO.length - 1) return endTour(); tourI++; showStep(); };
$('#tourPrev').onclick = () => { if (tourI > 0) { tourI--; showStep(); } };
$('#tourEnd').onclick = endTour;

// ---------------------------------------------------------------- barra
const setModo = m => { modo = m; prefs.set('modo', m); $('#mSimple').classList.toggle('on', m === 'simple'); $('#mCient').classList.toggle('on', m === 'cient'); $('#mSimple').setAttribute('aria-pressed', m === 'simple'); $('#mCient').setAttribute('aria-pressed', m === 'cient'); if (current?.tipo === 'sala') openSala(current.id); else if (current?.tipo === 'plano') openPlano(); };
$('#mSimple').onclick = () => setModo('simple'); $('#mCient').onclick = () => setModo('cient'); setModo(modo);
$('#bAyuda').onclick = openAyuda; $('#bTour').onclick = startTour; $('#bPlano').onclick = openPlano; $('#bEquipo').onclick = openEquipo; $('#bConf').onclick = openConf;
$('#bPreg').onclick = () => openSci(current?.tipo === 'sci' ? current.id : 'quiroga');
let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3200); }

// instalar como app de escritorio (Edge / Chrome)
let deferred = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#bInstalar').hidden = false; });
$('#bInstalar').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#bInstalar').hidden = true; };
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });

// retratos para las tarjetas (foto del propio modelo 3D, se generan una vez)
const portraits = {};
function makePortraits() {
  const rt = new THREE.WebGLRenderTarget(160, 160, { colorSpace: THREE.SRGBColorSpace }); const pc = new THREE.PerspectiveCamera(22, 1, .05, 20); const px = new Uint8Array(160 * 160 * 4);
  const cv = document.createElement('canvas'); cv.width = cv.height = 160; const cx = cv.getContext('2d');
  for (const id in people) {
    if (id === 'pulso') continue; const r = people[id].obj.root, h = people[id].obj.height;
    const p = r.localToWorld(new THREE.Vector3(0, h * .93, 0)); pc.position.copy(r.localToWorld(new THREE.Vector3(0, h * .95, 1.1))); pc.lookAt(p);
    renderer.setRenderTarget(rt); renderer.render(scene, pc); renderer.readRenderTargetPixels(rt, 0, 0, 160, 160, px); renderer.setRenderTarget(null);
    const im = cx.createImageData(160, 160); for (let y = 0; y < 160; y++) im.data.set(px.subarray((159 - y) * 640, (160 - y) * 640), y * 640); cx.putImageData(im, 0, 0); portraits[id] = cv.toDataURL('image/png');
  }
}

// ---------------------------------------------------------------- bucle
function resize() { const r = $('#view').getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(r.height, 1); camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize(); overview(); Object.assign(cam, { yaw: 0, pitch: .78, dist: camGoal.dist }); cam.target.copy(camGoal.target);
let last = performance.now(), T = 0, portraitsDone = false; const tmp = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
  const k = 1 - Math.exp(-dt * 3.2); cam.target.lerp(camGoal.target, k); cam.yaw += (camGoal.yaw - cam.yaw) * k; cam.pitch += (camGoal.pitch - cam.pitch) * k; cam.dist += (camGoal.dist - cam.dist) * k; placeCam();
  for (const f of world.tick) f(dt, T);
  // en primer plano, los carteles y mamparas de las salas que quedan entre la cámara y lo que mirás se desvanecen
  const close = cam.dist < 11;
  for (const fd of world.fade) {
    const between = close && fd.z > cam.target.z + .6 && camera.position.z > fd.z - .5 && Math.abs(fd.x - camera.position.x) < 5;
    fd.k += ((between ? 0 : 1) - fd.k) * Math.min(1, dt * 6);
    for (const { m, o } of fd.mats) { m.opacity = o * fd.k; m.visible = fd.k > .02; }
  }
  const r = $('#view').getBoundingClientRect();
  for (const id in people) {
    const p = people[id]; p.obj.lookAt(camera.position); p.obj.update(dt, T);
    tmp.copy(p.obj.root.position); tmp.y += (p.obj.height || 1.7) + .28; tmp.project(camera);
    const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1; p.tag.style.display = vis ? '' : 'none';
    if (vis) p.tag.style.transform = `translate(${(tmp.x * .5 + .5) * r.width}px,${(-tmp.y * .5 + .5) * r.height}px) translate(-50%,-50%)`;
  }
  renderer.render(scene, camera);
  if (!portraitsDone && loaded === toLoad.length && T > 1) { portraitsDone = true; try { makePortraits(); } catch (e) { console.warn(e); } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__lab = { scene, camera, people, openSala, openSci, openPlano, openEquipo, openConf, flyTo, overview, camGoal };
