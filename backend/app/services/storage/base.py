import os
from pathlib import Path
from typing import Optional
import boto3
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import get_settings


class StorageService:
    def __init__(self):
        self.settings = get_settings()
        self.backend = self.settings.STORAGE_BACKEND.lower()
        self.local_root = Path(self.settings.LOCAL_STORAGE_DIR)
        self.local_root.mkdir(parents=True, exist_ok=True)

        self._s3 = None
        if self.backend == "s3":
            self._s3 = boto3.client(
                "s3",
                region_name=self.settings.S3_REGION,
                endpoint_url=self.settings.S3_ENDPOINT_URL or None,
                aws_access_key_id=self.settings.S3_ACCESS_KEY or None,
                aws_secret_access_key=self.settings.S3_SECRET_KEY or None,
            )

    def local_path(self, key: str) -> Path:
        safe_key = key.lstrip("/").replace("..", "")
        path = self.local_root / safe_key
        path.parent.mkdir(parents=True, exist_ok=True)
        return path

    def save_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        if self.backend == "s3" and self._s3:
            self._s3.put_object(
                Bucket=self.settings.S3_BUCKET,
                Key=key,
                Body=data,
                ContentType=content_type,
            )
            return key
        path = self.local_path(key)
        path.write_bytes(data)
        return key

    def save_file(self, key: str, src_path: Path, content_type: str = "application/octet-stream") -> str:
        if self.backend == "s3" and self._s3:
            self._s3.upload_file(
                str(src_path),
                self.settings.S3_BUCKET,
                key,
                ExtraArgs={"ContentType": content_type},
            )
            return key
        dest = self.local_path(key)
        if src_path.resolve() != dest.resolve():
            dest.write_bytes(src_path.read_bytes())
        return key

    def read_bytes(self, key: str) -> Optional[bytes]:
        if self.backend == "s3" and self._s3:
            try:
                resp = self._s3.get_object(Bucket=self.settings.S3_BUCKET, Key=key)
                return resp["Body"].read()
            except (BotoCoreError, ClientError):
                return None
        path = self.local_path(key)
        if not path.exists():
            return None
        return path.read_bytes()

    def exists(self, key: str) -> bool:
        if self.backend == "s3" and self._s3:
            try:
                self._s3.head_object(Bucket=self.settings.S3_BUCKET, Key=key)
                return True
            except (BotoCoreError, ClientError):
                return False
        return self.local_path(key).exists()

    def delete(self, key: str) -> None:
        if self.backend == "s3" and self._s3:
            try:
                self._s3.delete_object(Bucket=self.settings.S3_BUCKET, Key=key)
            except (BotoCoreError, ClientError):
                pass
            return
        path = self.local_path(key)
        if path.exists():
            path.unlink()

    def get_total_storage_bytes(self) -> int:
        if self.backend == "s3":
            return 0
        total = 0
        for root, _, files in os.walk(self.local_root):
            for f in files:
                if f.endswith((".onnx", ".bin")):
                    continue
                fp = Path(root) / f
                if fp.exists():
                    total += fp.stat().st_size
        return total


storage_service = StorageService()
