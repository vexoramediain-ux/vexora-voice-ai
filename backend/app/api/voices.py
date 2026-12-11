import asyncio
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.entities import DocumentaryPreset, Voice
from app.schemas.schemas import DocumentaryPresetOut, VoiceOut
from app.services.storage.base import storage_service
from app.services.tts.audio_processor import apply_studio_mastering
from app.services.tts.registry import tts_registry
from app.services.tts.voice_profiles import get_voice_profile

router = APIRouter(prefix="/api/voices", tags=["voices"])


@router.get("", response_model=List[VoiceOut])
async def list_voices(
    language: Optional[str] = Query(default=None),
    gender: Optional[str] = Query(default=None),
    provider: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Voice).where(Voice.is_active == True)  # noqa: E712
    if language and language.lower() != "all":
        stmt = stmt.where(Voice.language.ilike(f"%{language}%"))
    if gender and gender.lower() != "all":
        stmt = stmt.where(Voice.gender.ilike(gender))
    if provider and provider.lower() != "all":
        stmt = stmt.where(Voice.provider == provider.lower())

    res = await db.execute(stmt.order_by(Voice.language, Voice.name))
    voices = res.scalars().all()

    if search:
        q = search.lower()
        voices = [
            v
            for v in voices
            if q in v.name.lower()
            or q in v.description.lower()
            or q in v.accent.lower()
            or q in v.language.lower()
            or any(q in s.lower() for s in (v.styles or []))
        ]

    return [VoiceOut.model_validate(v) for v in voices]


@router.get("/presets", response_model=List[DocumentaryPresetOut])
async def list_documentary_presets(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(DocumentaryPreset))
    presets = res.scalars().all()
    return [DocumentaryPresetOut.model_validate(p) for p in presets]


@router.get("/{voice_id}/preview")
async def preview_voice(voice_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Voice).where(Voice.id == voice_id))
    voice = res.scalar_one_or_none()
    if not voice:
        raise HTTPException(status_code=404, detail="Voice not found.")

    cache_key = f"previews/{voice.id}.wav"
    if not storage_service.exists(cache_key):
        provider = tts_registry.get(voice.provider)
        sample_text = voice.sample_text or f"Hello, I am {voice.name} on Vexora Voice AI."
        # Strip inline bracket tags for clean preview synthesis
        import re
        clean_sample = re.sub(r"\[[^\[\]]{1,30}\]", "", sample_text).strip()
        profile = get_voice_profile(voice.id)
        out_path = storage_service.local_path(cache_key)
        await provider.synthesize_to_wav(
            text=clean_sample,
            provider_voice_id=voice.provider_voice_id,
            language_code=voice.language_code,
            output_wav_path=out_path,
            settings={
                "speed": profile.base_speed if profile else 1.0,
                "pitch": profile.base_pitch_hz if profile else 0,
            },
        )
        if profile:
            await asyncio.to_thread(
                apply_studio_mastering,
                out_path,
                profile.eq_filter,
                profile.formant_pitch_factor,
                0.65,
                24000,
            )
        if storage_service.backend == "s3":
            storage_service.save_file(cache_key, out_path, "audio/wav")

    data = storage_service.read_bytes(cache_key)
    if not data:
        raise HTTPException(status_code=500, detail="Failed to load voice preview.")
    return Response(content=data, media_type="audio/wav")
