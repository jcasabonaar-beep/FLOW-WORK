// 🩺 Estado del sistema: comprueba que todo lo que usan los trabajadores está instalado y conectado (sin gastar créditos)
const fs = require('fs');
const { exec } = require('./ff');
const chrome = require('./chrome');
const settings = require('./settings');
const avatars = require('./avatars');
const config = require('../config.json');

const win = process.platform === 'win32';
const tryRun = (cmd, args, shell = win) => exec(cmd, args, { shell }).then((r) => (r.out || r.err).trim().split('\n')[0]).catch(() => null);

async function eleven() {
  const k = String(settings.get().elevenKey || '').trim();
  if (!k) return { ok: false, info: 'sin clave', fix: 'Pega tu clave de API de ElevenLabs en ⚙️ Ajustes → 🎙️ ElevenLabs.' };
  try {
    const c = await require('../workers/voice').credits();
    return { ok: true, info: c ? `${c.left.toLocaleString('es-ES')} créditos libres de ${c.limit.toLocaleString('es-ES')}` : 'conectada' };
  } catch (e) { return { ok: false, info: e.message.slice(0, 80), fix: 'Revisa la clave en ⚙️ Ajustes (o que tenga permiso de Voice Changer y Usuario).' }; }
}

async function check() {
  const s = settings.get();
  const [ff, py, whisper, sf, ytdlp, claude, el] = await Promise.all([
    tryRun('ffmpeg', ['-version']), tryRun('python', ['--version']), tryRun('python', ['-c', 'import faster_whisper; print("ok")'], false),
    tryRun('python', ['-c', 'import numpy; print("ok")'], false),
    tryRun('yt-dlp', ['--version']), tryRun(config.claudeCmd || 'claude', ['--version']), eleven(),
  ]);
  const chromes = await Promise.all(avatars.list().map(async (av) => {
    const live = await chrome.alive(avatars.chromePort(av));
    return { name: `Chrome de ${av.displayName} (puerto ${avatars.chromePort(av)})`, ok: live, info: live ? 'abierto y conectado' : 'cerrado (se abre solo cuando hace falta)', soft: true };
  }));
  // Extensiones instaladas en el Chrome de cada avatar (Flow avisa de que las que modifican la página dan problemas)
  const exts = avatars.list().map((av) => {
    const dir = require('path').join(avatars.chromeProfile(av), 'Default', 'Extensions');
    let list = [];
    try { list = fs.readdirSync(dir).filter((x) => x !== 'Temp'); } catch {}
    const names = list.map((id) => {
      try {
        const v = fs.readdirSync(require('path').join(dir, id))[0];
        const m = JSON.parse(fs.readFileSync(require('path').join(dir, id, v, 'manifest.json'), 'utf8'));
        return /^__MSG_/.test(m.name || '') ? id : m.name;
      } catch { return id; }
    });
    return { name: `Extensiones en el Chrome de ${av.displayName}`, ok: !names.length, info: names.length ? names.join(', ') : 'ninguna', fix: 'Abre el Chrome de ese avatar → chrome://extensions y quita las que no hagan falta (Flow avisa de que las extensiones que modifican la página causan problemas).' };
  });
  const drive = s.driveFolder ? fs.existsSync(s.driveFolder) : null;
  const out = require('./output').root();
  return [
    { name: 'Claude Code', ok: !!claude, info: claude, fix: 'Instala Claude Code y entra con tu cuenta (claude en una terminal).' },
    { name: 'ffmpeg (montaje)', ok: !!ff, info: ff && ff.split(' ').slice(0, 3).join(' '), fix: 'winget install ffmpeg y reinicia el PC.' },
    { name: 'Python', ok: !!py, info: py, fix: 'Instala Python desde python.org (marca "Add to PATH").' },
    { name: 'Transcripción (faster-whisper)', ok: !!whisper, info: whisper ? 'instalada' : null, fix: 'Ejecuta instalar.bat otra vez.' },
    { name: 'Mezcla de voz (numpy)', ok: !!sf, info: sf ? 'instalada' : null, fix: 'Ejecuta instalar.bat otra vez.' },
    { name: 'yt-dlp (descargar reels)', ok: !!ytdlp, info: ytdlp, fix: 'Ejecuta instalar.bat otra vez.' },
    { name: 'ElevenLabs (voz de los avatares)', ...el },
    ...chromes,
    ...exts,
    { name: 'Carpeta de vídeos terminados', ok: true, info: out },
    { name: 'Google Drive', ok: drive === true, info: drive === null ? 'sin configurar' : drive ? s.driveFolder : `no encuentro ${s.driveFolder}`, fix: drive === null ? 'Configúralo en ⚙️ Ajustes → ☁️ Google Drive.' : 'Abre Google Drive para ordenador.', soft: drive === null },
    { name: 'Avisos al móvil', ok: !!s.ntfyTopic, info: s.ntfyTopic ? 'activados' : 'desactivados', fix: 'Configúralos en ⚙️ Ajustes → 📱 Avisos.', soft: true },
  ];
}

async function updateYtdlp() {
  return exec('python', ['-m', 'pip', 'install', '-U', '--quiet', 'yt-dlp'], { shell: win }).then(() => true).catch(() => false);
}

module.exports = { check, updateYtdlp };
