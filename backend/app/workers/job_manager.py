import asyncio
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Set
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import AsyncSessionLocal
from app.models.entities import ClonedVoice, GenerationJob, User, Voice
from app.services.storage.base import storage_service
from app.services.tts.registry import (
    apply_clone_adaptation,
    apply_studio_mastering,
    convert_wav_to_mp3,
    merge_wav_chunks,
    parse_expressive_segments,
    tts_registry,
)
from app.services.tts.text_processor import detect_script_emotion
from app.services.tts.voice_profiles import EMOTION_PRESETS, get_voice_profile

settings = get_settings()


class BackgroundJobManager:
    def __init__(self):
        self._semaphore = asyncio.Semaphore(settings.MAX_CONCURRENT_JOBS)
        self._active_tasks: Set[asyncio.Task] = set()

    def enqueue(self, job_id: str) -> None:
        task = asyncio.create_task(self._run_job(job_id))
        self._active_tasks.add(task)
        task.add_done_callback(self._active_tasks.discard)

    async def _run_job(self, job_id: str) -> None:
        async with self._semaphore:
            await process_generation_job(job_id)


job_manager = BackgroundJobManager()


async def process_generation_job(job_id: str) -> None:
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(GenerationJob).where(GenerationJob.id == job_id))
        job = result.scalar_one_or_none()
        if not job:
            return

        job.status = "processing"
        job.progress = 5
        job.error_message = None
        await db.commit()

        try:
            # Resolve voice or cloned voice
            provider_id = job.provider
            provider_voice_id = ""
            language_code = "en-us"
            cloned_voice = None

            if job.cloned_voice_id:
                cv_res = await db.execute(
                    select(ClonedVoice).where(ClonedVoice.id == job.cloned_voice_id)
                )
                cloned_voice = cv_res.scalar_one_or_none()
                if not cloned_voice:
                    raise ValueError("Cloned voice profile not found.")
                if not cloned_voice.consent_confirmed:
                    raise ValueError("Consent confirmation is required for voice cloning.")
                # Match closest base neural voice for synthesis
                est_gender = (cloned_voice.profile_json or {}).get("estimated_gender", cloned_voice.gender)
                if job.language.lower() == "hindi":
                    provider_id = "edge"
                    provider_voice_id = "hi-IN-MadhurNeural" if est_gender == "Male" else "hi-IN-SwaraNeural"
                    language_code = "hi-in"
                else:
                    provider_id = "kokoro"
                    provider_voice_id = "am_michael" if est_gender == "Male" else "af_heart"
                    language_code = "en-us"
            else:
                v_res = await db.execute(select(Voice).where(Voice.id == job.voice_id))
                voice = v_res.scalar_one_or_none()
                if not voice:
                    raise ValueError(f"Voice '{job.voice_id}' not found.")
                provider_id = voice.provider
                provider_voice_id = voice.provider_voice_id
                language_code = voice.language_code

            gen_settings = job.settings_json or {}
            pause_ms = int(gen_settings.get("pause_ms", 250))
            loudness_normalize = bool(gen_settings.get("loudness_normalize", True))
            pronunciation_dict = gen_settings.get("pronunciation_dict") or None
            stability = float(gen_settings.get("stability", 0.55))
            warmth = float(gen_settings.get("warmth", 0.65))
            emotion_key = str(gen_settings.get("emotion", "auto"))
            if emotion_key == "auto":
                emotion_key = detect_script_emotion(job.text)
            emotion_mod = EMOTION_PRESETS.get(emotion_key, EMOTION_PRESETS["auto"])
            profile = get_voice_profile(job.voice_id)

            provider = tts_registry.get(provider_id)
            segments = parse_expressive_segments(
                job.text,
                language=job.language,
                pronunciation_dict=pronunciation_dict,
                base_pause_ms=int(pause_ms * emotion_mod["pause_mult"]),
                stability=stability,
                max_chars=settings.MAX_CHARS_PER_CHUNK,
            )
            if not segments:
                raise ValueError("Input text is empty after normalization.")

            job.total_chunks = len(segments)
            job.completed_chunks = 0
            job.progress = 10
            await db.commit()

            base_speed = float(gen_settings.get("speed", 1.0)) * (profile.base_speed if profile else 1.0) * emotion_mod["speed_mult"]
            base_pitch = float(gen_settings.get("pitch", 0)) + (profile.base_pitch_hz if profile else 0) + emotion_mod["pitch_delta"]

            with tempfile.TemporaryDirectory(prefix=f"vexora_{job.id}_") as tmp_dir:
                tmp_path = Path(tmp_dir)
                chunk_paths = []
                pause_list = []

                for idx, seg in enumerate(segments):
                    chunk_wav = tmp_path / f"chunk_{idx:04d}.wav"
                    seg_settings = {
                        **gen_settings,
                        "speed": max(0.6, min(1.6, base_speed * float(seg["speed_mult"]))),
                        "pitch": max(-25, min(25, base_pitch + int(seg["pitch_delta"]))),
                        "volume_db": float(emotion_mod["volume_db"]) + float(seg["volume_db"]),
                    }
                    await provider.synthesize_to_wav(
                        text=str(seg["text"]),
                        provider_voice_id=provider_voice_id,
                        language_code=language_code,
                        output_wav_path=chunk_wav,
                        settings=seg_settings,
                    )
                    chunk_paths.append(chunk_wav)
                    pause_list.append(int(seg["pause_after_ms"]))
                    job.completed_chunks = idx + 1
                    job.progress = 10 + int(((idx + 1) / len(segments)) * 75)
                    await db.commit()

                final_wav = tmp_path / "output.wav"
                duration_sec = await asyncio.to_thread(
                    merge_wav_chunks,
                    chunk_paths,
                    final_wav,
                    pause_ms,
                    24000,
                    loudness_normalize,
                    pause_list,
                )

                if cloned_voice is not None:
                    target_f0 = float((cloned_voice.profile_json or {}).get("median_f0_hz", 140.0))
                    base_f0 = 120.0 if (cloned_voice.profile_json or {}).get("estimated_gender") == "Male" else 205.0
                    await asyncio.to_thread(apply_clone_adaptation, final_wav, target_f0, base_f0)
                elif job.voice_id == "bhullar-vioce":
                    await asyncio.to_thread(apply_clone_adaptation, final_wav, 134.8, 120.0)
                else:
                    duration_sec = await asyncio.to_thread(
                        apply_studio_mastering,
                        final_wav,
                        profile.eq_filter if profile else "",
                        profile.formant_pitch_factor if profile else 1.0,
                        warmth,
                        24000,
                    )

                job.progress = 90
                await db.commit()

                final_mp3 = tmp_path / "output.mp3"
                await asyncio.to_thread(convert_wav_to_mp3, final_wav, final_mp3)

                wav_key = f"audio/{job.user_id}/{job.id}.wav"
                mp3_key = f"audio/{job.user_id}/{job.id}.mp3"
                storage_service.save_file(wav_key, final_wav, "audio/wav")
                storage_service.save_file(mp3_key, final_mp3, "audio/mpeg")

                job.audio_wav_key = wav_key
                job.audio_mp3_key = mp3_key
                job.duration_seconds = duration_sec
                job.status = "completed"
                job.progress = 100
                job.completed_at = datetime.now(timezone.utc)

                # Update user character usage
                u_res = await db.execute(select(User).where(User.id == job.user_id))
                user = u_res.scalar_one_or_none()
                if user:
                    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
                    if user.last_usage_date != today_str:
                        user.chars_used_today = 0
                        user.last_usage_date = today_str
                    user.chars_used_today += job.char_count
                    user.total_chars_generated += job.char_count

                await db.commit()

        except Exception as exc:
            job.status = "failed"
            job.error_message = str(exc)[:1000]
            await db.commit()
