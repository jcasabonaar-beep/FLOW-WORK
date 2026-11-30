#!/usr/bin/env bash
# Comprueba que un objeto (botella, producto) NO cambia dentro de un clip: recorta una zona y saca 2 fotos/seg.
# Uso: bash zoom_objeto.sh clip.mp4 x y ancho alto   (fracciones 0-1, p.ej. 0.25 0.35 0.5 0.35)
f=$1; ffmpeg -loglevel error -y -i "$f" -vf "fps=2,crop=iw*$4:ih*$5:iw*$2:ih*$3,scale=200:-1,tile=8x2" -frames:v 1 objeto_$(basename $f .mp4).jpg && echo objeto_$(basename $f .mp4).jpg
