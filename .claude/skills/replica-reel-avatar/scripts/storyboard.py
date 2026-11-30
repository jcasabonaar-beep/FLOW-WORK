"""Storyboard para enseñar al usuario antes de animar.
Uso: python3 storyboard.py salida.jpg "1 Hook=img/a.webp" "2 Paso=img/b.webp" ...
"""
import sys
from PIL import Image,ImageDraw,ImageFont
out=sys.argv[1];items=[a.split('=',1) for a in sys.argv[2:]]
W,H,pad,cols=360,645,44,7
try: f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26)
except: f=None
rows=(len(items)+cols-1)//cols
s=Image.new('RGB',(12+min(cols,len(items))*(W+12),rows*(H+pad)+12),'white');d=ImageDraw.Draw(s)
for k,(t,p) in enumerate(items):
    im=Image.open(p).convert('RGB').resize((W,H));x=12+(k%cols)*(W+12);y=(k//cols)*(H+pad)+6
    d.text((x,y+6),t,fill='black',font=f);s.paste(im,(x,y+pad))
s.save(out,quality=90);print(out)
