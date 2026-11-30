"""Transcripción con tiempos (offline, Whisper small.en + VAD). Uso:
  python3 transcribir.py video_o_audio.(mp4|wav)
Instalación una vez (ver SKILL.md, paso 0): pip install sherpa-onnx soundfile ; descargar modelos a ~/modelos/
"""
import sherpa_onnx, soundfile as sf, numpy as np, sys, os, subprocess, tempfile
M=os.path.expanduser('~/modelos/sherpa-onnx-whisper-small.en/small.en-')
VAD=os.path.expanduser('~/modelos/silero_vad.onnx')
src=sys.argv[1]
if not src.endswith('.wav'):
    w=tempfile.mktemp(suffix='.wav'); subprocess.run(['ffmpeg','-loglevel','error','-y','-i',src,'-ac','1','-ar','16000',w],check=True); src=w
rec=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=M+'encoder.int8.onnx',decoder=M+'decoder.int8.onnx',tokens=M+'tokens.txt',language='en',task='transcribe',num_threads=4)
cfg=sherpa_onnx.VadModelConfig(); cfg.silero_vad.model=VAD; cfg.silero_vad.min_silence_duration=0.25; cfg.silero_vad.min_speech_duration=0.2; cfg.silero_vad.max_speech_duration=12; cfg.sample_rate=16000
vad=sherpa_onnx.VoiceActivityDetector(cfg,buffer_size_in_seconds=200)
x,sr=sf.read(src,dtype='float32')
if x.ndim>1: x=x.mean(1)
w=cfg.silero_vad.window_size
for i in range(0,len(x),w): vad.accept_waveform(x[i:i+w])
vad.flush()
while not vad.empty():
    s=vad.front; st=s.start/sr; seg=np.array(s.samples,dtype='float32'); en=st+len(seg)/sr
    stream=rec.create_stream(); stream.accept_waveform(sr,seg); rec.decode_stream(stream)
    print(f"[{st:6.2f}-{en:6.2f}] {stream.result.text.strip()}"); vad.pop()
