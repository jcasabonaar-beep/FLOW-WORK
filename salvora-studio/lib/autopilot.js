// 🌙 PILOTO AUTOMÁTICO, POR AVATAR: a su hora busca ideas virales del nicho de ese avatar, elige las mejores
// (tantas como toque publicar mañana según la rampa de la cuenta: 2 → 3 → 4-5) y las pone en cola.
// El modo (✋ "Lo reviso yo" o 🚀 "Todo directo") lo eliges tú en ⚙️ Ajustes; el límite global de vídeos a la vez y
// el de créditos de Flow al día se respetan siempre. Si se acaba el límite de Claude, espera y sigue solo.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const store = require('./store');
const settings = require('./settings');
const notify = require('./notify');
const pipeline = require('./pipeline');
const avatars = require('./avatars');
const { isLimit, EVERY } = require('./limit');
const research = require('../workers/research');
const assistant = require('../workers/assistant');
const config = require('../config.json');

const pid = (avId) => `_piloto_${avId}`;
const PID = '_piloto_emily';
const DEFAULTS = { enabled: false, hour: 1, venta: 1, mode: 'revisar' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const running = new Set();

const opts = (avId) => ({ ...DEFAULTS, ...((settings.get().autopilot || {})[avId || avatars.ids()[0]] || {}) });
const today = () => new Date().toISOString().slice(0, 10);

function pjob(avId) {
  avId = avId || avatars.ids()[0];
  let j = store.load(pid(avId));
  if (!j) {
    fs.mkdirSync(path.join(store.jobDir(pid(avId)), 'logs'), { recursive: true });
    j = { id: pid(avId), avatar: avId, title: `Piloto · ${(avatars.get(avId) || {}).displayName || avId}`, createdAt: Date.now(), hidden: true, used: [], runs: [], lastDate: null,
      workers: { autopilot: { state: 'idle', action: '', log: [], paused: false } } };
    store.save(j);
  }
  return j;
}
const setW = (j, patch) => store.setWorker(j, 'autopilot', patch);

async function untilLimitOk(j, label, fn) {
  for (;;) {
    let res, err;
    try { res = await fn(); } catch (e) { err = e.message; }
    const msg = err || (res && res.error);
    if (msg && isLimit(msg)) {
      setW(j, { state: 'paused', action: `💤 Sin límite de Claude (${label}): sigo solo cuando se renueve` });
      notify.send('💤 Sin límite de Claude', 'El piloto automático espera y sigue solo en cuanto se renueve.', { key: 'limit', every: 180, tags: 'zzz' });
      await wait(EVERY);
      setW(j, { state: 'working', action: `Reintentando: ${label}…` });
      continue;
    }
    if (err) throw new Error(err);
    return res;
  }
}

async function run(avId, reason = 'programado') {
  avId = avId || avatars.ids()[0];
  const av = avatars.get(avId);
  if (!av) return { error: 'No existe ese avatar' };
  if (running.has(avId)) return { error: 'El piloto de este avatar ya está trabajando' };
  running.add(avId);
  const j = pjob(avId);
  const o = opts(avId);
  const videos = Math.max(1, Number(o.videos) || require('./publish').perDay(av, new Date(Date.now() + 86400000)));
  j.lastDate = today();
  store.save(j);
  try {
    setW(j, { state: 'working', action: 'Buscando ideas virales…' });
    store.log(j, 'autopilot', `🌙 Empiezo (${reason}): ${videos} vídeos para ${av.displayName}`);
    const r = await untilLimitOk(j, 'buscar ideas', () => research.run(avId));
    if (r && r.error) store.log(j, 'autopilot', '⚠️ El investigador no pudo buscar: ' + r.error.slice(0, 160) + ' — uso ideas que ya tenía');
    if (r && r.error && /Instagram|Facebook/i.test(r.error)) notify.send(`⚠️ ${av.displayName}: Instagram pide algo`, `Entra en el Chrome de ${av.displayName}. Mientras, uso ideas que ya tenía.`, { priority: 4, tags: 'warning' });

    const used = new Set(j.used || []);
    const rj = research.rjob(avId);
    const score = (s) => (s.ratio || 0) * (s.encaje || 6) / 10 * require('./playbook').weight(s.formato, avId);
    const sugs = [...(rj.suggestions || [])].filter((s) => s.guion && (s.encaje == null || s.encaje >= 5)).sort((a, b) => score(b) - score(a));
    const p2 = ((store.load(`_resultados_${avId}`) || {}).part2 || []).filter((p) => !used.has('p2:' + p.key) && Date.now() - p.at < 48 * 3600000)
      .map((p) => ({ key: 'p2:' + p.key, title: p.title, url: p.url, script: p.script, videoType: p.videoType }));
    const pool = [...p2, ...sugs.filter((s) => !used.has(s.url)).map((s) => ({ key: s.url, title: s.tema || 'Idea viral', url: s.url, script: s.guion }))];
    const want = Math.min(16, videos * 2 + 2);
    for (const base of sugs.slice(0, 3)) {
      if (pool.length >= want) break;
      if (!base.analysis) {
        setW(j, { action: `Sacando variaciones de "${base.tema || base.url}"…` });
        base.analysis = await untilLimitOk(j, 'variaciones', () => assistant.analyze(rj, 'research', { avatar: avId, title: base.tema, url: base.url, stats: `${base.views} views, ${base.ratio}× the median of @${base.account}`, text: `${base.caption || ''}\n${base.transcript || base.guion || ''}` }));
        store.save(rj);
      }
      for (const v of base.analysis.variaciones || []) {
        const key = `${base.url}#${v.titulo}`;
        if (!used.has(key) && v.guion && pool.length < want) pool.push({ key, title: v.titulo, url: base.url, script: v.guion, from: `variation of a viral by @${base.account} (${base.ratio}× its median)` });
      }
    }
    if (!pool.length) {
      setW(j, { state: 'error', action: 'No encontré ideas nuevas. Añade más cuentas en "Ideas virales".' });
      notify.send(`🌙 ${av.displayName}: sin ideas`, 'No encontré ideas nuevas. Añade más cuentas en "Ideas virales".', { priority: 4, tags: 'warning' });
      return { error: 'sin ideas' };
    }

    const chosen = await pickBest(j, av, pool, { ...o, videos }, sugs);
    const ids = [];
    for (const [i, it] of chosen.entries()) {
      const job = store.create({ title: '🌙 ' + it.title, url: it.url, script: it.script, avatar: avId,
        videoType: it.videoType || (it.venta != null ? (it.venta ? 'venta' : 'crecimiento') : i < o.venta ? 'venta' : 'crecimiento'),
        mode: o.mode === 'auto' ? 'auto' : 'revisar', language: 'en' });
      job.autopilot = true;
      job.priority = i;
      job.pickReason = it.porque || '';
      store.save(job);
      ids.push(job.id);
      j.used = [...(j.used || []), it.key].slice(-1000);
      pipeline.drive(job.id);
      await wait(1100);
    }
    j.runs = [{ at: Date.now(), jobs: ids, state: 'running', retried: [] }, ...(j.runs || [])].slice(0, 30);
    store.save(j);
    setW(j, { state: 'working', action: `🎬 ${ids.length} vídeos en marcha` });
    store.log(j, 'autopilot', `🎬 ${ids.length} vídeos en cola`);
    notify.send(`🌙 ${av.displayName}: empiezo ${ids.length} vídeos`, ids.map((id) => '• ' + store.load(id).title.replace('🌙 ', '')).join('\n'), { tags: 'crescent_moon' });
    return { ok: true, jobs: ids };
  } catch (e) {
    setW(j, { state: 'error', action: e.message.slice(0, 300) });
    store.log(j, 'autopilot', '❌ ' + e.message);
    notify.send(`❌ Piloto de ${av.displayName}`, e.message.slice(0, 200), { priority: 4, tags: 'x' });
    return { error: e.message };
  } finally {
    running.delete(avId);
  }
}

// Vigila la tanda: si un vídeo se atasca lo reintenta una vez; al acabar todos, te manda el resumen
function watch(avId) {
  const j = store.load(pid(avId));
  const cur = j && (j.runs || [])[0];
  if (!cur || cur.state !== 'running') return;
  const jobs = cur.jobs.map((id) => store.load(id)).filter(Boolean);
  for (const x of jobs) {
    if (x.status === 'error' && !cur.retried.includes(x.id) && !pipeline.active.has(x.id)) {
      cur.retried.push(x.id);
      store.log(j, 'autopilot', `🔁 "${x.title}" se atascó: lo reintento una vez`);
      pipeline.drive(x.id);
    }
  }
  const settled = (x) => x.status === 'done' || x.status === 'waiting_you' || (x.status === 'error' && cur.retried.includes(x.id) && !pipeline.active.has(x.id));
  if (jobs.every(settled)) {
    cur.state = 'done';
    const ok = jobs.filter((x) => x.status === 'done');
    const you = jobs.filter((x) => x.status === 'waiting_you');
    const bad = jobs.filter((x) => x.status === 'error');
    const mins = Math.round((Date.now() - cur.at) / 60000);
    setW(j, { state: 'done', action: `✅ ${ok.length}/${jobs.length} listos en ${mins} min` });
    notify.send(`🌙 ${(avatars.get(avId) || {}).displayName}: ${ok.length}/${jobs.length} listos`, [
      ...ok.map((x) => `✅ ${x.finalName || ''} ${x.title.replace('🌙 ', '')}`),
      ...you.map((x) => `✋ ${x.title.replace('🌙 ', '')}: te espera`),
      ...bad.map((x) => `❌ ${x.title.replace('🌙 ', '')}: ${(x.error || '').slice(0, 80)}`)].join('\n'), { tags: 'tada' });
  }
  store.save(j);
}

async function pickBest(j, av, pool, o, sugs) {
  const fallback = pool.slice(0, o.videos);
  if (pool.length <= o.videos) return fallback;
  setW(j, { action: `🎯 Eligiendo los ${o.videos} mejores de ${pool.length} candidatas…` });
  const info = Object.fromEntries(sugs.map((s) => [s.url, s]));
  const cands = pool.map((p) => {
    const s = info[p.key];
    return `- key: ${p.key}\n  ${p.title}${p.key.startsWith('p2:') ? ' · PART 2 of one of our viral reels' : ''}${s ? ` · @${s.account}: ${s.views} views (${s.ratio}× its median), ${s.ageHours ?? '?'} h ago, fit ${s.encaje ?? '?'}/10, why: ${s.porque || ''}` : p.from ? ' · ' + p.from : ''}\n  script: ${(p.script || '').slice(0, 300)}`;
  }).join('\n');
  const out = path.join(store.jobDir(j.id), 'pick.json');
  try {
    if (fs.existsSync(out)) fs.unlinkSync(out);
    const { fill } = require('../workers/director');
    const P = fs.readFileSync(path.join(store.ROOT, 'prompts', 'pick.md'), 'utf8');
    const text = await untilLimitOk(j, 'elegir los mejores', () => require('./claude').run({ job: j, worker: 'autopilot', tools: ['Write'], cwd: store.jobDir(j.id),
      prompt: fill(P, { AVATAR_ID: av.id, AVATAR_NAME: av.displayName, ACCOUNT: String((av.accounts || {}).instagram || '').replace(/^@/, ''), N: o.videos, VENTA: Math.min(o.venta, o.videos), CANDIDATES: cands, OUT: out,
        LESSONS: [require('./playbook').read(av.id), require('../workers/results').memory(av.id)].filter(Boolean).join('\n') || '(no data yet)' }) }));
    const res = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : require('./claude').extractJson(text);
    const byKey = Object.fromEntries(pool.map((p) => [p.key, p]));
    const picked = (res.pick || []).map((x) => byKey[x.key] && { ...byKey[x.key], venta: x.venta, porque: x.porque }).filter(Boolean).slice(0, o.videos);
    if (picked.length) { store.log(j, 'autopilot', `🎯 Elegidos: ${picked.map((p, i) => `${i + 1}. ${p.title}`).join(' · ')}`); return picked; }
  } catch (e) {
    store.log(j, 'autopilot', '⚠️ No pude comparar las candidatas, uso el orden por viralidad: ' + e.message.slice(0, 100));
  }
  return fallback;
}

// 📊 Domingo por la mañana: resumen de la semana de cada cuenta al móvil (sin gastar créditos)
function weekly() {
  const now = new Date();
  const s = settings.get();
  if (now.getDay() !== 0 || now.getHours() !== 11 || s.lastWeekly === now.toDateString()) return;
  settings.save({ lastWeekly: now.toDateString() });
  require('./health').updateYtdlp();
  for (const av of avatars.list()) {
    const week = store.list().filter((x) => x.status === 'done' && (x.avatar || 'emily') === av.id && Date.now() - x.createdAt < 7 * 86400000);
    const r = store.load(`_resultados_${av.id}`) || {};
    const top = [...(r.reels || [])].filter((x) => x.postedAt && Date.now() - Date.parse(x.postedAt) < 7 * 86400000).sort((a, b) => (b.views || 0) - (a.views || 0))[0];
    const lesson = ((r.report || {}).lecciones || [])[0];
    const cost = week.reduce((a, x) => a + ((x.cost || {}).flow || 0), 0);
    notify.send(`📊 ${av.displayName}: tu semana`, [
      `🎬 ${week.length} vídeos hechos · ${cost} créditos de Flow`,
      top ? `🏆 Mejor reel: ${top.views.toLocaleString('es-ES')} visitas` : '',
      lesson ? `💡 Lo que más funciona: ${lesson}` : '',
    ].filter(Boolean).join('\n'), { tags: 'bar_chart' });
  }
}

let awake = null;
function keepAwake(on) {
  if (process.platform !== 'win32') return;
  if (on && !awake) {
    const ps = "$s=Add-Type -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);' -Name P -Namespace W -PassThru; while($true){ [void]$s::SetThreadExecutionState(0x80000001); Start-Sleep 50 }";
    awake = spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { windowsHide: true, stdio: 'ignore' });
    awake.on('exit', () => { awake = null; });
  }
  if (!on && awake) { awake.kill(); awake = null; }
}
const anyEnabled = () => avatars.ids().some((id) => opts(id).enabled);

function start() {
  keepAwake(anyEnabled());
  setInterval(() => {
    for (const avId of avatars.ids()) {
      const o = opts(avId);
      const j = pjob(avId);
      if (o.enabled && new Date().getHours() === Number(o.hour) && j.lastDate !== today()) run(avId);
      try { watch(avId); } catch {}
    }
    try { weekly(); } catch {}
    try { require('./publish').remind(); } catch {}
    try { require('./backup').daily(); } catch {}
  }, 60000);
}

function configure(avId, patch) {
  const all = settings.get().autopilot || {};
  const o = { ...opts(avId), ...patch };
  o.videos = o.videos ? Math.max(1, Math.min(6, Number(o.videos))) : null; // vacío = lo que diga la rampa de la cuenta
  o.venta = Math.max(0, Math.min(3, Number(o.venta) || 0));
  o.hour = Math.max(0, Math.min(23, Number(o.hour) || 0));
  o.mode = o.mode === 'auto' ? 'auto' : 'revisar';
  settings.save({ autopilot: { ...all, [avId]: o } });
  keepAwake(anyEnabled());
  return o;
}

module.exports = { PID, pid, pjob, run, start, watch, opts, configure, isRunning: (avId) => (avId ? running.has(avId) : running.size > 0) };
