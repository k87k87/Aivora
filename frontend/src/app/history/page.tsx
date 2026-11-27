"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  History,
  Search,
  MapPin,
  Calendar,
  Layers,
  ArrowRight,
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
import ScoreRing from "@/components/ScoreRing";
import { toast } from "sonner";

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

  const promptDelete = (
    e: React.MouseEvent,
    runId: string,
    businessName: string
  ) => {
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
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 glass-panel p-6 sm:p-8 rounded-2xl shadow-xl border border-white/10">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold mb-2">
            <History className="w-3.5 h-3.5 text-cyan-400" />
            Audit History
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-white">
            Past Visibility Scans
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-1">
            Review historical performance, compare visibility scores, and re-download audit reports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchHistory}
            className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all"
            title="Refresh history"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <a
            href="/"
            className="px-4 py-2.5 rounded-xl font-heading font-semibold text-xs sm:text-sm text-white bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 shadow-md shadow-indigo-500/20 transition-all flex items-center gap-2 shine-sweep"
          >
            <Search className="w-4 h-4" />
            <span>New Scan</span>
          </a>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-20 text-center space-y-3">
          <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-400">Loading audit history...</p>
        </div>
      ) : error ? (
        <div className="glass-panel p-8 rounded-2xl border border-rose-500/30 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
          <p className="text-sm font-semibold text-rose-200">Could not retrieve history</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">{error}</p>
          <button
            onClick={fetchHistory}
            className="px-4 py-2 bg-white/10 hover:bg-white/15 text-white rounded-lg text-xs font-medium"
          >
            Retry
          </button>
        </div>
      ) : runs.length === 0 ? (
        <div className="glass-panel p-12 rounded-2xl text-center space-y-4 border border-white/10">
          <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto">
            <Search className="w-8 h-8 text-indigo-400" />
          </div>
          <h2 className="font-heading text-lg font-semibold text-white">No scans recorded yet</h2>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Run your first AI visibility check to benchmark your business rankings on Google and AI Search engines.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-lg shadow-indigo-500/25 transition-all"
          >
            <span>Run Your First Check</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {runs.map((run, idx) => (
            <motion.div
              key={run.run_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              onClick={() => router.push(`/?run_id=${run.run_id}`)}
              className="glass-card p-5 sm:p-6 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-white/10 hover:border-cyan-500/40 hover:bg-white/[0.04] transition-all cursor-pointer group"
            >
              {/* Left Details */}
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-heading text-base font-bold text-white group-hover:text-cyan-300 transition-colors truncate">
                    {run.business_name}
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-800 text-slate-300 border border-white/10">
                    {run.business_type}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${run.status === "done"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                      : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                      }`}
                  >
                    {run.status}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-400 flex-wrap">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                    {run.business_city}, {run.business_country}
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    {formatDate(run.created_at)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-indigo-400" />
                    {run.total_prompts} Prompts Scanned
                  </span>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  {run.channels.map((ch) => (
                    <span
                      key={ch}
                      className="px-2 py-0.5 rounded text-[10px] bg-slate-900 border border-white/10 text-slate-300"
                    >
                      {ch === "google" ? "Google Search" : ch === "ai_proxy" ? "AI Search Proxy" : ch}
                    </span>
                  ))}
                </div>
              </div>

              {/* Right Score + Actions */}
              <div className="flex items-center gap-4 sm:border-l sm:border-white/10 sm:pl-6 justify-between sm:justify-end">
                <div className="flex items-center gap-3">
                  <ScoreRing score={run.overall_visibility_score} size={70} strokeWidth={5} />
                  <div className="text-left">
                    <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      Visibility
                    </p>
                    <p className="text-xs text-slate-200 font-bold">
                      {run.overall_visibility_score}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={exportPdfUrl(run.run_id)}
                    download
                    onClick={(e) => e.stopPropagation()}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all"
                    title="Download Full Report (PDF)"
                  >
                    <Download className="w-4 h-4 text-rose-400" />
                  </a>

                  <button
                    type="button"
                    onClick={(e) => promptDelete(e, run.run_id, run.business_name)}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-slate-400 hover:text-rose-400 transition-all cursor-pointer"
                    title="Delete Scan Result"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <Link
                    href={`/?run_id=${run.run_id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 hover:text-cyan-200 text-xs font-semibold flex items-center gap-1.5 transition-all group-hover:bg-cyan-500/30"
                  >
                    <span>View Results</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Custom Dark-Mode Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isDeleting && setDeleteTarget(null)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md"
            />

            {/* Modal Dialog Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 16 }}
              transition={{ type: "spring", duration: 0.35, bounce: 0.15 }}
              className="relative w-full max-w-md glass-panel p-6 sm:p-7 rounded-2xl border border-white/10 shadow-2xl z-10 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Subtle Red Aurora Glow */}
              <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 bg-rose-500/15 rounded-full blur-3xl pointer-events-none" />

              {/* Close 'X' Button */}
              <button
                type="button"
                onClick={() => !isDeleting && setDeleteTarget(null)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                disabled={isDeleting}
              >
                <X className="w-4 h-4" />
              </button>

              {/* Icon */}
              <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-400 mx-auto shadow-lg shadow-rose-500/10">
                <Trash2 className="w-7 h-7" />
              </div>

              {/* Content */}
              <div className="text-center mt-4 space-y-2">
                <h3 className="font-heading text-lg font-bold text-white">
                  Delete Audit Report?
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-sm mx-auto">
                  Are you sure you want to delete the visibility scan for{" "}
                  <span className="font-semibold text-white">
                    "{deleteTarget.businessName}"
                  </span>
                  ?
                </p>
                <p className="text-[11px] text-slate-500">
                  This will permanently remove all search rankings, competitor metrics, and query logs.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white font-medium text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white font-semibold text-xs sm:text-sm shadow-lg shadow-rose-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>Delete Report</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
