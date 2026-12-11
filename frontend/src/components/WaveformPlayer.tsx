"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { api } from "@/lib/api";

interface WaveformPlayerProps {
  jobId: string;
  title?: string;
  subtitle?: string;
  durationHint?: number;
  onRegenerate?: () => void;
}

export default function WaveformPlayer({
  jobId,
  title = "Generated Audio",
  subtitle,
  durationHint = 0,
  onRegenerate,
}: WaveformPlayerProps) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHint);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [downloading, setDownloading] = useState<"mp3" | "wav" | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function loadAudio() {
      try {
        objectUrl = await api.fetchAudioBlobUrl(jobId, "wav");
        if (!active) return;
        setAudioUrl(objectUrl);

        // Decode audio to compute real waveform peaks
        const resp = await fetch(objectUrl);
        const buf = await resp.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(buf);
        const raw = decoded.getChannelData(0);
        const bars = 90;
        const step = Math.max(1, Math.floor(raw.length / bars));
        const computed: number[] = [];
        for (let i = 0; i < bars; i++) {
          let max = 0;
          const start = i * step;
          for (let j = 0; j < step && start + j < raw.length; j++) {
            const v = Math.abs(raw[start + j]);
            if (v > max) max = v;
          }
          computed.push(Math.max(0.08, max));
        }
        if (active) {
          setPeaks(computed);
          setDuration(decoded.duration || durationHint);
        }
        ctx.close();
      } catch {
        // Fallback deterministic bars if decode fails
        if (active) {
          setPeaks(Array.from({ length: 90 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.45))));
        }
      }
    }

    loadAudio();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [jobId, durationHint]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const progress = duration > 0 ? currentTime / duration : 0;
    const barCount = peaks.length;
    const gap = 2;
    const barW = Math.max(2, (width - gap * (barCount - 1)) / barCount);

    peaks.forEach((p, idx) => {
      const x = idx * (barW + gap);
      const barH = Math.max(4, p * (height - 8));
      const y = (height - barH) / 2;
      const ratio = idx / barCount;
      ctx.fillStyle = ratio <= progress ? "#8b5cf6" : "#27272a";
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 2);
      ctx.fill();
    });
  }, [peaks, currentTime, duration]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play();
      setPlaying(true);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = audioRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas || !duration) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const handleDownload = async (format: "mp3" | "wav") => {
    setDownloading(format);
    try {
      const url = await api.fetchAudioBlobUrl(jobId, format);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vexora-${jobId.slice(0, 8)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(null);
    }
  };

  const fmt = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/70 p-4 backdrop-blur-md">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
          onLoadedMetadata={() => {
            if (audioRef.current?.duration) setDuration(audioRef.current.duration);
          }}
          onEnded={() => setPlaying(false)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={togglePlay}
            disabled={!audioUrl}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white shadow-lg shadow-violet-600/30 transition hover:bg-violet-500 disabled:opacity-40"
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-violet-400 shrink-0" />
              <p className="truncate text-sm font-semibold text-zinc-100">{title}</p>
            </div>
            {subtitle && <p className="truncate text-xs text-zinc-400">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={playbackRate}
            onChange={(e) => {
              const r = Number(e.target.value);
              setPlaybackRate(r);
              if (audioRef.current) audioRef.current.playbackRate = r;
            }}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-300"
            aria-label="Playback speed"
          >
            <option value={0.75}>0.75x</option>
            <option value={1}>1.0x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
          </select>

          {onRegenerate && (
            <button
              onClick={onRegenerate}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Regenerate
            </button>
          )}

          <button
            onClick={() => handleDownload("mp3")}
            disabled={downloading !== null}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-violet-400" />
            {downloading === "mp3" ? "..." : "MP3"}
          </button>

          <button
            onClick={() => handleDownload("wav")}
            disabled={downloading !== null}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            {downloading === "wav" ? "..." : "WAV"}
          </button>
        </div>
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          onClick={handleSeek}
          className="h-14 w-full cursor-pointer rounded-xl bg-zinc-950/80 px-2"
        />
        <div className="mt-1.5 flex justify-between text-[11px] font-mono text-zinc-400">
          <span>{fmt(currentTime)}</span>
          <span>{fmt(duration)}</span>
        </div>
      </div>
    </div>
  );
}
