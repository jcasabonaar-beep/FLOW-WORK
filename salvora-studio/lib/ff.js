// Ayudantes de ffmpeg / ffprobe
const { spawn } = require('child_process');

function exec(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, ...opts });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', reject);
    p.on('close', (code) => code === 0 ? resolve({ out, err }) : reject(new Error(`${cmd} falló (${code}): ${err.slice(-1500)}`)));
  });
}

const ffmpeg = (args, opts) => exec('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], opts);

async function duration(file) {
  const { out } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  return parseFloat(out.trim());
}

// Fotogramas por segundo del vídeo (los clips de Flow van a 24)
async function fpsOf(file) {
  try {
    const { out } = await exec('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', file]);
    const [a, b] = out.trim().split('/').map(Number);
    const f = b ? a / b : a;
    return f > 5 && f < 121 ? f : 24;
  } catch { return 24; }
}

async function hasAudio(file) {
  const { out } = await exec('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]);
  return out.trim().length > 0;
}

// Devuelve [inicioVoz, finVoz] en segundos usando silencedetect
// Tramos en silencio del audio: [{ s, e }]
async function silences(file, noise = '-34dB', minSil = 0.25) {
  const dur = await duration(file);
  const { err } = await exec('ffmpeg', ['-hide_banner', '-i', file, '-af', `silencedetect=noise=${noise}:d=${minSil}`, '-f', 'null', '-']);
  const sil = [];
  let cur = null;
  for (const line of err.split('\n')) {
    let m = line.match(/silence_start: ([\d.]+)/);
    if (m) cur = { s: parseFloat(m[1]) };
    m = line.match(/silence_end: ([\d.]+)/);
    if (m && cur) { cur.e = parseFloat(m[1]); sil.push(cur); cur = null; }
  }
  if (cur) sil.push({ s: cur.s, e: dur });
  return sil;
}

async function speechBounds(file, noise = '-34dB', minSil = 0.25) {
  const dur = await duration(file);
  if (!(await hasAudio(file))) return [0, dur, dur];
  const sil = await silences(file, noise, minSil);
  let start = 0, end = dur;
  if (sil.length && sil[0].s <= 0.05) start = sil[0].e;
  const last = sil[sil.length - 1];
  if (last && last.e >= dur - 0.05 && last.s > start) end = last.s;
  return [start, end, dur];
}


// 🔊 Dónde se apaga DE VERDAD la voz después de una palabra (no el volumen total: con batidora, fuego o agua
// debajo, el volumen no distingue voz de ruido). Se mira solo la banda de la voz (300-3400 Hz), se compara con
// el nivel del fondo de ese mismo tramo y se da por terminada cuando lleva 200 ms por debajo del fondo + 4 dB.
// Devuelve el segundo (del archivo) en que acaba la voz, buscando entre from y from+maxAfter.
async function voiceEnd(file, from, maxAfter = 1.2) {
  const t0 = Math.max(0, from - 0.25);
  const len = 0.25 + maxAfter + 0.8;
  const chunks = [];
  await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', String(t0), '-t', String(len), '-i', file,
      '-vn', '-ac', '1', '-ar', '16000', '-af', 'highpass=f=300,lowpass=f=3400', '-f', 's16le', '-'], { windowsHide: true });
    p.stdout.on('data', (d) => chunks.push(d));
    p.on('error', reject);
    p.on('close', () => resolve());
  });
  const buf = Buffer.concat(chunks);
  const n = Math.floor(buf.length / 2);
  if (n < 1600) return from;
  const W = 320; // 20 ms
  const db = [];
  for (let i = 0; i + W <= n; i += W) {
    let sum = 0;
    for (let k = 0; k < W; k++) { const v = buf.readInt16LE((i + k) * 2); sum += v * v; }
    db.push(20 * Math.log10(Math.sqrt(sum / W) + 1));
  }
  const sorted = [...db].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.15)];
  const peak = sorted[Math.floor(sorted.length * 0.95)];
  const thr = Math.max(floor + 4, peak - 34);
  const startIdx = Math.max(0, Math.round((from - t0) / 0.02) - 5);
  const need = 10; // 200 ms seguidos por debajo
  let run = 0;
  for (let i = startIdx; i < db.length; i++) {
    run = db[i] < thr ? run + 1 : 0;
    if (run >= need) return t0 + (i - need + 1) * 0.02;
  }
  return Math.min(from + maxAfter, t0 + db.length * 0.02);
}

module.exports = { exec, ffmpeg, duration, hasAudio, speechBounds, silences, fpsOf, voiceEnd };
