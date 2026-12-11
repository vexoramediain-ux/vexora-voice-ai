import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
import shutil
import time
import psutil
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.api import admin, auth, cloning, compare, generations, voices
from app.core.config import get_settings
from app.db.base import Base
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.services.tts.registry import tts_registry

settings = get_settings()
limiter = Limiter(key_func=get_remote_address, default_limits=["120/minute"])


async def _cleanup_old_audio_loop():
    """Periodically delete generated temporary/audio files older than 30 minutes to save disk space."""
    audio_root = Path(settings.STORAGE_LOCAL_PATH) / "audio"
    max_age_seconds = 30 * 60
    while True:
        try:
            if audio_root.exists():
                now = time.time()
                for file_path in audio_root.rglob("*"):
                    if file_path.is_file():
                        try:
                            if now - file_path.stat().st_mtime > max_age_seconds:
                                file_path.unlink(missing_ok=True)
                        except OSError:
                            pass
        except Exception:
            pass
        await asyncio.sleep(300)


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await seed_database(db)
    cleanup_task = asyncio.create_task(_cleanup_old_audio_loop())
    yield
    cleanup_task.cancel()
    await engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Production AI Voice Generation & Documentary Narration Platform",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(voices.router)
app.include_router(generations.router)
app.include_router(cloning.router)
app.include_router(admin.router)
app.include_router(compare.router)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "providers": tts_registry.list_health(),
    }


@app.get("/api/limits")
async def transparent_limits():
    vm = psutil.virtual_memory()
    gpu_available = shutil.which("nvidia-smi") is not None
    return {
        "self_hosted_unlimited": settings.SELF_HOSTED_UNLIMITED,
        "daily_char_limit": settings.DEFAULT_DAILY_CHAR_LIMIT,
        "max_chars_per_request": settings.DEFAULT_MAX_CHARS_PER_REQUEST,
        "max_concurrent_jobs": settings.MAX_CONCURRENT_JOBS,
        "chunk_size_chars": settings.MAX_CHARS_PER_CHUNK,
        "infrastructure_note": (
            "Self-hosted mode has no artificial daily generation cap. "
            "Throughput depends on host CPU/RAM and online neural provider availability."
        ),
        "host_specs": {
            "cpu_cores": psutil.cpu_count(logical=True),
            "ram_total_gb": round(vm.total / (1024 ** 3), 2),
            "gpu_available": gpu_available,
        },
    }
