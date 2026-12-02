"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Search,
  ArrowUpRight,
  Download,
  FileText,
  AlertCircle,
  RefreshCw,
  Trash2,
  Loader2,
  X,
} from "lucide-react";
import { getRuns, exportCsvUrl, exportPdfUrl, deleteRun } from "@/lib/api";
import { RunHistoryItem } from "@/lib/types";
import { toast } from "sonner";
import { AppShell, Btn, PageIntro, Pill } from "@/components/AppShell";

export default function HistoryPage() {
  const router = useRouter();
  const [runs, setRuns] = useState<RunHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    runId: string;
    businessName: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getRuns();
      setRuns(data);
    } catch (err: any) {
      setError(err.message || "Failed to load run history.");
    } finally {
      setLoading(false);
    }
  };

  const promptDelete = (e: React.MouseEvent, runId: string, businessName: string) => {
    e.stopPropagation();
    setDeleteTarget({ runId, businessName });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteRun(deleteTarget.runId);
      setRuns((prev) => prev.filter((r) => r.run_id !== deleteTarget.runId));
      toast.success(`Deleted audit report for "${deleteTarget.businessName}"`);
      setDeleteTarget(null);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete report.");
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && deleteTarget && !isDeleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleteTarget, isDeleting]);

  useEffect(() => {
    fetchHistory();
  }, []);

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <AppShell>
      <div>
        <PageIntro kicker="Archive" title={<>Past <em className="text-signal">scans</em></>}>
          Every visibility audit and technical benchmark you&apos;ve run, ready to reopen or export.
        </PageIntro>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
          <span className="font-mono text-xs text-muted-foreground uppercase tracking-widest">
            {runs.length} {runs.length === 1 ? "audit recorded" : "audits recorded"}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchHistory}
              className="p-2 rounded-full border border-border bg-card hover:bg-muted transition-all cursor-pointer shadow-xs"
              title="Refresh history"
            >
              <RefreshCw className={`w-4 h-4 text-foreground ${loading ? "animate-spin" : ""}`} />
            </button>

            <Link href="/">
              <Btn variant="signal" size="sm">
                <Search className="w-3.5 h-3.5" />
                <span>New Scan</span>
              </Btn>
            </Link>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="py-24 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-signal animate-spin mx-auto" />
            <p className="text-sm font-medium text-foreground">Loading audit history...</p>
          </div>
        ) : error ? (
          <div className="ink-card p-8 border-destructive/40 text-center space-y-3 max-w-md mx-auto">
            <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
            <p className="text-sm font-semibold text-destructive">Could not retrieve history</p>
            <p className="text-xs text-muted-foreground">{error}</p>
            <Btn variant="ghost" onClick={fetchHistory} className="text-xs">
              Retry
            </Btn>
          </div>
        ) : runs.length === 0 ? (
          <div className="ink-card p-12 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent-strong grid place-items-center mx-auto">
              <Search className="w-6 h-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-foreground">No scans recorded yet</h2>
            <p className="text-xs text-muted-foreground">
              Run your first AI visibility check to benchmark your business rankings on Google and AI search engines.
            </p>
            <Link href="/">
              <Btn variant="accent" className="mt-2 text-xs">
                <span>Run Your First Check</span>
                <ArrowUpRight className="w-4 h-4" />
              </Btn>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
            {runs.map((h, i) => {
              const visibilityScore = Math.round(h.overall_visibility_score || 0);
              const auditScore = h.audit_score != null ? Math.round(h.audit_score) : null;
              const promptsCount = h.total_prompts || 35;

              return (
                <div
                  key={h.run_id}
                  onClick={() => router.push(`/?run_id=${h.run_id}`)}
                  className="ink-card lift rise group block p-4 sm:p-6 cursor-pointer relative"
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Pill tone={h.status === "done" ? "success" : "warning"}>
                          {h.status === "done" ? "Completed" : h.status}
                        </Pill>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {formatDate(h.created_at)}
                        </span>
                      </div>
                      <h2 className="truncate font-display text-2xl sm:text-3xl font-bold text-foreground group-hover:text-signal transition-colors">
                        {h.business_name}
                      </h2>
                      <p className="font-mono text-xs text-muted-foreground truncate mt-0.5">
                        {h.website_url || h.business_type}
                      </p>
                    </div>

                    <span className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-full border border-border bg-card transition-all group-hover:rotate-45 group-hover:bg-accent group-hover:text-accent-foreground shadow-xs">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>

                  {/* Metrics Row */}
                  <div className="mt-5 sm:mt-6 grid grid-cols-3 gap-2 sm:gap-3 border-t border-dashed border-border pt-4">
                    <div>
                      <span className="block font-display text-2xl sm:text-4xl font-bold text-foreground">
                        {visibilityScore}%
                      </span>
                      <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest text-muted-foreground">
                        Visibility
                      </span>
                    </div>

                    <div>
                      <span className="block font-display text-2xl sm:text-4xl font-bold text-success">
                        {auditScore !== null ? `${auditScore}%` : "—"}
                      </span>
                      <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest text-muted-foreground">
                        Audit
                      </span>
                    </div>

                    <div>
                      <span className="block font-display text-2xl sm:text-4xl font-bold text-foreground">
                        {promptsCount}
                      </span>
                      <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest text-muted-foreground">
                        Prompts
                      </span>
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div
                    className="mt-5 pt-3.5 border-t border-border/50 flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      <a
                        href={exportPdfUrl(h.run_id)}
                        download
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted transition-colors"
                        title="Download PDF"
                      >
                        <Download className="w-3.5 h-3.5 text-signal" />
                        <span>PDF</span>
                      </a>

                      <a
                        href={exportCsvUrl(h.run_id)}
                        download
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted transition-colors"
                        title="Download CSV"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => promptDelete(e, h.run_id, h.business_name)}
                      className="text-muted-foreground hover:text-destructive p-1 rounded-md hover:bg-destructive/10 transition-colors cursor-pointer"
                      title="Delete record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Delete Confirmation Popup Modal */}
        <AnimatePresence>
          {deleteTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="ink-card max-w-md w-full p-6 shadow-2xl space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-10 h-10 rounded-full bg-destructive/10 text-destructive grid place-items-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <button
                    type="button"
                    onClick={() => !isDeleting && setDeleteTarget(null)}
                    className="p-1 rounded-full hover:bg-muted text-muted-foreground cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <h3 className="font-display text-2xl font-bold text-foreground">
                    Delete Audit Report?
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Are you sure you want to delete the audit report for{" "}
                    <strong className="text-foreground">&ldquo;{deleteTarget.businessName}&rdquo;</strong>? This
                    action cannot be undone.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <Btn
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(null)}
                    disabled={isDeleting}
                  >
                    Cancel
                  </Btn>

                  <Btn
                    variant="destructive"
                    size="sm"
                    onClick={confirmDelete}
                    disabled={isDeleting}
                  >
                    {isDeleting ? "Deleting..." : "Delete Audit"}
                  </Btn>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}
