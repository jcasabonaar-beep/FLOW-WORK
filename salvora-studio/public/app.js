// Salvora Studio · panel
const $ = (s) => document.querySelector(s);
function showError(msg) {
  let bar = document.getElementById('errBar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'errBar'; bar.onclick = () => bar.remove(); document.body.appendChild(bar); }
  bar.textContent = '⚠️ Algo falló en la página (mándame una captura de esto): ' + msg + '  ✕';
}
window.addEventListener('error', (e) => showError(e.message + (e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : '')));
window.addEventListener('unhandledrejection', (e) => showError(String((e.reason && e.reason.message) || e.reason)));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WORKERS = [
  ['capture', '🎞️', 'Capturador', 'Descarga el reel (IG/FB) y lo transcribe'],
  ['director', '🎬', 'Director', 'Adapta el guion y escribe los prompts'],
  ['frames', '🖼️', 'Imágenes', 'Nano Banana en Flow (x2 solo el hook)'],
  ['clips', '🎥', 'Clips', 'Omni 1.2 Flash en Flow (x2 solo el hook)'],
  ['editor', '✂️', 'Editor', 'Montaje, subtítulos, lugar y marca'],
  ['voice', '🎙️', 'Voz', 'Voice Changer de ElevenLabs'],
  ['review', '✅', 'Revisión', 'Lista automática antes de guardar'],
];
const STAGES = [
  ['capture', 'Captura'], ['director', 'Guion'], ['frames', 'Imágenes'], ['review_frames', '✋ Tu OK guion+imágenes', true],
  ['clips', 'Clips'], ['editor', 'Montaje'], ['voice', 'Voz'], ['review', 'Revisión'], ['review_final', '✋ Tu OK final', true], ['done', 'Guardado'],
];
const ITEM_ES = { pending: 'pendiente', done: 'listo', doubt: 'dudoso', regen: 'a rehacer', manual: 'te toca a ti' };
const STATE_ES = { idle: 'en espera', working: 'trabajando', done: 'hecho', waiting_you: 'te espera', error: 'error', paused: 'en pausa' };
const PHASE_ES = { capture: 'Captura', director: 'Guion', frames: 'Imágenes', clips: 'Clips', editor: 'Montaje', voice: 'Voz', review: 'Revisión' };

let current = null;
let job = null;
let panelSig = '';
let CFG = { avatars: [] };
let AV = null; // avatar elegido en Ideas / Resultados / Publicar / Terminados
try { AV = localStorage.getItem('avatar'); } catch {}
const avName = (id) => ((CFG.avatars.find((a) => a.id === id) || {}).name || id || '');
const avFirst = (id) => avName(id).split(' ')[0];

async function api(path, body, opts = {}) {
  const r = await fetch('/api/' + path, body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), ...opts } : opts);
  const j = await r.json();
  if (!r.ok && /^(ruta|acción)$/.test(j.error || '')) { const m = 'Falta reiniciar Salvora Studio: cierra la ventana negra y abre abrir.bat (los vídeos en marcha siguen después con ▶ Continuar).'; showError(m); throw new Error(m); }
  if (!r.ok) { alert(j.error || 'Error'); throw new Error(j.error); }
  return j;
}
const withAv = (p) => p + (p.includes('?') ? '&' : '?') + 'avatar=' + encodeURIComponent(AV);
async function loadConfig() {
  CFG = await api('config');
  if (!AV || !CFG.avatars.some((a) => a.id === AV)) AV = (CFG.avatars[0] || {}).id;
  $('#sideStats').innerHTML = `<div>⚡ Flow hoy: <b>${CFG.flowToday}</b> / ${CFG.dailyFlowCredits}</div><div>🎬 Vídeos a la vez: <b>${CFG.videos.running}</b> / ${CFG.videos.max}</div>`;
}
// ¿Estás escribiendo dentro de esta caja? (entonces no se repinta para no borrarte lo que escribes)
const typing = (box) => { const a = document.activeElement; return !!a && box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox'; };
// Pestañas de avatar (Ideas, Resultados, Publicar, Terminados)
function renderTabs(view, onChange) {
  const box = document.querySelector(`.avtabs[data-tabs="${view}"]`);
  box.innerHTML = CFG.avatars.map((a) => `<button class="${a.id === AV ? 'on' : ''}" data-av="${a.id}">${a.sheet ? `<img src="${a.sheet}">` : ''}${esc(a.name)} <span class="muted">${esc(a.handle)}</span></button>`).join('');
  box.querySelectorAll('[data-av]').forEach((b) => b.onclick = () => { AV = b.dataset.av; try { localStorage.setItem('avatar', AV); } catch {} onChange(); });
}

const VIEWS = ['empty', 'home', 'publish', 'ideas', 'library', 'results', 'settings', 'job'];
function show(view) {
  for (const v of VIEWS) $('#' + v).hidden = v !== view;
  document.querySelectorAll('.nav [data-view]').forEach((b) => b.classList.toggle('sel', b.dataset.view === view));
}
document.querySelectorAll('.nav [data-view]').forEach((b) => b.onclick = () => go(b.dataset.view));
const file = (p, v) => `/files/${job.id}/${p}${v ? '?v=' + v : ''}`;
const rootFile = (p) => '/root/' + p;

const dotsMenu = (id) => `<details class="dots"><summary title="Más opciones">⋯</summary><div class="menu">
  <button data-dots-open="${id}">📂 Abrir</button><button data-dots-archive="${id}">🗑 Archivar (se oculta)</button><button class="danger" data-dots-delete="${id}">✖ Borrar el proyecto</button></div></details>`;
function bindDots(root) {
  root.querySelectorAll('.dots').forEach((d) => d.onclick = (e) => e.stopPropagation());
  root.querySelectorAll('[data-dots-open]').forEach((b) => b.onclick = () => open(b.dataset.dotsOpen));
  root.querySelectorAll('[data-dots-archive]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Archivar este vídeo? Desaparece de la lista, pero sus archivos se quedan en el PC.')) return;
    await api('jobs/' + b.dataset.dotsArchive + '/archive', {}); afterRemove(b.dataset.dotsArchive);
  });
  root.querySelectorAll('[data-dots-delete]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Borrar el proyecto de la app? El vídeo ya guardado en Vídeos terminados y en Drive se queda.')) return;
    await api('jobs/' + b.dataset.dotsDelete + '/delete', {}); afterRemove(b.dataset.dotsDelete);
  });
}
function afterRemove(id) { if (current === id) go('home'); else { refresh(); loadList(); } }
const needsYou = (j) => ['waiting_you', 'error', 'paused', 'stopped'].includes(j.status);
const stageName = (s) => (STAGES.find((x) => x[0] === s) || [, s])[1];
async function loadList() {
  const list = await api('jobs');
  const item = (j) => `
    <div class="job-item ${j.id === current ? 'sel' : ''}" data-id="${j.id}">
      <span class="dot ${j.status}"></span>
      ${dotsMenu(j.id)}
      <div><div><span class="avtag">${esc(avFirst(j.avatar))}</span> ${esc(j.finalName || j.title)}</div><small>${j.status === 'error' ? 'Se atascó' : ['paused', 'stopped'].includes(j.status) ? '⏸ Parado' : j.status === 'waiting_limit' ? '💤 Esperando límite de Claude' : esc(stageName(j.stage))}${j.reviewOk === false ? ' · ❌ revisión' : ''}</small></div>
    </div>`;
  const wait = list.filter(needsYou);
  const done = list.filter((j) => j.status === 'done');
  const run = list.filter((j) => !wait.includes(j) && !done.includes(j));
  const group = (title, arr, cls) => arr.length ? `<div class="side-title ${cls || ''}">${title} <span>${arr.length}</span></div>${arr.map(item).join('')}` : '';
  $('#jobList').innerHTML = group('✋ Te esperan', wait, 'warn') + group('⏳ En marcha', run) +
    (done.length ? `<details class="done-group"><summary class="side-title">✅ Terminados <span>${done.length}</span></summary>${done.map(item).join('')}</details>` : '');
  document.querySelectorAll('.job-item').forEach((el) => el.onclick = (e) => { if (!e.target.closest('.dots')) open(el.dataset.id); });
  bindDots($('#jobList'));
  const toPub = list.filter((j) => j.toPublish).length;
  $('#navPub').hidden = !toPub; $('#navPub').textContent = toPub;
  $('#navWait').hidden = !wait.length; $('#navWait').textContent = wait.length;
  return list;
}

async function open(id) {
  $('#analysis').innerHTML = '';
  current = id;
  panelSig = '';
  location.hash = id;
  await refresh();
  loadList();
}

async function refresh() {
  if (!current) return;
  if (current === 'home') return refreshHome();
  if (current === 'ideas') return refreshIdeas();
  if (current === 'publish') return refreshPublish();
  if (current === 'library') return refreshLibrary();
  if (current === 'results') return refreshResults();
  if (current === 'settings') return refreshSettings();
  job = await api('jobs/' + current);
  show('job');
  $('.more').open = false;
  $('#jTitle').textContent = (job.finalName ? job.finalName + ' · ' : '') + job.title;
  const mins = Math.round((Object.values(job.timings || {}).reduce((a, b) => a + b, 0)) / 60000);
  $('#jMeta').innerHTML = `<span class="avtag">${esc(avName(job.avatar))}</span> ${job.videoType === 'venta' ? '💰 Venta' : '🚀 Crecimiento'} · ${job.auto ? '🚀 Todo directo' : '✋ Lo reviso yo'} · ${new Date(job.createdAt).toLocaleString('es-ES')} · ${job.clips.length || '?'} clips · ${mins} min · ⚡ ${(job.cost || {}).flow || 0} cr. Flow` +
    (job.url ? ` · <a href="${esc(job.url)}" target="_blank" style="color:#93c5fd">referencia</a>` : '');
  $('#btnPauseAll').textContent = job.paused || job.status === 'paused' ? '▶ Reanudar' : '⏹ Parar ahora';
  $('#btnResetFrames').hidden = job.running || !job.clips.length;
  $('#btnReEdit').hidden = job.running || !['editor', 'voice', 'review', 'review_final', 'done'].includes(job.stage);
  $('#btnReVoice').hidden = job.running || !['review', 'review_final', 'done'].includes(job.stage);
  $('#btnAnalyze').hidden = !job.script;
  $('#btnAnalyze').textContent = job.analysis ? '🧠 Ver ideas' : '🧠 Ideas como esta';
  $('#btnResetPlan').hidden = job.running || !job.clips.length;
  $('#btnPauseAll').hidden = !job.paused && job.status !== 'paused' && !job.running;
  const canContinue = !job.running && ['error', 'stopped', 'waiting_you'].includes(job.status) && !['review_frames', 'review_final', 'done'].includes(job.stage);
  $('#btnContinue').hidden = !canContinue;

  const si = STAGES.findIndex((s) => s[0] === job.stage);
  $('#stages').innerHTML = STAGES.filter((s) => !(job.auto && s[2])).map((s) => { const i = STAGES.indexOf(s); return `<li class="${i < si ? 'done' : i === si ? 'now' : ''} ${s[2] ? 'stop' : ''}">${i < si ? '✓ ' : ''}${s[1]}</li>`; }).join('');

  const al = $('#alert');
  if (job.error) { al.hidden = false; al.className = job.status === 'waiting_limit' ? 'alert info' : 'alert'; al.textContent = (job.status === 'waiting_limit' ? '⏳ ' : '⚠️ ') + job.error; }
  else if (job.status === 'waiting_you') { al.hidden = false; al.className = 'alert info'; al.textContent = '✋ ' + waitingText(); }
  else al.hidden = true;

  $('#offices').innerHTML = WORKERS.map(([k, icon, name, desc]) => {
    const w = job.workers[k] || { state: 'idle', action: '', log: [] };
    const st = w.paused && w.state !== 'working' ? 'paused' : w.state;
    return `<div class="office ${st}">
      <div class="office-head"><b>${icon} ${name}</b><span class="badge ${st}">${STATE_ES[st] || st}</span></div>
      <div class="muted" style="font-size:12px">${desc}</div>
      <div class="action">${esc(w.action)}</div>
      <pre class="log">${esc((w.log || []).slice(-7).join('\n'))}</pre>
      <div class="office-btns">
        <button class="small" data-pause="${k}">${w.paused ? '▶ Reanudar' : '⏸ Pausar'}</button>
        ${w.state === 'working' && ['director', 'frames', 'clips', 'review'].includes(k) ? `<button class="small" data-stop="${k}">⏹ Detener ya</button>` : ''}
        <button class="small" data-office="${k}">🔍 Ver oficina</button>
      </div></div>`;
  }).join('');
  renderFloor();
  document.querySelectorAll('[data-pause]').forEach((b) => b.onclick = () => api('jobs/' + job.id + '/' + (job.workers[b.dataset.pause].paused ? 'resume' : 'pause'), { worker: b.dataset.pause }).then(refresh));
  document.querySelectorAll('[data-stop]').forEach((b) => b.onclick = () => confirm('¿Detener a este trabajador ahora? Lo que esté a medias se pierde.') && api('jobs/' + job.id + '/stop-worker', { worker: b.dataset.stop }));
  document.querySelectorAll('[data-office]').forEach((b) => b.onclick = () => viewOffice(b.dataset.office));
  if ($('#dlgOffice').open && $('#dlgOffice').dataset.w) viewOffice($('#dlgOffice').dataset.w, true);

  const sig = JSON.stringify([job.stage, job.status, job.output, job.voiceDone, job.review && job.review.at, job.clips.map((c) => [c.frameStatus, c.clipStatus, c.v, c.frame, c.clip, c.skip, c.approved])]);
  if (sig !== panelSig && !(document.activeElement && document.activeElement.matches('#stagePanel textarea, #stagePanel input'))) {
    panelSig = sig;
    renderPanel();
  }
}
// ---------- Oficina visual ----------
let viewMode = 'floor';
try { viewMode = localStorage.getItem('viewMode') || 'floor'; } catch {}
const COLORS = { capture: '#f59e0b', director: '#a855f7', frames: '#22c55e', clips: '#3b82f6', editor: '#ec4899', voice: '#f97316', review: '#10b981', boss: '#94a3b8', research: '#14b8a6', results: '#eab308', autopilot: '#6366f1' };
const PROPS = { idle: '☕', waiting_you: '✋', error: '💨', paused: '⏸️', done: '✅', limit: '💤' };

