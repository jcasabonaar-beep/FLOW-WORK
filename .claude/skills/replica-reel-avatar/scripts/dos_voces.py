"""Vídeos con DOS avatares que hablan (p. ej. dos hermanas): separa el audio aislado por hablante
para pasar cada parte por su voz de ElevenLabs, y luego lo vuelve a juntar.
Uso (en la carpeta del montaje, después de build_cfg.py):
  hablantes.json = lista con el hablante de cada clip en el orden de cfg 'sel', p. ej. ["H","A","B","A",...]
                   (H = persona que NO se cambia, p. ej. el pre-hook; A y B = los dos avatares)
  th.txt         = segundo donde empieza el audio que se manda a ElevenLabs (0 si es todo)
  python3 dos_voces.py split   iso.wav            -> A_in.wav, B_in.wav  (subir cada uno al Voice Changer con su voz)
  python3 dos_voces.py merge   el_A.wav el_B.wav  -> eleven_raw.wav      (después: mezcla_voz.py)
Velocidad del montaje: 1.15 (cámbiala abajo si usas otra)."""
import json,sys,numpy as np,soundfile as sf
SP=1.15
S=json.load(open('full_plan.json'))['segments']; cfg=json.load(open('cfg.json'))
H=json.load(open('hablantes.json')); th=float(open('th.txt').read()) if __import__('os').path.exists('th.txt') else 0.0
files=[s[0] for s in cfg['sel']]; who={f:H[i] for i,f in enumerate(files)}
t=0; spans=[]
for s in S:
    d=(s['out']-s['in'])/SP; spans.append((t-th,t+d-th,who.get(s['file'],'H'))); t+=d
def masks(n,sr):
    ms={'A':np.zeros(n),'B':np.zeros(n)}; r=int(0.015*sr)
    for a,b,sp in spans:
        if sp in ms: ms[sp][max(0,int(a*sr)-r):min(n,int(b*sr)+r)]=1
    k=np.ones(r)/r
    for x in ms: ms[x]=np.clip(np.convolve(ms[x],k,'same'),0,1)
    return ms
mono=lambda x: x.mean(1) if x.ndim>1 else x
if sys.argv[1]=='split':
    x,sr=sf.read(sys.argv[2]); x=mono(x); ms=masks(len(x),sr)
    sf.write('A_in.wav',x*ms['A'],sr); sf.write('B_in.wav',x*ms['B'],sr); print('A_in.wav B_in.wav OK')
else:
    a,sr=sf.read(sys.argv[2]); b,_=sf.read(sys.argv[3]); a,b=mono(a),mono(b)
    n=max(len(a),len(b)); a=np.pad(a,(0,n-len(a))); b=np.pad(b,(0,n-len(b))); ms=masks(n,sr)
    sf.write('eleven_raw.wav',a*ms['A']+b*ms['B'],sr); print('eleven_raw.wav OK')
