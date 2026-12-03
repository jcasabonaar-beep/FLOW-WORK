// 💾 Dónde se guardan los vídeos terminados (igual que en el chat):
//   <Vídeos terminados>/<Avatar>/Vídeos/N-D-M-YYYY.mp4   ← solo los vídeos
//   <Vídeos terminados>/<Avatar>/N-D-M-YYYY_portada.jpg, _texto.txt
// N = número del vídeo de ese avatar ese día (1-5) · fecha = el día en que se hizo el vídeo.
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('./store');
const avatars = require('./avatars');
const settings = require('./settings');

// Escritorio del usuario (en Windows puede estar dentro de OneDrive)
function desktop() {
  const h = os.homedir();
  const c = [path.join(h, 'Desktop'), path.join(h, 'Escritorio'), path.join(h, 'OneDrive', 'Desktop'), path.join(h, 'OneDrive', 'Escritorio')];
  return c.find((p) => fs.existsSync(p)) || path.join(h, 'Desktop');
}
function root() {
  const s = settings.get().outputRoot;
  return s && s.trim() ? s.trim() : path.join(desktop(), 'Salvora', 'Vídeos terminados');
}
// Carpeta del avatar: "Emily", "Loretta" (como las que ya tienes)
function folderName(av) { return (av && (av.folderName || String(av.displayName || av.id).split(/\s+/)[0])) || 'Avatar'; }

const dateTag = (t) => { const d = new Date(t || Date.now()); return `${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}`; };

// Siguiente número libre del día para este avatar (mira el escritorio y, si está, la carpeta de Drive)
function nextName(av, when, extraDirs = []) {
  const tag = dateTag(when);
  const dirs = [path.join(root(), folderName(av), 'Vídeos'), ...extraDirs].filter((d) => fs.existsSync(d));
  const taken = dirs.flatMap((d) => fs.readdirSync(d)).map((f) => f.match(new RegExp(`^(\\d+)-${tag.replace(/-/g, '\\-')}\\.mp4$`))).filter(Boolean).map((m) => +m[1]);
  return `${(taken.length ? Math.max(...taken) : 0) + 1}-${tag}`;
}

function save(job) {
  const av = avatars.get(job);
  const base = path.join(root(), folderName(av));
  const vids = path.join(base, 'Vídeos');
  fs.mkdirSync(vids, { recursive: true });
  // Si se rehace un video ya guardado, se sustituye con el mismo nombre (no gasta un número nuevo)
  const name = job.finalName && job.finalAbs && fs.existsSync(path.dirname(job.finalAbs)) ? job.finalName : nextName(av, job.createdAt, [require('./drive').avatarDir(av, 'Vídeos')].filter(Boolean));
  const src = path.join(store.jobDir(job.id), job.output);
  const mp4 = path.join(vids, name + '.mp4');
  fs.copyFileSync(src, mp4);
  const k = job.kit || {};
  if (k.cover && fs.existsSync(path.join(store.jobDir(job.id), k.cover))) fs.copyFileSync(path.join(store.jobDir(job.id), k.cover), path.join(base, name + '_portada.jpg'));
  if (k.coverAlt && fs.existsSync(path.join(store.jobDir(job.id), k.coverAlt))) fs.copyFileSync(path.join(store.jobDir(job.id), k.coverAlt), path.join(base, name + '_portada_alt.jpg'));
  if (k.caption) fs.writeFileSync(path.join(base, name + '_texto.txt'), require('./kit').driveText(k, av));
  // Copia dentro de la app (para el panel: 🎬 Terminados)
  const local = path.join(store.ROOT, require('../config.json').outputDir || 'Videos completos', folderName(av));
  fs.mkdirSync(local, { recursive: true });
  fs.copyFileSync(src, path.join(local, name + '.mp4'));
  return { name, dir: base, abs: mp4, file: `${require('../config.json').outputDir || 'Videos completos'}/${folderName(av)}/${name}.mp4` };
}

module.exports = { root, desktop, folderName, nextName, save, dateTag };
