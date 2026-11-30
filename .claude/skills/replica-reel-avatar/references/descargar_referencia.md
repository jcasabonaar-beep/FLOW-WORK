# Bajar el reel de referencia (Instagram o Facebook)

Se hace con Claude in Chrome (sesión iniciada en IG/FB), y el archivo cae en **Descargas** del ordenador. Desde ahí se pasa al contenedor con `device_stage_files`.

## Instagram (reel)

1. Abre `https://www.instagram.com/reel/<CÓDIGO>/` en una pestaña nueva y espera unos 5 s.
2. Ejecuta esto en `javascript_tool`, cambiando `<CÓDIGO>` por el del enlace:
```js
const CODE='<CÓDIGO>';
const h=document.documentElement.innerHTML;
const ci=[...h.matchAll(new RegExp('"code":"'+CODE+'"','g'))].map(m=>m.index);
const vs=[...h.matchAll(/"video_versions":\[(.*?)\]/g)].map(m=>({i:m.index,u:JSON.parse('"'+(m[1].match(/"url":"(.*?)"/)[1])+'"')}));
let best=null,bd=1e12; for(const v of vs) for(const c of ci){const d=Math.abs(v.i-c); if(d<bd){bd=d;best=v}}
const b=await (await fetch(best.u)).blob();
const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='ref_'+CODE+'.mp4'; document.body.appendChild(a); a.click();
({distancia:bd, MB:Math.round(b.size/1e6)})
```
- El archivo ya trae vídeo y audio juntos.
- Si `distancia` sale enorme (>5000), puede que haya cogido otro reel. Recarga la página y repite.
- El caption (para ver la marca o el CTA del original):
  `[...document.documentElement.innerHTML.matchAll(/"caption":\{[^}]*?"text":"(.*?)"/g)].map(x=>x[1].slice(0,300))`

## Facebook (reel)

Abre el enlace del reel. Si el reel que se ve no es el del enlace, navega antes a facebook.com y vuelve.
```js
const found=[];const walk=o=>{if(!o||typeof o!=='object')return;for(const k in o){if(k==='manifest_xml'&&typeof o[k]==='string')found.push(o[k]);else walk(o[k])}};
for(const s of document.querySelectorAll('script[type="application/json"]')){if(!s.textContent.includes('manifest_xml'))continue;try{walk(JSON.parse(s.textContent))}catch(e){}}
// Elige el manifest cuyo texto contiene el id del reel del enlace. found[0] no siempre es el bueno.
const x=found.find(m=>m.includes('<ID_DEL_REEL>'))||found[0];
const reps=[...x.matchAll(/<Representation([^>]*)>([\s\S]*?)<\/Representation>/g)];
const bw=r=>+((r[1].match(/bandwidth="(\d+)"/)||[0,0])[1]);
const vid=reps.filter(r=>r[1].includes('video')).sort((a,b)=>bw(b)-bw(a))[0], aud=reps.find(r=>r[1].includes('audio'));
const url=r=>{const t=document.createElement('textarea');t.innerHTML=r[2].match(/<BaseURL>([^<]+)<\/BaseURL>/)[1];return t.value};
for(const [n,r] of [['ref_v.mp4',vid],['ref_a.mp4',aud]]){const b=await (await fetch(url(r))).blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;document.body.appendChild(a);a.click();await new Promise(z=>setTimeout(z,1500))}
'ok'
```
En el contenedor: `ffmpeg -i ref_v.mp4 -i ref_a.mp4 -map 0:v -map 1:a -c:v libx264 -crf 18 -c:a aac ref.mp4`

## Después
```bash
ffmpeg -v error -y -i ref.mp4 -vn -ac 1 -ar 16000 wav/ref.wav
python3 transcribir_lote.py wav/ ref_trans.json          # guion con tiempos
ffmpeg -v error -y -i ref.mp4 -vf "fps=1,scale=270:-1,tile=6x4" ref_sheet_%02d.jpg   # storyboard 1 fps
```
Mira las hojas (Read) y apunta para cada plano: segundo, qué se ve, distancia de cámara, qué sujeta y qué dice.
