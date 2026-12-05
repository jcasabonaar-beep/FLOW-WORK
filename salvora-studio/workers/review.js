// ✅ REVISIÓN AUTOMÁTICA antes de dar el vídeo por bueno (lista en verde/rojo en el panel)
// - El guion final (transcripción) coincide con el adaptado · sin claims de salud ni otras marcas
// - Venta: el bote 20+ s en pantalla y "Search Salvora on Amazon" dicho 2 veces · Crecimiento: "Comment YES" + seguir
// - El hook habla en el primer segundo · ningún texto quemado de Flow, mano de más ni persona extra · algo de EE. UU. en plano
// - La voz del avatar suena en todo el vídeo · marca "syntheticperformer" y rótulo de lugar
const fs = require('fs');
const path = require('path');
const store = require('../lib/store');
const claude = require('../lib/claude');
const avatars = require('../lib/avatars');
const config = require('../config.json');
const { exec, ffmpeg, duration } = require('../lib/ff');

const norm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']/g, '');
const words = (t) => String(t || '').split(/\s+/).map(norm).filter(Boolean);
const NUM = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 20: 'twenty', 30: 'thirty' };

// Parecido entre lo que debía decir y lo que dice (LCS de palabras / palabras esperadas)
function similarity(expected, heard) {
  const a = expected.map((w) => NUM[w] || w), b = heard.map((w) => NUM[w] || w);
  if (!a.length) return 1;
  const dp = Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]); prev = tmp; }
  }
  return dp[b.length] / a.length;
}

