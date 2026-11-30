// =====================================================================================
// AYUDANTES PARA GOOGLE FLOW (pegar con Claude in Chrome -> javascript_tool en la pestaña del PROYECTO)
// Probados en Flow en español (nov-2026). Si Flow está en inglés, cambia los textos marcados con  // ES
//
// REGLAS IMPORTANTES
//  1. Flow bloquea eval() en llamadas con await (Trusted Types). Pega este archivo ENTERO en una llamada
//     SIN await. Después llama a las funciones en otras llamadas.
//  2. Guárdalo en localStorage para recargarlo tras recargar la página:
//        localStorage.kitFlow = <este archivo como texto>   ->  luego: eval(localStorage.kitFlow)
//  3. El botón ENVIAR (flecha) NO funciona con .click() de JavaScript: Flow ignora clics sintéticos.
//     Prepara el prompt con JS y pulsa la flecha con un clic REAL (computer -> left_click en la flecha).
//     Con browser_batch: [prep JS, left_click flecha, prep JS, left_click flecha, ...]
//  4. Pon una MARCA al principio de cada prompt (p. ej. "R01A_E1 ", "V01 "): sirve para encontrar
//     cada fila luego y descargarla con su nombre.
// =====================================================================================

window.sl = ms => new Promise(r => setTimeout(r, ms));

// Escribe el prompt en el cuadro de texto (sustituye lo que hubiera)
window.setPromptT = (t) => { const e = [...document.querySelectorAll('[contenteditable=true]')].pop(); e.focus(); document.execCommand('selectAll'); document.execCommand('insertText', false, t); return 'ok' };

// Botón "+" del compositor (añadir recurso)
window.plusBtn = () => { const bs = [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0 && /^add_2|^add$/.test(b.innerText.trim())); return bs.pop() };

// Cuántas miniaturas hay adjuntas en el compositor (orientativo)
window.chips = () => [...document.querySelectorAll('img')].filter(i => { const r = i.getBoundingClientRect(); return r.top > 300 && r.width > 20 && r.width < 80 }).length;

// Vacía el compositor (quita adjuntos y texto)
window.clearComp = async () => { for (let k = 0; k < 6; k++) { const x = [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0 && b.innerText.trim() === 'close' && b.getBoundingClientRect().top > 300); if (!x.length) break; x[x.length - 1].click(); await sl(500) } setPromptT(''); return 'ok' };

// Adjunta un recurso por su NOMBRE exacto. type = 'Personaje' (personaje guardado) o 'Imagen' (imagen subida/generada)  // ES
window.addRef = async (name, type) => {
  const pb = plusBtn(); if (!pb) return 'noplus'; pb.click(); await sl(1500);
  const inp = [...document.querySelectorAll('input')].find(x => (x.getAttribute('aria-label') || x.placeholder || '').includes('Buscar recursos')); // ES
  if (!inp) return 'noinput';
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, name);
  inp.dispatchEvent(new Event('input', { bubbles: true })); await sl(2000);
  const opts = [...document.querySelectorAll('[role=option]')].filter(o => o.getBoundingClientRect().width > 0);
  const o = opts.find(o => { const t = o.innerText; return t.split('\n')[0].trim().replace(/\.(jpg|png)$/, '') === name && (!type || t.includes(type)) });
  if (!o) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 'noopt:' + opts.map(x => x.innerText.split('\n')[0]).join(',') }
  o.click(); await sl(800);
  const add = [...document.querySelectorAll('button')].find(b => /Añadir a petición/.test(b.innerText) && b.getBoundingClientRect().width > 0); // ES
  if (add) { add.click(); await sl(800) }
  return 'ok';   // los personajes se añaden directamente: 'ok' o 'noadd' son normales
};

