"use client";

import { useState, useMemo, Fragment } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Download,
  RotateCcw,
  Trophy,
  Target,
  Users,
  Search,
  Bot,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Award,
  Sparkles,
  MapPin,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Filter,
  Zap,
} from "lucide-react";
import ScoreRing from "./ScoreRing";
import CompetitorChart from "./CompetitorChart";
import { CheckStatusResponse, RunResultItem } from "@/lib/types";
import { exportCsvUrl } from "@/lib/api";

interface StepResultsProps {
  checkData: CheckStatusResponse;
  onRunAgain: () => void;
  onRescanLive?: () => void;
}

export default function StepResults({ checkData, onRunAgain, onRescanLive }: StepResultsProps) {
  const [selectedChannelFilter, setSelectedChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const summary = checkData.summary;
  const overallScore = summary?.overall_visibility_score || 0;
  const avgRank = summary?.average_rank;
  const results = checkData.results || [];
  const competitors = summary?.top_competitors_overall || [];

  // Group prompts for the combined "All Channels" view
  interface GroupedPromptItem {
    prompt: string;
    category?: string;
    google?: RunResultItem;
    ai?: RunResultItem;
    competitors: string[];
  }

  const groupedPrompts = useMemo<GroupedPromptItem[]>(() => {
    const map = new Map<string, GroupedPromptItem>();

    for (const r of results) {
      if (!map.has(r.prompt)) {
        map.set(r.prompt, {
          prompt: r.prompt,
          category: r.category,
          competitors: [],
        });
      }
      const item = map.get(r.prompt)!;
      if (r.channel === "google") {
        item.google = r;
      } else {
        item.ai = r;
      }
      if (r.competitors) {
        for (const c of r.competitors) {
          if (c && !item.competitors.includes(c)) {
            item.competitors.push(c);
          }
        }
      }
    }

    return Array.from(map.values());
  }, [results]);

  // Filtered grouped prompts (for All Channels view)
  const filteredGroupedPrompts = useMemo(() => {
    return groupedPrompts.filter((g) => {
      const isFound = Boolean(g.google?.found || g.ai?.found);
      if (statusFilter === "found" && !isFound) return false;
      if (statusFilter === "not_found" && isFound) return false;
      return true;
    });
  }, [groupedPrompts, statusFilter]);

  // Filtered individual results (for single-channel view)
  const filteredSingleResults = useMemo(() => {
    return results.filter((r) => {
      if (selectedChannelFilter !== "all" && r.channel !== selectedChannelFilter) {
        return false;
      }
      if (statusFilter === "found" && !r.found) return false;
      if (statusFilter === "not_found" && r.found) return false;
      return true;
    });
  }, [results, selectedChannelFilter, statusFilter]);

  // Counts for tabs
  const totalPromptsCount = groupedPrompts.length;
  const googleResultsCount = results.filter((r) => r.channel === "google").length;
  const aiResultsCount = results.filter(
    (r) => r.channel === "ai_proxy" || r.channel === "chatgpt" || r.channel === "claude"
  ).length;

  const groupedFoundCount = groupedPrompts.filter((g) => g.google?.found || g.ai?.found).length;
  const groupedNotFoundCount = groupedPrompts.filter((g) => !g.google?.found && !g.ai?.found).length;

  const singleBaseResults = results.filter((r) => r.channel === selectedChannelFilter);
  const singleFoundCount = singleBaseResults.filter((r) => r.found).length;
  const singleNotFoundCount = singleBaseResults.filter((r) => !r.found).length;

  const toggleRow = (rowKey: string) => {
    setExpandedRow((prev) => (prev === rowKey ? null : rowKey));
  };

  const renderChannelStatus = (r?: RunResultItem, channelType: "google" | "ai" = "google") => {
    if (!r) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-slate-500 bg-slate-800/60 border border-white/5">
          -
        </span>
      );
    }
    if (!r.found) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/25">
          <XCircle className="w-3 h-3 text-rose-400" />
          Not in Top 50
        </span>
      );
    }
    const isTop10 = r.rank && r.rank <= 10;
    if (channelType === "google") {
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold ${
            isTop10
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
              : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
          }`}
        >
          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
          #{r.rank}
          <span
            className={`text-[9px] px-1 py-0.2 rounded font-bold ${
              isTop10 ? "bg-emerald-500/25 text-emerald-200" : "bg-cyan-500/25 text-cyan-200"
            }`}
          >
            {isTop10 ? "Top 10" : "Top 50"}
          </span>
        </span>
      );
    } else {
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold ${
            isTop10
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
              : "bg-purple-500/20 text-purple-300 border border-purple-500/30"
          }`}
        >
          <CheckCircle2 className="w-3 h-3 text-cyan-400" />
          #{r.rank}
          <span
            className={`text-[9px] px-1 py-0.2 rounded font-bold ${
              isTop10 ? "bg-cyan-500/25 text-cyan-200" : "bg-purple-500/25 text-purple-200"
            }`}
          >
            {isTop10 ? "Top 10" : "Top 50"}
          </span>
        </span>
      );
    }
  };

  const getRankBadge = (rank?: number | null) => {
    if (!rank) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-800 text-slate-400">
          -
        </span>
      );
    }
    if (rank === 1) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
          <Trophy className="w-3 h-3 text-amber-400" />
          #1
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-slate-300/20 text-slate-200 border border-slate-300/30">
          <Award className="w-3 h-3 text-slate-300" />
          #2
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-amber-700/20 text-amber-500 border border-amber-700/30">
          <Award className="w-3 h-3 text-amber-600" />
          #3
        </span>
      );
    }
    if (rank <= 10) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
          #{rank}
          <span className="text-[9px] text-emerald-400/80 font-bold">Top 10</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
        #{rank}
        <span className="text-[9px] text-cyan-400/80 font-bold">Top 50</span>
      </span>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35 }}
      className="space-y-8"
    >
      {/* Top Banner / Hero Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 sm:p-8 rounded-2xl shadow-2xl border border-white/10">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold mb-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Audit Report</span>
            {checkData.completed_at && (
              <span className="text-slate-400 font-normal border-l border-white/10 pl-2 ml-1 text-[11px]">
                {new Date(checkData.completed_at).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-white">
            {checkData.business.name} Visibility Report
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {checkData.business.city}, {checkData.business.country} • {checkData.business.type}
              {checkData.business.area ? ` • ${checkData.business.area}` : ""}
            </span>
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 flex-wrap">
          <a
            href={exportCsvUrl(checkData.run_id)}
            download
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white transition-all flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            <span>Download CSV Report</span>
          </a>

          {onRescanLive && (
            <button
              onClick={onRescanLive}
              className="px-4 py-2.5 rounded-xl font-heading font-semibold text-xs sm:text-sm text-white bg-gradient-to-r from-amber-500 via-indigo-500 to-cyan-500 hover:from-amber-400 hover:to-cyan-400 shadow-md shadow-indigo-500/20 transition-all flex items-center gap-2 shine-sweep cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-amber-200" />
              <span>Re-Scan Audit</span>
            </button>
          )}

          <button
            onClick={onRunAgain}
            className="px-4 py-2.5 rounded-xl font-heading font-semibold text-xs sm:text-sm text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>New Check</span>
          </button>
        </div>
      </div>

      {/* Hero KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Overall Visibility Score */}
        <div className="glass-card p-6 rounded-2xl flex flex-col items-center justify-center text-center">
          <ScoreRing score={overallScore} size={130} label="Visibility" sublabel="Overall Score" />
          <p className="text-[11px] text-slate-400 mt-2">
            Appeared in {summary?.found_prompts || 0} of {summary?.total_prompts || 0} queries
          </p>
        </div>

        {/* KPI 2: Average Rank */}
        <div className="glass-card p-6 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Avg Position
            </span>
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <Trophy className="w-4 h-4 text-amber-400" />
            </div>
          </div>
          <div className="my-3">
            <span className="font-heading text-4xl font-bold text-white">
              {avgRank ? `#${avgRank}` : "N/A"}
            </span>
            <p className="text-xs text-slate-400 mt-1">
              Average rank when appearing in top results
            </p>
          </div>
          <div className="text-[11px] text-emerald-400 font-medium">
            {avgRank && avgRank <= 3 ? "Excellent Top 3 Positioning" : avgRank ? "Room to climb into Top 3" : "Not yet ranking"}
          </div>
        </div>

        {/* KPI 3: Search Engine Reach */}
        <div className="glass-card p-6 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Channel Breakdown
            </span>
            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
              <Target className="w-4 h-4 text-cyan-400" />
            </div>
          </div>
          <div className="my-2 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-emerald-400" />
                Google Search:
              </span>
              <span className="font-bold text-white">
                {summary?.channels?.google?.visibility_score || 0}%
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5 text-cyan-400" />
                AI Recommendation:
              </span>
              <span className="font-bold text-white">
                {summary?.channels?.ai_proxy?.visibility_score || 0}%
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Across {checkData.channels.length} active benchmark channels
          </p>
        </div>

        {/* KPI 4: Competitor Threat Level */}
        <div className="glass-card p-6 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Top Competitors
            </span>
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20">
              <Users className="w-4 h-4 text-purple-400" />
            </div>
          </div>
          <div className="my-3">
            <span className="font-heading text-4xl font-bold text-white">
              {competitors.length}
            </span>
            <p className="text-xs text-slate-400 mt-1">
              Rival businesses occupying rankings
            </p>
          </div>
          <p className="text-[11px] text-slate-400 truncate">
            Top rival: <strong className="text-slate-200">{competitors[0]?.name || "None"}</strong>
          </p>
        </div>
      </div>

      {/* Competitors Chart + Channel Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Competitor Frequency Bar Chart (2 columns) */}
        <div className="lg:col-span-2 glass-panel p-6 rounded-2xl shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="font-heading text-base font-semibold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-400" />
                Competitors Dominating Scanned Searches
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Frequency of other brands appearing when customers search for your category
              </p>
            </div>
          </div>

          <CompetitorChart competitors={competitors} />
        </div>

        {/* Category Breakdown Card */}
        <div className="glass-panel p-6 rounded-2xl shadow-xl space-y-4 flex flex-col justify-between">
          <div>
            <h2 className="font-heading text-base font-semibold text-white flex items-center gap-2 border-b border-white/10 pb-3">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              Category Score Cards
            </h2>
            <div className="mt-4 space-y-3">
              {summary?.channels?.google?.category_scores && (
                Object.entries(summary.channels.google.category_scores).map(([cat, score]) => (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize text-slate-300 font-medium">{cat} Queries</span>
                      <span className="font-bold text-white">{score}%</span>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-white/5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                        style={{ width: `${score}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200 mt-4">
            <p className="font-semibold text-white mb-0.5">Optimization Insight</p>
            <p className="text-[11px] text-slate-300">
              Strengthen local citation signals and product-specific landing pages to boost your category visibility.
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Results Table */}
      <div className="glass-panel rounded-2xl shadow-2xl overflow-hidden border border-white/10">
        {/* Table Filters Header */}
        <div className="p-6 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-heading text-lg font-semibold text-white">
                Prompt-by-Prompt Ranking Audit
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                {selectedChannelFilter === "all" ? (
                  <>
                    {filteredGroupedPrompts.length} {filteredGroupedPrompts.length === 1 ? "Prompt" : "Prompts"} ({results.length} Scans)
                  </>
                ) : (
                  <>
                    {filteredSingleResults.length} {filteredSingleResults.length === 1 ? "Result" : "Results"}
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {selectedChannelFilter === "all"
                ? "Every prompt benchmarked across Google Search and AI Search side-by-side. Click any row to expand."
                : "Click any row to reveal detailed search engine snippets, URLs, and rivals."}
            </p>
          </div>

          {/* Filter pills */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            {/* Channel filter */}
            <div className="flex items-center bg-slate-900/80 p-1 rounded-xl border border-white/10">
              <button
                onClick={() => setSelectedChannelFilter("all")}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                  selectedChannelFilter === "all"
                    ? "bg-white/15 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <span>All Channels</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-white/10 rounded-full font-mono">{totalPromptsCount}</span>
              </button>
              <button
                onClick={() => setSelectedChannelFilter("google")}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                  selectedChannelFilter === "google"
                    ? "bg-emerald-500/20 text-emerald-300 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Search className="w-3 h-3 text-emerald-400" />
                <span>Google</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 rounded-full font-mono">{googleResultsCount}</span>
              </button>
              <button
                onClick={() => setSelectedChannelFilter("ai_proxy")}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                  selectedChannelFilter === "ai_proxy"
                    ? "bg-cyan-500/20 text-cyan-300 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Bot className="w-3 h-3 text-cyan-400" />
                <span>AI Search</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-cyan-500/20 text-cyan-300 rounded-full font-mono">{aiResultsCount}</span>
              </button>
            </div>

            {/* Status filter */}
            <div className="flex items-center bg-slate-900/80 p-1 rounded-xl border border-white/10">
              <button
                onClick={() => setStatusFilter("all")}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                  statusFilter === "all"
                    ? "bg-white/15 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <span>All Status</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-white/10 rounded-full font-mono">
                  {selectedChannelFilter === "all" ? totalPromptsCount : singleBaseResults.length}
                </span>
              </button>
              <button
                onClick={() => setStatusFilter("found")}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                  statusFilter === "found"
                    ? "bg-emerald-500/20 text-emerald-300 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <span>Found</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 rounded-full font-mono">
                  {selectedChannelFilter === "all" ? groupedFoundCount : singleFoundCount}
                </span>
              </button>
              <button
                onClick={() => setStatusFilter("not_found")}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                  statusFilter === "not_found"
                    ? "bg-rose-500/20 text-rose-300 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <span>Not Found</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-rose-500/20 text-rose-300 rounded-full font-mono">
                  {selectedChannelFilter === "all" ? groupedNotFoundCount : singleNotFoundCount}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              {selectedChannelFilter === "all" ? (
                /* Consolidated All Channels Header */
                <tr className="bg-slate-900/80 border-b border-white/10 text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                  <th className="py-3 px-4">Search Prompt</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">
                    <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                      <Search className="w-3.5 h-3.5" />
                      Google Search
                    </span>
                  </th>
                  <th className="py-3 px-3">
                    <span className="flex items-center gap-1.5 text-cyan-400 font-bold">
                      <Bot className="w-3.5 h-3.5" />
                      AI Search
                    </span>
                  </th>
                  <th className="py-3 px-3 text-right">Details</th>
                </tr>
              ) : (
                /* Single Channel Header */
                <tr className="bg-slate-900/80 border-b border-white/10 text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                  <th className="py-3 px-4">Search Prompt</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Channel</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Rank</th>
                  <th className="py-3 px-3 text-right">Details</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-white/5">
              {/* VIEW 1: COMBINED ALL CHANNELS (Line 1 Prompt with Google & AI Search both together) */}
              {selectedChannelFilter === "all" ? (
                filteredGroupedPrompts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No customer search prompts match current filters.
                    </td>
                  </tr>
                ) : (
                  filteredGroupedPrompts.map((g, idx) => {
                    const rowKey = `grouped-${idx}-${g.prompt}`;
                    const isExpanded = expandedRow === rowKey;

                    return (
                      <Fragment key={rowKey}>
                        <tr
                          onClick={() => toggleRow(rowKey)}
                          className={`hover:bg-white/[0.04] transition-colors cursor-pointer select-none ${
                            isExpanded ? "bg-white/[0.04]" : ""
                          }`}
                        >
                          {/* Search Prompt + Index */}
                          <td className="py-3.5 px-4 font-medium text-slate-200 max-w-xs sm:max-w-md">
                            <div className="flex items-start gap-2.5">
                              <span className="text-slate-500 font-mono text-[11px] font-semibold pt-0.5 flex-shrink-0">
                                #{idx + 1}
                              </span>
                              <span className="line-clamp-2 text-slate-100 font-medium">
                                "{g.prompt}"
                              </span>
                            </div>
                          </td>

                          {/* Category */}
                          <td className="py-3.5 px-3">
                            <span className="capitalize px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-white/10 font-medium">
                              {g.category || "generic"}
                            </span>
                          </td>

                          {/* Google Search Result */}
                          <td className="py-3.5 px-3">
                            {renderChannelStatus(g.google, "google")}
                          </td>

                          {/* AI Search Result */}
                          <td className="py-3.5 px-3">
                            {renderChannelStatus(g.ai, "ai")}
                          </td>

                          {/* Details Toggle */}
                          <td className="py-3.5 px-3 text-right">
                            <span className="text-slate-400 hover:text-white p-1 inline-flex items-center">
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-cyan-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </span>
                          </td>
                        </tr>

                        {/* Combined Side-by-Side Accordion Drawer */}
                        {isExpanded && (
                          <tr className="bg-slate-950/70 border-b border-white/10">
                            <td colSpan={5} className="p-0">
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden border-l-4 border-l-cyan-400 p-4 sm:p-6 space-y-4 bg-slate-900/60 shadow-inner"
                              >
                                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                                  <div>
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                                      Dual-Channel Search Audit
                                    </span>
                                    <h3 className="text-sm font-semibold text-white mt-0.5">
                                      "{g.prompt}"
                                    </h3>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedRow(null);
                                    }}
                                    className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
                                  >
                                    Collapse
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                  {/* Left Card: Google Search Audit */}
                                  <div className="p-4 rounded-xl bg-slate-800/60 border border-emerald-500/20 space-y-3">
                                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                      <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                                        <Search className="w-3.5 h-3.5 text-emerald-400" />
                                        Google Search Audit
                                      </span>
                                      {renderChannelStatus(g.google, "google")}
                                    </div>

                                    {g.google ? (
                                      <div className="space-y-2 text-xs text-slate-300">
                                        <div className="flex items-center justify-between py-1 border-b border-white/5">
                                          <span className="text-slate-400">Ranking Position:</span>
                                          <strong className="text-white font-mono">
                                            {g.google.rank
                                              ? `#${g.google.rank} (${g.google.rank <= 10 ? "Top 10" : "Top 50"})`
                                              : "Not in Top 50"}
                                          </strong>
                                        </div>
                                        <div className="flex items-center justify-between py-1 border-b border-white/5">
                                          <span className="text-slate-400">Result Placement:</span>
                                          <strong className="text-white">
                                            {g.google.rank_type === "local_pack"
                                              ? "Google Local 3-Pack (Maps)"
                                              : g.google.rank_type === "organic"
                                              ? (g.google.rank && g.google.rank <= 10
                                                  ? "Organic Page 1 (Top 10)"
                                                  : "Organic Deep Search (Top 50)")
                                              : "Unranked"}
                                          </strong>
                                        </div>
                                        {g.google.matched_name && (
                                          <div className="flex items-center justify-between py-1 border-b border-white/5">
                                            <span className="text-slate-400">Matched Business:</span>
                                            <strong className="text-emerald-300">{g.google.matched_name}</strong>
                                          </div>
                                        )}
                                        {g.google.match_score && (
                                          <div className="flex items-center justify-between py-1 border-b border-white/5">
                                            <span className="text-slate-400">Match Accuracy:</span>
                                            <strong className="text-cyan-300">{g.google.match_score.toFixed(1)}%</strong>
                                          </div>
                                        )}
                                        {g.google.source_url && (
                                          <div className="py-1">
                                            <span className="text-slate-400 block mb-0.5">Found at URL:</span>
                                            <a
                                              href={g.google.source_url}
                                              target="_blank"
                                              rel="noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className="text-cyan-400 hover:underline inline-flex items-center gap-1 font-mono text-[11px] truncate max-w-full"
                                            >
                                              <span className="truncate">{g.google.source_url}</span>
                                              <ExternalLink className="w-3 h-3 flex-shrink-0" />
                                            </a>
                                          </div>
                                        )}
                                        {!g.google.found && (
                                          <p className="text-[11px] text-slate-400 pt-1 text-rose-300/80">
                                            • Your business did not appear in the top 50 Google search results for this query.
                                          </p>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-slate-500 text-xs">Google Search was not selected for this run.</p>
                                    )}
                                  </div>

                                  {/* Right Card: AI Search Audit */}
                                  <div className="p-4 rounded-xl bg-slate-800/60 border border-cyan-500/20 space-y-3">
                                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                      <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                                        <Bot className="w-3.5 h-3.5 text-cyan-400" />
                                        AI Search Audit
                                      </span>
                                      {renderChannelStatus(g.ai, "ai")}
                                    </div>

                                    {g.ai ? (
                                      <div className="space-y-2 text-xs text-slate-300">
                                        <div className="flex items-center justify-between py-1 border-b border-white/5">
                                          <span className="text-slate-400">Ranking Position:</span>
                                          <strong className="text-white font-mono">
                                            {g.ai.rank
                                              ? `#${g.ai.rank} (${g.ai.rank <= 10 ? "Top 10" : "Top 50"})`
                                              : "Not in Top 50"}
                                          </strong>
                                        </div>
                                        <div className="flex items-center justify-between py-1 border-b border-white/5">
                                          <span className="text-slate-400">Result Placement:</span>
                                          <strong className="text-white">
                                            {g.ai.rank_type === "ai_citation"
                                              ? "AI Citation / Referenced Answer"
                                              : "Unranked"}
                                          </strong>
                                        </div>
                                        {g.ai.matched_name && (
                                          <div className="flex items-center justify-between py-1 border-b border-white/5">
                                            <span className="text-slate-400">Matched Business:</span>
                                            <strong className="text-emerald-300">{g.ai.matched_name}</strong>
                                          </div>
                                        )}
                                        {g.ai.match_score && (
                                          <div className="flex items-center justify-between py-1 border-b border-white/5">
                                            <span className="text-slate-400">Match Accuracy:</span>
                                            <strong className="text-cyan-300">{g.ai.match_score.toFixed(1)}%</strong>
                                          </div>
                                        )}
                                        {g.ai.source_url && (
                                          <div className="py-1">
                                            <span className="text-slate-400 block mb-0.5">Found at Citation:</span>
                                            <a
                                              href={g.ai.source_url}
                                              target="_blank"
                                              rel="noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className="text-cyan-400 hover:underline inline-flex items-center gap-1 font-mono text-[11px] truncate max-w-full"
                                            >
                                              <span className="truncate">{g.ai.source_url}</span>
                                              <ExternalLink className="w-3 h-3 flex-shrink-0" />
                                            </a>
                                          </div>
                                        )}
                                        {!g.ai.found && (
                                          <p className="text-[11px] text-slate-400 pt-1 text-rose-300/80">
                                            • Your business was not cited or referenced by AI search engines for this query.
                                          </p>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-slate-500 text-xs">AI Search was not selected for this run.</p>
                                    )}
                                  </div>
                                </div>
                              </motion.div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )
              ) : (
                /* VIEW 2: SINGLE CHANNEL FILTERED (Google OR AI Search isolated) */
                filteredSingleResults.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      No results matching current filters.
                    </td>
                  </tr>
                ) : (
                  filteredSingleResults.map((r, idx) => {
                    const rowKey = `${r.channel}-${idx}-${r.prompt}`;
                    const isExpanded = expandedRow === rowKey;

                    return (
                      <Fragment key={rowKey}>
                        <tr
                          onClick={() => toggleRow(rowKey)}
                          className={`hover:bg-white/[0.04] transition-colors cursor-pointer select-none ${
                            isExpanded ? "bg-white/[0.04]" : ""
                          }`}
                        >
                          <td className="py-3.5 px-4 font-medium text-slate-200 max-w-xs">
                            <span className="line-clamp-2">"{r.prompt}"</span>
                          </td>

                          <td className="py-3.5 px-3">
                            <span className="capitalize px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-white/10">
                              {r.category || "generic"}
                            </span>
                          </td>

                          <td className="py-3.5 px-3">
                            <span className="flex items-center gap-1.5 font-medium text-slate-300">
                              {r.channel === "google" ? (
                                <>
                                  <Search className="w-3.5 h-3.5 text-emerald-400" />
                                  Google
                                </>
                              ) : (
                                <>
                                  <Bot className="w-3.5 h-3.5 text-cyan-400" />
                                  AI Search
                                </>
                              )}
                            </span>
                          </td>

                          <td className="py-3.5 px-3">
                            {r.found ? (
                              r.rank && r.rank <= 10 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                  Top 10 (#{r.rank})
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                  <CheckCircle2 className="w-3 h-3 text-cyan-400" />
                                  Top 50 (#{r.rank})
                                </span>
                              )
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                <XCircle className="w-3 h-3 text-rose-400" />
                                Not in Top 50
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3">
                            {getRankBadge(r.rank)}
                          </td>

                          <td className="py-3.5 px-3 text-right">
                            <span className="text-slate-400 hover:text-white p-1 inline-flex items-center">
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-cyan-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </span>
                          </td>
                        </tr>

                        {/* Single Channel Expandable Sub-row */}
                        {isExpanded && (
                          <tr className="bg-slate-950/70 border-b border-white/10">
                            <td colSpan={6} className="p-0">
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden border-l-4 border-l-cyan-400 p-4 sm:p-6 space-y-4 bg-slate-900/60 shadow-inner"
                              >
                                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                                  <div>
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                                      {r.channel === "google" ? (
                                        <>
                                          <Search className="w-3 h-3 text-emerald-400" />
                                          Google Search Detailed Analysis
                                        </>
                                      ) : (
                                        <>
                                          <Bot className="w-3 h-3 text-cyan-400" />
                                          AI Search Citation Analysis
                                        </>
                                      )}
                                    </span>
                                    <h3 className="text-sm font-semibold text-white mt-0.5">
                                      "{r.prompt}"
                                    </h3>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedRow(null);
                                    }}
                                    className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
                                  >
                                    Collapse
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                  <div className="p-4 rounded-xl bg-slate-800/60 border border-white/5 space-y-2">
                                    <p className="font-semibold text-slate-200">Your Business Match Status</p>
                                    <div className="space-y-1.5 text-slate-300">
                                      <p>
                                        Position:{" "}
                                        <strong className="text-white">
                                          {r.rank ? `#${r.rank} (${r.rank <= 10 ? "Top 10" : "Top 50"})` : "Not in Top 50"}
                                        </strong>
                                      </p>
                                      <p>
                                        Rank Type:{" "}
                                        <strong className="text-white">
                                          {r.rank_type === "local_pack"
                                            ? "Google Local 3-Pack (Maps)"
                                            : r.rank_type === "ai_citation"
                                            ? "AI Search Citation"
                                            : r.rank_type === "organic"
                                            ? (r.rank && r.rank <= 10 ? "Organic Top 10 (Page 1)" : "Organic Deep Search (Top 50)")
                                            : "Not in Top 50"}
                                        </strong>
                                      </p>
                                      {r.matched_name && (
                                        <p>
                                          Matched Entity: <strong className="text-emerald-300">{r.matched_name}</strong>
                                        </p>
                                      )}
                                      {r.match_score && (
                                        <p>
                                          Match Confidence: <strong className="text-cyan-300">{r.match_score.toFixed(1)}%</strong>
                                        </p>
                                      )}
                                      {r.source_url && (
                                        <p className="truncate">
                                          URL:{" "}
                                          <a
                                            href={r.source_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            onClick={(e) => e.stopPropagation()}
                                            className="text-cyan-400 hover:underline inline-flex items-center gap-1 font-mono text-[11px]"
                                          >
                                            {r.source_url}
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        </p>
                                      )}
                                      {!r.found && (
                                        <p className="text-[11px] text-slate-400 pt-1 border-t border-white/5">
                                          Tip: Improving your Google Business Profile and local keywords helps capture this query.
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="p-4 rounded-xl bg-slate-800/60 border border-white/5 space-y-3">
                                    <p className="font-semibold text-slate-200">Search Diagnostic Overview</p>
                                    <div className="space-y-2 text-slate-300">
                                      <p>
                                        Audited Channel:{" "}
                                        <strong className="text-white">
                                          {r.channel === "google" ? "Google Search" : "AI Search Engine"}
                                        </strong>
                                      </p>
                                      <p>
                                        Search Query:{" "}
                                        <strong className="text-white">"{r.prompt}"</strong>
                                      </p>
                                      <p>
                                        Query Category:{" "}
                                        <span className="capitalize px-1.5 py-0.5 rounded text-[10px] bg-slate-900 text-slate-300 border border-white/10">
                                          {r.category || "generic"}
                                        </span>
                                      </p>
                                      <p className="text-[11px] text-slate-400 pt-2 border-t border-white/5">
                                        {r.found
                                          ? `Your business was successfully matched and ranked for this query at position #${r.rank}.`
                                          : `Your business was not found in the Top 50 results for this search query.`}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              </motion.div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
