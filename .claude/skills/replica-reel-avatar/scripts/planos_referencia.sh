#!/usr/bin/env bash
# Analiza el reel de referencia: cortes de plano + una foto por plano en una hoja numerada.
# Uso: bash planos_referencia.sh ref.mp4   -> imprime tiempos de corte y crea ref_planos.jpg
set -e; R="$1"; D=$(mktemp -d)
CUTS=$(ffmpeg -hide_banner -i "$R" -vf "select='gt(scene,0.25)',showinfo" -f null - 2>&1 | grep -o 'pts_time:[0-9.]*' | cut -d: -f2 | tr '\n' ' ')
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$R")
echo "CORTES: $CUTS  (dura $DUR s)"
python3 - "$R" "$DUR" $CUTS <<'PY'
import sys,subprocess
from PIL import Image,ImageDraw
r=sys.argv[1];dur=float(sys.argv[2]);c=[0.0]+[float(x) for x in sys.argv[3:]]+[dur]
mids=[(a+b)/2 for a,b in zip(c,c[1:]) if b-a>0.3]
ims=[]
for k,t in enumerate(mids):
    f=f'/tmp/_p{k}.jpg';subprocess.run(['ffmpeg','-loglevel','error','-y','-ss',str(t),'-i',r,'-frames:v','1','-vf','scale=240:-1',f]);ims.append((t,Image.open(f)))
W,H=ims[0][1].size;cols=7;rows=(len(ims)+cols-1)//cols
s=Image.new('RGB',(W*cols,(H+20)*rows),'white');d=ImageDraw.Draw(s)
for k,(t,im) in enumerate(ims):
    x=(k%cols)*W;y=(k//cols)*(H+20);s.paste(im,(x,y+20));d.text((x+5,y+3),f'{k+1}  t={t:.1f}s',fill='black')
s.save('ref_planos.jpg');print('ref_planos.jpg',len(ims),'planos')
PY
