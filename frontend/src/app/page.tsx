"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AudioLines,
  Clapperboard,
  Eraser,
  FileText,
  History,
  Loader2,
  Mic2,
  Play,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  api,
  ClonedVoice,
  DocumentaryPreset,
  GenerationJob,
  Voice,
} from "@/lib/api";
import { useAuth } from "@/components/AuthContext";
import WaveformPlayer from "@/components/WaveformPlayer";

const SAMPLE_HINDI_DOCUMENTARY_SCRIPT = `[गंभीर] 1947 की उस अंधेरी रात… जब पूरी दुनिया गहरी नींद में थी, तब भारत की किस्मत का सबसे बड़ा फैसला लिखा जा रहा था।

[सस्पेंस] लेकिन क्या आप जानते हैं… उस बंद कमरे में आखिरी पल में एक ऐसा राज़ सामने आया जिसने इतिहास की दिशा हमेशा के लिए बदल दी?

[जोश] आज के इस वीडियो में हम उस अनसुनी कहानी से पर्दा उठाने जा रहे हैं! अंत तक जरूर देखें।`;

const EXPRESSION_TAGS = [
  { label: "[सस्पेंस]", hint: "Low, intense thriller tone" },
  { label: "[जोश]", hint: "High energy & punchy" },
  { label: "[धीमी आवाज]", hint: "Soft, emotional whisper" },
  { label: "[गंभीर]", hint: "Deep documentary gravitas" },
  { label: "…", hint: "950ms dramatic breath pause" },
];

const EMOTION_OPTIONS = [
  { id: "auto", label: "Auto-Detect from Script" },
  { id: "documentary_deep", label: "Documentary Deep" },
  { id: "high_energy_viral", label: "High Energy Viral" },
  { id: "calm_emotional", label: "Calm & Emotional" },
  { id: "intense_suspense", label: "Intense Suspense" },
];

const LOCAL_HISTORY_KEY = "vexora_session_history";

