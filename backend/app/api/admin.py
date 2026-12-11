import shutil
from typing import List
import psutil
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_admin
from app.db.session import get_db
from app.models.entities import GenerationJob, SystemSetting, User, Voice
from app.schemas.schemas import (
    AdminUserUpdate,
    AdminVoiceToggle,
    GenerationJobOut,
    SystemSettingUpdate,
    UserOut,
    VoiceOut,
)
from app.services.storage.base import storage_service
from app.services.tts.registry import tts_registry
from app.workers.job_manager import job_manager

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
async def admin_overview(
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    total_users = (await db.execute(select(func.count(User.id)))).scalar() or 0
    total_jobs = (await db.execute(select(func.count(GenerationJob.id)))).scalar() or 0
    completed_jobs = (
        await db.execute(select(func.count(GenerationJob.id)).where(GenerationJob.status == "completed"))
    ).scalar() or 0
    failed_jobs = (
        await db.execute(select(func.count(GenerationJob.id)).where(GenerationJob.status == "failed"))
    ).scalar() or 0
    total_chars = (await db.execute(select(func.coalesce(func.sum(GenerationJob.char_count), 0)))).scalar() or 0

    vm = psutil.virtual_memory()
    disk = psutil.disk_usage(str(storage_service.local_root))
    cpu_pct = psutil.cpu_percent(interval=0.1)
    gpu_available = shutil.which("nvidia-smi") is not None

    return {
        "stats": {
            "total_users": total_users,
            "total_jobs": total_jobs,
            "completed_jobs": completed_jobs,
            "failed_jobs": failed_jobs,
            "total_chars_generated": total_chars,
            "audio_storage_mb": round(storage_service.get_total_storage_bytes() / (1024 * 1024), 2),
        },
        "infrastructure": {
            "cpu_percent": cpu_pct,
            "cpu_cores": psutil.cpu_count(logical=True),
            "ram_used_gb": round(vm.used / (1024 ** 3), 2),
            "ram_total_gb": round(vm.total / (1024 ** 3), 2),
            "ram_percent": vm.percent,
            "disk_free_gb": round(disk.free / (1024 ** 3), 2),
            "disk_total_gb": round(disk.total / (1024 ** 3), 2),
            "gpu_available": gpu_available,
            "inference_mode": "GPU Accelerated" if gpu_available else "CPU ONNX / Cloud Hybrid",
        },
        "models": tts_registry.list_health(),
    }


@router.get("/users", response_model=List[UserOut])
async def admin_list_users(
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(User).order_by(desc(User.created_at)))
    return [UserOut.model_validate(u) for u in res.scalars().all()]


@router.patch("/users/{user_id}", response_model=UserOut)
async def admin_update_user(
    user_id: str,
    payload: AdminUserUpdate,
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.is_admin is not None:
        user.is_admin = payload.is_admin
    if payload.daily_char_limit is not None:
        user.daily_char_limit = payload.daily_char_limit
    await db.commit()
    await db.refresh(user)
    return UserOut.model_validate(user)


@router.get("/jobs", response_model=List[GenerationJobOut])
async def admin_list_jobs(
    status_filter: str = "all",
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(GenerationJob)
    if status_filter != "all":
        stmt = stmt.where(GenerationJob.status == status_filter)
    res = await db.execute(stmt.order_by(desc(GenerationJob.created_at)).limit(100))
    return [GenerationJobOut.model_validate(j) for j in res.scalars().all()]


@router.post("/jobs/{job_id}/retry", response_model=GenerationJobOut)
async def admin_retry_job(
    job_id: str,
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(GenerationJob).where(GenerationJob.id == job_id))
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    job.status = "queued"
    job.progress = 0
    job.error_message = None
    job.retry_count += 1
    await db.commit()
    await db.refresh(job)
    job_manager.enqueue(job.id)
    return GenerationJobOut.model_validate(job)


@router.get("/voices", response_model=List[VoiceOut])
async def admin_list_voices(
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Voice).order_by(Voice.language, Voice.name))
    return [VoiceOut.model_validate(v) for v in res.scalars().all()]


@router.patch("/voices/{voice_id}", response_model=VoiceOut)
async def admin_toggle_voice(
    voice_id: str,
    payload: AdminVoiceToggle,
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Voice).where(Voice.id == voice_id))
    voice = res.scalar_one_or_none()
    if not voice:
        raise HTTPException(status_code=404, detail="Voice not found.")
    voice.is_active = payload.is_active
    await db.commit()
    await db.refresh(voice)
    return VoiceOut.model_validate(voice)


@router.get("/settings")
async def admin_get_settings(
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(SystemSetting))
    return [
        {"key": s.key, "value": s.value, "description": s.description}
        for s in res.scalars().all()
    ]


@router.put("/settings/{key}")
async def admin_update_setting(
    key: str,
    payload: SystemSettingUpdate,
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(SystemSetting).where(SystemSetting.key == key))
    setting = res.scalar_one_or_none()
    if not setting:
        raise HTTPException(status_code=404, detail="Setting not found.")
    setting.value = payload.value
    await db.commit()
    return {"key": setting.key, "value": setting.value, "description": setting.description}
