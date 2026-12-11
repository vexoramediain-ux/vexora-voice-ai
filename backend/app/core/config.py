from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "VEXORA VOICE AI"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # Security
    SECRET_KEY: str = "vexora-dev-secret-change-in-production-32chars-min"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Google OAuth (optional; when configured enables real Google Sign-In)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:3000/auth/google/callback"

    # Database (SQLite by default for local, PostgreSQL URL for production)
    DATABASE_URL: str = f"sqlite+aiosqlite:///{(BASE_DIR / 'vexora.db').as_posix()}"

    # Background jobs (in-process async worker by default; Redis/Celery when REDIS_URL is set)
    REDIS_URL: str = ""
    MAX_CONCURRENT_JOBS: int = 2
    MAX_CHARS_PER_CHUNK: int = 450

    # Storage (local by default; 's3' for S3-compatible object storage)
    STORAGE_BACKEND: str = "local"
    LOCAL_STORAGE_DIR: str = str(BASE_DIR / "storage")
    S3_BUCKET: str = ""
    S3_REGION: str = "us-east-1"
    S3_ENDPOINT_URL: str = ""
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""

    # TTS Model Paths
    KOKORO_MODEL_PATH: str = str(BASE_DIR / "storage" / "models" / "kokoro-v1.0.onnx")
    KOKORO_VOICES_PATH: str = str(BASE_DIR / "storage" / "models" / "voices-v1.0.bin")

    # Quotas & Limits (transparent self-hosted defaults)
    SELF_HOSTED_UNLIMITED: bool = True
    DEFAULT_MAX_CHARS_PER_REQUEST: int = 25000
    DEFAULT_DAILY_CHAR_LIMIT: int = 0  # 0 = unlimited in self-hosted mode
    MAX_CLONE_FILE_MB: int = 25

    # CORS (comma-separated origins or '*' for any deployed frontend)
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    CORS_ALLOW_ALL: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
