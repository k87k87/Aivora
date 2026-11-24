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
  ShieldCheck,
  Search,
  Bot,
  Lock,
  ArrowRight,
  ArrowLeft,
  Sliders,
  Filter,
  CheckCircle,
  Copy,
  MapPin,
  Compass,
} from "lucide-react";
import { toast } from "sonner";
import { PromptItem, PromptCategory, BusinessInput } from "@/lib/types";

interface StepPromptsProps {
  business: BusinessInput;
  prompts: PromptItem[];
  setPrompts: React.Dispatch<React.SetStateAction<PromptItem[]>>;
  selectedChannels: string[];
  setSelectedChannels: React.Dispatch<React.SetStateAction<string[]>>;
  onBack: () => void;
  onStartScan: () => void;
  onRegenerate: () => void;
  isRegenerating: boolean;
}

const CATEGORY_META: Record<
  PromptCategory,
  { label: string; color: string; badgeClass: string; borderClass: string }
> = {
  generic: {
    label: "Generic Industry",
    color: "#38BDF8", // sky
    badgeClass: "bg-sky-500/10 text-sky-300 border-sky-500/20",
    borderClass: "border-sky-500/30",
  },
  location: {
    label: "Location & Area",
    color: "#34D399", // emerald
    badgeClass: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
    borderClass: "border-emerald-500/30",
  },
  product: {
    label: "Product / Specialty",
    color: "#C084FC", // purple
    badgeClass: "bg-purple-500/10 text-purple-300 border-purple-500/20",
    borderClass: "border-purple-500/30",
  },
  intent: {
    label: "High Intent & Purpose",
    color: "#FBBF24", // amber
    badgeClass: "bg-amber-500/10 text-amber-300 border-amber-500/20",
    borderClass: "border-amber-500/30",
  },
};

