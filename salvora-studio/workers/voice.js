// 🗣️ VOZ: pone la voz fija del avatar con ElevenLabs (por API) sobre el audio del vídeo ya montado.
// 1) audio del montaje → 2) limpieza gratis con ffmpeg (o Voice Isolator si lo activas) → 3) Voice Changer con la voz del avatar
// → 4) mezcla con los sonidos del vídeo (mix_voice.py) → 5) −14 LUFS en dos pasadas → 6) vídeo final con la voz nueva
const fs = require('fs');
const path = require('path');
const store = require('../lib/store');
const settings = require('../lib/settings');
const avatars = require('../lib/avatars');
const config = require('../config.json');
const { exec, ffmpeg, duration } = require('../lib/ff');

const API = 'https://api.elevenlabs.io/v1';
const key = () => String(settings.get().elevenKey || process.env.ELEVENLABS_API_KEY || '').trim();

async function post(url, form) {
  const r = await fetch(url, { method: 'POST', headers: { 'xi-api-key': key() }, body: form });
  if (!r.ok) {
    let msg = '';
    try { msg = JSON.stringify(await r.json()).slice(0, 300); } catch { msg = r.statusText; }
    throw new Error(`ElevenLabs respondió ${r.status}: ${msg}`);
  }
  const buf = Buffer.from(await r.arrayBuffer());
  return { buf, cost: Number(r.headers.get('character-cost') || r.headers.get('x-character-count') || 0) || null };
}

const fileBlob = (file, type) => new Blob([fs.readFileSync(file)], { type });

// Créditos que quedan (para el panel de Ajustes)
async function credits() {
  if (!key()) return null;
  try {
    const r = await fetch(`${API}/user/subscription`, { headers: { 'xi-api-key': key() } });
    if (!r.ok) return { error: `ElevenLabs respondió ${r.status}` };
    const j = await r.json();
    return { used: j.character_count, limit: j.character_limit, left: j.character_limit - j.character_count, tier: j.tier };
  } catch (e) { return { error: e.message }; }
}

// Comprueba que la clave funciona y que la voz existe en esa cuenta
async function checkVoice(voiceId) {
  const r = await fetch(`${API}/voices/${voiceId}`, { headers: { 'xi-api-key': key() } });
  if (!r.ok) throw new Error(r.status === 401 ? 'La clave de ElevenLabs no es válida (⚙️ Ajustes)' : `La voz ${voiceId} no está en esta cuenta de ElevenLabs (${r.status})`);
  return (await r.json()).name;
}

