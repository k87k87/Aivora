"use client";

import { motion } from "framer-motion";
import { Radar, Loader2, CheckCircle2, XCircle, Search, Bot, MapPin, Globe } from "lucide-react";
import { CheckStatusResponse, BusinessProfile, BusinessInput, RunResultItem } from "@/lib/types";

interface StepScanningProps {
  websiteUrl?: string;
  profile?: BusinessProfile | null;
  business?: BusinessInput;
  checkData: CheckStatusResponse | null;
  error: string | null;
  onRetry: () => void;
  depth?: "quick" | "deep";
}

interface PromptScanGroup {
  prompt: string;
  category?: string;
  channels: Record<string, RunResultItem>;
}

export default function StepScanning({
  websiteUrl,
  profile,
  business,
  checkData,
  error,
  onRetry,
  depth = "deep",
}: StepScanningProps) {
  const done = checkData?.progress?.done || 0;
  const total = checkData?.progress?.total || 1;
  const percent = Math.min(100, Math.round((done / total) * 100));
  const results = checkData?.results || [];
  const selectedChannels = checkData?.channels || ["google", "ai_proxy"];
  const numChannels = Math.max(1, selectedChannels.length);
  const totalPrompts = Math.max(1, Math.round(total / numChannels));

  const currentPage = checkData?.progress?.current_page || 1;
  const maxPages = depth === "quick" ? 1 : 5;
  const currentPrompt = checkData?.progress?.current_prompt;

  const bizName = profile?.business_name || business?.name || "Business";
  const bizCity = profile?.location?.city || business?.city || "";
  const bizCountry = profile?.location?.country || business?.country || "";

  // Group results by prompt so each prompt is displayed as 1 unified card
  const groupedPrompts = results.reduce<PromptScanGroup[]>((acc, item) => {
    let existing = acc.find((g) => g.prompt === item.prompt);
    if (!existing) {
      existing = {
        prompt: item.prompt,
        category: item.category,
        channels: {},
      };
      acc.push(existing);
    }
    existing.channels[item.channel] = item;
    if (!existing.category && item.category) {
      existing.category = item.category;
    }
    return acc;
  }, []);

  const promptsScannedCount = groupedPrompts.length;

  const renderBadge = (res?: RunResultItem) => {
    if (!res) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
          Checking...
        </span>
      );
    }

    if (!res.found) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/25">
          <XCircle className="w-3 h-3 text-rose-400" />
          {depth === "quick" ? "Not in Top 10" : "Not in Top 50"}
        </span>
      );
    }

    if (res.match_type === "third_party") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
          Directory Mention
        </span>
      );
    }

    const rank = res.rank;
    if (!rank) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/20 text-emerald-300">
          Found
        </span>
      );
    }

    if (rank <= 3) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
          <CheckCircle2 className="w-3 h-3 text-amber-400" />
          #{rank} Top 3
        </span>
      );
    }

    if (rank <= 10) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
          <CheckCircle2 className="w-3 h-3 text-blue-400" />
          #{rank} Top 10
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-700/60 text-slate-300 border border-slate-600/40">
        <CheckCircle2 className="w-3 h-3 text-slate-400" />
        #{rank} Top 11-50
      </span>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35 }}
      className="max-w-4xl mx-auto space-y-8"
    >
      {/* Step Header */}
      <div className="text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold mb-3">
          <Radar className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
          Step 4 &bull; Real-time Visibility Scan
        </div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-white">
          Benchmarking Search Engine Visibility
        </h1>
        <p className="text-slate-400 mt-2 text-sm sm:text-base max-w-xl mx-auto">
          Scanning Google &amp; AI Search rankings for <strong className="text-slate-200">{bizName}</strong>
          {bizCity && (
            <>
              {" "}in <strong className="text-slate-200">{bizCity}{bizCountry ? `, ${bizCountry}` : ""}</strong>
            </>
          )}
          {websiteUrl && (
            <span className="block text-xs text-cyan-400/80 font-mono mt-1 truncate">
              {websiteUrl}
            </span>
          )}
        </p>
      </div>

      {/* Main Radar Card */}
      <div className="glass-panel p-8 sm:p-10 rounded-2xl shadow-2xl relative overflow-hidden flex flex-col items-center justify-center text-center">
        {/* Pulsing Radar Rings */}
        <div className="relative w-44 h-44 my-2 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-indigo-500/20 radar-ring" />
          <div className="absolute inset-0 rounded-full border border-cyan-400/25 radar-ring-delayed" />
          <div className="absolute w-32 h-32 rounded-full border border-white/10" />
          <div className="absolute w-20 h-20 rounded-full border border-white/15" />

          {/* Center glowing core */}
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-cyan-500/30 z-10">
            <Radar className="w-7 h-7 text-white animate-spin-slow" />
          </div>
        </div>

        {/* Status text */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-center gap-2 text-base font-semibold text-white">
            <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
            <span>
              {done >= total ? "Finalizing Scoring & Analytics..." : `Scanning Prompts in Parallel...`}
            </span>
          </div>

          {/* Live Page & Prompt Tracking */}
          {currentPrompt && (
            <div className="max-w-md mx-auto px-4 py-1.5 rounded-lg bg-slate-900/80 border border-white/10 text-xs text-slate-300">
              <span className="text-slate-500 mr-1.5">Checking:</span>
              <span className="text-cyan-300 font-medium">"{currentPrompt}"</span>
            </div>
          )}

          {/* Segmented page indicators */}
          <div className="flex items-center justify-center gap-1.5 py-1">
            <span className="text-xs text-slate-400 mr-1">Checking:</span>
            {Array.from({ length: maxPages }, (_, i) => i + 1).map((pg) => {
              const isPast = pg < currentPage;
              const isCurrent = pg === currentPage && done < total;
              return (
                <span
                  key={pg}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
                    isCurrent
                      ? "bg-cyan-500 text-slate-950 ring-2 ring-cyan-400/50"
                      : isPast
                      ? "bg-slate-800 text-emerald-400 border border-emerald-500/30"
                      : "bg-slate-900 text-slate-500 border border-white/5"
                  }`}
                >
                  Page {pg}
                </span>
              );
            })}
          </div>

          {/* Primary Prompt Counter */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs">
            <span className="font-semibold text-cyan-300 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20">
              {promptsScannedCount} of {totalPrompts} Prompts Scanned ({percent}%)
            </span>
            <span className="text-slate-400 text-[11px]">
              &bull; {done} of {total} channel queries completed
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full max-w-md mt-6 bg-slate-900 rounded-full h-3 p-0.5 border border-white/10 overflow-hidden">
          <motion.div
            className="h-full rounded-full shimmer-bar"
            style={{ width: `${percent}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>

        {/* Concurrent Website & Technical Audit Indicator */}
        <div className="mt-5 w-full max-w-md p-3 rounded-xl bg-slate-900/60 border border-cyan-500/20 flex items-center justify-between gap-3 text-left">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-2 h-2 rounded-full bg-cyan-400 animate-ping flex-shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                <span>Concurrent Website Audit Running</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-500/30 font-mono">
                  5 Categories &bull; 52 Rules
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {checkData?.audit?.progress?.current_url
                  ? `Crawling: ${checkData.audit.progress.current_url.replace(/^https?:\/\//, "")}`
                  : checkData?.audit?.stage
                  ? `Stage: ${checkData.audit.stage.replace(/_/g, " ")}`
                  : "Scanning crawl pages, schema markup, on-page SEO & AI readiness"}
              </p>
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <span className="text-[11px] font-mono text-cyan-400 font-bold">
              {checkData?.audit?.status === "done" ? "Ready" : "In Parallel"}
            </span>
          </div>
        </div>

        {/* Error notification if any */}
        {error && (
          <div className="mt-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-left w-full max-w-md flex items-start gap-3">
            <XCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-rose-200">Scan Warning / Degradation</p>
              <p className="mt-1">{error}</p>
              <button
                onClick={onRetry}
                className="mt-2 px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 rounded text-rose-200 text-xs font-medium"
              >
                Retry Scan
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Stream of Results arriving - Grouped by Prompt */}
      <div className="glass-panel p-6 rounded-2xl shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
            <h2 className="font-heading text-sm font-semibold text-white">
              Live Prompt Feed ({groupedPrompts.length} of {totalPrompts})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 border border-white/10 text-slate-300 font-mono">
              {done}/{total} queries checked
            </span>
          </div>
        </div>

        <div className="max-h-[380px] overflow-y-auto custom-scrollbar space-y-2.5 pr-1">
          {groupedPrompts.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 space-y-1">
              <Loader2 className="w-5 h-5 text-cyan-400 animate-spin mx-auto mb-2" />
              <p>Initializing search channels...</p>
              <p className="text-[11px] text-slate-600">Testing each prompt against Google Search and AI Search</p>
            </div>
          ) : (
            groupedPrompts.map((g, i) => {
              const googleRes = g.channels.google;
              const aiRes = g.channels.ai_proxy;

              return (
                <motion.div
                  key={`${g.prompt}_${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3.5 rounded-xl bg-slate-900/70 border border-white/5 hover:border-white/10 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                >
                  {/* Left: Prompt text + category */}
                  <div className="flex items-start md:items-center gap-2.5 min-w-0 flex-1">
                    <span className="text-slate-500 font-mono text-[11px] font-semibold w-5 flex-shrink-0">
                      #{i + 1}
                    </span>
                    {g.category && (
                      <span className="capitalize px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400 border border-white/5 flex-shrink-0">
                        {g.category}
                      </span>
                    )}
                    <span className="text-slate-200 font-medium line-clamp-1">
                      "{g.prompt}"
                    </span>
                  </div>

                  {/* Right: Channel Badges side-by-side */}
                  <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
                    {/* Google Channel Status */}
                    {selectedChannels.includes("google") && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-white/5">
                        <Search className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                        <span className="text-[11px] text-slate-400 mr-1">Google:</span>
                        {renderBadge(googleRes)}
                      </div>
                    )}

                    {/* AI Search Channel Status */}
                    {selectedChannels.includes("ai_proxy") && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-white/5">
                        <Bot className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                        <span className="text-[11px] text-slate-400 mr-1">AI Search:</span>
                        {renderBadge(aiRes)}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </motion.div>
  );
}
