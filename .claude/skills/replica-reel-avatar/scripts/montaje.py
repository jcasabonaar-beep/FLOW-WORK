#!/usr/bin/env python3
"""Montaje en UNA sola codificación (base: edit12.py de Mohammed + build.py de Bilal + zoom digital en el mismo grafo).

Uso:
  python3 montaje.py plan.json salida.mp4 [--speed 1.15] [--ass subs.ass] [--size 720x1280] [--fps 24]
                     [--crf 21] [--lufs -16] [--preview]

plan.json (lo escribe plan.py, o a mano):
{
  "segments": [
    {"clip": "c1", "file": "clips/c1.mp4", "in": 0.00, "out": 1.215},
    {"clip": "c1", "file": "clips/c1.mp4", "in": 1.475, "out": 2.075,
     "zoom": "0:1.0:0.5:0.5;1.8:1.12:0.5:0.6"},          # opcional: t:z:cx:cy en segundos DEL CLIP
    ...
  ],
  "gain_window": {"c3": [0.4, 2.1]}                      # opcional: medir volumen solo aquí (p.ej. batidora)
}

Qué hace, todo dentro de un único filter_complex:
  - recorte exacto de cada segmento, fps fijo, escala lanczos al tamaño final;
  - zoom/encuadre digital por fotogramas clave (curva coseno) si el segmento lo pide (gratis, sin regenerar);
  - ganancia FIJA por CLIP (se mide una vez por clip en su ventana de voz; nunca loudnorm por segmento,
    así un clip partido en trozos no cambia de volumen entre trozos);
  - fundidos de 12 ms en cada empalme (sin clics);
  - concat -> limitador -> velocidad (setpts + atempo) -> subtítulos ASS opcionales -> x264 una vez.
"""
import json, re, subprocess, sys, argparse, math

ap = argparse.ArgumentParser()
ap.add_argument('plan'); ap.add_argument('out')
ap.add_argument('--speed', type=float, default=1.2)
ap.add_argument('--ass', default=None, help='subtítulos ASS ya en tiempos del montaje FINAL (tras acelerar)')
ap.add_argument('--size', default='720x1280')
ap.add_argument('--fps', type=int, default=24)
ap.add_argument('--crf', type=int, default=21)
ap.add_argument('--lufs', type=float, default=-16.0)
ap.add_argument('--preview', action='store_true', help='540x960 CRF 28, para mandar por chat')
ap.add_argument('--voz', default=None, help='audio de voz nuevo (ElevenLabs); los segmentos deben traer "voz_in" (lo pone voz_remontaje.py)')
a = ap.parse_args()

P = json.load(open(a.plan))
segs = P['segments'] if isinstance(P, dict) else P
gw = P.get('gain_window', {}) if isinstance(P, dict) else {}
W, H = (int(x) for x in a.size.split('x'))
if a.preview: W, H, a.crf = 540, 960, 28

def clip_id(s): return s.get('clip') or s['file']

def lufs(f, t0, t1):
    r = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-ss', f'{t0:.3f}', '-to', f'{t1:.3f}', '-i', f,
                        '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m = re.findall(r'I:\s+(-?[\d.]+) LUFS', r)
    v = float(m[-1]) if m else a.lufs
    return a.lufs if v < -60 else v           # silencio total: no tocar

# ganancia por clip: una medida sobre la ventana de voz del clip (unión de sus segmentos o gain_window)
gain = {}
for s in ([] if a.voz else segs):
    k = clip_id(s)
    if k in gain: continue
    if k in gw: t0, t1 = gw[k]
    else:
        mine = [x for x in segs if clip_id(x) == k]
        t0, t1 = min(x['in'] for x in mine), max(x['out'] for x in mine)
    gain[k] = max(-12.0, min(12.0, a.lufs - lufs(s['file'], t0, t1)))

