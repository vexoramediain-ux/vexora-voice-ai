from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Dict


class TTSProvider(ABC):
    provider_id: str
    display_name: str
    is_local: bool
    license_info: str
    supported_controls: Dict[str, Any]

    @abstractmethod
    async def synthesize_to_wav(
        self,
        text: str,
        provider_voice_id: str,
        language_code: str,
        output_wav_path: Path,
        settings: Dict[str, Any],
    ) -> None:
        """Synthesize a single text chunk into a WAV file at output_wav_path."""

    @abstractmethod
    def health_check(self) -> Dict[str, Any]:
        """Return provider availability and runtime details."""
