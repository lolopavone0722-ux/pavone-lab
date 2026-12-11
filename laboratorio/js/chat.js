// Cómo hablan los científicos. Dos motores:
// 1) Local (gratis, sin internet): busca en la base de conocimiento de data.js. Nunca inventa un número.
// 2) Gemini (opcional): con tu clave de Google AI Studio guardada SOLO en este navegador.
import { KB, SALAS, CIENTIFICOS, GLOSARIO } from './data.js';

const LS = 'pavonelab.';
const get = (k, d) => { try { const v = localStorage.getItem(LS + k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch { } };
export const prefs = { get, set };

const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function localAnswer(sci, q, modo) {
  const nq = norm(q);
  let best = null, bs = 0;
  for (const e of KB) { const sc = e.k.reduce((a, k) => a + (nq.includes(norm(k)) ? (k.length > 4 ? 2 : 1) : 0), 0); if (sc > bs) { bs = sc; best = e; } }
  for (const [term, [def, ej]] of Object.entries(GLOSARIO)) if (nq.includes(norm(term)) && (!best || bs < 2)) return { text: `${term}: ${def} ${modo === 'simple' ? ej : ''}`.trim(), fuente: 'Glosario del laboratorio' };
  const intro = { varela: 'Te lo resumo.', rios: 'Mirá, en criollo:', quiroga: '¡Buena pregunta!', sosa: 'Ok, va:', brandt: 'Vamos a los datos.', pulso: '¡Te cuento!' }[sci.id] || '';
  if (best) {
    let t = `${intro} ${best.r}`;
    if (sci.id === 'brandt') t += ' Y antes de entusiasmarte: ¿contra qué rival lo vas a comparar y lo fijaste antes?';
    return { text: t, fuente: best.f };
  }
  const t = sci.id === 'brandt'
    ? 'Eso no lo medimos. Si querés saberlo: escribí la pregunta en una frase, fijá el criterio antes, elegí los tres rivales y recién ahí miramos.'
    : 'Eso no lo medimos todavía. Lo que podríamos hacer: escribir la pregunta en una frase, fijar antes qué contaría como éxito y compararlo contra el gemelo v0, un reservorio y una IA normal.';
  return { text: `${intro} ${t}`, fuente: 'Sin dato en la base: no invento números' };
}

function contexto() {
  const salas = SALAS.map(s => `## ${s.nombre} (${s.estado})\n` + [...s.simple, ...s.cient].join('\n') + (s.tabla ? '\n' + s.tabla.filas.map(f => f.join(' | ')).join('\n') : '') + (s.lista ? '\n' + s.lista.map(l => l.join(': ')).join('\n') : '')).join('\n\n');
  const kb = KB.map(e => `- ${e.r} (fuente: ${e.f})`).join('\n');
  return `${salas}\n\n## Datos clave\n${kb}`;
}

export async function geminiModels(key) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
  if (!r.ok) throw new Error(r.status === 400 || r.status === 403 ? 'La clave no anda (revisala en Google AI Studio).' : 'Gemini respondió ' + r.status);
  const j = await r.json();
  return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/embedding|image|tts|audio|live/.test(m.name)).map(m => ({ id: m.name.replace('models/', ''), nombre: m.displayName || m.name }));
}

function sysPrompt(sci, modo) {
  const others = CIENTIFICOS.map(c => `${c.nombre} (${c.cargo})`).join(', ');
  const sys = `Sos ${sci.nombre}, ${sci.cargo} de Pavone Lab, un laboratorio virtual (personaje ficticio). Especialidad: ${sci.especialidad} Personalidad: ${sci.personalidad} Frase típica: ${sci.frase}
Hablás en español rioplatense (vos, tenés), claro y breve (máximo 120 palabras). Modo ${modo === 'simple' ? 'SIMPLE: metáforas y ejemplos cotidianos, ningún número sin explicarlo' : 'CIENTÍFICO: términos técnicos, números con su n y su fuente'}.
REGLAS: (1) Todo número que digas tiene que estar en la BASE de abajo; si no está, decí "eso no lo medimos todavía" y proponé cómo medirlo con criterio fijado antes y los tres rivales (gemelo v0, reservorio, IA normal). (2) Nunca digas que un simulador piensa o descubrió algo. (3) De FinalSpark solo hay resúmenes; no inventes datos. (4) "No sirvió" también es un resultado. Tus colegas: ${others}.
BASE:\n${contexto()}`;
  return sys;
}