def zoom_expr(keys, t_off):
    """keys 't:z:cx:cy;...' (tiempos del clip) -> 3 expresiones ffmpeg de t (tiempo del segmento)."""
    K = [tuple(float(v) for v in k.split(':')) for k in keys.split(';') if k.strip()]
    K = [(t - t_off, z, cx, cy) for t, z, cx, cy in K]
    def piece(i):                          # valor del índice i (1=z,2=cx,3=cy) como expresión
        e = f'{K[-1][i]}'
        for (ta, *va), (tb, *vb) in reversed(list(zip(K, K[1:]))):
            A, B = va[i - 1], vb[i - 1]
            d = max(tb - ta, 1e-3)
            seg = f'({A}+({B}-{A})*(1-cos(PI*clip((t-{ta})/{d},0,1)))/2)'
            e = f'if(lt(t,{tb}),{seg},{e})'
        return f'if(lt(t,{K[0][0]}),{K[0][i]},{e})'
    return piece(1), piece(2), piece(3)

inputs, fc = [], []
files = []
for s in segs:
    if s['file'] not in files: files.append(s['file'])
for f in files: inputs += ['-i', f]
if a.voz: inputs += ['-i', a.voz]; NV = len(files)

for i, s in enumerate(segs):
    n = files.index(s['file']); d = s['out'] - s['in']
    if d < 0.2: print(f'AVISO: segmento {i} dura {d:.3f}s (<0,2 s)', file=sys.stderr)
    v = (f"[{n}:v]trim=start={s['in']:.3f}:end={s['out']:.3f},setpts=PTS-STARTPTS,fps={a.fps},"
         f"scale={W}:{H}:flags=lanczos,setsar=1")
    if s.get('zoom'):
        z, cx, cy = zoom_expr(s['zoom'], s['in'])
        v += (f",scale=w='trunc({W}*({z})/2)*2':h='trunc({H}*({z})/2)*2':eval=frame:flags=lanczos,"
              f"crop={W}:{H}:x='(iw-{W})*({cx})':y='(ih-{H})*({cy})',setsar=1")
    fc.append(v + f"[v{i}];")
    g = gain.get(clip_id(s), 0.0)
    if a.voz:   # voz nueva: el trozo de voz alineado con ESTE trozo de vídeo; el volumen se iguala al final
        vi = s['voz_in']
        fc.append(f"[{NV}:a]atrim=start={vi:.4f}:end={vi + d:.4f},asetpts=PTS-STARTPTS,aresample=48000,"
                  f"aformat=channel_layouts=stereo,afade=t=in:st=0:d=0.01,afade=t=out:st={max(d-0.01,0):.3f}:d=0.01[a{i}];")
        print(f"{i:02d} {s['file']} {s['in']:.3f}-{s['out']:.3f} voz@{vi:.3f}" + (' zoom' if s.get('zoom') else ''))
        continue
    fc.append(f"[{n}:a]atrim=start={s['in']:.3f}:end={s['out']:.3f},asetpts=PTS-STARTPTS,"
              f"aresample=48000,aformat=channel_layouts=stereo,volume={g:.2f}dB,"
              f"afade=t=in:st=0:d=0.012,afade=t=out:st={max(d-0.012,0):.3f}:d=0.012[a{i}];")
    print(f"{i:02d} {s['file']} {s['in']:.3f}-{s['out']:.3f} gain {g:+.1f} dB" + (' zoom' if s.get('zoom') else ''))

N = len(segs)
fc.append(''.join(f'[v{i}][a{i}]' for i in range(N)) + f'concat=n={N}:v=1:a=1[vc][ac];')
vtail = f'[vc]setpts=PTS/{a.speed},fps={a.fps}'
if a.ass: vtail += f",ass='{a.ass}'"
fc.append(vtail + '[v];')
fc.append(f'[ac]atempo={a.speed},loudnorm=I={a.lufs}:TP=-1.5[a]' if a.voz else f'[ac]alimiter=limit=0.89:level=false,atempo={a.speed}[a]')

cmd = ['ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', *inputs, '-filter_complex', ''.join(fc), '-map', '[v]', '-map', '[a]',
       '-c:v', 'libx264', '-preset', 'slow', '-crf', str(a.crf), '-pix_fmt', 'yuv420p', '-r', str(a.fps),
       '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', a.out]
subprocess.run(cmd, check=True)
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', a.out],
                           capture_output=True, text=True).stdout)
mb = __import__('os').path.getsize(a.out) / 1e6
print(f'OK {a.out}  {dur:.2f}s  {mb:.1f} MB' + ('  >30 MB: sube --crf y vuelve a montar DESDE LOS CLIPS' if mb > 30 else ''))
