#!/usr/bin/env bash
# Revisión visual de clips: 6 fotogramas por clip en una tira, todas las tiras en hoja_clips.jpg
# Uso: bash hoja_clips.sh clips/*.mp4
set -e; mkdir -p /tmp/_hc; L=()
for f in "$@"; do n=$(basename "$f" .mp4); d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
  ffmpeg -loglevel error -y -i "$f" -vf "fps=6/$d,scale=180:-1,tile=6x1,drawtext=text='$n':x=5:y=5:fontsize=20:fontcolor=red" -frames:v 1 /tmp/_hc/$n.jpg; L+=(/tmp/_hc/$n.jpg); done
python3 - "${L[@]}" <<'PY'
import sys
from PIL import Image
ims=[Image.open(f) for f in sys.argv[1:]];W=max(i.width for i in ims)
s=Image.new('RGB',(W,sum(i.height for i in ims)),'white');y=0
for i in ims: s.paste(i,(0,y)); y+=i.height
s.save('hoja_clips.jpg');print('hoja_clips.jpg')
PY
