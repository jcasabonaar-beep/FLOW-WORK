// Estado de los trabajos: un job.json por video dentro de jobs/<id>/
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const ROOT = path.join(__dirname, '..');
const JOBS = path.join(ROOT, 'jobs');
const WORKERS = ['capture', 'director', 'frames', 'clips', 'editor', 'voice', 'review'];

const bus = new EventEmitter();
bus.setMaxListeners(100);
const cache = new Map();

function jobDir(id) { return path.join(JOBS, id); }

function newId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function blankWorker() {
  return { state: 'idle', action: '', log: [], paused: false, startedAt: null, endedAt: null };
}

function create({ title, url, script, setting, ctaWord, language, videoType, mode, avatar }) {
  const id = newId();
  fs.mkdirSync(path.join(jobDir(id), 'ref'), { recursive: true });
  for (const d of ['frames', 'clips', 'edit', 'logs']) fs.mkdirSync(path.join(jobDir(id), d), { recursive: true });
  const job = {
    id, avatar: avatar || null, title: title || 'Video ' + id, url: url || '', script: String(script || '').replace(/\[[^\]]*\]/g, '').trim(), setting: setting || null,
    ctaWord: ctaWord || 'YES', videoType: videoType === 'venta' ? 'venta' : 'crecimiento', auto: mode === 'auto', language: 'en', createdAt: Date.now(),
    stage: 'capture', // capture → director → frames → review_frames → clips → editor → voice → review → review_final → done
    status: 'running', // running | paused | waiting_you | done | error
    workers: Object.fromEntries(WORKERS.map((w) => [w, blankWorker()])),
    plan: null, clips: [], notes: [], output: null, error: null, timings: {}, cost: { flow: 0, eleven: 0, flowItems: [] }, review: null,
  };
  save(job);
  return job;
}

function load(id) {
  if (cache.has(id)) return cache.get(id);
  const f = path.join(jobDir(id), 'job.json');
  if (!fs.existsSync(f)) return null;
  const job = JSON.parse(fs.readFileSync(f, 'utf8'));
  // Videos de antes de añadir oficinas nuevas (voz, revisión): se les crean vacías
  if (job.workers && !id.startsWith('_')) for (const w of WORKERS) if (!job.workers[w]) job.workers[w] = blankWorker();
  if (!id.startsWith('_') && !job.cost) job.cost = { flow: 0, eleven: 0, flowItems: [] };
  cache.set(id, job);
  return job;
}

function save(job) {
  cache.set(job.id, job);
  const f = path.join(jobDir(job.id), 'job.json');
  fs.writeFileSync(f + '.tmp', JSON.stringify(job, null, 2));
  fs.renameSync(f + '.tmp', f);
  bus.emit('job', job.id);
}

function list() {
  if (!fs.existsSync(JOBS)) return [];
  return fs.readdirSync(JOBS).filter((d) => fs.existsSync(path.join(JOBS, d, 'job.json')))
    .map(load).filter((j) => j && !j.hidden).sort((a, b) => b.createdAt - a.createdAt);
}

// Escribe una línea en la "oficina" de un trabajador
function log(job, worker, msg) {
  const w = job.workers[worker];
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  w.log.push(line);
  if (w.log.length > 400) w.log.splice(0, w.log.length - 400);
  fs.appendFileSync(path.join(jobDir(job.id), 'logs', worker + '.log'), line + '\n');
  save(job);
}

function setWorker(job, worker, patch) {
  Object.assign(job.workers[worker], patch);
  save(job);
}

function remove(id) {
  cache.delete(id);
  fs.rmSync(jobDir(id), { recursive: true, force: true });
}

module.exports = { ROOT, JOBS, WORKERS, bus, jobDir, create, load, save, list, log, setWorker, remove };