function StudioInner() {
  const { user } = useAuth();
  const searchParams = useSearchParams();

  const [voices, setVoices] = useState<Voice[]>([]);
  const [clonedVoices, setClonedVoices] = useState<ClonedVoice[]>([]);
  const [presets, setPresets] = useState<DocumentaryPreset[]>([]);
  const [recentJobs, setRecentJobs] = useState<GenerationJob[]>([]);

  const [categoryTab, setCategoryTab] = useState<"All" | "Male" | "Female" | "Documentary">("All");
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("");
  const [selectedCloneId, setSelectedCloneId] = useState<string>("");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("");

  const [text, setText] = useState(SAMPLE_HINDI_DOCUMENTARY_SCRIPT);
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(0);
  const [pauseMs, setPauseMs] = useState(250);
  const [stability, setStability] = useState(0.55);
  const [warmth, setWarmth] = useState(0.65);
  const [emotion, setEmotion] = useState("auto");
  const [loudnessNormalize, setLoudnessNormalize] = useState(true);
  const [pronunciationText, setPronunciationText] = useState("");

  const [activeJob, setActiveJob] = useState<GenerationJob | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    // Load browser session history from localStorage
    try {
      const saved = localStorage.getItem(LOCAL_HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as GenerationJob[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentJobs(parsed);
        }
      }
    } catch {
      // ignore
    }

    Promise.all([api.listVoices(), api.listPresets()]).then(([v, p]) => {
      // Prioritize Vexora curated Hindi personas first
      const sorted = [...v].sort((a, b) => {
        const aCurated = a.id.startsWith("vexora-hi-") ? 0 : 1;
        const bCurated = b.id.startsWith("vexora-hi-") ? 0 : 1;
        return aCurated - bCurated;
      });
      setVoices(sorted);
      setPresets(p);

      const qVoice = searchParams.get("voiceId");
      const qPreset = searchParams.get("presetId");
      if (qPreset) {
        const found = p.find((item) => item.id === qPreset);
        if (found) {
          setSelectedPresetId(found.id);
          setSelectedVoiceId(found.recommended_voice_id);
          setSpeed(found.speed);
          setPitch(found.pitch);
          setPauseMs(found.pause_ms);
          setText(found.sample_text);
          return;
        }
      }
      if (qVoice && sorted.some((item) => item.id === qVoice)) {
        setSelectedVoiceId(qVoice);
      } else {
        const rudra = sorted.find((item) => item.id === "vexora-hi-rudra");
        if (rudra) {
          setSelectedVoiceId(rudra.id);
        } else if (sorted.length > 0) {
          setSelectedVoiceId(sorted[0].id);
        }
      }
    });
  }, [searchParams]);

  useEffect(() => {
    if (!user) return;
    api.listClonedVoices().then(setClonedVoices).catch(() => {});
  }, [user]);

  const filteredVoices = useMemo(() => {
    return voices.filter((v) => {
      if (categoryTab === "Male") return v.gender === "Male";
      if (categoryTab === "Female") return v.gender === "Female";
      if (categoryTab === "Documentary") {
        return (v.styles || []).some((s) =>
          ["documentary", "cinematic", "historical", "suspense", "news"].includes(s.toLowerCase())
        );
      }
      return true;
    });
  }, [voices, categoryTab]);

  const featuredVoices = useMemo(() => {
    const curated = filteredVoices.filter((v) => v.id.startsWith("vexora-hi-"));
    return curated.length > 0 ? curated : filteredVoices.slice(0, 8);
  }, [filteredVoices]);

  const selectedVoice = useMemo(
    () => voices.find((v) => v.id === selectedVoiceId) || null,
    [voices, selectedVoiceId]
  );

  const selectedClone = useMemo(
    () => clonedVoices.find((c) => c.id === selectedCloneId) || null,
    [clonedVoices, selectedCloneId]
  );

  const applyPreset = (preset: DocumentaryPreset) => {
    setSelectedCloneId("");
    setSelectedPresetId(preset.id);
    setSelectedVoiceId(preset.recommended_voice_id);
    setSpeed(Math.max(0.7, Math.min(1.5, preset.speed)));
    setPitch(preset.pitch);
    setPauseMs(preset.pause_ms);
    setText(preset.sample_text);
  };

  const togglePreview = (voiceId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (previewPlayingId === voiceId && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewPlayingId(null);
      return;
    }
    if (previewAudioRef.current) previewAudioRef.current.pause();
    const audio = new Audio(api.previewVoiceUrl(voiceId));
    previewAudioRef.current = audio;
    setPreviewPlayingId(voiceId);
    audio.onended = () => setPreviewPlayingId(null);
    audio.onerror = () => setPreviewPlayingId(null);
    audio.play().catch(() => setPreviewPlayingId(null));
  };

  const insertTag = (tag: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => `${prev}${prev.endsWith(" ") ? "" : " "}${tag} `);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const insertion = tag === "…" ? "… " : `${tag} `;
    const next = text.slice(0, start) + insertion + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + insertion.length, start + insertion.length);
    });
  };

  const cleanScriptFormatting = () => {
    const cleaned = text
      .replace(/\.\.\./g, "…")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .split("\n")
      .map((line) => line.trim())
      .join("\n")
      .trim();
    setText(cleaned);
  };

  const saveToLocalHistory = (job: GenerationJob) => {
    setRecentJobs((prev) => {
      const next = [job, ...prev.filter((j) => j.id !== job.id)].slice(0, 12);
      try {
        localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const handleGenerate = async (overrideText?: string) => {
    const content = (overrideText ?? text).trim();
    if (!content) {
      setError("Please enter a Hindi, Hinglish, or English script to generate.");
      return;
    }
    setError(null);
    setGenerating(true);

    try {
      const lang = selectedClone
        ? selectedClone.language
        : selectedVoice?.language || "Hindi";

      const pronunciation_dict: Record<string, string> = {};
      pronunciationText
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.includes("="))
        .forEach((line) => {
          const [k, ...rest] = line.split("=");
          if (k.trim() && rest.join("=").trim()) {
            pronunciation_dict[k.trim()] = rest.join("=").trim();
          }
        });

      const created = await api.createGeneration({
        text: content,
        voice_id: selectedClone ? null : selectedVoiceId,
        cloned_voice_id: selectedClone ? selectedClone.id : null,
        preset_id: selectedPresetId || null,
        language: lang,
        speed,
        pitch,
        pause_ms: pauseMs,
        stability,
        warmth,
        emotion,
        loudness_normalize: loudnessNormalize,
        pronunciation_dict,
      });
      setActiveJob(created);

      let current = created;
      while (current.status === "queued" || current.status === "processing") {
        await new Promise((r) => setTimeout(r, 650));
        current = await api.getGeneration(created.id);
        setActiveJob(current);
      }

      if (current.status === "failed") {
        setError(current.error_message || "Voice generation failed.");
      } else {
        saveToLocalHistory(current);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to start generation.");
    } finally {
      setGenerating(false);
    }
  };

  const estChunks = Math.max(1, Math.ceil(text.trim().length / 380));

  return (
    <div className="min-h-screen bg-[#090D16] text-zinc-100 space-y-6">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 backdrop-blur-xl">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Vexora Voice Studio
            </h1>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              100% Free · Unlimited
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            ElevenLabs-inspired Hindi & Hinglish AI Voiceover Studio with Smart Expression & Studio Mastering.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setText(SAMPLE_HINDI_DOCUMENTARY_SCRIPT)}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
          >
            <FileText className="h-3.5 w-3.5 text-violet-400" />
            Sample Hindi Documentary Script
          </button>
        </div>
      </div>

      {/* Curated Voice Library Filter Tabs + Cards */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
            <AudioLines className="h-4 w-4 text-violet-400" />
            Hindi & Hinglish Voice Personas
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["All", "Male", "Female", "Documentary"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setCategoryTab(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  categoryTab === tab
                    ? "bg-violet-600 text-white shadow-sm shadow-violet-600/30"
                    : "bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {featuredVoices.map((v) => {
            const isSelected = !selectedCloneId && selectedVoiceId === v.id;
            const isPlaying = previewPlayingId === v.id;
            return (
              <div
                key={v.id}
                onClick={() => {
                  setSelectedCloneId("");
                  setSelectedPresetId("");
                  setSelectedVoiceId(v.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    setSelectedCloneId("");
                    setSelectedVoiceId(v.id);
                  }
                }}
                className={`group cursor-pointer rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-violet-500/70 bg-violet-600/15 shadow-lg shadow-violet-950/30"
                    : "border-white/10 bg-[#0D1322]/70 hover:border-white/20 hover:bg-[#11192C]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">
                      {v.name.split(" (")[0]}
                    </div>
                    <div className="truncate text-[11px] text-violet-300/90">
                      {v.name.includes("(") ? v.name.slice(v.name.indexOf("(") + 1, -1) : v.language}
                    </div>
                  </div>
                  <button
                    onClick={(e) => togglePreview(v.id, e)}
                    title="Preview Sample"
                    className={`flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition ${
                      isPlaying
                        ? "border-violet-400 bg-violet-500/20 text-violet-200"
                        : "border-white/10 bg-white/5 text-zinc-300 hover:border-violet-400/50 hover:text-white"
                    }`}
                  >
                    {isPlaying ? <Square className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                    {isPlaying ? "Stop" : "Sample"}
                  </button>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                  {v.description}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-400">
                    {v.language} · {v.gender}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Studio Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Script Editor + Waveform Output */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 backdrop-blur-xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-zinc-400 mr-1">Smart Expression Tags:</span>
                {EXPRESSION_TAGS.map((t) => (
                  <button
                    key={t.label}
                    onClick={() => insertTag(t.label)}
                    title={t.hint}
                    className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-200 transition hover:border-violet-500/50 hover:bg-violet-500/15"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={cleanScriptFormatting}
                  className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:bg-white/10"
                >
                  <Eraser className="h-3 w-3 text-violet-400" />
                  Clean Format
                </button>
                <span className="font-mono text-[11px] text-zinc-400">
                  {text.length.toLocaleString()} chars · ~{estChunks} seg
                </span>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={9}
              placeholder="यहाँ अपनी हिंदी या Hinglish स्क्रिप्ट लिखें... (… से dramatic pause, ! से जोश, ? से सवाल, और [सस्पेंस] / [जोश] / [धीमी आवाज] / [गंभीर] tags का उपयोग करें)"
              className="w-full resize-y rounded-xl border border-white/10 bg-[#060910] p-4 text-sm leading-relaxed text-zinc-100 placeholder-zinc-600 focus:border-violet-500 focus:outline-none"
            />

            {error && (
              <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-zinc-400">
                {selectedClone ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400">
                    <Mic2 className="h-3.5 w-3.5" />
                    Cloned Voice: <strong>{selectedClone.name}</strong>
                  </span>
                ) : selectedVoice ? (
                  <span>
                    Active Voice: <strong className="text-white">{selectedVoice.name}</strong>
                  </span>
                ) : null}
              </div>

              <button
                onClick={() => handleGenerate()}
                disabled={generating || (!selectedVoiceId && !selectedCloneId)}
                className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Studio Audio...
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    Generate Voiceover
                  </>
                )}
              </button>
            </div>

            {activeJob && (activeJob.status === "queued" || activeJob.status === "processing") && (
              <div className="mt-4 rounded-xl border border-violet-500/30 bg-violet-950/20 p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs text-violet-200">
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 animate-pulse text-violet-400" />
                    Synthesizing expressive segments ({activeJob.completed_chunks}/{activeJob.total_chunks})...
                  </span>
                  <span className="font-mono">{activeJob.progress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-indigo-400 transition-all duration-300"
                    style={{ width: `${activeJob.progress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {activeJob && activeJob.status === "completed" && (
            <WaveformPlayer
              jobId={activeJob.id}
              title={
                voices.find((v) => v.id === activeJob.voice_id)?.name ||
                clonedVoices.find((c) => c.id === activeJob.cloned_voice_id)?.name ||
                "Vexora Studio Output"
              }
              subtitle={`${activeJob.language} · ${activeJob.char_count} chars · ${activeJob.duration_seconds}s`}
              durationHint={activeJob.duration_seconds}
              onRegenerate={() => handleGenerate(activeJob.text)}
            />
          )}

          {/* Quick Documentary Presets */}
          {presets.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-xl">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <Clapperboard className="h-4 w-4 text-violet-400" />
                  Documentary & Reels Presets
                </div>
                <Link href="/presets" className="text-xs text-violet-400 hover:text-violet-300">
                  View all →
                </Link>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => applyPreset(p)}
                    className={`shrink-0 rounded-xl border px-3 py-2 text-left transition ${
                      selectedPresetId === p.id
                        ? "border-violet-500/60 bg-violet-600/15 text-white"
                        : "border-white/10 bg-[#060910]/70 text-zinc-300 hover:border-white/20"
                    }`}
                  >
                    <div className="text-xs font-semibold">{p.name}</div>
                    <div className="text-[10px] text-zinc-400">
                      {p.default_language} · {p.speed}x
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: ElevenLabs-Style Voice & Audio Controls + Local Session History */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 backdrop-blur-xl space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sliders className="h-4 w-4 text-violet-400" />
              Studio Voice & Expression
            </h2>

            {/* Full Voice Selector Dropdown */}
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">All Voices ({filteredVoices.length})</label>
              <div className="flex gap-2">
                <select
                  value={selectedCloneId ? `clone:${selectedCloneId}` : selectedVoiceId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedPresetId("");
                    if (val.startsWith("clone:")) {
                      setSelectedCloneId(val.replace("clone:", ""));
                    } else {
                      setSelectedCloneId("");
                      setSelectedVoiceId(val);
                    }
                  }}
                  className="w-full rounded-xl border border-white/10 bg-[#060910] px-3 py-2 text-xs text-zinc-100"
                >
                  {clonedVoices.length > 0 && (
                    <optgroup label="Your Cloned Voices">
                      {clonedVoices.map((c) => (
                        <option key={c.id} value={`clone:${c.id}`}>
                          {c.name} ({c.language} · Cloned)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Vexora Voice Library">
                    {filteredVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.language} ({v.gender})
                      </option>
                    ))}
                  </optgroup>
                </select>
                {selectedVoice && !selectedCloneId && (
                  <button
                    onClick={() => togglePreview(selectedVoice.id)}
                    title="Preview Voice Sample"
                    className="flex shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#060910] px-3 text-zinc-200 hover:border-violet-500"
                  >
                    {previewPlayingId === selectedVoice.id ? (
                      <Square className="h-3.5 w-3.5 text-violet-400" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Emotion Preset Selector */}
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Emotion Preset</label>
              <select
                value={emotion}
                onChange={(e) => setEmotion(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#060910] px-3 py-2 text-xs text-zinc-100"
              >
                {EMOTION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3.5 border-t border-white/10 pt-3">
              {/* Stability */}
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-zinc-300">Stability</span>
                  <span className="font-mono text-violet-400">{Math.round(stability * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={stability}
                  onChange={(e) => setStability(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
                <div className="mt-0.5 flex justify-between text-[10px] text-zinc-500">
                  <span>More Expressive</span>
                  <span>More Consistent</span>
                </div>
              </div>

              {/* Speed / Pacing */}
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-zinc-300">Speed / Pacing</span>
                  <span className="font-mono text-violet-400">{speed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </div>

              {/* Deep Bass / Studio Warmth */}
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-zinc-300">Deep Bass / Studio Warmth</span>
                  <span className="font-mono text-violet-400">{Math.round(warmth * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={warmth}
                  onChange={(e) => setWarmth(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </div>

              {/* Pitch Shift */}
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-zinc-300">Fine Pitch Shift</span>
                  <span className="font-mono text-violet-400">{pitch > 0 ? `+${pitch}` : pitch} Hz</span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={1}
                  value={pitch}
                  onChange={(e) => setPitch(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </div>

              {/* Sentence Pause */}
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-zinc-300">Sentence Pause</span>
                  <span className="font-mono text-violet-400">{pauseMs} ms</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1200}
                  step={50}
                  value={pauseMs}
                  onChange={(e) => setPauseMs(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between pt-1 text-xs text-zinc-300">
                <span>Broadcast Loudness (-16 LUFS)</span>
                <input
                  type="checkbox"
                  checked={loudnessNormalize}
                  onChange={(e) => setLoudnessNormalize(e.target.checked)}
                  className="accent-violet-500"
                />
              </label>

              <div className="pt-1">
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Pronunciation Dictionary (word=phonetic)
                </label>
                <textarea
                  rows={2}
                  value={pronunciationText}
                  onChange={(e) => setPronunciationText(e.target.value)}
                  placeholder="VEXORA=Vexora&#10;ISRO=Isro"
                  className="w-full rounded-xl border border-white/10 bg-[#060910] px-2.5 py-1.5 text-[11px] text-zinc-200 placeholder-zinc-600"
                />
              </div>
            </div>
          </div>

          {/* Local Browser Session History */}
          {recentJobs.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <History className="h-3.5 w-3.5 text-violet-400" />
                  Session History
                </h3>
                <button
                  onClick={() => {
                    setRecentJobs([]);
                    localStorage.removeItem(LOCAL_HISTORY_KEY);
                  }}
                  className="text-[11px] text-zinc-500 hover:text-zinc-300"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-2">
                {recentJobs.slice(0, 6).map((job) => (
                  <button
                    key={job.id}
                    onClick={() => setActiveJob(job)}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      activeJob?.id === job.id
                        ? "border-violet-500/50 bg-violet-600/15"
                        : "border-white/10 bg-[#060910]/60 hover:border-white/20"
                    }`}
                  >
                    <p className="truncate text-xs font-medium text-zinc-200">{job.text}</p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      {job.language} · {job.duration_seconds}s · {job.status}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-400">Loading Vexora Voice Studio...</div>}>
      <StudioInner />
    </Suspense>
  );
}
