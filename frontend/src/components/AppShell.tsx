"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, History, Radar, X, FileText, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const STEPS = [
  { step: 1, label: "Your website" },
  { step: 2, label: "Business profile" },
  { step: 3, label: "Customer prompts" },
  { step: 4, label: "Scanning" },
  { step: 5, label: "Results report" },
] as const;

interface AppShellProps {
  children: ReactNode;
  currentStep?: 1 | 2 | 3 | 4 | 5;
  onStepClick?: (step: 1 | 2 | 3 | 4 | 5) => void;
  canAccessStep?: (step: 1 | 2 | 3 | 4 | 5) => boolean;
  isPastRun?: boolean;
  onStartNewCheck?: () => void;
}

export function AppShell({
  children,
  currentStep = 1,
  onStepClick,
  canAccessStep,
  isPastRun = false,
  onStartNewCheck,
}: AppShellProps) {
  const pathname = usePathname();
  const isHistory = pathname === "/history";

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">
      {/* Sidebar (Desktop) & Sticky Top Header (Mobile/Tablet) */}
      <aside className="sticky top-0 border-b border-border bg-card/95 backdrop-blur-md text-foreground lg:h-screen lg:border-b-0 lg:border-r lg:border-border z-30 overflow-x-hidden">
        <div className="flex h-full flex-col gap-3 p-3.5 sm:px-6 sm:py-4 lg:gap-6 lg:p-5">
          {/* Top Brand Row + Mobile Quick Action */}
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="group flex items-center gap-2.5 sm:gap-3 min-w-0">
              <span className="grid h-9 w-9 sm:h-11 sm:w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-signal text-accent-foreground transition-transform duration-500 group-hover:rotate-[200deg] shadow-sm">
                <Radar className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 sm:gap-2 font-display text-xl sm:text-2xl leading-none truncate">
                  AI Visibility{" "}
                  <em className="rounded-full bg-signal px-1.5 sm:px-2 py-0.5 font-mono text-[9px] sm:text-[10px] not-italic text-signal-foreground shrink-0">
                    PRO
                  </em>
                </span>
                <span className="text-[10px] sm:text-[11px] text-muted-foreground block mt-0.5 truncate">
                  Google &amp; AI search scanner
                </span>
              </span>
            </Link>

            {/* Mobile Quick Link to Scan History / New Check */}
            <div className="flex items-center gap-2 lg:hidden shrink-0">
              {isHistory ? (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-strong"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New scan</span>
                </Link>
              ) : (
                <Link
                  href="/history"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <History className="h-3.5 w-3.5 text-signal" />
                  <span>History</span>
                </Link>
              )}
            </div>
          </div>

          {/* Navigation Area */}
          {isPastRun ? (
            /* Dedicated Navigation for Archived Past Run View */
            <nav className="flex items-center gap-2 overflow-x-auto lg:overflow-x-hidden pb-0.5 lg:pb-0 lg:flex-col lg:items-stretch lg:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <p className="hidden px-3 pt-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground lg:block">
                New check
              </p>
              <button
                type="button"
                onClick={() => {
                  if (onStartNewCheck) {
                    onStartNewCheck();
                  } else {
                    window.location.href = "/";
                  }
                }}
                className="group flex shrink-0 items-center gap-2 lg:gap-3 rounded-full lg:rounded-xl border border-border lg:border-0 bg-background lg:bg-transparent px-3 py-1.5 lg:px-3 lg:py-2.5 text-xs lg:text-sm transition-all text-left w-auto lg:w-full cursor-pointer lg:hover:translate-x-1 hover:bg-muted text-foreground"
              >
                <span className="grid h-6 w-6 lg:h-7 lg:w-7 shrink-0 place-items-center rounded-full border border-border font-mono text-xs bg-card transition-all group-hover:border-accent group-hover:text-accent-strong">
                  <Plus className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                </span>
                <span className="font-medium whitespace-nowrap">Start new check</span>
              </button>

              <p className="hidden px-3 pt-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground lg:block">
                Active report
              </p>
              <div className="flex shrink-0 items-center gap-2 lg:gap-3 rounded-full lg:rounded-xl px-3 py-1.5 lg:px-3 lg:py-2.5 text-xs lg:text-sm bg-accent-soft text-accent-strong font-semibold shadow-xs w-auto lg:w-full">
                <span className="grid h-6 w-6 lg:h-7 lg:w-7 shrink-0 place-items-center rounded-full border border-accent bg-accent text-accent-foreground font-mono text-[11px]">
                  <FileText className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                </span>
                <span className="whitespace-nowrap lg:truncate">Results report</span>
              </div>

              <p className="hidden px-3 pt-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground lg:block">
                Workspace
              </p>
              <Link
                href="/history"
                className="hidden lg:flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all hover:translate-x-1 hover:bg-muted text-foreground w-full"
              >
                <span className="grid h-7 w-7 place-items-center">
                  <History className="h-4 w-4" />
                </span>
                <span>Scan history</span>
              </Link>
            </nav>
          ) : !isHistory ? (
            /* Live Wizard Stepper */
            <nav className="flex items-center gap-1.5 lg:gap-1 overflow-x-auto lg:overflow-x-hidden pb-0.5 lg:pb-0 lg:flex-col lg:items-stretch [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <p className="hidden px-3 pt-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground lg:block">
                New check
              </p>

              {STEPS.map((s) => {
                const isActive = !isHistory && currentStep === s.step;
                const isPast = !isHistory && currentStep > s.step;

                // Step 4 (Scanning) is a transient progress state, never a manual click destination
                const isClickable = !isHistory && !isActive && (
                  canAccessStep
                    ? canAccessStep(s.step as 1 | 2 | 3 | 4 | 5)
                    : s.step !== 4 && (s.step === 1 || isPast)
                );

                return (
                  <button
                    key={s.step}
                    type="button"
                    disabled={!isClickable && !isActive}
                    onClick={() => {
                      if (isClickable && onStepClick) {
                        onStepClick(s.step as 1 | 2 | 3 | 4 | 5);
                      } else if (isHistory && s.step === 1) {
                        window.location.href = "/";
                      }
                    }}
                    className={cn(
                      "group flex shrink-0 items-center gap-2 lg:gap-3 rounded-full lg:rounded-xl px-2.5 py-1.5 lg:px-3 lg:py-2.5 text-xs lg:text-sm transition-all text-left w-auto lg:w-full select-none whitespace-nowrap",
                      isActive && "bg-accent-soft text-accent-strong font-semibold shadow-xs cursor-default",
                      isClickable && "text-foreground cursor-pointer lg:hover:translate-x-1 hover:bg-muted",
                      !isClickable && !isActive && "text-muted-foreground/40 opacity-40 cursor-not-allowed hover:bg-transparent"
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-6 w-6 lg:h-7 lg:w-7 shrink-0 place-items-center rounded-full border font-mono text-[10px] lg:text-[11px] transition-all",
                        isPast
                          ? "border-accent bg-accent text-accent-foreground group-hover:scale-105"
                          : isActive
                          ? "border-accent-strong bg-accent-strong text-accent-foreground"
                          : isClickable
                          ? "border-accent/40 text-foreground bg-card"
                          : "border-border/60 text-muted-foreground/40 bg-transparent"
                      )}
                    >
                      {isPast ? <Check className="h-3 w-3 lg:h-3.5 lg:w-3.5" /> : s.step}
                    </span>
                    <span className="lg:truncate">{s.label}</span>
                  </button>
                );
              })}

              <p className="hidden px-3 pt-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground lg:block">
                Workspace
              </p>

              <Link
                href="/history"
                className={cn(
                  "hidden lg:flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all hover:translate-x-1 hover:bg-muted w-full",
                  isHistory && "bg-accent-soft text-accent-strong font-semibold shadow-xs"
                )}
              >
                <span className="grid h-7 w-7 place-items-center">
                  <History className="h-4 w-4" />
                </span>
                <span>Scan history</span>
              </Link>
            </nav>
          ) : (
            /* History Desktop Sidebar Navigation */
            <nav className="hidden lg:flex lg:flex-col lg:gap-1">
              <p className="px-3 pt-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                New check
              </p>
              {STEPS.map((s) => (
                <button
                  key={s.step}
                  type="button"
                  disabled={s.step !== 1}
                  onClick={() => {
                    if (s.step === 1) window.location.href = "/";
                  }}
                  className={cn(
                    "group flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all text-left w-full select-none",
                    s.step === 1
                      ? "text-foreground cursor-pointer hover:translate-x-1 hover:bg-muted"
                      : "text-muted-foreground/40 opacity-40 cursor-not-allowed"
                  )}
                >
                  <span
                    className={cn(
                      "grid h-7 w-7 shrink-0 place-items-center rounded-full border font-mono text-[11px]",
                      s.step === 1 ? "border-accent/40 text-foreground bg-card" : "border-border/60 text-muted-foreground/40"
                    )}
                  >
                    {s.step}
                  </span>
                  <span className="truncate">{s.label}</span>
                </button>
              ))}

              <p className="px-3 pt-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Workspace
              </p>

              <Link
                href="/history"
                className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm bg-accent-soft text-accent-strong font-semibold shadow-xs w-full"
              >
                <span className="grid h-7 w-7 place-items-center">
                  <History className="h-4 w-4" />
                </span>
                <span>Scan history</span>
              </Link>
            </nav>
          )}

          {/* Engines online widget */}
          <div className="mt-auto hidden rounded-xl border border-border p-4 text-xs lg:block bg-background/50">
            <p className="font-mono uppercase tracking-widest text-muted-foreground text-[10px]">
              Engines online
            </p>
            {["Google Search", "AI Search"].map((t) => (
              <p key={t} className="mt-2 flex items-center gap-2 font-medium">
                <span className="h-2 w-2 rounded-full bg-success animate-[pulse-dot_1.8s_infinite]" />
                {t}
              </p>
            ))}
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-accent transition-all duration-700"
                style={{ width: `${isPastRun || isHistory ? 100 : Math.max(currentStep, 1) * 20}%` }}
              />
            </div>
            <p className="mt-1.5 text-muted-foreground font-mono text-[11px]">
              {isPastRun ? "Archived scan report" : isHistory ? "Browsing history" : `Step ${currentStep} of 5`}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="min-w-0 px-4 py-5 sm:px-8 sm:py-8 lg:px-10 lg:py-10 max-w-6xl mx-auto w-full">
        {children}
      </main>
    </div>
  );
}

