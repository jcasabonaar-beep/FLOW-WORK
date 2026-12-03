// Ajustes que cambias desde el panel (clave de ElevenLabs, límites, carpetas, avisos). No se pisan al actualizar.
// La clave de ElevenLabs vive SOLO aquí (memory/settings.json, en tu PC). Nunca se escribe en el chat ni en el repo.
const fs = require('fs');
const path = require('path');
const store = require('./store');

const FILE = path.join(store.ROOT, 'memory', 'settings.json');
const DEFAULTS = { maxConcurrentVideos: 2, dailyFlowCredits: 5000, useIsolator: false, mode: 'revisar' };

function get() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { return { ...DEFAULTS }; }
}
function save(patch) {
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
  const s = { ...cur, ...patch };
  for (const k of Object.keys(s)) if (s[k] === undefined) delete s[k];
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(s, null, 2));
  return { ...DEFAULTS, ...s };
}
// Para enseñar en el panel sin exponer la clave
function masked() {
  const s = get();
  const k = s.elevenKey || '';
  return { ...s, elevenKey: undefined, elevenKeySet: !!k, elevenKeyHint: k ? `…${k.slice(-4)}` : '' };
}

module.exports = { get, save, masked };
