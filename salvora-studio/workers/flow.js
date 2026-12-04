// 🖼️ FRAMES y 🎥 CLIPS: trabajadores que manejan Google Flow en el Chrome del avatar
const fs = require('fs');
const path = require('path');
const store = require('../lib/store');
const claude = require('../lib/claude');
const avatars = require('../lib/avatars');
const config = require('../config.json');
const { fill } = require('./director');
const { ffmpeg, exec } = require('../lib/ff');

const pad = (n) => String(n).padStart(2, '0');
const abs = (job, rel) => path.join(store.jobDir(job.id), rel);
const L = 'ABCDEFG';
const mark = (job) => 'S' + job.id.slice(-6); // marca corta del video: S123456 03 | …

function clipPromptFor(c, job) {
  // Puntos suspensivos y comas dobles hacen que la voz se pare: fuera
  const line = c.line.replace(/\.{2,}|…/g, ',').replace(/,\s*,+/g, ',').replace(/\s+,/g, ',');
  return c.clipPrompt.replace(/\{\{LINE\}\}/g, `"${line}"`);
}

// Las referencias se copian con un nombre fijo: así el robot las sube UNA vez al proyecto de Flow y luego las reutiliza
function staged(av, src, name) {
  if (!src || !fs.existsSync(src)) return null;
  const dir = path.join(store.ROOT, 'uploads', av.id);
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, name + path.extname(src).toLowerCase());
  if (!fs.existsSync(dest) || fs.statSync(dest).mtimeMs < fs.statSync(src).mtimeMs) fs.copyFileSync(src, dest);
  return dest;
}
function bottleImage(av) {
  const src = (config.product.images || []).map((f) => path.join(store.ROOT, f)).find((f) => fs.existsSync(f));
  return src ? staged(av, src, 'prod_salvora') : null;
}

// Qué imágenes se adjuntan para cada frame (en este orden)
function frameInputs(job, c) {
  const av = avatars.get(job);
  if (!av) return [];
  const set = avatars.setFor(av, job.setting);
  const sheet = staged(av, avatars.sheet(av), `${av.id}_sheet`);
  const master = avatars.masterImage(av, set && set.id);
  const setImg = master ? staged(av, master, path.basename(master).replace(/\.[^.]+$/, '')) : staged(av, avatars.setImage(av, job.setting), `${av.id}_${(set && set.id) || 'set'}`);
  const bottle = c.bottle ? [bottleImage(av)].filter(Boolean) : [];
  if (c.feedback && c.frame) return [abs(job, c.frame), sheet, ...bottle].filter(Boolean);
  if (c.frameMode === 1 || c.n === 1) return [sheet, setImg, ...bottle].filter(Boolean);
  const first = job.clips[0];
  return [first && first.frame ? abs(job, first.frame) : sheet, ...bottle].filter(Boolean);
}

function frameTask(job, c) {
  const dest = abs(job, `frames/frame_${pad(c.n)}.png`);
  const imgs = frameInputs(job, c);
  const av = avatars.get(job);
  const charLine = av.flowCharacter ? `This avatar has a Flow Character called "${av.flowCharacter}": attach it from Characters instead of uploading Image A.\n` : '';
  const look = c.ref ? `Reference shot to copy (do NOT upload it, Flow refuses real people; only look at it with the Read tool): ${abs(job, c.ref)}\n` : '';
  const marker = `${mark(job)}${pad(c.n)}`;
  if (c.feedback && c.frame) {
    return { dest, text: `### Frame ${c.n} — CORRECTION (marker ${marker})\n${look}Attach in this order: ${imgs.map((p, i) => `Image ${L[i]} = ${p}`).join(' ; ')}\n` +
      `The producer wants this change (translate it to a clear English instruction): "${c.feedback}".\n` +
      `Prompt: "${marker} | Edit Image A: <the change in English>. Use Image B to keep the face and outfit exactly as the avatar. Keep everything else the same. Bright neutral white daylight, no yellow or orange tint. ONE single photo, no text."\n` +
      `Then download and save to: ${dest}` };
  }
  return { dest, text: `### Frame ${c.n}${c.n === 1 ? ' — HOOK and MASTER image (x2)' : ''} (marker ${marker})\n${look}${charLine}Attach in this order: ${imgs.map((p, i) => `Image ${L[i]} = ${p}`).join(' ; ')}\n` +
    `Paste this prompt exactly (with the marker in front):\n\`\`\`\n${marker} | ${c.framePrompt}\n\`\`\`\nThen download the chosen image and save it to: ${dest}` };
}