export function PageIntro({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="rise mb-6 sm:mb-10 grid gap-4 sm:gap-6 border-b border-border pb-6 sm:pb-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:items-end">
      <div className="min-w-0">
        <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-widest text-signal font-semibold">
          {kicker}
        </span>
        <h1 className="mt-2 sm:mt-3 font-display text-3xl sm:text-5xl lg:text-6xl leading-[0.98] tracking-tight text-foreground break-words">
          {title}
        </h1>
      </div>
      {children && (
        <div className="text-muted-foreground md:border-l md:border-border md:pl-6 text-xs sm:text-sm leading-relaxed min-w-0">
          {children}
        </div>
      )}
    </div>
  );
}

export function Btn({
  children,
  variant = "ink",
  size = "md",
  className,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "ink" | "accent" | "ghost" | "signal" | "destructive";
  size?: "sm" | "md" | "lg";
}) {
  return (
    <button
      {...p}
      className={cn(
        "group inline-flex items-center justify-center gap-2 rounded-full border border-border font-semibold shadow-[var(--ink-shadow)] lift disabled:opacity-40 cursor-pointer transition-all",
        size === "sm" && "px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs",
        size === "md" && "px-4 py-2.5 sm:px-6 sm:py-3 text-xs sm:text-sm",
        size === "lg" && "px-5 py-3.5 sm:px-6 sm:py-4 text-sm sm:text-base",
        variant === "ink" && "border-transparent bg-primary text-primary-foreground hover:brightness-105",
        variant === "accent" &&
          "border-transparent bg-gradient-to-r from-accent to-signal text-accent-foreground hover:brightness-105",
        variant === "signal" &&
          "border-transparent bg-gradient-to-r from-signal to-accent text-accent-foreground hover:brightness-105",
        variant === "ghost" && "bg-card text-foreground hover:bg-muted",
        variant === "destructive" &&
          "border-transparent bg-destructive text-destructive-foreground hover:opacity-90",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  req,
  hint,
  children,
}: {
  label: string;
  req?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 flex flex-wrap items-baseline gap-1 font-mono text-[10px] sm:text-[11px] uppercase tracking-widest text-foreground/80">
        <span>{label}</span>
        {req && <span className="text-signal">*</span>}
        {hint && <span className="normal-case tracking-normal text-muted-foreground">({hint})</span>}
      </span>
      {children}
    </label>
  );
}

export const inputBaseCls =
  "w-full rounded-lg border border-border/40 bg-background text-sm outline-none transition-all placeholder:text-muted-foreground/70 hover:border-border focus:border-foreground focus:bg-card focus:shadow-[var(--ink-shadow)]";

export const inputCls = `${inputBaseCls} px-3.5 py-2.5 sm:px-4 sm:py-3`;

export function TagInput({
  value,
  onChange,
  placeholder,
  tone = "muted",
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  tone?: "muted" | "accent" | "signal";
}) {
  const [draft, setDraft] = useState("");
  return (
    <div className="flex flex-wrap gap-2 rounded-lg border border-border/40 bg-background p-2 transition-colors focus-within:border-foreground hover:border-border">
      {value.map((t) => (
        <span
          key={t}
          className={cn(
            "group inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-medium transition-transform sm:hover:-rotate-2",
            tone === "accent"
              ? "bg-accent-soft text-accent-strong"
              : tone === "signal"
              ? "bg-signal text-signal-foreground"
              : "bg-muted text-foreground"
          )}
        >
          <span className="truncate">{t}</span>
          <button
            type="button"
            aria-label={`Remove ${t}`}
            onClick={() => onChange(value.filter((x) => x !== t))}
            className="rounded-full opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            e.preventDefault();
            onChange([...value, draft.trim()]);
            setDraft("");
          }
        }}
        placeholder={placeholder}
        className="min-w-[140px] sm:min-w-40 flex-1 bg-transparent px-2 py-1 text-xs outline-none"
      />
    </div>
  );
}

export function Section({
  icon,
  title,
  right,
  children,
  className,
  delay = 0,
}: {
  icon?: ReactNode;
  title: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <section className={cn("ink-card rise p-4 sm:p-6", className)} style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-4 sm:mb-5 flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-b border-dashed border-border pb-3">
        <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest text-foreground">
          {icon}
          <span>{title}</span>
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Pill({
  tone = "muted",
  children,
  className,
}: {
  tone?: "success" | "destructive" | "warning" | "muted" | "accent";
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
        tone === "success" && "bg-success text-accent-foreground",
        tone === "destructive" && "bg-destructive text-destructive-foreground",
        tone === "warning" && "bg-warning text-foreground",
        tone === "accent" && "bg-accent-soft text-accent-strong",
        tone === "muted" && "bg-muted text-foreground",
        className
      )}
    >
      {children}
    </span>
  );
}
