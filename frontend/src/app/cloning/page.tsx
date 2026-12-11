"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Mic2, Play, ShieldAlert, Trash2, Upload } from "lucide-react";
import { api, ClonedVoice } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";

export default function VoiceCloningPage() {
  const { user } = useAuth();
  const [clones, setClones] = useState<ClonedVoice[]>([]);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("English");
  const [gender, setGender] = useState("Male");
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadClones = () => {
    if (!user) return;
    api.listClonedVoices().then(setClones).catch(() => {});
  };

  useEffect(() => {
    loadClones();
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError("Please select a clean audio sample (WAV, MP3, M4A, OGG, or FLAC).");
      return;
    }
    if (!consent) {
      setError("Explicit consent confirmation is required before creating a voice profile.");
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append("name", name);
      fd.append("language", language);
      fd.append("gender", gender);
      fd.append("description", description);
      fd.append("consent_confirmed", String(consent));
      fd.append("sample_file", file);

      await api.createClonedVoice(fd);
      setSuccess("Authorized voice profile validated and created!");
      setName("");
      setDescription("");
      setConsent(false);
      setFile(null);
      loadClones();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create voice profile.");
    } finally {
      setSubmitting(false);
    }
  };

  const playSample = async (cloneId: string) => {
    const url = await api.fetchCloneSampleBlobUrl(cloneId);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    audio.play();
  };

  const handleDelete = async (cloneId: string) => {
    await api.deleteClonedVoice(cloneId);
    loadClones();
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 text-center">
        <Mic2 className="mx-auto h-10 w-10 text-violet-400" />
        <h2 className="mt-3 text-lg font-bold text-white">Sign in to Access Voice Cloning</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Voice profiles are private to your account and require explicit ownership consent.
        </p>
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
      <div>
        <h1 className="text-2xl font-bold text-white">Authorized Voice Cloning</h1>
        <p className="text-sm text-zinc-400">
          Clone only your own voice or voices for which you hold explicit written permission.
        </p>
      </div>

      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex gap-3">
        <ShieldAlert className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
        <div className="text-xs leading-relaxed text-amber-200/90">
          <strong>Ethical & Legal Policy:</strong> Never upload recordings of celebrities, public figures, or
          third parties without explicit authorization. All uploads undergo acoustic quality validation and
          consent logging. On CPU-only servers, cloned profiles use Acoustic-Matched Neural Synthesis.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 lg:col-span-5"
        >
          <h2 className="text-base font-semibold text-white">Create Voice Profile</h2>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Voice Profile Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My Studio Narrator"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Warm studio microphone recording..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">
              Voice Sample (Min 4s, clean speech, max 25MB)
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950 p-4 text-xs text-zinc-300 hover:border-violet-500">
              <Upload className="h-4 w-4 text-violet-400" />
              {file ? file.name : "Choose WAV / MP3 / M4A file"}
              <input
                type="file"
                accept=".wav,.mp3,.m4a,.ogg,.flac,.mpeg,.mpga"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 accent-violet-500"
            />
            <span>
              I confirm that this voice recording is my own voice or I have explicit legal permission from
              the speaker to clone and synthesize speech with it.
            </span>
          </label>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
          >
            {submitting ? "Validating Audio & Extracting Profile..." : "Create Authorized Voice"}
          </button>
        </form>

        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-base font-semibold text-white">Your Cloned Voices ({clones.length})</h2>
          {clones.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm text-zinc-500">
              No cloned voice profiles yet. Upload a sample on the left to get started.
            </div>
          ) : (
            clones.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white">{c.name}</h3>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                      Consent Verified
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {c.language} · {c.gender} · F0: {c.profile_json?.median_f0_hz} Hz · Duration:{" "}
                    {c.quality_metrics?.duration_seconds}s
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">{c.profile_json?.synthesis_mode}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => playSample(c.id)}
                    className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 hover:border-violet-500"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Sample
                  </button>
                  <Link
                    href="/"
                    className="rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    Use in Studio
                  </Link>
                  <button
                    onClick={() => handleDelete(c.id)}
                    className="rounded-xl border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                    title="Delete Voice Profile"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
