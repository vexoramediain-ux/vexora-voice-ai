import subprocess
from pathlib import Path
from typing import List, Optional
import numpy as np
import soundfile as sf


def trim_boundary_silence(
    samples: np.ndarray,
    sr: int,
    threshold: float = 0.004,
    pad_ms: int = 35,
) -> np.ndarray:
    """Trim dead silence at start/end while keeping a natural 35ms breath pad and smooth fade."""
    if len(samples) == 0:
        return samples
    above = np.where(np.abs(samples) > threshold)[0]
    if len(above) == 0:
        return samples

    pad = int(sr * (pad_ms / 1000.0))
    start = max(0, int(above[0]) - pad)
    end = min(len(samples), int(above[-1]) + pad)
    trimmed = samples[start:end].copy()

    # Short 8ms linear fade at edges to prevent zero-crossing clicks
    fade_len = min(int(sr * 0.008), len(trimmed) // 4)
    if fade_len > 1:
        trimmed[:fade_len] *= np.linspace(0.0, 1.0, fade_len, dtype=np.float32)
        trimmed[-fade_len:] *= np.linspace(1.0, 0.0, fade_len, dtype=np.float32)
    return trimmed


def merge_chunks_smooth(
    chunk_paths: List[Path],
    output_wav_path: Path,
    pause_ms: int = 250,
    native_sr: int = 24000,
    loudness_normalize: bool = True,
    pause_list: Optional[List[int]] = None,
) -> float:
    """
    Merge chunk WAVs at native sample rate with boundary silence trimming,
    per-segment dynamic pauses (for … / ! / ?), and optional loudness normalization.
    """
    segments: List[np.ndarray] = []

    for idx, cp in enumerate(chunk_paths):
        data, sr = sf.read(str(cp), dtype="float32")
        if data.ndim > 1:
            data = np.mean(data, axis=1)
        if sr != native_sr:
            duration = len(data) / sr
            new_len = int(round(duration * native_sr))
            x_old = np.linspace(0, 1, len(data), endpoint=False)
            x_new = np.linspace(0, 1, new_len, endpoint=False)
            data = np.interp(x_new, x_old, data).astype(np.float32)

        cleaned = trim_boundary_silence(data, native_sr)
        segments.append(cleaned)
        if idx < len(chunk_paths) - 1:
            seg_pause = pause_list[idx] if (pause_list and idx < len(pause_list)) else pause_ms
            p_samples = int(native_sr * (max(0, seg_pause) / 1000.0))
            if p_samples > 0:
                segments.append(np.zeros(p_samples, dtype=np.float32))

    merged = np.concatenate(segments) if segments else np.zeros(1, dtype=np.float32)

    # Safe peak ceiling
    peak = float(np.max(np.abs(merged))) if len(merged) > 0 else 1.0
    if peak > 0.96:
        merged = (merged / peak) * 0.94

    output_wav_path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(output_wav_path), merged, native_sr, subtype="PCM_16")

    if loudness_normalize and len(merged) > native_sr * 0.5:
        norm_wav = output_wav_path.with_suffix(".norm.wav")
        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(output_wav_path),
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ar",
            str(native_sr),
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(norm_wav),
        ]
        res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if res.returncode == 0 and norm_wav.exists():
            norm_wav.replace(output_wav_path)
        elif norm_wav.exists():
            norm_wav.unlink()

    info = sf.info(str(output_wav_path))
    return round(info.duration, 2)


def export_high_quality_mp3(wav_path: Path, mp3_path: Path) -> None:
    mp3_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(wav_path),
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "192k",
        str(mp3_path),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def apply_studio_mastering(
    wav_path: Path,
    eq_filter: str = "",
    formant_pitch_factor: float = 1.0,
    warmth: float = 0.6,
    native_sr: int = 24000,
) -> float:
    """Apply persona acoustic EQ, optional formant/pitch shaping, and Deep Bass / Studio Warmth via FFmpeg."""
    filters: List[str] = []
    if abs(formant_pitch_factor - 1.0) > 0.005:
        pf = max(0.85, min(1.15, formant_pitch_factor))
        inv = round(1.0 / pf, 4)
        filters.append(f"asetrate={native_sr}*{pf},aresample={native_sr},atempo={inv}")

    if eq_filter:
        filters.append(eq_filter)

    # User-controlled Deep Bass / Studio Warmth slider (0.0 to 1.0)
    warmth_clamped = max(0.0, min(1.0, float(warmth)))
    if warmth_clamped > 0.05:
        bass_gain = round(warmth_clamped * 5.0, 2)
        warmth_gain = round(warmth_clamped * 2.2, 2)
        filters.append(
            f"equalizer=f=90:t=q:w=1.1:g={bass_gain},equalizer=f=240:t=q:w=1.2:g={warmth_gain}"
        )

    if not filters:
        info = sf.info(str(wav_path))
        return round(info.duration, 2)

    mastered = wav_path.with_suffix(".master.wav")
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(wav_path),
        "-af",
        ",".join(filters),
        "-ar",
        str(native_sr),
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        str(mastered),
    ]
    res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if res.returncode == 0 and mastered.exists():
        mastered.replace(wav_path)
    elif mastered.exists():
        mastered.unlink()

    info = sf.info(str(wav_path))
    return round(info.duration, 2)
