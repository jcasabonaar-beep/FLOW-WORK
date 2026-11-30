"""Transcribe TODOS los .wav de una carpeta con tiempos (Whisper small.en + VAD, offline).
Uso:
  mkdir wav && for f in clips/*.mp4; do ffmpeg -v error -y -i $f -vn -ac 1 -ar 16000 wav/$(basename $f .mp4).wav; done
  python3 transcribir_lote.py wav/ trans.json
Salida: {"nombre": {"dur": s, "segs": [[ini, fin, "texto"], ...]}}
Necesita instalar_transcripcion.sh (modelos en ~/modelos)."""
import sherpa_onnx, soundfile as sf, numpy as np, sys, glob, os, json
M=os.path.expanduser('~/modelos/sherpa-onnx-whisper-small.en/small.en-')
VAD=os.path.expanduser('~/modelos/silero_vad.onnx')
rec=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=M+'encoder.int8.onnx',decoder=M+'decoder.int8.onnx',tokens=M+'tokens.txt',language='en',task='transcribe',num_threads=4)
out={}
for f in sorted(glob.glob(sys.argv[1].rstrip('/')+'/*.wav')):
    cfg=sherpa_onnx.VadModelConfig(); cfg.silero_vad.model=VAD; cfg.silero_vad.min_silence_duration=0.25; cfg.silero_vad.min_speech_duration=0.2; cfg.silero_vad.max_speech_duration=12; cfg.sample_rate=16000
    vad=sherpa_onnx.VoiceActivityDetector(cfg,buffer_size_in_seconds=200)
    x,sr=sf.read(f,dtype='float32')
    if x.ndim>1: x=x.mean(1)
    w=cfg.silero_vad.window_size
    for i in range(0,len(x),w): vad.accept_waveform(x[i:i+w])
    vad.flush(); segs=[]
    while not vad.empty():
        s=vad.front; st=s.start/sr; seg=np.array(s.samples,dtype='float32'); en=st+len(seg)/sr
        stream=rec.create_stream(); stream.accept_waveform(sr,seg); rec.decode_stream(stream)
        segs.append([round(st,2),round(en,2),stream.result.text.strip()]); vad.pop()
    k=os.path.basename(f)[:-4]; out[k]={'dur':round(len(x)/sr,2),'segs':segs}
    print(k, out[k], flush=True)
json.dump(out,open(sys.argv[2],'w'),indent=0)
