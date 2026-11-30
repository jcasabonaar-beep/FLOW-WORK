# Fragmentos JavaScript para Chrome (Claude in Chrome → javascript_tool)

Chrome bloquea las descargas normales de Flow (y a veces cualquier `a.click()` desde la pestaña del proyecto). Lo que SÍ funciona siempre: capturar las URLs en la pestaña del proyecto, guardarlas en `localStorage` (mismo dominio `flow.google.com`), abrir una **pestaña nueva** en `https://flow.google.com/u/<N>/`, bajarlas allí empaquetadas en un **.tar** y descargar ese único archivo. Luego en el Mac: `tar -xf archivo.tar -C carpeta`.

`<N>` = número de cuenta de Google en la URL de Flow (p. ej. `/u/3/`). Cópialo de la URL del proyecto.

---

## 1. Descargar el reel de referencia de Facebook (1080p + audio)

En la pestaña del reel (`facebook.com/reel/<id>`). Si el reel que se ve no es el del enlace, navega primero a `facebook.com` y luego al enlace otra vez.

```js
const found=[];const walk=o=>{if(!o||typeof o!=='object')return;for(const k in o){if(k==='manifest_xml'&&typeof o[k]==='string')found.push(o[k]);else walk(o[k])}};
for(const s of document.querySelectorAll('script[type="application/json"]')){if(!s.textContent.includes('manifest_xml'))continue;try{walk(JSON.parse(s.textContent))}catch(e){}}
// found[0] = el reel abierto (comprueba la duración: mediaPresentationDuration)
const x=found[0];const reps=[...x.matchAll(/<Representation([^>]*)>([\s\S]*?)<\/Representation>/g)];
const get=lab=>{const r=reps.find(r=>lab?r[1].includes('FBQualityLabel="'+lab+'"'):r[1].includes('audio/mp4'));const t=document.createElement('textarea');t.innerHTML=r[2].match(/<BaseURL>([^<]+)<\/BaseURL>/)[1];return t.value};
const L=[['v',get('1080p')],['a',get(null)]];
// + función TAR (sección 4) con nombre 'ref.tar'
```
En el contenedor: `ffmpeg -i v.mp4 -i a.mp4 -map 0:v -map 1:a -c copy ref.mp4`

## 2. Capturar las URLs de las IMÁGENES de Flow (pestaña del proyecto, vista de cuadrícula)

Las más recientes salen arriba a la izquierda. `=s2000-rw` da la imagen a resolución completa (768×1376).
```js
const imgs=[...document.querySelectorAll('img')].filter(i=>{const r=i.getBoundingClientRect();return r.top>20&&r.top<160&&i.width>50&&i.alt.startsWith('Recuadro')}).sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left).slice(0,14);
const L=imgs.map((i,k)=>['img'+String(k).padStart(2,'0'),i.src.replace(/=s\d+-rw/,'=s2000-rw'),i.closest('[aria-label]')?.getAttribute('aria-label')]);
localStorage.setItem('misImgs',JSON.stringify(L)); L.map(x=>x[0]+' '+x[2])
```
(`alt` en español: 'Recuadro que muestra la imagen…'. Si Flow está en inglés, cambia el filtro.)

## 3. Capturar las URLs de los VÍDEOS de Flow