function clipTask(job, c) {
  const dest = abs(job, `clips/clip_${pad(c.n)}.mp4`);
  const marker = `${mark(job)}V${pad(c.n)}`;
  return { dest, seconds: c.clipSeconds, text: `### Clip ${c.n}${c.n === 1 ? ' — HOOK (x2)' : ''} · LENGTH ${c.clipSeconds} s (marker ${marker})\nMode: Video → Frames, start frame only. Start frame = ${abs(job, c.frame)} (in the project it is the image of frame ${c.n}: in the list view, ⋮ on that image → "Add to prompt"; or upload this file).\n` +
    `Paste this prompt exactly (with the marker in front):\n\`\`\`\n${marker} | ${clipPromptFor(c, job)}\n\`\`\`\nDownload ${c.n === 1 ? 'both takes' : 'the take'} (720p) to: ${dest.replace('.mp4', '_a.mp4')}${c.n === 1 ? ` and ${dest.replace('.mp4', '_b.mp4')}` : ''} (with "Download batch" the grab script names them _a/_b by itself when you give it ${dest}).` };
}

// Lecciones que los trabajadores van aprendiendo (no se borran al actualizar)
function lessonsFile() {
  const f = path.join(store.ROOT, 'memory', 'lecciones.md');
  if (!fs.existsSync(f)) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.copyFileSync(path.join(store.ROOT, 'prompts', 'lecciones_base.md'), f);
  }
  return f;
}

const PICK = {
  frames: () => `ORDER (saves credits): FIRST frame 1 alone: set the selector to x${config.framesPerPrompt.hook}, check it, generate it and download ONLY the best take (avatar's face, outfit, kitchen, composition of the reference, natural, good hands, no text). It is the hook and the MASTER image of the video.
THEN set the selector to x${config.framesPerPrompt.rest}, check it, and generate every other frame using ONLY that downloaded hook image as the reference (plus the bottle when the task says so). Two ways, in this order of preference:
  a) AGENT mode (✦ on): one request with up to 7 frames: "Generate N SEPARATE images (one image each, never a collage or grid), vertical 9:16 …" followed by one line per frame with its marker and prompt. Check that Flow returned separate images (not a collage) and that each one matches its line.
  b) If agent mode returns a collage, mixes the lines or misses frames: switch the agent off and send each frame as its own prompt (re-attaching the hook image every time).
Every frame other than 1 is x1. If it passes the quality check at the first try, keep it. Regenerate ONCE only for a clear failure. Leave the selector on x1 at the end.
REUSE FIRST: if an image of this same video already exists in the project for an item (same marker) and was never downloaded, download that one instead of generating it again.`,
  clips: () => `ORDER (saves credits): 1) set the selector to x${config.clipsPerPrompt.rest} and CHECK it. 2) Submit every clip EXCEPT clip 1, grouped by length: first all the 8 s clips, then the 6 s, then the 4 s (move the "Length" slider once per group and check it shows the right seconds and the matching credits: x1 = 12/18/24 for 4/6/8 s). 3) Switch to x${config.clipsPerPrompt.hook}, set clip 1's length, check it and submit clip 1 (the hook) last. 4) Set the selector back to x1.
Submit them all one after another without waiting (Flow generates in parallel) and only then download everything at the end (list view → each row's "Download batch").
REUSE FIRST: before submitting, look at the project. If a clip of this same video (same marker) already exists and was never downloaded, download it instead of generating it again.
Regenerate a clip ONCE (x1) only when it is clearly broken: burned-in subtitles, an extra person or hand, the face changes, an object changes, it misses part of the line. Never "to see if it gets better".`,
};

