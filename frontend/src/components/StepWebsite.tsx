"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Globe,
  Building2,
  ArrowRight,
  AlertCircle,
  Loader2,
  MapPin,
} from "lucide-react";
import { analyzeWebsite } from "@/lib/api";
import { BusinessProfile } from "@/lib/types";
import { Btn, Field, inputBaseCls, inputCls, PageIntro } from "./AppShell";
import { cn } from "@/lib/utils";

interface StepWebsiteProps {
  initialUrl?: string;
  onAnalyzed: (profile: BusinessProfile, url: string, pagesScanned: string[], warnings: string[]) => void;
}

export default function StepWebsite({ initialUrl = "", onAnalyzed }: StepWebsiteProps) {
  const [mode, setMode] = useState<"url" | "manual">("url");

  // Mode A: Website Scan State
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [scanStep, setScanStep] = useState(0);

  // Mode B: Manual Entry State
  const [manualName, setManualName] = useState("");
  const [manualType, setManualType] = useState("");
  const [manualCountry, setManualCountry] = useState("India");
  const [manualCity, setManualCity] = useState("");
  const [manualArea, setManualArea] = useState("");
  const [isOnlineOnly, setIsOnlineOnly] = useState(false);
  const [manualOfferingsText, setManualOfferingsText] = useState("");
  const [manualWebsite, setManualWebsite] = useState("");
  const [manualErrors, setManualErrors] = useState<Record<string, string>>({});

  const scanSteps = [
    "Validating URL & running SSRF safety checks...",
    "Crawling homepage and internal navigation links...",
    "Parsing HTML, headings & schema.org JSON-LD...",
    "Synthesizing business profile with Gemini AI...",
  ];

  const validateUrl = (input: string): boolean => {
    if (!input.trim()) {
      setError("Please enter a website URL.");
      return false;
    }
    const clean = input.trim();
    if (clean.includes("localhost") || clean.includes("127.0.0.1") || clean.includes("169.254")) {
      setError("Local and internal IP addresses are restricted for security.");
      return false;
    }
    setError(null);
    return true;
  };

  const handleAnalyze = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!validateUrl(url)) return;

    setIsAnalyzing(true);
    setError(null);
    setScanStep(0);

    const stepInterval = setInterval(() => {
      setScanStep((prev) => (prev < scanSteps.length - 1 ? prev + 1 : prev));
    }, 1800);

    try {
      const res = await analyzeWebsite(url.trim());
      clearInterval(stepInterval);
      onAnalyzed(res.profile, url.trim(), res.pages_scanned, res.warnings);
    } catch (err: any) {
      clearInterval(stepInterval);
      setIsAnalyzing(false);
      setError(err.message || "Failed to analyze website. Please check the URL.");
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!manualName.trim()) errs.name = "Business name is required.";
    if (!manualType.trim()) errs.type = "Business category / type is required.";
    if (!manualCountry.trim()) errs.country = "Country is required.";
    if (!isOnlineOnly && !manualCity.trim()) errs.city = "City is required for local ranking.";

    if (Object.keys(errs).length > 0) {
      setManualErrors(errs);
      return;
    }

    setManualErrors({});

    const offerings = manualOfferingsText
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const manualProfile: BusinessProfile = {
      business_name: manualName.trim(),
      business_type: manualType.trim(),
      offerings: offerings.length > 0 ? offerings : [manualType.trim()],
      signature_products: [],
      target_audience: ["Local customers", "Prospective clients"],
      location: {
        country: manualCountry.trim(),
        city: isOnlineOnly ? null : manualCity.trim(),
        area: isOnlineOnly ? null : manualArea.trim(),
        is_online_only: isOnlineOnly,
      },
      price_level: "$$",
      unique_points: ["Established business"],
      keywords: [
        manualType.trim().toLowerCase(),
        ...(manualCity ? [`${manualType.trim().toLowerCase()} in ${manualCity.trim().toLowerCase()}`] : []),
      ],
      language: "en",
      confidence: 1.0,
    };

    onAnalyzed(manualProfile, manualWebsite.trim(), [], []);
  };

  return (
    <div>
      <PageIntro
        kicker="Step 01 · Business onboarding"
        title={
          <>
            Are you <em className="text-signal">visible</em>
            <br />
            where customers ask?
          </>
        }
      >
        Scan your website automatically with AI, or enter your business details manually if you don&apos;t
        have a website yet.
      </PageIntro>

      <div className="grid gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
        {/* Left Form Area */}
        <div className="space-y-5 sm:space-y-6 lg:col-span-1 min-w-0">
          {/* Mode Switcher Tabs */}
          <div
            className="rise mb-0 grid w-full sm:w-fit grid-cols-2 rounded-full border border-border bg-card p-1 shadow-xs"
            style={{ animationDelay: "100ms" }}
          >
            {(
              [
                ["url", "Scan website URL", Globe],
                ["manual", "Enter manually", Building2],
              ] as const
            ).map(([k, l, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                className={cn(
                  "flex items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap",
                  mode === k
                    ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 shadow-xs"
                    : "hover:bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span className="truncate">{k === "manual" ? <><span className="sm:hidden">Enter manually</span><span className="hidden sm:inline">Enter details manually</span></> : l}</span>
              </button>
            ))}
          </div>

          <div key={mode} className="ink-card rise p-4 sm:p-7">
            {mode === "url" ? (
              <form onSubmit={handleAnalyze} className="space-y-5">
                <Field label="Website URL" req hint="full domain or landing page">
                  <div className="relative">
                    <Globe className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={url}
                      onChange={(e) => {
                        setUrl(e.target.value);
                        if (error) setError(null);
                      }}
                      disabled={isAnalyzing}
                      placeholder="https://example.com"
                      className={cn(inputBaseCls, "pl-11 pr-4 py-3 text-sm sm:text-base")}
                    />
                  </div>
                </Field>

                {/* Error Banner */}
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-3.5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </motion.div>
                )}

                {/* Scan Steps Progress */}
                {isAnalyzing && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="p-4 rounded-xl border border-border/80 bg-accent-soft/40 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-accent-strong flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Analyzing domain architecture
                      </span>
                      <span className="font-mono text-muted-foreground">
                        Step {scanStep + 1} of {scanSteps.length}
                      </span>
                    </div>

                    <p className="text-xs font-mono text-foreground">{scanSteps[scanStep]}</p>

                    <div className="w-full bg-border/40 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-500 rounded-full"
                        style={{ width: `${((scanStep + 1) / scanSteps.length) * 100}%` }}
                      />
                    </div>
                  </motion.div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setMode("manual")}
                    className="underline-grow text-left text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Don&apos;t have a website? Enter details manually &rarr;
                  </button>
                </div>

                <Btn
                  type="submit"
                  variant="accent"
                  size="lg"
                  disabled={isAnalyzing}
                  className="w-full"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Crawling Website Pages...</span>
                    </>
                  ) : (
                    <>
                      <span>Analyze website</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </Btn>
              </form>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Business / brand name" req>
                    <input
                      type="text"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="e.g. Acme Studio or Skyline Cafe"
                      className={cn(inputCls, manualErrors.name && "border-destructive")}
                    />
                    {manualErrors.name && (
                      <span className="text-[11px] text-destructive mt-1 block">
                        {manualErrors.name}
                      </span>
                    )}
                  </Field>

                  <Field label="Category / industry" req>
                    <input
                      type="text"
                      value={manualType}
                      onChange={(e) => setManualType(e.target.value)}
                      placeholder="e.g. IT Company, Cafe, Dental Clinic"
                      className={cn(inputCls, manualErrors.type && "border-destructive")}
                    />
                    {manualErrors.type && (
                      <span className="text-[11px] text-destructive mt-1 block">
                        {manualErrors.type}
                      </span>
                    )}
                  </Field>
                </div>

                <div className="rounded-xl border border-dashed border-border p-3.5 sm:p-4 bg-background/50">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <MapPin className="h-4 w-4 text-signal shrink-0" />
                      Location details
                    </span>
                    <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isOnlineOnly}
                        onChange={(e) => setIsOnlineOnly(e.target.checked)}
                        className="rounded accent-foreground"
                      />
                      <span>Online only (no physical branch)</span>
                    </label>
                  </div>

                  <div
                    className={cn(
                      "grid gap-3 transition-opacity sm:grid-cols-3",
                      isOnlineOnly && "pointer-events-none opacity-40"
                    )}
                  >
                    <Field label="Country" req>
                      <input
                        type="text"
                        value={manualCountry}
                        onChange={(e) => setManualCountry(e.target.value)}
                        className={inputCls}
                      />
                    </Field>
                    <Field label="City" req={!isOnlineOnly}>
                      <input
                        type="text"
                        value={manualCity}
                        onChange={(e) => setManualCity(e.target.value)}
                        placeholder="e.g. New York or London"
                        className={cn(inputCls, manualErrors.city && "border-destructive")}
                      />
                    </Field>
                    <Field label="Area">
                      <input
                        type="text"
                        value={manualArea}
                        onChange={(e) => setManualArea(e.target.value)}
                        placeholder="e.g. Downtown"
                        className={inputCls}
                      />
                    </Field>
                  </div>
                </div>

                <Field label="Key services / offerings" hint="comma-separated">
                  <textarea
                    rows={2}
                    value={manualOfferingsText}
                    onChange={(e) => setManualOfferingsText(e.target.value)}
                    placeholder="e.g. Web Development, Mobile Apps, UI/UX Design"
                    className={inputCls}
                  />
                </Field>

                <Field label="Website or maps link" hint="optional">
                  <input
                    type="text"
                    value={manualWebsite}
                    onChange={(e) => setManualWebsite(e.target.value)}
                    placeholder="e.g. https://example.com or leave blank"
                    className={inputCls}
                  />
                </Field>

                <Btn type="submit" variant="accent" size="lg" className="w-full">
                  <span>Continue to business profile</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Btn>
              </form>
            )}
          </div>
        </div>

        {/* Right Info Sidebar */}
        <aside className="space-y-4">
          <div
            className="rounded-2xl bg-gradient-to-br from-accent to-signal p-5 sm:p-6 text-accent-foreground rise lift shadow-[var(--ink-shadow)]"
            style={{ animationDelay: "150ms" }}
          >
            <p className="font-mono text-[11px] uppercase tracking-widest opacity-90 font-semibold">
              What you get
            </p>
            <ul className="mt-3 space-y-2.5 text-sm">
              {[
                "Rank on Google for up to 50 real customer questions",
                "Whether AI search mentions and cites you",
                "52-point website health and technical audit",
                "A step-by-step visibility action plan",
              ].map((t, i) => (
                <li key={t} className="flex gap-3 items-start">
                  <span className="font-display text-2xl leading-none font-bold opacity-80">
                    {i + 1}
                  </span>
                  <span className="leading-snug">{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
