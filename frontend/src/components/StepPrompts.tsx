"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Search,
  Bot,
  Lock,
  ArrowRight,
  ArrowLeft,
  Filter,
  Coins,
  Layers,
  Zap,
  Copy,
  Info
} from "lucide-react";
import { toast } from "sonner";
import { PromptItem, PromptCategory, BusinessProfile } from "@/lib/types";

interface StepPromptsProps {
  profile: BusinessProfile;
  prompts: PromptItem[];
  setPrompts: React.Dispatch<React.SetStateAction<PromptItem[]>>;
  selectedChannels: string[];
  setSelectedChannels: React.Dispatch<React.SetStateAction<string[]>>;
  depth: "quick" | "deep";
  setDepth: (d: "quick" | "deep") => void;
  onBack: () => void;
  onStartScan: () => void;
  onRegenerate: (countOverride?: number) => void;
  isRegenerating: boolean;
  promptCount?: number;
  setPromptCount?: (c: number) => void;
}

const CATEGORY_META: Record<
  PromptCategory,
  { label: string; badgeClass: string }
> = {
  generic: {
    label: "Generic Discovery",
    badgeClass: "bg-sky-500/10 text-sky-300 border-sky-500/20",
  },
  location: {
    label: "Location & Area",
    badgeClass: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  },
  product_service: {
    label: "Product & Service",
    badgeClass: "bg-purple-500/10 text-purple-300 border-purple-500/20",
  },
  intent_problem: {
    label: "Intent & Problem",
    badgeClass: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  },
  comparison_quality: {
    label: "Comparison & Quality",
    badgeClass: "bg-indigo-500/10 text-indigo-300 border-indigo-500/20",
  },
};