function operatorPrompt(job, role, model, tasks, statusFile, extra = '') {
  const av = avatars.get(job) || {};
  const lf = lessonsFile();
  const kind = role.startsWith('FRAMES') ? 'frames' : 'clips';
  return fill(fs.readFileSync(path.join(store.ROOT, 'prompts', 'flow_operator.md'), 'utf8'), {
    LESSONS: fs.readFileSync(lf, 'utf8') + '\n\n' + fs.readFileSync(path.join(store.ROOT, 'prompts', 'lecciones_salvora.md'), 'utf8'), LESSONS_FILE: lf, PICK_RULES: PICK[kind](),
    ROLE: role, FLOW_URL: config.flowUrl, STATUS_FILE: statusFile, PROJECT: av.flowProject || `Salvora · ${av.displayName || av.id}`,
    AVATAR: av.displayName || av.id, AVATAR_ID: av.id, MARK: mark(job),
    MODEL: model, GRAB: path.join(store.ROOT, 'tools', 'grab-latest.js'),
    TASKS: extra + tasks.map((t) => t.text).join('\n\n'),
  });
}

function readStatus(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return { items: {}, blocked: null }; }
}

async function session(job, worker, role, model, list, makeTask, extra) {
  await require('../lib/chrome').ensure(job, worker);
  const statusFile = abs(job, `${worker === 'frames' ? 'frames' : 'clips'}/status.json`);
  const tasks = list.map((c) => makeTask(job, c));
  const prev = readStatus(statusFile);
  fs.writeFileSync(statusFile, JSON.stringify({ items: prev.items || {}, blocked: null }, null, 2));
  const prompt = operatorPrompt(job, role, model, tasks, statusFile, extra);
  await claude.run({ job, worker, prompt, browser: true, cwd: store.ROOT, tools: ['Read', 'Write', 'Edit', 'Bash(node:*)'] });
  return readStatus(statusFile);
}

// Clips que siguen el mismo plano: copian el frame del primero en vez de generar otro
function shareFrames(job) {
  for (const c of job.clips) {
    if (!c.sameFrameAs || c.frameStatus !== 'pending') continue;
    const src = job.clips.find((x) => x.n === c.sameFrameAs);
    if (src && src.frame && fs.existsSync(abs(job, src.frame))) {
      const dest = `frames/frame_${pad(c.n)}.png`;
      fs.copyFileSync(abs(job, src.frame), abs(job, dest));
      Object.assign(c, { frame: dest, frameStatus: 'done', frameNote: `Mismo frame que el clip ${src.n}`, v: Date.now() });
    }
  }
}

// 💰 Créditos de Flow: lo que dice el robot que lanzó (o, si no lo dice, lo mínimo que tuvo que lanzar)
const credit = (sec) => (config.flowCredits || {})[String(sec)] || Math.round(Number(sec) * 3);
function addCost(job, kind, c, it) {
  job.cost = job.cost || { flow: 0, eleven: 0, flowItems: [] };
  const subs = Array.isArray(it.submits) && it.submits.length ? it.submits : (kind === 'clip' ? [{ seconds: c.clipSeconds, outputs: c.n === 1 ? config.clipsPerPrompt.hook : config.clipsPerPrompt.rest }] : []);
  for (const s of subs) {
    const credits = kind === 'clip' ? credit(s.seconds || c.clipSeconds) * (Number(s.outputs) || 1) : 0;
    job.cost.flowItems.push({ at: Date.now(), kind, n: c.n, seconds: s.seconds || null, outputs: Number(s.outputs) || 1, credits });
    job.cost.flow += credits;
  }
}
function estimateClipCredits(job) {
  return job.clips.filter((c) => ['pending', 'regen'].includes(c.clipStatus) && !c.skip)
    .reduce((a, c) => a + credit(c.clipSeconds || 8) * (c.n === 1 ? config.clipsPerPrompt.hook : config.clipsPerPrompt.rest), 0);
}

