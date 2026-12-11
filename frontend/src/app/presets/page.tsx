"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clapperboard, Gauge, Timer } from "lucide-react";
import { api, DocumentaryPreset } from "@/lib/api";

export default function DocumentaryPresetsPage() {
  const [presets, setPresets] = useState<DocumentaryPreset[]>([]);

  useEffect(() => {
    api.listPresets().then(setPresets);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Clapperboard className="h-6 w-6 text-violet-400" />
          YouTube Documentary Voice Presets
        </h1>
        <p className="text-sm text-zinc-400">
          Curated voice, pacing, and pause profiles tuned for documentary and storytelling creators.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {presets.map((p) => (
          <div
            key={p.id}
            className="flex flex-col justify-between rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-violet-400">
                  {p.category}
                </span>
                <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-[10px] text-zinc-300">
                  {p.badge}
                </span>
              </div>

              <h3 className="mt-2 text-lg font-bold text-white">{p.name}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{p.description}</p>

              <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs italic text-zinc-300">
                &ldquo;{p.sample_text}&rdquo;
              </div>

              <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1">
                  <Gauge className="h-3.5 w-3.5 text-violet-400" />
                  Speed: {p.speed}x
                </span>
                <span>Pitch: {p.pitch > 0 ? `+${p.pitch}` : p.pitch} Hz</span>
                <span className="flex items-center gap-1">
                  <Timer className="h-3.5 w-3.5 text-emerald-400" />
                  Pause: {p.pause_ms}ms
                </span>
              </div>
            </div>

            <Link
              href={`/?presetId=${p.id}`}
              className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-violet-500"
            >
              Load Preset in Studio
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
