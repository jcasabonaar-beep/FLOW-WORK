// Jefe de oficina: mueve cada video por las etapas y respeta pausas, paradas, candados por avatar y el límite de vídeos a la vez
const fs = require('fs');
const path = require('path');
const store = require('./store');
const capture = require('../workers/capture');
const director = require('../workers/director');
const flow = require('../workers/flow');
// Editor, voz y revisión se cargan de nuevo en cada paso: los arreglos en esos archivos
// se aplican sin tener que cerrar y abrir la app
const fresh = (p) => { try { delete require.cache[require.resolve(p)]; } catch {} return require(p); };
const avatars = require('./avatars');
const lock = require('./lock');
const notify = require('./notify');
const output = require('./output');
const { isLimit, EVERY } = require('./limit');

const STAGES = ['capture', 'director', 'frames', 'review_frames', 'clips', 'editor', 'voice', 'review', 'review_final', 'done'];
const STAGE_WORKER = { capture: 'capture', director: 'director', frames: 'frames', clips: 'clips', editor: 'editor', voice: 'voice', review: 'review' };
const active = new Set();
// Flow de uno en uno (por defecto): solo un avatar trabaja en Google Flow a la vez; el otro espera su turno.
// Lo demás (guion, montaje, voz, revisión) sigue en paralelo. Se cambia en ⚙️ Ajustes → "Flow de uno en uno".
const flowOneAtATime = () => require('./settings').get().flowOneAtATime !== false;
const chromeKey = (job) => (flowOneAtATime() ? 'flow:global' : 'chrome:' + ((avatars.get(job) || {}).id || 'default'));

// Guarda el video terminado en Vídeos terminados/<Avatar>/Vídeos/N-D-M-YYYY.mp4 (+ portada y texto) y en Drive
function finalize(job) {
  const r = output.save(job);
  job.stage = 'done';
  job.status = 'done';
  job.finalFile = r.file;
  job.finalName = r.name;
  job.finalAbs = r.abs;
  try {
    const drive = require('./drive');
    const base = drive.upload(job);
    if (base) { job.driveName = base; store.log(job, 'review', `☁️ Copiado a tu Google Drive: ${base}`); }
  } catch (e) {
    store.log(job, 'review', '⚠️ No pude copiarlo a Drive: ' + e.message);
  }
  store.log(job, 'review', `💾 Guardado como ${r.name} en ${r.dir}`);
  store.save(job);
  const av = avatars.get(job);
  notify.send(`✅ Video listo (${av ? av.displayName : ''}): ${job.title}`, `Guardado como ${r.name}`, { tags: 'white_check_mark' });
}