// Genera los frames pendientes. Devuelve 'ok' | 'wait'
async function runFrames(job) {
  shareFrames(job);
  store.save(job);
  const todo = job.clips.filter((c) => ['pending', 'regen'].includes(c.frameStatus) && !(c.sameFrameAs && c.frameStatus === 'pending'));
  if (!todo.length) return job.clips.some((c) => c.frameStatus === 'manual') ? 'wait' : 'ok';
  if (!robotAllowed('frames')) return manual(job, 'frames', todo);

  const first = todo.find((c) => c.n === 1);
  const rest = todo.filter((c) => c.n !== 1);
  const batches = first ? [[first], rest] : [rest]; // el frame 1 (hook y maestra) va antes: los demás lo usan como referencia
  for (const batch of batches) {
    if (!batch.length) continue;
    store.setWorker(job, 'frames', { action: `Generando ${batch.length === 1 && batch[0].n === 1 ? 'la imagen del hook (x2)' : `las imágenes ${batch.map((c) => c.n).join(', ')} (x1)`} en Flow…` });
    const st = await session(job, 'frames', 'FRAMES worker', `${config.frameModel} (image generation)`, batch, frameTask, '');
    if (st.blocked) return blocked(job, 'frames', st.blocked);
    for (const c of batch) {
      const dest = `frames/frame_${pad(c.n)}.png`;
      const it = (st.items || {})[c.n] || {};
      addCost(job, 'image', c, it);
      if (fs.existsSync(abs(job, dest))) {
        if (it.prompt && !c.feedback) c.framePrompt = it.prompt.replace(/^\S+\s*\|\s*/, '');
        Object.assign(c, { frame: dest, frameStatus: it.ok === false ? 'doubt' : 'done', frameNote: it.note || '', feedback: '', v: Date.now() });
      } else {
        Object.assign(c, { frameStatus: 'manual', frameNote: it.refused
          ? `Flow lo rechazó 4 veces. ${it.note || ''} Corrige el prompt y pulsa Reintentar, o sube tu imagen.`
          : (it.note || 'No se pudo generar automáticamente') + ' — corrige el prompt y pulsa Reintentar, o sube tu imagen.' });
        if (it.prompt) c.framePrompt = it.prompt.replace(/^\S+\s*\|\s*/, '');
      }
    }
    shareFrames(job);
    store.save(job);
    if (batch[0].n === 1 && job.clips[0].frameStatus === 'manual') break; // sin el hook no se pueden hacer los demás
  }
  shareFrames(job);
  return job.clips.some((c) => c.frameStatus === 'manual') ? 'wait' : 'ok';
}

// La primera imagen maestra buena de un set se guarda como set fijo del avatar (set_<avatar>_N) y se reutiliza
function keepMaster(job) {
  const av = avatars.get(job);
  const c1 = job.clips[0];
  if (!av || !c1 || !c1.frame || !fs.existsSync(abs(job, c1.frame))) return;
  const set = avatars.setFor(av, job.setting);
  if (avatars.masterImage(av, set && set.id)) return;
  const id = avatars.addMaster(av, abs(job, c1.frame), `master image of "${job.title}" (${set ? set.id : 'set'})`);
  store.log(job, 'frames', `🏠 Imagen maestra guardada como set fijo del avatar: ${id} (se reutiliza en los próximos vídeos)`);
}

