import asyncio
import subprocess
from pathlib import Path
from typing import Any, Dict
import edge_tts

from app.services.tts.base import TTSProvider


class EdgeTTSProvider(TTSProvider):
    provider_id = "edge"
    display_name = "Neural Cloud Multilingual (Edge TTS)"
    is_local = False
    license_info = "Online Neural Voice Service (Requires Internet)"
    supported_controls = {
        "speed": {"min": 0.6, "max": 1.6, "step": 0.05, "default": 1.0},
        "pitch": {"min": -20, "max": 20, "step": 2, "default": 0},
        "pause_ms": {"min": 0, "max": 1500, "step": 50, "default": 250},
        "stability": False,
        "similarity": False,
        "style": False,
    }

    async def synthesize_to_wav(
        self,
        text: str,
        provider_voice_id: str,
        language_code: str,
        output_wav_path: Path,
        settings: Dict[str, Any],
    ) -> None:
        speed = float(settings.get("speed", 1.0))
        speed = max(0.6, min(1.6, speed))
        rate_pct = int(round((speed - 1.0) * 100))
        rate_str = f"{rate_pct:+d}%"

        pitch_hz = int(round(float(settings.get("pitch", 0))))
        pitch_hz = max(-25, min(25, pitch_hz))
        pitch_str = f"{pitch_hz:+d}Hz"

        volume_db = float(settings.get("volume_db", 0.0))
        vol_pct = int(round(max(-40, min(40, volume_db * 5.0))))
        vol_str = f"{vol_pct:+d}%"

        output_wav_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_mp3 = output_wav_path.with_suffix(".tmp.mp3")

        communicate = edge_tts.Communicate(
            text=text,
            voice=provider_voice_id,
            rate=rate_str,
            pitch=pitch_str,
            volume=vol_str,
        )
        try:
            await communicate.save(str(tmp_mp3))
        except Exception:
            # Fallback to neutral prosody if Edge TTS rejects extreme rate/pitch/volume
            fallback = edge_tts.Communicate(text=text, voice=provider_voice_id)
            await fallback.save(str(tmp_mp3))

        # Normalize to 24000 Hz mono PCM WAV for uniform merging
        def _convert():
            cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(tmp_mp3),
                "-ar",
                "24000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                str(output_wav_path),
            ]
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        await asyncio.to_thread(_convert)
        if tmp_mp3.exists():
            tmp_mp3.unlink()

    def health_check(self) -> Dict[str, Any]:
        return {
            "provider_id": self.provider_id,
            "display_name": self.display_name,
            "is_local": self.is_local,
            "license": self.license_info,
            "model_downloaded": True,
            "model_loaded": True,
            "supported_controls": self.supported_controls,
        }
