"""Fondo de cocina REAL para poner debajo de la voz de ElevenLabs, sin separar nada (separar suena metálico).
Cada clip de Flow dura más de lo que se usa: antes de la primera palabra y después de la última suena la
misma olla, los mismos golpes, sin voz. Ese sonido se repite (con fundidos suaves) durante lo que dura el
plano en el vídeo final, así el fondo es continuo y natural.

Uso: python ambience.py <spec.json> <salida.wav>
spec = {"sr": 44100, "segments": [{"file": "clip.mp4", "keep": [[a, b], ...], "len": segundos_en_el_vídeo_final}, ...]}
"""
import json
import subprocess
import sys

import numpy as np

spec_p, out_p = sys.argv[1], sys.argv[2]
spec = json.load(open(spec_p, encoding="utf-8"))
SR = int(spec.get("sr", 44100))
XF = int(0.06 * SR)  # fundido entre repeticiones


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def fade(x, n):
    n = min(n, len(x) // 2)
    if n > 0:
        r = np.linspace(0, 1, n, dtype=np.float32)
        x[:n] *= r
        x[-n:] *= r[::-1]
    return x


def source(seg):
    try:
        a = load(seg["file"])
    except Exception:
        return None
    pieces = []
    for s, e in seg.get("keep", []):
        p = a[int(s * SR):int(e * SR)].copy()
        if len(p) > int(0.2 * SR):
            pieces.append(fade(p, int(0.02 * SR)))
    if not pieces:
        return None
    src = np.concatenate(pieces)
    if len(src) < int(0.3 * SR):
        return None
    # Golpes o restos de palabra sueltos: al repetirse se notarían como un "tic" cada segundo.
    # Se bajan los tramos de 20 ms que destacan mucho sobre el fondo típico del clip.
    h = int(0.02 * SR)
    m = len(src) // h
    r = np.sqrt((src[:m * h].reshape(m, h) ** 2).mean(1)) + 1e-7
    med = np.median(r)
    g = np.minimum(1.0, (2.0 * med) / r)
    g = np.min(np.lib.stride_tricks.sliding_window_view(np.pad(g, 3, "edge"), 7), axis=1)  # cubre el golpe entero
    g = np.convolve(g, np.ones(3) / 3, "same")
    g = np.repeat(g, h)
    g = np.pad(g, (0, len(src) - len(g)), "edge")
    return (src * g).astype(np.float32)


def fill(src, n, seed):
    """Repite src hasta n muestras con fundidos cruzados, empezando en un punto distinto cada vez."""
    rng = np.random.default_rng(seed)
    out = np.zeros(n + 2 * len(src) + XF, np.float32)
    ramp = np.linspace(0, 1, XF, dtype=np.float32)
    pos = 0
    while pos < n:
        off = int(rng.integers(0, max(1, len(src) // 2)))
        chunk = np.concatenate([src[off:], src[:off]])
        if pos == 0:
            out[:len(chunk)] = chunk
            pos = len(chunk)
        else:
            chunk = chunk.copy()
            chunk[:XF] *= ramp
            out[pos - XF:pos] *= ramp[::-1]
            out[pos - XF:pos - XF + len(chunk)] += chunk
            pos += len(chunk) - XF
    return out[:n]


segs = spec["segments"]
srcs = [source(s) for s in segs]
total = sum(int(round(s["len"] * SR)) for s in segs)
out = np.zeros(total, np.float32)
pos = 0
for i, s in enumerate(segs):
    n = int(round(s["len"] * SR))
    src = srcs[i]
    gain = 1.0
    if src is None:
        # Sin trozo sin voz en este clip: NUNCA el sonido de otro plano (p. ej. la batidora debajo del hook).
        # Solo un "aire de habitación" muy suave: el trozo más tranquilo del vídeo, 14 dB más bajo.
        cands = [x for x in srcs if x is not None]
        if cands:
            src = min(cands, key=lambda x: float(np.sqrt((x ** 2).mean())))
            gain = 10 ** (-14 / 20)
    if src is not None and n > 0:
        out[pos:pos + n] = fade(fill(src, n, i), int(0.03 * SR)) * gain
    pos += n

subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "pcm_s16le", out_p],
               input=out.tobytes(), check=True)
print("OK", out_p, round(total / SR, 2), "s ·", sum(x is not None for x in srcs), "de", len(segs), "clips con fondo propio")
