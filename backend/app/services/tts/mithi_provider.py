import asyncio
import sys
from pathlib import Path
from typing import Any, Dict
import soundfile as sf

from app.core.config import get_settings
from app.services.tts.base import TTSProvider
from app.services.tts.resource_manager import resource_manager


class MithiTTSProvider(TTSProvider):
    provider_id = "mithi"
    display_name = "Mithi v1 Edge (Local Indian Neural + Breath)"
    is_local = True
    license_info = "Apache-2.0 (47.6M Params · Indic-BERT Prosody)"
    supported_controls = {
        "speed": False,
        "pitch": False,
        "pause_ms": {"min": 0, "max": 1500, "step": 50, "default": 200},
        "intensity": {"min": 0.3, "max": 1.0, "step": 0.05, "default": 0.7},
        "stability": False,
        "similarity": False,
        "style": False,
    }

    def __init__(self):
        self.settings = get_settings()
        self.model_dir = Path(self.settings.LOCAL_STORAGE_DIR) / "models" / "mithi-v1-edge"

    def _load_mithi(self):
        if str(self.model_dir.resolve()) not in sys.path:
            sys.path.insert(0, str(self.model_dir.resolve()))
        from run import Mithi

        return Mithi(model_dir=str(self.model_dir), device="cpu")

    def _synthesize_sync(
        self,
        text: str,
        provider_voice_id: str,
        language_code: str,
        output_wav_path: Path,
        pause_ms: int,
        intensity: float,
    ) -> None:
        tts = resource_manager.acquire("mithi", self._load_mithi)
        tts.settings["writer_temp"] = max(0.3, min(1.0, float(intensity)))
        lang_map = {
            "hi": "hi",
            "hi-in": "hi",
            "en": "en",
            "en-in": "en",
            "en-us": "en",
            "en-gb": "en",
            "pa": "pa",
            "pa-in": "pa",
            "bn": "bn",
            "bn-in": "bn",
        }
        m_lang = lang_map.get(language_code.lower(), "hi")
        gap_sec = max(0.05, min(1.5, pause_ms / 1000.0))
        audio = tts.synthesize(text, lang=m_lang, voice=provider_voice_id, seed=0, gap=gap_sec)
        output_wav_path.parent.mkdir(parents=True, exist_ok=True)
        sf.write(str(output_wav_path), audio, 24000, subtype="PCM_16")

    async def synthesize_to_wav(
        self,
        text: str,
        provider_voice_id: str,
        language_code: str,
        output_wav_path: Path,
        settings: Dict[str, Any],
    ) -> None:
        pause_ms = int(settings.get("pause_ms", 200))
        intensity = float(settings.get("intensity", 0.7))
        await asyncio.to_thread(
            self._synthesize_sync,
            text,
            provider_voice_id,
            language_code,
            output_wav_path,
            pause_ms,
            intensity,
        )

    def health_check(self) -> Dict[str, Any]:
        res_status = resource_manager.status()
        return {
            "provider_id": self.provider_id,
            "display_name": self.display_name,
            "is_local": self.is_local,
            "license": self.license_info,
            "model_downloaded": (self.model_dir / "config.json").exists(),
            "model_loaded": res_status["active_local_model"] == "mithi",
            "supported_controls": self.supported_controls,
        }
