// Mueve el último archivo descargado desde el Chrome de un avatar al destino indicado.
// Uso: node grab-latest.js "<destino>" [avatar]
//      Si es un .zip de Flow ("Download batch") y el destino es .mp4, saca los vídeos: <destino>_a.mp4, <destino>_b.mp4…
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const dest = process.argv[2];
const avatar = process.argv[3] || '';
if (!dest) { console.log('USO: node grab-latest.js <destino> [avatar]'); process.exit(1); }

const dirs = [path.join(ROOT, 'downloads', avatar), path.join(ROOT, 'tools', 'pw-output', avatar)].filter((d, i, a) => a.indexOf(d) === i);
const exts = /\.(png|jpe?g|webp|mp4|mov|webm|zip)$/i;
const since = Date.now() - 15 * 60 * 1000;

let best = null;
for (const d of dirs) {
  if (!fs.existsSync(d)) continue;
  const walk = (dir, depth) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      let st; try { st = fs.statSync(p); } catch { continue; }
      if (st.isDirectory() && depth < 2) walk(p, depth + 1);
      // Las capturas y registros del robot (page-*.png, console-*.log…) no son descargas de Flow
      else if (st.isFile() && exts.test(f) && !/\.crdownload$/.test(f) && !/^(page|snapshot|console|element)-/i.test(f) && st.mtimeMs > since && (!best || st.mtimeMs > best.t)) best = { p, t: st.mtimeMs };
    }
  };
  walk(d, 0);
}
if (!best) { console.log('NOFILE: no hay descargas recientes'); process.exit(0); }

fs.mkdirSync(path.dirname(dest), { recursive: true });
const srcExt = path.extname(best.p).toLowerCase();
const dstExt = path.extname(dest).toLowerCase();

if (srcExt === '.zip') {
  // Zip de Flow con las tomas de una fila: se descomprime con el tar de Windows 10+ / Linux
  const tmp = path.join(path.dirname(dest), '_unzip_' + Date.now());
  fs.mkdirSync(tmp, { recursive: true });
  execFileSync('tar', ['-xf', best.p, '-C', tmp]);
  const files = [];
  const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(mp4|png|jpe?g|webp)$/i.test(f)) files.push(p); } };
  walk(tmp);
  files.sort();
  const base = dest.replace(/\.[^.]+$/, '');
  const outs = files.map((f, i) => {
    const o = files.length === 1 ? dest : `${base}_${'abcdefgh'[i]}${path.extname(dest)}`;
    if (path.extname(f).toLowerCase() === dstExt) fs.copyFileSync(f, o);
    else execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', f, o]);
    return path.basename(o);
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.unlinkSync(best.p);
  console.log('OK ' + path.basename(best.p) + ' -> ' + outs.join(', '));
  process.exit(0);
}

if (srcExt === dstExt || (srcExt === '.jpeg' && dstExt === '.jpg')) {
  fs.copyFileSync(best.p, dest);
} else {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', best.p, dest]);
}
fs.unlinkSync(best.p);
console.log('OK ' + path.basename(best.p) + ' -> ' + dest);
