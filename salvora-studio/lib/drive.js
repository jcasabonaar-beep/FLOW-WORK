// ☁️ Copia los vídeos terminados a Google Drive (a través de "Google Drive para ordenador"), con la misma estructura:
//   <Mi unidad>/<subcarpeta, p. ej. Salvora/Vídeos terminados>/<Avatar>/Vídeos/N-D-M-YYYY.mp4
//   <Mi unidad>/<subcarpeta>/<Avatar>/N-D-M-YYYY_portada.jpg, _texto.txt
const fs = require('fs');
const path = require('path');
const store = require('./store');
const { get: settings, save: saveSettings } = require('./settings');

// Busca dónde ha montado Windows tu Google Drive
function detect() {
  const out = [];
  for (const d of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
    for (const sub of ['Mi unidad', 'My Drive']) {
      const p = `${d}:\\${sub}`;
      try { if (fs.existsSync(p)) out.push(p); } catch {}
    }
  }
  return out;
}

function folder() {
  const s = settings();
  return s.driveFolder ? path.join(s.driveFolder, s.driveSubfolder || path.join('Salvora', 'Vídeos terminados')) : null;
}
function avatarDir(av, sub) {
  const f = folder();
  if (!f || !av) return null;
  const d = path.join(f, require('./output').folderName(av));
  return sub ? path.join(d, sub) : d;
}

// Copia el vídeo ya guardado (mismo nombre que en el escritorio). Si ya estaba, lo sustituye.
function upload(job) {
  const root = settings().driveFolder;
  if (!root) return null;
  if (!fs.existsSync(root)) throw new Error(`No encuentro tu Google Drive en ${root} (¿está abierto Google Drive para ordenador?)`);
  const av = require('./avatars').get(job);
  const base = avatarDir(av);
  const vids = avatarDir(av, 'Vídeos');
  fs.mkdirSync(vids, { recursive: true });
  const name = job.finalName;
  fs.copyFileSync(path.join(store.jobDir(job.id), job.output), path.join(vids, name + '.mp4'));
  const k = job.kit || {};
  if (k.cover && fs.existsSync(path.join(store.jobDir(job.id), k.cover))) fs.copyFileSync(path.join(store.jobDir(job.id), k.cover), path.join(base, name + '_portada.jpg'));
  if (k.coverAlt && fs.existsSync(path.join(store.jobDir(job.id), k.coverAlt))) fs.copyFileSync(path.join(store.jobDir(job.id), k.coverAlt), path.join(base, name + '_portada_alt.jpg'));
  if (k.caption) fs.writeFileSync(path.join(base, name + '_texto.txt'), require('./kit').driveText(k, av));
  job.driveDir = base;
  return name;
}

module.exports = { settings, saveSettings, detect, folder, avatarDir, upload };