// MODO VÍDEO (Fotogramas): pone una imagen subida como fotograma de INICIO
window.ponerInicio = async (imgName) => {
  const ini = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Inicio' && b.classList.contains('empty-chip')); // ES
  if (!ini) return 'noinicio (¿está en modo Vídeo > Fotogramas y el compositor vacío?)';
  ini.click(); await sl(1500);
  const inp = [...document.querySelectorAll('input')].find(x => (x.getAttribute('aria-label') || x.placeholder || '').includes('Buscar recursos')); // ES
  if (!inp) return 'noinput';
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, imgName);
  inp.dispatchEvent(new Event('input', { bubbles: true })); await sl(2200);
  const o = [...document.querySelectorAll('[role=option]')].filter(o => o.getBoundingClientRect().width > 0).find(o => o.innerText.split('\n')[0].trim().replace(/\.(jpg|png)$/, '') === imgName);
  if (!o) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 'noopt ' + imgName }
  o.click(); await sl(1000);
  const add = [...document.querySelectorAll('button')].find(b => /Añadir a petición/.test(b.innerText) && b.getBoundingClientRect().width > 0); // ES
  if (add) { add.click(); await sl(1200) }
  return 'ok';
};

// ---------- PREPARAR UNA IMAGEN ----------
// window.IMG = { 'R01A_E1': {ref:['Mi Personaje','Personaje'], prod:['mi_producto','Imagen'] | null, P:'prompt en inglés'} , ... }
window.prepImg = async (mark) => {
  const s = IMG[mark]; await clearComp(); await sl(400); const out = [];
  if (s.ref) out.push(await addRef(s.ref[0], s.ref[1]));
  if (s.prod) out.push(await addRef(s.prod[0], s.prod[1]));
  setPromptT(mark + ' ' + s.P); return mark + ' ' + out.join(',') + ' adjuntos:' + chips();
};

// ---------- PREPARAR UN CLIP ----------
// window.CLIPS = { 'V01': {img:'r01_A_E1_a', dur:8, P:'prompt del clip'}, ... }
// Ajusta la DURACIÓN a mano en los ajustes antes de cada grupo (lanza primero todos los de 8 s, luego 6 s, luego 4 s)
window.prepClip = async (mark) => {
  const c = CLIPS[mark]; await clearComp(); await sl(500);
  const r = await ponerInicio(c.img); setPromptT(mark + ' ' + c.P); await sl(400);
  return mark + ' ' + c.img + ' ' + c.dur + 's ' + r;
};

// ---------- ESTADO DE LAS FILAS ----------
window.SC = () => [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 200 && getComputedStyle(e).overflowY.match(/auto|scroll/)).sort((a, b) => b.clientHeight - a.clientHeight)[0];
window.filaDe = (el) => { let r = el; for (let k = 0; k < 14; k++) { r = r.parentElement; if (!r) return null; if (r.getBoundingClientRect().width > 800) return r } return null };
// Devuelve el estado de las filas visibles cuyo prompt empieza por el prefijo: % de progreso, 'Error' o 'listo'
window.estado = (prefijo) => [...document.querySelectorAll('*')].filter(x => x.children.length === 0 && x.textContent.trim().startsWith(prefijo)).map(e => { const r = filaDe(e); return e.textContent.trim().split(' ')[0] + ':' + ((r && r.innerText.match(/\d+ ?%|Error/g)) || ['listo']).join('|') });

// ---------- DESCARGAR IMÁGENES A RESOLUCIÓN COMPLETA (un .zip con nombres <MARCA>_a/_b.jpg) ----------
// Recorre la página entera; las filas se van pintando al hacer scroll.
window.descargarImagenes = async (prefijo, nombreZip) => {
  const G = {}; const sc = SC(); sc.scrollTop = 0; await sl(1500);
  for (let i = 0; i < 300; i++) {
    for (const e of [...document.querySelectorAll('*')].filter(x => x.children.length === 0 && x.textContent.trim().startsWith(prefijo))) {
      const m = e.textContent.trim().split(' ')[0]; let r = e;
      for (let k = 0; k < 14; k++) { r = r.parentElement; if (!r) break; const ims = [...r.querySelectorAll('img')].filter(im => im.getBoundingClientRect().width > 80); if (ims.length >= 2) { G[m] = ims.slice(0, 2).map(im => im.src); break } }
    }
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += 500; await sl(800);
  }
  const z = new JSZip();   // JSZip ya viene cargado en Flow
  for (const [m, srcs] of Object.entries(G)) for (let j = 0; j < srcs.length; j++) {
    const b = await (await fetch(srcs[j].replace(/=s\d+-rw/, '=s0'))).blob();   // =s0 = resolución completa (768x1376)
    z.file(m + '_' + 'ab'[j] + '.jpg', b);
  }
  const out = await z.generateAsync({ type: 'blob' }); const a = document.createElement('a'); a.href = URL.createObjectURL(out); a.download = nombreZip || 'imagenes.zip'; document.body.appendChild(a); (window.__ac || HTMLAnchorElement.prototype.click).call(a);
  return Object.keys(G).sort();
};
// OJO: comprueba la hoja de contacto. Si una fila estaba aún generando, puede coger miniaturas de otra fila:
// vuelve a bajar solo esa.

