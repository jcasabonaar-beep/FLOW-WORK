// 🔎 INVESTIGADOR: busca en las cuentas que vigilas los reels que han dado un salto de visitas
const fs = require('fs');
const path = require('path');
const store = require('../lib/store');
const claude = require('../lib/claude');
const lock = require('../lib/lock');
const { exec, ffmpeg } = require('../lib/ff');
const { fill } = require('./director');
const config = require('../config.json');

const avatars = require('../lib/avatars');
// Un Investigador POR AVATAR: vigila las cuentas de su nicho (kit.researchAccounts) con el Chrome de ese avatar
const rid = (avId) => `_investigador_${avId}`;
const R = config.research || {};
const P = (f) => fs.readFileSync(path.join(store.ROOT, 'prompts', f), 'utf8');
const dir = (avId) => store.jobDir(rid(avId));
const running = new Set();
// "Devin's Daily Wisdom (FB, vende Salvora)" → "Devin's Daily Wisdom (FB)"; "@susan.healthy" → "susan.healthy"
const cleanAcc = (a) => String(a).replace(/^@/, '').replace(/\(FB[^)]*\)/i, '(FB)').trim();

function rjob(avId) {
  const av = avatars.get(avId) || {};
  const defaults = (av.researchAccounts || []).map(cleanAcc);
  let j = store.load(rid(avId));
  if (!j) {
    for (const d of ['logs', 'vids']) fs.mkdirSync(path.join(dir(avId), d), { recursive: true });
    j = { id: rid(avId), avatar: avId, title: `Investigador · ${av.displayName || avId}`, createdAt: Date.now(), hidden: true, accounts: [...defaults], suggestions: [], lastRun: null,
      workers: { research: { state: 'idle', action: '', log: [], paused: false } } };
    store.save(j);
  }
  // Cuentas nuevas del kit: se añaden una vez (si luego las quitas, no vuelven)
  const known = new Set(j.defaultsSeen || j.accounts);
  const add = defaults.filter((a) => !known.has(a) && !j.accounts.includes(a));
  if (add.length || !j.defaultsSeen) { j.accounts = [...add, ...j.accounts]; j.defaultsSeen = [...new Set([...(j.defaultsSeen || j.accounts), ...defaults])]; store.save(j); }
  return j;
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// "Viral" = salto claro respecto a lo normal de esa cuenta (no un número fijo)
function findViral(data) {
  const now = Date.now();
  const out = [];
  for (const acc of data.accounts || []) {
    const views = (acc.reels || []).map((r) => r.views).filter((v) => v > 0);
    const med = median(views);
    for (const r of acc.reels || []) {
      if (!r.views || !med) continue;
      const ratio = r.views / med;
      const strong = ratio >= (R.minRatio || 3) && r.views >= (R.minViews || 50000);
      const soft = ratio >= 1.6 && r.views >= 30000;
      if (!strong && !soft) continue;
      const age = r.postedAt ? (now - Date.parse(r.postedAt)) / 3600000 : null;
      out.push({ soft: !strong, ...r, account: acc.account, followers: acc.followers || null, median: med, ratio: Math.round(ratio * 10) / 10, ageHours: age != null ? Math.round(age) : null });
    }
  }
  // Solo lo que está pegando AHORA: primero lo de las últimas 72 h, como mucho 5 días; sin fecha, fuera
  const H = R.recentHours || 72, MAX = (R.maxAgeDays || 5) * 24;
  const recent = out.filter((r) => r.ageHours != null && r.ageHours <= H);
  const older = out.filter((r) => r.ageHours != null && r.ageHours > H && r.ageHours <= MAX);
  const by = (a, b) => b.ratio - a.ratio;
  const pick = [...recent.filter((r) => !r.soft).sort(by), ...older.filter((r) => !r.soft).sort(by).map((r) => ({ ...r, older: true }))];
  // Si los virales claros no llegan a 8, se completa con los que están tirando fuerte en las últimas 72 h
  if (pick.length < 8) pick.push(...recent.filter((r) => r.soft).sort(by).slice(0, 8 - pick.length));
  return pick.slice(0, R.maxIdeas || 8);
}

async function prepare(j, item) {
  const avId = j.avatar;
  const code = (item.url.match(/\/(reel|p)\/([^/?]+)/) || [])[2] || String(Date.now());
  const vid = path.join(dir(avId), 'vids', code + '.mp4');
  const thumb = path.join(dir(avId), 'vids', code + '.jpg');
  const tono = path.join(dir(avId), 'vids', code + '.txt');
  try {
    if (!fs.existsSync(vid)) {
      try { await exec('yt-dlp', ['-f', 'mp4/bv*+ba/b', '--merge-output-format', 'mp4', '-o', vid, item.url]); } catch (e) {
        // Instagram a veces pide sesión: se reintenta con la del Chrome de este avatar
        await exec('yt-dlp', ['--cookies-from-browser', `chrome:${avatars.chromeProfile(avatars.get(avId))}`, '-f', 'mp4/bv*+ba/b', '--merge-output-format', 'mp4', '-o', vid, item.url]);
      }
    }
    await ffmpeg(['-ss', '1', '-i', vid, '-frames:v', '1', '-vf', 'scale=360:-2', thumb]);
    await exec('python', [path.join(store.ROOT, 'tools', 'analyze_ref.py'), vid, tono]);
    item.transcript = fs.readFileSync(tono, 'utf8');
  } catch (e) {
    store.log(j, 'research', `⚠️ No pude descargar o transcribir ${item.url}: ${e.message.split('\n').pop().slice(0, 100)}`);
  }
  item.thumb = fs.existsSync(thumb) ? `vids/${code}.jpg` : null;
  return item;
}

// Devuelve { ok } o { error } (el piloto automático lo usa para saber si esperar al límite de Claude)
async function run(avId) {
  avId = avId || avatars.ids()[0];
  if (running.has(avId)) return { error: 'El investigador de este avatar ya está trabajando' };
  running.add(avId);
  const LK = `chrome:${avId}`;
  const j = rjob(avId);
  const setW = (patch) => store.setWorker(j, 'research', patch);
  try {
    if (!j.accounts.length) throw new Error('Añade primero las cuentas que quieres vigilar');
    setW({ state: 'working', action: 'Esperando a que el Chrome quede libre…' });
    await lock.acquire(LK);
    await require('../lib/chrome').ensure(j, 'research', avId);
    const out = path.join(dir(avId), 'raw.json');
    try {
      if (fs.existsSync(out)) fs.unlinkSync(out);
      setW({ action: `Revisando ${j.accounts.length} cuentas en Instagram…` });
      store.log(j, 'research', `🔎 Reviso ${j.accounts.join(', ')}`);
      const prompt = fill(P('research.md'), { AVATAR_ID: avId, HANDLE: String(((avatars.get(avId) || {}).accounts || {}).instagram || ''), ACCOUNTS: j.accounts.map((a) => '- ' + a).join('\n'), OUT: out, PER_ACCOUNT: R.perAccount || 18, MIN_RATIO: 2 });
      await claude.run({ job: j, worker: 'research', prompt, browser: true, avatar: avId, cwd: store.ROOT, tools: ['Read', 'Write'] });
    } finally {
      lock.release(LK);
    }
    const data = JSON.parse(fs.readFileSync(out, 'utf8'));
    // Cuentas que recomienda Instagram en el mismo nicho (para añadirlas con un clic en Ajustes)
    const have = new Set(j.accounts.map((a) => a.toLowerCase()));
    if (Array.isArray(data.suggested)) j.suggestedAccounts = data.suggested.filter((a) => a && a.account && !have.has(String(a.account).toLowerCase().replace(/^@/, ''))).slice(0, 8);
    if (data.blocked) throw new Error('Instagram pide algo: ' + data.blocked + ' — resuélvelo en el Chrome de ${(avatars.get(avId) || {}).displayName || avId} y vuelve a pulsar Sugerir');
    const seen = new Set(j.seen || []);
    const viral = findViral(data).filter((v) => !seen.has(v.url));
    j.seen = [...seen, ...viral.map((v) => v.url)].slice(-500);
    store.log(j, 'research', `📈 ${viral.length} reels nuevos con un salto claro de visitas (los que ya te sugerí no se repiten)`);
    const usedUrls = new Set(store.list().filter((x) => (x.avatar || 'emily') === avId).map((x) => x.url).filter(Boolean));
    const keep = (j.suggestions || []).filter((s) => s.postedAt && Date.now() - Date.parse(s.postedAt) < (R.maxAgeDays || 5) * 86400000 && !usedUrls.has(s.url));
    if (!viral.length) {
      j.suggestions = keep; j.lastRun = Date.now(); store.save(j);
      setW({ state: 'done', action: keep.length ? `Nada nuevo; sigues teniendo ${keep.length} ideas recientes` : 'No hay ningún reel viral nuevo en esas cuentas desde la última búsqueda' });
      return { ok: true, count: keep.length };
    }

    for (const [i, item] of viral.entries()) {
      setW({ action: `Descargando y transcribiendo ${i + 1}/${viral.length}…` });
      await prepare(j, item);
    }
    setW({ action: 'Analizando por qué funcionan y traduciendo los guiones…' });
    const ideasFile = path.join(dir(avId), 'ideas.json');
    const items = viral.map((v) => `### ${v.url}\n@${v.account} · ${v.views} vistas · ${v.ratio}× su media (${v.median}) · ${v.ageHours != null ? `hace ${v.ageHours} h` : 'fecha desconocida'}\nCaption: ${v.caption || '-'}\nTranscript:\n${v.transcript || '(no transcript: work from the caption)'}`).join('\n\n');
    const text = await claude.run({ job: j, worker: 'research', prompt: fill(P('research_ideas.md'), { AVATAR_ID: avId, ITEMS: items, OUT: ideasFile, AVATAR_NAME: (avatars.get(avId) || {}).displayName || avId, AVATAR_DESC: (avatars.get(avId) || {}).description || '' }), tools: ['Write'], cwd: dir(avId) });
    const ideas = fs.existsSync(ideasFile) ? JSON.parse(fs.readFileSync(ideasFile, 'utf8')) : claude.extractJson(text);
    const clean = (t) => String(t || '').replace(/\[[^\]]*\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
    const fresh = viral.map((v) => { const it = { ...v, avatar: avId, ...(ideas[v.url] || {}) }; it.guion = clean(it.guion); return it; });
    j.suggestions = [...fresh, ...keep.filter((k) => !fresh.some((f) => f.url === k.url))];
    // Siempre al menos 4 para elegir: si faltan, variaciones de la mejor (mismo formato, otro remedio)
    const good = j.suggestions.filter((s) => s.guion && (s.encaje == null || s.encaje >= 6));
    if (good.length < 4 && good[0] && !good[0].analysis) {
      setW({ action: 'Pocas ideas fuertes: saco variaciones de la mejor…' });
      try {
        const b = good[0];
        b.analysis = await require('./assistant').analyze(j, 'research', { title: b.tema, url: b.url, stats: `${b.views} vistas, ${b.ratio}× la media de @${b.account}`, text: `${b.caption || ''}\n${b.transcript || b.guion || ''}` });
        store.log(j, 'research', `🧠 Añadidas ${(b.analysis.variaciones || []).length} variaciones de "${b.tema}" (ábrelas en su tarjeta)`);
      } catch (e) { store.log(j, 'research', '⚠️ No pude sacar variaciones: ' + e.message.slice(0, 80)); }
    }
    j.lastRun = Date.now();
    store.save(j);
    try { require('../lib/playbook').compute(avId); } catch {}
    setW({ state: 'done', action: `✅ ${j.suggestions.length} ideas listas` });
    store.log(j, 'research', `✅ ${j.suggestions.length} ideas listas`);
    return { ok: true, count: j.suggestions.length };
  } catch (e) {
    store.log(j, 'research', '❌ ' + e.message);
    setW({ state: 'error', action: e.message.slice(0, 300) });
    return { error: e.message };
  } finally {
    running.delete(avId);
  }
}

module.exports = { rid, rjob, run, findViral, isRunning: (avId) => (avId ? running.has(avId) : running.size > 0) };
