from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class UserRegister(BaseModel):
    email: EmailStr
    name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class GoogleAuthRequest(BaseModel):
    id_token: Optional[str] = None
    code: Optional[str] = None


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str = Field(min_length=6, max_length=128)


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    is_active: bool
    is_admin: bool
    auth_provider: str
    daily_char_limit: int
    chars_used_today: int
    total_chars_generated: int
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Voices & Presets ---
class VoiceOut(BaseModel):
    id: str
    name: str
    provider: str
    provider_voice_id: str
    language: str
    language_code: str
    gender: str
    accent: str
    description: str
    styles: List[str]
    supported_controls: Dict[str, Any]
    license_info: str
    sample_text: Optional[str] = None
    is_active: bool

    class Config:
        from_attributes = True


class DocumentaryPresetOut(BaseModel):
    id: str
    name: str
    category: str
    description: str
    recommended_voice_id: str
    default_language: str
    speed: float
    pitch: int
    style: str
    pause_ms: int
    sample_text: str
    badge: str

    class Config:
        from_attributes = True


# --- Generations ---
class GenerationCreate(BaseModel):
    text: str = Field(min_length=1, max_length=50000)
    voice_id: Optional[str] = None
    cloned_voice_id: Optional[str] = None
    preset_id: Optional[str] = None
    language: str = "English"
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    pitch: int = Field(default=0, ge=-20, le=20)
    pause_ms: int = Field(default=250, ge=0, le=2000)
    intensity: float = Field(default=0.7, ge=0.3, le=1.0)
    stability: float = Field(default=0.55, ge=0.0, le=1.0)
    warmth: float = Field(default=0.65, ge=0.0, le=1.0)
    emotion: str = Field(default="auto", max_length=40)
    loudness_normalize: bool = True
    pronunciation_dict: Optional[Dict[str, str]] = None


class GenerationJobOut(BaseModel):
    id: str
    user_id: str
    voice_id: Optional[str] = None
    cloned_voice_id: Optional[str] = None
    preset_id: Optional[str] = None
    provider: str
    text: str
    language: str
    status: str
    progress: int
    total_chunks: int
    completed_chunks: int
    char_count: int
    settings_json: Dict[str, Any]
    duration_seconds: float
    error_message: Optional[str] = None
    retry_count: int
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Voice Cloning ---
class ClonedVoiceOut(BaseModel):
    id: str
    user_id: str
    name: str
    language: str
    gender: str
    description: str
    profile_json: Dict[str, Any]
    quality_metrics: Dict[str, Any]
    consent_confirmed: bool
    consent_timestamp: Optional[datetime] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


# --- Admin ---
class AdminUserUpdate(BaseModel):
    is_active: Optional[bool] = None
    is_admin: Optional[bool] = None
    daily_char_limit: Optional[int] = Field(default=None, ge=0)


class AdminVoiceToggle(BaseModel):
    is_active: bool


class SystemSettingUpdate(BaseModel):
    value: Dict[str, Any]
