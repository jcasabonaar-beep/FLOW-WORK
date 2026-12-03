// 👤 AVATARES: cada uno es una carpeta avatars/<id>/ con su kit.json (cara, ropa, sets, voz, cuentas, Chrome…)
// Todo lo que cambia de un avatar a otro sale de aquí: el resto de la app es igual para todos.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const DIR = path.join(store.ROOT, 'avatars');
const cache = new Map();

function ids() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((d) => fs.existsSync(path.join(DIR, d, 'kit.json'))).sort();
}

function load(id) {
  const f = path.join(DIR, id, 'kit.json');
  if (!fs.existsSync(f)) return null;
  const st = fs.statSync(f).mtimeMs;
  const c = cache.get(id);
  if (c && c.st === st) return c.kit;
  const kit = JSON.parse(fs.readFileSync(f, 'utf8'));
  kit.id = kit.id || id;
  cache.set(id, { st, kit });
  return kit;
}

function list() { return ids().map(load).filter(Boolean); }

// El avatar de un video (o el primero si el video es antiguo)
function get(idOrJob) {
  const id = typeof idOrJob === 'string' ? idOrJob : idOrJob && idOrJob.avatar;
  return (id && load(id)) || list()[0] || null;
}

function save(id, kit) {
  const clean = String(id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!clean) throw new Error('El avatar necesita un id (solo letras y números)');
  fs.mkdirSync(path.join(DIR, clean, 'sets'), { recursive: true });
  const f = path.join(DIR, clean, 'kit.json');
  fs.writeFileSync(f + '.tmp', JSON.stringify({ ...kit, id: clean }, null, 2));
  fs.renameSync(f + '.tmp', f);
  cache.delete(clean);
  return load(clean);
}

const abs = (av, rel) => (rel ? path.join(DIR, av.id, rel) : null);
const exists = (p) => p && fs.existsSync(p);

// Fotos del avatar que se suben a Flow: ficha (cara y ropa) y set (cocina)
function sheet(av) {
  for (const f of ['sheet.jpg', 'sheet.png']) if (exists(abs(av, f))) return abs(av, f);
  return null;
}
function setFor(av, setId) {
  const sets = av.sets || [];
  return sets.find((s) => s.id === setId) || sets[0] || null;
}
function setImage(av, setId) {
  const s = setFor(av, setId);
  return s && exists(abs(av, s.image)) ? abs(av, s.image) : null;
}
// Imagen maestra guardada de un video anterior (set fijo): se reutiliza salvo que la referencia pida otro sitio
function masterImage(av, setId) {
  const masters = (av.sets || []).filter((s) => s.master && exists(abs(av, s.image)));
  const m = masters.find((s) => s.of === setId || s.id === setId) || masters[0];
  return m ? abs(av, m.image) : null;
}

// Guarda la primera imagen maestra buena de un video como set fijo del avatar (set_<avatar>_N)
function addMaster(av, file, text) {
  const sets = av.sets || [];
  const n = sets.filter((s) => s.master).length + 1;
  const id = `set_${av.id}_${n}`;
  const rel = `sets/${id}${path.extname(file) || '.png'}`;
  fs.mkdirSync(path.join(DIR, av.id, 'sets'), { recursive: true });
  fs.copyFileSync(file, abs(av, rel));
  save(av.id, { ...av, sets: [...sets, { id, image: rel, master: true, of: (sets.find((s) => !s.master) || {}).id || null, text: text || 'master image of a finished video', flowName: `${id}.png` }] });
  return id;
}

// Chrome de cada avatar: su propio perfil y su propio puerto
function chromePort(av) { return Number(av.chromePort) || 9222 + 1 + Math.max(0, ids().indexOf(av.id)); }
function chromeProfile(av) { return path.join(store.ROOT, `chrome-profile-${av.id}`); }
function downloads(av) { return path.join(store.ROOT, 'downloads', av.id); }

// Configuración del navegador (Playwright) que usa Claude para manejar el Chrome de este avatar
function mcpConfig(av) {
  const f = path.join(store.ROOT, 'tools', `mcp-${av.id}.json`);
  const body = { mcpServers: { playwright: { command: 'node', args: ['node_modules/@playwright/mcp/cli.js', '--cdp-endpoint', `http://127.0.0.1:${chromePort(av)}`, '--output-dir', `tools/pw-output/${av.id}`, '--allow-unrestricted-file-access', '--timeout-action', '20000', '--snapshot-mode', 'none'] } } };
  const txt = JSON.stringify(body, null, 2);
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== txt) fs.writeFileSync(f, txt);
  return f;
}

// Zona horaria del estado del rótulo (para poner una hora creíble de EE. UU.)
const TZ = { TEXAS: 'America/Chicago', GEORGIA: 'America/New_York', FLORIDA: 'America/New_York', OHIO: 'America/New_York', CALIFORNIA: 'America/Los_Angeles', ARIZONA: 'America/Phoenix', COLORADO: 'America/Denver', TENNESSEE: 'America/Chicago', 'NORTH CAROLINA': 'America/New_York', 'SOUTH CAROLINA': 'America/New_York', ALABAMA: 'America/Chicago', OKLAHOMA: 'America/Chicago', MICHIGAN: 'America/Detroit', 'NEW YORK': 'America/New_York' };
function timezone(av) { return (av.location && (av.location.tz || TZ[String(av.location.state || '').toUpperCase()])) || 'America/New_York'; }

// "AUSTIN, TEXAS\nDECEMBER 3 — 11:40 AM": hora de allí, redondeada, dentro del día (8:00-20:00)
function locationLine(av, when = new Date()) {
  const loc = av.location || {};
  if (!loc.city) return '';
  const tz = timezone(av);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(when).map((p) => [p.type, p.value]));
  let h = Number(parts.hour) + (parts.dayPeriod === 'PM' && parts.hour !== '12' ? 12 : 0) - (parts.dayPeriod === 'AM' && parts.hour === '12' ? 12 : 0);
  if (h < 8 || h > 20) h = 8 + (Number(parts.minute) % 10); // la luz de los videos es de día
  const m = Math.round(Number(parts.minute) / 5) * 5 % 60;
  const hh = h % 12 || 12;
  return `${String(loc.city).toUpperCase()}, ${String(loc.state || '').toUpperCase()}\n${String(parts.month).toUpperCase()} ${parts.day} — ${hh}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

// Días desde que la cuenta empezó a publicar (para el ritmo 2 → 3 → 4-5 vídeos al día)
function accountDay(av, now = Date.now()) {
  const s = av.startDate ? Date.parse(av.startDate) : null;
  return s ? Math.max(1, Math.floor((now - s) / 86400000) + 1) : 1;
}

module.exports = { DIR, ids, list, load, get, save, sheet, setFor, setImage, masterImage, addMaster, chromePort, chromeProfile, downloads, mcpConfig, locationLine, timezone, accountDay, abs };
