import gc
import os
import threading
from typing import Any, Callable, Dict, Optional
import psutil


class LocalModelResourceManager:
    """
    Ensures at most ONE heavy local TTS model is held in RAM at a time.
    Automatically unloads the previous model and runs gc.collect() before loading another.
    """

    def __init__(self):
        self._lock = threading.Lock()
        self._active_id: Optional[str] = None
        self._active_instance: Any = None

    def acquire(self, model_id: str, loader_fn: Callable[[], Any]) -> Any:
        with self._lock:
            if self._active_id == model_id and self._active_instance is not None:
                return self._active_instance

            if self._active_instance is not None:
                self._unload_unlocked()

            instance = loader_fn()
            self._active_id = model_id
            self._active_instance = instance
            return instance

    def _unload_unlocked(self) -> None:
        self._active_instance = None
        self._active_id = None
        gc.collect()
        try:
            import torch

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except ImportError:
            pass

    def unload_all(self) -> None:
        with self._lock:
            self._unload_unlocked()

    def status(self) -> Dict[str, Any]:
        proc = psutil.Process(os.getpid())
        vm = psutil.virtual_memory()
        return {
            "active_local_model": self._active_id,
            "process_ram_mb": round(proc.memory_info().rss / (1024 * 1024), 1),
            "system_ram_used_pct": vm.percent,
            "system_ram_available_gb": round(vm.available / (1024 ** 3), 2),
        }


resource_manager = LocalModelResourceManager()
