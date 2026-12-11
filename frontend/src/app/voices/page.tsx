"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Play, Search, Square, CheckCircle2 } from "lucide-react";
import { api, Voice } from "@/lib/api";

export default function VoiceLibraryPage() {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [search, setSearch] = useState("");
  const [language, setLanguage] = useState("All");
  const [gender, setGender] = useState("All");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    api.listVoices().then(setVoices);
  }, []);

  const languages = useMemo(
    () => ["All", ...Array.from(new Set(voices.map((v) => v.language)))],
    [voices]
  );

  const filtered = useMemo(() => {
    return voices.filter((v) => {
      if (language !== "All" && v.language !== language) return false;
      if (gender !== "All" && v.gender !== gender) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          v.name.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.accent.toLowerCase().includes(q) ||
          v.language.toLowerCase().includes(q) ||
          v.styles.some((s) => s.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [voices, language, gender, search]);

  const togglePreview = (voiceId: string) => {
    if (playingId === voiceId && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(api.previewVoiceUrl(voiceId));
    audioRef.current = audio;
    setPlayingId(voiceId);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Voice Library</h1>
        <p className="text-sm text-zinc-400">
          Explore {voices.length} licensed open-source and neural voices across 13+ languages.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, accent, style (e.g. Indian, BBC, Suspense)..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
        >
          {languages.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <select
          value={gender}
          onChange={(e) => setGender(e.target.value)}
          className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
        >
          <option value="All">All Genders</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((v) => (
          <div
            key={v.id}
            className="flex flex-col justify-between rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5 transition hover:border-zinc-700"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-white">{v.name}</h3>
                  <p className="text-xs text-zinc-400">
                    {v.language} · {v.accent} · {v.gender}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                    v.provider === "kokoro"
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      : "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                  }`}
                >
                  {v.provider === "kokoro" ? "Local ONNX" : "Cloud Neural"}
                </span>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-zinc-300">{v.description}</p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {v.styles.map((s) => (
                  <span
                    key={s}
                    className="rounded-lg bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-400 border border-zinc-800"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 border-t border-zinc-800/80 pt-3">
              <button
                onClick={() => togglePreview(v.id)}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-violet-500"
              >
                {playingId === v.id ? (
                  <>
                    <Square className="h-3.5 w-3.5 text-violet-400" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Preview
                  </>
                )}
              </button>

              <Link
                href={`/?voiceId=${v.id}`}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Select Voice
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
