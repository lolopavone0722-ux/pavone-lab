// Herramientas para laburar: tareas, experimentos con criterio fijado antes, notas, bitácora rápida
// y el armado de pedidos para Claude. Todo se guarda solo en este navegador (y se exporta a JSON).
import { prefs } from './chat.js';
import { SALAS, CIENTIFICOS, KB } from './data.js';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const now = () => new Date().toISOString();
export const fmtDate = iso => { try { return new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };

function load() {
  const w = prefs.get('work', null) || { tasks: [], exps: [], notas: [], log: [] };
  const old = prefs.get('notas', ''); if (old && !w.notas.length) { w.notas.push({ id: uid(), t: now(), txt: old }); prefs.set('notas', ''); }
  for (const k of ['tasks', 'exps', 'notas', 'log']) if (!Array.isArray(w[k])) w[k] = [];
  return w;
}
const listeners = new Set();
export const store = {
  w: load(),
  save() { prefs.set('work', this.w); listeners.forEach(f => f(this.w)); },
  on(f) { listeners.add(f); },
  addTask(t, quien = 'lorenzo', sala = '', estado = 'pend') { const x = { id: uid(), t, quien, sala, estado, creado: now() }; this.w.tasks.unshift(x); this.save(); return x; },
  moveTask(id, estado) { const x = this.w.tasks.find(q => q.id === id); if (x) { x.estado = estado; x.cambio = now(); this.save(); } },
  delTask(id) { this.w.tasks = this.w.tasks.filter(q => q.id !== id); this.save(); },
  addExp(e) { const x = { id: uid(), creado: now(), locked: null, estado: 'borrador', ...e }; this.w.exps.unshift(x); this.save(); return x; },
  updExp(id, e) { const x = this.w.exps.find(q => q.id === id); if (x && !x.locked) { Object.assign(x, e); this.save(); } return x; },
  lockExp(id) { const x = this.w.exps.find(q => q.id === id); if (x && !x.locked) { x.locked = now(); x.estado = 'fijado'; this.save(); } return x; },
  delExp(id) { this.w.exps = this.w.exps.filter(q => q.id !== id); this.save(); },
  addNota(txt) { const x = { id: uid(), t: now(), txt }; this.w.notas.unshift(x); this.save(); return x; },
  updNota(id, txt) { const x = this.w.notas.find(q => q.id === id); if (x) { x.txt = txt; x.t = now(); prefs.set('work', this.w); } },
  delNota(id) { this.w.notas = this.w.notas.filter(q => q.id !== id); this.save(); },
  addLog(txt) { const x = { id: uid(), fecha: now(), txt }; this.w.log.unshift(x); this.save(); return x; },
  delLog(id) { this.w.log = this.w.log.filter(q => q.id !== id); this.save(); },
  export() { return { version: 2, work: this.w, chats: prefs.get('chats', {}), modo: prefs.get('modo', 'simple'), fecha: now() }; },
  import(d) { if (d.work) { this.w = { tasks: [], exps: [], notas: [], log: [], ...d.work }; } else if (typeof d.notas === 'string') { this.w.notas.unshift({ id: uid(), t: now(), txt: d.notas }); } if (d.chats) prefs.set('chats', d.chats); this.save(); },
};

export const QUIEN = [['lorenzo', 'Lorenzo'], ['claude', 'Claude'], ...CIENTIFICOS.filter(c => c.avatar).map(c => [c.id, c.nombre])];
export const quienNombre = id => (QUIEN.find(q => q[0] === id) || [id, id])[1];
export const FUENTES = [['humano', 'Organoide humano (DANDI 001603)', '#0072B2'], ['raton', 'Organoide ratón (DANDI 001603)', '#009E73'], ['rata', 'Rata espontánea (DANDI 002020)', '#E69F00'], ['rataEst', 'Rata con estímulo (DANDI 001611)', '#CC79A7'], ['finalspark', 'FinalSpark (confidencial)', '#56B4E9'], ['eeg', 'EEG (mapas)', '#F0E442']];
export const RIVALES = [['v0', 'Gemelo v0 (azar puro)'], ['reservorio', 'Reservorio artificial clásico'], ['ia', 'IA normal']];

export const REGLAS = [
  'El último 20% de cada grabación es secreto: no se usa para entrenar ni elegir, solo para el examen.',
  'Hay un examen final aparte que nunca se usa para decidir qué entra; se abre pocas veces.',
  'Una pieza entra al licuado solo si mejora en datos que no vio, y se queda solo si al sacarla empeora.',
  'Todo se compara contra tres rivales: gemelo v0, reservorio artificial clásico e IA normal. Si no les gana, se dice tal cual.',
  'El criterio de aprobación se fija antes de mirar el resultado.',
  'Honestidad total: nunca inventar números ni exagerar. "No sirvió" también es un resultado.',
];

export function expText(e) {
  const f = (FUENTES.find(x => x[0] === e.fuente) || [0, e.fuente])[1];
  return `Pregunta: ${e.pregunta || '(sin escribir)'}\nFuente: ${f}\nQué se mide: ${e.metrica || '(sin escribir)'}\nCriterio de aprobación (fijado ${e.locked ? 'el ' + fmtDate(e.locked) : 'TODAVÍA NO'}): ${e.criterio || '(sin escribir)'}\nRivales: ${(e.rivales || []).map(r => (RIVALES.find(x => x[0] === r) || [0, r])[1]).join(', ') || '(ninguno)'}\nÚltimo 20% secreto: ${e.secretos ? 'sí' : 'NO'}`;
}
export function expProblems(e) {
  const p = [];
  if (!e.pregunta || e.pregunta.trim().length < 12) p.push('Escribí la pregunta en una frase completa.');
  if (!e.criterio || e.criterio.trim().length < 8) p.push('Falta el criterio de aprobación (qué número tiene que superar y contra quién).');
  if ((e.rivales || []).length < 3) p.push('Faltan rivales: la regla pide los tres (v0, reservorio e IA normal).');
  if (!e.secretos) p.push('Marcá que el último 20% queda secreto para el examen.');
  if (e.fuente === 'finalspark') p.push('Ojo: FinalSpark es confidencial; no subas sus datos ni links a ningún lado público.');
  return p;
}

export const PEDIDOS = [
  ['fase', 'Hacé la próxima fase', 'Leé la bitácora y hacé UNA sola fase: la que sigue según "Próximos pasos". Al final, entregame la bitácora actualizada.'],
  ['revisar', 'Revisá un resultado', 'Revisá este resultado con ojo crítico: ¿el criterio se fijó antes?, ¿se comparó contra los tres rivales?, ¿hay fuga del 20% secreto?'],
  ['exp', 'Corré este experimento', 'Corré este experimento respetando las reglas de oro. El criterio ya está fijado; no lo cambies después de mirar.'],
  ['bitacora', 'Actualizá la bitácora', 'Actualizá la bitácora con lo de abajo: qué se hizo, números con su fuente, qué entró y salió del licuado, y el próximo paso.'],
  ['explicar', 'Explicame algo', 'Explicámelo breve y claro, con un ejemplo cotidiano.'],
  ['libre', 'Pedido libre', ''],
];

export function buildPrompt({ tipo, texto, reglas, estado, tareas, notas, exp }) {
  const P = PEDIDOS.find(p => p[0] === tipo) || PEDIDOS[5];
  const out = ['Proyecto: Segundo cerebro VIVO (Pavone Lab). Te escribo desde el Laboratorio virtual.'];
  if (P[2]) out.push(P[2]);
  if (texto && texto.trim()) out.push('Detalle: ' + texto.trim());
  if (exp) out.push('Experimento:\n' + expText(exp));
  if (reglas) out.push('Reglas de oro (no negociables):\n' + REGLAS.map(r => '- ' + r).join('\n'));
  if (estado) {
    const l = SALAS.find(s => s.id === 'licuado');
    out.push('Estado del laboratorio:\n' + SALAS.filter(s => s.id !== 'hall').map(s => `- ${s.nombre}: ${s.estado}`).join('\n') +
      (l && l.adentro ? `\nLicuado adentro: ${l.adentro.map(a => a[0]).join(', ')}.\nPróximos pasos anotados: ${l.proximos.join(' | ')}` : ''));
  }
  if (tareas) { const t = store.w.tasks.filter(x => x.estado !== 'hecha').slice(0, 12); if (t.length) out.push('Tareas abiertas:\n' + t.map(x => `- [${x.estado === 'curso' ? 'en curso' : 'pendiente'}] ${x.t} (${quienNombre(x.quien)})`).join('\n')); }
  if (notas) { const n = store.w.notas.slice(0, 5); if (n.length) out.push('Mis notas recientes:\n' + n.map(x => '- ' + x.txt.replace(/\s+/g, ' ').slice(0, 300)).join('\n')); }
  out.push('Respondeme en español argentino, breve y claro. Si algo no se puede hacer, decilo directo.');
  return out.join('\n\n');
}

// búsqueda para la paleta de comandos
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function searchAll(q, extra) {
  const n = norm(q).trim(); const res = [];
  const push = (tipo, titulo, sub, run, score) => res.push({ tipo, titulo, sub, run, score });
  for (const c of extra.comandos) { const sc = !n ? 1 : norm(c[0]).includes(n) ? 3 : norm(c[1] || '').includes(n) ? 1 : 0; if (sc) push('Acción', c[0], c[1], c[2], sc + .5); }
  if (n) {
    for (const s of SALAS) if (norm(s.nombre + ' ' + s.simple.join(' ')).includes(n)) push('Sala', s.nombre, s.simple[0].slice(0, 90), () => extra.sala(s.id), norm(s.nombre).includes(n) ? 3 : 1);
    for (const c of CIENTIFICOS) if (norm(c.nombre + ' ' + c.cargo + ' ' + c.especialidad).includes(n)) push('Persona', c.nombre, c.cargo, () => extra.sci(c.id), norm(c.nombre).includes(n) ? 3 : 1);
    for (const e of KB) if (e.k.some(k => norm(k).includes(n) || n.includes(norm(k)))) push('Dato', e.r.slice(0, 80) + (e.r.length > 80 ? '…' : ''), e.f, () => extra.dato(e), 1.5);
    for (const t of store.w.tasks) if (norm(t.t).includes(n)) push('Tarea', t.t, quienNombre(t.quien), () => extra.tablero('tareas'), 2);
    for (const t of store.w.notas) if (norm(t.txt).includes(n)) push('Nota', t.txt.slice(0, 70), fmtDate(t.t), () => extra.tablero('notas'), 1.5);
    for (const t of store.w.exps) if (norm(t.pregunta).includes(n)) push('Experimento', t.pregunta.slice(0, 70), t.locked ? 'criterio fijado' : 'borrador', () => extra.exp(t.id), 2);
  }
  return res.sort((a, b) => b.score - a.score).slice(0, 12);
}
