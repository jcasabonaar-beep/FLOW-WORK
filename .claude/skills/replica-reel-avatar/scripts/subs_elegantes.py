"""[Origen: elegant.py de Bilal, aprobado 30-oct-2026. Cambios: marca de agua opcional (--marca), rutas de fuentes
comprobadas.] Uso: python3 subs_elegantes.py words.json claves.txt duracion_total out.ass [--marca "TuMarca"]
Antes, una vez por sesión: bash instalar_fuentes.sh
Subtítulos estilo 'elegante' (réplica del reel de referencia de Jace Rhodes, boniato/helado):
bloques de 1-2 líneas centrados, palabras que aparecen una a una con fundido en su posición final,
sans Inter Display SemiBold apretada + palabras clave en Instrument Serif Italic más grandes,
sombra suave. Uso: python3 elegant.py words.json keywords.txt total_dur out.ass
words.json = [{"t": "Put", "s": 0.0, "e": 0.18}, ...]  (tiempos del montaje)
keywords.txt = una entrada por línea con el índice de palabra (0-based) que va en cursiva."""
import json, sys
from PIL import ImageFont

SANS, SERIF = 'Inter Display', 'Instrument Serif'
SANS_FILE = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'
import os
SERIF_FILE = os.path.expanduser('~/.fonts/InstrumentSerif-Italic.ttf')
S_SIZE, K_SIZE = 72, 112          # tamaños ASS (lienzo 720x1280)
SPACING = -3.0                   # letras muy apretadas (sans)
SPACE_FS = 48                    # espacio estrecho entre palabras
LINE1_Y = 700                    # base de la línea 1
LINE_GAP = 80                    # distancia entre líneas
MAXW = 560                       # ancho máximo de línea en px
TOP_Y = 636                      # borde superior del bloque
GAP = 0.45
FADE = 160                       # ms del fundido de cada palabra

fs = ImageFont.truetype(SANS_FILE, int(S_SIZE * 0.83))
fk = ImageFont.truetype(SERIF_FILE, int(K_SIZE * 0.83))
def wlen(t, k):
    f = fk if k else fs
    return f.getlength(t) + 12 + (0 if k else SPACING * len(t))

def ts(x):
    x = max(0, x); h = int(x // 3600); m = int(x % 3600 // 60); s = x % 60
    return f"{h}:{m:02d}:{s:05.2f}"

def build(words, keys, total):
    # 1) bloques: corte en fin de frase, en coma (si el bloque ya tiene 3+ palabras) o si no cabe en 2 líneas
    blocks, cur, lines_w = [], [], [0]
    for i, w in enumerate(words):
        L = wlen(w['t'], i in keys)
        if cur and lines_w[-1] + L > MAXW:
            if len(lines_w) == 2:
                blocks.append(cur); cur, lines_w = [], [0]
            else:
                lines_w.append(0); cur.append('\\N')
        cur.append(i); lines_w[-1] += L
        t = w['t']
        nxt_gap = (words[i + 1]['s'] - w['e']) if i + 1 < len(words) else 9
        nwords = len([c for c in cur if c != '\\N'])
        if t.endswith(('.', '?', '!')) or (t.endswith(',') and nwords >= 2) or nxt_gap > 0.8:
            blocks.append(cur); cur, lines_w = [], [0]
    if cur: blocks.append(cur)
    # 2) eventos: uno por palabra y por línea; palabras futuras invisibles (posición fija)
    ev = []
    for bi, b in enumerate(blocks):
        idx = [c for c in b if c != '\\N']
        lines = [[]]
        for c in b:
            if c == '\\N': lines.append([])
            else: lines[-1].append(c)
        last = words[idx[-1]]
        nstart = words[[c for c in blocks[bi + 1] if c != '\\N'][0]]['s'] if bi + 1 < len(blocks) else total
        bend = min(nstart if nstart - last['e'] < GAP else last['e'] + 0.35, total)
        for j, wi in enumerate(idx):
            st = words[wi]['s']
            en = words[idx[j + 1]]['s'] if j + 1 < len(idx) else bend
            for li, ln in enumerate(lines):
                parts = []
                for n, c in enumerate(ln):
                    k = c in keys
                    if k:
                        font = f"\\fn{SERIF}\\fs{K_SIZE}\\fsp0\\b0\\3c&HFFFFFF&\\bord3\\blur7"
                        on, off = "\\1a&H00&\\3a&HC8&", "\\1a&HFF&\\3a&HFF&"
                    else:
                        font = f"\\fn{SANS}\\fs{S_SIZE}\\fsp{SPACING}\\b1\\3c&H000000&\\bord2\\blur5"
                        on, off = "\\1a&H00&\\3a&HD0&", "\\1a&HFF&\\3a&HFF&"
                    if c < wi: a = on
                    elif c == wi: a = off + f"\\t(0,{FADE},{on})"
                    else: a = off
                    sp = ("{\\fs%d\\fsp0\\bord0}%s" % (58 if (k or ln[n + 1] in keys) else SPACE_FS, ' ')) if n + 1 < len(ln) else ''
                    parts.append("{" + font + a + "}" + words[c]['t'] + sp)
                y = LINE1_Y + li * LINE_GAP
                ev.append(f"Dialogue: 0,{ts(st)},{ts(en)},E,,0,0,0,,{{\\an2\\pos(360,{y})}}" + ''.join(parts))
    return ev

if __name__ == '__main__':
    words = json.load(open(sys.argv[1]))
    keys = {int(x) for x in open(sys.argv[2]).read().split()}
    total = float(sys.argv[3])
    hdr = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: E,{SANS},{S_SIZE},&H00FFFFFF,&H00FFFFFF,&H90000000,&H00000000,-1,0,0,0,100,100,0,0,1,2.5,0,8,0,0,0,1
Style: WM,Inter,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,0,0,0,0,100,100,0,0,1,0,1,1,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    ev = build(words, keys, total)
    marca = sys.argv[sys.argv.index('--marca') + 1] if '--marca' in sys.argv else ''
    if marca: ev.append(f"Dialogue: 1,{ts(0)},{ts(total)},WM,,0,0,0,,{{\\pos(26,1246)}}{marca}")
    open(sys.argv[4], 'w').write(hdr + '\n'.join(ev) + '\n')
    print(len(ev), 'events')
