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

module.exports = { ensure, alive, open, chromePath };
