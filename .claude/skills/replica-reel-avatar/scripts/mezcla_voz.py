"""Mezcla la voz de ElevenLabs (Voice Changer) con los efectos de sonido del vídeo original.
Uso (en la carpeta del vídeo):
  ffmpeg -i video.mp4 -vn -ac 1 -ar 44100 orig_audio.wav        # audio del montaje
  (iso.wav = Voice Isolator de ElevenLabs sobre ese audio, 44.1 kHz mono)
  (eleven_raw.wav = Voice Changer con la voz del avatar sobre iso.wav, 44.1 kHz)
  python3 mezcla_voz.py   -> mix.wav
  ffmpeg -i video.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-14:TP=-1.5 -c:a aac -b:a 192k final.mp4
Alinea la voz nueva con la original, quita la voz vieja y deja solo los SFX (golpes, vertidos, clinks).
"""
import numpy as np, soundfile as sf
def mono(x): return x.mean(1) if x.ndim>1 else x
o,sr=sf.read('orig_audio.wav'); o=mono(o)
i,sri=sf.read('iso.wav'); i=mono(i)
e,sre=sf.read('eleven_raw.wav'); e=mono(e)
assert sr==sri==sre, f'frecuencias distintas {sr} {sri} {sre}: convierte todo a 44100 con ffmpeg -ar 44100'
n=len(o); i=np.pad(i,(0,max(0,n-len(i))))[:n]
h=sr//100
def env(x):
    m=len(x)//h; return np.sqrt((x[:m*h].reshape(m,h)**2).mean(1))
a,b=env(i),env(e); L=min(len(a),len(b)); a,b=a[:L]-a[:L].mean(),b[:L]-b[:L].mean()
lags=range(-20,21); c=[np.dot(a[max(0,-l):L-max(0,l)],b[max(0,l):L-max(0,-l)]) for l in lags]
lag=list(lags)[int(np.argmax(c))]; print('desfase (x10ms):',lag)
s=lag*h; e=e[s:] if s>0 else np.pad(e,(-s,0)); e=np.pad(e,(0,max(0,n-len(e))))[:n]
m=n//h
def rms(x): return np.sqrt((x[:m*h].reshape(m,h)**2).mean(1))+1e-6
mask=np.clip((np.clip(rms(i)/rms(o),0,1)-0.2)/0.5,0,1); mask=np.convolve(mask,np.ones(5)/5,'same')
mask=np.repeat(mask,h); mask=np.pad(mask,(0,n-len(mask)),'edge')
sfx=o*(1-mask); g=np.sqrt((i**2).mean())/np.sqrt((e**2).mean())
mix=e*g+sfx; pk=np.abs(mix).max(); mix=mix/pk*0.95 if pk>0.95 else mix
sf.write('sfx.wav',sfx,sr); sf.write('mix.wav',mix,sr); print('mix.wav OK')