function bossState() {
  if (job.status === 'waiting_limit') return ['limit', 'Esperando a que se renueve el límite de Claude'];
  if (job.status === 'error') return ['error', 'Algo ha fallado: mira el aviso de arriba'];
  if (job.stage === 'done') return ['done', `¡Guardado como ${job.finalName || 'vídeo'}! 🎉`];
  if (job.status === 'waiting_you') return ['waiting_you', waitingText()];
  if (job.paused) return ['paused', 'Has pausado todo'];
  if (job.running) return ['working', `Coordinando: ${stageName(job.stage)}`];
  return ['idle', 'Esperando a que le digas que siga'];
}

function screenFor(k) {
  // Lo que se ve en el monitor de cada trabajador
  const last = (arr) => arr.filter(Boolean).pop();
  if (k === 'frames') { const c = last(job.clips.filter((x) => x.frame)); if (c) return `<img src="${file(c.frame, c.v)}">`; }
  if (k === 'clips') { const c = last(job.clips.filter((x) => x.clip)); if (c && c.frame) return `<img src="${file(c.frame, c.v)}"><span class="play">▶</span>`; }
  if (['editor', 'voice', 'review'].includes(k) && job.output) { const c = job.clips[0]; if (c && c.frame) return `<img src="${file(c.frame, c.v)}"><span class="play">✂</span>`; }
  if (k === 'capture' && job.sheets && job.sheets.length) return `<img src="${file('ref/' + job.sheets[0])}">`;
  return '<i></i><i></i><i></i><i></i>';
}

function room(k, icon, name, st, action) {
  const prop = st === 'working' ? '' : `<div class="prop">${PROPS[st] || ''}</div>`;
  const bubble = action ? `<div class="bubble">${esc(action.length > 90 ? action.slice(0, 88) + '…' : action)}</div>` : '';
  return `<div class="room ${st}" data-room="${k}" style="--c:${COLORS[k]}">
    <div class="plate">${icon} ${name}<span>${k === 'boss' ? '' : STATE_ES[st] || st}</span></div>
    ${bubble}
    <div class="scene">
      <div class="plant"></div>
      <div class="monitor"><div class="screen">${k === 'boss' ? '<i></i><i></i><i></i>' : screenFor(k)}</div></div>
      <div class="person"><div class="head"></div><div class="body"></div><div class="arm l"></div><div class="arm r"></div></div>
      <div class="desk"></div><div class="chair"></div>
      ${prop}
      ${st === 'error' ? '<div class="smoke"><b></b><b></b><b></b></div>' : ''}
      ${st === 'limit' ? '<div class="zzz"><b>z</b><b>z</b><b>z</b></div>' : ''}
    </div>
  </div>`;
}

function renderFloor() {
  const floor = $('#floor');
  floor.hidden = viewMode !== 'floor';
  $('#offices').hidden = viewMode === 'floor';
  document.querySelectorAll('.viewtabs button').forEach((b) => b.classList.toggle('on', b.dataset.mode === viewMode));
  if (viewMode !== 'floor') return;
  const [bs, ba] = bossState();
  floor.innerHTML = room('boss', '🧑‍💼', 'Jefe', bs, ba) + WORKERS.map(([k, icon, name]) => {
    const w = job.workers[k] || { state: 'idle', action: '' };
    let st = w.paused && w.state !== 'working' ? 'paused' : w.state;
    if (job.status === 'waiting_limit' && (w.state === 'paused' || w.state === 'working')) st = 'limit';
    const txt = st === 'working' ? (w.action || 'Trabajando…').replace(/^🔧\s*/, '') : st === 'waiting_you' ? w.action : st === 'error' ? w.action : '';
    return room(k, icon, name, st, txt);
  }).join('');
  floor.querySelectorAll('[data-room]').forEach((r) => r.onclick = () => r.dataset.room !== 'boss' && viewOffice(r.dataset.room));
}

document.querySelectorAll('.viewtabs button').forEach((b) => b.onclick = () => {
  viewMode = b.dataset.mode;
  try { localStorage.setItem('viewMode', viewMode); } catch {}
  renderFloor();
});

function waitingText() {
  if (job.stage === 'review_frames') return 'Revisa el guion y las imágenes: cambia lo que quieras o dale el OK (una sola parada).';
  if (job.stage === 'review_final') return job.review && job.review.ok === false ? 'La revisión automática encontró fallos (en rojo abajo): míralo y apruébalo o pide cambios.' : 'Mira el vídeo final y apruébalo o pide cambios.';
  const w = WORKERS.find(([k]) => (job.workers[k] || {}).state === 'waiting_you');
  return w ? `${w[2]}: ${job.workers[w[0]].action}` : 'Te necesito para seguir.';
}

