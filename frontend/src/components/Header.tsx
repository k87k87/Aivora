"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Radar, Sparkles, History, Search, Info } from "lucide-react";
import { getHealth } from "@/lib/api";
import { HealthResponse } from "@/lib/types";

function HeaderNav() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 sm:gap-2">
      <a
        href="/"
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
          pathname === "/"
            ? "bg-white/10 text-white shadow-sm border border-white/10"
            : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
        }`}
      >
        <Search className="w-4 h-4 text-cyan-400" />
        <span>New Check</span>
      </a>
      <Link
        href="/history"
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
          pathname === "/history"
            ? "bg-white/10 text-white shadow-sm border border-white/10"
            : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
        }`}
      >
        <History className="w-4 h-4 text-indigo-400" />
        <span>History</span>
      </Link>
    </nav>
  );
}

export default function Header() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [showStatusDetails, setShowStatusDetails] = useState(false);

  const handleNewCheckClick = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("reset-new-check"));
    }
  };

  useEffect(() => {
    let mounted = true;
    async function checkStatus() {
      try {
        const data = await getHealth();
        if (mounted) setHealth(data);
      } catch {
        if (mounted) {
          setHealth({
            status: "offline",
            channels: { google: false, ai_proxy: false, chatgpt: false, claude: false },
            message: "Backend offline"
          });
        }
      }
    }
    checkStatus();
    const interval = setInterval(checkStatus, 20000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <header className="sticky top-0 z-50 backdrop-blur-xl bg-[#070A12]/80 border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo */}
        <a href="/" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 via-cyan-400 to-emerald-400 p-[1px] shadow-lg shadow-indigo-500/20 group-hover:shadow-indigo-500/40 transition-shadow">
            <div className="w-full h-full bg-[#0B0F1A] rounded-[11px] flex items-center justify-center">
              <Radar className="w-5 h-5 text-cyan-400 animate-spin-slow group-hover:scale-110 transition-transform" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-heading font-bold text-lg bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                AI Visibility
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                PRO
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-none">Google &amp; AI Search Engine Scanner</p>
          </div>
        </a>

        {/* Navigation wrapped in Suspense for dynamic pathname */}
        <Suspense
          fallback={
            <nav className="flex items-center gap-1 sm:gap-2">
              <a
                href="/"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-200"
              >
                <Search className="w-4 h-4 text-cyan-400" />
                <span>New Check</span>
              </a>
              <Link
                href="/history"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-200"
              >
                <History className="w-4 h-4 text-indigo-400" />
                <span>History</span>
              </Link>
            </nav>
          }
        >
          <HeaderNav />
        </Suspense>

        {/* API Status Pill */}
        <div className="relative">
          <button
            onClick={() => setShowStatusDetails(!showStatusDetails)}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-900/90 border border-white/10 text-xs font-medium text-slate-300 hover:border-slate-600 transition-colors cursor-pointer"
            title="Click to view channel connection status"
          >
            <div className="flex items-center gap-1.5">
              {/* Google indicator */}
              <span className="flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.channels?.google
                      ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                      : "bg-slate-500"
                  }`}
                />
                <span className="hidden sm:inline text-[11px] text-slate-300">Google</span>
              </span>

              <span className="text-slate-600">&bull;</span>

              {/* AI Proxy indicator */}
              <span className="flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.channels?.ai_proxy
                      ? "bg-cyan-400 shadow-[0_0_8px_#22d3ee]"
                      : "bg-slate-500"
                  }`}
                />
                <span className="hidden sm:inline text-[11px] text-slate-300">AI Search</span>
              </span>
            </div>

            <Info className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {/* Status Dropdown Popover */}
          {showStatusDetails && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowStatusDetails(false)}
              />
              <div className="absolute right-0 mt-2 w-72 p-4 rounded-xl glass-panel shadow-2xl z-50 text-xs space-y-3 border border-white/10">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-semibold text-slate-200">Search Channels Status</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${
                      health?.status === "ok"
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {health?.status || "Checking..."}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">Google (Serper)</span>
                    <span className="flex items-center gap-1 text-[11px]">
                      <span className={`w-1.5 h-1.5 rounded-full ${health?.channels?.google ? "bg-emerald-400" : "bg-amber-400"}`} />
                      {health?.channels?.google ? "Live (Connected)" : "Demo Mode / Key Unset"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">AI Search (Tavily+Gemini)</span>
                    <span className="flex items-center gap-1 text-[11px]">
                      <span className={`w-1.5 h-1.5 rounded-full ${health?.channels?.ai_proxy ? "bg-cyan-400" : "bg-amber-400"}`} />
                      {health?.channels?.ai_proxy ? "Live (Connected)" : "Demo Mode / Key Unset"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-500">
                    <span>ChatGPT Search</span>
                    <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                      Coming Soon
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-500">
                    <span>Claude Search</span>
                    <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                      Coming Soon
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 border-t border-white/5 pt-2">
                  API keys are stored safely in <code className="text-slate-300">backend/.env</code>. When keys are unconfigured, high-fidelity demo simulations run automatically.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
