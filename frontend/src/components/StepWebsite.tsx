"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe,
  Building2,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  MapPin,
  Tag,
  Plus,
  X
} from "lucide-react";
import { analyzeWebsite } from "@/lib/api";
import { BusinessProfile } from "@/lib/types";

interface StepWebsiteProps {
  initialUrl?: string;
  onAnalyzed: (profile: BusinessProfile, url: string, pagesScanned: string[], warnings: string[]) => void;
}

export default function StepWebsite({ initialUrl = "", onAnalyzed }: StepWebsiteProps) {
  const [mode, setMode] = useState<"website" | "manual">("website");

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
    "Synthesizing business profile with Gemini AI..."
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
      unique_points: ["Established local business"],
      keywords: [
        manualType.trim().toLowerCase(),
        ...(manualCity ? [`${manualType.trim().toLowerCase()} in ${manualCity.trim().toLowerCase()}`] : [])
      ],
      language: "en",
      confidence: 1.0,
    };

    onAnalyzed(manualProfile, manualWebsite.trim(), [], []);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="max-w-2xl mx-auto space-y-6"
    >
      {/* Top Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          Step 1 &bull; Business Onboarding
        </div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
          Benchmark Your Search Visibility
        </h1>
        <p className="text-slate-400 text-sm md:text-base max-w-lg mx-auto">
          Scan your website automatically with AI, or enter your business details manually if you don't have a website yet.
        </p>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex items-center justify-center">
        <div className="inline-flex p-1 rounded-xl bg-slate-900/90 border border-white/10 shadow-lg">
          <button
            type="button"
            onClick={() => setMode("website")}
            className={`px-4 py-2 rounded-lg text-xs md:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${mode === "website"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25"
                : "text-slate-400 hover:text-white"
              }`}
          >
            <Globe className="w-4 h-4 text-cyan-400" />
            <span>Scan Website URL</span>
          </button>

          <button
            type="button"
            onClick={() => setMode("manual")}
            className={`px-4 py-2 rounded-lg text-xs md:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${mode === "manual"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25"
                : "text-slate-400 hover:text-white"
              }`}
          >
            <Building2 className="w-4 h-4 text-indigo-400" />
            <span>Enter Details Manually</span>
          </button>
        </div>
      </div>

      {/* Card Content based on Mode */}
      <div className="glass-panel p-6 md:p-8 rounded-2xl border border-white/10 shadow-2xl relative overflow-hidden">
        {/* Glow Effects */}
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {mode === "website" ? (
          /* =========================================================================
             MODE A: WEBSITE URL SCANNER
             ========================================================================= */
          <form onSubmit={handleAnalyze} className="space-y-6 relative z-10">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Website URL <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <Globe className="w-5 h-5 text-indigo-400" />
                </div>
                <input
                  type="text"
                  disabled={isAnalyzing}
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="https://example.com"
                  className={`w-full pl-11 pr-4 py-3.5 rounded-xl bg-slate-900/80 border text-white placeholder-slate-500 text-sm md:text-base focus:outline-none focus:ring-2 transition-all ${error
                      ? "border-rose-500/50 focus:ring-rose-500/30"
                      : "border-white/10 focus:border-indigo-500/50 focus:ring-indigo-500/20"
                    }`}
                />
              </div>
              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-xs text-rose-400 flex items-center gap-1.5 mt-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  {error}
                </motion.p>
              )}
            </div>

            {/* Quick Link to Manual Mode */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setMode("manual")}
                className="text-xs text-cyan-400 hover:text-cyan-300 hover:underline flex items-center gap-1"
              >
                <span>Don't have a website? Click here to enter details manually &rarr;</span>
              </button>
            </div>

            {/* Submit Button / Scanning Indicator */}
            <AnimatePresence mode="wait">
              {!isAnalyzing ? (
                <motion.button
                  key="btn-analyze"
                  type="submit"
                  className="w-full py-4 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 text-white font-heading font-bold text-sm md:text-base shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Analyze Website</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
              ) : (
                <motion.div
                  key="scanning-state"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="p-5 rounded-xl bg-slate-900/90 border border-indigo-500/30 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
                    <p className="text-sm font-semibold text-white">
                      {scanSteps[scanStep]}
                    </p>
                  </div>
                  {/* Progress track */}
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <motion.div
                      className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 rounded-full"
                      initial={{ width: "10%" }}
                      animate={{ width: `${((scanStep + 1) / scanSteps.length) * 100}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Reading navigation &amp; schema.org data</span>
                    <span>Step {scanStep + 1} of {scanSteps.length}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        ) : (
          /* =========================================================================
             MODE B: MANUAL BUSINESS DETAILS FORM
             ========================================================================= */
          <form onSubmit={handleManualSubmit} className="space-y-4 relative z-10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Business Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Business / Brand Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => {
                    setManualName(e.target.value);
                    if (manualErrors.name) setManualErrors((p) => ({ ...p, name: "" }));
                  }}
                  placeholder="e.g. Acme Studio or Skyline Cafe"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-sm focus:border-indigo-500 focus:outline-none"
                />
                {manualErrors.name && (
                  <p className="text-[11px] text-rose-400">{manualErrors.name}</p>
                )}
              </div>

              {/* Business Type */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Category / Industry <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={manualType}
                  onChange={(e) => {
                    setManualType(e.target.value);
                    if (manualErrors.type) setManualErrors((p) => ({ ...p, type: "" }));
                  }}
                  placeholder="e.g. IT Company, Cafe, Dental Clinic"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-sm focus:border-indigo-500 focus:outline-none"
                />
                {manualErrors.type && (
                  <p className="text-[11px] text-rose-400">{manualErrors.type}</p>
                )}
              </div>
            </div>

            {/* Location Fields */}
            <div className="space-y-2 pt-2 border-t border-white/5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                  Location Details
                </span>
                <label className="flex items-center gap-1.5 cursor-pointer text-xs text-slate-400 hover:text-white">
                  <input
                    type="checkbox"
                    checked={isOnlineOnly}
                    onChange={(e) => setIsOnlineOnly(e.target.checked)}
                    className="rounded border-slate-700 text-indigo-600 focus:ring-0"
                  />
                  <span>Online Only (No physical branch)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Country *</label>
                  <input
                    type="text"
                    value={manualCountry}
                    onChange={(e) => setManualCountry(e.target.value)}
                    placeholder="e.g. India"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">City {!isOnlineOnly && "*"}</label>
                  <input
                    type="text"
                    disabled={isOnlineOnly}
                    value={manualCity}
                    onChange={(e) => {
                      setManualCity(e.target.value);
                      if (manualErrors.city) setManualErrors((p) => ({ ...p, city: "" }));
                    }}
                    placeholder={isOnlineOnly ? "N/A" : "e.g. New York or London"}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:border-cyan-500 focus:outline-none disabled:opacity-40"
                  />
                  {manualErrors.city && (
                    <p className="text-[10px] text-rose-400">{manualErrors.city}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Area / Neighborhood</label>
                  <input
                    type="text"
                    disabled={isOnlineOnly}
                    value={manualArea}
                    onChange={(e) => setManualArea(e.target.value)}
                    placeholder="e.g. Downtown or West End"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:border-cyan-500 focus:outline-none disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            {/* Services & Offerings */}
            <div className="space-y-1.5 pt-2 border-t border-white/5">
              <label className="text-xs font-semibold text-slate-300">
                Key Services / Offerings <span className="text-slate-500 text-[11px] font-normal">(comma-separated)</span>
              </label>
              <textarea
                rows={2}
                value={manualOfferingsText}
                onChange={(e) => setManualOfferingsText(e.target.value)}
                placeholder="e.g. Web Development, Mobile Apps, Cloud Consulting, UI/UX Design"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:border-indigo-500 focus:outline-none resize-none"
              />
            </div>

            {/* Optional Website */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Website or Maps Link <span className="text-slate-500 text-[11px] font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={manualWebsite}
                onChange={(e) => setManualWebsite(e.target.value)}
                placeholder="e.g. https://example.com or leave blank"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-white/10 text-white text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Submit Button */}
            <div className="pt-3">
              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 text-white font-heading font-bold text-sm shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue to Business Profile</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Safety & Compliance Card */}
      <div className="p-4 rounded-xl bg-slate-900/40 border border-white/5 flex items-start gap-3 text-xs text-slate-400">
        <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
        <p>
          <strong className="text-slate-300">Omnichannel Visibility Check:</strong> Whether you scan a website or benchmark a local business profile, queries are matched against your registered domain or brand name across Google Search, Google Local 3-Pack, and AI citations.
        </p>
      </div>
    </motion.div>
  );
}
