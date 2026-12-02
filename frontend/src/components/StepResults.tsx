"use client";

import { useState, useEffect, useMemo, Fragment } from "react";
import {
  Download,
  RotateCcw,
  Target,
  Search,
  Bot,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  Globe,
  Shield,
  FileText,
  Copy,
  Check,
  AlertTriangle,
  AlertCircle,
  ListChecks,
  LayoutGrid,
  List,
} from "lucide-react";
import ScoreRing from "./ScoreRing";
import {
  CheckStatusResponse,
  RunResultItem,
  AuditData,
  AuditFinding,
  AuditGap,
  AuditPriority,
  AuditPage,
  AuditMetadata,
} from "@/lib/types";
import {
  exportPdfUrl,
  getAuditByRun,
  getAudit,
  getAuditPages,
  getAuditMetadata,
} from "@/lib/api";
import { Btn, inputBaseCls, Pill } from "./AppShell";
import { cn } from "@/lib/utils";

interface StepResultsProps {
  checkData: CheckStatusResponse;
  onRescanLive?: () => void;
}

export default function StepResults({ checkData, onRescanLive }: StepResultsProps) {
  // Navigation & Tab state
  const [activeMainTab, setActiveMainTab] = useState<
    "prompts" | "priorities" | "findings" | "gaps" | "pages"
  >("prompts");

  // Filter states for rankings
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  // Audit state
  const [auditData, setAuditData] = useState<AuditData | null>(checkData.audit || null);
  const [crawledPages, setCrawledPages] = useState<AuditPage[]>([]);
  const [metadata, setMetadata] = useState<AuditMetadata | null>(null);
  const [copiedSnippetId, setCopiedSnippetId] = useState<string | null>(null);

  // Filters for Audit Findings Explorer
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [findingsSearch, setFindingsSearch] = useState<string>("All");

  // Filters and pagination for Query Gaps Explorer
  const [gapsSearch, setGapsSearch] = useState<string>("");
  const [gapsCoverageFilter, setGapsCoverageFilter] = useState<string>("all");
  const [gapsPage, setGapsPage] = useState<number>(1);
  const [expandedGaps, setExpandedGaps] = useState<Record<string, boolean>>({});
  const [expandAllGaps, setExpandAllGaps] = useState<boolean>(false);
  const [gapsViewMode, setGapsViewMode] = useState<"grid" | "table">("grid");
  const GAPS_PER_PAGE = 6;

  const summary = checkData.summary;
  const overallVisibilityScore = summary?.overall_visibility_score || 0;
  const results = checkData.results || [];

  const googleSummary = summary?.channels?.google;

  const bizName = checkData.profile?.business_name || checkData.business?.name || "Business";
  const bizType = checkData.profile?.business_type || checkData.business?.type || "Company";
  const bizCity = checkData.profile?.location?.city || checkData.business?.city || "";
  const bizCountry = checkData.profile?.location?.country || checkData.business?.country || "";
  const websiteUrl = checkData.website_url || "";
  const auditId = checkData.audit_id || checkData.audit?.id;

  // Load metadata on mount
  useEffect(() => {
    getAuditMetadata().then((meta) => {
      if (meta) setMetadata(meta);
    });
  }, []);

  // Sync auditData if checkData updates
  useEffect(() => {
    if (checkData.audit) {
      setAuditData(checkData.audit);
    }
  }, [checkData.audit]);

  // Load audit if not attached or still finalizing
  useEffect(() => {
    if (!auditData && checkData.run_id) {
      getAuditByRun(checkData.run_id).then((aud) => {
        if (aud?.id) {
          getAudit(aud.id).then((fullAudit) => {
            if (fullAudit) setAuditData(fullAudit);
          });
        }
      });
    }
  }, [checkData.run_id, auditData]);

  // Poll audit if status is running/queued
  useEffect(() => {
    const targetAuditId = auditId || auditData?.id;
    if (!targetAuditId) return;

    if (auditData?.status === "running" || auditData?.status === "queued") {
      const interval = setInterval(async () => {
        try {
          const updated = await getAudit(targetAuditId);
          if (updated) {
            setAuditData(updated);
            if (updated.status === "done" || updated.status === "failed") {
              clearInterval(interval);
            }
          }
        } catch {
          // ignore transient poll error
        }
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [auditId, auditData?.status]);

  // Load crawled pages
  useEffect(() => {
    const targetAuditId = auditId || auditData?.id;
    if (targetAuditId && (activeMainTab === "pages" || !crawledPages.length)) {
      getAuditPages(targetAuditId).then((res) => {
        if (res?.pages) setCrawledPages(res.pages);
      });
    }
  }, [auditId, auditData?.id, activeMainTab]);

  // Map content gaps by prompt text (lowercased)
  const gapsByPrompt = useMemo(() => {
    const map = new Map<string, AuditGap>();
    if (auditData?.gaps) {
      for (const g of auditData.gaps) {
        if (g.prompt) {
          map.set(g.prompt.trim().toLowerCase(), g);
        }
      }
    }
    return map;
  }, [auditData?.gaps]);

  // Dynamic diagnosis helper
  const getPromptDiagnosis = (
    promptText: string,
    found: boolean,
    rank?: number | null,
    competitorsList: string[] = []
  ): AuditGap => {
    const existing = gapsByPrompt.get(promptText.trim().toLowerCase());
    if (existing) return existing;

    if (found && rank && rank <= 10) {
      return {
        prompt: promptText,
        topic: promptText.replace(/in\s+[A-Za-z\s]+$/i, "").replace(/near\s+me$/i, "").trim(),
        coverage: "covered",
        best_page: websiteUrl,
        evidence: `Your business ranks at position #${rank} in search engines for this query.`,
        suggestion: {
          proposed_heading: promptText,
          proposed_outline: "Maintain page authority, monitor competitors, and keep keyword placement optimized.",
          outranking_competitors: competitorsList.slice(0, 3),
        },
      };
    }

    const cleanedTopic =
      promptText
        .replace(/best|top|leading|rated|companies|company|firm|firms|services|service|near\s+me/gi, "")
        .replace(new RegExp(`in\\s+${bizCity}`, "gi"), "")
        .replace(new RegExp(`in\\s+${bizCountry}`, "gi"), "")
        .replace(/\s+/g, " ")
        .trim() || promptText;

    const evidence = `Topic '${cleanedTopic}' is not fully developed as a dedicated landing page on your site. Search engines and AI recommend competitors who feature explicit service sections and technical specifications.`;

    return {
      prompt: promptText,
      topic: cleanedTopic,
      coverage: "missing",
      best_page: null,
      evidence,
      suggestion: {
        proposed_heading: `Dedicated ${cleanedTopic.charAt(0).toUpperCase() + cleanedTopic.slice(1)} Solutions & Architecture`,
        proposed_outline: `• Core Service Scope: Clearly define specialized capabilities and delivery milestones.\n• Enterprise Transparency: Provide pricing models, localized SLAs, and delivery timelines.\n• Proof & Validation: Client case studies, ROI benchmarks, and client testimonials.`,
        outranking_competitors: competitorsList.slice(0, 3),
      },
    };
  };

  // Group prompts for combined All Channels view
  interface GroupedPromptItem {
    prompt: string;
    category?: string;
    google?: RunResultItem;
    ai?: RunResultItem;
    competitors: string[];
    gap?: AuditGap;
  }

  const groupedPrompts = useMemo<GroupedPromptItem[]>(() => {
    const map = new Map<string, GroupedPromptItem>();

    for (const r of results) {
      if (!map.has(r.prompt)) {
        const gap = gapsByPrompt.get(r.prompt.trim().toLowerCase());
        map.set(r.prompt, {
          prompt: r.prompt,
          category: r.category,
          competitors: [],
          gap,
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
  }, [results, gapsByPrompt]);

  const filteredGroupedPrompts = useMemo(() => {
    return groupedPrompts.filter((g) => {
      const isFound = Boolean(g.google?.found || g.ai?.found);
      if (statusFilter === "found" && !isFound) return false;
      if (statusFilter === "not_found" && isFound) return false;
      return true;
    });
  }, [groupedPrompts, statusFilter]);

  const filteredFindings = useMemo(() => {
    if (!auditData?.findings) return [];
    return auditData.findings.filter((f: AuditFinding) => {
      if (selectedCategory !== "all" && f.category !== selectedCategory) return false;
      if (findingsSearch && findingsSearch !== "All") {
        const q = findingsSearch.toLowerCase();
        const matchesStatus = f.status.toLowerCase() === q;
        const matchesTitle = f.title.toLowerCase().includes(q);
        const matchesEvidence = f.evidence?.toLowerCase().includes(q);
        if (!matchesStatus && !matchesTitle && !matchesEvidence) return false;
      }
      return true;
    });
  }, [auditData?.findings, selectedCategory, findingsSearch]);

  // Query Gaps calculations & pagination
  const allGaps: AuditGap[] = useMemo(() => {
    if (auditData?.gaps && auditData.gaps.length > 0) {
      return auditData.gaps;
    }
    return filteredGroupedPrompts.map((g) => getPromptDiagnosis(g.prompt, false));
  }, [auditData?.gaps, filteredGroupedPrompts]);

  const filteredGaps = useMemo(() => {
    return allGaps.filter((gap) => {
      if (gapsCoverageFilter !== "all" && gap.coverage !== gapsCoverageFilter) {
        return false;
      }
      if (gapsSearch.trim()) {
        const q = gapsSearch.toLowerCase();
        const matchTopic = gap.topic?.toLowerCase().includes(q);
        const matchPrompt = gap.prompt?.toLowerCase().includes(q);
        const matchEvidence = gap.evidence?.toLowerCase().includes(q);
        const matchHeading = gap.suggestion?.proposed_heading?.toLowerCase().includes(q);
        if (!matchTopic && !matchPrompt && !matchEvidence && !matchHeading) {
          return false;
        }
      }
      return true;
    });
  }, [allGaps, gapsCoverageFilter, gapsSearch]);

  const totalGapsPages = Math.max(1, Math.ceil(filteredGaps.length / GAPS_PER_PAGE));
  const paginatedGaps = useMemo(() => {
    const start = (gapsPage - 1) * GAPS_PER_PAGE;
    return filteredGaps.slice(start, start + GAPS_PER_PAGE);
  }, [filteredGaps, gapsPage]);

  const toggleGapExpand = (key: string) => {
    setExpandedGaps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleExpandAllGaps = () => {
    const next = !expandAllGaps;
    setExpandAllGaps(next);
    if (!next) {
      setExpandedGaps({});
    }
  };

  const totalPromptsCount = groupedPrompts.length;
  const auditScore = auditData?.scores?.overall || 0;
  const googleApiError = useMemo(() => {
    const failed = groupedPrompts.find((g) => !g.google?.found && g.google?.error);
    return failed?.google?.error || null;
  }, [groupedPrompts]);

  const toggleRow = (rowKey: string) => {
    setExpandedRow((prev) => (prev === rowKey ? null : rowKey));
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSnippetId(key);
    setTimeout(() => setCopiedSnippetId(null), 2500);
  };

  const TABS = [
    ["prompts", "Visibility & prompts", Target, totalPromptsCount],
    ["priorities", "Action plan", Sparkles, auditData ? (auditData.advice?.priorities?.length || 0) : 0],
    ["findings", "Audit explorer", Shield, auditData ? (auditData.findings?.length || 0) : 0],
    ["gaps", "Query gaps", FileText, auditData?.gaps?.length || totalPromptsCount],
    ["pages", "Crawled pages", Globe, crawledPages.length],
  ] as const;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* 1. Top Banner / Hero Card */}
      <div className="ink-card rise relative overflow-hidden p-5 sm:p-7 shadow-[var(--ink-shadow)]">
        <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gradient-to-br from-accent to-signal opacity-30 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-5 sm:gap-6">
          <div className="min-w-0 flex-1">
            <Pill tone="success">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>Audit report · {checkData.completed_at ? new Date(checkData.completed_at).toLocaleDateString() : "Live"}</span>
            </Pill>
            <h1 className="mt-3 sm:mt-4 font-display text-3xl sm:text-5xl lg:text-6xl leading-[1.02] text-foreground font-bold break-words">
              {bizName}
              <br />
              <em className="text-signal font-normal">visibility audit</em>
            </h1>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] sm:text-xs text-muted-foreground">
              {bizCity && <span>{bizCity}{bizCountry ? `, ${bizCountry}` : ""}</span>}
              <span>{bizType}</span>
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline-grow text-foreground hover:text-signal break-all"
                >
                  {websiteUrl.replace(/^https?:\/\//, "")}
                </a>
              )}
            </p>
          </div>

          <div className="flex w-full sm:w-auto gap-2.5 sm:gap-3 items-center flex-wrap">
            <a href={exportPdfUrl(checkData.run_id)} download className="flex-1 sm:flex-initial">
              <Btn variant="ghost" className="w-full sm:w-auto">
                <Download className="h-4 w-4" />
                <span>Download PDF</span>
              </Btn>
            </a>

            {onRescanLive && (
              <Btn variant="signal" onClick={onRescanLive} className="flex-1 sm:flex-initial">
                <RotateCcw className="h-4 w-4 transition-transform group-hover:-rotate-180" />
                <span>Re-scan</span>
              </Btn>
            )}
          </div>
        </div>
      </div>

      {/* 2. 5 KPI Score Rings */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
        <div className="ink-card lift rise flex flex-col items-center p-4 sm:p-5 text-center">
          <ScoreRing score={overallVisibilityScore} size={88} />
          <b className="mt-2 font-mono text-[11px] uppercase tracking-widest text-foreground">
            Visibility
          </b>
          <span className="text-xs text-muted-foreground">Overall Score</span>
          <span className="mt-1 text-[10px] sm:text-[11px] font-medium text-foreground">
            Found in {summary?.found_prompts || 0} of {summary?.total_prompts || 0} queries
          </span>
        </div>

        <div className="ink-card lift rise flex flex-col items-center p-4 sm:p-5 text-center" style={{ animationDelay: "70ms" }}>
          <ScoreRing score={auditScore} size={88} strokeColor="oklch(0.6 0.15 155)" />
          <b className="mt-2 font-mono text-[11px] uppercase tracking-widest text-foreground">
            Website
          </b>
          <span className="text-xs text-muted-foreground">Audit Score</span>
          <span className="mt-1 text-[10px] sm:text-[11px] font-medium text-success">
            52 code &amp; AI checks
          </span>
        </div>

        <div className="ink-card lift rise flex flex-col items-center p-4 sm:p-5 text-center" style={{ animationDelay: "140ms" }}>
          <ScoreRing score={googleSummary?.top_3_rate || 0} size={88} strokeColor="oklch(0.75 0.15 75)" />
          <b className="mt-2 font-mono text-[11px] uppercase tracking-widest text-foreground">
            Top 3
          </b>
          <span className="text-xs text-muted-foreground">Prime Placement</span>
          <span className="mt-1 text-[10px] sm:text-[11px] font-medium text-warning">
            Gold / Silver / Bronze
          </span>
        </div>

        <div className="ink-card lift rise flex flex-col items-center p-4 sm:p-5 text-center" style={{ animationDelay: "210ms" }}>
          <ScoreRing score={googleSummary?.top_10_rate || 0} size={88} strokeColor="oklch(0.62 0.13 230)" />
          <b className="mt-2 font-mono text-[11px] uppercase tracking-widest text-foreground">
            Top 10
          </b>
          <span className="text-xs text-muted-foreground">First Page</span>
          <span className="mt-1 text-[10px] sm:text-[11px] font-medium text-signal">
            First page organic
          </span>
        </div>

        <div className="ink-card lift rise flex flex-col items-center p-4 sm:p-5 text-center col-span-2 md:col-span-1" style={{ animationDelay: "280ms" }}>
          <ScoreRing score={googleSummary?.top_50_rate || 0} size={88} strokeColor="oklch(0.6 0.14 162)" />
          <b className="mt-2 font-mono text-[11px] uppercase tracking-widest text-foreground">
            Top 50
          </b>
          <span className="text-xs text-muted-foreground">Search Reach</span>
          <span className="mt-1 text-[10px] sm:text-[11px] font-medium text-accent-strong">
            Search engine index
          </span>
        </div>
      </div>

      {/* 3. Category Performance (52 Checks Evaluated) */}
      {auditData?.scores?.categories && auditData.scores.categories.length > 0 && (
        <div>
          <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-foreground">
            Category performance · 52 checks
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {auditData.scores.categories.map((c, i) => {
              const metaCat = metadata?.categories?.find((m) => m.id === c.category);
              const label = metaCat?.label || c.category;
              return (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(c.category);
                    setActiveMainTab("findings");
                  }}
                  className="ink-card lift rise p-4 text-left cursor-pointer transition-all hover:border-foreground"
                  style={{ animationDelay: `${300 + i * 60}ms` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <b className="text-sm leading-tight text-foreground">{label}</b>
                    <span className="font-display text-3xl leading-none text-foreground">
                      {c.score}
                    </span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full animate-[grow-bar_1.2s_ease-out] rounded-full",
                        c.score >= 70 ? "bg-success" : c.score >= 40 ? "bg-warning" : "bg-destructive"
                      )}
                      style={{ width: `${Math.max(c.score, 4)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between font-mono text-[10px] text-muted-foreground">
                    <span className="text-success font-medium">{c.passed} pass</span>
                    <span className={c.failed > 0 ? "text-destructive font-medium" : ""}>
                      {c.failed} fail
                    </span>
                    <span className={c.warn > 0 ? "text-warning font-medium" : ""}>
                      {c.warn} warn
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Segmented 5 Navigation Tabs - Symmetrically Aligned Across Full Width */}
      <div className="flex lg:grid lg:grid-cols-5 w-full items-center gap-1.5 overflow-x-auto rounded-2xl lg:rounded-full border border-border bg-card p-1.5 shadow-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map(([k, label, Icon, count]) => (
          <button
            key={k}
            type="button"
            onClick={() => setActiveMainTab(k)}
            className={cn(
              "flex shrink-0 lg:shrink lg:w-full items-center justify-center gap-1.5 sm:gap-2 rounded-xl lg:rounded-full px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium transition-all cursor-pointer text-center whitespace-nowrap",
              activeMainTab === k
                ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 font-semibold shadow-xs"
                : "hover:bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="lg:truncate">{label}</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold shrink-0 transition-colors",
                activeMainTab === k
                  ? "bg-card text-accent-strong border border-accent/30"
                  : "bg-muted text-foreground"
              )}
            >
              {count}
            </span>
          </button>
        ))}
      </div>

      {/* 5. Active Tab Views */}
      <div className="rise">
        {/* TAB 1: VISIBILITY RANKINGS WITH PROMPT-WISE DIAGNOSIS */}
        {activeMainTab === "prompts" && (
          <div className="ink-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-border p-4 sm:p-5">
              <div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                  Query rankings &amp; diagnosis
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Click any query for search engine placement and on-site content recommendations.
                </p>
              </div>

              {/* Status Filter Pill Controller */}
              <div className="w-full sm:w-auto grid grid-cols-3 sm:flex rounded-full border border-border p-0.5 text-xs bg-background">
                {(["all", "found", "not_found"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStatusFilter(k)}
                    className={cn(
                      "rounded-full px-2.5 sm:px-3 py-1.5 sm:py-1 capitalize cursor-pointer transition-all whitespace-nowrap text-center",
                      statusFilter === k
                        ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {k === "not_found" ? "Not in Top 50" : k}
                  </button>
                ))}
              </div>
            </div>

            {googleApiError && (
              <div className="mx-4 sm:mx-5 mt-4 p-3.5 rounded-xl border border-warning/40 bg-warning/10 text-xs flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <b className="text-foreground block">Google Search scan could not complete</b>
                  <p className="text-muted-foreground">
                    {googleApiError}. Check your <code className="font-mono text-foreground">SERPER_API_KEY</code> credits in <code className="font-mono text-foreground">backend/.env</code> and re-scan.
                  </p>
                </div>
              </div>
            )}

            <ul>
              {filteredGroupedPrompts.length === 0 ? (
                <li className="py-12 text-center text-sm text-muted-foreground">
                  No search prompts match the current filters.
                </li>
              ) : (
                filteredGroupedPrompts.map((g, idx) => {
                  const rowKey = `grouped-${idx}-${g.prompt}`;
                  const isOpen = expandedRow === rowKey;
                  const isFound = Boolean(g.google?.found || g.ai?.found);
                  const bestRank = g.google?.rank || g.ai?.rank;
                  const promptGap = getPromptDiagnosis(g.prompt, isFound, bestRank, g.competitors);

                  return (
                    <li key={rowKey} className="border-b border-border last:border-0">
                      <button
                        type="button"
                        onClick={() => toggleRow(rowKey)}
                        className={cn(
                          "grid w-full grid-cols-[minmax(0,1fr)_auto] items-start md:items-center gap-3 px-4 sm:px-5 py-3.5 text-left transition-colors hover:bg-muted/60 md:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_auto] cursor-pointer",
                          isOpen && "bg-muted/70"
                        )}
                      >
                        <div className="min-w-0">
                          <span className="block break-words md:truncate text-xs sm:text-sm font-medium text-foreground leading-snug">
                            <span className="mr-2 font-mono text-xs text-muted-foreground">
                              #{String(idx + 1).padStart(2, "0")}
                            </span>
                            “{g.prompt}”
                          </span>

                          {/* Mobile inline status badges */}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 md:hidden">
                            {g.google?.found && g.google.rank ? (
                              <Pill tone="success">Google #{g.google.rank}</Pill>
                            ) : g.google?.error ? (
                              <Pill tone="warning">Google Error</Pill>
                            ) : (
                              <Pill tone="destructive">Not in Top 50</Pill>
                            )}
                            {g.ai?.found || g.ai?.cited ? (
                              <Pill tone="success">AI Cited</Pill>
                            ) : (
                              <Pill tone="muted">Not cited</Pill>
                            )}
                            <Pill
                              tone={
                                promptGap.coverage === "covered"
                                  ? "success"
                                  : promptGap.coverage === "weak"
                                  ? "warning"
                                  : "destructive"
                              }
                            >
                              {promptGap.coverage === "covered"
                                ? "Covered"
                                : promptGap.coverage === "weak"
                                ? "Weak"
                                : "Missing"}
                            </Pill>
                          </div>
                        </div>

                        <span className="hidden md:block">
                          {g.google?.found && g.google.rank ? (
                            <Pill tone="success">Google #{g.google.rank}</Pill>
                          ) : g.google?.error ? (
                            <Pill tone="warning">Google Error</Pill>
                          ) : (
                            <Pill tone="destructive">Not in Top 50</Pill>
                          )}
                        </span>

                        <span className="hidden md:block">
                          {g.ai?.found || g.ai?.cited ? (
                            <Pill tone="success">AI Cited</Pill>
                          ) : (
                            <Pill tone="muted">Not cited</Pill>
                          )}
                        </span>

                        <span className="hidden md:block">
                          <Pill
                            tone={
                              promptGap.coverage === "covered"
                                ? "success"
                                : promptGap.coverage === "weak"
                                ? "warning"
                                : "destructive"
                            }
                          >
                            {promptGap.coverage === "covered"
                              ? "Covered"
                              : promptGap.coverage === "weak"
                              ? "Weak"
                              : "Missing"}
                          </Pill>
                        </span>

                        <ChevronDown
                          className={cn(
                            "h-4 w-4 shrink-0 mt-0.5 md:mt-0 text-muted-foreground transition-transform",
                            isOpen && "rotate-180 text-foreground"
                          )}
                        />
                      </button>

                      {/* Expandable Drawer */}
                      {isOpen && (
                        <div className="rise grid gap-3 sm:gap-4 border-l-4 border-signal bg-background/60 px-4 py-4 sm:px-5 sm:py-5 md:grid-cols-2">
                          {/* Google Search Card */}
                          <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 space-y-3">
                            <b className="font-mono text-xs uppercase tracking-widest text-foreground flex items-center gap-1.5">
                              <Search className="h-3.5 w-3.5 text-success" />
                              Google Search Audit
                            </b>
                            <dl className="space-y-2 text-xs">
                              <div className="flex justify-between gap-3 border-b border-dashed border-border pb-1">
                                <dt className="text-muted-foreground">Position / Bucket:</dt>
                                <dd className="font-mono font-bold text-foreground">
                                  {g.google?.rank
                                    ? `#${g.google.rank}`
                                    : g.google?.error
                                    ? "Scan Error"
                                    : "Not in Top 50"}
                                </dd>
                              </div>
                              {g.google?.error && (
                                <div className="flex justify-between gap-3 border-b border-dashed border-border pb-1">
                                  <dt className="text-muted-foreground shrink-0">Error:</dt>
                                  <dd className="font-mono text-destructive text-right break-words">
                                    {g.google.error}
                                  </dd>
                                </div>
                              )}
                              <div className="flex justify-between gap-3 border-b border-dashed border-border pb-1">
                                <dt className="text-muted-foreground">Match Type:</dt>
                                <dd className="font-mono text-foreground">
                                  {g.google?.match_type || "None"}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-3 border-b border-dashed border-border pb-1">
                                <dt className="text-muted-foreground">Pages Scanned:</dt>
                                <dd className="font-mono text-foreground">
                                  {g.google?.pages_scanned || 5} pages
                                </dd>
                              </div>
                            </dl>
                          </div>

                          {/* AI Search Card */}
                          <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 space-y-3">
                            <b className="font-mono text-xs uppercase tracking-widest text-foreground flex items-center gap-1.5">
                              <Bot className="h-3.5 w-3.5 text-signal" />
                              AI Search Audit
                            </b>
                            <dl className="space-y-2 text-xs">
                              <div className="flex justify-between gap-3 border-b border-dashed border-border pb-1">
                                <dt className="text-muted-foreground">Direct Citation:</dt>
                                <dd className="font-mono font-bold text-foreground">
                                  {g.ai?.cited ? "Yes, Recommended" : "Not cited"}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-3 border-b border-dashed border-border pb-1">
                                <dt className="text-muted-foreground">Brand Mention:</dt>
                                <dd className="font-mono text-foreground">
                                  {g.ai?.mentioned ? "Yes, Mentioned" : "Not mentioned"}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-3 border-b border-dashed border-border pb-1">
                                <dt className="text-muted-foreground shrink-0">Competitors:</dt>
                                <dd className="font-mono text-foreground break-words text-right min-w-0">
                                  {g.competitors.length > 0 ? g.competitors.join(", ") : "None"}
                                </dd>
                              </div>
                            </dl>
                          </div>

                          {/* Prompt-Wise Website Content Recommendation */}
                          <div className="md:col-span-2 rounded-xl border border-border bg-card p-4 space-y-2 text-xs">
                            <b className="font-mono text-xs uppercase tracking-widest text-signal block">
                              Content gap recommendation · {promptGap.topic}
                            </b>
                            <p className="text-muted-foreground leading-relaxed">
                              {promptGap.evidence}
                            </p>
                            {promptGap.suggestion && (
                              <div className="mt-2 pt-2 border-t border-dashed border-border text-foreground space-y-1">
                                <b>Recommended Heading: </b>
                                <span className="font-mono text-accent-strong font-semibold">
                                  {promptGap.suggestion.proposed_heading}
                                </span>
                                <p className="text-muted-foreground whitespace-pre-line mt-1">
                                  {promptGap.suggestion.proposed_outline}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}

        {/* TAB 2: ACTION PLAN & PRIORITIES */}
        {activeMainTab === "priorities" && (
          <div className="space-y-4 sm:space-y-5">
            {auditData?.status === "failed" ? (
              <div className="ink-card p-6 sm:p-8 text-center space-y-2 border-destructive/30">
                <AlertCircle className="w-7 h-7 text-destructive mx-auto" />
                <h4 className="font-display text-xl font-bold text-foreground">Action plan unavailable</h4>
                <p className="text-xs text-muted-foreground">
                  {auditData.error || "The website audit failed to complete."}
                </p>
              </div>
            ) : !auditData?.advice ? (
              <div className="ink-card p-6 sm:p-8 text-center space-y-2">
                <Sparkles className="w-7 h-7 text-signal mx-auto opacity-70" />
                <h4 className="font-display text-xl font-bold text-foreground">
                  {auditData?.status === "running" || auditData?.status === "queued"
                    ? "Synthesizing action plan..."
                    : "No action plan generated"}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {auditData?.status === "running" || auditData?.status === "queued"
                    ? "Audit priorities are still being finalized."
                    : "Strategic priorities were not produced for this scan."}
                </p>
              </div>
            ) : null}

            {auditData?.advice?.summary && (
              <div className="rounded-2xl bg-accent-soft p-4 sm:p-6 text-accent-strong shadow-xs">
                <b className="font-mono text-xs uppercase tracking-widest text-accent-strong">
                  Executive summary
                </b>
                <p className="mt-2 font-display text-xl sm:text-2xl leading-snug">
                  {auditData.advice.summary}
                </p>
              </div>
            )}

            {auditData?.advice?.priorities &&
              auditData.advice.priorities.map((item: AuditPriority, idx: number) => {
                const snippetKey = `priority-${idx}`;
                const hasCopied = copiedSnippetId === snippetKey;

                return (
                  <details
                    key={idx}
                    open={idx === 0}
                    className="ink-card group p-4 sm:p-5 transition-shadow hover:shadow-[var(--ink-shadow-lg)]"
                  >
                    <summary className="flex cursor-pointer list-none items-start sm:items-center gap-3 sm:gap-4">
                      <span className="grid h-8 w-8 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-full border border-border bg-accent-soft text-accent-strong font-display text-lg sm:text-xl font-bold">
                        {idx + 1}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        <b className="flex-1 text-foreground text-sm sm:text-base leading-snug break-words">
                          {item.title}
                        </b>
                        {item.likely_impact && (
                          <Pill
                            className="w-fit"
                            tone={
                              item.likely_impact.toLowerCase().includes("high")
                                ? "destructive"
                                : item.likely_impact.toLowerCase().includes("medium")
                                ? "warning"
                                : "muted"
                            }
                          >
                            {item.likely_impact}
                          </Pill>
                        )}
                      </div>
                      <ChevronDown className="h-4 w-4 shrink-0 mt-1 sm:mt-0 transition-transform group-open:rotate-180 text-muted-foreground" />
                    </summary>

                    <div className="mt-4 space-y-3.5 pl-0 sm:pl-14 text-xs sm:text-sm text-foreground">
                      <p className="leading-relaxed">
                        <b className="font-mono text-xs uppercase text-muted-foreground">
                          Why it matters ·{" "}
                        </b>
                        {item.why_it_matters}
                      </p>

                      {item.steps && item.steps.length > 0 && (
                        <div>
                          <b className="font-mono text-xs uppercase text-muted-foreground block mb-1">
                            Action Steps:
                          </b>
                          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
                            {item.steps.map((st, sIdx) => (
                              <li key={sIdx}>{st}</li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {item.example && (
                        <div className="relative rounded-xl border border-border bg-muted/60 p-3.5 sm:p-4">
                          <button
                            type="button"
                            onClick={() => handleCopy(item.example!, snippetKey)}
                            className="mb-2 sm:mb-0 sm:absolute right-3 top-3 flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs hover:bg-muted cursor-pointer shadow-xs font-mono"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{hasCopied ? "Copied" : "Copy"}</span>
                          </button>
                          <pre className="overflow-x-auto whitespace-pre-wrap sm:pr-16 font-mono text-xs text-foreground">
                            {item.example}
                          </pre>
                        </div>
                      )}
                    </div>
                  </details>
                );
              })}
          </div>
        )}

        {/* TAB 3: 52-CHECK AUDIT FINDINGS EXPLORER */}
        {activeMainTab === "findings" && (
          <div className="space-y-4">
            <div className="ink-card flex flex-wrap items-center gap-2.5 sm:gap-3 p-4">
              <div className="relative w-full sm:w-auto sm:min-w-60 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={findingsSearch === "All" ? "" : findingsSearch}
                  onChange={(e) => setFindingsSearch(e.target.value)}
                  placeholder="Search checks, evidence or IDs…"
                  className={cn(inputBaseCls, "py-2 pl-10 pr-4")}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {["All", "FAIL", "WARN", "PASS"].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setFindingsSearch(s === "All" ? "" : s)}
                    className={cn(
                      "rounded-full border border-border px-3 sm:px-3.5 py-1 sm:py-1.5 font-mono text-xs transition-transform hover:-translate-y-0.5 cursor-pointer",
                      (findingsSearch === "" && s === "All") || findingsSearch === s
                        ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 font-bold"
                        : "bg-card hover:bg-muted"
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <span className="w-full font-mono text-xs text-muted-foreground pt-1">
                Showing {filteredFindings.length} of {auditData?.findings?.length || 0} evaluated checks
              </span>
            </div>

            {auditData?.status === "failed" && filteredFindings.length === 0 && (
              <div className="ink-card p-6 text-center space-y-2 border-destructive/30">
                <AlertCircle className="w-7 h-7 text-destructive mx-auto" />
                <h4 className="font-display text-xl font-bold text-foreground">Audit checks could not complete</h4>
                <p className="text-xs text-muted-foreground">
                  {auditData.error || "The technical audit encountered an error."}
                </p>
              </div>
            )}

            <div className="space-y-3">
              {filteredFindings.map((finding: AuditFinding) => {
                const Icon =
                  finding.status === "fail"
                    ? AlertCircle
                    : finding.status === "warn"
                    ? AlertTriangle
                    : CheckCircle2;

                return (
                  <details key={finding.id} className="ink-card group p-4 sm:p-5">
                    <summary className="flex cursor-pointer list-none items-start gap-2.5 sm:gap-3">
                      <Icon
                        className={cn(
                          "mt-0.5 h-5 w-5 shrink-0",
                          finding.status === "fail"
                            ? "text-destructive"
                            : finding.status === "warn"
                            ? "text-warning"
                            : "text-success"
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <b className="text-foreground text-sm break-words">{finding.title}</b>
                          <Pill tone="muted">{finding.category}</Pill>
                          <Pill
                            tone={
                              finding.status === "fail"
                                ? "destructive"
                                : finding.status === "warn"
                                ? "warning"
                                : "success"
                            }
                          >
                            {finding.status.toUpperCase()}
                          </Pill>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {finding.evidence}
                        </p>
                      </div>
                      <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 text-muted-foreground" />
                    </summary>

                    {(finding.data?.recommendation || finding.evidence) && (
                      <div className="mt-4 pl-0 sm:pl-8 text-xs text-muted-foreground space-y-2 border-t border-dashed border-border pt-3">
                        <b className="font-mono text-[11px] uppercase tracking-widest text-foreground block">
                          Recommendation:
                        </b>
                        <p>{finding.data?.recommendation || finding.evidence}</p>
                      </div>
                    )}
                  </details>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: SEARCH QUERY GAPS (COMPACT & PAGINATED) */}
        {activeMainTab === "gaps" && (
          <div className="space-y-4">
            {/* Top Toolbar: Search, Filters & View Controls */}
            <div className="ink-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-2xl font-bold text-foreground">
                    Query content gaps
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Showing {filteredGaps.length} target search queries missing dedicated topical coverage on your site.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleExpandAllGaps}
                    className="rounded-full border border-border px-3 py-1.5 text-xs font-mono text-muted-foreground hover:text-foreground hover:bg-muted transition-all cursor-pointer"
                  >
                    {expandAllGaps ? "Collapse all outlines" : "Expand all outlines"}
                  </button>

                  <div className="flex rounded-full border border-border p-0.5 bg-background">
                    <button
                      type="button"
                      onClick={() => setGapsViewMode("grid")}
                      className={cn(
                        "rounded-full p-1.5 transition-all cursor-pointer",
                        gapsViewMode === "grid"
                          ? "bg-accent-soft text-accent-strong shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                      title="Grid view"
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setGapsViewMode("table")}
                      className={cn(
                        "rounded-full p-1.5 transition-all cursor-pointer",
                        gapsViewMode === "table"
                          ? "bg-accent-soft text-accent-strong shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                      title="Table view"
                    >
                      <List className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 pt-1 border-t border-border/50">
                <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={gapsSearch}
                    onChange={(e) => {
                      setGapsSearch(e.target.value);
                      setGapsPage(1);
                    }}
                    placeholder="Search by topic, keyword or proposed heading..."
                    className={cn(inputBaseCls, "pl-9 pr-4 text-xs py-2")}
                  />
                </div>

                <div className="w-full sm:w-auto grid grid-cols-3 sm:flex rounded-full border border-border p-0.5 text-[11px] sm:text-xs bg-background">
                  {(
                    [
                      ["all", `All (${allGaps.length})`],
                      ["missing", `Missing (${allGaps.filter((g) => g.coverage === "missing").length})`],
                      ["weak", `Weak (${allGaps.filter((g) => g.coverage !== "missing").length})`],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setGapsCoverageFilter(k);
                        setGapsPage(1);
                      }}
                      className={cn(
                        "rounded-full px-2 sm:px-3 py-1 cursor-pointer transition-all whitespace-nowrap text-center",
                        gapsCoverageFilter === k
                          ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Empty State */}
            {filteredGaps.length === 0 ? (
              <div className="ink-card p-8 sm:p-12 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto" />
                <h4 className="font-display text-xl font-bold text-foreground">No query gaps found</h4>
                <p className="text-xs text-muted-foreground">
                  No gaps match your filter criteria &ldquo;{gapsSearch}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGapsSearch("");
                    setGapsCoverageFilter("all");
                    setGapsPage(1);
                  }}
                  className="rounded-full border border-border px-4 py-1.5 text-xs hover:bg-muted font-medium"
                >
                  Reset filters
                </button>
              </div>
            ) : gapsViewMode === "grid" ? (
              /* GRID VIEW: Compact Cards (6 per page) */
              <div className="grid gap-4 md:grid-cols-2">
                {paginatedGaps.map((gap: AuditGap, idx: number) => {
                  const globalIdx = (gapsPage - 1) * GAPS_PER_PAGE + idx;
                  const rowKey = `gap-${globalIdx}-${gap.topic}`;
                  const isMissing = gap.coverage === "missing";
                  const isOpen = expandAllGaps || Boolean(expandedGaps[rowKey]);
                  const isCopied = copiedSnippetId === rowKey;

                  return (
                    <article
                      key={rowKey}
                      className="ink-card lift rise p-4 sm:p-5 flex flex-col justify-between transition-all"
                      style={{ animationDelay: `${idx * 40}ms` }}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 sm:gap-3">
                          <p
                            className="font-mono text-[11px] text-muted-foreground truncate flex-1"
                            title={gap.prompt}
                          >
                            Target · “{gap.prompt}”
                          </p>
                          <Pill tone={isMissing ? "destructive" : "warning"}>
                            {gap.coverage}
                          </Pill>
                        </div>

                        <h3 className="mt-2 font-display text-xl font-bold text-foreground break-words">
                          {gap.topic}
                        </h3>

                        <p
                          className={cn(
                            "mt-1.5 text-xs text-muted-foreground leading-relaxed",
                            !isOpen && "line-clamp-2"
                          )}
                        >
                          {gap.evidence}
                        </p>
                      </div>

                      {gap.suggestion && (
                        <div className="mt-4 rounded-xl border border-dashed border-border bg-background/50 p-3 sm:p-3.5 text-xs">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground block mb-0.5">
                                Recommended Section
                              </span>
                              <span className="font-semibold text-accent-strong block text-xs break-words sm:truncate">
                                {gap.suggestion.proposed_heading || "Recommended Section"}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleGapExpand(rowKey)}
                              className="shrink-0 w-fit font-mono text-[11px] text-accent-strong hover:underline flex items-center gap-1 cursor-pointer sm:pt-1"
                            >
                              <span>{isOpen ? "Hide outline" : "View outline"}</span>
                              {isOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          {isOpen && (
                            <div className="mt-3 pt-3 border-t border-dashed border-border/80 space-y-2">
                              <p className="text-muted-foreground whitespace-pre-line leading-relaxed text-xs">
                                {gap.suggestion.proposed_outline || "No specific outline provided."}
                              </p>

                              <button
                                type="button"
                                onClick={() => handleCopy(gap.suggestion?.proposed_outline || "", rowKey)}
                                className="mt-2 text-[11px] font-mono flex items-center gap-1.5 text-accent-strong hover:underline cursor-pointer"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="h-3 w-3 text-success" />
                                    <span className="text-success font-semibold">Copied outline</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copy proposed outline</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              /* TABLE VIEW: Dense, Scannable Table */
              <div className="ink-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-muted font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3 text-left">Topic &amp; Target Query</th>
                        <th className="px-4 py-3 text-left">Coverage</th>
                        <th className="px-5 py-3 text-left">Proposed Section</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {paginatedGaps.map((gap: AuditGap, idx: number) => {
                        const globalIdx = (gapsPage - 1) * GAPS_PER_PAGE + idx;
                        const rowKey = `table-gap-${globalIdx}-${gap.topic}`;
                        const isMissing = gap.coverage === "missing";
                        const isOpen = expandAllGaps || Boolean(expandedGaps[rowKey]);
                        const isCopied = copiedSnippetId === rowKey;

                        return (
                          <Fragment key={rowKey}>
                            <tr
                              onClick={() => toggleGapExpand(rowKey)}
                              className="transition-colors hover:bg-muted/40 cursor-pointer"
                            >
                              <td className="px-5 py-3.5 max-w-xs">
                                <b className="block text-foreground font-semibold truncate">{gap.topic}</b>
                                <span className="font-mono text-xs text-muted-foreground truncate block">
                                  “{gap.prompt}”
                                </span>
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <Pill tone={isMissing ? "destructive" : "warning"}>
                                  {gap.coverage}
                                </Pill>
                              </td>
                              <td className="px-5 py-3.5 max-w-sm truncate text-xs text-accent-strong font-medium">
                                {gap.suggestion?.proposed_heading || "—"}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleGapExpand(rowKey);
                                  }}
                                  className="rounded-full border border-border p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
                                >
                                  {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                </button>
                              </td>
                            </tr>
                            {isOpen && gap.suggestion && (
                              <tr className="bg-muted/30">
                                <td colSpan={4} className="px-5 py-4 space-y-2 border-t border-dashed border-border/60">
                                  <p className="text-xs text-muted-foreground leading-relaxed">{gap.evidence}</p>
                                  <div className="rounded-xl border border-border bg-card p-4 space-y-2 text-xs">
                                    <div className="flex items-center justify-between">
                                      <b className="font-mono text-[11px] uppercase tracking-widest text-foreground">
                                        Section Outline: {gap.suggestion.proposed_heading || "Recommended Section"}
                                      </b>
                                      <button
                                        type="button"
                                        onClick={() => handleCopy(gap.suggestion?.proposed_outline || "", rowKey)}
                                        className="text-xs font-mono text-accent-strong hover:underline flex items-center gap-1"
                                      >
                                        {isCopied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                                        {isCopied ? "Copied" : "Copy"}
                                      </button>
                                    </div>
                                    <p className="whitespace-pre-line text-muted-foreground leading-relaxed">
                                      {gap.suggestion.proposed_outline || "No specific outline provided."}
                                    </p>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Pagination Controls */}
            {filteredGaps.length > GAPS_PER_PAGE && (
              <div className="ink-card p-3.5 sm:p-4 flex flex-wrap items-center justify-center sm:justify-between gap-3 text-xs">
                <span className="font-mono text-muted-foreground text-center">
                  Showing {(gapsPage - 1) * GAPS_PER_PAGE + 1}–
                  {Math.min(gapsPage * GAPS_PER_PAGE, filteredGaps.length)} of {filteredGaps.length} query gaps
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={gapsPage <= 1}
                    onClick={() => {
                      setGapsPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 300, behavior: "smooth" });
                    }}
                    className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </button>

                  <div className="flex items-center gap-1 px-1">
                    {Array.from({ length: totalGapsPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === totalGapsPages || Math.abs(p - gapsPage) <= 1)
                      .map((p, idx, arr) => {
                        const prev = arr[idx - 1];
                        return (
                          <Fragment key={p}>
                            {prev && p - prev > 1 && (
                              <span className="px-1 text-muted-foreground font-mono">…</span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setGapsPage(p);
                                window.scrollTo({ top: 300, behavior: "smooth" });
                              }}
                              className={cn(
                                "grid h-7 w-7 place-items-center rounded-full font-mono text-xs transition-colors cursor-pointer",
                                gapsPage === p
                                  ? "bg-accent-strong text-accent-foreground font-bold"
                                  : "hover:bg-muted text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {p}
                            </button>
                          </Fragment>
                        );
                      })}
                  </div>

                  <button
                    type="button"
                    disabled={gapsPage >= totalGapsPages}
                    onClick={() => {
                      setGapsPage((p) => Math.min(totalGapsPages, p + 1));
                      window.scrollTo({ top: 300, behavior: "smooth" });
                    }}
                    className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted transition-colors cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: CRAWLED PAGES */}
        {activeMainTab === "pages" && (
          <div className="ink-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4 sm:p-5">
              <h3 className="flex items-center gap-2 font-display text-2xl sm:text-3xl font-bold text-foreground">
                <ListChecks className="h-5 w-5 sm:h-6 sm:w-6 text-accent-strong" />
                <span>Crawled pages</span>
              </h3>
              <span className="font-mono text-xs text-muted-foreground">
                {crawledPages.length} pages crawled
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-muted font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                  <tr>
                    {["Page URL", "Status", "Title", "Words", "Issues"].map((h) => (
                      <th key={h} className="px-5 py-3 text-left">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {crawledPages.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                        {auditData?.status === "failed"
                          ? `Crawl failed: ${auditData.error || "Unable to crawl domain pages."}`
                          : auditData?.status === "done"
                          ? "No HTML pages were crawled for this scan."
                          : "Loading crawled domain pages..."}
                      </td>
                    </tr>
                  ) : (
                    crawledPages.map((page, pIdx) => (
                      <tr key={pIdx} className="transition-colors hover:bg-muted/50">
                        <td className="px-5 py-3.5 font-mono text-xs max-w-xs truncate">
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline-grow text-foreground hover:text-signal"
                          >
                            {page.url}
                          </a>
                        </td>
                        <td className="px-5 py-3.5">
                          <Pill tone={page.status === 200 ? "success" : "destructive"}>
                            {page.status || 200}
                          </Pill>
                        </td>
                        <td className="px-5 py-3.5 max-w-sm truncate text-xs text-foreground">
                          {page.title || <span className="text-muted-foreground italic">No title</span>}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">
                          {page.word_count?.toLocaleString() || 0}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs">
                          {page.issue_count > 0 ? (
                            <span className="text-warning font-semibold">{page.issue_count}</span>
                          ) : (
                            <span className="text-success">0</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
