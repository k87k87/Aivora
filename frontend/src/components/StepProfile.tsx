"use client";

import { useState } from "react";
import {
  Building2,
  MapPin,
  Tag,
  Users,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { BusinessProfile } from "@/lib/types";
import { Btn, Field, inputCls, PageIntro, Pill, Section, TagInput } from "./AppShell";
import { cn } from "@/lib/utils";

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

  const confidencePct = Math.round((profile.confidence || 0.9) * 100);

  const updateLocation = (key: "country" | "city" | "area", val: string) => {
    setProfile({
      ...profile,
      location: {
        ...profile.location,
        [key]: val,
      },
    });
  };

  return (
    <div>
      <PageIntro
        kicker="Step 02 · Review & edit profile"
        title={
          <>
            What we <em className="text-signal">learned</em> about you
          </>
        }
      >
        {websiteUrl ? (
          <>
            Scanned {pagesScanned.length || 1} pages from{" "}
            <span className="font-mono text-foreground font-medium break-all">{websiteUrl}</span>. Verify and
            refine details before generating customer queries.
          </>
        ) : (
          <>Verify and refine your business profile before generating customer queries.</>
        )}
      </PageIntro>

      <div className="space-y-6">
        {/* Confidence Banner */}
        <div className="rise flex flex-wrap items-center justify-between gap-2 sm:gap-3 rounded-2xl sm:rounded-full border border-border bg-accent-soft text-accent-strong px-4 sm:px-5 py-2.5 text-xs sm:text-sm shadow-xs">
          <span className="flex items-center gap-2 font-medium">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>AI extraction confidence: <b className="font-mono">{confidencePct}%</b></span>
          </span>
          <span className="font-mono text-[11px] sm:text-xs uppercase tracking-wider">
            LANGUAGE · {profile.language?.toUpperCase() || "EN"}
          </span>
        </div>

        {/* Warnings Banner */}
        {warnings && warnings.length > 0 && (
          <div className="p-4 rounded-xl border border-warning/40 bg-warning/10 text-foreground space-y-1.5 text-xs">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-warning" />
              <span>Extraction Notes:</span>
            </div>
            <ul className="list-disc list-inside text-muted-foreground pl-2 space-y-0.5">
              {warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Business Identity Section */}
        <Section icon={<Building2 className="h-4 w-4" />} title="Business identity" delay={60}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business / brand name" req>
              <input
                value={profile.business_name}
                onChange={(e) => setProfile({ ...profile, business_name: e.target.value })}
                className={inputCls}
                placeholder="Business name"
              />
            </Field>

            <Field label="Primary industry / category" req>
              <input
                value={profile.business_type}
                onChange={(e) => setProfile({ ...profile, business_type: e.target.value })}
                className={inputCls}
                placeholder="e.g. Custom Software Engineering Firm"
              />
            </Field>
          </div>
        </Section>

        {/* Location & Geo Target Section */}
        <Section icon={<MapPin className="h-4 w-4" />} title="Location & geo target" delay={120}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Country" req>
              <input
                value={profile.location?.country || ""}
                onChange={(e) => updateLocation("country", e.target.value)}
                className={inputCls}
                placeholder="Country"
              />
            </Field>

            <Field label="City" req={!profile.location?.is_online_only}>
              <input
                value={profile.location?.city || ""}
                onChange={(e) => updateLocation("city", e.target.value)}
                className={inputCls}
                placeholder="City (e.g. Ahmedabad)"
              />
            </Field>

            <Field label="Area / Neighborhood">
              <input
                value={profile.location?.area || ""}
                onChange={(e) => updateLocation("area", e.target.value)}
                className={inputCls}
                placeholder="Area (e.g. SG Highway)"
              />
            </Field>
          </div>
        </Section>

        {/* 2-Column: Offerings & Audience */}
        <div className="grid gap-6 md:grid-cols-2">
          <Section icon={<Tag className="h-4 w-4" />} title="Offerings & signature" delay={180}>
            <div className="space-y-4">
              <Field label="Main services / capabilities" hint="Type & press Enter">
                <TagInput
                  value={profile.offerings || []}
                  onChange={(v) => setProfile({ ...profile, offerings: v })}
                  placeholder="+ Add service & press Enter"
                />
              </Field>

              <Field label="Signature products & solutions" hint="Type & press Enter">
                <TagInput
                  tone="accent"
                  value={profile.signature_products || []}
                  onChange={(v) => setProfile({ ...profile, signature_products: v })}
                  placeholder="+ Add product & press Enter"
                />
              </Field>
            </div>
          </Section>

          <Section icon={<Users className="h-4 w-4" />} title="Audience & keywords" delay={240}>
            <div className="space-y-4">
              <Field label="Target client personas" hint="Type & press Enter">
                <TagInput
                  value={profile.target_audience || []}
                  onChange={(v) => setProfile({ ...profile, target_audience: v })}
                  placeholder="+ Add persona & press Enter"
                />
              </Field>

              <Field label="Discovery keywords" hint="Type & press Enter">
                <TagInput
                  tone="accent"
                  value={profile.keywords || []}
                  onChange={(v) => setProfile({ ...profile, keywords: v })}
                  placeholder="+ Add keyword & press Enter"
                />
              </Field>
            </div>
          </Section>
        </div>

        {/* Search Prompts to Generate Section */}
        <Section
          icon={<Sparkles className="h-4 w-4" />}
          title="Search prompts to generate"
          right={<Pill tone="accent">Selected · {promptCount}</Pill>}
          delay={300}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              [20, "20 Prompts", "Core search benchmark"],
              [35, "35 Prompts", "Deep omnichannel coverage"],
              [50, "50 Prompts", "Full visibility audit · recommended"],
            ].map(([n, title, desc]) => {
              const isSelected = promptCount === n;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={isLoadingPrompts}
                  onClick={() => setPromptCount(n as number)}
                  className={cn(
                    "rounded-xl border border-border p-4 text-left lift cursor-pointer transition-all",
                    isSelected
                      ? "bg-accent-soft text-accent-strong ring-1 ring-accent/40 shadow-[var(--ink-shadow)]"
                      : "bg-card hover:bg-muted"
                  )}
                >
                  <span className="font-display text-4xl block font-bold text-foreground">
                    {n}
                  </span>
                  <span className="font-semibold text-sm block mt-0.5">{title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{desc}</span>
                </button>
              );
            })}
          </div>
        </Section>

        {/* Navigation Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
          <Btn variant="ghost" onClick={onBack} disabled={isLoadingPrompts} className="w-full sm:w-auto">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to URL</span>
          </Btn>

          <Btn
            variant="accent"
            onClick={() => onContinue(profile, promptCount)}
            disabled={isLoadingPrompts || !profile.business_name.trim()}
            className="w-full sm:w-auto"
          >
            {isLoadingPrompts ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating {promptCount} Customer Prompts...</span>
              </>
            ) : (
              <>
                <span>Generate {promptCount} Customer Prompts</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </Btn>
        </div>
      </div>
    </div>
  );
}
