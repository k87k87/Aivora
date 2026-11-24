"use client";

import { motion } from "framer-motion";
import { Radar, Loader2, CheckCircle2, XCircle, Search, Bot } from "lucide-react";
import { CheckStatusResponse, BusinessInput, RunResultItem } from "@/lib/types";

interface StepScanningProps {
  business: BusinessInput;
  checkData: CheckStatusResponse | null;
  error: string | null;
  onRetry: () => void;
}

interface PromptScanGroup {
  prompt: string;
  category?: string;
  channels: Record<string, RunResultItem>;
}

export default function StepScanning({
  business,
  checkData,
  error,
  onRetry,
}: StepScanningProps) {
  const done = checkData?.progress?.done || 0;
  const total = checkData?.progress?.total || 1;
  const percent = Math.min(100, Math.round((done / total) * 100));
  const results = checkData?.results || [];
  const selectedChannels = checkData?.channels || ["google", "ai_proxy"];
  const numChannels = Math.max(1, selectedChannels.length);
  const totalPrompts = Math.max(1, Math.round(total / numChannels));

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
          Step 3 &bull; Real-time Visibility Scan
        </div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-white">
          Benchmarking Search Engine Visibility
        </h1>
        <p className="text-slate-400 mt-2 text-sm sm:text-base max-w-xl mx-auto">
          Scanning Google &amp; AI Search rankings for <strong className="text-slate-200">{business.name}</strong> in{" "}
          <strong className="text-slate-200">{business.city}, {business.country}</strong>.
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

          {/* Primary Prompt Counter + Channel Query Explanation */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs">
            <span className="font-semibold text-cyan-300 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20">
              {promptsScannedCount} of {totalPrompts} Prompts Scanned ({percent}%)
            </span>
            <span className="text-slate-400 text-[11px]">
              &bull; {done} of {total} channel queries completed (each prompt is tested on Google + AI Search)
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

                  {/* Right: Both Channel Badges side-by-side */}
                  <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
                    {/* Google Channel Status */}
                    {selectedChannels.includes("google") && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-white/5">
                        <Search className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                        <span className="text-[11px] text-slate-400 mr-1">Google:</span>
                        {googleRes ? (
                          googleRes.found ? (
                            googleRes.rank && googleRes.rank <= 10 ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                #{googleRes.rank}
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">Top 10</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                                <CheckCircle2 className="w-3 h-3 text-cyan-400" />
                                #{googleRes.rank}
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30">Top 50</span>
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
                              <XCircle className="w-3 h-3 text-rose-400" />
                              Not in Top 50
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
                            Checking...
                          </span>
                        )}
                      </div>
                    )}

                    {/* AI Search Channel Status */}
                    {selectedChannels.includes("ai_proxy") && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-white/5">
                        <Bot className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                        <span className="text-[11px] text-slate-400 mr-1">AI Search:</span>
                        {aiRes ? (
                          aiRes.found ? (
                            aiRes.rank && aiRes.rank <= 10 ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                                <CheckCircle2 className="w-3 h-3 text-cyan-400" />
                                #{aiRes.rank}
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30">Top 10</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-purple-300">
                                <CheckCircle2 className="w-3 h-3 text-purple-400" />
                                #{aiRes.rank}
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30">Top 50</span>
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
                              <XCircle className="w-3 h-3 text-rose-400" />
                              Not in Top 50
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
                            Checking...
                          </span>
                        )}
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
