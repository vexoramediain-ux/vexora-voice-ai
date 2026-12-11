"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.requestPasswordReset(email);
      setMessage(res.message);
      if (res.dev_reset_token) setToken(res.dev_reset_token);
      setStep("confirm");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to request reset.");
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.confirmPasswordReset(token, newPassword);
      setMessage(res.message);
      setStep("done");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reset password.");
    }
  };

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-5">
        <h1 className="text-xl font-bold text-white">Reset Password</h1>

        {step === "request" && (
          <form onSubmit={handleRequest} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Account Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
              />
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white"
            >
              Send Reset Token
            </button>
          </form>
        )}

        {step === "confirm" && (
          <form onSubmit={handleConfirm} className="space-y-4">
            {message && <p className="text-xs text-emerald-400">{message}</p>}
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Reset Token</label>
              <input
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
              />
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white"
            >
              Confirm New Password
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4">
            <p className="text-sm text-emerald-400">{message}</p>
            <Link
              href="/auth/login"
              className="block w-full rounded-xl bg-violet-600 py-2.5 text-center text-sm font-semibold text-white"
            >
              Return to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
