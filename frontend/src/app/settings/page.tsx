"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Cpu, HardDrive, Shield, User as UserIcon } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [limits, setLimits] = useState<any>(null);

  useEffect(() => {
    api.limits().then(setLimits).catch(() => {});
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Profile & Infrastructure Limits</h1>
        <p className="text-sm text-zinc-400">
          Account details, usage statistics, and transparent server capacity information.
        </p>
      </div>

      {user ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-600/20 text-violet-300">
                <UserIcon className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">{user.name}</h2>
                <p className="text-xs text-zinc-400">
                  {user.email} · {user.is_admin ? "Administrator" : "Creator Account"}
                </p>
              </div>
            </div>
            <button
              onClick={logout}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Sign Out
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-zinc-800 pt-4">
            <div className="rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <div className="text-[11px] text-zinc-400">Daily Quota</div>
              <div className="mt-1 text-lg font-bold text-emerald-400">
                {user.daily_char_limit === 0 ? "Unlimited (Self-Hosted)" : `${user.daily_char_limit.toLocaleString()} chars`}
              </div>
            </div>
            <div className="rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <div className="text-[11px] text-zinc-400">Used Today</div>
              <div className="mt-1 text-lg font-bold text-white">
                {user.chars_used_today.toLocaleString()} chars
              </div>
            </div>
            <div className="rounded-xl bg-zinc-950 p-3 border border-zinc-800">
              <div className="text-[11px] text-zinc-400">Lifetime Generated</div>
              <div className="mt-1 text-lg font-bold text-violet-400">
                {user.total_chars_generated.toLocaleString()} chars
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
          <p className="text-sm text-zinc-300">You are currently browsing as a guest.</p>
          <Link
            href="/auth/login"
            className="mt-3 inline-block rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Sign In / Create Account
          </Link>
        </div>
      )}

      {limits && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            Transparent Usage & Infrastructure Limits
          </h2>
          <p className="text-xs leading-relaxed text-zinc-400">{limits.infrastructure_note}</p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-zinc-500">Max Chars / Job</div>
              <div className="mt-1 font-bold text-white">
                {limits.max_chars_per_request.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-zinc-500">Concurrent Jobs</div>
              <div className="mt-1 font-bold text-white">{limits.max_concurrent_jobs}</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-zinc-500 flex items-center gap-1">
                <Cpu className="h-3.5 w-3.5" /> Host CPU
              </div>
              <div className="mt-1 font-bold text-white">{limits.host_specs.cpu_cores} Logical Cores</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-zinc-500 flex items-center gap-1">
                <HardDrive className="h-3.5 w-3.5" /> Host RAM / GPU
              </div>
              <div className="mt-1 font-bold text-white">
                {limits.host_specs.ram_total_gb} GB · {limits.host_specs.gpu_available ? "GPU" : "CPU"}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
