"""build_cfg.py cfg.json  -> full_plan.json, full_words.json, full_kw.txt (y TOTAL en pantalla)
cfg.json = {"T":[texto literal de cada clip], "ZS":[hook|flat|face|in|cta por clip], "KW":"palabras clave separadas por espacios",
            "sel":[[ruta_clip,0,99],...], "tr":{ruta_clip: [[ini,fin,texto],...]}}   (los segmentos salen de transcribir_lote.py)
Corta cada clip a sus trozos con voz (según la transcripción), aplica zoom digital suave y calcula los tiempos de cada palabra
para los subtítulos, con velocidad 1.15 (SP abajo). Para elegir tú los cortes a mano usa build_reel.py."""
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
import sys,json as _j,os
CFG=_j.load(open(sys.argv[1]))
T=CFG['T'];ZS=CFG['ZS'];SEL=CFG['sel'];TRJ=CFG['tr']
def fixp(f):
    sg=[(s[0],s[1]) for s in TRJ[f]]
    if not sg: return None
    g=[list(sg[0])]
    for x,y in sg[1:]:
        if x-g[-1][1]<=0.35: g[-1][1]=y
        else: g.append([x,y])
    return [(round(max(0,x-0.08),3),round(y+0.15,3)) for x,y in g]
C=[('s%02d'%(i+1),SEL[i][0],SEL[i][1],SEL[i][2],T[i],0.35,ZS[i],fixp(SEL[i][0])) for i in range(len(SEL))]
Z={'hook':["{a}:1.0:0.5:0.6;{b}:1.08:0.5:0.6","{a}:1.08:0.5:0.6;{b}:1.14:0.5:0.6"],
   'in':["{a}:1.0:0.5:0.5;{b}:1.12:0.5:0.5","{a}:1.12:0.5:0.45;{b}:1.2:0.5:0.45"],
   'flat':["{a}:1.04:0.5:0.5;{b}:1.1:0.5:0.5","{a}:1.1:0.5:0.5;{b}:1.14:0.5:0.5"],
   'face':["{a}:1.0:0.65:0.4;{b}:1.12:0.65:0.4","{a}:1.15:0.65:0.38;{b}:1.22:0.65:0.38"],
   'cta':["{a}:1.0:0.65:0.3;{b}:1.1:0.65:0.3","{a}:1.12:0.65:0.28;{b}:1.18:0.65:0.28"]}
# palabras que salen en cursiva grande en los subtítulos (en minúscula, sin signos)
KW=set(CFG['KW'].split())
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