function viewOffice(k, silent) {
  const d = $('#dlgOffice');
  d.dataset.w = k;
  $('#oTitle').textContent = WORKERS.find((w) => w[0] === k).slice(1, 3).join(' ') + ' — todo lo que ha hecho';
  const pre = $('#oLog');
  const atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 20;
  pre.textContent = ((job.workers[k] || {}).log || []).join('\n') || 'Todavía nada.';
  if (!silent || atBottom) pre.scrollTop = pre.scrollHeight;
  if (!d.open) d.showModal();
}
// ---------- Panel según la etapa ----------
function renderPanel() {
  const p = $('#stagePanel');
  if (job.stage === 'capture' && (job.workers.capture || {}).state === 'waiting_you') {
    p.innerHTML = `<h2 class="sec">Sube el vídeo de referencia</h2>
      <p class="muted">No he podido bajarlo solo (a veces Instagram o Facebook piden sesión). Descárgalo y arrástralo aquí.</p>
      <div class="dropzone" id="dzRef">Arrastra aquí el vídeo o <label style="display:inline;color:#93c5fd;cursor:pointer">elige el archivo<input type="file" accept="video/*" hidden id="inRef"></label></div>`;
    bindDrop($('#dzRef'), $('#inRef'), async (f) => { await upload('ref', 0, f); await api('jobs/' + job.id + '/continue', {}); });
    return;
  }
  if (!job.clips.length) { p.innerHTML = ''; return; }

  const notes = job.notes && job.notes.length ? `<div class="notes"><b>📝 Qué ha cambiado el director (1-2 variables del original) y avisos:</b><ul>${job.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : '';
  const script = `<details class="notes" open><summary><b>📜 Guion adaptado</b> <span class="muted">(${job.clips.filter((c) => !c.skip).length} clips · ${job.clips.reduce((a, c) => a + (c.skip ? 0 : c.clipSeconds || 0), 0)} s de clips)</span></summary><p style="white-space:pre-wrap">${esc(job.clips.filter((c) => !c.skip).map((c) => c.line).join(' '))}</p></details>`;

  if (['editor', 'voice', 'review', 'review_final', 'done'].includes(job.stage) && job.output) {
    const done = job.stage === 'done';
    p.innerHTML = `<h2 class="sec">${done ? `✅ Guardado como ${esc(job.finalName || '')}` : job.stage === 'review_final' ? '✋ Tu OK final' : '⏳ Montando, poniendo la voz y revisando…'}</h2>
      <div class="final">
        <div><video controls src="${file(job.output, job.v)}"></video></div>
        <div style="flex:1;min-width:280px">
          ${reviewHtml()}
          ${done ? `<p>📁 <b>${esc(job.finalAbs || '')}</b></p><a href="${rootFile(encodeURI(job.finalFile))}" download="${esc(job.finalName || 'video')}.mp4"><button class="primary">⬇ Descargar</button></a>` : job.stage === 'review_final' ? `
          <div class="btns"><button class="good" id="bApprove">✓ Aprobar y guardar</button><button id="bReEdit">✂️ Rehacer montaje</button><button id="bReVoice">🎙️ Rehacer voz</button></div>
          <p class="muted" style="margin-top:18px">¿Algún clip mal? Márcalo y pulsa "Rehacer clips marcados" (x1, una vez):</p>
          <div class="btns">${job.clips.map((c) => `<button class="small ${c.clipStatus === 'regen' ? 'primary' : ''}" data-rc="${c.n}">Clip ${c.n}</button>`).join('')}</div>
          <div class="btns"><button id="bRegenClips">↻ Rehacer clips marcados</button></div>` : ''}
          ${reportHtml()}
        </div>
      </div>${kitHtml()}${chatHtml()}${script}${cardsHtml('clips')}`;
    if (job.stage === 'review_final') {
      $('#bApprove').onclick = () => api('jobs/' + job.id + '/final', { action: 'approve' }).then(refresh);
      $('#bReEdit').onclick = () => api('jobs/' + job.id + '/final', { action: 'redo-edit' }).then(refresh);
      $('#bReVoice').onclick = () => api('jobs/' + job.id + '/final', { action: 'voice' }).then(refresh);
      $('#bRegenClips').onclick = () => job.clips.some((c) => c.clipStatus === 'regen') ? api('jobs/' + job.id + '/final', { action: 'regen-clips' }).then(refresh) : alert('Marca primero qué clips rehacer');
      document.querySelectorAll('[data-rc]').forEach((b) => b.onclick = () => {
        const c = job.clips.find((x) => x.n == b.dataset.rc);
        api(`jobs/${job.id}/clip/${c.n}`, { regenClip: c.clipStatus !== 'regen' }).then(() => { panelSig = ''; refresh(); });
      });
    }
    bindCards();
    bindChat();
    document.querySelectorAll('[data-copykit]').forEach((b) => b.onclick = () => { navigator.clipboard.writeText(kitText(job.kit)); b.textContent = '✓ Copiado'; });
    document.querySelectorAll('[data-copyfb]').forEach((b) => b.onclick = () => { navigator.clipboard.writeText(kitText({ ...job.kit, caption: job.kit.captionFb || job.kit.caption })); b.textContent = '✓ Copiado'; });
    return;
  }

  const mode = ['clips', 'editor'].includes(job.stage) ? 'clips' : 'frames';
  const review = job.stage === 'review_frames';
  const missing = job.clips.filter((c) => c[mode === 'clips' ? 'clipStatus' : 'frameStatus'] === 'manual').length;
  const fw = job.workers[mode] || {};
  const stuck = !job.running && ['frames', 'clips'].includes(job.stage) && fw.state === 'waiting_you' && /Flow|unusual|bloque/i.test(fw.action || '') && !missing;
  p.innerHTML = `<h2 class="sec">${review ? '✋ Tu OK: guion + imágenes (una sola parada)' : mode === 'frames' ? 'Imágenes' : 'Clips'}</h2>
    ${stuck ? `<div class="bigbar"><button class="primary" id="bFlowManual">✋ Hacerlos yo en Flow</button> <span class="muted">El robot no vuelve a entrar en Flow: la app te prepara la imagen y el prompt de cada uno, y sigue sola con el montaje, la voz y la revisión.</span></div>` : ''}
    ${missing && !job.running && (job.flowRobot || {})[mode] !== false ? `<div class="bigbar"><button class="primary" id="bRetryMissing">↻ Reintentar las ${missing} que faltan</button> <span class="muted">Si ya están hechas en Flow, solo las descarga (no gasta nada).</span></div>` : ''}
    ${review ? `<div class="row"><label>Hook (primera frase)<input id="inHook1" value="${esc((job.plan || {}).hook || '')}"></label><label>Palabra del CTA<input id="inCta1" value="${esc((job.plan || {}).ctaWord || '')}"></label></div>` : ''}
    ${notes}${script}
    ${review ? '<p class="muted">Para cada clip puedes cambiar la frase, y en la imagen: <b>Vale</b>, <b>Cambiar</b> (escribe qué), <b>Desde cero</b> o <b>Subir la mía</b>. Al aprobar se animan los clips: x1 todo, x2 solo el hook.</p>' : ''}
    ${cardsHtml(mode)}
    ${review ? `<div class="bigbar"><span class="muted">✓ Revisadas: <b>${job.clips.filter((c) => c.approved && c.frameStatus !== 'regen').length}/${job.clips.filter((c) => !c.skip).length}</b></span> <button class="good" id="bApproveFrames">${job.clips.some((c) => c.frameStatus === 'regen') ? '↻ Rehacer las marcadas' : '✓ OK guion + imágenes: animar'}</button></div>` : ''}`;
  if ($('#bFlowManual')) $('#bFlowManual').onclick = () => api('jobs/' + job.id + '/flow-manual', {}).then(() => { panelSig = ''; refresh(); });
  if ($('#bRetryMissing')) $('#bRetryMissing').onclick = () => api('jobs/' + job.id + '/retry-missing', {}).then(() => { panelSig = ''; refresh(); });
  if (review) {
    $('#inHook1').onchange = () => api('jobs/' + job.id + '/plan', { hook: $('#inHook1').value });
    $('#inCta1').onchange = () => api('jobs/' + job.id + '/plan', { ctaWord: $('#inCta1').value });
    $('#bApproveFrames').onclick = () => api('jobs/' + job.id + '/approve-frames', {}).then(refresh);
  }
  bindCards();
}

// ✅ Revisión automática en verde / rojo
function reviewHtml() {
  const r = job.review;
  if (!r) return job.stage === 'review' ? '<div class="notes">✅ Revisando…</div>' : '';
  return `<div class="notes chk"><b>${r.ok ? '✅ Revisión automática: todo en verde' : '❌ Revisión automática: hay fallos'}</b><ul>${r.items.map((x) => `<li class="${x.ok === true ? 'ok' : x.ok === false ? (x.soft ? 'soft' : 'bad') : 'na'}">${x.ok === true ? '🟢' : x.ok === false ? (x.soft ? '🟡' : '🔴') : '⚪'} ${esc(x.label)}${x.info ? ` <span class="muted">· ${esc(x.info)}</span>` : ''}</li>`).join('')}</ul></div>`;
}
// Imágenes que se suben a Flow: ficha/set del avatar, el bote o imágenes del propio vídeo
const inputUrl = (p) => p.startsWith('avatars/') ? '/av/' + p.slice(8) : p.startsWith('jobs/') ? file(p.replace(/^jobs\/[^/]+\//, '')) : p.startsWith('product/') ? rootFile(p) : p.startsWith('uploads/') ? null : null;
function cardsHtml(mode) {
  const review = job.stage === 'review_frames';
  return `<div class="cards">${job.clips.map((c) => {
    const pr = (job.prompts || []).find((x) => x.n === c.n) || {};
    const st = mode === 'frames' ? c.frameStatus : c.clipStatus;
    const media = mode === 'frames' || !c.clip
      ? (c.frame ? `<img src="${file(c.frame, c.v)}">` : `<div class="ph drop" data-drop="frame" data-n="${c.n}">${st === 'manual' ? 'Arrastra aquí el frame' : 'Generando…'}</div>`)
      : `<video src="${file(c.clip, c.v)}" controls preload="metadata"></video>`;
    const clipDrop = mode === 'clips' && !c.clip ? `<div class="ph drop" data-drop="clip" data-n="${c.n}" style="aspect-ratio:auto;margin-top:6px">${st === 'manual' ? 'Arrastra aquí el clip' : 'Animando…'}</div>` : '';
    const note = mode === 'frames' ? c.frameNote : c.clipNote;
    return `<div class="card ${st}" ${mode === 'frames' && c.approved && c.frameStatus !== 'regen' ? 'style="border-color:#22c55e;box-shadow:0 0 0 1px #22c55e"' : ''}>
      <h3><span>Clip ${c.n}${c.skip ? ' · quitado' : ''}</span><span class="badge">${ITEM_ES[st] || esc(st)}</span></h3>
      <div class="pair">
        <figure>${c.ref ? `<img src="${file(c.ref)}">` : '<div class="ph">ref</div>'}<figcaption>Referencia ${c.refTime ?? ''}s · ${c.clipSeconds || '?'} s${c.bottle ? ' · 🧴 bote' : ''}${c.n === 1 ? ' · hook x2' : ''}</figcaption></figure>
        <figure>${media}${clipDrop}</figure>
      </div>
      ${note ? `<div class="note">⚠ ${esc(note)}</div>` : ''}
      ${review ? `<label class="line">Frase (inglés; números en letra)<textarea rows="2" data-line="${c.n}">${esc(c.line)}</textarea></label>` : `<div class="line">“${esc(c.line)}”</div>`}
      ${review ? `
        <div class="btns">
          <button class="small ${c.approved && c.frameStatus !== 'regen' ? 'good' : ''}" data-ok="${c.n}">${c.approved && c.frameStatus !== 'regen' ? '✓ Vale (revisada)' : '✓ Vale'}</button>
          <button class="small ${c.frameStatus === 'regen' ? 'primary' : ''}" data-chg="${c.n}">✎ Cambiar</button>
          <button class="small" data-fresh="${c.n}">↻ Desde cero</button>
          <select class="small" data-same="${c.n}" style="width:auto"><option value="">⧉ Igual que…</option>${job.clips.filter((x) => x.n !== c.n && x.frame).map((x) => `<option value="${x.n}">clip ${x.n}</option>`).join('')}</select>
          <label class="small" style="margin:0"><button class="small" onclick="this.nextElementSibling.click()">⬆ Subir el mío</button><input type="file" accept="image/*" hidden data-up="frame" data-n="${c.n}"></label>
        </div>
        <textarea rows="2" data-fb="${c.n}" placeholder="Qué cambiar: ej. la cara más cerca, el bote con la etiqueta de frente…" ${c.frameStatus === 'regen' ? '' : 'hidden'}>${esc(c.feedback)}</textarea>` : ''}
      ${st === 'manual' && mode === 'clips' ? `<div class="notes" style="margin:6px 0;font-size:13px"><b>✋ Hazlo en Flow:</b> Vídeo · Frames · ${esc(job.clipModelName || 'Omni 1.2 Flash')} · 720p · 9:16 · <b>${c.clipSeconds || 8} s</b> · <b>${c.n === 1 ? 'x2' : 'x1'}</b>
        <div class="btns">${c.frame ? `<a href="${file(c.frame, c.v)}" download="clip${String(c.n).padStart(2, '0')}_inicio.png"><button class="small">1 · ⬇ Imagen de inicio</button></a>` : ''}<button class="small primary" data-copy="clip" data-n="${c.n}">2 · 📋 Copiar prompt</button></div>
        <div class="muted">3 · Pon la imagen en "Start", pega el prompt y genera. 4 · Descárgalo (⋮ → Descargar → 720p) y arrástralo aquí:</div></div>
        <label class="small" style="margin:6px 0"><input type="file" accept="video/*" data-up="clip" data-n="${c.n}"></label>` : ''}
      ${st === 'manual' && mode === 'frames' ? `<label class="small" style="margin:6px 0"><input type="file" accept="image/*" data-up="frame" data-n="${c.n}"></label>
        <label>Prompt del frame (puedes corregirlo)<textarea rows="6" data-fp="${c.n}">${esc(c.framePrompt)}</textarea></label>
        <button class="small primary" data-retry="${c.n}">↻ Reintentar con este prompt</button>` : ''}
      <details><summary class="muted">Ver prompts e imágenes de Flow</summary>
        <div class="muted" style="margin-top:6px">Imágenes a subir en Flow (en este orden):</div>
        <div class="thumbs">${(pr.frameInputs || []).map((p, i) => { const u = inputUrl(p); return u ? `<a href="${u}" target="_blank" title="Imagen ${'ABC'[i]}"><img src="${u}"></a>` : `<span class="muted">${esc(p.split('/').pop())}</span>`; }).join('')}</div>
        <div class="btns"><button class="small" data-copy="frame" data-n="${c.n}">📋 Copiar prompt del frame</button><button class="small" data-copy="clip" data-n="${c.n}">📋 Copiar prompt del clip</button></div>
        <pre>${esc(c.framePrompt)}</pre>
      </details>
    </div>`;
  }).join('')}</div>`;
}

function bindCards() {
  const n = (el, k) => parseInt(el.dataset[k], 10);
  document.querySelectorAll('[data-ok]').forEach((b) => b.onclick = () => api(`jobs/${job.id}/clip/${n(b, 'ok')}`, { keepFrame: true }).then(() => { panelSig = ''; refresh(); }));
  document.querySelectorAll('[data-retry]').forEach((b) => b.onclick = async () => {
    const k = n(b, 'retry');
    await api(`jobs/${job.id}/clip/${k}`, { framePrompt: document.querySelector(`[data-fp="${k}"]`).value, regenFrame: true });
    if (!job.running) await api('jobs/' + job.id + '/continue', {});
    panelSig = '';
    refresh();
  });
  document.querySelectorAll('[data-same]').forEach((sel) => sel.onchange = () => sel.value && api(`jobs/${job.id}/clip/${n(sel, 'same')}`, { copyFrameFrom: sel.value }).then(() => { panelSig = ''; refresh(); }));
  document.querySelectorAll('[data-fresh]').forEach((b) => b.onclick = () => api(`jobs/${job.id}/clip/${n(b, 'fresh')}`, { freshFrame: true }).then(() => { panelSig = ''; refresh(); }));
  document.querySelectorAll('[data-chg]').forEach((b) => b.onclick = () => {
    const ta = document.querySelector(`[data-fb="${n(b, 'chg')}"]`);
    ta.hidden = false;
    ta.focus();
  });
  document.querySelectorAll('[data-fb]').forEach((ta) => ta.onchange = () => {
    const v = ta.value.trim();
    api(`jobs/${job.id}/clip/${n(ta, 'fb')}`, v ? { feedback: v, regenFrame: true } : { keepFrame: true }).then(() => { panelSig = ''; refresh(); });
  });
  document.querySelectorAll('[data-line]').forEach((ta) => ta.onchange = () => api(`jobs/${job.id}/clip/${n(ta, 'line')}`, { line: ta.value.trim() }));
  document.querySelectorAll('[data-up]').forEach((inp) => inp.onchange = async () => {
    if (!inp.files[0]) return;
    await upload(inp.dataset.up, n(inp, 'n'), inp.files[0]);
    afterManualUpload();
  });
  document.querySelectorAll('[data-drop]').forEach((el) => bindDrop(el, null, async (f) => { await upload(el.dataset.drop, n(el, 'n'), f); afterManualUpload(); }));
  document.querySelectorAll('[data-copy]').forEach((b) => b.onclick = () => {
    const c = job.clips.find((x) => x.n === n(b, 'n'));
    const pr = (job.prompts || []).find((x) => x.n === c.n) || {};
    navigator.clipboard.writeText(b.dataset.copy === 'frame' ? c.framePrompt : pr.clipPrompt);
    b.textContent = '✓ Copiado';
  });
}

async function afterManualUpload() {
  await refresh();
  const key = job.stage === 'clips' ? 'clipStatus' : 'frameStatus';
  if (['frames', 'clips'].includes(job.stage) && !job.running && !job.clips.some((c) => c[key] === 'manual')) await api('jobs/' + job.id + '/continue', {});
  panelSig = '';
  refresh();
}

function bindDrop(el, input, onFile) {
  if (input) input.onchange = () => input.files[0] && onFile(input.files[0]);
  el.ondragover = (e) => { e.preventDefault(); el.classList.add('over'); };
  el.ondragleave = () => el.classList.remove('over');
  el.ondrop = (e) => { e.preventDefault(); el.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) onFile(f); };
}

async function upload(kind, n, f) {
  const r = await fetch(`/api/jobs/${job.id}/upload?kind=${kind}&n=${n}`, { method: 'POST', headers: { 'x-filename': encodeURIComponent(f.name) }, body: f });
  if (!r.ok) alert((await r.json()).error || 'Error al subir');
}
function bindDrop(el, input, onFile) {
  if (input) input.onchange = () => input.files[0] && onFile(input.files[0]);
  el.ondragover = (e) => { e.preventDefault(); el.classList.add('over'); };
  el.ondragleave = () => el.classList.remove('over');
  el.ondrop = (e) => { e.preventDefault(); el.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) onFile(f); };
}
async function upload(kind, n, f) {
  const r = await fetch(`/api/jobs/${job.id}/upload?kind=${kind}&n=${n}`, { method: 'POST', headers: { 'x-filename': encodeURIComponent(f.name) }, body: f });
  if (!r.ok) alert((await r.json()).error || 'Error al subir');
}
async function afterManualUpload() {
  await refresh();
  const key = job.stage === 'clips' ? 'clipStatus' : 'frameStatus';
  if (['frames', 'clips'].includes(job.stage) && !job.running && !job.clips.some((c) => c[key] === 'manual')) await api('jobs/' + job.id + '/continue', {});
  panelSig = '';
  refresh();
}

// ---------- Nuevo vídeo ----------
async function openNew(pre = {}) {
  await loadConfig();
  const sel = pre.avatar || AV;
  $('#avPick').innerHTML = CFG.avatars.map((a) => `<label class="avcard"><input type="radio" name="avatar" value="${a.id}" ${a.id === sel ? 'checked' : ''} required>
    ${a.sheet ? `<img src="${a.sheet}">` : ''}<div><b>${esc(a.name)}</b><span>${esc(a.handle)} · día ${a.day}</span></div></label>`).join('');
  const f = $('#formNew');
  f.reset();
  f.querySelector(`[name=avatar][value="${sel}"]`) && (f.querySelector(`[name=avatar][value="${sel}"]`).checked = true);
  if (pre.title) f.title.value = pre.title;
  if (pre.url) f.url.value = pre.url;
  if (pre.script) { f.script.value = pre.script; f.querySelector('details').open = true; }
  if (pre.videoType) { const t = f.querySelector(`[name=videoType][value=${pre.videoType}]`); if (t) t.checked = true; }
  $('#dlgNew').showModal();
}
$('#btnNew').onclick = () => openNew();
$('#formNew').onsubmit = async (e) => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  const data = Object.fromEntries(new FormData(e.target));
  let j;
  try { j = await api('jobs', data); } catch { e.preventDefault(); return; }
  open(j.id);
};
$('#btnPauseAll').onclick = () => {
  if (job.paused || job.status === 'paused') return api('jobs/' + job.id + '/resume', {}).then(refresh);
  if (confirm('¿Parar ahora? El trabajador se detiene al momento. Lo ya hecho se guarda y luego puedes Reanudar.')) api('jobs/' + job.id + '/stop-all', {}).then(refresh);
};
$('#btnContinue').onclick = () => api('jobs/' + job.id + '/continue', {}).then(refresh);
$('#dlgOffice').onclose = () => { delete $('#dlgOffice').dataset.w; };
$('#btnResetFrames').onclick = () => confirm('¿Borrar TODAS las imágenes y clips de este vídeo y hacerlos de nuevo con el mismo plan? (gasta créditos de Flow)') && api('jobs/' + job.id + '/reset', { from: 'frames' }).then(() => { panelSig = ''; refresh(); });
$('#btnResetPlan').onclick = () => confirm('¿Borrar el plan, las imágenes y los clips y que el Director lo rehaga? (la referencia se mantiene)') && api('jobs/' + job.id + '/reset', { from: 'director' }).then(() => { panelSig = ''; refresh(); });
$('#btnReEdit').onclick = async () => { if (!confirm('¿Volver a montar este vídeo? No gasta Flow; después se le vuelve a poner la voz.')) return; await api('jobs/' + job.id + '/final', { action: 'redo-edit' }); panelSig = ''; refresh(); };
$('#btnReVoice').onclick = async () => { if (!confirm('¿Volver a pasar la voz por ElevenLabs? Gasta créditos de ElevenLabs.')) return; await api('jobs/' + job.id + '/final', { action: 'voice' }); panelSig = ''; refresh(); };
$('#btnArchive').onclick = async () => { if (!confirm('¿Archivar este vídeo? Desaparece de la lista, pero sus archivos se quedan en el PC.')) return; await api('jobs/' + job.id + '/archive', {}); go('home'); };
document.querySelectorAll('.more .menu button').forEach((b) => b.addEventListener('click', () => { $('.more').open = false; }));

// ---------- Kit para publicar ----------
const kitText = (k) => [k.caption || '', ...Array(5).fill('.'), k.hashtags || ''].join('\n').trim();
const kitPlace = (k) => `<div style="font-size:12px;margin-top:6px;color:#fcd34d">🤖 Al publicar: etiqueta de <b>IA</b> activada. Siempre.</div>` +
  (k && k.comentario ? `<div class="muted" style="font-size:12px;margin-top:6px">📌 Comentario para fijar: <b>${esc(k.comentario)}</b> <button class="small" onclick="navigator.clipboard.writeText(${esc(JSON.stringify(k.comentario))});this.textContent='✓'">📋</button></div>` : '') +
  (k && k.ubicacion ? `<div class="muted" style="font-size:12px;margin-top:6px">📍 Ubicación: <b>${esc(k.ubicacion)}</b></div>` : '');
function kitHtml() {
  const k = job.kit;
  if (!k) return '';
  return `<h2 class="sec">📦 Para publicar</h2><div class="kit">
    ${k.cover ? `<a href="${file(k.cover, job.v)}" download="portada.jpg"><img src="${file(k.cover, job.v)}" title="Descargar portada"></a>` : ''}
    ${k.coverAlt ? `<a href="${file(k.coverAlt, job.v)}" download="portada_alt.jpg"><img src="${file(k.coverAlt, job.v)}" title="Portada alternativa"></a>` : ''}
    <div style="flex:1;min-width:240px"><pre class="kit-text">${esc(kitText(k))}</pre>${kitPlace(k)}
    <div class="btns"><button class="primary small" data-copykit>📋 Copiar texto Instagram</button>${k.captionFb ? '<button class="small" data-copyfb>📋 Copiar texto Facebook</button>' : ''}</div></div></div>`;
}

// ---------- Tiempo por fase y coste (comparado con el chat) ----------
function reportHtml() {
  const t = job.timings || {};
  const B = job.baseline || CFG.baseline || {};
  const rows = Object.keys(PHASE_ES).filter((k) => t[k]).map((k) => `<tr><td>${PHASE_ES[k]}</td><td>${(t[k] / 60000).toFixed(1)} min</td></tr>`).join('');
  if (!rows) return '';
  const total = Object.values(t).reduce((a, b) => a + b, 0) / 60000;
  const c = job.cost || {};
  const diff = B.minutes ? Math.round(((B.minutes - total) / B.minutes) * 100) : null;
  return `<div class="notes"><b>⏱️ Tiempo por fase</b><table class="rtable mini">${rows}<tr><td><b>Total</b></td><td><b>${total.toFixed(0)} min</b></td></tr></table>
    <div style="margin-top:6px">⚡ Flow: <b>${c.flow || 0}</b> créditos · 🎙️ ElevenLabs: <b>${c.eleven || 0}</b> créditos</div>
    ${B.minutes ? `<div class="muted" style="font-size:12px;margin-top:4px">En el chat, a mano: ~${B.minutes} min y ${B.flowCredits} cr. de Flow${diff != null ? ` → ${diff >= 0 ? `${diff} % más rápido` : `${-diff} % más lento`}` : ''}.</div>` : ''}</div>`;
}

// ---------- Lote ----------
async function makeBatch(list, url, videoType) {
  if (!list.length) return alert('Marca primero las ideas que quieres');
  if (!confirm(`¿Crear ${list.length} vídeos de ${avName(AV)} en 🚀 Todo directo (${videoType === 'venta' ? 'Venta' : 'Crecimiento'})? Van en cola, como mucho ${CFG.videos.max} a la vez.`)) return;
  for (const v of list) { await api('jobs', { avatar: AV, title: v.titulo, url, script: cleanScript(v.guion), videoType, mode: 'auto' }); await new Promise((r) => setTimeout(r, 1100)); }
  alert(`🚀 ${list.length} vídeos en cola.`);
  loadList();
}
const cleanScript = (t) => String(t || '').replace(/\[[^\]]*\]/g, '').replace(/\n{3,}/g, '\n\n').trim();

// ---------- Eventos en directo ----------
let pending = null;
const es = new EventSource('/api/events');
es.onmessage = (e) => {
  const id = e.data;
  if (id.startsWith('_investigador')) { if (current === 'ideas') refreshIdeas(); return; }
  if (id.startsWith('_resultados')) { if (current === 'results') refreshResults(); return; }
  if (id.startsWith('_piloto')) { if (current === 'settings') renderAvatars(); if (current === 'home') homeSoon(); return; }
  if (current === 'home') { homeSoon(); return; }
  if (id !== current) { loadList(); return; }
  clearTimeout(pending);
  pending = setTimeout(() => { refresh(); loadList(); }, 250);
};
let homeTimer = null;
const homeSoon = () => { clearTimeout(homeTimer); homeTimer = setTimeout(refreshHome, 800); };

// ---------- Ideas virales (por avatar) ----------
const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' mil' : String(n);
let ideasSig = '';
async function refreshIdeas() {
  renderTabs('ideas', () => { ideasSig = ''; refreshIdeas(); });
  const r = await api(withAv('research'));
  show('ideas');
  if (document.activeElement !== $('#inAccounts')) $('#inAccounts').value = (r.accounts || []).join('\n');
  const w = r.workers.research;
  const st = r.running ? 'working' : w.state;
  $('#btnRunIdeas').disabled = r.running;
  $('#btnStopIdeas').hidden = !r.running;
  $('#iMeta').textContent = `${avName(AV)} · ` + (r.lastRun ? `última búsqueda: ${new Date(r.lastRun).toLocaleString('es-ES')}` : 'todavía no has buscado: pulsa Sugerir (usa el Chrome de este avatar)');
  $('#iRoom').innerHTML = room('research', '🔎', 'Investigador', st, st === 'working' || st === 'error' ? w.action : (w.action || 'Listo para buscar')) + `<pre class="log">${esc(w.log.slice(-8).join('\n'))}</pre>`;
  const sug = (r.suggestedAccounts || []).filter((a) => !(r.accounts || []).includes(String(a.account).replace(/^@/, '')));
  $('#sugAccounts').innerHTML = sug.length ? `<div class="muted" style="font-size:12px;margin-top:8px">Cuentas parecidas que ha encontrado:</div><div class="btns">${sug.map((a) => `<button class="small" data-addacc="${esc(String(a.account).replace(/^@/, ''))}">＋ @${esc(String(a.account).replace(/^@/, ''))}${a.followers ? ' · ' + fmt(a.followers) : ''}</button>`).join('')}</div>` : '';
  document.querySelectorAll('[data-addacc]').forEach((b) => b.onclick = async () => { await api(withAv('research/accounts'), { accounts: [...(r.accounts || []), b.dataset.addacc] }); ideasSig = ''; refreshIdeas(); });
  const sig = JSON.stringify([AV, r.lastRun, (r.suggestions || []).length]);
  if (sig === ideasSig) return;
  ideasSig = sig;
  const sc = (s) => (s.ratio || 0) * (s.encaje || 6) / 10;
  const top = new Set([...(r.suggestions || [])].filter((s) => s.guion && (s.encaje == null || s.encaje >= 6)).sort((a, b) => sc(b) - sc(a)).slice(0, 4).map((s) => s.url));
  $('#ideaCards').innerHTML = (r.suggestions || []).map((s, i) => `<div class="card" ${top.has(s.url) ? 'style="border-color:#86efac"' : ''}>
    ${top.has(s.url) ? '<div style="color:#86efac;font-weight:700;font-size:12px;margin-bottom:4px">⭐ De las 4 mejores</div>' : ''}
    <h3><span>@${esc(s.account)}</span><span class="badge ${s.older ? '' : 'done'}">${s.older ? 'esta semana' : s.postedAt ? 'hace ' + Math.round((Date.now() - Date.parse(s.postedAt)) / 3600000) + ' h' : ''}${s.soft ? ' · subiendo' : ''}</span></h3>
    <div class="pair"><figure>${s.thumb ? `<img src="/files/${esc(r.id)}/${s.thumb}">` : '<div class="ph">sin miniatura</div>'}</figure>
      <div><div style="font-size:22px;font-weight:800">${fmt(s.views)}</div><div class="muted">vistas · <b style="color:#86efac">${s.ratio}×</b> su media (${fmt(s.median)})</div>${s.encaje ? `<div class="muted" style="font-size:12px">🎯 Encaje: <b style="color:${s.encaje >= 7 ? '#86efac' : s.encaje >= 5 ? '#fcd34d' : '#fca5a5'}">${s.encaje}/10</b></div>` : ''}
      <p style="margin:10px 0 4px"><b>${esc(s.tema || '')}</b></p><div class="muted">Hook: “${esc(s.hook || '')}”</div>
      <p style="font-size:12px">${esc(s.porque || '')}</p><a href="${esc(s.url)}" target="_blank" style="color:#93c5fd">Ver el reel</a></div></div>
    <details><summary class="muted">Guion (inglés)</summary><pre>${esc(s.guion || '')}</pre></details>
    <div class="btns"><button class="good" data-idea="${i}">🎬 Crear vídeo</button><button class="small" data-ana="${i}">🧠 Variaciones</button></div>
    <div id="ana${i}">${s.analysis ? analysisHtml(s.analysis, 'idea') : ''}</div>
  </div>`).join('') || (r.lastRun ? '<p class="muted">No hay reels con un salto claro de visitas en esas cuentas. Prueba con más cuentas.</p>' : '');
  document.querySelectorAll('[data-idea]').forEach((b) => b.onclick = () => { const s = r.suggestions[b.dataset.idea]; openNew({ avatar: AV, title: s.tema, url: s.url }); });
  (r.suggestions || []).forEach((sg) => sg.analysis && bindVariations(sg.analysis, sg.url));
  document.querySelectorAll('[data-ana]').forEach((b) => b.onclick = async () => {
    const sg = r.suggestions[b.dataset.ana];
    $('#ana' + b.dataset.ana).innerHTML = '<p class="muted">🧠 Analizando (menos de 1 minuto)…</p>';
    try { sg.analysis = await api(withAv('research/analyze'), { url: sg.url }); } catch { return; }
    $('#ana' + b.dataset.ana).innerHTML = analysisHtml(sg.analysis, 'idea');
    bindVariations(sg.analysis, sg.url);
  });
}
$('#btnRunIdeas').onclick = async () => {
  await api(withAv('research/accounts'), { accounts: $('#inAccounts').value.split(/\n+/) });
  await api(withAv('research/run'), {});
  refreshIdeas();
};
$('#btnStopIdeas').onclick = () => api(withAv('research/stop'), {}).then(refreshIdeas);
$('#inAccounts').onchange = () => api(withAv('research/accounts'), { accounts: $('#inAccounts').value.split(/\n+/) });

// ---------- 🎬 Terminados (por avatar y día) ----------
async function refreshLibrary() {
  renderTabs('library', refreshLibrary);
  const lib = await api(withAv('library'));
  show('library');
  $('#libMeta').innerHTML = `Se guardan solos en <b>${esc(CFG.outputRoot)}\\${esc((CFG.avatars.find((a) => a.id === AV) || {}).folder || '')}\\Vídeos</b> (y en tu Drive si está activado).`;
  const dayOf = (v) => { const t = new Date(v.createdAt).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
  const days = [...new Set(lib.map(dayOf))];
  const card = (v) => `<div class="card"><h3><span>${esc(v.finalName || '')} · ${esc(v.title)}</span><span class="badge">${v.videoType === 'venta' ? '💰 Venta' : '🚀 Crecimiento'}</span></h3>
    <video controls preload="metadata" src="${rootFile(encodeURI(v.file))}" style="width:100%;aspect-ratio:9/16;border-radius:8px;background:#000"></video>
    <div class="muted" style="font-size:12px">⚡ ${(v.cost || {}).flow || 0} cr. Flow · 🎙️ ${(v.cost || {}).eleven || 0} cr. ElevenLabs · ⏱️ ${Math.round(Object.values(v.timings || {}).reduce((a, b) => a + b, 0) / 60000)} min${v.review ? ` · ${v.review.ok ? '✅ revisión' : '❌ revisión'}` : ''}</div>
    <div class="btns"><a href="${rootFile(encodeURI(v.file))}" download="${esc(v.finalName || 'video')}.mp4"><button class="small">⬇ Descargar</button></a>${v.kit ? `<button class="small" data-libkit="${v.id}">📋 Texto</button>` : ''}<button class="small" data-openjob="${v.id}">💬 Cambiar algo</button>${dotsMenu(v.id)}</div></div>`;
  $('#libCards').innerHTML = days.map((d) => `<h2 class="sec day">📅 ${esc(d)} <span class="muted">· ${lib.filter((v) => dayOf(v) === d).length} vídeos</span></h2><div class="cards">${lib.filter((v) => dayOf(v) === d).map(card).join('')}</div>`).join('') || '<p class="muted">Todavía no hay vídeos terminados de este avatar.</p>';
  bindDots($('#libCards'));
  document.querySelectorAll('[data-openjob]').forEach((b) => b.onclick = () => open(b.dataset.openjob));
  document.querySelectorAll('[data-libkit]').forEach((b) => b.onclick = () => { const v = lib.find((x) => x.id === b.dataset.libkit); navigator.clipboard.writeText(kitText(v.kit)); b.textContent = '✓ Copiado'; });
}

// ---------- 📈 Resultados (por cuenta: cada avatar aprende solo de sus virales) ----------
async function refreshResults() {
  renderTabs('results', refreshResults);
  const r = await api(withAv('results'));
  show('results');
  const w = r.workers.results;
  const st = r.running ? 'working' : w.state;
  $('#btnRunResults').disabled = r.running;
  $('#btnStopResults').hidden = !r.running;
  $('#rMeta').textContent = `${avName(AV)} · ` + (r.lastRun ? `último análisis: ${new Date(r.lastRun).toLocaleString('es-ES')}` : 'todavía no se ha analizado. Inicia sesión en Instagram en el Chrome de este avatar (⚙️ Ajustes) y pulsa Analizar ahora.') +
    (r.auto && r.lastRun ? ` · se repite solo cada ${r.auto} h` : '');
  $('#rRoom').innerHTML = room('results', '📈', 'Analista', st, st === 'working' || st === 'error' ? w.action : (w.action || 'Listo')) + `<pre class="log">${esc(w.log.slice(-8).join('\n'))}</pre>`;
  const p = r.report;
  $('#rReport').innerHTML = p ? `<div class="notes"><b>Resumen</b><p>${esc(p.resumen || '')}</p>
    ${(p.patrones || []).length ? `<b>Lo que marca la diferencia</b><ul>${p.patrones.map((x) => `<li>${esc(x.texto)} <span class="badge ${x.fuerza === 'fuerte' ? 'done' : ''}">${esc(x.fuerza || '')}</span></li>`).join('')}</ul>` : ''}
    ${(p.lecciones || []).length ? `<b>Lo que ya aplica el director</b><ul>${p.lecciones.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${p.horario ? `<b>🕐 Cuándo publicar</b><p>${esc(p.horario)}</p>` : ''}
    ${(p.probar || []).length ? `<b>Para probar</b><ul>${p.probar.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : '';
  const pb = await api(withAv('playbook'));
  const D = pb.data;
  const nm = (dim, k) => (pb.names[dim] || {})[k] || k;
  const bar = (dim, t) => D && (D[dim] || []).length ? `<div style="margin:8px 0"><b>${t}</b>${D[dim].map((x) => `<div class="lrow"><span>${esc(nm(dim, x.k))}</span><span class="lbar"><i style="width:${Math.min(100, x.rate)}%;background:${x.hits ? '#22c55e' : x.n >= 3 ? '#ef4444' : '#eab308'}"></i></span><b>${x.hits}/${x.n}</b><span class="muted">virales · mejor ${fmt(x.best)}</span></div>`).join('')}</div>` : '';
  $('#rLearn').innerHTML = D ? `<div class="notes"><b>🧠 Lo que ha aprendido esta cuenta</b> <span class="muted">(solo aprende de los virales: ${fmt(D.viral)}+ visitas; ahora lo son el ${D.base}% de sus reels)</span>
    ${D.virals.length ? `<div style="margin:8px 0"><b>🔥 Sus virales</b><ul>${D.virals.map((v) => `<li>${esc(v.title)}: <b>${fmt(v.views)}</b> · ${esc(nm('formato', v.format))} · hook ${esc(nm('hook', v.hook))}</li>`).join('')}</ul></div>` : `<p class="muted">Todavía ningún vídeo enlazado ha llegado a ${fmt(D.viral)}: mientras tanto se guía por lo que es viral en las cuentas que vigila.</p>`}
    ${bar('formato', 'Formato')}${bar('hook', 'Tipo de hook')}${bar('tipo', 'Tipo de vídeo')}
    ${D.trend.length ? `<b>🌍 Viral fuera ahora</b><ul>${D.trend.map((x) => `<li>${esc(nm('formato', x.k))}: ${x.n} virales (típico ${fmt(x.x)})</li>`).join('')}</ul>` : ''}</div>` : '';
  const med = p && p.median;
  const reels = [...(r.reels || [])].sort((a, b) => (b.views || 0) - (a.views || 0));
  $('#rTable').innerHTML = reels.length ? `<table class="rtable"><tr><th>Vistas</th><th>vs media</th><th>Likes</th><th>Coment.</th><th>Publicado</th><th>Reel</th><th>¿Qué vídeo es?</th></tr>${reels.map((x) => `<tr>
    <td><b>${fmt(x.views || 0)}</b></td><td style="color:${med && x.views / med >= 1.5 ? '#86efac' : med && x.views / med < 0.6 ? '#fca5a5' : 'inherit'}">${med && x.views ? (x.views / med).toFixed(1) + '×' : x.postedAt && Date.now() - Date.parse(x.postedAt) < 48 * 3600000 ? '<span class="muted">recién publicado</span>' : '–'}</td>
    <td>${x.likes ?? ''}</td><td>${x.comments ?? ''}</td><td>${x.postedAt ? new Date(x.postedAt).toLocaleDateString('es-ES') : ''}</td>
    <td><a href="${esc(x.url)}" target="_blank" style="color:#93c5fd">Ver reel</a></td>
    <td><select data-link="${esc(x.url)}" style="max-width:260px"><option value="">— ¿Qué vídeo es? —</option>${Object.entries(r.titles).map(([id, t]) => `<option value="${id}" ${x.jobId === id ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${x.linked ? ' ✓' : x.autoLinked ? ' <span class="muted">🔗 auto</span>' : x.jobId ? ' <span class="muted">(adivinado)</span>' : ''}</td></tr>`).join('')}</table>` : '';
  document.querySelectorAll('[data-link]').forEach((sel) => sel.onchange = () => api(withAv('results/link'), { url: sel.dataset.link, jobId: sel.value }).then(refreshResults));
}
$('#btnRunResults').onclick = async () => { await api(withAv('results/run'), {}); refreshResults(); };
$('#btnStopResults').onclick = () => api(withAv('results/stop'), {}).then(refreshResults);

// ---------- 📅 Publicar (calendario por cuenta) ----------
async function refreshPublish() {
  renderTabs('publish', refreshPublish);
  const q = await api(withAv('publish'));
  show('publish');
  if (!typing($('#pubHours'))) {
    $('#pubHours').innerHTML = `<b>🗓️ ${esc(q.avatar.name)}</b> <span class="muted">${esc(q.avatar.handle)} · día ${q.day} de la cuenta → <b>${q.perDay} vídeos al día</b> · hora de ${esc(q.tz.split('/').pop().replace('_', ' '))}</span>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="pubRem" style="width:auto" ${q.reminders ? 'checked' : ''}> 🔔 Recordármelo al móvil 10 min antes</label>
      <div class="row" style="align-items:end"><label>Horas candidatas (hora local de la cuenta, separadas por espacios; la app elige ${q.perDay} al día con 2 h mínimo entre ellas)<input id="inPubHours" value="${esc(q.hours.join(' '))}"></label><button class="primary" id="btnPubHours" style="flex:none">Guardar</button></div>`;
    $('#btnPubHours').onclick = async () => { await api(withAv('publish'), { hours: $('#inPubHours').value }); refreshPublish(); };
    $('#pubRem').onchange = () => api('settings', { publishReminders: $('#pubRem').checked });
  }
  $('#pubList').innerHTML = (q.items.length ? q.items.map((v, i) => `<div class="pubcard">
      ${v.cover ? `<img src="${v.cover}">` : '<div class="ph"></div>'}
      <div style="flex:1;min-width:0">
        <div class="pubwhen">${i + 1}. ${v.at ? `${esc(v.local)} <span class="muted">(${new Date(v.at).toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} en España)</span>` : ''}</div>
        <h3>${esc(v.finalName || '')} · ${esc(v.title)} <span class="badge">${v.videoType === 'venta' ? '💰 Venta' : '🚀 Crecimiento'}</span></h3>
        <div class="btns">
          <a href="${rootFile(encodeURI(v.file))}" download="${esc(v.finalName || 'video')}.mp4"><button class="small">⬇ Vídeo</button></a>
          ${v.kit ? `<button class="small" data-pubcopy="${i}">📋 Texto Instagram</button>` : ''}
          ${v.kit && v.kit.captionFb ? `<button class="small" data-pubfb="${i}">📋 Texto Facebook</button>` : ''}
          ${v.kit && v.kit.comentario ? `<button class="small" data-pubcom="${i}">📌 Comentario</button>` : ''}
        </div>
        <div class="muted" style="font-size:12px;margin-top:6px">📍 ${esc((v.kit && v.kit.ubicacion) || '')} · 🤖 Etiqueta de IA activada · Responde los primeros comentarios en la primera hora</div>
      </div>
      <button class="good" data-pubdone="${v.id}" data-at="${v.at || ''}" style="align-self:center">✓ Publicado</button>
    </div>`).join('') : '<p class="muted">No hay vídeos pendientes de publicar en esta cuenta. 👌</p>') +
    (q.published.length ? `<h2 class="sec">Ya publicados</h2>${q.published.map((p) => `<div class="hrow"><div><b>${esc(p.title)}</b><small>${new Date(p.at).toLocaleString('es-ES')}</small></div><button class="small" data-pubundo="${p.id}" style="margin-left:auto">↩ Deshacer</button></div>`).join('')}` : '');
  document.querySelectorAll('[data-pubcopy]').forEach((b) => b.onclick = () => { navigator.clipboard.writeText(kitText(q.items[b.dataset.pubcopy].kit)); b.textContent = '✓ Copiado'; });
  document.querySelectorAll('[data-pubfb]').forEach((b) => b.onclick = () => { const k = q.items[b.dataset.pubfb].kit; navigator.clipboard.writeText(kitText({ ...k, caption: k.captionFb })); b.textContent = '✓ Copiado'; });
  document.querySelectorAll('[data-pubcom]').forEach((b) => b.onclick = () => { navigator.clipboard.writeText(q.items[b.dataset.pubcom].kit.comentario); b.textContent = '✓ Copiado'; });
  document.querySelectorAll('[data-pubdone]').forEach((b) => b.onclick = async () => { await api('publish/' + b.dataset.pubdone, { published: true, at: b.dataset.at && Number(b.dataset.at) < Date.now() ? Number(b.dataset.at) : Date.now() }); refreshPublish(); loadList(); });
  document.querySelectorAll('[data-pubundo]').forEach((b) => b.onclick = async () => { await api('publish/' + b.dataset.pubundo, { published: false }); refreshPublish(); });
}

// ---------- ⚙️ Ajustes ----------
async function refreshSettings() {
  show('settings');
  await loadConfig();
  renderEleven(); renderLimits(); renderAvatars(); renderNotify(); renderDrive(); renderBackup();
}
async function renderEleven(withCredits) {
  const s = await api('settings' + (withCredits ? '?credits=1' : ''));
  if (typing($('#elevenBox'))) return;
  const c = s.eleven;
  $('#elevenBox').innerHTML = `${s.elevenKeySet ? `<span class="badge done">clave guardada ${esc(s.elevenKeyHint)}</span>` : '<span class="badge">sin clave</span>'}
    ${c ? (c.error ? ` <span class="badge error">${esc(c.error)}</span>` : ` <span class="muted">· ${c.left.toLocaleString('es-ES')} créditos libres de ${c.limit.toLocaleString('es-ES')} (${esc(c.tier || '')})</span>`) : ''}
    <div class="row" style="margin-top:8px;align-items:end"><label>Clave de API de ElevenLabs (se guarda solo en este PC; nunca la pegues en el chat)<input id="inEleven" type="password" autocomplete="off" placeholder="${s.elevenKeySet ? 'Deja vacío para mantener la actual' : 'sk_…'}"></label>
      <button class="primary" id="btnEleven" style="flex:none">Guardar</button><button id="btnElevenTest" style="flex:none">Comprobar</button>${s.elevenKeySet ? '<button id="btnElevenDel" style="flex:none">Quitar</button>' : ''}</div>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="inIso" style="width:auto" ${s.useIsolator ? 'checked' : ''}> Usar el Voice Isolator (recomendado: separa los sonidos de cocina para que suenen naturales debajo de la voz; ~10 créditos/s más)</label>
    <div class="muted" style="font-size:12px">En ElevenLabs → Developers → API Keys, crea una clave con permiso de <b>Voice Changer</b> (y Usuario para ver los créditos). La voz se cambia sobre el audio del montaje final, conservando los sonidos.</div>`;
  $('#btnEleven').onclick = async () => {
    const v = $('#inEleven').value.trim();
    if (!v && !s.elevenKeySet) return alert('Pega primero la clave de ElevenLabs en la casilla');
    $('#btnEleven').textContent = 'Guardando…';
    await api('settings', v ? { elevenKey: v, useIsolator: $('#inIso').checked } : { useIsolator: $('#inIso').checked });
    document.activeElement && document.activeElement.blur();
    await renderEleven(true);
  };
  $('#btnElevenTest').onclick = () => renderEleven(true);
  if ($('#btnElevenDel')) $('#btnElevenDel').onclick = async () => { if (confirm('¿Quitar la clave de ElevenLabs de este PC?')) { await api('settings', { clearElevenKey: true }); renderEleven(); } };
  $('#inIso').onchange = () => api('settings', { useIsolator: $('#inIso').checked });
}
async function renderLimits() {
  const s = await api('settings');
  if (typing($('#limitsBox'))) return;
  $('#limitsBox').innerHTML = `<div class="row" style="align-items:end">
      <label>🎬 Vídeos a la vez (todos los avatares)<select id="inMax">${[1, 2, 3, 4].map((n) => `<option ${n === Number(s.maxConcurrentVideos) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>⚡ Créditos de Flow al día (máximo)<input id="inFlowMax" type="number" min="100" step="100" value="${esc(s.dailyFlowCredits)}"></label>
      <button class="primary" id="btnLimits" style="flex:none">Guardar</button></div>
    <div class="row" style="align-items:end">
      <label>🖼️ Imágenes en Flow<select id="inFmFrames"><option value="auto" ${s.flowModesEffective.frames === 'auto' ? 'selected' : ''}>🤖 Las hace el robot</option><option value="manual" ${s.flowModesEffective.frames === 'manual' ? 'selected' : ''}>✋ Las hago yo</option></select></label>
      <label>🎥 Clips en Flow<select id="inFmClips"><option value="auto" ${s.flowModesEffective.clips === 'auto' ? 'selected' : ''}>🤖 Los hace el robot</option><option value="manual" ${s.flowModesEffective.clips === 'manual' ? 'selected' : ''}>✋ Los hago yo</option></select></label>
    </div>
    ${s.flowCooldownUntil && s.flowCooldownUntil > Date.now() ? `<div class="alert info" style="margin:6px 0">🛡️ Google Flow bloqueó el envío automático: el robot no entra en Flow hasta las ${new Date(s.flowCooldownUntil).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}. <button class="small" id="btnClearCd">Quitar la pausa</button></div>` : ''}
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="inFlowOne" style="width:auto" ${s.flowOneAtATime !== false ? 'checked' : ''}> 🎬 Google Flow de uno en uno (solo un avatar en Flow a la vez; guion, montaje y voz siguen en paralelo)</label>
    <div class="row" style="align-items:end"><label>📁 Carpeta de Vídeos terminados (vacío = Escritorio\\Salvora\\Vídeos terminados)<input id="inOut" value="${esc(s.outputRoot || '')}" placeholder="${esc(s.outputRootEffective)}"></label></div>
    <div class="muted" style="font-size:12px">Ahora se guardan en <b>${esc(s.outputRootEffective)}</b>\\&lt;Avatar&gt;\\Vídeos\\N-D-M-AAAA.mp4. Cada avatar trabaja en su propio Chrome; dos vídeos del mismo avatar van en cola.</div>`;
  $('#btnLimits').onclick = async () => { await api('settings', { maxConcurrentVideos: $('#inMax').value, dailyFlowCredits: $('#inFlowMax').value, outputRoot: $('#inOut').value, flowOneAtATime: $('#inFlowOne').checked }); document.activeElement && document.activeElement.blur(); await loadConfig(); renderLimits(); };
  $('#inFlowOne').onchange = () => api('settings', { flowOneAtATime: $('#inFlowOne').checked });
  const fm = () => api('settings', { flowModes: { frames: $('#inFmFrames').value, clips: $('#inFmClips').value } });
  $('#inFmFrames').onchange = fm; $('#inFmClips').onchange = fm;
  if ($('#btnClearCd')) $('#btnClearCd').onclick = async () => { if (!confirm('¿Quitar la pausa? Si Flow vuelve a bloquear al robot, insistir puede poner en riesgo la cuenta.')) return; await api('settings', { clearFlowCooldown: true }); renderLimits(); };
}
async function renderAvatars() {
  if (typing($('#avatarsBox'))) return;
  const pilots = await Promise.all(CFG.avatars.map((a) => api('autopilot?avatar=' + a.id)));
  $('#avatarsBox').innerHTML = CFG.avatars.map((a, i) => {
    const p = pilots[i]; const o = p.opts;
    return `<div class="notes avset">
      <div class="avhead">${a.sheet ? `<img src="${a.sheet}">` : ''}<div><h3 style="margin:0">${esc(a.name)} <span class="muted">${esc(a.handle)}</span></h3>
        <div class="muted" style="font-size:12px">Carpeta <b>${esc(a.folder)}</b> · Chrome propio en el puerto <b>${a.port}</b> · día ${a.day} de la cuenta · 🎙️ ${esc(a.voice || 'sin voz')} <span class="muted">(${esc(a.voiceId || '-')})</span></div>
        <div class="btns"><button class="small primary" data-chrome="${a.id}">🌐 Abrir su Chrome para iniciar sesión</button><button class="small" data-voicetest="${a.id}">🎙️ Comprobar voz</button><button class="small" data-kit="${a.id}">✎ Editar kit</button></div></div></div>
      <div class="row" style="align-items:end;margin-top:8px">
        <label style="flex:none;display:flex;gap:6px;align-items:center"><input type="checkbox" data-ap-on="${a.id}" style="width:auto" ${o.enabled ? 'checked' : ''}> 🌙 Piloto automático</label>
        <label>Hora <select data-ap-hour="${a.id}">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h == o.hour ? 'selected' : ''}>${h}:00</option>`).join('')}</select></label>
        <label>Modo <select data-ap-mode="${a.id}"><option value="revisar" ${o.mode !== 'auto' ? 'selected' : ''}>✋ Lo reviso yo</option><option value="auto" ${o.mode === 'auto' ? 'selected' : ''}>🚀 Todo directo</option></select></label>
        <label>Vídeos/día <input data-ap-videos="${a.id}" type="number" min="1" max="6" value="${o.videos || ''}" placeholder="rampa: ${p.perDay}"></label>
        <label>De ellos 💰 Venta <input data-ap-venta="${a.id}" type="number" min="0" max="3" value="${o.venta}"></label>
        <button class="primary small" data-ap-save="${a.id}" style="flex:none">Guardar</button><button class="small" data-ap-run="${a.id}" style="flex:none" ${p.running ? 'disabled' : ''}>▶ Lanzar ahora</button>
      </div>
      ${p.running || (p.worker && p.worker.state === 'working') ? `<div class="muted">Ahora: ${esc(p.worker.action)}</div>` : ''}
      <div data-kitbox="${a.id}" hidden></div>
    </div>`;
  }).join('') + '<div class="muted" style="font-size:12px">En el Chrome de cada avatar inicias sesión TÚ (Google Flow, Instagram, Facebook): yo nunca escribo contraseñas ni códigos.</div>';
  const box = $('#avatarsBox');
  box.querySelectorAll('[data-chrome]').forEach((b) => b.onclick = async () => { b.textContent = '🌐 Abriendo…'; try { const r = await api(`avatars/${b.dataset.chrome}/chrome`, {}); b.textContent = `🌐 Abierto (puerto ${r.port})`; } catch { b.textContent = '🌐 Abrir su Chrome para iniciar sesión'; } });
  box.querySelectorAll('[data-voicetest]').forEach((b) => b.onclick = async () => { b.textContent = '🎙️ Comprobando…'; try { const r = await api(`avatars/${b.dataset.voicetest}/voice`, {}); b.textContent = r.ok ? `✅ ${r.name || 'voz encontrada'}` : `❌ ${r.error || 'no encontrada'}`; } catch { b.textContent = '❌ Error'; } });
  box.querySelectorAll('[data-kit]').forEach((b) => b.onclick = async () => {
    const d = box.querySelector(`[data-kitbox="${b.dataset.kit}"]`);
    if (!d.hidden) { d.hidden = true; return; }
    const kit = await api('avatars/' + b.dataset.kit);
    d.hidden = false;
    d.innerHTML = `<label>Kit de ${esc(kit.displayName)} (JSON: aspecto, ropa, set, voz, ciudad, cuentas, horas…)<textarea rows="18" class="mono" data-kittext>${esc(JSON.stringify(kit, null, 2))}</textarea></label><div class="btns"><button class="primary small" data-kitsave>Guardar kit</button></div>`;
    d.querySelector('[data-kitsave]').onclick = async () => {
      let k; try { k = JSON.parse(d.querySelector('[data-kittext]').value); } catch (e) { return alert('El JSON tiene un error: ' + e.message); }
      await api('avatars/' + b.dataset.kit, { kit: k }); alert('✅ Kit guardado'); await loadConfig(); renderAvatars();
    };
  });
  box.querySelectorAll('[data-ap-save]').forEach((b) => b.onclick = async () => {
    const id = b.dataset.apSave; const q = (k) => box.querySelector(`[data-ap-${k}="${id}"]`);
    await api('autopilot?avatar=' + id, { autopilot: { enabled: q('on').checked, hour: q('hour').value, mode: q('mode').value, videos: q('videos').value || null, venta: q('venta').value } });
    renderAvatars();
  });
  box.querySelectorAll('[data-ap-run]').forEach((b) => b.onclick = async () => { if (!confirm(`¿Lanzar ahora el piloto de ${avName(b.dataset.apRun)}? Buscará ideas y empezará los vídeos.`)) return; await api('autopilot/run?avatar=' + b.dataset.apRun, {}); renderAvatars(); });
}
async function renderNotify() {
  const s = await api('settings');
  if (typing($('#notifyBox'))) return;
  $('#notifyBox').innerHTML = `${s.ntfyTopic ? '<span class="badge done">activados</span>' : '<span class="badge">desactivados</span>'}
    <ol style="font-size:13px;margin:8px 0;padding-left:18px"><li>Instala en tu móvil la app gratuita <b>ntfy</b>.</li><li>Pulsa <b>＋</b> y suscríbete al canal: <b>${esc(s.ntfyTopic || '(pulsa Crear canal)')}</b></li><li>Pulsa <b>Enviar prueba</b>.</li></ol>
    <div class="row" style="align-items:end"><label>Canal<input id="ntfyTopic" value="${esc(s.ntfyTopic || '')}" placeholder="salvora-…"></label>
    <button id="ntfyNew" style="flex:none">Crear canal</button><button class="primary" id="ntfySave" style="flex:none">Guardar</button><button id="ntfyTest" style="flex:none">Enviar prueba</button></div>`;
  $('#ntfyNew').onclick = () => { $('#ntfyTopic').value = 'salvora-' + Math.random().toString(36).slice(2, 10); };
  $('#ntfySave').onclick = async () => { await api('settings', { ntfyTopic: $('#ntfyTopic').value }); renderNotify(); };
  $('#ntfyTest').onclick = async () => { await api('settings', { ntfyTopic: $('#ntfyTopic').value }); await api('notify-test', {}); alert('Enviado. Mira tu móvil.'); renderNotify(); };
}
async function renderBackup() {
  const b = await api('backup');
  $('#backupBox').innerHTML = `Cada día a partir de las 5:00 se copia a tu Drive (<b>Salvora › _memoria_app</b>) lo que ha aprendido cada cuenta, los kits y los ajustes (sin la clave de ElevenLabs). Se guardan los últimos 7 días.
    <p>${b.at ? `✅ Última copia: <b>${new Date(b.at).toLocaleString('es-ES')}</b> (${b.files} archivos)` : '⚠️ Todavía no se ha hecho ninguna copia.'}</p>
    <div class="btns"><button class="primary small" id="btnBackup">💾 Copiar ahora</button><button class="small" id="btnRestore">↩ Recuperar la última copia</button></div>`;
  $('#btnBackup').onclick = async () => { const r = await api('backup', {}); alert(`✅ Copiados ${r.files} archivos a tu Drive`); renderBackup(); };
  $('#btnRestore').onclick = async () => { if (!confirm('¿Recuperar la última copia de tu Drive? Sustituye la memoria actual.')) return; const r = await api('backup', { restore: true }); alert(`✅ Recuperados ${r.files} archivos (${r.from}). Cierra y vuelve a abrir abrir.bat.`); };
}
async function renderDrive() {
  const dv = await api('drive');
  if (typing($('#driveBox'))) return;
  $('#driveBox').innerHTML = `${dv.target ? `<span class="badge done">activa → ${esc(dv.target)}</span>` : '<span class="badge">desactivada</span>'}
    <div class="row" style="margin-top:8px;align-items:end">
      <label>Carpeta de tu Google Drive en este PC ${dv.detected.length ? `(encontrada: ${dv.detected.map(esc).join(', ')})` : '(instala Google Drive para ordenador)'}<input id="inDrive" value="${esc(dv.driveFolder || dv.detected[0] || '')}" placeholder="G:\\Mi unidad"></label>
      <label>Subcarpeta<input id="inDriveSub" value="${esc(dv.driveSubfolder)}"></label>
      <button class="primary" id="btnDrive" style="flex:none">Guardar</button>
    </div>
    <div class="muted" style="font-size:12px">Misma estructura que en el escritorio: <b>&lt;Avatar&gt;\\Vídeos\\N-D-M-AAAA.mp4</b> y, fuera de Vídeos, la portada y el texto. Déjalo vacío para no copiar.</div>`;
  $('#btnDrive').onclick = async () => { await api('drive', { driveFolder: $('#inDrive').value, driveSubfolder: $('#inDriveSub').value }); renderDrive(); };
}
$('#btnHealth').onclick = async () => {
  $('#healthBox').innerHTML = '<span class="muted">Comprobando…</span>';
  const list = await api('health');
  const bad = list.filter((x) => !x.ok && !x.soft).length;
  $('#healthBox').innerHTML = `<p>${bad ? `⚠️ <b>${bad} cosa(s) por arreglar</b>` : '✅ <b>Todo listo</b>'}</p><ul>${list.map((x) => `<li>${x.ok ? '✅' : x.soft ? '➖' : '❌'} <b>${esc(x.name)}</b> <span class="muted">${esc(x.info || 'no encontrado')}</span>${!x.ok && x.fix ? `<br><span style="font-size:12px">👉 ${esc(x.fix)}</span>` : ''}</li>`).join('')}</ul>`;
};

// ---------- 🏠 Hoy (agrupado por avatar) ----------
const STATUS_ES = { done: '✅ listo', running: '⏳ en marcha', waiting_limit: '💤 esperando límite', error: '❌ atascado', waiting_you: '✋ te espera', paused: '⏸ parado', stopped: '⏹ parado' };
async function refreshHome() {
  show('home');
  await loadConfig();
  const list = await loadList();
  const pubs = await api('publish');
  const today = new Date().toDateString();
  $('#hMeta').textContent = `${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} · ⚡ Flow hoy ${CFG.flowToday}/${CFG.dailyFlowCredits} · 🎬 ${CFG.videos.running}/${CFG.videos.max} vídeos a la vez${CFG.videos.waiting ? ` (${CFG.videos.waiting} en cola)` : ''}`;
  const why = (j) => j.status === 'error' ? '❌ Se atascó: ábrelo y pulsa Continuar' : ['paused', 'stopped'].includes(j.status) ? '⏸ Parado: ábrelo y pulsa Continuar' : j.stage === 'review_frames' ? '✋ Tu OK guion + imágenes' : j.stage === 'review_final' ? (j.reviewOk === false ? '❌ La revisión encontró fallos: míralo' : '✋ Dale el OK final') : 'Necesita que lo mires';
  const row = (j, txt) => `<div class="hrow" data-openjob="${j.id}"><span class="dot ${j.status}"></span><div><b>${esc(j.finalName ? j.finalName + ' · ' : '')}${esc(j.title)}</b><small>${esc(txt)}</small></div></div>`;
  $('#hAlerts').innerHTML = CFG.flowToday > CFG.dailyFlowCredits * 0.8 ? `<div class="alert">⚡ Ya van ${CFG.flowToday} de ${CFG.dailyFlowCredits} créditos de Flow hoy.</div>` : '';
  $('#hAvatars').innerHTML = CFG.avatars.map((a) => {
    const mine = list.filter((j) => j.avatar === a.id);
    const wait = mine.filter(needsYou);
    const run = mine.filter((j) => !needsYou(j) && j.status !== 'done');
    const doneToday = mine.filter((j) => j.status === 'done' && new Date(j.createdAt).toDateString() === today);
    const q = pubs[a.id] || { items: [], perDay: 2 };
    const pubToday = q.items.filter((v) => v.at && new Date(v.at).toDateString() === today);
    const flow = mine.filter((j) => new Date(j.createdAt).toDateString() === today).reduce((s, j) => s + ((j.cost || {}).flow || 0), 0);
    return `<div class="hcard"><div class="avhead">${a.sheet ? `<img src="${a.sheet}">` : ''}<div><h3 style="margin:0">${esc(a.name)}</h3><div class="muted" style="font-size:12px">${esc(a.handle)} · día ${a.day} · ${q.perDay} vídeos/día · ⚡ ${flow} cr. hoy</div></div>
        <button class="small primary" data-newfor="${a.id}" style="margin-left:auto">＋ Vídeo</button></div>
      <h4>✋ Te esperan <span class="badge ${wait.length ? 'waiting_you' : ''}">${wait.length}</span></h4>${wait.map((j) => row(j, why(j))).join('') || '<p class="muted">Nada pendiente. 👌</p>'}
      <h4>⏳ En marcha <span class="badge ${run.length ? 'working' : ''}">${run.length}</span></h4>${run.map((j) => row(j, j.status === 'waiting_limit' ? '💤 Esperando el límite de Claude' : stageName(j.stage))).join('') || '<p class="muted">Ninguno.</p>'}
      <h4>✅ Hechos hoy <span class="badge">${doneToday.length}</span> · 📅 por publicar hoy <span class="badge">${pubToday.length}</span></h4>
      ${pubToday.map((v) => `<div class="hrow" data-go="publish" data-goav="${a.id}"><div><b>${esc(v.local)}</b> · ${esc(v.finalName || '')} ${esc(v.title)}</div></div>`).join('')}
    </div>`;
  }).join('');
  document.querySelectorAll('#home [data-openjob]').forEach((b) => b.onclick = () => open(b.dataset.openjob));
  document.querySelectorAll('#home [data-newfor]').forEach((b) => b.onclick = () => openNew({ avatar: b.dataset.newfor }));
  document.querySelectorAll('#home [data-go]').forEach((b) => b.onclick = () => { if (b.dataset.goav) AV = b.dataset.goav; go(b.dataset.go); });
}

// Navegación
function go(view) {
  current = view;
  location.hash = view;
  show(view);
  if (view === 'ideas') ideasSig = '';
  refresh();
  loadList();
}
$('#btnHomeNew').onclick = () => openNew();
$('#btnHomeIdeas').onclick = () => go('ideas');

current = location.hash.slice(1) || 'home';
loadConfig().then(() => loadList()).then(() => refresh());
setInterval(() => { if (current === 'home') refreshHome(); else loadConfig(); }, 60000);
// ---------- Chat de cambios ----------
function chatHtml() {
  const msgs = [{ role: 'assistant', text: '¿Qué quieres cambiar? Dímelo con tus palabras (por ejemplo: "en el clip 3 la cara sale rara", "el hook más corto", "más rápido el final"). Si basta con el montaje, lo arreglo ahí sin gastar Flow.' }, ...(job.chat || [])];
  return `<div class="chat"><h2 class="sec">💬 ¿Qué cambiamos?</h2>
    <div class="chat-log" id="chatLog">${msgs.map((m) => `<div class="msg ${m.role}">${esc(m.text)}</div>`).join('')}</div>
    <form class="chat-in" id="chatForm"><input id="chatIn" placeholder="Escribe aquí lo que quieres cambiar…" autocomplete="off"><button class="primary">Enviar</button></form></div>`;
}
function bindChat() {
  const f = $('#chatForm');
  if (!f) return;
  const log = $('#chatLog');
  log.scrollTop = log.scrollHeight;
  f.onsubmit = async (e) => {
    e.preventDefault();
    const text = $('#chatIn').value.trim();
    if (!text) return;
    log.insertAdjacentHTML('beforeend', `<div class="msg user">${esc(text)}</div><div class="msg assistant" id="thinking">Pensando…</div>`);
    log.scrollTop = log.scrollHeight;
    $('#chatIn').value = '';
    try { await api(`jobs/${job.id}/chat`, { message: text }); } catch {}
    panelSig = '';
    refresh();
  };
}

// ---------- Analista: por qué es viral + variaciones ----------
function analysisHtml(a, src) {
  if (!a) return '';
  return `<div class="notes"><b>🧠 Por qué funciona</b><ul>${(a.porque || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <p><b>Fórmula:</b> ${esc(a.formula || '')}</p></div>
    <div class="cards">${(a.variaciones || []).map((v, i) => `<div class="card"><h3><span>${esc(v.titulo)}</span></h3>
      <div class="muted">Hook: “${esc(v.hook)}”</div><p style="font-size:12px">${esc(v.porque || '')}</p>
      <details><summary class="muted">Guion</summary><pre>${esc(v.guion)}</pre></details>
      <div class="btns"><button class="good" data-var="${i}" data-src="${esc(src)}">🎬 Crear video con esta</button><label class="small" style="margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" data-pick="${i}" style="width:auto"> Lote</label></div></div>`).join('')}</div>
    <div class="btns"><button data-batch="crecimiento">🚀 Hacer las marcadas · Crecimiento</button><button data-batch="venta">💰 Hacer las marcadas · Venta</button></div>`;
}
function bindVariations(a, url) {
  document.querySelectorAll('[data-batch]').forEach((b) => b.onclick = () => {
    const box = b.closest('.btns').previousElementSibling;  // la lista de variaciones justo encima
    const picked = [...box.querySelectorAll('[data-pick]:checked')].map((x) => a.variaciones[x.dataset.pick]);
    makeBatch(picked, url, b.dataset.batch);
  });
  document.querySelectorAll('[data-var]').forEach((b) => b.onclick = async () => {
    const v = a.variaciones[b.dataset.var];
    await openNew({ title: v.titulo, url: url || '', script: cleanScript(v.guion), avatar: (job && job.avatar) || AV });
  });
}
// Las ideas salen en una ventana encima del panel
function showIdeas(a, url) {
  $('#ideasBody').innerHTML = analysisHtml(a, 'job');
  bindVariations(a, url);
  if (!$('#dlgIdeas').open) $('#dlgIdeas').showModal();
}
$('#btnAnalyze').onclick = async () => {
  if (job.analysis) return showIdeas(job.analysis, job.url);
  $('#ideasBody').innerHTML = '<p class="muted" style="padding:30px;text-align:center">🧠 El analista está viendo por qué funciona este vídeo y buscando variaciones…<br>Tarda menos de 1 minuto.</p>';
  $('#dlgIdeas').showModal();
  try { job.analysis = await api(`jobs/${job.id}/analyze`, {}); } catch (e) { $('#ideasBody').innerHTML = `<p class="alert">No pude analizarlo: ${esc(e.message)}</p>`; return; }
  showIdeas(job.analysis, job.url);
  $('#btnAnalyze').textContent = '🧠 Ver ideas';
};window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1) || 'home';
  if (h === current) return;
  if (VIEWS.includes(h)) go(h); else open(h);
});
