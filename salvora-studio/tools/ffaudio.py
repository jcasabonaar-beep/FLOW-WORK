# Audio para Whisper leído con ffmpeg (16 kHz mono). Evita PyAV, que en algunas versiones
# (Python 3.14 + av nuevo) rompe faster-whisper con "unexpected keyword argument 'metadata_errors'".
import subprocess

import numpy as np


def load16k(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()
