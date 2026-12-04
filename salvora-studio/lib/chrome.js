// 🌐 Un Chrome por avatar: su propio perfil (chrome-profile-<id>) y su puerto de control (kit.chromePort).
// Se asegura de que está abierto antes de que un trabajador lo use.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const store = require('./store');
const avatars = require('./avatars');
const config = require('../config.json');

function alive(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/json/version', timeout: 2000 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

function chromePath() {
  const c = [
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'),
    process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Google/Chrome/Application/chrome.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return c.find((p) => fs.existsSync(p));
}

// Abre el Chrome del avatar (si no lo estaba). url: dónde abrirlo (Flow por defecto)
async function open(av, url) {
  const port = avatars.chromePort(av);
  if (await alive(port)) return port;
  const exe = chromePath();
  if (!exe) throw new Error('No encuentro Chrome instalado');
  require('../tools/prep-chrome.js').prep(av.id);
  spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${avatars.chromeProfile(av)}`, '--no-first-run', '--no-default-browser-check', url || config.flowUrl],
    { detached: true, stdio: 'ignore' }).unref();
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await alive(port)) return port;
  }
  throw new Error(`Abrí el Chrome de ${av.displayName || av.id} pero no responde; ciérralo y pulsa Continuar`);
}

async function ensure(job, worker, avatarId) {
  const av = avatars.get(avatarId || job);
  if (!av) throw new Error('No hay ningún avatar configurado (carpeta avatars/)');
  if (await alive(avatars.chromePort(av))) return;
  if (job && worker && store.load(job.id)) store.log(job, worker, `🌐 El Chrome de ${av.displayName || av.id} estaba cerrado: lo abro yo`);
  await open(av);
}

// Cierra el Chrome de un avatar (la sesión de Flow/Instagram se queda guardada en su perfil para la próxima vez)
async function close(av) {
  const port = avatars.chromePort(av);
  try {
    const v = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
    await new Promise((resolve) => {
      const ws = new WebSocket(v.webSocketDebuggerUrl);
      const done = () => { try { ws.close(); } catch {} resolve(); };
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
      ws.onmessage = done; ws.onerror = done; ws.onclose = done;
      setTimeout(done, 4000);
    });
    return true;
  } catch { return false; }
}

module.exports = { ensure, alive, open, close, chromePath };