export default function StepPrompts({
  business,
  prompts,
  setPrompts,
  selectedChannels,
  setSelectedChannels,
  onBack,
  onStartScan,
  onRegenerate,
  isRegenerating,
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
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const deletePrompt = (id: string) => {
    setPrompts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAddPrompt = () => {
    if (!newPromptText.trim()) return;
    const newId = `custom_${Date.now()}`;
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
  };

  const handleCopyPrompt = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Prompt copied to clipboard!");
  };

  const toggleChannel = (channelId: string) => {
    if (selectedChannels.includes(channelId)) {
      if (selectedChannels.length > 1) {
        setSelectedChannels(selectedChannels.filter((c) => c !== channelId));
      }
    } else {
      setSelectedChannels([...selectedChannels, channelId]);
    }
  };

  // Group prompts by category
  const categories: PromptCategory[] = ["generic", "location", "product", "intent"];

  // Category counts
  const genericCount = prompts.filter((p) => p.category === "generic").length;
  const locationCount = prompts.filter((p) => p.category === "location").length;
  const productCount = prompts.filter((p) => p.category === "product").length;
  const intentCount = prompts.filter((p) => p.category === "intent").length;

  // Filtered prompts
  const filteredPrompts = prompts.filter((p) => {
    if (categoryFilter !== "all" && p.category !== categoryFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      return p.text.toLowerCase().includes(searchQuery.toLowerCase().trim());
    }
    return true;
  });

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
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs font-semibold mb-3">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          Step 2 &bull; Customer Search Prompts Collection
        </div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-white">
          Review Customer Prompts ({prompts.length} Prompts Collected)
        </h1>
        <p className="text-slate-400 mt-2 text-sm sm:text-base max-w-2xl mx-auto">
          We generated a comprehensive set of real customer search queries across{" "}
          <strong className="text-slate-200">Google Search, ChatGPT, and Claude</strong> styles tailored for{" "}
          <strong className="text-slate-200">{business.city}, {business.country}</strong>.
        </p>

        {/* Omnichannel & Safety Badges */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs">
            <Bot className="w-3.5 h-3.5 text-cyan-400" />
            <span>Google Local + ChatGPT Conversational + Claude Analytical Queries</span>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Business name strictly omitted</span>
          </div>
        </div>
      </div>

      {/* Prompts Section */}
      <div className="glass-panel p-6 sm:p-8 rounded-2xl shadow-xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-heading text-lg font-semibold text-white flex items-center gap-2">
              <span>Collected Customer Prompts</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                {prompts.length} total
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Filter by category, search keywords, edit wording, or add custom searches.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsAddingPrompt(!isAddingPrompt)}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-cyan-400" />
              <span>Add Custom Prompt</span>
            </button>
            <button
              onClick={onRegenerate}
              disabled={isRegenerating}
              className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-xs font-medium text-indigo-300 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? "animate-spin" : ""}`} />
              <span>{isRegenerating ? "Refreshing..." : "Regenerate Prompts"}</span>
            </button>
          </div>
        </div>

        {/* Filter and Search Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${categoryFilter === "all"
                ? "bg-white/15 text-white shadow-sm border border-white/20"
                : "bg-slate-900/60 border border-white/5 text-slate-400 hover:text-white"
                }`}
            >
              All ({prompts.length})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter("generic")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${categoryFilter === "generic"
                ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                : "bg-slate-900/60 border border-white/5 text-slate-400 hover:text-sky-300"
                }`}
            >
              Generic ({genericCount})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter("location")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${categoryFilter === "location"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                : "bg-slate-900/60 border border-white/5 text-slate-400 hover:text-emerald-300"
                }`}
            >
              Location ({locationCount})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter("product")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${categoryFilter === "product"
                ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                : "bg-slate-900/60 border border-white/5 text-slate-400 hover:text-purple-300"
                }`}
            >
              Product ({productCount})
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter("intent")}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${categoryFilter === "intent"
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "bg-slate-900/60 border border-white/5 text-slate-400 hover:text-amber-300"
                }`}
            >
              Intent ({intentCount})
            </button>
          </div>

          {/* Search filter input */}
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search prompts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-900/90 border border-white/10 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Add custom prompt inline form */}
        <AnimatePresence>
          {isAddingPrompt && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="p-4 rounded-xl bg-slate-900/90 border border-indigo-500/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">New Custom Search Prompt</span>
                <button
                  onClick={() => setIsAddingPrompt(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  placeholder="e.g. Best late night coffee spots with parking in Ahmedabad"
                  value={newPromptText}
                  onChange={(e) => setNewPromptText(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
                <select
                  value={newPromptCat}
                  onChange={(e) => setNewPromptCat(e.target.value as PromptCategory)}
                  className="px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-xs text-white focus:outline-none"
                >
                  <option value="generic">Generic</option>
                  <option value="location">Location</option>
                  <option value="product">Product</option>
                  <option value="intent">Intent</option>
                </select>
                <button
                  onClick={handleAddPrompt}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition-all"
                >
                  Add Prompt
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Prompts Grid */}
        <div className="max-h-[540px] overflow-y-auto pr-2 space-y-6 custom-scrollbar">
          {categories.map((cat) => {
            const catPrompts = filteredPrompts.filter((p) => p.category === cat);
            if (catPrompts.length === 0) return null;
            const meta = CATEGORY_META[cat];

            return (
              <div key={cat} className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border uppercase tracking-wider ${meta.badgeClass}`}>
                    {meta.label} ({catPrompts.length})
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {catPrompts.map((p, pIdx) => {
                    const isEditing = editingId === p.id;
                    const wordCount = p.text.trim().split(/\s+/).length;

                    return (
                      <motion.div
                        key={p.id}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className={`group relative overflow-hidden p-3.5 sm:p-4 rounded-xl border border-white/10 hover:border-cyan-500/40 bg-gradient-to-r from-slate-900/90 via-slate-900/70 to-slate-900/90 hover:from-slate-900 hover:to-slate-850 hover:shadow-lg hover:shadow-cyan-500/10 transition-all duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cat === "generic"
                          ? "border-l-4 border-l-sky-400"
                          : cat === "location"
                            ? "border-l-4 border-l-emerald-400"
                            : cat === "product"
                              ? "border-l-4 border-l-purple-400"
                              : "border-l-4 border-l-amber-400"
                          } ${isEditing ? "ring-2 ring-cyan-500/30 border-cyan-400" : ""}`}
                      >
                        {/* Top subtle highlight shimmer on hover */}
                        <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-400/0 group-hover:via-cyan-400/50 to-transparent transition-all duration-500 pointer-events-none" />

                        {isEditing ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              type="text"
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              className="flex-1 px-3 py-1.5 bg-slate-800 border border-cyan-400 rounded-lg text-xs text-white focus:outline-none"
                              autoFocus
                            />
                            <button
                              onClick={() => saveEdit(p.id)}
                              className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors"
                              title="Save"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={cancelEdit}
                              className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 transition-colors"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            {/* Left Query Area */}
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              {/* Category Icon Badge & Number */}
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <div
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center border shadow-inner transition-transform group-hover:scale-105 ${meta.badgeClass}`}
                                >
                                  {cat === "generic" && <Search className="w-3.5 h-3.5 text-sky-400" />}
                                  {cat === "location" && <MapPin className="w-3.5 h-3.5 text-emerald-400" />}
                                  {cat === "product" && <Sparkles className="w-3.5 h-3.5 text-purple-400" />}
                                  {cat === "intent" && <Compass className="w-3.5 h-3.5 text-amber-400" />}
                                </div>
                              </div>

                              {/* Prompt text */}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs sm:text-sm text-slate-100 group-hover:text-white font-medium transition-colors leading-relaxed">
                                  <span className="text-cyan-400/80 mr-0.5 font-serif"></span>
                                  {p.text}
                                  <span className="text-cyan-400/80 ml-0.5 font-serif"></span>
                                </p>
                              </div>

                            </div>

                            {/* Right Action Island: Copy, Edit, Delete */}
                            <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0 bg-slate-950/70 border border-white/5 p-1 rounded-xl shadow-sm">
                              <button
                                onClick={() => handleCopyPrompt(p.text)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-cyan-500/20 text-slate-400 hover:text-cyan-300 border border-white/5 transition-all active:scale-95 text-[11px] font-medium"
                                title="Copy prompt text"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Copy</span>
                              </button>

                              <button
                                onClick={() => startEdit(p)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-white/15 text-slate-400 hover:text-white border border-white/5 transition-all active:scale-95 text-[11px] font-medium"
                                title="Edit prompt"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Edit</span>
                              </button>

                              <button
                                onClick={() => deletePrompt(p.id)}
                                className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-white/5 transition-all active:scale-95"
                                title="Delete prompt"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {filteredPrompts.length === 0 && (
            <div className="py-12 text-center text-xs text-slate-500">
              No prompts match your current filter. Try selecting "All" or clearing the search query.
            </div>
          )}
        </div>
      </div>

      {/* Channel Selection Cards */}
      <div className="glass-panel p-6 sm:p-8 rounded-2xl shadow-xl space-y-4">
        <div>
          <h2 className="font-heading text-lg font-semibold text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-400" />
            Select Search Channels to Benchmark
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Choose which search engines and AI assistants to benchmark your business on.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          {/* Channel 1: Google Search (Serper) */}
          <div
            onClick={() => toggleChannel("google")}
            className={`p-4 rounded-xl border transition-all duration-300 cursor-pointer select-none group relative overflow-hidden ${selectedChannels.includes("google")
              ? "bg-gradient-to-b from-indigo-950/60 to-slate-900/90 border-emerald-500/50 shadow-lg shadow-emerald-500/15 -translate-y-1"
              : "bg-slate-900/40 border-white/10 opacity-70 hover:opacity-100 hover:border-white/20 hover:-translate-y-0.5"
              }`}
          >
            <div className="flex items-center justify-between mb-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Search className="w-4 h-4 text-emerald-400" />
              </div>
              <span
                className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] transition-all ${selectedChannels.includes("google")
                  ? "bg-emerald-500 border-emerald-400 text-black font-bold shadow-md shadow-emerald-500/30 scale-105"
                  : "border-slate-600 bg-slate-800/50"
                  }`}
              >
                {selectedChannels.includes("google") && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
            </div>
            <h3 className="font-semibold text-sm text-white group-hover:text-emerald-300 transition-colors">
              Google Search
            </h3>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">
              Local 3-Pack (Maps) &amp; Organic SERP Rankings via Serper.
            </p>
            <div className="mt-3 flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="text-[10px] font-semibold text-emerald-300">
                Active Benchmark
              </span>
            </div>
          </div>

          {/* Channel 2: AI Search (Free Proxy) */}
          <div
            onClick={() => toggleChannel("ai_proxy")}
            className={`p-4 rounded-xl border transition-all duration-300 cursor-pointer select-none group relative overflow-hidden ${selectedChannels.includes("ai_proxy")
              ? "bg-gradient-to-b from-cyan-950/60 to-slate-900/90 border-cyan-500/50 shadow-lg shadow-cyan-500/15 -translate-y-1"
              : "bg-slate-900/40 border-white/10 opacity-70 hover:opacity-100 hover:border-white/20 hover:-translate-y-0.5"
              }`}
          >
            <div className="flex items-center justify-between mb-2.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Bot className="w-4 h-4 text-cyan-400" />
              </div>
              <span
                className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] transition-all ${selectedChannels.includes("ai_proxy")
                  ? "bg-cyan-500 border-cyan-400 text-black font-bold shadow-md shadow-cyan-500/30 scale-105"
                  : "border-slate-600 bg-slate-800/50"
                  }`}
              >
                {selectedChannels.includes("ai_proxy") && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
            </div>
            <h3 className="font-semibold text-sm text-white group-hover:text-cyan-300 transition-colors">
              AI Search (Gemini Proxy)
            </h3>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">
              Tavily web retrieval + Gemini recommendation synthesis.
            </p>
            <div className="mt-3 flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500" />
              </span>
              <span className="text-[10px] font-semibold text-cyan-300">
                Active Benchmark
              </span>
            </div>
          </div>

          {/* Channel 3: ChatGPT Search (Stub) */}
          <div className="p-4 rounded-xl border border-white/5 bg-slate-950/30 opacity-50 cursor-not-allowed select-none">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center">
                <Bot className="w-4 h-4 text-slate-400" />
              </div>
              <Lock className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <h3 className="font-semibold text-sm text-slate-400">ChatGPT Search</h3>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Direct OpenAI search adapter for plus/team citations.
            </p>
            <span className="inline-block mt-3 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400">
              Coming Soon (Paid API)
            </span>
          </div>

          {/* Channel 4: Claude Search (Stub) */}
          <div className="p-4 rounded-xl border border-white/5 bg-slate-950/30 opacity-50 cursor-not-allowed select-none">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-slate-400" />
              </div>
              <Lock className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <h3 className="font-semibold text-sm text-slate-400">Claude Search</h3>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Anthropic Claude direct web grounding adapter.
            </p>
            <span className="inline-block mt-3 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400">
              Coming Soon (Paid API)
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-2">
        <button
          onClick={onBack}
          className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-slate-300 hover:text-white transition-all flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Edit Business</span>
        </button>

        <button
          onClick={onStartScan}
          disabled={prompts.length === 0 || selectedChannels.length === 0}
          className="px-8 py-3.5 rounded-xl font-heading font-semibold text-sm text-white bg-gradient-to-r from-indigo-500 via-indigo-600 to-cyan-500 hover:from-indigo-400 hover:via-indigo-500 hover:to-cyan-400 shadow-lg shadow-indigo-500/25 transition-all flex items-center gap-2 shine-sweep cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>Scan All {prompts.length} Prompts</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}