// ---------- DESCARGAR VÍDEOS (botón "Descargar" de cada fila, renombrado con su MARCA) ----------
// Flow descarga un .zip con las 2 tomas por fila. Interceptamos el enlace, lo metemos en zips de ~110 MB
// (r_vids_1.zip, r_vids_2.zip...) y así cada toma queda con el nombre de su marca.
window.descargarVideos = async (prefijo, base) => {
  window.__ac = window.__ac || HTMLAnchorElement.prototype.click; window.CAP = [];
  HTMLAnchorElement.prototype.click = function () { const h = this.href; window.CAP.push({ p: fetch(h).then(r => r.blob()), d: this.download }); };
  window.DL = []; window.DLDONE = false; const HECHO = {};
  let z = new JSZip(), sz = 0, part = 1;
  const flush = async () => { if (!sz) return; const out = await z.generateAsync({ type: 'blob', compression: 'STORE' }); const a = document.createElement('a'); a.href = URL.createObjectURL(out); a.download = (base || 'vids') + '_' + part + '.zip'; document.body.appendChild(a); window.__ac.call(a); DL.push('ZIP' + part); part++; z = new JSZip(); sz = 0; await sl(4000) };
  const sc = SC(); sc.scrollTop = 0; await sl(1500);
  for (let s = 0; s < 600; s++) {
    await sl(400);
    for (const e of [...document.querySelectorAll('*')].filter(x => x.children.length === 0 && x.textContent.trim().startsWith(prefijo))) {
      const r = filaDe(e); if (!r) continue; const m = e.textContent.trim().split(' ')[0];
      const id = m + '#' + Math.round(r.getBoundingClientRect().top + sc.scrollTop); if (HECHO[id]) continue;
      if (/\d+ ?%/.test(r.innerText)) continue;          // aún generando: se coge en otra pasada
      HECHO[id] = 1;
      const b = [...r.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.innerText).includes('Descargar')); // ES
      if (!b) { DL.push(m + ' sin boton (¿error?)'); continue }
      const n0 = CAP.length; b.click(); for (let w = 0; w < 40 && CAP.length === n0; w++) await sl(500);
      if (CAP.length === n0) { DL.push(m + ' no capturado'); continue }
      const c = CAP[CAP.length - 1]; const bl = await Promise.race([c.p, sl(30000).then(() => null)]); if (!bl) { DL.push(m + ' timeout'); continue }
      const ext = c.d.endsWith('.zip') ? 'zip' : 'mp4'; let nm = m, q = 2; while (z.file(nm + '.' + ext)) nm = m + '_' + (q++);
      z.file(nm + '.' + ext, bl); sz += bl.size; DL.push(nm + ' ' + ext);
      if (sz > 110e6) await flush();
    }
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += 350; await sl(500);
  }
  await flush(); DLDONE = true; HTMLAnchorElement.prototype.click = window.__ac;
};
// Uso: descargarVideos('V', 'r01_vids')   (no lo esperes con await: tarda varios minutos)
//      y consulta en otra llamada:  [DL.length, DLDONE, DL.slice(-5)]
// Si al final faltan marcas (filas que no se pintaron a tiempo), vuelve a lanzarlo: las ya bajadas se repiten,
// así que mejor filtra por prefijo más concreto (p. ej. 'V0').

// ---------- SUBIR IMÁGENES A FLOW (para usarlas como fotograma de inicio) ----------
// 1) JS:  window.__oc=HTMLInputElement.prototype.click; HTMLInputElement.prototype.click=function(){ if(this.type==='file'){document.body.appendChild(this);return} return window.__oc.call(this) }
// 2) clic real en el "+" de arriba a la derecha -> "Subir"
// 3) find "file input" -> file_upload con las rutas (máx. ~10 MB por llamada: manda 15-17 jpg cada vez)
// 4) JS: HTMLInputElement.prototype.click=window.__oc
// El nombre del archivo (sin .jpg) es el que luego buscas con ponerInicio() / addRef().
