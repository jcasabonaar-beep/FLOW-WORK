// Salvora Studio: panel en http://localhost:4100
const http = require('http');
const fs = require('fs');
const path = require('path');
const store = require('./lib/store');
const pipeline = require('./lib/pipeline');
const claude = require('./lib/claude');
const config = require('./config.json');
const { ffmpeg } = require('./lib/ff');
const flow = require('./workers/flow');
const research = require('./workers/research');
const results = require('./workers/results');
const autopilot = require('./lib/autopilot');
const assistant = require('./workers/assistant');
const avatars = require('./lib/avatars');

const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.json': 'application/json', '.log': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const pad = (n) => String(n).padStart(2, '0');

function send(res, code, body) {
  if (res.headersSent) { try { res.end(); } catch {} return; }
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function serveFile(req, res, file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('no existe'); }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const size = fs.statSync(file).size;
  const range = req.headers.range;
  if (range && type === 'video/mp4') {
    const [a, b] = range.replace('bytes=', '').split('-');
    let start = parseInt(a, 10) || 0, end = b ? parseInt(b, 10) : size - 1;
    if (end > size - 1) end = size - 1;
    // Archivo vacío (p. ej. ffmpeg aún escribiéndolo) o rango imposible: 416 en vez de tumbar el servidor
    if (!size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    // Al cerrar el reproductor se suelta el archivo (en Windows, si no, no se puede reemplazar)
    const st = fs.createReadStream(file, { start, end }); res.on('close', () => st.destroy()); st.on('error', () => res.destroy());
    return st.pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Cache-Control': 'no-cache' });
  const st = fs.createReadStream(file); res.on('close', () => st.destroy()); st.on('error', () => res.destroy());
  st.pipe(res);
}

function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p.startsWith(base) ? p : null;
}

function promptsFor(job) {
  // Para el modo manual y para "ver lo que hace": prompts listos para copiar
  return job.clips.map((c) => ({
    n: c.n,
    frameInputs: c.ref ? flow.frameInputs(job, c).map((p) => path.relative(store.ROOT, p).replace(/\\/g, '/')) : [],
    clipPrompt: c.clipPrompt ? flow.clipPromptFor(c, job) : '',
  }));
}

async function handleUpload(job, kind, n, name, buf) {
  const dir = store.jobDir(job.id);
  const ext = (path.extname(name || '') || '.bin').toLowerCase();
  if (kind === 'ref') {
    for (const f of fs.readdirSync(path.join(dir, 'ref'))) if (/^(upload\.|video\.mp4|sheet_)/.test(f)) fs.unlinkSync(path.join(dir, 'ref', f));
    fs.writeFileSync(path.join(dir, 'ref', 'upload' + ext), buf);
    store.log(job, 'capture', '📥 Recibido tu video de referencia');
    return;
  }
  const c = job.clips.find((x) => x.n === n);
  if (!c) throw new Error('Ese clip no existe');
  // Nombre único: si llegan varios archivos a la vez (bandeja de Flow) no se pisan
  const tmp = path.join(dir, `upload_tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
  fs.writeFileSync(tmp, buf);
  if (kind === 'frame') {
    const out = `frames/frame_${pad(n)}.png`;
    await ffmpeg(['-i', tmp, path.join(dir, out)]);
    Object.assign(c, { frame: out, frameStatus: 'done', frameNote: 'Subido por ti', feedback: '', v: Date.now() });
    store.log(job, 'frames', `📥 Frame ${n} subido por ti`);
  } else if (kind === 'clip') {
    const out = `clips/clip_${pad(n)}.mp4`;
    await ffmpeg(['-i', tmp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-c:a', 'aac', path.join(dir, out)]);
    Object.assign(c, { clip: out, clipStatus: 'done', clipNote: 'Subido por ti', v: Date.now() });
    store.log(job, 'clips', `📥 Clip ${n} subido por ti`);
  }
  fs.unlinkSync(tmp);
  store.save(job);
}

const json = async (req) => JSON.parse((await readBody(req)).toString() || '{}');
// Lo que hizo el chat a mano con Emily 1-3-12-2026 (para comparar tiempos y coste)
const CHAT_BASELINE = { minutes: 85, flowCredits: 396, elevenCredits: 1679, phases: { guion: 12, imagenes: 18, clips: 25, montaje: 15, voz: 10, entrega: 5 } };

function avatarSummary(av) {
  return { id: av.id, name: av.displayName, handle: (av.accounts || {}).instagram || '', folder: require('./lib/output').folderName(av), port: avatars.chromePort(av),
    sheet: avatars.sheet(av) ? '/av/' + path.relative(avatars.DIR, avatars.sheet(av)).replace(/\\/g, '/') : null,
    voice: (av.voice || {}).elevenVoiceName || '', voiceId: (av.voice || {}).elevenVoiceId || '', day: avatars.accountDay(av) };
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // api, jobs, id, action, n
  const method = req.method;
  const avId = url.searchParams.get('avatar') || avatars.ids()[0];
  const settings = require('./lib/settings');

  if (parts[1] === 'config') {
    return send(res, 200, { avatars: avatars.list().map(avatarSummary), stages: pipeline.STAGES, baseline: CHAT_BASELINE,
      flowToday: pipeline.flowToday(), dailyFlowCredits: Number(settings.get().dailyFlowCredits) || config.dailyFlowCredits, videos: require('./lib/lock').videos(), outputRoot: require('./lib/output').root() });
  }
  if (parts[1] === 'avatars') {
    const av = avatars.get(parts[2]);
    if (!av) return send(res, 404, { error: 'No existe ese avatar' });
    if (parts[3] === 'chrome' && method === 'POST') {
      // Abre el Chrome de este avatar para que TÚ inicies sesión (Flow, Instagram, Facebook). Yo no escribo contraseñas.
      const body = await json(req);
      try { await require('./lib/chrome').open(av, body.url || av.flowProjectUrl || config.flowUrl); return send(res, 200, { ok: true, port: avatars.chromePort(av) }); }
      catch (e) { return send(res, 400, { error: e.message }); }
    }
    if (parts[3] === 'voice' && method === 'POST') {
      const id = (av.voice || {}).elevenVoiceId;
      if (!id) return send(res, 200, { ok: false, error: 'Este avatar no tiene voz en su kit' });
      try { const name = await require('./workers/voice').checkVoice(id); return send(res, 200, { ok: true, name }); } catch (e) { return send(res, 200, { ok: false, error: e.message.slice(0, 120) }); }
    }
    if (method === 'POST') {
      const body = await json(req);
      if (!body.kit || typeof body.kit !== 'object') return send(res, 400, { error: 'Falta el kit' });
      if (body.kit.id && body.kit.id !== av.id) return send(res, 400, { error: 'No se puede cambiar el id' });
      avatars.save(av.id, { ...body.kit, id: av.id });
      return send(res, 200, { ok: true });
    }
    return send(res, 200, avatars.load(av.id));
  }
  if (parts[1] === 'settings') {
    if (method === 'POST') {
      const b = await json(req);
      const patch = {};
      // La clave de ElevenLabs SOLO entra por aquí (desde tu panel) y se guarda en memory/settings.json en tu PC
      if (typeof b.elevenKey === 'string' && b.elevenKey.trim()) patch.elevenKey = b.elevenKey.trim();
      if (b.clearElevenKey) patch.elevenKey = undefined;
      if (b.maxConcurrentVideos !== undefined) patch.maxConcurrentVideos = Math.max(1, Math.min(4, Number(b.maxConcurrentVideos) || 2));
      if (b.dailyFlowCredits !== undefined) patch.dailyFlowCredits = Math.max(100, Math.min(20000, Number(b.dailyFlowCredits) || 5000));
      if (b.outputRoot !== undefined) patch.outputRoot = String(b.outputRoot).trim() || undefined;
      if (b.useIsolator !== undefined) patch.useIsolator = !!b.useIsolator;
      if (b.flowOneAtATime !== undefined) patch.flowOneAtATime = !!b.flowOneAtATime;
      if (b.flowModes && typeof b.flowModes === 'object') patch.flowModes = { frames: b.flowModes.frames === 'manual' ? 'manual' : 'auto', clips: b.flowModes.clips === 'manual' ? 'manual' : 'auto' };
      if (b.clearFlowCooldown) patch.flowCooldownUntil = undefined;
      if (b.ntfyTopic !== undefined) patch.ntfyTopic = String(b.ntfyTopic).trim().replace(/[^\w-]/g, '');
      if (b.publishReminders !== undefined) patch.publishReminders = !!b.publishReminders;
      settings.save(patch);
    }
    const m = settings.masked();
    let eleven = null;
    if (url.searchParams.get('credits')) { try { eleven = await require('./workers/voice').credits(); } catch (e) { eleven = { error: e.message }; } }
    const fm = { ...((config.flowModes) || {}), ...(m.flowModes || {}) };
    return send(res, 200, { ...m, eleven, outputRootEffective: require('./lib/output').root(), flowModesEffective: { frames: fm.frames || 'auto', clips: fm.clips || 'auto' } });
  }
  if (parts[1] === 'notify-test' && method === 'POST') {
    const ok = await require('./lib/notify').send('📱 Salvora Studio', 'Los avisos funcionan.', { tags: 'tada' });
    return ok ? send(res, 200, { ok }) : send(res, 400, { error: 'No se pudo enviar. Revisa el nombre del canal.' });
  }
  if (parts[1] === 'drive') {
    const drive = require('./lib/drive');
    if (method === 'POST') {
      const body = await json(req);
      drive.saveSettings({ driveFolder: (body.driveFolder || '').trim(), driveSubfolder: (body.driveSubfolder || 'Salvora/Vídeos terminados').trim() });
    }
    const st = drive.settings();
    return send(res, 200, { driveFolder: st.driveFolder || '', driveSubfolder: st.driveSubfolder || 'Salvora/Vídeos terminados', detected: drive.detect(), target: drive.folder() });
  }
  if (parts[1] === 'library') {
    const lib = store.list().filter((j) => j.finalFile && fs.existsSync(path.join(store.ROOT, j.finalFile)) && (!url.searchParams.get('avatar') || (j.avatar || 'emily') === avId))
      .map((j) => ({ id: j.id, avatar: j.avatar, title: j.title, file: j.finalFile, finalName: j.finalName, finalAbs: j.finalAbs, hook: j.plan && j.plan.hook, videoType: j.videoType, createdAt: j.createdAt, auto: !!j.auto, kit: j.kit || null, cost: j.cost, timings: j.timings, review: j.review }));
    return send(res, 200, lib);
  }
  if (parts[1] === 'publish') {
    const pub = require('./lib/publish');
    if (method === 'POST' && parts[2]) {
      const body = await json(req);
      return send(res, 200, { published: pub.mark(parts[2], body.published !== false, body.at) });
    }
    if (method === 'POST') {
      const body = await json(req);
      if (body.hours !== undefined) {
        const av = avatars.load(avId);
        const hours = String(body.hours || '').split(/[\s,]+/).filter((h) => /^\d{1,2}(:\d{2})?$/.test(h));
        if (hours.length) avatars.save(avId, { ...av, publish: { ...(av.publish || {}), hours } });
      }
    }
    return send(res, 200, { ...pub.queue(url.searchParams.get('avatar') ? avId : null), reminders: settings.get().publishReminders !== false });
  }
  // 🗓️ Control de publicaciones: GET /api/schedule[?day=YYYY-MM-DD] · POST {avatar, video, net, tool, at, postId, title} (409 si ya está) · POST /api/schedule/<id> {status}
  if (parts[1] === 'schedule') {
    const sch = require('./lib/schedule');
    if (method === 'POST' && parts[2]) { const body = await json(req); const it = sch.update(parts[2], body); return send(res, it ? 200 : 404, it || { error: 'no existe' }); }
    if (method === 'POST') { const body = await json(req); const r = sch.add(body); return send(res, r.ok ? 200 : (r.dup ? 409 : 400), r); }
    if (url.searchParams.get('check')) return send(res, 200, { exists: sch.exists(url.searchParams.get('avatar'), url.searchParams.get('check'), url.searchParams.get('net')) });
    return send(res, 200, sch.day(url.searchParams.get('day')));
  }
  if (parts[1] === 'playbook') { const pb = require('./lib/playbook'); return send(res, 200, { data: pb.data(avId), names: { formato: pb.FORMATS, hook: pb.HOOKS } }); }
  if (parts[1] === 'backup') {
    const bk = require('./lib/backup');
    if (method === 'POST') {
      const body = await json(req);
      const r = body.restore ? bk.restore() : bk.run();
      return r.error ? send(res, 400, r) : send(res, 200, r);
    }
    return send(res, 200, settings.get().lastBackup || {});
  }
  if (parts[1] === 'restart' && method === 'POST') { restartWhenIdle('Reinicio pedido'); return send(res, 200, { ok: true, busy: pipeline.active.size }); }
  if (parts[1] === 'health') return send(res, 200, await require('./lib/health').check());
  if (parts[1] === 'autopilot') {
    if (method === 'POST') {
      const body = await json(req);
      if (parts[2] === 'run') { autopilot.run(avId, 'a mano'); return send(res, 200, { ok: true }); }
      if (body.autopilot) autopilot.configure(avId, body.autopilot);
    }
    const p = autopilot.pjob(avId);
    const runs = (p.runs || []).slice(0, 5).map((r) => ({ ...r, jobs: r.jobs.map((id) => { const x = store.load(id); return x ? { id, title: x.title, status: x.status, stage: x.stage, finalName: x.finalName || null } : null; }).filter(Boolean) }));
    return send(res, 200, { opts: autopilot.opts(avId), perDay: require('./lib/publish').perDay(avatars.get(avId)), running: autopilot.isRunning(avId), worker: p.workers.autopilot, runs });
  }
  if (parts[1] === 'results') {
    const r = results.rjob(avId);
    if (method === 'GET') {
      const titles = Object.fromEntries(store.list().filter((x) => x.finalFile && (x.avatar || 'emily') === avId).map((x) => [x.id, `${x.finalName || ''} ${x.title}`.trim()]));
      return send(res, 200, { ...r, running: results.isRunning(avId), titles, auto: (config.results || {}).autoEveryHours ?? 24 });
    }
    if (parts[2] === 'link') { const body = await json(req); return send(res, 200, results.link(avId, body.url, body.jobId) || {}); }
    if (parts[2] === 'run') { results.run(avId); return send(res, 200, { ok: true }); }
    if (parts[2] === 'stop') return send(res, 200, { ok: claude.stop(results.rid(avId), 'results') });
    return send(res, 404, { error: 'ruta' });
  }
  if (parts[1] === 'research') {
    const r = research.rjob(avId);
    if (method === 'GET') return send(res, 200, { ...r, running: research.isRunning(avId) });
    const body = await json(req);
    if (parts[2] === 'analyze') {
      const sug = (r.suggestions || []).find((x) => x.url === body.url);
      if (!sug) return send(res, 404, { error: 'No encuentro esa idea' });
      sug.analysis = await assistant.analyze(r, 'research', { avatar: avId, title: sug.tema, url: sug.url, stats: `${sug.views} views, ${sug.ratio}× the median of @${sug.account}`, text: `${sug.caption || ''}\n${sug.transcript || sug.guion || ''}` });
      store.save(r);
      return send(res, 200, sug.analysis);
    }
    if (parts[2] === 'accounts') {
      r.accounts = (body.accounts || []).map((a) => a.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '')).filter(Boolean);
      store.save(r);
      return send(res, 200, { accounts: r.accounts });
    }
    if (parts[2] === 'run') { research.run(avId); return send(res, 200, { ok: true }); }
    if (parts[2] === 'stop') return send(res, 200, { ok: claude.stop(research.rid(avId), 'research') });
    return send(res, 404, { error: 'ruta' });
  }
  if (parts[1] !== 'jobs') return send(res, 404, { error: 'ruta' });

  if (parts.length === 2 && method === 'GET') {
    return send(res, 200, store.list().map((j) => ({ id: j.id, avatar: j.avatar || 'emily', title: j.title, stage: j.stage, status: j.status, createdAt: j.createdAt, clips: (j.clips || []).length, auto: !!j.auto, videoType: j.videoType,
      finalName: j.finalName || null, cost: j.cost || null, reviewOk: j.review ? j.review.ok : null, toPublish: j.status === 'done' && !!j.finalFile && !j.published })));
  }
  if (parts.length === 2 && method === 'POST') {
    const body = await json(req);
    const av = avatars.get(body.avatar);
    if (!av) return send(res, 400, { error: 'Elige un avatar' });
    const link = String(body.url || '').trim();
    if (link && !/^https?:\/\/(www\.|m\.|web\.)?(instagram\.com|facebook\.com|fb\.watch)\//i.test(link)) return send(res, 400, { error: 'El link tiene que ser de Instagram o Facebook' });
    if (!link && !String(body.script || '').trim()) return send(res, 400, { error: 'Pega el link del reel (o un guion)' });
    const job = store.create({ title: body.title || (link ? 'Réplica ' + link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40) : 'Vídeo nuevo'), url: link, script: body.script || '', avatar: av.id,
      videoType: body.videoType, mode: body.mode === 'auto' ? 'auto' : 'revisar', language: 'en' });
    if (body.notes) { job.userNotes = String(body.notes).slice(0, 2000); store.save(job); }
    pipeline.drive(job.id);
    return send(res, 200, job);
  }

  const job = store.load(parts[2]);
  if (!job) return send(res, 404, { error: 'No existe ese video' });
  const action = parts[3];
  if (action === 'delete' && method === 'POST') {
    // Borra el proyecto de la app (los vídeos ya guardados en el escritorio y en Drive se quedan)
    if (pipeline.active.has(job.id)) return send(res, 400, { error: 'Está trabajando: páralo antes de borrarlo' });
    store.remove(job.id);
    store.bus.emit('job', job.id);
    return send(res, 200, { ok: true });
  }
  if (action === 'archive' && method === 'POST') {
    if (pipeline.active.has(job.id)) return send(res, 400, { error: 'Está trabajando: páralo antes de archivarlo' });
    job.hidden = true; job.archived = true; store.save(job);
    return send(res, 200, { ok: true });
  }
  if (!action && method === 'GET') return send(res, 200, { ...job, prompts: promptsFor(job), running: pipeline.active.has(job.id), baseline: CHAT_BASELINE,
    flowRobot: { frames: require('./workers/flow').robotAllowed('frames'), clips: require('./workers/flow').robotAllowed('clips') } });

  const body = method === 'POST' && action !== 'upload' ? await json(req) : {};
  switch (action) {
    case 'continue':
      if (job.stage === 'review_frames' || job.stage === 'review_final') return send(res, 400, { error: 'Usa los botones de aprobar' });
      pipeline.drive(job.id);
      return send(res, 200, { ok: true });
    case 'pause':
      if (body.worker) job.workers[body.worker].paused = true; else job.paused = true;
      store.save(job);
      return send(res, 200, { ok: true });
    case 'resume':
      if (body.worker) job.workers[body.worker].paused = false; else job.paused = false;
      for (const w of store.WORKERS) if (job.workers[w].state === 'paused' && !job.workers[w].paused && !job.paused) job.workers[w].state = 'idle';
      store.save(job);
      if (!pipeline.active.has(job.id) && !['review_frames', 'review_final', 'done'].includes(job.stage)) pipeline.drive(job.id);
      return send(res, 200, { ok: true });
    case 'reset': {
      if (pipeline.active.has(job.id)) return send(res, 400, { error: 'Primero pulsa Parar ahora' });
      resetJob(job, body.from === 'director' ? 'director' : 'frames');
      return send(res, 200, { ok: true });
    }
    case 'chat': {
      if (pipeline.active.has(job.id)) return send(res, 400, { error: 'Está trabajando: espera a que termine o pulsa Parar ahora' });
      const r = await assistant.chat(job, String(body.message || '').slice(0, 2000));
      if (r.stage) {
        if (r.stage === 'director') resetJob(job, 'director');
        else {
          Object.assign(job, { stage: r.stage, status: 'running', error: null, paused: false, skipReviewOnce: true });
          store.save(job);
          pipeline.drive(job.id);
        }
      }
      return send(res, 200, { reply: r.reply, stage: r.stage });
    }
    case 'analyze': {
      const dir = store.jobDir(job.id);
      let tono = '';
      try { tono = fs.readFileSync(path.join(dir, 'ref', 'tono.txt'), 'utf8'); } catch {}
      job.analysis = await assistant.analyze(job, 'analyst', { title: job.title, url: job.url, text: `${job.script}\n\nHow the reference speaks:\n${tono}` });
      store.save(job);
      return send(res, 200, job.analysis);
    }
    case 'stop-all':
      job.paused = true;
      store.save(job);
      for (const w of store.WORKERS) claude.stop(job.id, w);
      return send(res, 200, { ok: true });
    case 'stop-worker':
      return send(res, 200, { ok: claude.stop(job.id, body.worker) });
    case 'upload': {
      const buf = await readBody(req);
      await handleUpload(job, url.searchParams.get('kind'), parseInt(url.searchParams.get('n') || '0', 10), decodeURIComponent(req.headers['x-filename'] || ''), buf);
      return send(res, 200, { ok: true });
    }
    case 'clip': {
      const c = job.clips.find((x) => x.n === parseInt(parts[4], 10));
      if (!c) return send(res, 404, { error: 'clip' });
      for (const k of ['line', 'framePrompt', 'clipPrompt', 'feedback']) if (k in body) c[k] = body[k];
      // Quitar (o volver a poner) un clip del montaje sin borrarlo: {skip: true|false}
      if ('skip' in body) c.skip = !!body.skip;
      if ('line' in body) c.clipSeconds = Math.max(c.clipSeconds || 4, require('./workers/director').secondsFor(body.line));
      if (body.regenFrame) { c.frameStatus = 'regen'; c.approved = false; }
      // ✓ Vale: la marcas como revisada (se ve en verde); si luego la cambias, deja de estarlo
      if (body.keepFrame) { c.frameStatus = 'done'; c.feedback = ''; c.approved = true; }
      if (body.copyFrameFrom) {
        const src = job.clips.find((x) => x.n === parseInt(body.copyFrameFrom, 10));
        if (!src || !src.frame) return send(res, 400, { error: 'Ese clip todavía no tiene imagen' });
        const dest = `frames/frame_${pad(c.n)}.png`;
        fs.copyFileSync(path.join(store.jobDir(job.id), src.frame), path.join(store.jobDir(job.id), dest));
        Object.assign(c, { frame: dest, frameStatus: 'done', feedback: '', frameNote: `Misma imagen que el clip ${src.n}`, v: Date.now() });
      }
      if (body.freshFrame) Object.assign(c, { frameStatus: 'regen', feedback: '', frame: null, frameNote: 'Se rehace desde cero', approved: false });
      if ('regenClip' in body) c.clipStatus = body.regenClip ? 'regen' : (c.clip ? 'done' : c.clipStatus);
      if ('skip' in body) c.skip = !!body.skip;
      store.save(job);
      return send(res, 200, c);
    }
    case 'plan':
      job.plan = { ...(job.plan || {}), ...(body.hook !== undefined ? { hook: body.hook } : {}), ...(body.ctaWord ? { ctaWord: body.ctaWord.trim().toUpperCase() } : {}) };
      store.save(job);
      return send(res, 200, job.plan);
    case 'flow-manual': {
      // ✋ Hacer a mano en Flow lo que falta de esta fase (sin que el robot vuelva a entrar)
      if (pipeline.active.has(job.id)) return send(res, 400, { error: 'Está trabajando: páralo antes' });
      const worker = job.stage === 'clips' ? 'clips' : 'frames';
      const key = worker === 'clips' ? 'clipStatus' : 'frameStatus';
      let n = 0;
      for (const c of job.clips) if (['pending', 'regen'].includes(c[key]) && !c.skip) { c[key] = 'manual'; n++; }
      store.setWorker(job, worker, { state: 'waiting_you', action: '✋ A mano: en cada tarjeta ⬇ imagen de inicio, 📋 prompt, genera en Flow y arrastra el resultado.' });
      Object.assign(job, { status: 'waiting_you', error: null });
      store.save(job);
      return send(res, 200, { ok: true, n });
    }
    case 'retry-missing': {
      // Las que se quedaron en "te toca a ti": el robot vuelve a por ellas (si ya están hechas en Flow, solo las descarga)
      if (pipeline.active.has(job.id)) return send(res, 400, { error: 'Está trabajando: espera a que termine' });
      const key = job.stage === 'clips' ? 'clipStatus' : 'frameStatus';
      let n = 0;
      for (const c of job.clips) if (c[key] === 'manual') { c[key] = 'regen'; n++; }
      if (!n) return send(res, 400, { error: 'No falta ninguna' });
      if (job.stage === 'review_frames' && key === 'frameStatus') job.stage = 'frames';
      Object.assign(job, { status: 'running', error: null, paused: false });
      store.save(job);
      store.log(job, key === 'clipStatus' ? 'clips' : 'frames', `🔁 Vuelvo a por las ${n} que faltan (las que ya estén en Flow solo se descargan)`);
      pipeline.drive(job.id);
      return send(res, 200, { ok: true, n });
    }
    case 'approve-frames': {
      // ✋ Tu OK al guion + imágenes (una sola parada)
      if (job.clips.some((c) => !c.skip && !c.frame && c.frameStatus !== 'regen')) return send(res, 400, { error: 'Faltan imágenes por generar o subir' });
      const regen = job.clips.some((c) => c.frameStatus === 'regen');
      job.stage = regen ? 'frames' : 'clips';
      job.status = 'running';
      store.save(job);
      store.log(job, regen ? 'frames' : 'clips', regen ? '🔁 Rehaciendo las imágenes que marcaste' : '👍 Guion e imágenes aprobados por ti');
      pipeline.drive(job.id);
      return send(res, 200, { ok: true });
    }
    case 'final': {
      if (body.action === 'approve') {
        pipeline.finalize(job);
      } else if (body.action === 'regen-clips') {
        job.stage = 'clips';
        job.status = 'running';
      } else if (body.action === 'voice') {
        job.stage = 'voice';
        job.status = 'running';
      } else {
        if (body.hook !== undefined && job.plan) job.plan.hook = body.hook;
        job.stage = 'editor';
        job.status = 'running';
      }
      store.save(job);
      if (job.status === 'running') pipeline.drive(job.id);
      return send(res, 200, { ok: true });
    }
  }
  return send(res, 404, { error: 'acción' });
}

// Rehacer desde cero los frames (con el mismo plan) o el plan entero con las reglas nuevas
function resetJob(job, from) {
  const dir = store.jobDir(job.id);
  for (const sub of ['frames', 'clips', 'edit']) {
    const d = path.join(dir, sub);
    if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) { const p2 = path.join(d, f); if (fs.statSync(p2).isFile()) fs.unlinkSync(p2); }
  }
  if (from === 'director') {
    for (const f of ['plan.json', 'layout.json']) if (fs.existsSync(path.join(dir, f))) fs.unlinkSync(path.join(dir, f));
    if (fs.existsSync(path.join(dir, 'stickers'))) for (const f of fs.readdirSync(path.join(dir, 'stickers'))) fs.unlinkSync(path.join(dir, 'stickers', f));
    Object.assign(job, { clips: [], plan: null, notes: [], stage: 'director' });
    store.log(job, 'director', '↻ Plan borrado: lo rehago con las reglas nuevas');
  } else {
    for (const c of job.clips) Object.assign(c, { frame: null, frameStatus: 'pending', frameNote: '', feedback: '', clip: null, clipStatus: 'pending', clipNote: '', clipRetried: false, textRetries: 0, qaRetried: false, skip: false });
    job.stage = 'frames';
    store.log(job, 'frames', '↻ Frames borrados: los hago de nuevo');
  }
  for (const w of ['frames', 'clips', 'editor', 'voice', 'review']) Object.assign(job.workers[w], { state: 'idle', action: '' });
  Object.assign(job, { output: null, outputNoVoice: null, voiceDone: false, review: null, error: null, paused: false, status: 'running' });
  store.save(job);
  pipeline.drive(job.id);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/events')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      const on = (id) => res.write(`data: ${id}\n\n`);
      store.bus.on('job', on);
      const ping = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => { store.bus.off('job', on); clearInterval(ping); });
      return;
    }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (url.pathname.startsWith('/files/')) {
      const [, , id, ...rest] = url.pathname.split('/');
      const f = safeJoin(store.jobDir(id), decodeURIComponent(rest.join('/')));
      return f ? serveFile(req, res, f) : (res.writeHead(403), res.end());
    }
    if (url.pathname.startsWith('/av/')) {
      // Fichas y sets de los avatares (solo imágenes)
      const f = safeJoin(avatars.DIR, decodeURIComponent(url.pathname.slice(4)));
      if (!f || !/\.(jpe?g|png|webp)$/i.test(f)) { res.writeHead(403); return res.end(); }
      return serveFile(req, res, f);
    }
    if (url.pathname.startsWith('/root/')) {
      const f = safeJoin(store.ROOT, decodeURIComponent(url.pathname.slice(6)));
      const okDirs = ['product', config.outputDir || 'Videos completos'];
      if (!f || !okDirs.some((d) => path.relative(store.ROOT, f).startsWith(d + path.sep))) { res.writeHead(403); return res.end(); }
      return serveFile(req, res, f);
    }
    const f = safeJoin(PUB, url.pathname === '/' ? 'index.html' : url.pathname);
    return f ? serveFile(req, res, f) : (res.writeHead(403), res.end());
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message });
  }
});

fs.mkdirSync(store.JOBS, { recursive: true });
// Foto del bote de Salvora: si no está, se baja una vez de la ficha de Amazon
(async () => {
  const P = config.product || {};
  const dest = path.join(store.ROOT, (P.images || ['product/salvora_bottle.jpg'])[0]);
  if (fs.existsSync(dest) || !P.imageUrl) return;
  try {
    const r = await fetch(P.imageUrl);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    console.log('  🧴 Foto del bote de Salvora guardada en ' + path.relative(store.ROOT, dest));
  } catch (e) { console.log('  ⚠️ No pude bajar la foto del bote (' + e.message + '): pon una en ' + path.relative(store.ROOT, dest)); }
})();
pipeline.resumeAll();
results.schedule();
autopilot.start();
// 🔄 Reinicio solo: cuando Claude actualiza la app (o lo pide con /api/restart), se reinicia en cuanto no hay
// ningún vídeo a medias. abrir.bat la vuelve a arrancar en la misma ventana (código 75); los vídeos se reanudan solos.
const RESTART_CODE = 75;
let restartWanted = null;
function restartWhenIdle(why) {
  if (restartWanted) return;
  restartWanted = why;
  console.log(`  🔄 ${why}: me reinicio en cuanto no haya nada a medias…`);
  const tick = () => {
    if (pipeline.active.size) return setTimeout(tick, 5000);
    console.log('  🔄 Reiniciando Salvora Studio…');
    server.close();
    setTimeout(() => {
      if (!process.env.SALVORA_LOOP) {
        // Arrancada con un abrir.bat antiguo (sin bucle): se abre una ventana nueva y esta se cierra
        require('child_process').spawn('cmd', ['/c', 'start', '"Salvora Studio"', path.join(__dirname, 'abrir.bat')], { detached: true, stdio: 'ignore', env: { ...process.env, SALVORA_RESTART: '1' } }).unref();
      }
      process.exit(RESTART_CODE);
    }, 400);
  };
  tick();
}
global.restartWhenIdle = restartWhenIdle;
// Si cambia el código del servidor (lib, workers, server.js, config.json), se reinicia solo.
// Editor, voz y revisión ya se recargan en cada paso, no hace falta reiniciar por ellos.
(() => {
  const HOT = new Set(['editor.js', 'voice.js', 'review.js']);
  let timer = null;
  const changed = (name) => {
    if (!name || !/\.(js|json)$/.test(name) || HOT.has(path.basename(name))) return;
    clearTimeout(timer);
    timer = setTimeout(() => restartWhenIdle(`He actualizado ${name}`), 4000);
  };
  for (const d of ['lib', 'workers']) { try { fs.watch(path.join(__dirname, d), (ev, name) => changed(name)); } catch {} }
  for (const f of ['server.js', 'config.json']) { try { fs.watch(path.join(__dirname, f), () => changed(f)); } catch {} }
})();
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log('\n  Salvora Studio ya estaba abierto: uso ese. Puedes cerrar esta ventana.\n'); process.exit(0); }
  throw e;
});
server.listen(config.port, '127.0.0.1', async () => {
  console.log(`\n  Salvora Studio abierto en  http://localhost:${config.port}\n  (deja esta ventana abierta mientras trabajas)\n`);
  // Abre solo el Chrome de cada avatar (con su sesión de Flow, Instagram y Facebook ya guardada en su perfil)
  if (config.openChromesOnStart === false) return;
  for (const av of avatars.list()) {
    try {
      const port = await require('./lib/chrome').open(av, av.flowProjectUrl || config.flowUrl);
      console.log(`  🌐 Chrome de ${av.displayName} listo (puerto ${port})`);
    } catch (e) { console.log(`  ⚠️ Chrome de ${av.displayName}: ${e.message}`); }
  }
});
