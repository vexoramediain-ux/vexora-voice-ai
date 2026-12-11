import asyncio
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.entities import ClonedVoice, User
from app.schemas.schemas import ClonedVoiceOut
from app.services.storage.base import storage_service
from app.services.tts.registry import analyze_clone_sample

router = APIRouter(prefix="/api/cloning", tags=["cloning"])
settings = get_settings()

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".flac", ".mpeg", ".mpga"}


@router.get("", response_model=List[ClonedVoiceOut])
async def list_cloned_voices(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ClonedVoice)
        .where(ClonedVoice.user_id == current_user.id)
        .order_by(desc(ClonedVoice.created_at))
    )
    return [ClonedVoiceOut.model_validate(cv) for cv in res.scalars().all()]


@router.post("", response_model=ClonedVoiceOut, status_code=status.HTTP_201_CREATED)
async def create_cloned_voice(
    name: str = Form(..., min_length=2, max_length=120),
    language: str = Form("English"),
    gender: str = Form("Male"),
    description: str = Form(""),
    consent_confirmed: bool = Form(...),
    consent_attestation: str = Form(
        "I confirm this is my own voice or I hold explicit legal permission from the speaker."
    ),
    sample_file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Explicit consent confirmation is mandatory. Never clone voices without authorization.",
        )

    ext = Path(sample_file.filename or "sample.wav").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    content = await sample_file.read()
    max_bytes = settings.MAX_CLONE_FILE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds maximum size of {settings.MAX_CLONE_FILE_MB} MB.",
        )

    clone_id = str(uuid.uuid4())
    storage_key = f"clones/{current_user.id}/{clone_id}{ext}"
    local_path = storage_service.local_path(storage_key)
    local_path.write_bytes(content)

    try:
        quality_metrics, profile = await asyncio.to_thread(analyze_clone_sample, local_path)
    except Exception as exc:
        if local_path.exists():
            local_path.unlink()
        raise HTTPException(status_code=400, detail=f"Audio validation failed: {exc}")

    if not quality_metrics.get("passed"):
        if local_path.exists():
            local_path.unlink()
        issues = "; ".join(quality_metrics.get("issues", ["Audio quality check failed."]))
        raise HTTPException(status_code=400, detail=f"Audio quality validation failed: {issues}")

    if storage_service.backend == "s3":
        storage_service.save_file(storage_key, local_path)

    cv = ClonedVoice(
        id=clone_id,
        user_id=current_user.id,
        name=name.strip(),
        language=language,
        gender=gender,
        description=description.strip(),
        sample_storage_key=storage_key,
        profile_json=profile,
        quality_metrics=quality_metrics,
        consent_confirmed=True,
        consent_timestamp=datetime.now(timezone.utc),
        consent_attestation=consent_attestation,
        status="ready",
    )
    db.add(cv)
    await db.commit()
    await db.refresh(cv)
    return ClonedVoiceOut.model_validate(cv)


@router.get("/{clone_id}/sample")
async def preview_cloned_sample(
    clone_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ClonedVoice).where(
            ClonedVoice.id == clone_id,
            ClonedVoice.user_id == current_user.id,
        )
    )
    cv = res.scalar_one_or_none()
    if not cv:
        raise HTTPException(status_code=404, detail="Cloned voice not found.")
    data = storage_service.read_bytes(cv.sample_storage_key)
    if not data:
        raise HTTPException(status_code=404, detail="Sample audio not found.")
    return Response(content=data, media_type="audio/wav")


@router.delete("/{clone_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_cloned_voice(
    clone_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ClonedVoice).where(
            ClonedVoice.id == clone_id,
            ClonedVoice.user_id == current_user.id,
        )
    )
    cv = res.scalar_one_or_none()
    if not cv:
        raise HTTPException(status_code=404, detail="Cloned voice not found.")
    storage_service.delete(cv.sample_storage_key)
    await db.delete(cv)
    await db.commit()
