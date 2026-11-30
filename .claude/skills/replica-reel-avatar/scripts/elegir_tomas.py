"""Elige, para cada clip, la toma (a/b/...) cuya transcripción se parece más a la frase del guion.
Uso: python3 elegir_tomas.py guion.json trans.json [bans.txt]  -> eleccion.json + informe en pantalla
guion.json: {"C01": "frase literal del clip 1", "C02": "...", ...}
Las tomas se llaman <clave>_<letra> (C01_a, C01_b...), igual que los .wav transcritos.
bans.txt (opcional): una toma por línea que NO se puede usar (p. ej. por fallo visual: C07_b).
Revisa siempre a mano las que salgan con nota < 0.9."""
import json,re,difflib,sys,os
G=json.load(open(sys.argv[1])); TR=json.load(open(sys.argv[2]))
BAN=set(open(sys.argv[3]).read().split()) if len(sys.argv)>3 and os.path.exists(sys.argv[3]) else set()
def nw(s): return re.sub(r'[^a-z0-9 ]','',s.lower().replace('-',' ')).split()
out={}
for k,line in G.items():
    best=None
    for t in [x for x in TR if x.startswith(k+'_') and x not in BAN]:
        txt=' '.join(s[2] for s in TR[t]['segs'])
        r=difflib.SequenceMatcher(None,nw(line),nw(txt)).ratio()
        if best is None or r>best[0]: best=(round(r,2),t,txt)
    out[k]=best
    print(k, best[1] if best else 'NINGUNA', best[0] if best else 0, '|', best[2] if best else '')
json.dump(out,open('eleccion.json','w'),indent=1)
