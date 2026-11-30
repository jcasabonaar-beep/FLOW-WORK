#!/usr/bin/env bash
# Una vez por sesión: motor de transcripción offline (≈500 MB). Todo viene de GitHub/PyPI.
set -e; mkdir -p ~/modelos; cd ~/modelos
pip install -q --break-system-packages sherpa-onnx soundfile numpy
[ -d sherpa-onnx-whisper-small.en ] || { curl -sL -o w.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.en.tar.bz2 && tar xjf w.tar.bz2 && rm w.tar.bz2; }
[ -f silero_vad.onnx ] || curl -sL -o silero_vad.onnx https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx
ls ~/modelos && echo OK
