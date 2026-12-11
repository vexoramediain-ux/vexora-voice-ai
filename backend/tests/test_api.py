import io
import math
import struct
import time
import wave
import pytest
from fastapi.testclient import TestClient

from app.main import app


def make_test_wav(duration_sec: float = 4.5, freq: float = 135.0, sr: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        num_samples = int(duration_sec * sr)
        frames = bytearray()
        for i in range(num_samples):
            val = int(12000 * math.sin(2 * math.pi * freq * (i / sr)))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_limits(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"
    assert data["app"] == "VEXORA VOICE AI"
    assert len(data["providers"]) >= 2

    lim = client.get("/api/limits")
    assert lim.status_code == 200
    assert "self_hosted_unlimited" in lim.json()


def test_auth_register_login_and_reset(client: TestClient):
    email = f"test_{int(time.time())}@vexora.ai"
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "name": "Test Creator", "password": "Password123!"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert reg.json()["user"]["email"] == email

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["name"] == "Test Creator"

    reset_req = client.post("/api/auth/password-reset/request", json={"email": email})
    assert reset_req.status_code == 200
    dev_token = reset_req.json().get("dev_reset_token")
    assert dev_token

    reset_confirm = client.post(
        "/api/auth/password-reset/confirm",
        json={"token": dev_token, "new_password": "NewPassword123!"},
    )
    assert reset_confirm.status_code == 200

    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "NewPassword123!"},
    )
    assert login.status_code == 200


def test_voices_and_documentary_presets(client: TestClient):
    v = client.get("/api/voices")
    assert v.status_code == 200
    voices = v.json()
    assert len(voices) >= 20
    langs = {x["language"] for x in voices}
    assert "English" in langs
    assert "Hindi" in langs
    assert "Punjabi" in langs

    p = client.get("/api/voices/presets")
    assert p.status_code == 200
    presets = p.json()
    assert len(presets) == 8


def test_tts_generation_english_hindi_and_long_text(client: TestClient):
    login = client.post(
        "/api/auth/login",
        json={"email": "creator@vexora.ai", "password": "VexoraUser2026!"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # 1. English TTS (Edge or Kokoro) - test Edge first for fast deterministic test, and Kokoro if model downloaded
    long_en = " ".join(
        [
            "In the heart of the ancient valley, engineers uncovered a forgotten acoustic chamber."
            for _ in range(8)
        ]
    )
    gen_en = client.post(
        "/api/generations",
        headers=headers,
        json={
            "text": long_en,
            "voice_id": "edge-en-in-prabhat",
            "language": "English",
            "speed": 0.95,
            "pitch": -4,
            "pause_ms": 200,
        },
    )
    assert gen_en.status_code == 201
    job_id = gen_en.json()["id"]

    # Poll until completed
    for _ in range(60):
        status_resp = client.get(f"/api/generations/{job_id}", headers=headers)
        assert status_resp.status_code == 200
        job = status_resp.json()
        if job["status"] in ("completed", "failed"):
            break
        time.sleep(0.5)

    assert job["status"] == "completed", f"Job failed: {job.get('error_message')}"
    assert job["total_chunks"] >= 2
    assert job["duration_seconds"] > 1.0

    # Download MP3 & WAV
    mp3 = client.get(f"/api/generations/{job_id}/audio?format=mp3&download=true", headers=headers)
    assert mp3.status_code == 200
    assert len(mp3.content) > 1000

    wav = client.get(f"/api/generations/{job_id}/audio?format=wav", headers=headers)
    assert wav.status_code == 200
    assert wav.content[:4] == b"RIFF"

    # 2. Hindi TTS
    gen_hi = client.post(
        "/api/generations",
        headers=headers,
        json={
            "text": "नमस्ते, वेक्सोरा वॉयस एआई में आपका स्वागत है। यह एक परीक्षण आवाज़ है।",
            "voice_id": "edge-hi-in-madhur",
            "language": "Hindi",
            "speed": 0.95,
            "pitch": -2,
            "pause_ms": 250,
        },
    )
    assert gen_hi.status_code == 201
    hi_id = gen_hi.json()["id"]
    for _ in range(40):
        hi_job = client.get(f"/api/generations/{hi_id}", headers=headers).json()
        if hi_job["status"] in ("completed", "failed"):
            break
        time.sleep(0.5)
    assert hi_job["status"] == "completed", f"Hindi job failed: {hi_job.get('error_message')}"


def test_voice_cloning_consent_and_profile(client: TestClient):
    login = client.post(
        "/api/auth/login",
        json={"email": "creator@vexora.ai", "password": "VexoraUser2026!"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    wav_bytes = make_test_wav(duration_sec=5.0, freq=130.0)

    # Reject without consent
    bad = client.post(
        "/api/cloning",
        headers=headers,
        data={"name": "Unauthorized Voice", "consent_confirmed": "false"},
        files={"sample_file": ("sample.wav", wav_bytes, "audio/wav")},
    )
    assert bad.status_code == 400

    # Accept with consent and valid audio
    ok = client.post(
        "/api/cloning",
        headers=headers,
        data={
            "name": "My Authorized Studio Voice",
            "language": "English",
            "gender": "Male",
            "description": "Personal narration voice",
            "consent_confirmed": "true",
        },
        files={"sample_file": ("sample.wav", wav_bytes, "audio/wav")},
    )
    assert ok.status_code == 201
    clone_id = ok.json()["id"]
    assert ok.json()["consent_confirmed"] is True
    assert ok.json()["quality_metrics"]["passed"] is True

    # Delete cloned profile
    deleted = client.delete(f"/api/cloning/{clone_id}", headers=headers)
    assert deleted.status_code == 204


def test_admin_endpoints(client: TestClient):
    login = client.post(
        "/api/auth/login",
        json={"email": "admin@vexora.ai", "password": "VexoraAdmin2026!"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    ov = client.get("/api/admin/overview", headers=headers)
    assert ov.status_code == 200
    assert "infrastructure" in ov.json()
    assert "cpu_cores" in ov.json()["infrastructure"]
