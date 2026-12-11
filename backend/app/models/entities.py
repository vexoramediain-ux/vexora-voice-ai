import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.session import Base


def utcnow():
    return datetime.now(timezone.utc)


def new_uuid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(120), nullable=False)
    hashed_password = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    is_admin = Column(Boolean, default=False, nullable=False)
    auth_provider = Column(String(32), default="local", nullable=False)
    google_id = Column(String(255), unique=True, nullable=True)
    daily_char_limit = Column(Integer, default=0, nullable=False)  # 0 = unlimited in self-hosted
    chars_used_today = Column(Integer, default=0, nullable=False)
    total_chars_generated = Column(Integer, default=0, nullable=False)
    last_usage_date = Column(String(16), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    generations = relationship("GenerationJob", back_populates="user", cascade="all, delete-orphan")
    cloned_voices = relationship("ClonedVoice", back_populates="user", cascade="all, delete-orphan")


class Voice(Base):
    __tablename__ = "voices"

    id = Column(String(64), primary_key=True)
    name = Column(String(120), nullable=False)
    provider = Column(String(32), nullable=False, index=True)  # kokoro, edge, piper
    provider_voice_id = Column(String(128), nullable=False)
    language = Column(String(64), nullable=False, index=True)
    language_code = Column(String(16), nullable=False, index=True)
    gender = Column(String(24), nullable=False, index=True)  # Male, Female
    accent = Column(String(64), nullable=False)
    description = Column(Text, nullable=False)
    styles = Column(JSON, default=list, nullable=False)
    supported_controls = Column(JSON, default=dict, nullable=False)
    license_info = Column(String(128), default="Open Source", nullable=False)
    sample_text = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ClonedVoice(Base):
    __tablename__ = "cloned_voices"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    language = Column(String(64), default="English", nullable=False)
    gender = Column(String(24), default="Male", nullable=False)
    description = Column(Text, default="", nullable=False)
    sample_storage_key = Column(String(255), nullable=False)
    profile_json = Column(JSON, default=dict, nullable=False)
    quality_metrics = Column(JSON, default=dict, nullable=False)
    consent_confirmed = Column(Boolean, default=False, nullable=False)
    consent_timestamp = Column(DateTime(timezone=True), nullable=True)
    consent_attestation = Column(Text, nullable=False)
    status = Column(String(32), default="ready", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="cloned_voices")


class DocumentaryPreset(Base):
    __tablename__ = "documentary_presets"

    id = Column(String(64), primary_key=True)
    name = Column(String(120), nullable=False)
    category = Column(String(64), nullable=False)
    description = Column(Text, nullable=False)
    recommended_voice_id = Column(String(64), nullable=False)
    default_language = Column(String(64), nullable=False)
    speed = Column(Float, default=1.0, nullable=False)
    pitch = Column(Integer, default=0, nullable=False)
    style = Column(String(64), default="Narration", nullable=False)
    pause_ms = Column(Integer, default=350, nullable=False)
    sample_text = Column(Text, nullable=False)
    badge = Column(String(48), default="Documentary", nullable=False)


class GenerationJob(Base):
    __tablename__ = "generation_jobs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    voice_id = Column(String(64), nullable=True)
    cloned_voice_id = Column(String(36), ForeignKey("cloned_voices.id", ondelete="SET NULL"), nullable=True)
    preset_id = Column(String(64), nullable=True)
    provider = Column(String(32), nullable=False)
    text = Column(Text, nullable=False)
    language = Column(String(64), nullable=False)
    status = Column(String(24), default="queued", nullable=False, index=True)  # queued, processing, completed, failed
    progress = Column(Integer, default=0, nullable=False)
    total_chunks = Column(Integer, default=1, nullable=False)
    completed_chunks = Column(Integer, default=0, nullable=False)
    char_count = Column(Integer, default=0, nullable=False)
    settings_json = Column(JSON, default=dict, nullable=False)
    audio_wav_key = Column(String(255), nullable=True)
    audio_mp3_key = Column(String(255), nullable=True)
    duration_seconds = Column(Float, default=0.0, nullable=False)
    error_message = Column(Text, nullable=True)
    retry_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="generations")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key = Column(String(128), primary_key=True)
    value = Column(JSON, nullable=False)
    description = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token = Column(String(128), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
