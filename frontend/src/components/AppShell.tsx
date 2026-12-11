"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines,
  Clapperboard,
  History,
  Library,
  LogIn,
  LogOut,
  Menu,
  Mic2,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";

const NAV_ITEMS = [
  { href: "/", label: "Speech Studio", icon: AudioLines },
  { href: "/voices", label: "Voice Library", icon: Library },
  { href: "/presets", label: "Documentary Presets", icon: Clapperboard },
  { href: "/compare", label: "Model Comparison", icon: Scale },
  { href: "/cloning", label: "Voice Cloning", icon: Mic2 },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Profile & Limits", icon: Settings },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <Link href="/" className="flex items-center gap-3 px-2 py-3 mb-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-600/30">
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 12v0M8 8v8M12 4v16M16 8v8M20 12v0" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <div className="text-sm font-bold tracking-wider text-white">VEXORA</div>
            <div className="text-[10px] font-medium tracking-widest text-violet-400">VOICE AI</div>
          </div>
        </Link>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-violet-600/15 text-violet-300 border border-violet-500/30"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-violet-400" : "text-zinc-500"}`} />
                {item.label}
              </Link>
            );
          })}

          {user?.is_admin && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                pathname === "/admin"
                  ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              }`}
            >
              <ShieldCheck className="h-4 w-4 text-amber-400" />
              Admin Panel
            </Link>
          )}
        </nav>
      </div>

      <div className="space-y-3 border-t border-zinc-800/80 pt-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Self-Hosted Engine
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
            {user
              ? user.daily_char_limit === 0
                ? `${user.total_chars_generated.toLocaleString()} chars generated · Unlimited mode`
                : `${user.chars_used_today.toLocaleString()} / ${user.daily_char_limit.toLocaleString()} today`
              : "Sign in to generate, clone, and save voiceovers."}
          </p>
        </div>

        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-900/80 px-3 py-2.5 border border-zinc-800">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-100">{user.name}</p>
              <p className="truncate text-[11px] text-zinc-400">{user.email}</p>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            href="/auth/login"
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
          >
            <LogIn className="h-4 w-4" />
            Sign In / Register
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#09090b] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-zinc-800/80 bg-[#0c0c0f] lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-zinc-800/80 bg-[#0c0c0f] px-4 py-3 lg:hidden">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600">
              <AudioLines className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-bold tracking-wider text-white">VEXORA VOICE AI</span>
          </Link>
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-lg border border-zinc-800 p-2 text-zinc-300"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="w-64 bg-[#0c0c0f] border-r border-zinc-800 h-full">{navContent}</div>
            <div className="flex-1 bg-black/60" onClick={() => setMobileOpen(false)} />
          </div>
        )}

        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
