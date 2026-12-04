# Palabras con tiempos de varios clips a la vez (para quitar repeticiones y silencios en la edición)
# Uso: python words_clips.py <salida.json> <idioma> <modelo> <clip1.mp4> [clip2.mp4 ...]
# Si algo falla, el error completo queda en whisper_error.txt (junto a la salida) para poder arreglarlo.
import json
import os
import sys
import traceback

out, lang, model_name, files = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
ERR = os.path.join(os.path.dirname(out), "whisper_error.txt")


def fail():
    with open(ERR, "w", encoding="utf-8") as fh:
        fh.write(traceback.format_exc())
    sys.exit(1)


try:
    from faster_whisper import WhisperModel
    from ffaudio import load16k
    model = WhisperModel(model_name or "base", device="cpu", compute_type="int8")
except Exception:
    fail()

# Una frase de ejemplo con repeticiones hace que whisper escriba literal (si no, se "come" las palabras repetidas)
VERBATIM = {"es": "Eh, el, el yogur yogur griego, congelado congelado, mira mira, esto esto es así.", "en": "Uh, the, the yogurt yogurt, frozen frozen, look look, this this is it."}
res = {}
try:
    for f in files:
        segs, _ = model.transcribe(load16k(f), language=lang, word_timestamps=True, vad_filter=True, condition_on_previous_text=False, initial_prompt=VERBATIM.get(lang, VERBATIM["en"]))
        res[f] = [{"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)} for s in segs for w in (s.words or [])]
except Exception:
    fail()
with open(out, "w", encoding="utf-8") as fh:
    json.dump(res, fh, ensure_ascii=False)
if os.path.exists(ERR):
    os.remove(ERR)
