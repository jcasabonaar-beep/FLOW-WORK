"""Ejemplo de cómo crear cfg.json para build_cfg.py (adáptalo a tu vídeo).
guion.json   = {"C01": "frase 1", "C02": "frase 2", ...}   (en orden)
eleccion.json= salida de elegir_tomas.py  {"C01": [nota, "C01_b", texto], ...}
zooms.json   = {"C01": "hook", "C02": "flat", ...}          (opcional; por defecto 'flat', el último 'cta')
trans.json   = salida de transcribir_lote.py
Opcional: ph.mp4 + su transcripción en trans_ph.json (clave 'ph') -> va el primero.
"""
import json,os
G=json.load(open('guion.json')); E=json.load(open('eleccion.json')); TR=json.load(open('trans.json'))
Z=json.load(open('zooms.json')) if os.path.exists('zooms.json') else {}
KW="palabra1 palabra2 producto marca"   # palabras clave en minúscula
T=[];ZS=[];sel=[];tr={}
if os.path.exists('ph.mp4'):
    P=json.load(open('trans_ph.json'))['ph']; f=os.path.abspath('ph.mp4')
    T.append(open('texto_ph.txt').read().strip()); ZS.append('hook'); sel.append([f,0,99]); tr[f]=P['segs']
for k,line in G.items():
    toma=E[k][1]; f=os.path.abspath(f'clips/{toma}.mp4')
    T.append(line); ZS.append(Z.get(k,'flat')); sel.append([f,0,99]); tr[f]=TR[toma]['segs']
ZS[-1]='cta'
json.dump({'T':T,'ZS':ZS,'KW':KW,'sel':sel,'tr':tr},open('cfg.json','w'))
print(len(T),'clips en cfg.json')