const CLAIMS = /\b(cures?|cured|curing|treats?|treatment|heals?|eliminat\w*|melts? (away|off)|burns? (fat|belly)|detox\w*|guarantee\w*|lose \w+ (pounds|lbs|kilos)|weight loss|lower(s|ed)? (your |my )?(cortisol|blood|sugar)|diabet\w*|thyroid|blood (sugar|pressure)|liver|ozempic|wegovy|metformin|xanax|zoloft|prescription|medication)\b/i;
const BRANDS = /\b(ashwagandha by|goli|olly|nature made|nature's bounty|gaia|thorne|amazon basics)\b/i;

async function visualCheck(job, file, av) {
  const dir = store.jobDir(job.id);
  const sheet = path.join(dir, 'edit', 'review_sheet.jpg');
  const dur = await duration(file);
  const fps = Math.max(0.2, 12 / Math.max(1, dur));
  await ffmpeg(['-i', file, '-vf', `fps=${fps.toFixed(3)},scale=270:-2,tile=6x2:padding=4`, '-frames:v', '1', '-q:v', '3', sheet]);
  const out = path.join(dir, 'edit', 'review_visual.json');
  if (fs.existsSync(out)) fs.unlinkSync(out);
  const ref = avatars.sheet(av);
  const prompt = `You are the final quality reviewer of a vertical reel BEFORE subtitles are added. The image ${sheet} shows 12 moments of the whole video in order (left to right, top to bottom).${ref ? ` The woman must always be the same as in ${ref}.` : ''}
Check and answer strictly (only clear problems a viewer would notice count):
- "text": true if there are burned-in subtitles, captions or invented words on screen (ignore real labels like the Salvora bottle, and the small typewriter location text at the bottom-left of the first frames).
- "hands": true if any frame shows an extra hand/arm or deformed hands.
- "people": true if a second person appears who should not be there.
- "sameWoman": true if it is clearly the same woman with the same outfit in every frame where she appears.
- "us": true if at least one clearly American element is visible somewhere (US flag, American kitchen, US store).
- "hookAction": true if the FIRST frame (top-left) already shows the action happening (something being poured, thrown, cut, held up to the camera, a strong expression), false if it is a static, calm or empty start.
- "floating": true if any frame shows an object floating in the air with no hand holding it or something passing through another object.
${job.videoType === 'venta' ? '- "bottle": true if the Salvora bottle (white, green lid, green SALVORA label) is clearly visible and readable in the frames of the end of the video.\n' : ''}- "notes": one short sentence in Spanish with what you saw wrong (or "").
Read the image with the Read tool and write ${out} as JSON with those keys. Only Read and Write.`;
  await claude.run({ job, worker: 'review', prompt, tools: ['Read', 'Write'] });
  return JSON.parse(fs.readFileSync(out, 'utf8'));
}

async function run(job) {
  const dir = store.jobDir(job.id);
  const av = avatars.get(job) || {};
  const final = path.join(dir, job.output);
  const items = [];
  const add = (key, label, ok, info, soft) => items.push({ key, label, ok, info: info || '', soft: !!soft });
  store.setWorker(job, 'review', { action: 'Transcribiendo el vídeo final…' });

  // 1) Guion final vs adaptado + hook en el primer segundo
  const expected = job.clips.filter((c) => !c.skip && c.clip).map((c) => c.line).join(' ');
  let heard = null;
  try {
    const out = path.join(dir, 'edit', 'final_words.json');
    await exec('python', [path.join(store.ROOT, 'tools', 'transcribe.py'), final, out, 'en']);
    heard = JSON.parse(fs.readFileSync(out, 'utf8'));
  } catch (e) {
    store.log(job, 'review', '⚠️ No pude transcribir el vídeo final (¿falta faster-whisper?): ' + e.message.slice(0, 100));
  }
  const text = heard ? heard.map((w) => w.w).join(' ') : '';
  if (heard) {
    const sim = similarity(words(expected), words(text));
    add('script', 'El guion final coincide con el adaptado', sim >= 0.85, `${Math.round(sim * 100)} % de las palabras`);
    const first = heard[0];
    add('hook', 'El hook empieza a hablar en el primer segundo', !!first && first.s <= 1.0, first ? `primera palabra a los ${first.s.toFixed(2)} s` : 'no se oye voz');
    // La voz suena en todo el vídeo: ningún hueco largo sin palabras (salvo el final)
    let gap = 0;
    for (let i = 1; i < heard.length; i++) gap = Math.max(gap, heard[i].s - heard[i - 1].e);
    add('voicegap', 'La voz suena seguida (sin aire muerto)', gap < 1.4, `hueco más largo: ${gap.toFixed(1)} s`);

    // 🔎 Revisión estricta (5/12): lo que Jaime no tiene que encontrar él
    // a) Cada clip dice su frase (Flow a veces cambia una palabra: "meet" por "miss", "two egg"…)
    let cw = {};
    try { cw = JSON.parse(fs.readFileSync(path.join(dir, 'edit', 'clip_words.json'), 'utf8')); } catch {}
    const bad = [];
    const used = job.clips.filter((c) => !c.skip && c.clip);
    for (const c of used) {
      const key = Object.keys(cw).find((k) => k.replace(/\\/g, '/').endsWith(c.clip.replace(/\\/g, '/')));
      const ws = key ? cw[key] : null;
      if (!ws || !ws.length) continue;
      const sc = similarity(words(c.line), words(ws.map((w) => w.w).join(' ')));
      if (sc < 0.9) bad.push(`clip ${c.n} (${Math.round(sc * 100)} %)`);
    }
    add('clipLines', 'Cada clip dice su frase entera y bien', !bad.length, bad.length ? 'revisar/rehacer: ' + bad.join(', ') : '');
    // b) Ninguna palabra cortada al final de un clip: la última palabra de cada frase se oye en el vídeo final
    const fw = heard.map((w) => norm(w.w));
    const close = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4))));
    let pos = 0;
    const cut = [];
    for (const c of used) {
      const lw = words(c.line);
      const last = lw[lw.length - 1];
      if (!last) continue;
      let found = -1;
      for (let i = pos; i < Math.min(fw.length, pos + lw.length + 12); i++) { if (close(fw[i], last)) { found = i; break; } }
      if (found < 0) { cut.push(`clip ${c.n}: "${last}"`); pos = Math.min(fw.length, pos + Math.max(0, lw.length - 2)); } else pos = found + 1;
    }
    add('lastWords', 'Ninguna palabra cortada al final de cada frase', !cut.length, cut.length ? 'no se oye entera: ' + cut.join(', ') : '');
  } else {
    add('script', 'El guion final coincide con el adaptado', null, 'sin transcripción');
  }

  // 2) Reglas de la agencia sobre el texto
  const lines = job.clips.filter((c) => !c.skip).map((c) => c.line).join(' ');
  const claim = lines.match(CLAIMS);
  const literal = (job.notes || []).some((n) => /claim literal/i.test(n));
  add('claims', 'Sin promesas de salud, medicamentos ni otras marcas', !claim && !BRANDS.test(lines), claim ? `dice "${claim[0]}"${literal ? ' (claim literal pedido por ti)' : ''}` : '');
  const T = (text || lines).toLowerCase();
  if (job.videoType === 'venta') {
    const searches = (T.match(/salvora on amazon/g) || []).length;
    add('amazon', '"Search Salvora on Amazon" dicho 2 veces', searches >= 2, `${searches} vez/veces`);
    const ia = T.indexOf('amazon'), ib = T.lastIndexOf('bio');
    add('link', 'El link (bio) va al final, después de Amazon', ib > ia && ia >= 0, ib < 0 ? 'no menciona el link' : '');
    // Bote en pantalla: suma de la duración final de los clips con bote
    const rs = Number((av.montage || {}).restSpeed ?? (config.edit || {}).speed ?? 1) || 1;
    let secs = 0;
    for (const c of job.clips.filter((x) => x.bottle && !x.skip && x.clip)) { try { secs += (await duration(path.join(dir, c.clip))) / rs; } catch {} }
    add('bottle', 'El bote de Salvora en pantalla 20+ s', secs >= 20, `≈ ${secs.toFixed(0)} s`);
  } else {
    add('cta', 'CTA de crecimiento: "Comment YES" + seguir', /comment\W+(yes|yeah|yea)\b/.test(T) && /follow/.test(T), '');
  }

  // 3) Revisión visual (sin subtítulos: el montaje antes de los textos)
  store.setWorker(job, 'review', { action: '👀 Mirando el vídeo: texto quemado, manos, personas, EE. UU.…' });
  const joined = fs.readdirSync(path.join(dir, 'edit')).find((f) => /^joined\.mp4$/.test(f));
  try {
    const v = await visualCheck(job, path.join(dir, 'edit', joined || path.basename(job.output)), av);
    add('flowtext', 'Ningún texto quemado de Flow', v.text === false, v.text ? v.notes : '');
    add('hands', 'Ninguna mano de más', v.hands === false, v.hands ? v.notes : '');
    add('people', 'Ninguna persona extra', v.people === false, v.people ? v.notes : '');
    add('same', 'La misma avatar y ropa en todo el vídeo', v.sameWoman !== false, v.sameWoman === false ? v.notes : '', true);
    add('us', 'Elemento de EE. UU. visible', v.us !== false, v.us === false ? 'no se ve bandera ni nada americano' : '', true);
    add('hookAction', 'El hook enseña la acción desde el primer fotograma', v.hookAction !== false, v.hookAction === false ? 'el primer plano empieza quieto' : '');
    add('physics', 'Nada flota ni atraviesa objetos', v.floating !== true, v.floating ? v.notes : '');
    if (job.videoType === 'venta' && v.bottle === false) { const b = items.find((x) => x.key === 'bottle'); if (b) { b.ok = false; b.info += ' · no se lee la etiqueta'; } }
  } catch (e) {
    add('visual', 'Revisión visual', null, 'no pude hacerla: ' + e.message.slice(0, 80));
  }

  // 4) Voz del avatar, marca y rótulo
  add('voice', `Voz del avatar (${(av.voice && av.voice.elevenVoiceName) || 'ElevenLabs'})`, !!job.voiceDone, job.voiceDone ? '' : 'se quedó con la voz de Flow (falta la clave o la voz en ⚙️ Ajustes)');
  add('mark', 'Marca "syntheticperformer" en todo el vídeo', !!(config.watermark && config.watermark.text), '', true);
  add('loc', 'Rótulo de lugar y hora en los primeros segundos', !!(av.location && av.location.city && (config.location || {}).enabled !== false), '', true);

  // Todo directo: lo que se puede arreglar solo, se intenta UNA vez (la voz)
  if (job.auto && !job.voiceDone && !job.reviewRetried && require('../lib/settings').get().elevenKey) {
    job.reviewRetried = true;
    store.log(job, 'review', '🔁 Falta la voz del avatar: lo intento una vez más');
    try { await require('./voice').run(job); return run(job); } catch (e) { store.log(job, 'review', '⚠️ ' + e.message.slice(0, 150)); }
  }

  const fails = items.filter((x) => x.ok === false && !x.soft);
  job.review = { ok: fails.length === 0, items, at: Date.now() };
  store.log(job, 'review', fails.length ? `❌ Revisión: ${fails.map((x) => x.label).join(' · ')}` : '✅ Revisión automática: todo en verde');
  store.save(job);
  return fails.length ? 'warn' : 'ok';
}

module.exports = { run, similarity };
