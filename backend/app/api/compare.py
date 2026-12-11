import json
from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.core.config import get_settings
from app.services.tts.resource_manager import resource_manager

router = APIRouter(prefix="/api/compare", tags=["compare"])
settings = get_settings()

COMPARE_DIR = Path(settings.LOCAL_STORAGE_DIR) / "comparisons"


@router.get("/results")
async def get_comparison_results():
    results_file = COMPARE_DIR / "benchmark_results.json"
    if not results_file.exists():
        raise HTTPException(status_code=404, detail="Benchmark results not found.")
    return json.loads(results_file.read_text(encoding="utf-8"))


@router.get("/audio/{filename}")
async def get_comparison_audio(filename: str):
    safe_name = Path(filename).name
    if not safe_name.endswith(".wav"):
        raise HTTPException(status_code=400, detail="Invalid audio file.")
    file_path = COMPARE_DIR / safe_name
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Comparison audio not found.")
    return FileResponse(str(file_path), media_type="audio/wav")


@router.get("/resources")
async def get_resource_status():
    return resource_manager.status()
