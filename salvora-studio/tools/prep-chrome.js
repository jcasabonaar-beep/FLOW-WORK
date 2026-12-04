// Prepara el perfil de Chrome de cada avatar: las descargas van a salvora-studio/downloads/<avatar> sin preguntar
// Uso: node tools/prep-chrome.js            (todos los avatares)
//      node tools/prep-chrome.js emily      (solo uno)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function prep(id) {
  const prof = path.join(ROOT, `chrome-profile-${id}`, 'Default');
  const downloads = path.join(ROOT, 'downloads', id);
  fs.mkdirSync(prof, { recursive: true });
  fs.mkdirSync(downloads, { recursive: true });
  const file = path.join(prof, 'Preferences');
  let prefs = {};
  try { prefs = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  prefs.download = { ...(prefs.download || {}), default_directory: downloads, prompt_for_download: false, directory_upgrade: true };
  prefs.savefile = { default_directory: downloads };
  prefs.profile = { ...(prefs.profile || {}), name: `Salvora · ${id}` };
  // Flow descarga una imagen tras otra: sin este permiso Chrome bloquea las descargas a partir de la segunda
  // ("Este sitio intenta descargar varios archivos") y el robot no ve el aviso
  const cs = ((prefs.profile.content_settings ||= {}).exceptions ||= {});
  const auto = (cs.automatic_downloads ||= {});
  for (const site of ['https://labs.google:443,*', 'https://storage.googleapis.com:443,*']) auto[site] = { ...(auto[site] || {}), setting: 1, last_modified: '13380000000000000' };
  prefs.profile.default_content_setting_values = { ...(prefs.profile.default_content_setting_values || {}), automatic_downloads: 1 };
  fs.writeFileSync(file, JSON.stringify(prefs));
  return downloads;
}

function all() {
  const dir = path.join(ROOT, 'avatars');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'kit.json'))) : [];
}

if (require.main === module) {
  const want = process.argv[2] ? [process.argv[2]] : all();
  for (const id of want) console.log(`Perfil de Chrome de ${id} listo. Descargas en: ${prep(id)}`);
}

module.exports = { prep, all };
