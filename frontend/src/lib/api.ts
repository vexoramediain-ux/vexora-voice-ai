export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

export interface User {
  id: string;
  email: string;
  name: string;
  is_active: boolean;
  is_admin: boolean;
  auth_provider: string;
  daily_char_limit: number;
  chars_used_today: number;
  total_chars_generated: number;
  created_at: string;
}

export interface ControlRange {
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface Voice {
  id: string;
  name: string;
  provider: string;
  provider_voice_id: string;
  language: string;
  language_code: string;
  gender: string;
  accent: string;
  description: string;
  styles: string[];
  supported_controls: {
    speed?: ControlRange | false;
    pitch?: ControlRange | false;
    pause_ms?: ControlRange | false;
    intensity?: ControlRange | false;
    stability?: ControlRange | false;
    similarity?: ControlRange | false;
    style?: boolean;
  };
  license_info: string;
  sample_text?: string;
  is_active: boolean;
}

export interface DocumentaryPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  recommended_voice_id: string;
  default_language: string;
  speed: number;
  pitch: number;
  style: string;
  pause_ms: number;
  sample_text: string;
  badge: string;
}

export interface GenerationJob {
  id: string;
  user_id: string;
  voice_id?: string | null;
  cloned_voice_id?: string | null;
  preset_id?: string | null;
  provider: string;
  text: string;
  language: string;
  status: "queued" | "processing" | "completed" | "failed";
  progress: number;
  total_chunks: number;
  completed_chunks: number;
  char_count: number;
  settings_json: {
    speed?: number;
    pitch?: number;
    pause_ms?: number;
  };
  duration_seconds: number;
  error_message?: string | null;
  retry_count: number;
  created_at: string;
  completed_at?: string | null;
}

export interface ClonedVoice {
  id: string;
  user_id: string;
  name: string;
  language: string;
  gender: string;
  description: string;
  profile_json: {
    median_f0_hz?: number;
    estimated_gender?: string;
    synthesis_mode?: string;
  };
  quality_metrics: {
    duration_seconds?: number;
    sample_rate?: number;
    rms_level?: number;
    passed?: boolean;
  };
  consent_confirmed: boolean;
  consent_timestamp?: string | null;
  status: string;
  created_at: string;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("vexora_token");
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("vexora_token", token);
  else localStorage.removeItem("vexora_token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  health: () => request<{ status: string; app: string; version: string; providers: any[] }>("/api/health"),
  limits: () => request<any>("/api/limits"),

  register: (data: { email: string; name: string; password: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  login: (data: { email: string; password: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  me: () => request<User>("/api/auth/me"),
  googleStatus: () => request<{ configured: boolean; client_id: string | null }>("/api/auth/google/status"),
  requestPasswordReset: (email: string) =>
    request<{ message: string; dev_reset_token?: string }>("/api/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  confirmPasswordReset: (token: string, new_password: string) =>
    request<{ message: string }>("/api/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify({ token, new_password }),
    }),

  listVoices: (params?: { language?: string; gender?: string; provider?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.language && params.language !== "All") q.set("language", params.language);
    if (params?.gender && params.gender !== "All") q.set("gender", params.gender);
    if (params?.provider && params.provider !== "all") q.set("provider", params.provider);
    if (params?.search) q.set("search", params.search);
    const qs = q.toString();
    return request<Voice[]>(`/api/voices${qs ? `?${qs}` : ""}`);
  },
  listPresets: () => request<DocumentaryPreset[]>("/api/voices/presets"),
  previewVoiceUrl: (voiceId: string) => `${API_BASE}/api/voices/${voiceId}/preview`,

  createGeneration: (data: {
    text: string;
    voice_id?: string | null;
    cloned_voice_id?: string | null;
    preset_id?: string | null;
    language: string;
    speed: number;
    pitch: number;
    pause_ms: number;
    intensity?: number;
    stability?: number;
    warmth?: number;
    emotion?: string;
    loudness_normalize?: boolean;
    pronunciation_dict?: Record<string, string>;
  }) =>
    request<GenerationJob>("/api/generations", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  listGenerations: (limit = 50) => request<GenerationJob[]>(`/api/generations?limit=${limit}`),
  getGeneration: (jobId: string) => request<GenerationJob>(`/api/generations/${jobId}`),
  retryGeneration: (jobId: string) =>
    request<GenerationJob>(`/api/generations/${jobId}/retry`, { method: "POST" }),
  deleteGeneration: (jobId: string) =>
    request<void>(`/api/generations/${jobId}`, { method: "DELETE" }),

  fetchAudioBlobUrl: async (jobId: string, format: "mp3" | "wav" = "mp3"): Promise<string> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/generations/${jobId}/audio?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error("Failed to fetch audio");
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  listClonedVoices: () => request<ClonedVoice[]>("/api/cloning"),
  createClonedVoice: (formData: FormData) =>
    request<ClonedVoice>("/api/cloning", {
      method: "POST",
      body: formData,
    }),
  deleteClonedVoice: (cloneId: string) =>
    request<void>(`/api/cloning/${cloneId}`, { method: "DELETE" }),
  fetchCloneSampleBlobUrl: async (cloneId: string): Promise<string> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/cloning/${cloneId}/sample`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error("Failed to fetch sample");
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  adminOverview: () => request<any>("/api/admin/overview"),
  adminUsers: () => request<User[]>("/api/admin/users"),
  adminUpdateUser: (userId: string, data: { is_active?: boolean; is_admin?: boolean; daily_char_limit?: number }) =>
    request<User>(`/api/admin/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  adminJobs: (statusFilter = "all") => request<GenerationJob[]>(`/api/admin/jobs?status_filter=${statusFilter}`),
  adminRetryJob: (jobId: string) => request<GenerationJob>(`/api/admin/jobs/${jobId}/retry`, { method: "POST" }),
  adminVoices: () => request<Voice[]>("/api/admin/voices"),
  adminToggleVoice: (voiceId: string, is_active: boolean) =>
    request<Voice>(`/api/admin/voices/${voiceId}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }),

  compareResults: () => request<any>("/api/compare/results"),
  compareResources: () => request<any>("/api/compare/resources"),
};
