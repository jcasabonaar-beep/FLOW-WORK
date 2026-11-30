#!/bin/bash
# Montaje largo (>40 segmentos o >90 s): montaje.py en una sola pasada se queda sin memoria.
# Esto renderiza en trozos de 18 segmentos (ya acelerados) y al final une + quema subtítulos.
# Uso (en la carpeta con full_plan.json y full.ass):  bash montaje_por_trozos.sh salida.mp4 [velocidad]
set -e
OUT=$1; SP=${2:-1.15}; T=$(dirname "$0")
python3 - <<'PY'
import json
p=json.load(open('full_plan.json'))['segments']
for i in range(0,len(p),18): json.dump({'segments':p[i:i+18]},open(f'plan_{i//18:02}.json','w'))
PY
rm -f parts.txt
for f in plan_*.json; do b=${f%.json}
  python3 $T/montaje.py $f $b.mp4 --speed $SP --size 1080x1920 --fps 30 --crf 14 > $b.log 2>&1
  echo "file '$PWD/$b.mp4'" >> parts.txt; done
ffmpeg -v error -y -f concat -safe 0 -i parts.txt -vf "ass=full.ass" -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -r 30 -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$OUT"
echo "FIN $OUT"
