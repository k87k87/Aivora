"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { 
  Building2, MapPin, Tag, Plus, X, Check, ArrowRight, ArrowLeft, 
  Sparkles, AlertTriangle, CheckCircle2, DollarSign, Users, Target
} from "lucide-react";
import { BusinessProfile } from "@/lib/types";

interface StepProfileProps {
  initialProfile: BusinessProfile;
  websiteUrl: string;
  pagesScanned: string[];
  warnings: string[];
  onContinue: (profile: BusinessProfile, count: number) => void;
  onBack: () => void;
  isLoadingPrompts: boolean;
  initialPromptCount?: number;
}

export default function StepProfile({
  initialProfile,
  websiteUrl,
  pagesScanned,
  warnings,
  onContinue,
  onBack,
  isLoadingPrompts,
  initialPromptCount = 35,
}: StepProfileProps) {
  const [profile, setProfile] = useState<BusinessProfile>(initialProfile);
  const [promptCount, setPromptCount] = useState<number>(initialPromptCount);
  
  // Chip input local states
  const [newOffering, setNewOffering] = useState("");
  const [newSignature, setNewSignature] = useState("");
  const [newAudience, setNewAudience] = useState("");
  const [newKeyword, setNewKeyword] = useState("");

  const addChip = (field: "offerings" | "signature_products" | "target_audience" | "keywords", val: string, setter: (s: string) => void) => {
    const trimmed = val.trim();
    if (trimmed && !profile[field].includes(trimmed)) {
      setProfile({
        ...profile,
        [field]: [...profile[field], trimmed]
      });
      setter("");
    }
  };

  const removeChip = (field: "offerings" | "signature_products" | "target_audience" | "keywords", index: number) => {
    setProfile({
      ...profile,
      [field]: profile[field].filter((_, i) => i !== index)
    });
  };

  const confidencePct = Math.round((profile.confidence || 0.9) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      className="max-w-3xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          Step 2 • Review & Edit Business Profile
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
          {websiteUrl ? "Extracted Business Intelligence" : "Review Business Profile"}
        </h1>
        <p className="text-slate-400 text-xs md:text-sm max-w-lg mx-auto">
          {websiteUrl ? (
            <>
              Scanned {pagesScanned.length} pages from <span className="text-cyan-300 font-mono text-xs">{websiteUrl}</span>. Verify and refine details before generating queries.
            </>
          ) : (
            <>
              Verify and refine your business profile details before generating customer search queries.
            </>
          )}
        </p>
      </div>

      {/* Confidence & Warnings Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/60 border border-white/10">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">AI Extraction Confidence:</span>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
            confidencePct >= 80 
              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" 
              : "bg-amber-500/20 text-amber-300 border-amber-500/30"
          }`}>
            <CheckCircle2 className="w-3 h-3" />
            {confidencePct}% Confidence
          </span>
        </div>
        <span className="text-xs text-slate-500">
          Language: <strong className="text-slate-300">{profile.language.toUpperCase()}</strong>
        </span>
      </div>

      {warnings && warnings.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>Extraction Notes & Recommendations:</span>
          </div>
          <ul className="list-disc list-inside text-xs text-amber-200/80 pl-2 space-y-0.5">
            {warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Profile Cards */}
      <div className="space-y-5">
        {/* Card 1: Core Identity */}
        <div className="glass-panel p-5 md:p-6 rounded-2xl border border-white/10 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-white/5">
            <Building2 className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Business Identity</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Business / Brand Name *</label>
              <input
                type="text"
                value={profile.business_name}
                onChange={(e) => setProfile({ ...profile, business_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Primary Business Type / Category *</label>
              <input
                type="text"
                value={profile.business_type}
                onChange={(e) => setProfile({ ...profile, business_type: e.target.value })}
                placeholder="e.g. IT Outsourcing, Specialty Cafe, Dental Clinic"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Card 2: Physical & Online Location */}
        <div className="glass-panel p-5 md:p-6 rounded-2xl border border-white/10 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-white/5">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">Location & Geo Target</h2>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={profile.location.is_online_only}
                onChange={(e) => setProfile({
                  ...profile,
                  location: { ...profile.location, is_online_only: e.target.checked }
                })}
                className="rounded border-slate-700 text-indigo-600 focus:ring-0"
              />
              <span>Online-Only Business</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Country *</label>
              <input
                type="text"
                value={profile.location.country}
                onChange={(e) => setProfile({
                  ...profile,
                  location: { ...profile.location, country: e.target.value }
                })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-sm focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">City {!profile.location.is_online_only && "*"}</label>
              <input
                type="text"
                disabled={profile.location.is_online_only}
                value={profile.location.city || ""}
                onChange={(e) => setProfile({
                  ...profile,
                  location: { ...profile.location, city: e.target.value }
                })}
                placeholder={profile.location.is_online_only ? "N/A (Online Only)" : "e.g. New York or London"}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-sm focus:border-cyan-500 focus:outline-none disabled:opacity-50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Neighborhood / Area</label>
              <input
                type="text"
                disabled={profile.location.is_online_only}
                value={profile.location.area || ""}
                onChange={(e) => setProfile({
                  ...profile,
                  location: { ...profile.location, area: e.target.value }
                })}
                placeholder="e.g. Downtown, West End"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-sm focus:border-cyan-500 focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>
        </div>

        {/* Card 3: Offerings & Signature Products */}
        <div className="glass-panel p-5 md:p-6 rounded-2xl border border-white/10 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-white/5">
            <Tag className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Offerings & Signature Products</h2>
          </div>

          {/* Offerings Chips */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">Main Services & Offerings</label>
            <div className="flex flex-wrap gap-1.5 min-h-[38px] p-2 rounded-xl bg-slate-900 border border-white/10">
              {profile.offerings.map((off, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-xs font-medium">
                  {off}
                  <button type="button" onClick={() => removeChip("offerings", idx)} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <div className="flex items-center gap-1 flex-1 min-w-[140px]">
                <input
                  type="text"
                  value={newOffering}
                  onChange={(e) => setNewOffering(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addChip("offerings", newOffering, setNewOffering);
                    }
                  }}
                  placeholder="+ Add offering & press Enter"
                  className="bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none px-2 py-0.5 w-full"
                />
              </div>
            </div>
          </div>

          {/* Signature Products Chips */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">Signature Products & Key Specialities</label>
            <div className="flex flex-wrap gap-1.5 min-h-[38px] p-2 rounded-xl bg-slate-900 border border-white/10">
              {profile.signature_products.map((sig, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-medium">
                  {sig}
                  <button type="button" onClick={() => removeChip("signature_products", idx)} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <div className="flex items-center gap-1 flex-1 min-w-[140px]">
                <input
                  type="text"
                  value={newSignature}
                  onChange={(e) => setNewSignature(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addChip("signature_products", newSignature, setNewSignature);
                    }
                  }}
                  placeholder="+ Add product & press Enter"
                  className="bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none px-2 py-0.5 w-full"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Card 4: Audience & Keywords */}
        <div className="glass-panel p-5 md:p-6 rounded-2xl border border-white/10 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-white/5">
            <Users className="w-4 h-4 text-purple-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Target Audience & Keywords</h2>
          </div>

          {/* Target Audience */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">Target Customer Demographics / Personas</label>
            <div className="flex flex-wrap gap-1.5 min-h-[38px] p-2 rounded-xl bg-slate-900 border border-white/10">
              {profile.target_audience.map((aud, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-500/30 text-purple-300 text-xs font-medium">
                  {aud}
                  <button type="button" onClick={() => removeChip("target_audience", idx)} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={newAudience}
                onChange={(e) => setNewAudience(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addChip("target_audience", newAudience, setNewAudience);
                  }
                }}
                placeholder="+ Add audience & press Enter"
                className="bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none px-2 py-0.5 flex-1 min-w-[140px]"
              />
            </div>
          </div>

          {/* Keywords */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">Discovery Keywords</label>
            <div className="flex flex-wrap gap-1.5 min-h-[38px] p-2 rounded-xl bg-slate-900 border border-white/10">
              {profile.keywords.map((kw, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-white/10 text-slate-300 text-xs font-medium">
                  {kw}
                  <button type="button" onClick={() => removeChip("keywords", idx)} className="hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addChip("keywords", newKeyword, setNewKeyword);
                  }
                }}
                placeholder="+ Add keyword & press Enter"
                className="bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none px-2 py-0.5 flex-1 min-w-[140px]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Prompt Count Selection (20, 35, 50) */}
      <div className="glass-panel p-5 md:p-6 rounded-2xl border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">
              Search Prompts to Generate
            </h2>
          </div>
          <span className="text-xs font-semibold text-cyan-400">
            Selected: {promptCount} Prompts
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Select how many diverse real customer search queries AI should generate for your business.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {[
            { count: 20, title: "20 Prompts", desc: "Core Search Benchmark" },
            { count: 35, title: "35 Prompts", desc: "Deep Omnichannel Coverage" },
            { count: 50, title: "50 Prompts (Recommended)", desc: "Comprehensive Visibility Audit" },
          ].map((opt) => (
            <button
              key={opt.count}
              type="button"
              disabled={isLoadingPrompts}
              onClick={() => setPromptCount(opt.count)}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                promptCount === opt.count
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

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          disabled={isLoadingPrompts}
          className="px-4 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-slate-400 hover:text-white text-xs md:text-sm font-semibold transition-all flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to URL</span>
        </button>

        <button
          type="button"
          onClick={() => onContinue(profile, promptCount)}
          disabled={isLoadingPrompts || !profile.business_name}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 text-white font-heading font-bold text-xs md:text-sm shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center gap-2 disabled:opacity-50"
        >
          {isLoadingPrompts ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Generating {promptCount} Customer Prompts...</span>
            </>
          ) : (
            <>
              <span>Generate {promptCount} Customer Prompts</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}
