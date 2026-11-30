"""Plantilla de montaje: copia este archivo a la carpeta del vídeo como build_<nombre>.py y edita SOLO la lista C y KW.
Cada fila de C = (clave, archivo, inicio, fin, TEXTO EXACTO que dice, pausa_max, estilo_zoom, trozos_fijos)
  - inicio/fin: segundos DEL CLIP que quieres usar (mira la transcripción con transcribir.py).
  - TEXTO: la frase literal (para los subtítulos). "" = plano de apoyo sin voz (b-roll).
  - pausa_max: silencios más largos que esto se CORTAN (0.35 = ritmo rápido; 9 = no cortar nada).
  - estilo_zoom: 'in' | 'flat' | 'face' | 'hook' | 'cta' (zoom digital lento, ver Z).
  - trozos_fijos: None (automático por silencios) o [(a,b),(c,d)] para elegir tú los trozos exactos.
Salida: full_plan.json, full_words.json, full_kw.txt  -> luego subs_elegantes.py y montaje.py (ver SKILL.md).
"""
import json, subprocess, re
SP=1.15
def speech(f,a=0,b=99):
    out=subprocess.run(['ffmpeg','-v','info','-i',f,'-af','silencedetect=n=-34dB:d=0.12','-f','null','-'],capture_output=True,text=True).stderr
    dur=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
    ss=[float(x) for x in re.findall(r'silence_start: ([\d.]+)',out)]; se=[float(x) for x in re.findall(r'silence_end: ([\d.]+)',out)]
    sil=list(zip(ss,se+[dur]*(len(ss)-len(se))))
    sp=[];t=0
    for s,e in sil:
        if s>t+0.05: sp.append((t,s))
        t=e
    if t<dur-0.05: sp.append((t,dur))
    return [(max(x,a),min(y,b)) for x,y in sp if y>a and x<b]
R='clips/'
C=[('hook',R+'hook.mp4',0.15,4.5,"Put mouthwash on your feet... and watch what comes off.",0.5,'hook',None),
   ('paso1',R+'paso1.mp4',1.3,4.03,"One cup of blue mouthwash,",9,'in',[(1.3,4.03)]),
   ('apoyo',R+'apoyo.mp4',5.35,7.6,"",9,'in',[(5.35,7.6)]),
   ('cta',R+'cta.mp4',0.4,8.04,"Once a week is enough. Comment SOAK and follow along.",0.35,'cta',None)]
Z={'hook':["{a}:1.0:0.5:0.6;{b}:1.08:0.5:0.6","{a}:1.08:0.5:0.6;{b}:1.14:0.5:0.6"],
   'in':["{a}:1.0:0.5:0.5;{b}:1.12:0.5:0.5","{a}:1.12:0.5:0.45;{b}:1.2:0.5:0.45"],
   'flat':["{a}:1.04:0.5:0.5;{b}:1.1:0.5:0.5","{a}:1.1:0.5:0.5;{b}:1.14:0.5:0.5"],
   'face':["{a}:1.0:0.65:0.4;{b}:1.12:0.65:0.4","{a}:1.15:0.65:0.38;{b}:1.22:0.65:0.38"],
   'cta':["{a}:1.0:0.65:0.3;{b}:1.1:0.65:0.3","{a}:1.12:0.65:0.28;{b}:1.18:0.65:0.28"]}
# palabras que salen en cursiva grande en los subtítulos (en minúscula, sin signos)
KW=set("mouthwash feet off blue soak".lower().split())
segs=[];words=[];off=0;kw=[]
for k,f,a,b,text,mp,zs,fix in C:
    sp=speech(f,a,b)
    if fix: pieces=fix
    else:
        g=[list(sp[0])]
        for x,y in sp[1:]:
            if x-g[-1][1]<=mp: g[-1][1]=y
            else: g.append([x,y])
        pieces=[(round(max(a,x-0.06),3),round(min(b,y+0.10),3)) for x,y in g]
    for j,(i0,o0) in enumerate(pieces):
        segs.append({'clip':k,'file':f,'in':i0,'out':o0,'zoom':Z[zs][j%2].format(a=i0,b=o0)})
    tl=[];o=off
    for i0,o0 in pieces:
        for x,y in sp:
            xs,ys=max(x,i0),min(y,o0)
            if ys>xs: tl.append((o+(xs-i0)/SP,o+(ys-i0)/SP))
        o+=(o0-i0)/SP
    if not text.strip():
        off=o; print(k,'broll'); continue
    toks=text.split(); n=sum(len(t)+1 for t in toks); tot=sum(y-x for x,y in tl); acc=0
    def at(fr):
        r=fr*tot
        for x,y in tl:
            if r<=y-x+1e-9: return x+r
            r-=y-x
        return tl[-1][1]
    for t in toks:
        s0=at(acc/n); acc+=len(t)+1
        if re.sub(r'[^\w-]','',t).lower() in KW: kw.append(len(words))
        words.append({'t':t,'s':round(s0,3),'e':round(at(acc/n),3)})
    off=o
    print(k, len(pieces), round(sum(p[1]-p[0] for p in pieces),2))
json.dump({'segments':segs},open('full_plan.json','w'),indent=1)
json.dump(words,open('full_words.json','w'))
open('full_kw.txt','w').write('\n'.join(map(str,kw)))
print('TOTAL', round(off,2), len(words), len(kw))
