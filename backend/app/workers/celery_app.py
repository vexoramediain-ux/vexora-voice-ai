import asyncio
from celery import Celery
from app.core.config import get_settings

settings = get_settings()

celery_app = Celery(
    "vexora_worker",
    broker=settings.REDIS_URL or "redis://localhost:6379/0",
    backend=settings.REDIS_URL or "redis://localhost:6379/0",
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)


@celery_app.task(name="vexora.process_generation_job", bind=True, max_retries=2)
def celery_process_generation_job(self, job_id: str):
    from app.workers.job_manager import process_generation_job

    asyncio.run(process_generation_job(job_id))
