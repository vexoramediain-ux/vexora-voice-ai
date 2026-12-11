# VEXORA VOICE AI — 24/7 Cloud & Mobile Deployment Guide

To use VEXORA VOICE AI on **any phone anywhere in the world** even when **your PC is turned off**, deploy the code to cloud hosting (Vercel + Render / Railway / VPS).

---

## Option 1: 24/7 Cloud Hosting (Recommended — Works When PC Is Off)

### Step 1: Push Project to GitHub
```bash
cd vexora-voice-ai
git init
git add .
git commit -m "Initial VEXORA VOICE AI"
# Create a GitHub repo and push:
git remote add origin https://github.com/<your-username>/vexora-voice-ai.git
git push -u origin main
```

### Step 2: Deploy Backend on Render / Railway (Docker)
1. Go to [Render](https://render.com) → **New +** → **Blueprint** (or **Web Service**).
2. Connect your GitHub repository (`render.yaml` is already included!).
   - Recommended RAM: **2 GB+ RAM** (e.g. Render Standard or Railway/VPS) if you want local **Kokoro-82M** & **Mithi v1 Edge** models running in CPU RAM.
   - On 512 MB free-tier containers, **Edge Neural** voices work with ~40 MB RAM.
3. Copy your deployed backend URL, e.g. `https://vexora-voice-ai-backend.onrender.com`.

### Step 3: Deploy Frontend on Vercel (Free, Global Mobile CDN)
1. Go to [Vercel](https://vercel.com) → **Add New Project** → import your GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL` = `https://vexora-voice-ai-backend.onrender.com`
4. Click **Deploy**.
5. Open the Vercel URL (e.g. `https://vexora-voice-ai.vercel.app`) on any Android or iPhone!
   - Tap **Add to Home Screen** on your phone to install it like a native app (PWA `manifest.json` included).

---

## Option 2: Self-Hosted VPS (Docker Compose + PostgreSQL + Redis)
```bash
docker compose up --build -d
```

## Option 3: Local Windows Development
- Backend: `cd backend && .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000`
- Frontend: `cd frontend && npm run start -- -p 3000`
