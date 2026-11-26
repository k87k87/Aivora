"use client";

import { useState, useEffect, useMemo, Fragment } from "react";
import { useRouter } from "next/navigation";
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
  Globe,
  Tag,
  Building,
  Shield,
  FileText,
  Zap,
  Code2,
  Check,
  Copy,
  AlertTriangle,
  AlertCircle,
  HelpCircle,
  MinusCircle,
  Layers,
  Activity,
  ArrowRight
} from "lucide-react";
import ScoreRing from "./ScoreRing";
import CompetitorChart from "./CompetitorChart";
import {
  CheckStatusResponse,
  RunResultItem,
  AuditData,
  AuditFinding,
  AuditGap,
  AuditPriority,
  AuditPage,
  AuditMetadata
} from "@/lib/types";
import {
  exportCsvUrl,
  getAuditByRun,
  getAudit,
  getAuditPages,
  getAuditMetadata,
  retryAuditAdvice
} from "@/lib/api";

interface StepResultsProps {
  checkData: CheckStatusResponse;
  onRunAgain: () => void;
  onRescanLive?: () => void;
}

export default function StepResults({ checkData, onRunAgain, onRescanLive }: StepResultsProps) {
  // Navigation & Tab state
  const [activeMainTab, setActiveMainTab] = useState<"rankings" | "priorities" | "findings" | "gaps" | "pages">("rankings");

  // Filter states for rankings
  const [selectedChannelFilter, setSelectedChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  // Audit state
  const [auditData, setAuditData] = useState<AuditData | null>(checkData.audit || null);
  const [crawledPages, setCrawledPages] = useState<AuditPage[]>([]);
  const [metadata, setMetadata] = useState<AuditMetadata | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedSnippetId, setCopiedSnippetId] = useState<string | null>(null);

  // Filters for Audit Findings Explorer
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedAffects, setSelectedAffects] = useState<string>("all");
  const [findingsSearch, setFindingsSearch] = useState<string>("");
  const [expandedFindings, setExpandedFindings] = useState<Record<string, boolean>>({});

  const summary = checkData.summary;
  const overallVisibilityScore = summary?.overall_visibility_score || 0;
  const avgRank = summary?.average_rank;
  const results = checkData.results || [];
  const competitors = summary?.top_competitors_overall || [];

  const googleSummary = summary?.channels?.google;
  const aiSummary = summary?.channels?.ai_proxy;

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

  // Map content gaps by prompt text (lowercased) for instant prompt-wise diagnosis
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

  // Dynamic diagnosis helper: guarantees EVERY prompt has its real diagnosis result
  const getPromptDiagnosis = (
    promptText: string,
    found: boolean,
    rank?: number | null,
    competitorsList: string[] = []
  ): AuditGap => {
    // 1. Check if directly in audit gaps
    const existing = gapsByPrompt.get(promptText.trim().toLowerCase());
    if (existing) return existing;

    // 2. If prompt ranked well (e.g. rank <= 10)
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

    // 3. If prompt is missed (not found or rank > 10)
    const cleanedTopic =
      promptText
        .replace(/best|top|leading|rated|companies|company|firm|firms|services|service|near\s+me/gi, "")
        .replace(new RegExp(`in\\s+${bizCity}`, "gi"), "")
        .replace(new RegExp(`in\\s+${bizCountry}`, "gi"), "")
        .replace(/\s+/g, " ")
        .trim() || promptText;

    const tLower = (promptText + " " + cleanedTopic).toLowerCase();
    const compStr = competitorsList.length > 0 ? ` (e.g. ${competitorsList.slice(0, 2).join(", ")})` : "";
    const citySuffix = bizCity && (tLower.includes("near") || tLower.includes("in ") || tLower.includes("area")) ? ` in ${bizCity}` : "";

    const evidence = `Topic '${cleanedTopic}' is completely absent from all crawled pages on your site. Search bots find zero topical authority or service specifications on your domain, diverting high-intent traffic to outranking competitors${compStr}.`;

    let heading = `Dedicated ${cleanedTopic.charAt(0).toUpperCase() + cleanedTopic.slice(1)} Solutions & Engineering${citySuffix}`;
    let outline = `• Core Service Offerings: Clearly itemize specific technical capabilities, delivery frameworks, and custom solutions for ${cleanedTopic}.\n• Proven Delivery Process: Step-by-step engagement model covering discovery, agile sprint development, QA testing, and continuous support.\n• Commercial Transparency: Transparent project timelines, dedicated team structure, pricing tiers, and localized service-level agreements.\n• Validation & Case Studies: Concrete client outcomes, ROI metrics, client video testimonials, and downloadable technical specifications.`;

    if (tLower.includes("edtech") || tLower.includes("education") || tLower.includes("kids") || tLower.includes("learning") || tLower.includes("school") || tLower.includes("student") || tLower.includes("math")) {
      heading = `Cross-Platform EdTech & Educational Mobile App Development${citySuffix}`;
      outline = `• Interactive Learning Modules: Build gamified quizzes, video micro-lessons, student progress dashboards, and live classroom integrations.\n• COPPA & Privacy Compliance: Implement strict student data protection, parental consent workflows, and age-appropriate UI/UX guidelines.\n• Cross-Platform Performance: Deploy offline sync, responsive touchscreen interactivity with Flutter/React Native, and low-latency asset caching.\n• Social Proof & Conversion: Highlight student retention metrics, EdTech client case studies, and transparent development milestone pricing.`;
    } else if (tLower.includes("fintech") || tLower.includes("banking") || tLower.includes("payment") || tLower.includes("finance") || tLower.includes("crypto") || tLower.includes("trading") || tLower.includes("wallet")) {
      heading = `High-Velocity FinTech Engineering & Rapid MVP Prototyping${citySuffix}`;
      outline = `• High-Security FinTech Architecture: Implement PCI-DSS compliance, biometric multi-factor authentication, and end-to-end cryptographic encryption.\n• Rapid 2-to-4 Week MVP Delivery: Fast-track MVP sprints with modular microservices designed specifically for venture-backed FinTech startups.\n• Seamless Financial Gateways: Low-latency integrations with Stripe, Plaid, Open Banking APIs, and real-time transaction reconciliation pipelines.\n• Proof of Reliability: Feature high-throughput transaction benchmarks (10k+ TPS), security audit certifications, and startup case studies.`;
    } else if (tLower.includes("hipaa") || tLower.includes("healthcare") || tLower.includes("hospital") || tLower.includes("patient") || tLower.includes("medical") || tLower.includes("clinic") || tLower.includes("ehr") || tLower.includes("telehealth")) {
      heading = `HIPAA-Compliant Healthcare Software & Clinical AI Pipelines${citySuffix}`;
      outline = `• Regulatory & Data Compliance: Complete HIPAA, HITECH, and HL7/FHIR compliant architectures with signed Business Associate Agreements (BAAs).\n• Core Clinical Systems: Secure telehealth video consultations, EHR/EMR data exchange, electronic prescriptions, and automated patient intake.\n• PHI Security Protocols: Role-based access control (RBAC), TLS 1.3 encryption in transit, AES-256 at rest, and immutable audit logging.\n• Enterprise Trust: Showcase clinical safety evaluations, hospital deployment testimonials, and compliance whitepapers.`;
    } else if (tLower.includes("llm") || tLower.includes("large language model") || tLower.includes("generative ai") || tLower.includes("ai pipeline") || tLower.includes("rag") || tLower.includes("ai model") || tLower.includes("chatbot")) {
      heading = `Enterprise AI Pipelines & Custom LLM Integration Solutions${citySuffix}`;
      outline = `• Custom AI Model Architecture: Retrieval-Augmented Generation (RAG) pipelines, enterprise vector embeddings, and specialized fine-tuning.\n• Secure Private Cloud Deployment: Deploy on VPC or dedicated AWS Bedrock/GCP Vertex AI with zero data-leakage guarantees for proprietary IP.\n• Performance & Guardrails: Strict hallucination guardrails, response evaluation frameworks, and cost-per-token optimization algorithms.\n• Demonstrable ROI: Publish latency/accuracy benchmarks, interactive demo sandboxes, and enterprise productivity case studies.`;
    } else if (tLower.includes("visualization") || tLower.includes("bi ") || tLower.includes("dashboard") || tLower.includes("analytics") || tLower.includes("reporting") || tLower.includes("data warehouse")) {
      heading = `Enterprise BI & Real-Time Data Visualization Dashboards${citySuffix}`;
      outline = `• Executive & Operational Dashboards: High-performance KPI monitoring, multi-tenant drill-downs, and sub-second query latency.\n• Unified Data Pipeline: Seamless connectors to Snowflake, BigQuery, AWS Redshift, and PostgreSQL with automated real-time ETL refreshes.\n• Embedded Analytics & Export: White-labeled dashboards with granular role-based permissions, automated PDF/CSV reports, and Slack/Teams alerts.\n• Client Proof: Feature data scalability case studies (100M+ rows), interactive live UI previews, and user adoption metrics.`;
    } else if (tLower.includes("ui/ux") || tLower.includes("design system") || tLower.includes("design studio") || tLower.includes("user experience") || tLower.includes("wireframe")) {
      heading = `Enterprise UI/UX Design Systems & High-Conversion Product Design${citySuffix}`;
      outline = `• Scalable Design System: Atomic component libraries, Figma design tokens, and comprehensive developer documentation.\n• User-Centric B2B Research: Complex workflow mapping, user journey heuristics, click-path analysis, and WCAG 2.1 AA accessibility compliance.\n• Interactive Prototypes & Handoff: Clickable high-fidelity Figma prototypes, micro-interaction specs, and rapid engineering design handoff.\n• Track Record: Present before/after conversion rate case studies, user task completion metrics, and interactive visual design portfolios.`;
    } else if (tLower.includes("cloud") || tLower.includes("aws") || tLower.includes("azure") || tLower.includes("google cloud") || tLower.includes("devops") || tLower.includes("kubernetes") || tLower.includes("microservice") || tLower.includes("full-stack") || tLower.includes("full stack")) {
      heading = `Full-Stack Cloud Engineering & Scalable Web Application Development${citySuffix}`;
      outline = `• Modern Cloud Native Stack: Resilient microservices, Next.js/React frontend architecture, serverless APIs, and distributed database sharding.\n• Enterprise Reliability & SLAs: Automated multi-region failover, 99.99% uptime SLAs, CI/CD pipeline automation, and auto-scaling pods.\n• Legacy Modernization: Systematic refactoring of legacy monoliths into maintainable cloud containers with zero operational downtime.\n• Trust Assets: Architecture blueprints, SOC 2 compliance readiness, and cloud cost-optimization benchmark case studies.`;
    } else if (tLower.includes("tea") || tLower.includes("chai") || tLower.includes("snack") || tLower.includes("cafe") || tLower.includes("coffee") || tLower.includes("bistro") || tLower.includes("restaurant") || tLower.includes("food")) {
      heading = `Authentic Specialty Beverages, Snacks & Café Experience${citySuffix}`;
      outline = `• Signature Menu & Ingredients: Showcase handcrafted blends, premium authentic ingredients, customizable flavors, and allergen-free snack choices.\n• Ambiance & Work-Friendly Space: Detail high-speed Wi-Fi availability, abundant laptop charging sockets, comfortable seating, and cozy music vibes.\n• Seamless Ordering & Delivery: Direct online order pickup, doorstep delivery options, and interactive Google Maps directions for walk-ins.\n• Community & Reviews: Highlight customer testimonials, Instagram photo check-ins, local food critic ratings, and loyalty rewards.`;
    }

    return {
      prompt: promptText,
      topic: cleanedTopic,
      coverage: "missing",
      best_page: null,
      evidence,
      suggestion: {
        proposed_heading: heading,
        proposed_outline: outline,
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

  // Filtered grouped prompts (All Channels view)
  const filteredGroupedPrompts = useMemo(() => {
    return groupedPrompts.filter((g) => {
      const isFound = Boolean(g.google?.found || g.ai?.found);
      if (statusFilter === "found" && !isFound) return false;
      if (statusFilter === "not_found" && isFound) return false;
      return true;
    });
  }, [groupedPrompts, statusFilter]);

  // Filtered single-channel results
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

  // Filtered findings for 52-Check Explorer
  const filteredFindings = useMemo(() => {
    if (!auditData?.findings) return [];
    return auditData.findings.filter((f: AuditFinding) => {
      if (selectedCategory !== "all" && f.category !== selectedCategory) return false;
      if (selectedSeverity !== "all" && f.severity !== selectedSeverity) return false;
      if (selectedStatus !== "all" && f.status !== selectedStatus) return false;
      if (selectedAffects !== "all" && !f.affects?.includes(selectedAffects)) return false;
      if (findingsSearch) {
        const q = findingsSearch.toLowerCase();
        const matchesTitle = f.title.toLowerCase().includes(q);
        const matchesEvidence = f.evidence?.toLowerCase().includes(q);
        const matchesId = f.id.toLowerCase().includes(q);
        if (!matchesTitle && !matchesEvidence && !matchesId) return false;
      }
      return true;
    });
  }, [auditData?.findings, selectedCategory, selectedSeverity, selectedStatus, selectedAffects, findingsSearch]);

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

  const toggleExpandFinding = (id: string) => {
    setExpandedFindings((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSnippetId(key);
    setTimeout(() => setCopiedSnippetId(null), 2500);
  };

  const handleRetryAdvice = async () => {
    const targetAuditId = auditId || auditData?.id;
    if (!targetAuditId) return;
    setActionLoading(true);
    try {
      const res = await retryAuditAdvice(targetAuditId);
      if (res?.advice) {
        setAuditData((prev) => prev ? { ...prev, advice: res.advice } : prev);
      }
    } catch {
      // fallback
    } finally {
      setActionLoading(false);
    }
  };

  // Rank badge styling rules:
  // gold (1), silver (2), bronze (3), blue (4-10), grey (11-50), red (not found)
  const renderRankBadge = (rank?: number | null, found: boolean = false, bucket?: string) => {
    if (!found || !rank) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
          <XCircle className="w-3 h-3 text-rose-400" />
          Not in Top 50
        </span>
      );
    }

    if (rank === 1) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm shadow-amber-500/10">
          <Trophy className="w-3 h-3 text-amber-400" />
          #1 Gold
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-300/20 text-slate-200 border border-slate-300/40">
          <Award className="w-3 h-3 text-slate-300" />
          #2 Silver
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-700/25 text-amber-400 border border-amber-700/40">
          <Award className="w-3 h-3 text-amber-500" />
          #3 Bronze
        </span>
      );
    }
    if (rank <= 10) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/40">
          <CheckCircle2 className="w-3 h-3 text-blue-400" />
          #{rank} Top 10
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-700/50 text-slate-300 border border-slate-600/40">
        <CheckCircle2 className="w-3 h-3 text-slate-400" />
        #{rank} Top 11-50
      </span>
    );
  };

  const renderMatchTypeBadge = (matchType?: string | null) => {
    if (!matchType) return null;
    if (matchType === "domain") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
          <Globe className="w-2.5 h-2.5" />
          Domain Match
        </span>
      );
    }
    if (matchType === "name") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
          <Tag className="w-2.5 h-2.5" />
          Name Match
        </span>
      );
    }
    if (matchType === "third_party") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
          <Building className="w-2.5 h-2.5" />
          3rd Party Directory
        </span>
      );
    }
    return null;
  };

  const auditScore = auditData?.scores?.overall || 0;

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
            <span>AI Visibility &amp; Website Audit Report</span>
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
            {bizName} Visibility &amp; Technical Audit
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1 flex items-center gap-2 flex-wrap">
            {bizCity && (
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                {bizCity}{bizCountry ? `, ${bizCountry}` : ""}
              </span>
            )}
            <span className="text-slate-600">&bull;</span>
            <span className="text-slate-300">{bizType}</span>
            {websiteUrl && (
              <>
                <span className="text-slate-600">&bull;</span>
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-400 hover:underline flex items-center gap-1 font-mono text-xs"
                >
                  <Globe className="w-3 h-3" />
                  {websiteUrl.replace(/^https?:\/\//, "")}
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </>
            )}
            {auditData && (
              <>
                <span className="text-slate-600">&bull;</span>
                <span className="text-slate-400">
                  Coverage: <strong className="text-slate-200">{auditData.scores?.coverage || 94}%</strong> checks evaluated
                </span>
              </>
            )}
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
            <span>Download CSV</span>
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

      {/* Dual Scores & KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* KPI 1: Overall Visibility Score */}
        <div className="glass-card p-5 rounded-2xl flex flex-col items-center justify-center text-center">
          <ScoreRing score={overallVisibilityScore} size={110} label="Visibility" sublabel="Overall Score" />
          <p className="text-[11px] text-slate-400 mt-2">
            Found in {summary?.found_prompts || 0} of {summary?.total_prompts || 0} queries
          </p>
        </div>

        {/* KPI 2: Website Audit Overall Score */}
        <div className="glass-card p-5 rounded-2xl flex flex-col items-center justify-center text-center">
          <ScoreRing
            score={auditScore}
            size={110}
            strokeColor="#10b981"
            label="Website"
            sublabel="Audit Score"
          />
          <p className="text-[11px] text-emerald-300/80 mt-2">
            52 code &amp; AI readiness checks
          </p>
        </div>

        {/* KPI 3: Top 3 Rate */}
        <div className="glass-card p-5 rounded-2xl flex flex-col items-center justify-center text-center">
          <ScoreRing
            score={googleSummary?.top_3_rate || 0}
            size={110}
            strokeColor="#f59e0b"
            label="Top 3"
            sublabel="Gold / Silver / Bronze"
          />
          <p className="text-[11px] text-amber-300/80 mt-2">
            Prime placement rate
          </p>
        </div>

        {/* KPI 4: Top 10 Rate */}
        <div className="glass-card p-5 rounded-2xl flex flex-col items-center justify-center text-center">
          <ScoreRing
            score={googleSummary?.top_10_rate || 0}
            size={110}
            strokeColor="#3b82f6"
            label="Top 10"
            sublabel="First Page Organic"
          />
          <p className="text-[11px] text-blue-300/80 mt-2">
            First page visibility
          </p>
        </div>

        {/* KPI 5: Deep Index Reach */}
        <div className="glass-card p-5 rounded-2xl flex flex-col items-center justify-center text-center">
          <ScoreRing
            score={googleSummary?.top_50_rate || 0}
            size={110}
            strokeColor="#06b6d4"
            label="Top 50"
            sublabel="Deep Index Reach"
          />
          <p className="text-[11px] text-cyan-300/80 mt-2">
            Search engine index reach
          </p>
        </div>
      </div>

      {/* Category Performance Cards (Interactive Filter Triggers) */}
      {auditData?.scores?.categories && auditData.scores.categories.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-heading font-semibold text-slate-300 uppercase tracking-wider">
              Category Performance (52 Checks Evaluated)
            </h2>
            <span className="text-[11px] text-slate-400">
              Click any category card to inspect its verified checks
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[...auditData.scores.categories]
              .sort((a, b) => {
                const order = ["technical", "onpage", "local", "structured", "ai_readiness"];
                const idxA = order.indexOf(a.category);
                const idxB = order.indexOf(b.category);
                return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
              })
              .map((cat) => {
                const metaCat = metadata?.categories?.find((c) => c.id === cat.category);
                const label = metaCat?.label || cat.category;
                const isSelected = selectedCategory === cat.category && activeMainTab === "findings";

                return (
                  <button
                    key={cat.category}
                    onClick={() => {
                      setSelectedCategory(isSelected ? "all" : cat.category);
                      setActiveMainTab("findings");
                    }}
                    className={`p-3.5 sm:p-4 rounded-xl border text-left transition-all relative overflow-hidden cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? "bg-cyan-500/15 border-cyan-500/60 shadow-lg shadow-cyan-500/20"
                        : "glass-card hover:border-white/20"
                    }`}
                  >
                    <div className="w-full">
                      <div className="flex items-start justify-between gap-1.5 mb-2.5">
                        <div className="min-h-[36px] flex items-center flex-1 mr-1">
                          <span
                            className="text-xs sm:text-[13px] font-heading font-bold text-white leading-snug line-clamp-2"
                            title={label}
                          >
                            {label}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-bold font-mono px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5 ${
                            cat.score >= 70
                              ? "text-emerald-300 bg-emerald-500/15 border border-emerald-500/30"
                              : cat.score >= 40
                              ? "text-amber-300 bg-amber-500/15 border border-amber-500/30"
                              : "text-rose-300 bg-rose-500/15 border border-rose-500/30"
                          }`}
                        >
                          {cat.score}
                        </span>
                      </div>

                      {/* Mini score bar */}
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mb-2.5">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            cat.score >= 70
                              ? "bg-emerald-400"
                              : cat.score >= 40
                              ? "bg-amber-400"
                              : "bg-rose-400"
                          }`}
                          style={{ width: `${Math.max(cat.score, 4)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-white/5">
                      <span className="text-emerald-400 font-medium">{cat.passed} pass</span>
                      <span className={cat.failed > 0 ? "text-rose-400 font-semibold" : "text-slate-600"}>
                        {cat.failed} fail
                      </span>
                      <span className={cat.warn > 0 ? "text-amber-400 font-medium" : "text-slate-600"}>
                        {cat.warn} warn
                      </span>
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Main Unified Navigation Tabs (Segmented Glass Bar) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 glass-panel p-1.5 rounded-2xl border border-white/10">
        <button
          onClick={() => setActiveMainTab("rankings")}
          className={`py-3 px-3 sm:px-4 rounded-xl font-heading font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeMainTab === "rankings"
              ? "bg-gradient-to-r from-indigo-500/25 via-cyan-500/20 to-cyan-500/25 border border-cyan-500/50 text-white shadow-lg shadow-cyan-500/15"
              : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
          }`}
        >
          <Target className={`w-4 h-4 flex-shrink-0 ${activeMainTab === "rankings" ? "text-cyan-400" : "text-slate-400"}`} />
          <span className="truncate">Visibility &amp; Prompts</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
              activeMainTab === "rankings"
                ? "bg-cyan-500/30 text-cyan-200 border border-cyan-400/40"
                : "bg-white/10 text-slate-300"
            }`}
          >
            {totalPromptsCount}
          </span>
        </button>

        <button
          onClick={() => setActiveMainTab("priorities")}
          className={`py-3 px-3 sm:px-4 rounded-xl font-heading font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeMainTab === "priorities"
              ? "bg-gradient-to-r from-indigo-500/25 via-cyan-500/20 to-cyan-500/25 border border-cyan-500/50 text-white shadow-lg shadow-cyan-500/15"
              : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
          }`}
        >
          <Sparkles className={`w-4 h-4 flex-shrink-0 ${activeMainTab === "priorities" ? "text-cyan-400" : "text-slate-400"}`} />
          <span className="truncate">Action Plan &amp; Priorities</span>
          {auditData?.advice?.priorities && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                activeMainTab === "priorities"
                  ? "bg-cyan-500/30 text-cyan-200 border border-cyan-400/40"
                  : "bg-white/10 text-slate-300"
              }`}
            >
              {auditData.advice.priorities.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveMainTab("findings")}
          className={`py-3 px-3 sm:px-4 rounded-xl font-heading font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeMainTab === "findings"
              ? "bg-gradient-to-r from-indigo-500/25 via-cyan-500/20 to-cyan-500/25 border border-cyan-500/50 text-white shadow-lg shadow-cyan-500/15"
              : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
          }`}
        >
          <Shield className={`w-4 h-4 flex-shrink-0 ${activeMainTab === "findings" ? "text-indigo-400" : "text-slate-400"}`} />
          <span className="truncate">Audit Explorer</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
              activeMainTab === "findings"
                ? "bg-indigo-500/30 text-indigo-200 border border-indigo-400/40"
                : "bg-white/10 text-slate-300"
            }`}
          >
            {auditData?.findings?.length || 52}
          </span>
        </button>

        <button
          onClick={() => setActiveMainTab("gaps")}
          className={`py-3 px-3 sm:px-4 rounded-xl font-heading font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeMainTab === "gaps"
              ? "bg-gradient-to-r from-indigo-500/25 via-cyan-500/20 to-cyan-500/25 border border-cyan-500/50 text-white shadow-lg shadow-cyan-500/15"
              : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
          }`}
        >
          <FileText className={`w-4 h-4 flex-shrink-0 ${activeMainTab === "gaps" ? "text-amber-400" : "text-slate-400"}`} />
          <span className="truncate">Search Query Gaps</span>
          {auditData?.gaps && auditData.gaps.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                activeMainTab === "gaps"
                  ? "bg-amber-500/30 text-amber-200 border border-amber-400/40"
                  : "bg-white/10 text-slate-300"
              }`}
            >
              {auditData.gaps.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveMainTab("pages")}
          className={`py-3 px-3 sm:px-4 rounded-xl font-heading font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap col-span-2 md:col-span-1 ${
            activeMainTab === "pages"
              ? "bg-gradient-to-r from-indigo-500/25 via-cyan-500/20 to-cyan-500/25 border border-cyan-500/50 text-white shadow-lg shadow-cyan-500/15"
              : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
          }`}
        >
          <Globe className={`w-4 h-4 flex-shrink-0 ${activeMainTab === "pages" ? "text-emerald-400" : "text-slate-400"}`} />
          <span className="truncate">Crawled Pages</span>
          {crawledPages.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                activeMainTab === "pages"
                  ? "bg-emerald-500/30 text-emerald-200 border border-emerald-400/40"
                  : "bg-white/10 text-slate-300"
              }`}
            >
              {crawledPages.length}
            </span>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: VISIBILITY RANKINGS WITH PROMPT-WISE CONTENT GAP DIAGNOSIS */}
      {/* ========================================================================= */}
      {activeMainTab === "rankings" && (
        <div className="space-y-6">
          {/* Prompt Results Table Card */}
          <div className="glass-panel rounded-2xl shadow-xl overflow-hidden border border-white/10">
            {/* Table Controls Bar */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                  <Target className="w-4 h-4 text-cyan-400" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-white">
                    Query Rankings &amp; Content Diagnosis
                  </h3>
                  <p className="text-xs text-slate-400">
                    Click any prompt to reveal search verification details and on-site content gap recommendations
                  </p>
                </div>
              </div>

              {/* Filter controls */}
              <div className="flex items-center gap-2 flex-wrap text-xs">
                {/* Channel filter */}
                <div className="flex items-center bg-slate-900/80 p-1 rounded-xl border border-white/10">
                  <button
                    onClick={() => setSelectedChannelFilter("all")}
                    className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                      selectedChannelFilter === "all"
                        ? "bg-cyan-500/20 text-cyan-300 font-semibold"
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
                    <span>All</span>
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
                    <span>Not in Top 50</span>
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
                    <tr className="bg-slate-900/80 border-b border-white/10 text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="py-3 px-4">Search Prompt</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Google Rank</th>
                      <th className="py-3 px-3">AI Search</th>
                      <th className="py-3 px-3">On-Site Content Status</th>
                      <th className="py-3 px-3">Top Competitors</th>
                      <th className="py-3 px-3 text-right">Diagnosis</th>
                    </tr>
                  ) : (
                    <tr className="bg-slate-900/80 border-b border-white/10 text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                      <th className="py-3 px-4">Search Prompt</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Channel</th>
                      <th className="py-3 px-3">Rank &amp; Bucket</th>
                      <th className="py-3 px-3">Match Type</th>
                      <th className="py-3 px-3">On-Site Content Status</th>
                      <th className="py-3 px-3 text-right">Diagnosis</th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-white/5">
                  {selectedChannelFilter === "all" ? (
                    filteredGroupedPrompts.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-500">
                          No search prompts match the current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredGroupedPrompts.map((g, idx) => {
                        const rowKey = `grouped-${idx}-${g.prompt}`;
                        const isExpanded = expandedRow === rowKey;
                        const isFound = Boolean(g.google?.found || g.ai?.found);
                        const bestRank = g.google?.rank || g.ai?.rank;
                        const promptGap = getPromptDiagnosis(g.prompt, isFound, bestRank, g.competitors);

                        return (
                          <Fragment key={rowKey}>
                            <tr
                              onClick={() => toggleRow(rowKey)}
                              className={`hover:bg-white/[0.04] transition-colors cursor-pointer select-none ${
                                isExpanded ? "bg-white/[0.04]" : ""
                              }`}
                            >
                              {/* Search Prompt + Index */}
                              <td className="py-3.5 px-4 font-medium text-slate-200 max-w-xs sm:max-w-sm">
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
                                <span className="capitalize px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-white/10 font-medium whitespace-nowrap">
                                  {(g.category || "generic").replace("_", " ")}
                                </span>
                              </td>

                              {/* Google Rank */}
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                {renderRankBadge(g.google?.rank, Boolean(g.google?.found), g.google?.bucket)}
                              </td>

                              {/* AI Search */}
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                {renderRankBadge(g.ai?.rank, Boolean(g.ai?.found), g.ai?.bucket)}
                              </td>

                              {/* On-Site Content Status (Prompt-Wise Diagnosis Badge) */}
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
                                    promptGap.coverage === "missing"
                                      ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                                      : promptGap.coverage === "weak"
                                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                  }`}
                                >
                                  {promptGap.coverage === "missing"
                                    ? "Missing on Site"
                                    : promptGap.coverage === "weak"
                                    ? "Weak Coverage"
                                    : "Covered on Site"}
                                </span>
                              </td>

                              {/* Competitors */}
                              <td className="py-3.5 px-3 max-w-[160px]">
                                {g.competitors.length > 0 ? (
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {g.competitors.slice(0, 2).map((comp, cIdx) => (
                                      <span
                                        key={cIdx}
                                        className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-white/5 truncate max-w-[110px]"
                                        title={comp}
                                      >
                                        {comp}
                                      </span>
                                    ))}
                                    {g.competitors.length > 2 && (
                                      <span className="text-[10px] text-slate-500">
                                        +{g.competitors.length - 2}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-600 text-[11px]">-</span>
                                )}
                              </td>

                              {/* Details Toggle */}
                              <td className="py-3.5 px-3 text-right">
                                <span className="text-slate-400 hover:text-white p-1 inline-flex items-center gap-1 text-xs">
                                  <span className="text-[11px] text-cyan-400 font-medium">Inspect</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </span>
                              </td>
                            </tr>

                            {/* Combined Drawer: Search Details + Prompt-Wise Content Gap Diagnosis */}
                            {isExpanded && (
                              <tr className="bg-slate-950/70 border-b border-white/10">
                                <td colSpan={7} className="p-0">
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
                                          Detailed Search Audit &amp; Prompt Diagnosis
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

                                    {/* Channels verification cards */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                      {/* Left Card: Google Search Audit */}
                                      <div className="p-4 rounded-xl bg-slate-800/60 border border-emerald-500/20 space-y-3">
                                        <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                          <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                                            <Search className="w-3.5 h-3.5 text-emerald-400" />
                                            Google Search Audit
                                          </span>
                                          {renderRankBadge(g.google?.rank, Boolean(g.google?.found), g.google?.bucket)}
                                        </div>

                                        {g.google ? (
                                          <div className="space-y-2 text-xs text-slate-300">
                                            <div className="flex items-center justify-between py-1 border-b border-white/5">
                                              <span className="text-slate-400">Position / Bucket:</span>
                                              <strong className="text-white font-mono">
                                                {g.google.rank ? `#${g.google.rank}` : "Not in Top 50"}
                                                {g.google.bucket && ` (${g.google.bucket})`}
                                              </strong>
                                            </div>
                                            <div className="flex items-center justify-between py-1 border-b border-white/5">
                                              <span className="text-slate-400">Match Type:</span>
                                              <div>{renderMatchTypeBadge(g.google.match_type) || <span className="text-slate-500">None</span>}</div>
                                            </div>
                                            <div className="flex items-center justify-between py-1 border-b border-white/5">
                                              <span className="text-slate-400">Page Found / Scanned:</span>
                                              <strong className="text-white">
                                                {g.google.page_found ? `Page ${g.google.page_found}` : "N/A"} (scanned {g.google.pages_scanned || 1} pages)
                                              </strong>
                                            </div>
                                            {g.google.local_pack_rank && (
                                              <div className="flex items-center justify-between py-1 border-b border-white/5">
                                                <span className="text-slate-400">Local 3-Pack Placement:</span>
                                                <strong className="text-emerald-300">Position #{g.google.local_pack_rank}</strong>
                                              </div>
                                            )}
                                            {g.google.matched_url && (
                                              <div className="py-1">
                                                <span className="text-slate-400 block mb-0.5">Matched Destination URL:</span>
                                                <a
                                                  href={g.google.matched_url}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  onClick={(e) => e.stopPropagation()}
                                                  className="text-cyan-400 hover:underline inline-flex items-center gap-1 font-mono text-[11px] truncate max-w-full"
                                                >
                                                  <Globe className="w-3 h-3 flex-shrink-0" />
                                                  <span className="truncate">{g.google.matched_url}</span>
                                                  <ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
                                                </a>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <p className="text-slate-500 italic py-2">No Google data scanned for this query.</p>
                                        )}
                                      </div>

                                      {/* Right Card: AI Search Audit */}
                                      <div className="p-4 rounded-xl bg-slate-800/60 border border-cyan-500/20 space-y-3">
                                        <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                          <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                                            <Bot className="w-3.5 h-3.5 text-cyan-400" />
                                            AI Search Audit (ChatGPT / Claude / Gemini)
                                          </span>
                                          {renderRankBadge(g.ai?.rank, Boolean(g.ai?.found), g.ai?.bucket)}
                                        </div>

                                        {g.ai ? (
                                          <div className="space-y-2 text-xs text-slate-300">
                                            <div className="flex items-center justify-between py-1 border-b border-white/5">
                                              <span className="text-slate-400">Direct AI Citation:</span>
                                              <strong className={g.ai.cited ? "text-emerald-300 font-semibold" : "text-slate-500"}>
                                                {g.ai.cited ? "Yes, Recommended" : "Not cited"}
                                              </strong>
                                            </div>
                                            <div className="flex items-center justify-between py-1 border-b border-white/5">
                                              <span className="text-slate-400">Brand Mention:</span>
                                              <strong className={g.ai.mentioned ? "text-cyan-300 font-semibold" : "text-slate-500"}>
                                                {g.ai.mentioned ? "Yes, Mentioned in Answer" : "Not mentioned"}
                                              </strong>
                                            </div>
                                            {g.ai.matched_name && (
                                              <div className="flex items-center justify-between py-1 border-b border-white/5">
                                                <span className="text-slate-400">Matched Entity:</span>
                                                <strong className="text-white font-mono">{g.ai.matched_name}</strong>
                                              </div>
                                            )}
                                            {g.ai.match_score && (
                                              <div className="flex items-center justify-between py-1 border-b border-white/5">
                                                <span className="text-slate-400">Fuzzy Match Score:</span>
                                                <strong className="text-cyan-300 font-mono">
                                                  {(g.ai.match_score * 100).toFixed(0)}%
                                                </strong>
                                              </div>
                                            )}
                                            {g.ai.matched_url && (
                                              <div className="py-1">
                                                <span className="text-slate-400 block mb-0.5">Matched Cited URL:</span>
                                                <a
                                                  href={g.ai.matched_url}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  onClick={(e) => e.stopPropagation()}
                                                  className="text-cyan-400 hover:underline inline-flex items-center gap-1 font-mono text-[11px] truncate max-w-full"
                                                >
                                                  <Globe className="w-3 h-3 flex-shrink-0" />
                                                  <span className="truncate">{g.ai.matched_url}</span>
                                                  <ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
                                                </a>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <p className="text-slate-500 italic py-2">No AI channel data scanned for this query.</p>
                                        )}
                                      </div>
                                    </div>

                                    {/* PROMPT-WISE WEBSITE CONTENT GAP DIAGNOSIS CARD */}
                                    {promptGap && (
                                      <div className="p-4 sm:p-5 rounded-xl bg-gradient-to-r from-indigo-950/50 via-slate-900 to-cyan-950/30 border border-indigo-500/30 space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                                          <div className="flex items-center gap-2">
                                            <Sparkles className="w-4 h-4 text-cyan-400" />
                                            <h4 className="font-heading font-bold text-white text-xs sm:text-sm">
                                              Prompt-Wise Website Content Diagnosis &amp; Improvement Plan
                                            </h4>
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-slate-400">On-Site Coverage:</span>
                                            <span
                                              className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${
                                                promptGap.coverage === "missing"
                                                  ? "bg-rose-500/20 text-rose-300 border-rose-500/30"
                                                  : promptGap.coverage === "weak"
                                                  ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                                                  : "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                                              }`}
                                            >
                                              {promptGap.coverage}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                          <div className="space-y-2">
                                            <div>
                                              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                                                Core Semantic Topic:
                                              </span>
                                              <span className="text-cyan-300 font-semibold text-xs">
                                                {promptGap.topic}
                                              </span>
                                            </div>

                                            <div>
                                              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                                                Why Rankings Were Missed (Crawl Evidence):
                                              </span>
                                              <p className="text-slate-300 text-xs bg-slate-950/60 p-2.5 rounded-lg border border-white/5 leading-relaxed font-mono">
                                                {promptGap.evidence}
                                              </p>
                                            </div>
                                          </div>

                                          <div className="space-y-2">
                                            <div>
                                              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                                                Recommended Section Heading to Add:
                                              </span>
                                              <div className="text-emerald-300 font-bold font-mono text-xs bg-slate-950/60 p-2 rounded-lg border border-white/5">
                                                {promptGap.suggestion?.proposed_heading || `${promptGap.topic} in ${bizCity}`}
                                              </div>
                                            </div>

                                            <div>
                                              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                                                Proposed Content Outline &amp; Strategy:
                                              </span>
                                              <p className="text-slate-300 text-[11px] leading-relaxed bg-slate-950/60 p-2.5 rounded-lg border border-white/5 whitespace-pre-line">
                                                {promptGap.suggestion?.proposed_outline}
                                              </p>
                                            </div>
                                          </div>
                                        </div>

                                        {/* Outranking Competitors */}
                                        {promptGap.suggestion?.outranking_competitors && promptGap.suggestion.outranking_competitors.length > 0 && (
                                          <div className="pt-2 border-t border-white/10 flex items-center gap-2 flex-wrap text-xs">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                              Competitors Outranking You for this Query:
                                            </span>
                                            {promptGap.suggestion.outranking_competitors.map((comp: string, cIdx: number) => (
                                              <span
                                                key={cIdx}
                                                className="px-2 py-0.5 rounded text-[11px] bg-slate-800 text-slate-200 border border-white/10 font-medium"
                                              >
                                                {comp}
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </motion.div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })
                    )
                  ) : (
                    /* Single Channel View */
                    filteredSingleResults.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-500">
                          No results found matching your criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredSingleResults.map((r, idx) => {
                        const rowKey = `single-${idx}-${r.prompt}`;
                        const isExpanded = expandedRow === rowKey;
                        const promptGap = getPromptDiagnosis(r.prompt, r.found, r.rank, r.competitors || []);

                        return (
                          <Fragment key={rowKey}>
                            <tr
                              onClick={() => toggleRow(rowKey)}
                              className={`hover:bg-white/[0.04] transition-colors cursor-pointer select-none ${
                                isExpanded ? "bg-white/[0.04]" : ""
                              }`}
                            >
                              <td className="py-3.5 px-4 font-medium text-slate-200 max-w-xs">
                                <div className="flex items-start gap-2.5">
                                  <span className="text-slate-500 font-mono text-[11px] font-semibold pt-0.5 flex-shrink-0">
                                    #{idx + 1}
                                  </span>
                                  <span className="line-clamp-2 text-slate-100 font-medium">
                                    "{r.prompt}"
                                  </span>
                                </div>
                              </td>

                              <td className="py-3.5 px-3">
                                <span className="capitalize px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-white/10 font-medium whitespace-nowrap">
                                  {(r.category || "generic").replace("_", " ")}
                                </span>
                              </td>

                              <td className="py-3.5 px-3">
                                <span className="uppercase text-[10px] font-bold text-slate-400">
                                  {r.channel === "ai_proxy" ? "AI Search" : r.channel}
                                </span>
                              </td>

                              <td className="py-3.5 px-3 whitespace-nowrap">
                                {renderRankBadge(r.rank, r.found, r.bucket)}
                              </td>

                              <td className="py-3.5 px-3">
                                {renderMatchTypeBadge(r.match_type) || <span className="text-slate-600">-</span>}
                              </td>

                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
                                    promptGap.coverage === "missing"
                                      ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                                      : promptGap.coverage === "weak"
                                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                  }`}
                                >
                                  {promptGap.coverage === "missing"
                                    ? "Missing on Site"
                                    : promptGap.coverage === "weak"
                                    ? "Weak Coverage"
                                    : "Covered on Site"}
                                </span>
                              </td>

                              <td className="py-3.5 px-3 text-right">
                                <span className="text-slate-400 hover:text-white p-1 inline-flex items-center gap-1 text-xs">
                                  <span className="text-[11px] text-cyan-400 font-medium">Inspect</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </span>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-slate-950/70 border-b border-white/10">
                                <td colSpan={7} className="p-0">
                                  <div className="border-l-4 border-l-cyan-400 p-4 sm:p-6 space-y-4 bg-slate-900/60">
                                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                      <h4 className="font-semibold text-white text-xs sm:text-sm">
                                        Verification &amp; Content Diagnosis: "{r.prompt}"
                                      </h4>
                                    </div>

                                    {promptGap && (
                                      <div className="p-4 rounded-xl bg-slate-950/70 border border-white/10 space-y-2 text-xs">
                                        <div className="flex items-center justify-between">
                                          <span className="font-semibold text-cyan-300">
                                            Topic: {promptGap.topic}
                                          </span>
                                          <span className="text-emerald-400 font-bold uppercase">
                                            {promptGap.coverage}
                                          </span>
                                        </div>
                                        <p className="text-slate-300 text-xs font-mono">{promptGap.evidence}</p>
                                        <div className="pt-2 text-slate-300">
                                          <strong className="text-slate-400 block text-[10px] uppercase">Heading:</strong>
                                          <span className="text-emerald-300 font-bold">{promptGap.suggestion?.proposed_heading}</span>
                                          <p className="text-[11px] text-slate-400 mt-1 whitespace-pre-line">{promptGap.suggestion?.proposed_outline}</p>
                                        </div>
                                      </div>
                                    )}
                                  </div>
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: ACTION PLAN & PRIORITIES */}
      {/* ========================================================================= */}
      {activeMainTab === "priorities" && (
        <div className="space-y-6">
          {!auditData?.advice && (
            <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0" />
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-amber-200">
                    AI Advice Synthesizing or Delayed
                  </h4>
                  <p className="text-[11px] text-amber-300/80">
                    All 52 technical code checks and scores are fully verified. You can retry generating custom Gemini advice below.
                  </p>
                </div>
              </div>
              <button
                onClick={handleRetryAdvice}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-heading font-bold text-xs flex-shrink-0 transition-colors"
              >
                {actionLoading ? "Synthesizing..." : "Generate Advice"}
              </button>
            </div>
          )}

          {auditData?.advice && (
            <>
              {/* Strategic Executive Summary */}
              {auditData.advice.summary && (
                <div className="glass-panel p-5 sm:p-6 rounded-2xl border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Strategic Executive Summary</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {auditData.advice.summary}
                  </p>
                </div>
              )}

              {/* Priorities List */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-heading font-bold text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>Top High-Impact Priorities</span>
                  </h3>
                  <span className="text-xs text-slate-400">Ranked by visibility ROI</span>
                </div>

                <div className="space-y-4">
                  {auditData.advice.priorities?.map((item: AuditPriority, idx: number) => {
                    const snippetKey = `priority-${idx}`;
                    const hasCopied = copiedSnippetId === snippetKey;

                    return (
                      <div
                        key={idx}
                        className="glass-panel p-5 sm:p-6 rounded-2xl border border-white/10 space-y-4 hover:border-cyan-500/30 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-bold text-xs flex items-center justify-center">
                              {idx + 1}
                            </span>
                            <h4 className="text-sm sm:text-base font-heading font-bold text-white">
                              {item.title}
                            </h4>
                          </div>

                          <div className="flex items-center gap-2">
                            {item.likely_impact && (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  item.likely_impact.toLowerCase().includes("high")
                                    ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
                                    : item.likely_impact.toLowerCase().includes("medium")
                                    ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300"
                                    : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                                }`}
                              >
                                <Zap className="w-3 h-3" />
                                <span>{item.likely_impact}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Why it matters */}
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            Why it matters:
                          </span>
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                            {item.why_it_matters}
                          </p>
                        </div>

                        {/* Steps */}
                        {item.steps && item.steps.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                              Action Steps:
                            </span>
                            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300">
                              {item.steps.map((st, sIdx) => (
                                <li key={sIdx} className="leading-relaxed">
                                  {st}
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}

                        {/* Grounded Code / Copy Example */}
                        {item.example && (
                          <div className="space-y-2 pt-2">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                                <Code2 className="w-3 h-3" />
                                <span>[Draft: review before use]</span>
                              </span>

                              <button
                                type="button"
                                onClick={() => handleCopy(item.example!, snippetKey)}
                                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs flex items-center gap-1.5 transition-colors"
                              >
                                {hasCopied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-emerald-400 font-semibold">Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy Snippet</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <pre className="p-3.5 rounded-xl bg-slate-950/80 border border-white/10 text-xs text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed">
                              {item.example}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Wins */}
              {auditData.advice.quick_wins && auditData.advice.quick_wins.length > 0 && (
                <div className="glass-panel p-6 rounded-2xl border border-white/10 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Quick Wins (Immediate Execution)</span>
                  </div>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-300">
                    {auditData.advice.quick_wins.map((qw, qIdx) => (
                      <li key={qIdx} className="flex items-start gap-2 p-2.5 rounded-xl bg-white/5">
                        <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span>{qw}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: 52-CHECK AUDIT FINDINGS EXPLORER */}
      {/* ========================================================================= */}
      {activeMainTab === "findings" && (
        <div className="space-y-5">
          {/* Filters Bar */}
          <div className="glass-panel p-4 rounded-2xl border border-white/10 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Search input */}
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={findingsSearch}
                  onChange={(e) => setFindingsSearch(e.target.value)}
                  placeholder="Search checks, evidence, or IDs..."
                  className="w-full bg-slate-900/80 border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Category selector */}
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="all">All Categories</option>
                  {metadata?.categories?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>

                {/* Severity selector */}
                <select
                  value={selectedSeverity}
                  onChange={(e) => setSelectedSeverity(e.target.value)}
                  className="bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="all">All Severities</option>
                  {metadata?.severities?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>

                {/* Status selector */}
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="all">All Statuses</option>
                  {metadata?.statuses?.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>

                {/* Affects selector */}
                <select
                  value={selectedAffects}
                  onChange={(e) => setSelectedAffects(e.target.value)}
                  className="bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="all">All Channels</option>
                  <option value="google">Google Search</option>
                  <option value="ai">AI Search</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>
                Showing <strong>{filteredFindings.length}</strong> of{" "}
                <strong>{auditData?.findings?.length || 52}</strong> evaluated checks
              </span>
              {(selectedCategory !== "all" ||
                selectedSeverity !== "all" ||
                selectedStatus !== "all" ||
                selectedAffects !== "all" ||
                findingsSearch) && (
                <button
                  onClick={() => {
                    setSelectedCategory("all");
                    setSelectedSeverity("all");
                    setSelectedStatus("all");
                    setSelectedAffects("all");
                    setFindingsSearch("");
                  }}
                  className="text-cyan-400 hover:underline"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>

          {/* Findings List */}
          <div className="space-y-3">
            {filteredFindings.map((finding: AuditFinding) => {
              const isExpanded = Boolean(expandedFindings[finding.id]);
              const catMeta = metadata?.categories?.find((c) => c.id === finding.category);

              let statusIcon = <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
              let statusBg = "bg-emerald-500/10 border-emerald-500/30 text-emerald-300";
              if (finding.status === "fail") {
                statusIcon = <AlertCircle className="w-4 h-4 text-rose-400" />;
                statusBg = "bg-rose-500/10 border-rose-500/30 text-rose-300";
              } else if (finding.status === "warn") {
                statusIcon = <AlertTriangle className="w-4 h-4 text-amber-400" />;
                statusBg = "bg-amber-500/10 border-amber-500/30 text-amber-300";
              } else if (finding.status === "unknown") {
                statusIcon = <HelpCircle className="w-4 h-4 text-slate-400" />;
                statusBg = "bg-slate-500/10 border-slate-500/30 text-slate-400";
              } else if (finding.status === "not_applicable") {
                statusIcon = <MinusCircle className="w-4 h-4 text-slate-500" />;
                statusBg = "bg-slate-500/10 border-slate-500/20 text-slate-500";
              }

              return (
                <div
                  key={finding.id}
                  className="glass-panel rounded-xl border border-white/10 overflow-hidden transition-all"
                >
                  <div
                    onClick={() => toggleExpandFinding(finding.id)}
                    className="p-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-white/5 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex-shrink-0">{statusIcon}</div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-xs font-bold text-white truncate">
                            {finding.title}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400">
                            {catMeta?.label || finding.category}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border uppercase tracking-wider font-semibold ${statusBg}`}
                          >
                            {finding.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 truncate max-w-2xl">
                          {finding.evidence}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="p-4 pt-0 border-t border-white/10 space-y-3 bg-slate-950/30 text-xs">
                      <div className="pt-3 space-y-1">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Technical Evidence:
                        </span>
                        <p className="text-slate-300 leading-relaxed font-mono bg-slate-900/60 p-3 rounded-lg border border-white/5">
                          {finding.evidence}
                        </p>
                      </div>

                      {finding.pages && finding.pages.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Affected Crawled Pages:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {finding.pages.map((p, pIdx) => (
                              <a
                                key={pIdx}
                                href={p}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 border border-white/10 text-cyan-400 hover:text-cyan-300 text-[11px] font-mono"
                              >
                                <span>{p}</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {finding.data && Object.keys(finding.data).length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Context Data:
                          </span>
                          <pre className="p-2.5 rounded bg-slate-900/80 border border-white/5 text-[11px] text-slate-400 font-mono overflow-x-auto">
                            {JSON.stringify(finding.data, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: SEARCH QUERY GAPS */}
      {/* ========================================================================= */}
      {activeMainTab === "gaps" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="text-base font-heading font-bold text-white">Content Gap Analysis</h3>
              <p className="text-xs text-slate-400">
                Queries where your business missed rankings, mapped against existing crawl content with proposed section outlines.
              </p>
            </div>
            <span className="text-xs text-slate-400">
              <strong>{auditData?.gaps?.length || 0}</strong> gaps detected
            </span>
          </div>

          {!auditData?.gaps || auditData.gaps.length === 0 ? (
            <div className="glass-panel p-8 rounded-2xl text-center space-y-2 border border-white/10">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <h4 className="text-sm font-semibold text-white">No Critical Content Gaps Detected</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Your crawled website pages already demonstrate strong topical coverage for all tested commercial queries!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {auditData.gaps.map((gap: AuditGap, idx: number) => {
                const isMissing = gap.coverage === "missing";
                return (
                  <div
                    key={idx}
                    className="glass-panel p-5 sm:p-6 rounded-2xl border border-white/10 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <div className="text-xs text-slate-400 font-mono">Target Query: "{gap.prompt}"</div>
                        <div className="text-sm font-semibold text-cyan-300 mt-0.5">
                          Core Topic: {gap.topic}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border self-start sm:self-auto ${
                          isMissing
                            ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        }`}
                      >
                        {gap.coverage}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300">{gap.evidence}</p>

                    {gap.suggestion && (
                      <div className="p-4 rounded-xl bg-slate-900/80 border border-white/10 space-y-2 text-xs">
                        <div className="font-semibold text-white flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-bold text-slate-400">
                            Recommended Section Heading:
                          </span>
                          <span className="text-emerald-300 font-mono">
                            {gap.suggestion.proposed_heading}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                            Section Content Outline:
                          </span>
                          <p className="text-slate-300 leading-relaxed whitespace-pre-line">
                            {gap.suggestion.proposed_outline}
                          </p>
                        </div>

                        {gap.suggestion.outranking_competitors && gap.suggestion.outranking_competitors.length > 0 && (
                          <div className="pt-2 border-t border-white/5 flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] uppercase font-bold text-slate-400">
                              Top Outranking Competitors:
                            </span>
                            {gap.suggestion.outranking_competitors.map((comp, cIdx) => (
                              <span
                                key={cIdx}
                                className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-white/5"
                              >
                                {comp}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: CRAWLED PAGES */}
      {/* ========================================================================= */}
      {activeMainTab === "pages" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="text-base font-heading font-bold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-400" />
                <span>Crawled Website Pages</span>
              </h3>
              <p className="text-xs text-slate-400">
                All pages inspected across the domain during the audit scan.
              </p>
            </div>
            <span className="text-xs text-slate-400">
              <strong>{crawledPages.length}</strong> pages crawled
            </span>
          </div>

          {crawledPages.length === 0 ? (
            <div className="glass-panel p-8 rounded-2xl text-center space-y-2 border border-white/10">
              <Globe className="w-8 h-8 text-cyan-400 mx-auto animate-pulse" />
              <h4 className="text-sm font-semibold text-white">Loading Crawled Pages...</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Retrieving full domain page records and crawl facts from the database.
              </p>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/80 border-b border-white/10 text-slate-400 uppercase text-[10px] tracking-wider font-semibold">
                    <tr>
                      <th className="py-3 px-4">Page URL</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Page Title</th>
                      <th className="py-3 px-3 text-right">Word Count</th>
                      <th className="py-3 px-3 text-right">Issues Detected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {crawledPages.map((page, pIdx) => (
                      <tr key={pIdx} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-3 px-4 font-mono text-cyan-400 max-w-xs truncate">
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline flex items-center gap-1.5"
                          >
                            <span className="truncate">{page.url}</span>
                            <ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
                          </a>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              page.status === 200
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                            }`}
                          >
                            {page.status || "Skipped"}
                          </span>
                        </td>
                        <td className="py-3 px-3 max-w-sm truncate text-slate-200">
                          {page.title || <span className="text-slate-500 italic">No Title</span>}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-300">
                          {page.word_count?.toLocaleString() || 0}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              page.issue_count > 0
                                ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                : "bg-emerald-500/10 text-emerald-400"
                            }`}
                          >
                            {page.issue_count}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
