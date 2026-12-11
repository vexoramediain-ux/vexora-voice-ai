"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { History, RefreshCw, Trash2 } from "lucide-react";
import { api, GenerationJob } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";
import WaveformPlayer from "@/components/WaveformPlayer";

export default function HistoryPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    if (!user) return;
    setLoading(true);
    api
      .listGenerations(100)
      .then(setJobs)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [user]);

  const handleRetry = async (id: string) => {
    await api.retryGeneration(id);
    load();
  };

  const handleDelete = async (id: string) => {
    await api.deleteGeneration(id);
    setJobs((prev) => prev.filter((j) => j.id !== id));
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 text-center">
        <History className="mx-auto h-10 w-10 text-violet-400" />
        <h2 className="mt-3 text-lg font-bold text-white">Sign in to View Generation History</h2>
        <Link
          href="/auth/login"
          className="mt-4 inline-block rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Generation History</h1>
          <p className="text-sm text-zinc-400">Listen, download MP3/WAV, or retry previous voiceovers.</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 hover:border-zinc-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-zinc-400">Loading history...</p>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm text-zinc-500">
          No voiceovers generated yet. Head to Speech Studio to create your first one.
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <div key={job.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        job.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : job.status === "failed"
                          ? "bg-red-500/15 text-red-300"
                          : "bg-violet-500/15 text-violet-300"
                      }`}
                    >
                      {job.status}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {job.language} · {job.char_count} chars · {job.provider}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-zinc-200 line-clamp-2">{job.text}</p>
                  {job.error_message && (
                    <p className="mt-1 text-xs text-red-400">Error: {job.error_message}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {job.status === "failed" && (
                    <button
                      onClick={() => handleRetry(job.id)}
                      className="flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(job.id)}
                    className="rounded-xl border border-zinc-800 p-2 text-zinc-400 hover:border-red-500/40 hover:text-red-400"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {job.status === "completed" && (
                <WaveformPlayer
                  jobId={job.id}
                  title={`${job.language} Voiceover`}
                  subtitle={`Duration: ${job.duration_seconds}s · Chunks: ${job.total_chunks}`}
                  durationHint={job.duration_seconds}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
