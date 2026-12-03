// 🧠 What works, PER ACCOUNT (each avatar learns only from its own reels).
// Only virals teach (config.viralViews, default 50k): a 7k reel beating a 5k one is noise.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const dir = (avId) => path.join(store.ROOT, 'memory', avId || 'emily');
const FILE = (avId) => path.join(dir(avId), 'playbook.md');
const JSONF = (avId) => path.join(dir(avId), 'playbook.json');
const FORMATS = {
  receta: 'recipe / drink at the counter', truco_cocina: 'kitchen hack', experimento: 'experiment (test at home, before/after)',
  rutina: 'routine (morning / night)', historia: 'personal story to camera', comparativa: 'comparison (this vs that)', cabeza_hablando: 'talking head only',
};
const HOOKS = {
  curiosidad: 'curiosity ("Did you know…")', pregunta: 'question', afirmacion: 'bold statement', cifra: 'number / stat',
  error: 'mistake ("you are doing it wrong")', llamada_edad: 'age call-out ("If you are over 40")', instruccion: 'instruction ("put X in…")', dolor: 'pain ("wired but tired")',
};
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const VIRAL = () => require('../config.json').viralViews || 50000;
const prudent = (hits, n, base, k = 3) => (hits + base * k) / (n + k);

function compute(avId) {
  const V = VIRAL();
  const res = store.load(`_resultados_${avId}`) || {};
  const all = (res.reels || []).filter((r) => r.views);
  const reels = all.filter((r) => r.jobId);
  const base = all.length ? all.filter((r) => r.views >= V).length / all.length : 0.1;
  const by = {};
  const add = (dim, key, views) => { if (!key) return; ((by[dim] ||= {})[key] ||= []).push(views); };
  for (const r of reels) {
    const j = store.load(r.jobId);
    if (!j) continue;
    add('formato', (j.plan || {}).format, r.views);
    add('hook', (j.plan || {}).hookType, r.views);
    add('tipo', j.videoType, r.views);
  }
  const sug = (store.load(`_investigador_${avId}`) || {}).suggestions || [];
  const trend = {};
  for (const s2 of sug) if (s2.formato && s2.views >= V && (!s2.postedAt || Date.now() - Date.parse(s2.postedAt) < 7 * 86400000)) (trend[s2.formato] ||= []).push(s2.views);
  const table = (dim) => Object.entries(by[dim] || {}).map(([k, v]) => {
    const hits = v.filter((x) => x >= V).length;
    const rate = prudent(hits, v.length, base);
    return { k, n: v.length, hits, best: Math.max(...v), rate: Math.round(rate * 100), x: Math.round((rate / Math.max(base, 0.02)) * 10) / 10 };
  }).sort((a, b) => b.rate - a.rate || b.best - a.best);
  const virals = reels.filter((r) => r.views >= V).map((r) => { const j = store.load(r.jobId) || {}; return { title: j.title, views: r.views, format: (j.plan || {}).format, hook: (j.plan || {}).hookType, line: ((j.clips || [])[0] || {}).line }; });
  const out = { at: Date.now(), avatar: avId, viral: V, base: Math.round(base * 100), total: all.length, virals, formato: table('formato'), hook: table('hook'), tipo: table('tipo'),
    trend: Object.entries(trend).map(([k, v]) => ({ k, n: v.length, x: median(v) })).sort((a, b) => b.n - a.n) };
  fs.mkdirSync(dir(avId), { recursive: true });
  fs.writeFileSync(JSONF(avId), JSON.stringify(out, null, 2));
  fs.writeFileSync(FILE(avId), text(out));
  return out;
}

const name = (dim, k) => (dim === 'formato' ? FORMATS[k] : dim === 'hook' ? HOOKS[k] : null) || k;
function text(p) {
  const k = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1000) + 'k';
  const line = (dim, t) => (p[dim] || []).length ? `${t}: ` + p[dim].map((r) => `${name(dim, r.k)} ${r.hits}/${r.n} viral (${r.rate}%, best ${k(r.best)})`).join(' · ') : '';
  const vir = p.virals.length ? `THIS ACCOUNT'S VIRAL REELS (${p.viral / 1000}k+): ` + p.virals.map((v) => `"${v.title}" ${k(v.views)} [${name('formato', v.format)}, hook ${name('hook', v.hook)}${v.line ? `: "${v.line}"` : ''}]`).join(' · ') : `No reel of this account has reached ${p.viral / 1000}k yet: copy what goes viral in similar accounts.`;
  const tr = p.trend.length ? `Going viral right now in similar accounts (7 days): ` + p.trend.map((r) => `${name('formato', r.k)} ${r.n}`).join(' · ') : '';
  const rows = [vir, line('formato', 'FORMAT'), line('hook', 'HOOK type'), line('tipo', 'Video type'), tr].filter(Boolean);
  return `SELF-LEARNING PLAYBOOK for this account (${new Date(p.at).toISOString().slice(0, 10)}). Success = ${p.viral / 1000}k+ views; ${p.base}% of its reels get there. Repeat what produced virals:\n- ` + rows.join('\n- ') + '\n';
}

function read(avId) { try { return fs.readFileSync(FILE(avId), 'utf8'); } catch { return ''; } }
function data(avId) { try { return JSON.parse(fs.readFileSync(JSONF(avId), 'utf8')); } catch { return null; } }
function weight(formato, avId) {
  const p = data(avId);
  if (!p || !formato) return 1;
  const mine = (p.formato || []).find((r) => r.k === formato);
  const tr = (p.trend || []).find((r) => r.k === formato);
  return Math.max(0.5, Math.min(2.5, (mine ? mine.x : 1) * (tr && tr.n >= 2 ? 1.2 : 1)));
}

module.exports = { compute, read, data, weight, FORMATS, HOOKS };