async function runClips(job) {
  keepMaster(job);
  // Si se detuvo a medias, aprovecha los clips que ya estaban descargados
  for (const c of job.clips.filter((x) => x.clipStatus === 'pending')) {
    const dest = `clips/clip_${pad(c.n)}.mp4`;
    if (fs.existsSync(abs(job, dest.replace('.mp4', '_a.mp4'))) || fs.existsSync(abs(job, dest))) {
      if (!fs.existsSync(abs(job, dest))) await pickClip(job, c, dest);
      Object.assign(c, { clip: dest, clipStatus: 'done', clipNote: 'Recuperado de la sesión anterior', v: Date.now() });
      store.log(job, 'clips', `♻️ Clip ${c.n}: ya estaba descargado, no lo repito`);
    }
  }
  store.save(job);
  // Hasta 3 rondas: solo se repite lo que sale mal, y como mucho una vez por clip (más si Flow quema subtítulos)
  for (let round = 0; round < 3; round++) {
    const todo = job.clips.filter((c) => ['pending', 'regen'].includes(c.clipStatus) && !c.skip);
    if (!todo.length) break;
    if (!robotAllowed('clips')) return manual(job, 'clips', todo);
    store.setWorker(job, 'clips', { action: round ? `Repitiendo ${todo.length} clips que no salieron bien (x1)…` : `Animando ${todo.length} clips en Flow (${[8, 6, 4].map((s) => `${todo.filter((c) => c.clipSeconds === s).length}×${s}s`).join(', ')})…` });
    const extra = (round ? 'These clips came back from the reviewer: regenerate each ONCE at x1 (also clip 1 if it is in this list: x1 now).\n' : '') +
      todo.filter((c) => c.clipNote && c.clipStatus === 'regen').map((c) => `Clip ${c.n} came back: ${c.clipNote}. Fix that in the prompt.\n`).join('') + '\n';
    const st = await session(job, 'clips', 'CLIPS worker', `${config.clipModel} · Frames · ${config.clipResolution || '720p'}`, todo, clipTask, extra);
    if (st.blocked) return blocked(job, 'clips', st.blocked);
    for (const c of todo) {
      const dest = `clips/clip_${pad(c.n)}.mp4`;
      const it = (st.items || {})[c.n] || {};
      addCost(job, 'clip', c, round && !(it.submits || []).length ? { submits: [{ seconds: c.clipSeconds, outputs: 1 }] } : it);
      const q = await pickClip(job, c, dest);
      if (it.line && it.prompt) c.line = it.line;
      if (!fs.existsSync(abs(job, dest))) { Object.assign(c, { clipStatus: 'manual', clipNote: it.note || 'No se pudo generar automáticamente: súbelo tú' }); continue; }
      Object.assign(c, { clip: dest, clipStatus: 'done', clipNote: it.note || '', v: Date.now() });
      // ¿Dice la frase entera? Si le falta, primero se intenta arreglar en el montaje; si falta mucho, se rehace UNA vez con más duración
      if (q && q.text != null && q.text < 0.7 && !c.clipRetried) {
        const longer = c.clipSeconds < 8 ? (c.clipSeconds === 4 ? 6 : 8) : 8;
        Object.assign(c, { clipStatus: 'regen', clipRetried: true, clipSeconds: longer, clipNote: `solo dijo el ${Math.round(q.text * 100)} % de la frase: lo rehago a ${longer} s` });
        store.log(job, 'clips', `🔁 Clip ${c.n}: solo dijo el ${Math.round(q.text * 100)} % de la frase. Lo rehago una vez a ${longer} s.`);
        learn(`Clip de ${c.line.split(/\s+/).length} palabras en ${c.clipSeconds === longer ? c.clipSeconds : '<' + longer} s se quedó corto: usar ${longer} s.`);
      } else if (q && q.text != null && q.text < 0.9) {
        store.log(job, 'clips', `✂️ Clip ${c.n}: dijo el ${Math.round(q.text * 100)} % de la frase; lo arreglo en el montaje en vez de regenerar`);
      }
    }
    // 👀 Revisor: subtítulos de Flow, personas o manos de más, objetos que cambian
    const review = await checkText(job, todo.filter((x) => x.clipStatus === 'done'));
    for (const { c, why } of review.broken) {
      if (c.qaRetried) { store.log(job, 'clips', `⚠️ Clip ${c.n}: ${why} (ya repetido una vez, lo dejo)`); continue; }
      Object.assign(c, { clipStatus: 'regen', qaRetried: true, clipNote: `El revisor vio: ${why}. Corrígelo` });
      store.log(job, 'clips', `👀 Clip ${c.n}: ${why}. Lo repito una vez (x1).`);
      learn(`Revisor: ${why} (clip ${c.n === 1 ? 'hook' : c.n}).`);
    }
    for (const c of review.text) {
      if (c.clipStatus === 'regen') continue;
      if ((c.textRetries || 0) >= 2) {
        store.log(job, 'clips', `⚠️ Clip ${c.n}: Flow insiste en poner texto después de 2 intentos`);
        continue;
      }
      c.textRetries = (c.textRetries || 0) + 1;
      const how = ['Write at the START and at the END of the prompt: "No subtitles, no captions, no on-screen text of any kind." Describe the speech as audio only.',
        'Remove the quotation marks around the spoken line and write: she says, out loud (audio only, never written on screen): <line>. End with: "Clean video frame, no letters, no words, no subtitles anywhere."'][c.textRetries - 1];
      Object.assign(c, { clipStatus: 'regen', clipNote: `Flow puso subtítulos o texto en pantalla (intento ${c.textRetries}/2). Repite SIN ningún texto. ${how}` });
      store.log(job, 'clips', `🔁 Clip ${c.n}: tenía subtítulos de Flow. Lo repito sin texto (x1).`);
    }
    store.save(job);
  }
  return job.clips.some((c) => c.clipStatus === 'manual') ? 'wait' : 'ok';
}

