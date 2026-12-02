"use client";

import { useState } from "react";
import {
  RefreshCw,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  Bot,
  Lock,
  ArrowRight,
  ArrowLeft,
  Layers,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { PromptItem, PromptCategory, BusinessProfile } from "@/lib/types";
import { Btn, PageIntro, Pill, Section } from "./AppShell";
import { cn } from "@/lib/utils";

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

const CATEGORY_LABELS: Record<PromptCategory, string> = {
  generic: "Generic Discovery",
  location: "Location & Area",
  product_service: "Product & Service",
  intent_problem: "Intent & Problem",
  comparison_quality: "Comparison & Quality",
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
    setEditText("");
    toast.success("Query updated");
  };

  const deletePrompt = (id: string) => {
    setPrompts((prev) => prev.filter((p) => p.id !== id));
    toast.success("Query removed");
  };

  const addPrompt = () => {
    if (!newPromptText.trim()) return;
    const newId = `p_custom_${Date.now()}`;
    const newItem: PromptItem = {
      id: newId,
      text: newPromptText.trim(),
      category: newPromptCat,
    };
    setPrompts((prev) => [newItem, ...prev]);
    setNewPromptText("");
    setIsAddingPrompt(false);
    toast.success("Custom query added");
  };

  const toggleChannel = (channelKey: string) => {
    if (channelKey !== "google" && channelKey !== "ai_proxy") return;
    if (selectedChannels.includes(channelKey)) {
      if (selectedChannels.length === 1) {
        toast.error("At least one search channel must remain active.");
        return;
      }
      setSelectedChannels((prev) => prev.filter((c) => c !== channelKey));
    } else {
      setSelectedChannels((prev) => [...prev, channelKey]);
    }
  };

  const filteredPrompts =
    categoryFilter === "all"
      ? prompts
      : prompts.filter((p) => p.category === categoryFilter);

  return (
    <div>
      <PageIntro
        kicker="Step 03 · Customer prompts"
        title={
          <>
            {prompts.length} questions your
            <br />
            <em className="text-signal">customers</em> ask
          </>
        }
      >
        Generated for <b className="text-foreground">{profile.business_name}</b> in{" "}
        <b className="text-foreground">
          {profile.location?.city || profile.location?.country || "your market"}
        </b>
        . Brand names are omitted from search queries so benchmark results represent genuine market
        discovery.
      </PageIntro>

      <div className="space-y-6">
        {/* Top 2 Cards: Scan Depth & Search Channels */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Scan Depth Section */}
          <Section
            icon={<Layers className="h-4 w-4" />}
            title="Scan depth"
            right={
              <Pill tone="accent">
                {depth === "deep" ? "Deep · Top 50" : "Quick · Top 10"}
              </Pill>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                [
                  "quick",
                  "Quick scan",
                  "Page 1 (Top 10). Fast baseline check.",
                  Zap,
                ] as const,
                [
                  "deep",
                  "Deep scan",
                  "Pages 1–5 (Top 50). Full ranking depth.",
                  Layers,
                ] as const,
              ].map(([val, title, desc, Icon]) => {
                const isSelected = depth === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDepth(val)}
                    className={cn(
                      "rounded-xl border border-border p-4 text-left lift cursor-pointer transition-all",
                      isSelected
                        ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 shadow-xs"
                        : "bg-card hover:bg-muted"
                    )}
                  >
                    <Icon className="mb-2 h-4 w-4 text-signal" />
                    <b className="text-sm block">{title}</b>
                    <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* Search Channels Section */}
          <Section
            icon={<Bot className="h-4 w-4" />}
            title="Search channels"
            right={
              <span className="font-mono text-xs text-muted-foreground font-semibold">
                {selectedChannels.length} active
              </span>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  ["google", "Google Search", "Places 3-pack + organic", true],
                  ["ai_proxy", "AI Search", "Live ChatGPT & Gemini citations", true],
                  ["chatgpt_direct", "ChatGPT Direct", "Coming soon", false],
                  ["claude_direct", "Claude Direct", "Coming soon", false],
                ] as [string, string, string, boolean][]
              ).map(([key, title, desc, available]) => {
                const isActive = selectedChannels.includes(key);
                return (
                  <div
                    key={key}
                    onClick={() => available && toggleChannel(key)}
                    className={cn(
                      "rounded-xl border-[1.5px] p-3 transition-transform cursor-pointer select-none",
                      available && isActive
                        ? "border-foreground bg-accent-soft text-accent-strong hover:-rotate-1 shadow-xs"
                        : available
                        ? "border-border bg-card text-muted-foreground hover:bg-muted"
                        : "border-dashed border-border/80 text-muted-foreground/60 cursor-not-allowed opacity-60"
                    )}
                  >
                    <div className="flex items-center justify-between text-sm font-semibold">
                      <span>{title}</span>
                      {!available ? (
                        <Lock className="h-3 w-3" />
                      ) : isActive ? (
                        <Check className="h-3 w-3 text-accent-strong" />
                      ) : null}
                    </div>
                    <p className="text-xs opacity-75 mt-0.5">{desc}</p>
                  </div>
                );
              })}
            </div>
          </Section>
        </div>

        {/* Prompts Management Box */}
        <div className="ink-card rise p-4 sm:p-5">
          {/* Toolbar */}
          <div className="mb-4 flex flex-col gap-3">
            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={cn(
                  "rounded-full border border-border px-3 py-1 text-xs font-medium transition-all hover:-translate-y-0.5 cursor-pointer",
                  categoryFilter === "all"
                    ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 font-semibold"
                    : "bg-card hover:bg-muted"
                )}
              >
                All <span className="font-mono opacity-70">({prompts.length})</span>
              </button>

              {(
                [
                  "generic",
                  "location",
                  "product_service",
                  "intent_problem",
                  "comparison_quality",
                ] as PromptCategory[]
              ).map((cat) => {
                const count = prompts.filter((p) => p.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      "rounded-full border border-border px-3 py-1 text-xs font-medium transition-all hover:-translate-y-0.5 cursor-pointer",
                      categoryFilter === cat
                        ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 font-semibold"
                        : "bg-card hover:bg-muted"
                    )}
                  >
                    {CATEGORY_LABELS[cat] || cat}{" "}
                    <span className="font-mono opacity-70">({count})</span>
                  </button>
                );
              })}
            </div>

            {/* Right Tools */}
            <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap border-t border-dashed border-border/70 pt-3 sm:border-0 sm:pt-0">
              {setPromptCount && (
                <div className="flex rounded-full border border-border p-0.5 font-mono text-xs bg-background">
                  {[20, 35, 50].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={isRegenerating}
                      onClick={() => {
                        setPromptCount(n);
                        onRegenerate(n);
                      }}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 cursor-pointer transition-all",
                        promptCount === n &&
                          "bg-accent-soft text-accent-strong ring-1 ring-accent/40 font-bold"
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingPrompt(!isAddingPrompt)}
                  className="flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs hover:bg-muted transition-all cursor-pointer font-medium"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Query</span>
                </button>

                <button
                  type="button"
                  disabled={isRegenerating}
                  onClick={() => onRegenerate(promptCount)}
                  className="group flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs hover:bg-muted transition-all cursor-pointer font-medium disabled:opacity-50"
                >
                  <RefreshCw
                    className={cn(
                      "h-3 w-3 transition-transform duration-500",
                      isRegenerating ? "animate-spin" : "group-hover:rotate-180"
                    )}
                  />
                  <span>{isRegenerating ? "Refreshing..." : "Regenerate"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Add Query Inline Input */}
          {isAddingPrompt && (
            <div className="mb-4 p-3 rounded-xl border border-dashed border-border bg-background space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  value={newPromptText}
                  onChange={(e) => setNewPromptText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addPrompt()}
                  placeholder="e.g. best enterprise ai app development companies in ahmedabad"
                  className="w-full sm:flex-1 rounded-lg border border-border bg-card px-3 py-2 sm:py-1.5 text-xs outline-none focus:border-foreground"
                  autoFocus
                />
                <div className="flex items-center gap-2">
                  <select
                    value={newPromptCat}
                    onChange={(e) => setNewPromptCat(e.target.value as PromptCategory)}
                    className="flex-1 sm:flex-initial rounded-lg border border-border bg-card px-2.5 py-2 sm:py-1.5 text-xs outline-none"
                  >
                    <option value="generic">Generic Discovery</option>
                    <option value="location">Location &amp; Area</option>
                    <option value="product_service">Product &amp; Service</option>
                    <option value="intent_problem">Intent &amp; Problem</option>
                    <option value="comparison_quality">Comparison &amp; Quality</option>
                  </select>
                  <button
                    type="button"
                    onClick={addPrompt}
                    className="rounded-lg bg-accent text-accent-foreground px-3 py-2 sm:py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingPrompt(false)}
                    className="rounded-lg border border-border px-2.5 py-2 sm:py-1.5 text-xs hover:bg-muted cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Queries List */}
          <ul className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {filteredPrompts.map((p, i) => (
              <li
                key={p.id}
                className="rise group grid grid-cols-[auto_minmax(0,1fr)_auto] items-start sm:items-center gap-2.5 sm:gap-3 rounded-lg border border-border bg-background px-3 py-2.5 transition-all hover:border-foreground hover:bg-card sm:hover:pl-5"
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
              >
                <span className="font-mono text-xs text-muted-foreground w-6 pt-0.5 sm:pt-0">
                  #{String(i + 1).padStart(2, "0")}
                </span>

                <div className="flex min-w-0 flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <span className="w-fit shrink-0 rounded-full bg-muted px-2 py-0.5 font-mono text-[9px] sm:text-[10px] uppercase text-muted-foreground">
                    {CATEGORY_LABELS[p.category] || p.category}
                  </span>

                  {editingId === p.id ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEdit(p.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        className="w-full rounded border border-border bg-card px-2.5 py-1 text-xs outline-none focus:border-foreground"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => saveEdit(p.id)}
                        className="p-1 rounded bg-accent text-accent-foreground shrink-0"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1 rounded border border-border hover:bg-muted shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="break-words sm:truncate text-xs sm:text-sm font-medium text-foreground">
                      “{p.text}”
                    </span>
                  )}
                </div>

                <span className="flex gap-1 opacity-90 sm:opacity-60 transition-opacity sm:group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label="Edit query"
                    onClick={() => startEdit(p)}
                    className="rounded p-1 hover:bg-muted cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete query"
                    onClick={() => deletePrompt(p.id)}
                    className="rounded p-1 hover:bg-destructive/10 text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Navigation Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
          <Btn variant="ghost" onClick={onBack} className="w-full sm:w-auto">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to profile</span>
          </Btn>

          <Btn
            variant="signal"
            onClick={onStartScan}
            disabled={prompts.length === 0 || selectedChannels.length === 0}
            className="w-full sm:w-auto"
          >
            <span>Start visibility scan ({prompts.length})</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Btn>
        </div>
      </div>
    </div>
  );
}
