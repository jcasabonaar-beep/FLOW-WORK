// 🔒 Candados
// - Un candado por avatar (su Chrome): los trabajadores que usan el Chrome de ese avatar (Flow, Instagram) van de uno en uno.
//   Dos avatares distintos trabajan a la vez; dos vídeos del mismo avatar van en cola.
// - Un límite global de vídeos a la vez (config.maxConcurrentVideos, se cambia en ⚙️ Ajustes): los créditos de Flow
//   y el límite de Claude son compartidos.
const locks = new Map(); // key -> { busy, queue: [] }

function slot(key) {
  if (!locks.has(key)) locks.set(key, { busy: false, queue: [] });
  return locks.get(key);
}

function acquire(key = 'default') {
  const s = slot(key);
  if (!s.busy) { s.busy = true; return Promise.resolve(); }
  return new Promise((resolve) => s.queue.push(resolve));
}
function release(key = 'default') {
  const s = slot(key);
  const next = s.queue.shift();
  if (next) next(); else s.busy = false;
}
const isBusy = (key = 'default') => slot(key).busy;
const waiting = (key = 'default') => slot(key).queue.length;
const anyBusy = () => [...locks.values()].some((s) => s.busy);

// --- Límite global de vídeos a la vez ---
let running = 0;
const waiters = [];
function maxVideos() {
  try { return Math.max(1, Math.min(6, Number(require('./settings').get().maxConcurrentVideos) || require('../config.json').maxConcurrentVideos || 2)); } catch { return 2; }
}
function enterVideo() {
  if (running < maxVideos()) { running++; return Promise.resolve(); }
  return new Promise((resolve) => waiters.push(resolve));
}
function leaveVideo() {
  running = Math.max(0, running - 1);
  while (waiters.length && running < maxVideos()) { running++; waiters.shift()(); }
}
const videos = () => ({ running, waiting: waiters.length, max: maxVideos() });

module.exports = { acquire, release, isBusy, waiting, anyBusy, enterVideo, leaveVideo, videos };
