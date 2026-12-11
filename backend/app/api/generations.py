from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import Response
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import get_public_or_current_user
from app.db.session import get_db
from app.models.entities import ClonedVoice, GenerationJob, User, Voice
from app.schemas.schemas import GenerationCreate, GenerationJobOut
from app.services.storage.base import storage_service
from app.workers.job_manager import job_manager

router = APIRouter(prefix="/api/generations", tags=["generations"])
settings = get_settings()
limiter = Limiter(key_func=get_remote_address)


@router.post("", response_model=GenerationJobOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/minute")
async def create_generation(
    request: Request,
    payload: GenerationCreate,
    current_user: User = Depends(get_public_or_current_user),
    db: AsyncSession = Depends(get_db),
):
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text cannot be empty.")

    char_count = len(text)
    if char_count > settings.DEFAULT_MAX_CHARS_PER_REQUEST:
        raise HTTPException(
            status_code=400,
            detail=f"Text exceeds maximum per-request length ({settings.DEFAULT_MAX_CHARS_PER_REQUEST} characters).",
        )

    # Check user daily quota if configured (> 0)
    if current_user.daily_char_limit > 0:
        today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        used_today = current_user.chars_used_today if current_user.last_usage_date == today_str else 0
        if used_today + char_count > current_user.daily_char_limit:
            raise HTTPException(
                status_code=429,
                detail=f"Daily character quota reached ({used_today}/{current_user.daily_char_limit}).",
            )

    provider_id = "kokoro"
    if payload.cloned_voice_id:
        cv_res = await db.execute(
            select(ClonedVoice).where(
                ClonedVoice.id == payload.cloned_voice_id,
                ClonedVoice.user_id == current_user.id,
            )
        )
        cv = cv_res.scalar_one_or_none()
        if not cv:
            raise HTTPException(status_code=404, detail="Cloned voice profile not found.")
        if not cv.consent_confirmed:
            raise HTTPException(status_code=403, detail="Voice cloning consent not confirmed.")
        provider_id = "clone"
    elif payload.voice_id:
        v_res = await db.execute(select(Voice).where(Voice.id == payload.voice_id, Voice.is_active == True))  # noqa: E712
        voice = v_res.scalar_one_or_none()
        if not voice:
            raise HTTPException(status_code=404, detail="Selected voice not found or inactive.")
        provider_id = voice.provider
    else:
        raise HTTPException(status_code=400, detail="Either voice_id or cloned_voice_id must be provided.")

    job = GenerationJob(
        user_id=current_user.id,
        voice_id=payload.voice_id,
        cloned_voice_id=payload.cloned_voice_id,
        preset_id=payload.preset_id,
        provider=provider_id,
        text=text,
        language=payload.language,
        status="queued",
        progress=0,
        char_count=char_count,
        settings_json={
            "speed": payload.speed,
            "pitch": payload.pitch,
            "pause_ms": payload.pause_ms,
            "intensity": payload.intensity,
            "stability": payload.stability,
            "warmth": payload.warmth,
            "emotion": payload.emotion,
            "loudness_normalize": payload.loudness_normalize,
            "pronunciation_dict": payload.pronunciation_dict or {},
        },
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    if settings.REDIS_URL:
        from app.workers.celery_app import celery_process_generation_job

        celery_process_generation_job.delay(job.id)
    else:
        job_manager.enqueue(job.id)

    return GenerationJobOut.model_validate(job)


@router.get("", response_model=List[GenerationJobOut])
async def list_generations(
    limit: int = Query(default=50, ge=1, le=200),
    status_filter: Optional[str] = Query(default=None),
    current_user: User = Depends(get_public_or_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(GenerationJob).where(GenerationJob.user_id == current_user.id)
    if status_filter and status_filter != "all":
        stmt = stmt.where(GenerationJob.status == status_filter)
    stmt = stmt.order_by(desc(GenerationJob.created_at)).limit(limit)
    res = await db.execute(stmt)
    jobs = res.scalars().all()
    return [GenerationJobOut.model_validate(j) for j in jobs]


@router.get("/{job_id}", response_model=GenerationJobOut)
async def get_generation(
    job_id: str,
    current_user: User = Depends(get_public_or_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(GenerationJob).where(
            GenerationJob.id == job_id,
            GenerationJob.user_id == current_user.id,
        )
    )
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found.")
    return GenerationJobOut.model_validate(job)


@router.post("/{job_id}/retry", response_model=GenerationJobOut)
async def retry_generation(
    job_id: str,
    current_user: User = Depends(get_public_or_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(GenerationJob).where(
            GenerationJob.id == job_id,
            GenerationJob.user_id == current_user.id,
        )
    )
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found.")

    job.status = "queued"
    job.progress = 0
    job.error_message = None
    job.retry_count += 1
    await db.commit()
    await db.refresh(job)

    job_manager.enqueue(job.id)
    return GenerationJobOut.model_validate(job)


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_generation(
    job_id: str,
    current_user: User = Depends(get_public_or_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(GenerationJob).where(
            GenerationJob.id == job_id,
            GenerationJob.user_id == current_user.id,
        )
    )
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found.")

    if job.audio_wav_key:
        storage_service.delete(job.audio_wav_key)
    if job.audio_mp3_key:
        storage_service.delete(job.audio_mp3_key)
    await db.delete(job)
    await db.commit()


@router.get("/{job_id}/audio")
async def download_audio(
    job_id: str,
    format: str = Query(default="mp3", pattern="^(mp3|wav)$"),
    download: bool = Query(default=False),
    current_user: User = Depends(get_public_or_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(GenerationJob).where(GenerationJob.id == job_id))
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Generation job not found.")
    if job.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Access denied.")
    if job.status != "completed":
        raise HTTPException(status_code=409, detail=f"Audio is not ready (status: {job.status}).")

    key = job.audio_mp3_key if format == "mp3" else job.audio_wav_key
    if not key:
        raise HTTPException(status_code=404, detail="Audio file not found.")
    data = storage_service.read_bytes(key)
    if not data:
        raise HTTPException(status_code=404, detail="Audio file missing from storage.")

    media_type = "audio/mpeg" if format == "mp3" else "audio/wav"
    headers = {}
    if download:
        headers["Content-Disposition"] = f'attachment; filename="vexora-{job.id[:8]}.{format}"'
    return Response(content=data, media_type=media_type, headers=headers)
