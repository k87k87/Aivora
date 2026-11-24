"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Building2, MapPin, Globe, Sparkles, Coffee, ArrowRight, Loader2, Compass } from "lucide-react";
import { BusinessInput } from "@/lib/types";

interface StepBusinessProps {
  initialValues: BusinessInput;
  onSubmit: (business: BusinessInput, count: number) => void;
  isLoading: boolean;
}

const COUNTRIES = [
  { name: "India", code: "in", flag: "🇮🇳" },
  { name: "United States", code: "us", flag: "🇺🇸" },
  { name: "United Kingdom", code: "uk", flag: "🇬🇧" },
  { name: "Canada", code: "ca", flag: "🇨🇦" },
  { name: "Australia", code: "au", flag: "🇦🇺" },
  { name: "United Arab Emirates", code: "ae", flag: "🇦🇪" },
  { name: "Germany", code: "de", flag: "🇩🇪" },
  { name: "France", code: "fr", flag: "🇫🇷" },
  { name: "Japan", code: "jp", flag: "🇯🇵" },
  { name: "Singapore", code: "sg", flag: "🇸🇬" },
  { name: "Netherlands", code: "nl", flag: "🇳🇱" },
  { name: "Brazil", code: "br", flag: "🇧🇷" },
  { name: "South Africa", code: "za", flag: "🇿🇦" },
];

const PRESETS = [
  {
    label: "Bournvita Cafe (India)",
    data: {
      name: "Bournvita Cafe",
      type: "Cafe",
      country: "India",
      country_code: "in",
      city: "Ahmedabad",
      area: "Prahladnagar",
      specialty: "Bournvita",
      extra: "Cozy student hangout with malt shakes and sandwiches",
      website: "https://www.bournvitacafe.in",
    },
  },
  {
    label: "Blue Bottle Coffee (USA)",
    data: {
      name: "Blue Bottle Coffee",
      type: "Cafe",
      country: "United States",
      country_code: "us",
      city: "San Francisco",
      area: "SoMa",
      specialty: "Single-origin pour-over coffee",
      extra: "Minimalist third-wave artisan cafe",
      website: "https://bluebottlecoffee.com",
    },
  },
  {
    label: "Monmouth Coffee (UK)",
    data: {
      name: "Monmouth Coffee Company",
      type: "Coffee Shop & Roastery",
      country: "United Kingdom",
      country_code: "uk",
      city: "London",
      area: "Covent Garden",
      specialty: "Artisan roasted whole beans",
      extra: "Historic central London roastery",
      website: "https://www.monmouthcoffee.co.uk",
    },
  },
];

