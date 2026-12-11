# Vexora Voice Studio — Public Deployment Guide (100% Free)

## Option 1: Instant Public Link (Share on Phone & Internet in 30 Seconds)

Because the Next.js frontend proxies all `/api/*` requests to the FastAPI backend, **one single tunnel on port 3000** gives you a public HTTPS link that works on any phone or friend's browser!

### Using Cloudflare Tunnel (Free, No Account Needed)
1. Install `cloudflared` (Windows: `winget install Cloudflare.cloudflared`).
2. Make sure Vexora backend (`127.0.0.1:8000`) and frontend (`localhost:3000`) are running.
3. Run:
   ```powershell
   cloudflared tunnel --url http://localhost:3000
   ```
4. Copy the generated `https://xxxx.trycloudflare.com` URL and open it on your phone or share it with anyone!

### Using Ngrok
```powershell
ngrok http 3000
```

---

## Option 2: Permanent Free Hosting (Render + Vercel)

### Step A: Deploy Backend on Render (Free Tier)
1. Push this repository to GitHub.
2. Go to [Render Dashboard](https://dashboard.render.com) → **New +** → **Blueprint** (or **Web Service**).
3. Select your repo (`render.yaml` is automatically detected) and click **Apply**.
4. Copy your live backend URL (e.g. `https://vexora-voice-backend.onrender.com`).

### Step B: Deploy Frontend on Vercel (Free Tier)
1. Go to [Vercel](https://vercel.com) → **Add New Project** → select your repo.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `BACKEND_INTERNAL_URL` = `https://vexora-voice-backend.onrender.com`
4. Click **Deploy**. Your permanent public `https://your-app.vercel.app` link is ready!

### Alternative: Hugging Face Spaces (Docker)
1. Create a new **Docker Space** on Hugging Face Spaces.
2. Upload the repo with the root `Dockerfile` (expose port `7860` in Space settings or `PORT=8000`).