export async function geminiAnswer(sci, q, modo, historial) {
  const key = get('geminiKey', ''), model = get('geminiModel', '');
  if (!key || !model) throw new Error('Falta la clave o el modelo de Gemini (en Configuración).');
  const sys = sysPrompt(sci, modo);
  const contents = [...historial.slice(-8).map(m => ({ role: m.de === 'yo' ? 'user' : 'model', parts: [{ text: m.text }] })), { role: 'user', parts: [{ text: q }] }];
  // sin "pensamiento" interno: si no, se come los tokens y la respuesta sale cortada
  const call = gc => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { temperature: .6, maxOutputTokens: 2048, ...gc } }),
  });
  let r = await call({ thinkingConfig: { thinkingBudget: 0 } }); if (r.status === 400) r = await call({});
  if (r.status === 429) throw new Error('Gemini se quedó sin cupo por ahora. Respondo con el motor local.');
  if (!r.ok) throw new Error('Gemini respondió ' + r.status + '. Respondo con el motor local.');
  const j = await r.json();
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini no devolvió texto. Respondo con el motor local.');
  return { text, fuente: 'Gemini (' + model + ') con la base del laboratorio' };
}

// ---------------------------------------------------------------- Groq: segundo cerebro (gratis, muy rápido)
export async function groqModels(key) {
  const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } });
  if (!r.ok) throw new Error(r.status === 401 ? 'La clave de Groq no anda (revisala en console.groq.com).' : 'Groq respondió ' + r.status);
  const j = await r.json();
  return (j.data || []).filter(m => m.active !== false && !/whisper|tts|guard|embed/i.test(m.id)).map(m => ({ id: m.id, nombre: m.id }));
}
export async function groqAnswer(sci, q, modo, historial) {
  const key = get('groqKey', ''), model = get('groqModel', 'openai/gpt-oss-120b');
  if (!key) throw new Error('Falta la clave de Groq (en Configuración).');
  const messages = [{ role: 'system', content: sysPrompt(sci, modo) }, ...historial.slice(-8).map(m => ({ role: m.de === 'yo' ? 'user' : 'assistant', content: m.text })), { role: 'user', content: q }];
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify({ model, messages, temperature: .6, max_tokens: 1500 }) });
  if (r.status === 429) throw new Error('Groq se quedó sin cupo por un rato.');
  if (!r.ok) throw new Error('Groq respondió ' + r.status + '.');
  const j = await r.json(); const text = (j.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('Groq no devolvió texto.');
  return { text, fuente: 'Groq (' + model + ') con la base del laboratorio' };
}
// cadena de cerebros: el que elegiste primero; si falla, el otro; si fallan los dos, el motor local (que nunca inventa números)
export async function answer(sci, q, modo, historial, prefer) {
  const hasG = !!get('geminiKey', ''), hasQ = !!get('groqKey', ''), motor = prefer || get('motor', 'local');
  const order = motor === 'groq' ? ['groq', 'gemini'] : motor === 'gemini' ? ['gemini', 'groq'] : [];
  const errs = [];
  for (const m of order) { if ((m === 'gemini' && !hasG) || (m === 'groq' && !hasQ)) continue;
    try { return await (m === 'gemini' ? geminiAnswer : groqAnswer)(sci, q, modo, historial); } catch (e) { errs.push(e.message); } }
  const a = localAnswer(sci, q, modo); if (errs.length) a.aviso = errs.join(' '); return a;
}