// ¿Flow ha metido subtítulos, personas o manos de más? Se mira con 3 fotogramas de cada clip
async function checkText(job, list) {
  const items = [];
  for (const c of list) {
    if (!c.clip) continue;
    const strip = abs(job, `clips/check_${pad(c.n)}.jpg`);
    try {
      await ffmpeg(['-i', abs(job, c.clip), '-vf', 'fps=1/2.4,scale=240:-2,tile=3x1', '-frames:v', '1', strip]);
      items.push({ c, strip });
    } catch {}
  }
  if (!items.length) return { text: [], broken: [] };
  const out = abs(job, 'clips/textcheck.json');
  if (fs.existsSync(out)) fs.unlinkSync(out);
  const av = avatars.get(job);
  const sheet = av && avatars.sheet(av);
  const prompt = `You are the final reviewer of a video. Each image below shows 3 moments of one clip (left to right).${sheet ? ` The woman must be the same as in ${sheet}.` : ''} For each clip decide:
- "text": true if there are burned-in SUBTITLES, CAPTIONS or words written on screen. Ignore text on real objects (the Salvora bottle label, a store sign).
- "broken": a SHORT reason in Spanish ONLY for a clear defect a viewer would notice: an extra hand or arm, a second person who should not be there, the face clearly changes into another person, an object that morphs or changes (e.g. the bottle), a frozen/black clip. Otherwise null. Be strict but fair: small imperfections are fine.
Read each image with the Read tool, then write ${out} as JSON {"<n>": {"text": true|false, "broken": null|"motivo"}}. Only Read and Write.\n` +
    items.map((x) => `Clip ${x.c.n}: ${x.strip}`).join('\n');
  try {
    await claude.run({ job, worker: 'clips', prompt, tools: ['Read', 'Write'] });
    const res = JSON.parse(fs.readFileSync(out, 'utf8'));
    const get = (n) => { const v = res[n]; return typeof v === 'boolean' ? { text: v } : v || {}; };
    return {
      text: items.filter((x) => get(x.c.n).text === true).map((x) => x.c),
      broken: items.filter((x) => get(x.c.n).broken).map((x) => ({ c: x.c, why: String(get(x.c.n).broken).slice(0, 120) })),
    };
  } catch (e) {
    store.log(job, 'clips', 'No pude revisar los clips: ' + e.message.slice(0, 80));
    return { text: [], broken: [] };
  }
}

// Apunta una lección para los próximos videos
function learn(line) {
  try { fs.appendFileSync(lessonsFile(), `\n- ${line}`); } catch {}
}

