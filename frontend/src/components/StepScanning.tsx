"use client";

import { Loader2, AlertCircle, CheckCircle2, Sparkles, ArrowRight, Clock } from "lucide-react";
import { CheckStatusResponse, BusinessProfile, BusinessInput, RunResultItem } from "@/lib/types";
import { Btn, PageIntro, Pill } from "./AppShell";

interface StepScanningProps {
  websiteUrl?: string;
  profile?: BusinessProfile | null;
  business?: BusinessInput;
  checkData: CheckStatusResponse | null;
  error: string | null;
  onRetry: () => void;
  onViewResults?: () => void;
}

interface PromptScanGroup {
  prompt: string;
  category?: string;
  channels: Record<string, RunResultItem>;
}

export default function StepScanning({
  websiteUrl,
  profile,
  business,
  checkData,
  error,
  onRetry,
  onViewResults,
}: StepScanningProps) {
  const done = checkData?.progress?.done || 0;
  const total = checkData?.progress?.total || 1;
  const percent = Math.min(100, Math.round((done / total) * 100));
  const isGeneratingResults = percent >= 100 || (total > 0 && done >= total);
  const results = checkData?.results || [];
  const selectedChannels = checkData?.channels || ["google", "ai_proxy"];
  const numChannels = Math.max(1, selectedChannels.length);
  const totalPrompts = Math.max(1, Math.round(total / numChannels));

  const bizName = profile?.business_name || business?.name || "Business";
  const bizCity = profile?.location?.city || business?.city || "";
  const bizCountry = profile?.location?.country || business?.country || "";

  // Group results by prompt
  const groupedPrompts = results.reduce<PromptScanGroup[]>((acc, item) => {
    let existing = acc.find((g) => g.prompt === item.prompt);
    if (!existing) {
      existing = {
        prompt: item.prompt,
        category: item.category,
        channels: {},
      };
      acc.push(existing);
    }
    existing.channels[item.channel] = item;
    if (!existing.category && item.category) {
      existing.category = item.category;
    }
    return acc;
  }, []);

  if (error) {
    return (
      <div>
        <PageIntro kicker="Step 04 · Scan issue" title="Visibility scan paused">
          An error occurred while connecting to search engines.
        </PageIntro>
        <div className="ink-card p-8 text-center space-y-4 max-w-lg mx-auto">
          <AlertCircle className="w-10 h-10 text-destructive mx-auto" />
          <h2 className="font-display text-2xl">Scan Encountered an Issue</h2>
          <p className="text-sm text-muted-foreground">{error}</p>
          <Btn variant="signal" onClick={onRetry} className="mt-2">
            Retry Visibility Scan
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageIntro
        kicker="Step 04 · Real-time scan"
        title={
          <>
            Listening to
            <br />
            <em className="text-signal">search engines</em>
          </>
        }
      >
        Checking Google &amp; AI search rankings for{" "}
        <b className="text-foreground">{bizName}</b>
        {bizCity ? ` in ${bizCity}${bizCountry ? `, ${bizCountry}` : ""}` : ""}.
      </PageIntro>

      <div className="grid gap-6 md:grid-cols-[1fr_1.4fr] items-start">
        {/* Left Radar Card */}
        <div className="ink-card rise flex flex-col items-center p-5 sm:p-8 text-center">
          <div className="relative grid h-40 w-40 sm:h-52 sm:w-52 place-items-center">
            <span className="absolute inset-0 rounded-full border border-border" />
            <span className="absolute inset-4 sm:inset-6 rounded-full border border-dashed border-border" />
            <span className="absolute inset-10 sm:inset-14 rounded-full border border-border" />
            <span
              className="absolute inset-0 rounded-full animate-[sweep_2.4s_linear_infinite]"
              style={{
                background:
                  "conic-gradient(from 0deg, transparent 70%, color-mix(in oklab, var(--accent) 90%, transparent))",
              }}
            />
            <span className="relative font-display text-5xl sm:text-6xl text-foreground font-bold">
              {percent}
              <span className="text-xl sm:text-2xl font-normal text-muted-foreground">%</span>
            </span>
          </div>

          <p className="mt-5 sm:mt-6 font-mono text-[11px] sm:text-xs uppercase tracking-widest text-muted-foreground">
            {groupedPrompts.length} / {totalPrompts} prompts · {done} / {total} channel queries
          </p>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full border border-border bg-muted">
            <div
              className="h-full bg-accent transition-all duration-300 rounded-full"
              style={{ width: `${percent}%` }}
            />
          </div>

          {isGeneratingResults ? (
            <div className="mt-5 w-full rounded-2xl border border-accent/40 bg-accent-soft/40 p-4 text-left rise shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground animate-spin">
                  <Loader2 className="h-4 w-4" />
                </span>
                <div>
                  <b className="text-xs text-foreground block font-sans">
                    Generating Visibility Report &amp; Audit...
                  </b>
                  <span className="text-[11px] text-muted-foreground block font-mono">
                    Queries finished. Synthesizing 52-point audit &amp; strategic plan.
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-dashed border-border/80 pt-2.5 text-[11px] font-mono">
                <div className="flex flex-wrap items-center justify-between gap-1 text-success">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Channel queries (Google &amp; AI)</span>
                  </span>
                  <span>100% Complete</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-foreground">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3 w-3 animate-spin text-accent-strong shrink-0" />
                    <span>52-Point Technical SEO &amp; Schema</span>
                  </span>
                  <span className="text-accent-strong animate-pulse">Evaluating</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3 text-signal shrink-0" />
                    <span>AI Gap &amp; Priority Strategy</span>
                  </span>
                  <span>Synthesizing</span>
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border/60">
                <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3 text-signal shrink-0" />
                  Assembling scorecard...
                </span>
                {onViewResults && (
                  <button
                    type="button"
                    onClick={onViewResults}
                    className="rounded-full bg-card border border-border px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer transition-all flex items-center gap-1 shadow-xs"
                  >
                    <span>View results</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-5 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border p-3.5 text-left text-xs bg-background/50">
              <div className="min-w-0 flex-1">
                <b className="text-foreground">Website audit running</b>
                <br />
                <span className="font-mono text-muted-foreground text-[11px] truncate block">
                  {websiteUrl || profile?.business_name || "crawling domain"}
                </span>
              </div>
              <Pill tone="accent">52 checks</Pill>
            </div>
          )}
        </div>

        {/* Right Live Feed Card */}
        <div className="ink-card rise p-4 sm:p-5" style={{ animationDelay: "120ms" }}>
          <div className="mb-3 flex items-center justify-between border-b border-dashed border-border pb-3">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-foreground">
              Live prompt feed
            </h2>
            <span className="font-mono text-xs text-muted-foreground">
              {groupedPrompts.length} / {totalPrompts}
            </span>
          </div>

          <ul className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
            {groupedPrompts.length === 0 ? (
              <li className="py-12 text-center text-xs text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-signal" />
                <span>Initiating parallel queries across search channels...</span>
              </li>
            ) : (
              [...groupedPrompts].reverse().map((g, idx) => {
                const gRes = g.channels["google"];
                const aiRes = g.channels["ai_proxy"];

                return (
                  <li
                    key={idx}
                    className="rise rounded-xl border border-border bg-background p-3 transition-colors hover:border-foreground"
                  >
                    <p className="break-words sm:truncate text-xs sm:text-sm font-medium text-foreground">
                      <span className="mr-2 font-mono text-xs text-muted-foreground">
                        #{groupedPrompts.length - idx}
                      </span>
                      “{g.prompt}”
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <span>Google:</span>
                        {gRes ? (
                          gRes.found ? (
                            <Pill tone="success">
                              {gRes.rank ? `#${gRes.rank}` : "Found"}
                            </Pill>
                          ) : gRes.error ? (
                            <Pill tone="warning">API Error</Pill>
                          ) : (
                            <Pill tone="destructive">Not in Top 50</Pill>
                          )
                        ) : (
                          <span className="text-[11px] font-mono text-muted-foreground">
                            Checking...
                          </span>
                        )}
                      </span>

                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <span>AI Search:</span>
                        {aiRes ? (
                          aiRes.found || aiRes.cited ? (
                            <Pill tone="success">Cited</Pill>
                          ) : (
                            <Pill tone="muted">Not cited</Pill>
                          )
                        ) : (
                          <span className="text-[11px] font-mono text-muted-foreground">
                            Checking...
                          </span>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