export default function StepPrompts({
  profile,
  prompts,
  setPrompts,
  selectedChannels,
  setSelectedChannels,
  depth,
  setDepth,
  onBack,
  onStartScan,
  onRegenerate,
  isRegenerating,
  promptCount = 35,
  setPromptCount,
}: StepPromptsProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [newPromptText, setNewPromptText] = useState("");
  const [newPromptCat, setNewPromptCat] = useState<PromptCategory>("generic");
  const [isAddingPrompt, setIsAddingPrompt] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const startEdit = (p: PromptItem) => {
    setEditingId(p.id);
    setEditText(p.text);
  };

  const saveEdit = (id: string) => {
    if (!editText.trim()) return;
    setPrompts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: editText.trim() } : item))
    );
    setEditingId(null);
    toast.success("Query updated");
  };

  const deletePrompt = (id: string) => {
    if (prompts.length <= 1) {
      toast.error("At least one prompt is required.");
      return;
    }
    setPrompts((prev) => prev.filter((item) => item.id !== id));
    toast.success("Prompt removed");
  };

  const addCustomPrompt = () => {
    if (!newPromptText.trim()) return;
    const newId = `p_custom_${Date.now()}`;
    setPrompts((prev) => [
      ...prev,
      {
        id: newId,
        text: newPromptText.trim(),
        category: newPromptCat,
      },
    ]);
    setNewPromptText("");
    setIsAddingPrompt(false);
    toast.success("Custom prompt added");
  };

  const toggleChannel = (ch: string) => {
    if (ch === "chatgpt" || ch === "claude") {
      toast.info(`${ch === "chatgpt" ? "ChatGPT" : "Claude"} is coming soon.`);
      return;
    }
    if (selectedChannels.includes(ch)) {
      if (selectedChannels.length === 1) {
        toast.error("Select at least one channel.");
        return;
      }
      setSelectedChannels(selectedChannels.filter((c) => c !== ch));
    } else {
      setSelectedChannels([...selectedChannels, ch]);
    }
  };

  // Filter prompts
  const filteredPrompts = prompts.filter((p) => {
    const matchesCat = categoryFilter === "all" || p.category === categoryFilter;
    const matchesQuery = p.text.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const estimatedCredits = depth === "quick" ? prompts.length : prompts.length * 5;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="max-w-4xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          Step 3 • Customer Search Prompts Collection
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
          Review Customer Prompts ({prompts.length} Prompts)
        </h1>
        <p className="text-slate-400 text-xs md:text-sm max-w-xl mx-auto">
          Generated based on <strong className="text-white">{profile.business_name}</strong> in{" "}
          <strong className="text-white">{profile.location.city || profile.location.country}</strong>. All brand names strictly omitted for authentic discovery.
        </p>
      </div>

      {/* Settings Grid: Depth & Channels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Depth Toggle Card */}
        <div className="glass-panel p-4 md:p-5 rounded-2xl border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">Scan Depth</h3>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 font-semibold border border-cyan-500/20">
              {depth === "deep" ? "Deep Top 50" : "Quick Top 10"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDepth("quick")}
              className={`p-3 rounded-xl border text-left transition-all ${
                depth === "quick"
                  ? "bg-cyan-500/20 border-cyan-500/50 text-white shadow-lg shadow-cyan-500/10"
                  : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white hover:bg-slate-900"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold">Quick Scan</span>
                <Zap className="w-3 h-3 text-cyan-400" />
              </div>
              <p className="text-[11px] text-slate-400">Scans Page 1 (Top 10). Fast check consuming 1 credit/prompt.</p>
            </button>

            <button
              type="button"
              onClick={() => setDepth("deep")}
              className={`p-3 rounded-xl border text-left transition-all ${
                depth === "deep"
                  ? "bg-indigo-500/20 border-indigo-500/50 text-white shadow-lg shadow-indigo-500/10"
                  : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white hover:bg-slate-900"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold">Deep Scan (Default)</span>
                <Layers className="w-3 h-3 text-indigo-400" />
              </div>
              <p className="text-[11px] text-slate-400">Deep-scans Pages 1 to 5 (Top 50). Stops early on first match.</p>
            </button>
          </div>

          {/* Quota estimate notice */}
          <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-950/60 text-[11px] text-slate-400 border border-white/5">
            <Coins className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span>
              Estimated Serper Quota: <strong className="text-amber-300">~{estimatedCredits} credits max</strong>. (Stops paging at first match).
            </span>
          </div>
        </div>

        {/* Channel Selection Card */}
        <div className="glass-panel p-4 md:p-5 rounded-2xl border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-indigo-400" />
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">Search Channels</h3>
            </div>
            <span className="text-[11px] text-slate-400">
              {selectedChannels.length} active
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "google", label: "Google Search", sub: "Places + Organic", active: selectedChannels.includes("google") },
              { id: "ai_proxy", label: "AI Search", sub: "Tavily + Gemini", active: selectedChannels.includes("ai_proxy") },
              { id: "chatgpt", label: "ChatGPT", sub: "Coming soon", disabled: true },
              { id: "claude", label: "Claude", sub: "Coming soon", disabled: true }
            ].map((ch) => (
              <button
                key={ch.id}
                type="button"
                disabled={ch.disabled}
                onClick={() => toggleChannel(ch.id)}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  ch.disabled
                    ? "opacity-40 cursor-not-allowed bg-slate-900/30 border-white/5"
                    : ch.active
                    ? "bg-indigo-500/20 border-indigo-500/40 text-white"
                    : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{ch.label}</span>
                  {ch.disabled ? <Lock className="w-3 h-3 text-slate-500" /> : ch.active && <Check className="w-3 h-3 text-indigo-400" />}
                </div>
                <span className="text-[10px] text-slate-500">{ch.sub}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-950/60 text-[11px] text-slate-400 border border-white/5">
            <Info className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
            <span>AI Search queries 20 live citations and analyzes business naming.</span>
          </div>
        </div>
      </div>

      {/* Prompts Management Box */}
      <div className="glass-panel p-5 md:p-6 rounded-2xl border border-white/10 space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/5">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`text-xs px-2.5 py-1 rounded-lg transition-all ${
                categoryFilter === "all"
                  ? "bg-white text-black font-bold shadow"
                  : "bg-white/5 text-slate-400 hover:text-white"
              }`}
            >
              All ({prompts.length})
            </button>
            {(["generic", "location", "product_service", "intent_problem", "comparison_quality"] as PromptCategory[]).map((cat) => {
              const count = prompts.filter((p) => p.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`text-xs px-2.5 py-1 rounded-lg transition-all ${
                    categoryFilter === cat
                      ? "bg-indigo-600 text-white font-bold"
                      : "bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  {CATEGORY_META[cat]?.label || cat} ({count})
                </button>
              );
            })}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {setPromptCount && (
              <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-white/10 text-xs">
                {[20, 35, 50].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={isRegenerating}
                    onClick={() => {
                      setPromptCount(cnt);
                      onRegenerate(cnt);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
                      promptCount === cnt
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-white"
                    }`}
                    title={`Generate ${cnt} prompts`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsAddingPrompt(true)}
              className="text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-all flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom</span>
            </button>
            <button
              type="button"
              disabled={isRegenerating}
              onClick={() => onRegenerate(promptCount)}
              className="text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? "animate-spin" : ""}`} />
              <span>Regenerate ({promptCount})</span>
            </button>
          </div>
        </div>

        {/* Add Custom Prompt Modal / Panel */}
        {isAddingPrompt && (
          <div className="p-4 rounded-xl bg-slate-900 border border-indigo-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Add Custom Customer Search Query</span>
              <button type="button" onClick={() => setIsAddingPrompt(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={newPromptText}
              onChange={(e) => setNewPromptText(e.target.value)}
              placeholder="e.g. Best cloud consulting services near Downtown"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white text-xs md:text-sm focus:outline-none focus:border-indigo-500"
            />
            <div className="flex items-center justify-between">
              <select
                value={newPromptCat}
                onChange={(e) => setNewPromptCat(e.target.value as PromptCategory)}
                className="bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1 text-xs text-white"
              >
                <option value="generic">Generic Discovery</option>
                <option value="location">Location & Area</option>
                <option value="product_service">Product & Service</option>
                <option value="intent_problem">Intent & Problem</option>
                <option value="comparison_quality">Comparison & Quality</option>
              </select>
              <button
                type="button"
                onClick={addCustomPrompt}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
              >
                Add Query
              </button>
            </div>
          </div>
        )}

        {/* Prompts List */}
        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {filteredPrompts.map((p, index) => {
            const meta = CATEGORY_META[p.category] || CATEGORY_META.generic;
            const isEditing = editingId === p.id;

            return (
              <div
                key={p.id}
                className="p-3 rounded-xl bg-slate-900/60 border border-white/5 hover:border-white/10 transition-all flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="text-[11px] font-mono text-slate-500 flex-shrink-0">
                    #{index + 1}
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold border flex-shrink-0 ${meta.badgeClass}`}>
                    {meta.label}
                  </span>

                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEdit(p.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="flex-1 bg-slate-950 border border-indigo-500 rounded px-2 py-1 text-xs text-white focus:outline-none"
                    />
                  ) : (
                    <span className="text-xs md:text-sm text-slate-200 truncate font-medium">
                      "{p.text}"
                    </span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => saveEdit(p.id)}
                        className="p-1.5 rounded hover:bg-emerald-500/20 text-emerald-400"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1.5 rounded hover:bg-white/10 text-slate-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                        title="Edit text"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePrompt(p.id)}
                        className="p-1.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                        title="Delete query"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-slate-400 hover:text-white text-xs md:text-sm font-semibold transition-all flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Profile</span>
        </button>

        <button
          type="button"
          onClick={onStartScan}
          disabled={prompts.length === 0 || selectedChannels.length === 0}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 text-white font-heading font-bold text-xs md:text-sm shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center gap-2 disabled:opacity-50"
        >
          <span>Start Visibility Scan ({prompts.length} Queries)</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}
