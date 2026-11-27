import {
  BusinessProfile,
  SiteAnalyzeResponse,
  PromptItem,
  CheckStatusResponse,
  RunHistoryItem,
  HealthResponse,
  AuditMetadata,
  AuditData,
  AuditPage,
  AuditAdvice,
  AuditHistoryItem
} from "./types";

export function getApiBaseUrl(): string {
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    return "";
  }
  return process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
}

async function fetchJson<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${getApiBaseUrl()}${endpoint}`;
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
    });

    if (!res.ok) {
      let errorMsg = `Server error HTTP ${res.status}`;
      try {
        const errorData = await res.json();
        if (errorData.detail) {
          errorMsg = typeof errorData.detail === "string"
            ? errorData.detail
            : JSON.stringify(errorData.detail);
        }
      } catch {
        const text = await res.text();
        if (text) errorMsg = text.slice(0, 150);
      }

      if (res.status === 429) {
        throw new Error("Free tier rate limit reached. Please wait a moment and try again.");
      }
      throw new Error(errorMsg);
    }

    return await res.json();
  } catch (err: any) {
    if (err.message && err.message.includes("Failed to fetch")) {
      throw new Error(
        `Cannot connect to backend server at ${getApiBaseUrl() || "http://localhost:8000"}. Ensure FastAPI is running on port 8000.`
      );
    }
    throw err;
  }
}

export async function getHealth(): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/api/health");
}

export async function analyzeWebsite(url: string): Promise<SiteAnalyzeResponse> {
  return fetchJson<SiteAnalyzeResponse>("/api/site/analyze", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export async function generatePrompts(
  profile: BusinessProfile,
  count: number = 35
): Promise<PromptItem[]> {
  const res = await fetchJson<{ prompts: PromptItem[] }>("/api/prompts/generate", {
    method: "POST",
    body: JSON.stringify({ profile, count }),
  });
  return res.prompts;
}

export async function startCheck(
  website_url: string | null | undefined,
  profile: BusinessProfile,
  prompts: PromptItem[],
  channels: string[],
  depth: "quick" | "deep" = "deep"
): Promise<string> {
  const res = await fetchJson<{ run_id: string }>("/api/checks/run", {
    method: "POST",
    body: JSON.stringify({
      website_url: website_url || null,
      profile,
      prompts,
      channels,
      depth,
      bypass_cache: true
    }),
  });
  return res.run_id;
}

export async function getCheckStatus(runId: string): Promise<CheckStatusResponse> {
  return fetchJson<CheckStatusResponse>(`/api/checks/${runId}`);
}

export const getCheck = getCheckStatus;

export async function getRunHistory(): Promise<RunHistoryItem[]> {
  return fetchJson<RunHistoryItem[]>("/api/runs");
}

export const getRuns = getRunHistory;

export function exportCsvUrl(runId: string): string {
  return `${getApiBaseUrl()}/api/runs/${runId}/export.csv`;
}

export function exportPdfUrl(runId: string): string {
  return `${getApiBaseUrl()}/api/runs/${runId}/export.pdf`;
}

export async function deleteRun(runId: string): Promise<void> {
  await fetchJson<{ status: string; run_id: string }>(`/api/runs/${runId}`, {
    method: "DELETE",
  });
}

export async function clearCache(): Promise<{ status: string; deleted_entries: number }> {
  return fetchJson<{ status: string; deleted_entries: number }>("/api/runs/cache/clear", {
    method: "POST",
  });
}

// --- Audit API Endpoints ---

export async function getAuditMetadata(): Promise<AuditMetadata> {
  return fetchJson<AuditMetadata>("/api/audits/meta");
}

export async function createAudit(payload: {
  run_id?: string | null;
  website_url?: string | null;
  profile: BusinessProfile;
  mode: "website" | "presence";
  parent_audit_id?: string | null;
}): Promise<{ audit_id: string; mode: string; status: string; message: string }> {
  return fetchJson("/api/audits", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getAudit(auditId: string): Promise<AuditData> {
  return fetchJson<AuditData>(`/api/audits/${auditId}`);
}

export async function getAuditByRun(runId: string): Promise<{ id: string; status: string; mode: string } | null> {
  try {
    return await fetchJson<{ id: string; status: string; mode: string }>(`/api/audits/by-run/${runId}`);
  } catch {
    return null;
  }
}

export async function getAuditPages(auditId: string): Promise<{ audit_id: string; pages: AuditPage[]; total: number }> {
  return fetchJson<{ audit_id: string; pages: AuditPage[]; total: number }>(`/api/audits/${auditId}/pages`);
}

export async function rescanAudit(auditId: string): Promise<{ audit_id: string }> {
  return fetchJson<{ audit_id: string }>(`/api/audits/${auditId}/rescan`, {
    method: "POST",
  });
}

export async function compareAudits(auditId: string, otherId: string): Promise<any> {
  return fetchJson<any>(`/api/audits/${auditId}/compare/${otherId}`);
}

export async function retryAuditAdvice(auditId: string): Promise<{ audit_id: string; advice: AuditAdvice }> {
  return fetchJson<{ audit_id: string; advice: AuditAdvice }>(`/api/audits/${auditId}/advice/retry`, {
    method: "POST",
  });
}

export async function getAuditHistory(domain?: string): Promise<AuditHistoryItem[]> {
  const query = domain ? `?domain=${encodeURIComponent(domain)}` : "";
  return fetchJson<AuditHistoryItem[]>(`/api/audits${query}`);
}
