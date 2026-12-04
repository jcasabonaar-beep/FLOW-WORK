"""Mezcla la voz de ElevenLabs (Voice Changer) con los sonidos del vídeo montado (golpes, vertidos, clinks).
Uso: python mix_voice.py <orig.wav> <clean.wav> <eleven.wav> <salida.wav> [--iso]
  --iso      = clean.wav es la voz aislada por el Voice Isolator: entonces se separan los sonidos de
               cocina (burbujas, golpes) del audio original y suenan SIEMPRE, también debajo de la voz
  orig.wav   = audio del montaje (44.1 kHz)
  clean.wav  = ese audio limpio (lo que se mandó a ElevenLabs)
  eleven.wav = la voz del avatar que devolvió el Voice Changer
Alinea la voz nueva con la original, quita la voz vieja y deja solo los efectos donde no habla.
(Es el mismo método que scripts/mezcla_voz.py de la habilidad replica-reel-avatar.)
"""
import sys
import subprocess

import numpy as np


def load(path, sr=44100):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy(), sr


orig_p, clean_p, el_p, out_p = sys.argv[1:5]
ISO = "--iso" in sys.argv[5:]
AMB = sys.argv[sys.argv.index("--amb") + 1] if "--amb" in sys.argv else None
o, sr = load(orig_p)
i, _ = load(clean_p)
e, _ = load(el_p)
n = len(o)
i = np.pad(i, (0, max(0, n - len(i))))[:n]
h = sr // 100


def env(x):
    m = len(x) // h
    return np.sqrt((x[:m * h].reshape(m, h) ** 2).mean(1))


a, b = env(i), env(e)
L = min(len(a), len(b))
a, b = a[:L] - a[:L].mean(), b[:L] - b[:L].mean()
lags = range(-20, 21)
c = [np.dot(a[max(0, -l):L - max(0, l)], b[max(0, l):L - max(0, -l)]) for l in lags]
lag = list(lags)[int(np.argmax(c))]
print("desfase (x10ms):", lag)
s = lag * h
e = e[s:] if s > 0 else np.pad(e, (-s, 0))
e = np.pad(e, (0, max(0, n - len(e))))[:n]
m = n // h


def rms(x):
    return np.sqrt((x[:m * h].reshape(m, h) ** 2).mean(1)) + 1e-6


mask = np.clip((np.clip(rms(i) / rms(o), 0, 1) - 0.2) / 0.5, 0, 1)
# Donde habla la voz nueva (o habla la vieja) se quita TODO el audio original: sin el Voice Isolator
# el "clean" es casi igual al original y la máscara de arriba dejaba pasar la voz de Flow (se oían dos voces).
def vad(x):
    r = rms(x)
    thr = max(0.015, 0.12 * np.percentile(r, 95))
    v = (r > thr).astype(np.float32)
    k = 15  # 150 ms antes y después de cada palabra
    return np.convolve(v, np.ones(2 * k + 1), "same") > 0


speech = vad(e) | vad(i)
mask = np.maximum(mask, speech.astype(np.float32))
mask = np.convolve(mask, np.ones(5) / 5, "same")
mask = np.repeat(mask, h)
mask = np.pad(mask, (0, n - len(mask)), "edge")
sfx = o * (1 - mask)


def stft(x, n=2048, hop=512):
    w = np.hanning(n).astype(np.float32)
    x = np.pad(x, (n, n + n))
    frames = np.lib.stride_tricks.sliding_window_view(x, n)[::hop] * w
    return np.fft.rfft(frames, axis=1), w


def istft(X, w, length, n=2048, hop=512):
    frames = np.fft.irfft(X, n=n, axis=1) * w
    out = np.zeros(hop * (len(frames) - 1) + n, np.float32)
    norm = np.zeros_like(out)
    for k, f in enumerate(frames):
        out[k * hop:k * hop + n] += f
        norm[k * hop:k * hop + n] += w ** 2
    out = out / np.maximum(norm, 1e-6)
    return out[n:n + length]


if AMB:
    # Fondo de cocina real (trozos sin voz de cada clip, ver ambience.py): nada de separar, nada metálico.
    # Donde habla: ese fondo un poco más bajo. En las pausas: el audio original del vídeo (mismo sonido, sincronizado).
    a, _ = load(AMB)
    a = np.pad(a, (0, max(0, n - len(a))))[:n]
    talk = vad(e)  # solo la voz nueva: sin Isolator, el audio "limpio" lleva también las burbujas
    sp = np.repeat(np.convolve(talk.astype(np.float32), np.ones(5) / 5, "same"), h)
    sp = np.pad(sp, (0, n - len(sp)), "edge")
    ro, ra = rms(o), rms(a)
    quiet = (~talk) & (ro > 1e-4) & (ra > 1e-4)
    k = float(np.median(ro[quiet] / ra[quiet])) if quiet.sum() > 20 else 1.5
    k = float(np.clip(k, 0.3, 4.0))
    # Tope: el fondo nunca a menos de 24 dB por debajo de la voz (que no se oiga "ruido" debajo de lo que dice)
    ve = float(np.sqrt((e ** 2).mean()) * (np.sqrt((i ** 2).mean()) / (np.sqrt((e ** 2).mean()) + 1e-9)))
    ae = float(np.sqrt((a ** 2).mean()) * k * 0.7) + 1e-9
    k *= min(1.0, (ve * 10 ** (-24 / 20)) / ae)
    print("fondo real, ganancia", round(k, 2))
    sfx = a * k * 0.7 * sp + o * (1 - sp)
elif ISO:
    # Sonidos de cocina = audio original menos la voz aislada (máscara de Wiener, con margen para no dejar voz)
    O, w = stft(o)
    V, _ = stft(i)
    po, pv = np.abs(O) ** 2, np.abs(V) ** 2
    # Las potencias se suavizan ANTES de la máscara (tiempo ±3 tramas, frecuencia ±3 bandas): una máscara
    # que salta de banda en banda suena "metálica" (ruido musical). Así el fondo queda suave y natural.
    def smooth(P, kt=7, kf=7):
        P = np.apply_along_axis(lambda r: np.convolve(r, np.ones(kf) / kf, "same"), 1, P)
        return np.apply_along_axis(lambda c: np.convolve(c, np.ones(kt) / kt, "same"), 0, P)
    spo, spv = smooth(po), smooth(pv)
    M = np.clip((spo - 1.6 * spv) / (spo + 1e-9), 0, 1)
    # Fuera los agudos del fondo (> 5 kHz, con caída suave): ahí es donde quedan los restos que suenan a lata
    f = np.fft.rfftfreq(2048, 1 / sr)
    M = M * np.clip((7000 - f) / 2000, 0, 1)[None, :]
    amb = istft(O * M, w, n)
    # Solo graves y medios del fondo (burbujas, golpes): los agudos que quedan son los que suenan a lata
    amb = np.convolve(amb, np.ones(3) / 3, "same")
    # debajo de la voz, el fondo más bajo (como en un vídeo real) y continuo
    duck = 0.7 * mask + (1 - mask)
    sfx = amb * duck
g = np.sqrt((i ** 2).mean()) / (np.sqrt((e ** 2).mean()) + 1e-9)
mix = e * g + sfx
pk = np.abs(mix).max()
if pk > 0.95:
    mix = mix / pk * 0.95
# Se escribe con ffmpeg (sin depender de soundfile)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-c:a", "pcm_s16le", out_p],
               input=np.asarray(mix, np.float32).tobytes(), check=True)
print("OK", out_p)