// Elige entre los candidatos _a/_b: frase completa y voz igual a la del clip anterior
async function pickClip(job, c, dest) {
  const cands = ['a', 'b', 'c', 'd'].map((k) => abs(job, dest.replace('.mp4', `_${k}.mp4`))).filter((f) => fs.existsSync(f));
  if (!cands.length) return null;
  let best = cands[0];
  let q = null;
  const prev = job.clips.filter((x) => x.n < c.n && x.clip && fs.existsSync(abs(job, x.clip))).pop();
  const out = abs(job, `clips/score_${pad(c.n)}.json`);
  try {
    await exec('python', [path.join(store.ROOT, 'tools', 'score_clip.py'), out, 'en', c.line, prev ? abs(job, prev.clip) : '-', ...cands],
      { env: { ...process.env, SCORE_MODEL: config.scoreModel || '' } });
    const res = JSON.parse(fs.readFileSync(out, 'utf8')).sort((x, y) => y.score - x.score);
    best = res[0].file;
    q = res[0];
    store.log(job, 'clips', `🎧 Clip ${c.n}: ${cands.length > 1 ? `elijo ${path.basename(best)}, ` : ''}frase ${q.text != null ? Math.round(q.text * 100) + ' %' : '?'}`);
  } catch (e) {
    store.log(job, 'clips', `Clip ${c.n}: no pude escuchar el clip (${e.message.slice(0, 80)}), lo doy por bueno`);
  }
  fs.copyFileSync(best, abs(job, dest));
  if (q && q.words) fs.writeFileSync(abs(job, dest.replace('.mp4', '.words.json')), JSON.stringify(q.words)); // el editor la reutiliza
  // Los descartados se guardan aparte por si el productor prefiere la otra toma
  for (const f of cands) { try { fs.renameSync(f, f.replace(/\.mp4$/, '.take.mp4')); } catch {} }
  return q;
}

// ¿Robot o a mano? (⚙️ Ajustes → Google Flow). Tras un "unusual activity" el robot NO vuelve a Flow durante unas horas:
// esa fase pasa a mano para proteger la cuenta de Google.
function robotAllowed(worker) {
  const st = require('../lib/settings').get();
  const mode = (st.flowModes || {})[worker] || (config.flowModes || {})[worker] || config.flowMode || 'auto';
  if (mode !== 'auto') return false;
  return !(st.flowCooldownUntil && st.flowCooldownUntil > Date.now());
}
function manualReason(worker) {
  const st = require('../lib/settings').get();
  if (st.flowCooldownUntil && st.flowCooldownUntil > Date.now()) return `Google Flow bloqueó el envío automático: hasta las ${new Date(st.flowCooldownUntil).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} los ${worker === 'frames' ? 'frames' : 'clips'} se hacen a mano (para proteger tu cuenta).`;
  return 'Modo a mano (⚙️ Ajustes → Google Flow).';
}

function manual(job, worker, todo) {
  const key = worker === 'frames' ? 'frameStatus' : 'clipStatus';
  for (const c of todo) c[key] = 'manual';
  store.setWorker(job, worker, { state: 'waiting_you', action: `✋ ${manualReason(worker)} En cada tarjeta: ⬇ imagen de inicio, 📋 prompt, genera en Flow y arrastra el resultado a su casilla.` });
  return 'wait';
}

function blocked(job, worker, why) {
  if (/unusual/i.test(why)) {
    // Protección de la cuenta: 6 h sin robot en Flow; lo que falta pasa a mano
    const hours = 6;
    require('../lib/settings').save({ flowCooldownUntil: Date.now() + hours * 3600000 });
    store.log(job, worker, `🛡️ Google Flow bloqueó el envío automático. ${hours} h sin robot en Flow para proteger la cuenta: lo que falta pasa a mano.`);
    require('../lib/notify').send('🛡️ Flow bloqueó al robot', `${job.title}: lo que falta se hace a mano en Flow (${hours} h sin robot).`, { priority: 4, tags: 'shield' });
    const key = worker === 'frames' ? 'frameStatus' : 'clipStatus';
    return manual(job, worker, job.clips.filter((c) => ['pending', 'regen', 'manual'].includes(c[key]) && !c.skip));
  }
  store.log(job, worker, '⛔ Flow pide algo que no puedo hacer: ' + why);
  store.setWorker(job, worker, { state: 'waiting_you', action: '⛔ ' + why + ' — resuélvelo en el Chrome del avatar y pulsa "Continuar".' });
  return 'wait';
}

module.exports = { robotAllowed, shareFrames, runFrames, runClips, clipPromptFor, frameInputs, lessonsFile, operatorPrompt, estimateClipCredits, bottleImage, staged };
