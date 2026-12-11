"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Cpu, HardDrive, Scale, Timer } from "lucide-react";
import { api, API_BASE } from "@/lib/api";

export default function ModelComparisonPage() {
  const [data, setData] = useState<any>(null);
  const [resources, setResources] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<string>("mithi");

  useEffect(() => {
    api.compareResults().then(setData).catch(() => {});
    api.compareResources().then(setResources).catch(() => {});
  }, []);

  if (!data) {
    return <div className="p-8 text-sm text-zinc-400">Loading model benchmark results...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Scale className="h-6 w-6 text-violet-400" />
            Voice Quality & Model Comparison
          </h1>
          <p className="text-sm text-zinc-400">
            Measured on {data.hardware}
          </p>
        </div>

        {resources && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-2 text-xs text-zinc-300">
            <span className="text-zinc-400">Active Local Model in RAM:</span>{" "}
            <strong className="text-emerald-400">{resources.active_local_model || "None (Lazy)"}</strong> ·{" "}
            <span>Process RAM: {resources.process_ram_mb} MB</span>
          </div>
        )}
      </div>

      {/* Exact Test Scripts */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-violet-400 mb-2">
            Hindi Test Script
          </div>
          <p className="text-sm leading-relaxed text-zinc-200">{data.hindi_script}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-400 mb-2">
            English Test Script
          </div>
          <p className="text-sm leading-relaxed text-zinc-200">{data.english_script}</p>
        </div>
      </div>

      {/* Candidate Models Side-by-Side */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.candidates.map((c: any) => (
          <div
            key={c.id}
            onClick={() => setSelectedId(c.id)}
            className={`cursor-pointer rounded-2xl border p-5 transition space-y-4 ${
              selectedId === c.id
                ? "border-violet-500/70 bg-violet-950/15"
                : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">{c.name}</h2>
                <p className="text-xs text-zinc-400">
                  {c.type} · {c.license} · {c.sample_rate} Hz
                </p>
              </div>
              {c.recommended ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-500/30">
                  <CheckCircle2 className="h-3 w-3" /> Recommended
                </span>
              ) : (
                <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[10px] text-zinc-400">
                  {c.id === "pocket" ? "Not Recommended" : "Reference"}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-zinc-950 p-2.5 border border-zinc-800">
                <div className="text-zinc-500 flex items-center gap-1">
                  <Timer className="h-3 w-3" /> Hindi Gen
                </div>
                <div className="mt-1 font-mono font-bold text-white">
                  {c.hi_time_s}s ({c.hi_dur_s}s audio)
                </div>
              </div>
              <div className="rounded-xl bg-zinc-950 p-2.5 border border-zinc-800">
                <div className="text-zinc-500 flex items-center gap-1">
                  <Cpu className="h-3 w-3" /> English Gen
                </div>
                <div className="mt-1 font-mono font-bold text-white">
                  {c.en_time_s}s ({c.en_dur_s}s audio)
                </div>
              </div>
              <div className="rounded-xl bg-zinc-950 p-2.5 border border-zinc-800">
                <div className="text-zinc-500 flex items-center gap-1">
                  <HardDrive className="h-3 w-3" /> RAM Delta
                </div>
                <div className="mt-1 font-mono font-bold text-white">{c.ram_delta_mb} MB</div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="text-[11px] font-medium text-zinc-400 mb-1">Hindi Sample</div>
                <audio controls className="w-full h-9" src={`${API_BASE}${c.hi_audio}`} />
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-400 mb-1">English Sample</div>
                <audio controls className="w-full h-9" src={`${API_BASE}${c.en_audio}`} />
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">{c.verdict}</p>

            {c.id !== "pocket" && (
              <Link
                href={
                  c.id === "mithi"
                    ? "/?voiceId=mithi-hi-satvik"
                    : c.id === "kokoro"
                    ? "/?voiceId=kokoro-am-onyx"
                    : "/?voiceId=edge-hi-in-madhur"
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Use {c.name} in Studio
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
