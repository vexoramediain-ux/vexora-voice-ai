import re
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import numpy as np
import soundfile as sf

from app.services.tts.base import TTSProvider
from app.services.tts.kokoro_provider import KokoroTTSProvider
from app.services.tts.edge_provider import EdgeTTSProvider
from app.services.tts.mithi_provider import MithiTTSProvider
from app.services.tts.text_processor import normalize_text_for_tts, parse_expressive_segments, smart_chunk_text
from app.services.tts.audio_processor import apply_studio_mastering, export_high_quality_mp3, merge_chunks_smooth


class TTSRegistry:
    def __init__(self):
        self.providers: Dict[str, TTSProvider] = {}
        self.register(MithiTTSProvider())
        self.register(KokoroTTSProvider())
        self.register(EdgeTTSProvider())

    def register(self, provider: TTSProvider) -> None:
        self.providers[provider.provider_id] = provider

    def get(self, provider_id: str) -> TTSProvider:
        if provider_id not in self.providers:
            raise ValueError(f"Unknown TTS provider: {provider_id}")
        return self.providers[provider_id]

    def list_health(self) -> List[dict]:
        return [p.health_check() for p in self.providers.values()]


tts_registry = TTSRegistry()


def chunk_text(text: str, max_chars: int = 380, language: str = "English", pronunciation_dict: Optional[Dict[str, str]] = None) -> List[str]:
    """Normalize and split long text into natural sentence/clause chunks without cutting words."""
    normalized = normalize_text_for_tts(text, language=language, pronunciation_dict=pronunciation_dict)
    return smart_chunk_text(normalized, max_chars=max_chars)


def merge_wav_chunks(
    chunk_paths: List[Path],
    output_wav_path: Path,
    pause_ms: int = 250,
    target_sr: int = 24000,
    loudness_normalize: bool = True,
    pause_list: Optional[List[int]] = None,
) -> float:
    return merge_chunks_smooth(
        chunk_paths=chunk_paths,
        output_wav_path=output_wav_path,
        pause_ms=pause_ms,
        native_sr=target_sr,
        loudness_normalize=loudness_normalize,
        pause_list=pause_list,
    )


def convert_wav_to_mp3(wav_path: Path, mp3_path: Path) -> None:
    export_high_quality_mp3(wav_path, mp3_path)


def analyze_clone_sample(audio_path: Path) -> Tuple[dict, dict]:
    """
    Validate uploaded voice sample and extract acoustic profile (F0 estimate, RMS energy,
    spectral brightness, duration, clipping ratio) using soundfile + numpy + ffmpeg.
    """
    wav_tmp = audio_path.with_suffix(".norm.wav")
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(audio_path),
        "-ar",
        "24000",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        str(wav_tmp),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    data, sr = sf.read(str(wav_tmp), dtype="float32")
    duration = float(len(data) / sr)
    rms = float(np.sqrt(np.mean(data ** 2))) if len(data) else 0.0
    peak = float(np.max(np.abs(data))) if len(data) else 0.0
    clipping_ratio = float(np.mean(np.abs(data) > 0.99)) if len(data) else 0.0
    silence_ratio = float(np.mean(np.abs(data) < 0.005)) if len(data) else 1.0

    # Estimate fundamental pitch (F0) via autocorrelation on voiced frames
    f0_estimates = []
    frame_size = int(sr * 0.04)
    hop = int(sr * 0.02)
    min_lag = int(sr / 320)  # 320 Hz max
    max_lag = int(sr / 65)   # 65 Hz min
    for start in range(0, max(0, len(data) - frame_size), hop):
        frame = data[start : start + frame_size]
        if np.sqrt(np.mean(frame ** 2)) < max(0.01, rms * 0.4):
            continue
        frame = frame - np.mean(frame)
        corr = np.correlate(frame, frame, mode="full")[len(frame) - 1 :]
        if corr[0] <= 0:
            continue
        corr = corr / corr[0]
        segment = corr[min_lag:max_lag]
        if len(segment) > 0:
            best_idx = int(np.argmax(segment))
            if segment[best_idx] > 0.35:
                f0_estimates.append(sr / (min_lag + best_idx))

    median_f0 = float(np.median(f0_estimates)) if f0_estimates else 145.0
    estimated_gender = "Female" if median_f0 > 165.0 else "Male"

    quality_metrics = {
        "duration_seconds": round(duration, 2),
        "sample_rate": sr,
        "rms_level": round(rms, 4),
        "peak_level": round(peak, 4),
        "clipping_ratio": round(clipping_ratio, 4),
        "silence_ratio": round(silence_ratio, 4),
        "passed": duration >= 4.0 and rms >= 0.005 and clipping_ratio < 0.05,
        "issues": [],
    }
    if duration < 4.0:
        quality_metrics["issues"].append("Sample must be at least 4 seconds long.")
    if rms < 0.005:
        quality_metrics["issues"].append("Audio volume is too low or silent.")
    if clipping_ratio >= 0.05:
        quality_metrics["issues"].append("Audio has excessive clipping/distortion.")

    profile = {
        "median_f0_hz": round(median_f0, 1),
        "estimated_gender": estimated_gender,
        "synthesis_mode": "Acoustic-Matched Neural Synthesis (CPU Mode)",
    }
    if wav_tmp.exists():
        wav_tmp.unlink()
    return quality_metrics, profile


def apply_clone_adaptation(wav_path: Path, target_f0_hz: float, base_f0_hz: float = 135.0) -> None:
    """Apply subtle FFmpeg pitch/formant adaptation to match the authorized speaker's F0."""
    if base_f0_hz <= 0 or target_f0_hz <= 0:
        return
    ratio = max(0.82, min(1.22, target_f0_hz / base_f0_hz))
    if abs(ratio - 1.0) < 0.03:
        return
    adapted = wav_path.with_suffix(".adapted.wav")
    # asetrate shifts pitch + tempo; atempo restores original tempo
    inv = 1.0 / ratio
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(wav_path),
        "-af",
        f"asetrate=24000*{ratio:.4f},aresample=24000,atempo={inv:.4f}",
        str(adapted),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    adapted.replace(wav_path)
