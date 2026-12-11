"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { api } from "@/lib/api";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.googleStatus().then((s) => setGoogleConfigured(s.configured)).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      router.push("/");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-white">Sign in to VEXORA VOICE AI</h1>
          <p className="text-xs text-zinc-400">Access Speech Studio, Voice Cloning, and your audio history.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs text-zinc-400">Password</label>
              <Link href="/auth/forgot-password" className="text-xs text-violet-400 hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="border-t border-zinc-800 pt-4 space-y-3">
          <button
            type="button"
            disabled={!googleConfigured}
            title={
              googleConfigured
                ? "Sign in with Google"
                : "Set GOOGLE_CLIENT_ID in backend .env to enable Google Sign-In"
            }
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2.5 text-xs font-medium text-zinc-300 disabled:opacity-50"
          >
            {googleConfigured ? "Continue with Google" : "Google OAuth (Configure GOOGLE_CLIENT_ID in .env)"}
          </button>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-[11px] text-zinc-400 space-y-1.5">
            <div className="font-semibold text-zinc-300">Local Dev Demo Accounts:</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail("creator@vexora.ai");
                  setPassword("VexoraUser2026!");
                }}
                className="rounded-lg border border-zinc-700 px-2 py-1 hover:bg-zinc-800"
              >
                Fill Creator
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("admin@vexora.ai");
                  setPassword("VexoraAdmin2026!");
                }}
                className="rounded-lg border border-zinc-700 px-2 py-1 hover:bg-zinc-800"
              >
                Fill Admin
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-zinc-400">
            New to Vexora?{" "}
            <Link href="/auth/register" className="text-violet-400 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