Abre el vídeo más reciente (clic en su miniatura → vista de edición). Arriba aparece una tira con todas las generaciones. Este script recorre las N primeras, pulsa «Descargar → 720p» en cada una y captura la URL firmada (no descarga nada):
```js
window._of=window._of||window.fetch;window.fetch=async(...a)=>{const r=await window._of(...a);try{const u=(typeof a[0]==='string'?a[0]:a[0].url);if(/flow-content\.google\/video/.test(u))(window._caps=window._caps||[]).push(u)}catch(e){};return r};
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const N=4, names=['hook_a','hook_b','paso1_a','paso1_b'];
const strip=[...document.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect();return r.top<80&&b.querySelector('img')}).slice(0,N);
const res=[];
for(let i=0;i<N;i++){strip[i].click();await sl(1500);
 const d=[...document.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')=='Descargar contenido multimedia');d.click();await sl(700);
 const mi=[...document.querySelectorAll('[role=menuitem]')].find(m=>m.innerText.startsWith('720p'));
 if(!mi){res.push([names[i],null]);continue}   // era una imagen, no un vídeo
 window._caps=[];mi.click();let t=0;while(!window._caps.length&&t<20){await sl(300);t++}
 res.push([names[i],window._caps[0]]);await sl(400)}
localStorage.setItem('misVids',JSON.stringify(res.filter(r=>r[1])));
[strip.map(s=>s.getAttribute('aria-label')), res.map(r=>r[0]+(r[1]?' ok':' NONE'))]
```
- Mira las etiquetas (`aria-label`) que devuelve para asegurarte de que son los clips que crees.
- Más de ~10 clips en una sola llamada puede tardar >45 s y dar «timeout»: el script sigue corriendo; espera 30 s y lee `window._res`/`localStorage`.
- Las URLs firmadas caducan en unas horas: descárgalas en seguida.

## 4. Descargar todo en un .tar (pestaña NUEVA)

1. `tabs_create_mcp` → `navigate` a `https://flow.google.com/u/<N>/` (para tener el mismo `localStorage`).
2. Ejecuta (cambia `'misVids'` / nombre del tar):
```js
const L=JSON.parse(localStorage.getItem('misVids'));const enc=new TextEncoder();const parts=[];
function hdr(name,size){const h=new Uint8Array(512);const w=(s,o,l)=>{const b=enc.encode(s);h.set(b.slice(0,l),o)};w(name,0,100);w('0000644\0',100,8);w('0000000\0',108,8);w('0000000\0',116,8);w(size.toString(8).padStart(11,'0')+'\0',124,12);w(Math.floor(Date.now()/1000).toString(8).padStart(11,'0')+'\0',136,12);w('        ',148,8);w('0',156,1);w('ustar\0',257,6);w('00',263,2);let s=0;for(const x of h)s+=x;w(s.toString(8).padStart(6,'0')+'\0 ',148,8);return h}
const out=[];for(const [n,u] of L){const r=await fetch(u);const ct=r.headers.get('content-type')||'';const ext=ct.includes('video')?'mp4':ct.includes('webp')?'webp':ct.includes('png')?'png':'jpg';const b=new Uint8Array(await r.arrayBuffer());parts.push(hdr(n+'.'+ext,b.length));parts.push(b);const pad=(512-b.length%512)%512;if(pad)parts.push(new Uint8Array(pad));out.push(n+':'+b.length)}
parts.push(new Uint8Array(1024));const blob=new Blob(parts);const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='clips1.tar';document.body.appendChild(a);a.click();out
```
- Para vídeos, si la URL es de `flow-content.google` y el fetch falla por CORS, navega la pestaña nueva a la URL del PRIMER vídeo (`location.href=L[0][1]`) y ejecuta el script allí (mismo origen).
- **Cierra la pestaña nueva** al terminar (`tabs_close_mcp`).
3. En el Mac (device_bash): `cd ~/mnt/Downloads && mkdir -p proyecto/clips && tar -xf clips1.tar -C proyecto/clips`
4. `device_stage_files` → los archivos aparecen en `/mnt/user-data/uploads/Downloads/...` → cópialos a la carpeta de trabajo.

## 5. Ver una imagen de Flow en grande sin descargarla

```js
window._ov=document.createElement('img');_ov.style.cssText='position:fixed;left:0;top:0;height:100vh;z-index:9999999;background:#000';document.body.appendChild(_ov);_ov.src='<URL =s2000-rw>';
```
Luego `zoom` sobre la zona izquierda. Quitar: `_ov.remove()`.
