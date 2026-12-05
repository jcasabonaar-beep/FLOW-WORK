// 🗓️ Control de publicaciones (5/12): un solo registro de qué reel está programado o publicado en cada red,
// con qué herramienta (Publer, Buffer…) y a qué hora. Sirve para:
//  - NUNCA subir el mismo reel dos veces en la misma red (se rechaza el segundo registro)
//  - ver de un vistazo el estado del día por avatar (hasta las 3:00 de la madrugada cuenta como el día anterior)
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./store');

const FILE = path.join(ROOT, 'memory', 'schedule.json');
const TZ = 'Europe/Madrid';

function load() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return []; } }
function save(list) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(list, null, 1)); }
const norm = (s) => String(s || '').toLowerCase().replace(/\.mp4$/, '').replace(/^(emily|loretta)-/, '').trim();

// Día "de trabajo" en Madrid: lo publicado antes de las 3:00 cuenta como del día anterior
function workDay(t) {
  const d = new Date(new Date(t).toLocaleString('en-US', { timeZone: TZ }));
  if (d.getHours() < 3) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Registra una publicación. Devuelve { ok:false, dup } si ese vídeo ya está en esa red (salvo force)
function add({ avatar, video, net, tool, at, postId, title, force }) {
  if (!avatar || !video || !/^(ig|fb)$/.test(net)) return { ok: false, error: 'faltan avatar, video o red (ig|fb)' };
  const list = load();
  const dup = list.find((x) => x.avatar === avatar && norm(x.video) === norm(video) && x.net === net && x.status !== 'deleted');
  if (dup && !force) return { ok: false, dup };
  const item = { id: Date.now().toString(36), avatar, video, net, tool: tool || '', at: Number(at) || Date.now(), postId: postId || '', title: title || '', status: 'scheduled', createdAt: Date.now() };
  list.push(item);
  save(list);
  return { ok: true, item };
}

function update(id, patch) {
  const list = load();
  const it = list.find((x) => x.id === id);
  if (!it) return null;
  Object.assign(it, patch);
  save(list);
  return it;
}

// Comprueba sin registrar: ¿está ya este vídeo en esta red?
function exists(avatar, video, net) {
  return load().find((x) => x.avatar === avatar && norm(x.video) === norm(video) && (!net || x.net === net) && x.status !== 'deleted') || null;
}

// Estado del día: por avatar, cada vídeo con su hora en IG y en FB
function day(d) {
  const want = d || workDay(Date.now());
  const out = {};
  for (const x of load().filter((x) => x.status !== 'deleted' && workDay(x.at) === want)) {
    const a = (out[x.avatar] = out[x.avatar] || {});
    const v = (a[norm(x.video)] = a[norm(x.video)] || { video: x.video, title: x.title, ig: null, fb: null });
    v[x.net] = { tool: x.tool, at: x.at, local: new Date(x.at).toLocaleTimeString('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }), status: x.status, id: x.id };
    if (x.title && !v.title) v.title = x.title;
  }
  const res = { day: want, avatars: {} };
  for (const [av, vids] of Object.entries(out)) {
    const items = Object.values(vids).sort((p, q) => ((p.ig || p.fb).at) - ((q.ig || q.fb).at));
    res.avatars[av] = { count: items.length, missing: items.filter((v) => !v.ig || !v.fb).map((v) => `${v.video}: falta ${!v.ig ? 'IG' : 'FB'}`), items };
  }
  return res;
}

module.exports = { load, add, update, exists, day, workDay };