// Modo "todo directo": si algún frame no salió, usa el más cercano para no parar (los clips que no salen se quitan)
function fillGaps(job, key) {
  const file = key === 'frame' ? 'frame' : 'clip';
  const st = key === 'frame' ? 'frameStatus' : 'clipStatus';
  let changed = false;
  for (const c of job.clips) {
    if (c[st] !== 'manual') continue;
    if (key === 'clip') { c.skip = true; c[st] = 'done'; changed = true; store.log(job, 'clips', `🌙 Clip ${c.n} no salió: lo quito del montaje para no pararme`); continue; }
    const near = [...job.clips].sort((a, b) => Math.abs(a.n - c.n) - Math.abs(b.n - c.n)).find((x) => x[file] && x.n !== c.n);
    if (!near) continue;
    const dest = `frames/frame_${String(c.n).padStart(2, '0')}.png`;
    fs.copyFileSync(path.join(store.jobDir(job.id), near[file]), path.join(store.jobDir(job.id), dest));
    Object.assign(c, { frame: dest, [st]: 'done', frameNote: `🌙 No salió: uso el frame del clip ${near.n}`, v: Date.now() });
    store.log(job, 'frames', `🌙 Frame ${c.n} no salió: uso el del clip ${near.n} para no pararme`);
    changed = true;
  }
  if (changed) store.save(job);
  return changed;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function gate(job, worker) {
  while (job.paused || job.workers[worker].paused) {
    if (job.workers[worker].state !== 'paused') store.setWorker(job, worker, { state: 'paused' });
    await wait(1000);
  }
}

// Créditos de Flow gastados hoy (todos los avatares: la cuenta de Flow es la misma)
function flowToday() {
  const today = new Date().toDateString();
  let sum = 0;
  for (const j of store.list()) for (const it of (j.cost && j.cost.flowItems) || []) if (new Date(it.at).toDateString() === today) sum += it.credits || 0;
  return sum;
}

async function step(job) {
  const stage = job.stage;
  const worker = STAGE_WORKER[stage];
  if (!worker) return 'stop';
  await gate(job, worker);
  const usesChrome = worker === 'frames' || worker === 'clips';
  if (usesChrome) {
    // Límite diario de Flow (5.000 créditos): antes de animar, se comprueba que queda para este vídeo
    if (worker === 'clips') {
      const limit = Number(require('./settings').get().dailyFlowCredits) || require('../config.json').dailyFlowCredits || 5000;
      const need = flow.estimateClipCredits(job);
      const used = flowToday();
      if (used + need > limit) {
        store.setWorker(job, worker, { state: 'waiting_you', action: `⛔ Hoy ya van ${used} créditos de Flow y este vídeo necesita unos ${need}: me paso del límite diario (${limit}). Pulsa Continuar mañana (o sube el límite en ⚙️ Ajustes si es seguro).` });
        job.status = 'waiting_you';
        store.save(job);
        notify.send('⛔ Límite diario de Flow', `${job.title}: hoy ya van ${used} créditos. Lo dejo para mañana.`, { tags: 'warning' });
        return 'stop';
      }
    }
    const key = chromeKey(job);
    if (lock.isBusy(key)) store.setWorker(job, worker, { state: 'idle', action: flowOneAtATime() ? '⏳ En cola: otro vídeo está usando Google Flow (de uno en uno)' : '⏳ En cola: el Chrome de este avatar está ocupado con otro vídeo' });
    await lock.acquire(key);
    job._flowKey = key;
  }
  store.setWorker(job, worker, { state: 'working', startedAt: Date.now(), action: 'Empezando…' });
  const t0 = Date.now();
  let r = 'ok';
  try {
    if (stage === 'capture') r = await capture.run(job);
    if (stage === 'director') { await director.run(job); await capture.extractRefs(job); if (require('../config.json').layoutPass) await director.layout(job); }
    if (stage === 'frames') r = await flow.runFrames(job);
    if (stage === 'clips') r = await flow.runClips(job);
    if (stage === 'editor') await fresh('../workers/editor').run(job);
    if (stage === 'voice') r = await fresh('../workers/voice').run(job);
    if (stage === 'review') r = await fresh('../workers/review').run(job);
  } finally {
    if (usesChrome) {
      lock.release(job._flowKey || chromeKey(job)); delete job._flowKey;
      // Al terminar con Flow se cierra el Chrome de ese avatar (si nadie más lo usa): solo queda abierto el que trabaja
      const av = avatars.get(job);
      if (av && require('./settings').get().closeChromeAfterFlow !== false && !lock.isBusy('chrome:' + av.id)) {
        setTimeout(async () => {
          // Nadie de este avatar (ni este mismo vídeo, que puede haber pasado ya a los clips) está usando Flow
          const busy = [...active].some((id) => { const j = store.load(id); return j && (j.avatar || 'emily') === av.id && ['frames', 'clips'].includes(j.stage); });
          if (!busy && !lock.isBusy('chrome:' + av.id)) await require('./chrome').close(av);
        }, 3000);
      }
    }
  }
  job.timings[stage] = (job.timings[stage] || 0) + (Date.now() - t0);
  // Solo si el robot SÍ podía hacer esa fase y falló: si la fase está en modo "a mano" (lo hace Claude o tú en Flow), se espera
  if (r === 'wait' && job.auto && (stage === 'frames' || stage === 'clips') && require('../workers/flow').robotAllowed(stage) && fillGaps(job, stage === 'frames' ? 'frame' : 'clip')) r = 'ok';
  if (r === 'wait') { job.status = 'waiting_you'; store.save(job); notify.send(`✋ Te necesito: ${job.title}`, 'Algo no salió solo y necesita que lo mires en Salvora Studio', { tags: 'raised_hand' }); return 'stop'; }
  store.setWorker(job, worker, { state: 'done', action: r === 'warn' ? job.workers[worker].action : '', endedAt: Date.now() });
  job.stage = STAGES[STAGES.indexOf(stage) + 1];
  // Modo "todo directo": se salta las paradas y guarda el video al terminar (si la revisión automática lo da por bueno)
  if ((job.auto || job.skipReviewOnce) && job.stage === 'review_frames') { job.stage = 'clips'; job.skipReviewOnce = false; store.log(job, 'frames', job.auto ? '🌙 Modo directo: sigo sin esperar tu revisión' : '💬 Cambios del chat: sigo sin pararme'); }
  if (job.auto && job.stage === 'review_final') {
    if (job.review && job.review.ok === false) {
      job.status = 'waiting_you';
      job.error = null;
      store.setWorker(job, 'review', { state: 'waiting_you', action: '✋ La revisión automática encontró fallos: ' + job.review.items.filter((x) => x.ok === false).map((x) => x.label).join(' · ') });
      notify.send(`✋ Te espera: ${job.title}`, 'La revisión automática no lo dio por bueno. Míralo antes de publicar.', { tags: 'raised_hand' });
      store.save(job);
      return 'stop';
    }
    finalize(job);
    return 'stop';
  }
  if (job.stage === 'review_frames' || job.stage === 'review_final') {
    job.status = 'waiting_you';
    notify.send(`✋ Te espera: ${job.title}`, job.stage === 'review_frames' ? 'El guion y las imágenes están listos para que los revises' : 'El video está montado: dale el OK final', { tags: 'raised_hand' });
  }
  store.save(job);
  return job.status === 'waiting_you' ? 'stop' : 'next';
}

async function drive(id) {
  if (active.has(id)) return;
  active.add(id);
  const job = store.load(id);
  let slot = false;
  try {
    // Límite de vídeos a la vez (créditos de Flow y límite de Claude compartidos)
    if (lock.videos().running >= lock.videos().max) { job.status = 'running'; store.setWorker(job, 'capture', { action: job.stage === 'capture' ? `⏳ En cola: ya hay ${lock.videos().max} vídeos trabajando a la vez` : job.workers.capture.action }); }
    await lock.enterVideo();
    slot = true;
    job.status = 'running';
    job.error = null;
    store.save(job);
    let tries = 0;
    for (;;) {
      try {
        if ((await step(job)) !== 'next') break;
        tries = 0;
      } catch (e) {
        const w = STAGE_WORKER[job.stage];
        // Límite de uso de Claude: espera y sigue solo cuando se renueve
        if (isLimit(e.message)) {
          job.status = 'waiting_limit';
          notify.send('💤 Sin límite de Claude', 'Se acabó el límite de uso. Sigo solo en cuanto se renueve.', { key: 'limit', every: 180, tags: 'zzz' });
          job.error = 'Se acabó el límite de uso de Claude. Sigo solo cuando se renueve (lo intento cada 10 min).';
          if (w) store.setWorker(job, w, { state: 'paused', action: '⏳ Esperando a que se renueve el límite de Claude' });
          store.save(job);
          await wait(EVERY);
          job.status = 'running';
          job.error = null;
          store.save(job);
          continue;
        }
        if (e.message === 'Detenido por ti' || tries >= 2) throw e;
        tries++;
        if (w) store.log(job, w, `⚠️ ${e.message.slice(0, 200)} — reintento ${tries}/2 en 20 s`);
        await wait(20000);
      }
    }
  } catch (e) {
    const w = STAGE_WORKER[job.stage];
    if (e.message === 'Detenido por ti') {
      job.status = 'paused';
      job.error = null;
      if (w) store.setWorker(job, w, { state: 'paused', action: '⏸ Parado por ti. Pulsa Reanudar para seguir.' });
      store.save(job);
      return;
    }
    job.status = 'error';
    job.error = e.message;
    notify.send(`❌ Se atascó: ${job.title}`, e.message.slice(0, 200), { priority: 4, tags: 'x' });
    if (w) store.setWorker(job, w, { state: 'error', action: e.message.slice(0, 300) });
    if (w) store.log(job, w, '❌ ' + e.message);
    store.save(job);
  } finally {
    if (slot) lock.leaveVideo();
    active.delete(id);
  }
}

function resumeAll() {
  for (const j of store.list()) {
    if (!['running', 'waiting_limit'].includes(j.status)) continue;
    // Los de "Todo directo" (y el piloto automático) siguen solos al volver a abrir la app
    if (j.auto) { setTimeout(() => drive(j.id), 5000); continue; }
    const full = store.load(j.id);
    full.status = 'stopped'; full.error = 'Se cerró el programa a mitad de trabajo: pulsa Continuar'; store.save(full);
  }
}

module.exports = { drive, STAGES, active, resumeAll, finalize, flowToday };