async function loudnorm(input, output, lufs) {
  // Dos pasadas: mide y luego aplica (una sola pasada se queda en −15/−16)
  const { err } = await exec('ffmpeg', ['-hide_banner', '-i', input, '-af', `loudnorm=I=${lufs}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-']);
  const m = err.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!m) { await ffmpeg(['-i', input, '-af', `loudnorm=I=${lufs}:TP=-1.5`, '-ar', '48000', output]); return; }
  const j = JSON.parse(m[0]);
  await ffmpeg(['-i', input, '-af', `loudnorm=I=${lufs}:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`, '-ar', '48000', output]);
}

async function run(job) {
  const av = avatars.get(job);
  const V = config.voice || {};
  const vid = av && av.voice && av.voice.elevenVoiceId;
  if (!vid) { store.setWorker(job, 'voice', { action: '⚠️ Este avatar no tiene voz de ElevenLabs en su kit: el vídeo se queda con la voz de Flow' }); store.log(job, 'voice', '⚠️ Sin voz de ElevenLabs en el kit'); job.voiceDone = false; store.save(job); return 'warn'; }
  if (!key()) { store.setWorker(job, 'voice', { action: '⚠️ Falta la clave de ElevenLabs (⚙️ Ajustes): el vídeo se queda con la voz de Flow' }); store.log(job, 'voice', '⚠️ Falta la clave de API de ElevenLabs'); job.voiceDone = false; store.save(job); return 'warn'; }

  const dir = store.jobDir(job.id);
  const vdir = path.join(dir, 'voice');
  fs.mkdirSync(vdir, { recursive: true });
  const src = path.join(dir, job.outputNoVoice || job.output);
  job.outputNoVoice = job.outputNoVoice || job.output;
  const orig = path.join(vdir, 'orig.wav'), clean = path.join(vdir, 'clean.wav'), el = path.join(vdir, 'eleven.wav'), mix = path.join(vdir, 'mix.wav'), norm = path.join(vdir, 'mix_norm.wav');

  store.setWorker(job, 'voice', { action: `Comprobando la voz "${av.voice.elevenVoiceName || vid}" en ElevenLabs…` });
  const name = await checkVoice(vid);
  store.log(job, 'voice', `🎙️ Voz del avatar: ${name}`);

  // 1-2) Audio del montaje y limpieza
  await ffmpeg(['-i', src, '-vn', '-ac', '1', '-ar', '44100', orig]);
  const secs = await duration(orig);
  let isoCost = 0;
  // Fondo de cocina real que deja preparado el Editor: con él no hace falta el Voice Isolator
  const ambFile = `${src}.amb.wav`;
  const hasAmb = fs.existsSync(ambFile);
  const usedIso = !hasAmb && !!(settings.get().useIsolator ?? V.useIsolator);
  const isoFile = path.join(vdir, 'iso.mp3');
  const isoFresh = fs.existsSync(isoFile) && fs.statSync(isoFile).mtimeMs > fs.statSync(src).mtimeMs && fs.statSync(isoFile).size > 1000;
  if (usedIso && isoFresh) {
    // Ya se limpió este mismo montaje (p. ej. falló el paso siguiente): no se paga dos veces
    await ffmpeg(['-i', isoFile, '-ac', '1', '-ar', '44100', clean]);
    store.log(job, 'voice', '♻️ Uso la voz ya limpiada antes (no gasto créditos otra vez)');
  } else if (usedIso) {
    store.setWorker(job, 'voice', { action: '🧹 Limpiando la voz con Voice Isolator…' });
    const fd = new FormData();
    fd.append('audio', fileBlob(orig, 'audio/wav'), 'orig.wav');
    const r = await post(`${API}/audio-isolation`, fd);
    fs.writeFileSync(path.join(vdir, 'iso.mp3'), r.buf);
    await ffmpeg(['-i', path.join(vdir, 'iso.mp3'), '-ac', '1', '-ar', '44100', clean]);
    isoCost = r.cost || Math.round(secs * (V.creditsPerSecond || 17));
  } else {
    await ffmpeg(['-i', orig, '-af', 'highpass=f=80,lowpass=f=12000,afftdn=nf=-25', '-ac', '1', '-ar', '44100', clean]);
  }

  // 3) Voice Changer (Speech to Speech)
  // Al Voice Changer va SIEMPRE el audio original con una limpieza suave, nunca la voz del Isolator:
  // la voz aislada trae artefactos y el cambio de voz los vuelve metálicos. El Isolator solo sirve
  // para separar los sonidos de cocina en la mezcla.
  const stsIn = path.join(vdir, 'sts_in.wav');
  // Sin quitar ruido aquí (ElevenLabs ya lo quita con remove_background_noise): el filtro de ruido se comía las "s" ("yes" → "yeff")
  await ffmpeg(['-i', orig, '-af', 'highpass=f=60', '-ac', '1', '-ar', '44100', stsIn]);
  store.setWorker(job, 'voice', { action: `🗣️ Cambiando la voz a ${name} (${secs.toFixed(0)} s)…` });
  const fd = new FormData();
  fd.append('audio', fileBlob(stsIn, 'audio/wav'), 'clean.wav');
  fd.append('model_id', V.model || 'eleven_english_sts_v2');
  fd.append('remove_background_noise', String(V.removeBackgroundNoise !== false && (av.voice.removeBackgroundNoise !== false)));
  // Estabilidad alta y sin "speaker boost": menos "gallos" (saltos bruscos de tono) en la voz convertida
  fd.append('voice_settings', JSON.stringify({ stability: V.stability ?? 0.85, similarity_boost: V.similarity ?? 0.8, style: 0, use_speaker_boost: V.speakerBoost ?? false }));
  // pcm_44100 solo existe en el plan Pro de ElevenLabs: se pide el mejor mp3 que permita el plan
  let r;
  for (const fmt of [V.outputFormat || 'mp3_44100_192', 'mp3_44100_128']) {
    try { r = await post(`${API}/speech-to-speech/${vid}?output_format=${fmt}`, fd); break; }
    catch (e) { if (!/403|output_format|subscription/i.test(String(e.message || e)) || fmt === 'mp3_44100_128') throw e; store.log(job, 'voice', `ℹ️ Tu plan de ElevenLabs no permite ${fmt}: pruebo con otro formato`); }
  }
  fs.writeFileSync(path.join(vdir, 'eleven.mp3'), r.buf);
  await ffmpeg(['-i', path.join(vdir, 'eleven.mp3'), '-ac', '1', '-ar', '44100', el]);
  const cost = (r.cost || Math.round(secs * (V.creditsPerSecond || 17))) + isoCost;

  // 4-5) Mezcla con los sonidos y volumen
  store.setWorker(job, 'voice', { action: '🎚️ Mezclando la voz nueva con los sonidos del vídeo…' });
  await exec('python', [path.join(store.ROOT, 'tools', 'mix_voice.py'), orig, clean, el, mix, ...(hasAmb ? ['--amb', ambFile] : usedIso ? ['--iso'] : [])]);
  await loudnorm(mix, norm, V.lufs || -14);

  // 6) Vídeo con la voz nueva
  const out = `edit/final_voz_${Date.now()}.mp4`;
  await ffmpeg(['-i', src, '-i', norm, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', path.join(dir, out)]);
  for (const f of fs.readdirSync(path.join(dir, 'edit'))) if (/^final_voz_.*\.mp4$/.test(f) && `edit/${f}` !== out) { try { fs.unlinkSync(path.join(dir, 'edit', f)); } catch {} }
  job.output = out;
  job.outputV = Date.now();
  job.voiceDone = true;
  job.cost = job.cost || { flow: 0, eleven: 0, flowItems: [] };
  job.cost.eleven = (job.cost.eleven || 0) + cost;
  store.log(job, 'voice', `✅ Voz de ${name} puesta (${secs.toFixed(1)} s · ~${cost} créditos de ElevenLabs)`);
  store.save(job);
  return 'ok';
}

module.exports = { run, credits, checkVoice };
