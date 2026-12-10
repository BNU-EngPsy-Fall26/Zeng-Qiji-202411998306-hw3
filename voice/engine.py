import hashlib
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = Path(os.environ.get("SHIN_VOICE_ASSETS", ROOT / "work" / "voice" / "edit")).resolve()
sys.path.insert(0, str(ASSETS / "runtime"))
import numpy as np
import sherpa_onnx
import soundfile as sf


class VoiceEngine:
    def __init__(self):
        self.model = ASSETS / "models" / "sherpa-onnx-zipvoice-distill-int8-zh-en-emilia"
        self.reference_file = ASSETS / "reference.wav"
        self.reference_text = (ASSETS / "reference.txt").read_text(encoding="utf-8").strip()
        self.reference_audio, self.reference_rate = sf.read(self.reference_file, dtype="float32")
        if self.reference_audio.ndim != 1:
            raise ValueError("Reference must be mono")
        self.steps = 4
        self.speed = 1.0
        self.threads = max(1, min(8, int(os.environ.get("SHIN_VOICE_THREADS", "1"))))
        config = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
            zipvoice=sherpa_onnx.OfflineTtsZipvoiceModelConfig(
                tokens=str(self.model / "tokens.txt"),
                encoder=str(self.model / "encoder.int8.onnx"),
                decoder=str(self.model / "decoder.int8.onnx"),
                lexicon=str(self.model / "lexicon.txt"),
                vocoder=str(ASSETS / "downloads" / "vocos_24khz.onnx"),
            ), num_threads=self.threads, provider="cpu", debug=False))
        if not config.validate():
            raise ValueError("Voice files are missing or invalid")
        self.tts = sherpa_onnx.OfflineTts(config)
        digest = hashlib.sha256(self.reference_file.read_bytes() + self.reference_text.encode("utf-8"))
        for filename in [self.model / "encoder.int8.onnx", self.model / "decoder.int8.onnx", ASSETS / "downloads" / "vocos_24khz.onnx"]:
            digest.update(hashlib.sha256(filename.read_bytes()).digest())
        self.fingerprint = digest.hexdigest() + ":steps4:speed1:pcm16:v1"

    def cache_key(self, text):
        return hashlib.sha256((self.fingerprint + text).encode("utf-8")).hexdigest()

    def generate(self, text, output):
        config = sherpa_onnx.GenerationConfig()
        config.reference_audio = self.reference_audio
        config.reference_sample_rate = self.reference_rate
        config.reference_text = self.reference_text
        config.num_steps = self.steps
        config.speed = self.speed
        config.extra["min_char_in_sentence"] = "30"
        started = time.perf_counter()
        result = self.tts.generate(text, config)
        samples = np.asarray(result.samples, dtype=np.float32)
        if not samples.size or not np.isfinite(samples).all():
            raise ValueError("Voice generation returned invalid audio")
        peak = float(np.max(np.abs(samples)))
        if peak > 0.98:
            samples *= 0.98 / peak
        temporary = output.with_suffix(".tmp")
        sf.write(temporary, samples, result.sample_rate, format="WAV", subtype="PCM_16")
        temporary.replace(output)
        return {"duration": len(samples) / result.sample_rate, "generation_seconds": time.perf_counter() - started}
