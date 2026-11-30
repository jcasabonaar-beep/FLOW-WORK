#!/usr/bin/env bash
# Fuentes de los subtítulos elegantes (Inter Display ya viene en el contenedor; Instrument Serif Italic no).
set -e; mkdir -p ~/.fonts; cd /tmp
[ -f ~/.fonts/InstrumentSerif-Italic.ttf ] && { echo ya instalada; exit 0; }
npm pack @fontsource/instrument-serif >/dev/null && mkdir -p isf && tar xzf fontsource-instrument-serif-*.tgz -C isf
pip install -q --break-system-packages fonttools brotli
python3 -c "from fontTools.ttLib import TTFont; import os; f=TTFont('isf/package/files/instrument-serif-latin-400-italic.woff2'); f.flavor=None; f.save(os.path.expanduser('~/.fonts/InstrumentSerif-Italic.ttf'))"
fc-cache -f >/dev/null; fc-list | grep -i "instrument serif" && echo OK
