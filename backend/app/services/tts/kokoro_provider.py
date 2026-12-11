import asyncio
import threading
from pathlib import Path
from typing import Any, Dict, Optional
import httpx
import soundfile as sf

from app.core.config import get_settings
from app.services.tts.base import TTSProvider
from app.services.tts.resource_manager import resource_manager

KOKORO_MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx"
KOKORO_VOICES_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"


class KokoroTTSProvider(TTSProvider):
    provider_id = "kokoro"
    display_name = "Kokoro-82M (Local ONNX)"
    is_local = True
    license_info = "Apache-2.0 (Open Source)"
    supported_controls = {
        "speed": {"min": 0.6, "max": 1.6, "step": 0.05, "default": 1.0},
        "pause_ms": {"min": 0, "max": 1500, "step": 50, "default": 250},
        "pitch": False,
        "stability": False,
        "similarity": False,
        "style": False,
    }

    def __init__(self):
        self.settings = get_settings()
        self._model = None
        self._lock = threading.Lock()

    def _ensure_model_files(self) -> tuple[Path, Path]:
        model_path = Path(self.settings.KOKORO_MODEL_PATH)
        voices_path = Path(self.settings.KOKORO_VOICES_PATH)
        model_path.parent.mkdir(parents=True, exist_ok=True)

        if not model_path.exists():
            self._download_file(KOKORO_MODEL_URL, model_path)
        if not voices_path.exists():
            self._download_file(KOKORO_VOICES_URL, voices_path)
        return model_path, voices_path

    def _download_file(self, url: str, dest: Path) -> None:
        tmp = dest.with_suffix(dest.suffix + ".tmp")
        with httpx.stream("GET", url, follow_redirects=True, timeout=300.0) as resp:
            resp.raise_for_status()
            with open(tmp, "wb") as f:
                for chunk in resp.iter_bytes(chunk_size=1024 * 256):
                    f.write(chunk)
        tmp.replace(dest)

    def _load_kokoro(self):
        from kokoro_onnx import Kokoro

        model_path, voices_path = self._ensure_model_files()
        return Kokoro(str(model_path), str(voices_path))

    def _get_model(self):
        return resource_manager.acquire("kokoro", self._load_kokoro)

    def _synthesize_sync(
        self,
        text: str,
        provider_voice_id: str,
        language_code: str,
        output_wav_path: Path,
        speed: float,
    ) -> None:
        kokoro = self._get_model()
        lang_map = {
            "en": "en-us",
            "en-us": "en-us",
            "en-gb": "en-gb",
            "en-in": "en-gb",
            "hi": "hi",
            "hi-in": "hi",
            "ja": "ja",
            "zh": "cmn",
            "es": "es",
            "fr": "fr-fr",
            "it": "it",
            "pt": "pt-br",
        }
        k_lang = lang_map.get(language_code.lower(), "en-us")
        samples, sample_rate = kokoro.create(
            text,
            voice=provider_voice_id,
            speed=float(speed),
            lang=k_lang,
        )
        output_wav_path.parent.mkdir(parents=True, exist_ok=True)
        sf.write(str(output_wav_path), samples, sample_rate, subtype="PCM_16")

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
        await asyncio.to_thread(
            self._synthesize_sync,
            text,
            provider_voice_id,
            language_code,
            output_wav_path,
            speed,
        )

    def health_check(self) -> Dict[str, Any]:
        model_path = Path(self.settings.KOKORO_MODEL_PATH)
        voices_path = Path(self.settings.KOKORO_VOICES_PATH)
        return {
            "provider_id": self.provider_id,
            "display_name": self.display_name,
            "is_local": self.is_local,
            "license": self.license_info,
            "model_downloaded": model_path.exists() and voices_path.exists(),
            "model_loaded": resource_manager.status()["active_local_model"] == "kokoro",
            "supported_controls": self.supported_controls,
        }
