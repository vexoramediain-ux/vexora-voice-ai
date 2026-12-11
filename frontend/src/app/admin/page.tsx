"use client";

import React, { useEffect, useState } from "react";
import { Activity, Cpu, HardDrive, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { api, GenerationJob, User, Voice } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [ov, us, jb, vs] = await Promise.all([
        api.adminOverview(),
        api.adminUsers(),
        api.adminJobs("all"),
        api.adminVoices(),
      ]);
      setOverview(ov);
      setUsers(us);
      setJobs(jb);
      setVoices(vs);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load admin data.");
    }
  };

  useEffect(() => {
    if (user?.is_admin) loadAll();
  }, [user]);

  if (!user?.is_admin) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-red-400" />
        <h2 className="mt-3 text-lg font-bold text-white">Administrator Access Required</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Sign in with an administrator account to monitor infrastructure, users, models, and jobs.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Admin Control Center</h1>
          <p className="text-sm text-zinc-400">
            Monitor CPU/GPU, storage, models, user quotas, and generation jobs.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 hover:border-zinc-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Telemetry
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {overview && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Users className="h-4 w-4 text-violet-400" /> Registered Users
              </div>
              <div className="mt-2 text-2xl font-bold text-white">{overview.stats.total_users}</div>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Activity className="h-4 w-4 text-emerald-400" /> Generations (Done / Failed)
              </div>
              <div className="mt-2 text-2xl font-bold text-white">
                {overview.stats.completed_jobs} /{" "}
                <span className="text-red-400">{overview.stats.failed_jobs}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Cpu className="h-4 w-4 text-sky-400" /> CPU & RAM
              </div>
              <div className="mt-2 text-xl font-bold text-white">
                {overview.infrastructure.cpu_percent}% CPU · {overview.infrastructure.ram_percent}% RAM
              </div>
              <div className="text-[11px] text-zinc-500">{overview.infrastructure.inference_mode}</div>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <HardDrive className="h-4 w-4 text-amber-400" /> Audio Storage
              </div>
              <div className="mt-2 text-2xl font-bold text-white">
                {overview.stats.audio_storage_mb} MB
              </div>
              <div className="text-[11px] text-zinc-500">
                {overview.infrastructure.disk_free_gb} GB free on disk
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <h2 className="text-sm font-semibold text-white mb-3">TTS Engine Providers</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {overview.models.map((m: any) => (
                <div key={m.provider_id} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{m.display_name}</span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                      {m.is_local ? "Local" : "Online"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">License: {m.license}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Users & Quotas */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 overflow-x-auto">
        <h2 className="text-sm font-semibold text-white mb-3">Users & Quotas</h2>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400">
            <tr>
              <th className="py-2 pr-4">User</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">Total Chars</th>
              <th className="py-2 pr-4">Daily Limit (0=Unlimited)</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-2.5 pr-4">
                  <div className="font-medium text-white">{u.name}</div>
                  <div className="text-zinc-500">{u.email}</div>
                </td>
                <td className="py-2.5 pr-4">{u.is_admin ? "Admin" : "Creator"}</td>
                <td className="py-2.5 pr-4 font-mono">{u.total_chars_generated.toLocaleString()}</td>
                <td className="py-2.5 pr-4">
                  <input
                    type="number"
                    min={0}
                    defaultValue={u.daily_char_limit}
                    onBlur={async (e) => {
                      const val = Math.max(0, Number(e.target.value));
                      if (val !== u.daily_char_limit) {
                        await api.adminUpdateUser(u.id, { daily_char_limit: val });
                        loadAll();
                      }
                    }}
                    className="w-28 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
                  />
                </td>
                <td className="py-2.5">
                  <button
                    onClick={async () => {
                      await api.adminUpdateUser(u.id, { is_active: !u.is_active });
                      loadAll();
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      u.is_active ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"
                    }`}
                  >
                    {u.is_active ? "Active" : "Disabled"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recent & Failed Jobs */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
        <h2 className="text-sm font-semibold text-white mb-3">Recent & Failed Jobs</h2>
        <div className="space-y-2">
          {jobs.slice(0, 15).map((j) => (
            <div
              key={j.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs"
            >
              <div className="min-w-0 flex-1">
                <span
                  className={`mr-2 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    j.status === "completed"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : j.status === "failed"
                      ? "bg-red-500/15 text-red-300"
                      : "bg-violet-500/15 text-violet-300"
                  }`}
                >
                  {j.status}
                </span>
                <span className="text-zinc-300 truncate">{j.text.slice(0, 90)}</span>
                {j.error_message && <p className="mt-1 text-red-400">{j.error_message}</p>}
              </div>
              {j.status === "failed" && (
                <button
                  onClick={async () => {
                    await api.adminRetryJob(j.id);
                    loadAll();
                  }}
                  className="rounded-lg bg-amber-500/20 px-3 py-1 text-amber-300 hover:bg-amber-500/30"
                >
                  Retry Job
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Voice Library Management */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
        <h2 className="text-sm font-semibold text-white mb-3">Manage Voice Library ({voices.length})</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {voices.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-white">{v.name}</div>
                <div className="text-zinc-500">
                  {v.language} · {v.provider}
                </div>
              </div>
              <button
                onClick={async () => {
                  await api.adminToggleVoice(v.id, !v.is_active);
                  loadAll();
                }}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                  v.is_active ? "bg-emerald-500/15 text-emerald-300" : "bg-zinc-800 text-zinc-400"
                }`}
              >
                {v.is_active ? "Enabled" : "Hidden"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