export default function StepBusiness({
  initialValues,
  onSubmit,
  isLoading,
}: StepBusinessProps) {
  const [form, setForm] = useState<BusinessInput>(initialValues);
  const [promptCount, setPromptCount] = useState<number>(50);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Business name is required";
    if (!form.type.trim()) errs.type = "Business category / type is required";
    if (!form.city.trim()) errs.city = "City is required";
    if (!form.country.trim()) errs.country = "Country is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) {
      onSubmit(form, promptCount);
    }
  };

  const handleCountryChange = (countryName: string) => {
    const found = COUNTRIES.find((c) => c.name === countryName);
    setForm({
      ...form,
      country: countryName,
      country_code: found ? found.code : "us",
    });
  };

  const applyPreset = (preset: typeof PRESETS[0]["data"]) => {
    setForm(preset);
    setErrors({});
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35 }}
      className="max-w-3xl mx-auto"
    >
      {/* Step Header */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold mb-3">
          <Compass className="w-3.5 h-3.5 text-cyan-400" />
          Step 1 &bull; Business Profile
        </div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-white">
          Where does your business rank in AI &amp; Google search?
        </h1>
        <p className="text-slate-400 mt-2 text-sm sm:text-base max-w-xl mx-auto">
          Enter your business details below. Our AI will analyze your market and craft search prompts real customers use worldwide.
        </p>

        {/* Quick Presets */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs text-slate-500">Quick Fill Example:</span>
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p.data)}
              className="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all flex items-center gap-1.5"
            >
              <Sparkles className="w-3 h-3 text-cyan-400" />
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Form Card */}
      <form
        onSubmit={handleSubmit}
        className="glass-panel p-6 sm:p-8 rounded-2xl shadow-2xl space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* Business Name */}
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Business Name <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
              <input
                type="text"
                placeholder="e.g. Bournvita Cafe or Blue Bottle Coffee"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={`w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all ${errors.name ? "border-rose-500" : "border-white/10"
                  }`}
              />
            </div>
            {errors.name && (
              <p className="text-xs text-rose-400 mt-1">{errors.name}</p>
            )}
          </div>

          {/* Business Type */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Business Type / Category <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Coffee className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
              <input
                type="text"
                placeholder="e.g. Cafe, Dental Clinic, Law Firm"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className={`w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all ${errors.type ? "border-rose-500" : "border-white/10"
                  }`}
              />
            </div>
            {errors.type && (
              <p className="text-xs text-rose-400 mt-1">{errors.type}</p>
            )}
          </div>

          {/* Country Dropdown */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Country <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
              <select
                value={form.country}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer appearance-none"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.name} className="bg-slate-900 text-white">
                    {c.flag} {c.name} ({c.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* City */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              City <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
              <input
                type="text"
                placeholder="e.g. Ahmedabad or San Francisco"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className={`w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all ${errors.city ? "border-rose-500" : "border-white/10"
                  }`}
              />
            </div>
            {errors.city && (
              <p className="text-xs text-rose-400 mt-1">{errors.city}</p>
            )}
          </div>

          {/* Area / Neighborhood */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Area / Neighborhood <span className="text-slate-500 font-normal lowercase">(optional)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Prahladnagar, SoMa, Shoreditch"
              value={form.area || ""}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-900/80 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
          </div>

          {/* Best Product / Specialty */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Best Product / Specialty <span className="text-slate-500 font-normal lowercase">(optional)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Bournvita, Sourdough, Pour-over"
              value={form.specialty || ""}
              onChange={(e) => setForm({ ...form, specialty: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-900/80 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
          </div>

          {/* Website URL */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Website URL <span className="text-slate-500 font-normal lowercase">(optional)</span>
            </label>
            <input
              type="url"
              placeholder="https://example.com"
              value={form.website || ""}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-900/80 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
            />
          </div>

          {/* Extra context / details */}
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Additional Details / Target Audience <span className="text-slate-500 font-normal lowercase">(optional)</span>
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Quiet atmosphere for working, late night snacks, outdoor garden seating"
              value={form.extra || ""}
              onChange={(e) => setForm({ ...form, extra: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-900/80 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all resize-none"
            />
          </div>

          {/* Prompt Count Selection */}
          <div className="sm:col-span-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Number of Customer Search Prompts to Collect
              </label>
              <span className="text-xs font-semibold text-cyan-400">
                Selected: {promptCount} Prompts
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { count: 20, title: "20 Prompts", desc: "Core Search Benchmark" },
                { count: 35, title: "35 Prompts", desc: "Deep Omnichannel Coverage" },
                { count: 50, title: "50 Prompts (Recommended)", desc: "Google + ChatGPT + Claude Omnichannel" },
              ].map((opt) => (
                <button
                  key={opt.count}
                  type="button"
                  onClick={() => setPromptCount(opt.count)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${promptCount === opt.count
                    ? "bg-indigo-950/70 border-indigo-500 shadow-md shadow-indigo-500/20 ring-1 ring-indigo-500/50"
                    : "bg-slate-900/60 border-white/10 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                    }`}
                >
                  <span className="block text-xs font-bold text-white">{opt.title}</span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Submit Button */}
        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isLoading}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl font-heading font-semibold text-sm text-white bg-gradient-to-r from-indigo-500 via-indigo-600 to-cyan-500 hover:from-indigo-400 hover:via-indigo-500 hover:to-cyan-400 shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 shine-sweep cursor-pointer active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Generating {promptCount} Search Prompts...</span>
              </>
            ) : (
              <>
                <span>Generate {promptCount} Customer Prompts</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </motion.div>
  );
}
