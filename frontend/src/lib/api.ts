import {
  BusinessInput,
  PromptItem,
  CheckStatusResponse,
  RunHistoryItem,
  HealthResponse,
} from "./types";

export function getApiBaseUrl(): string {
  // When accessed via an external tunnel (e.g. ngrok) or remote device,
  // use relative URLs so Next.js server proxies /api requests locally without CORS or Mixed Content blocks.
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

export async function generatePrompts(
  business: BusinessInput,
  count: number = 10
): Promise<PromptItem[]> {
  const res = await fetchJson<{ prompts: PromptItem[] }>("/api/prompts/generate", {
    method: "POST",
    body: JSON.stringify({ business, count }),
  });
  return res.prompts;
}

export async function startCheck(
  business: BusinessInput,
  prompts: PromptItem[],
  channels: string[],
  bypass_cache: boolean = true
): Promise<string> {
  const res = await fetchJson<{ run_id: string }>("/api/checks/run", {
    method: "POST",
    body: JSON.stringify({ business, prompts, channels, bypass_cache }),
  });
  return res.run_id;
}

export async function clearCache(): Promise<{ status: string; deleted_entries: number }> {
  return fetchJson<{ status: string; deleted_entries: number }>("/api/runs/cache/clear", {
    method: "POST",
  });
}

export async function getCheck(run_id: string): Promise<CheckStatusResponse> {
  return fetchJson<CheckStatusResponse>(`/api/checks/${run_id}`);
}

export async function getRuns(): Promise<RunHistoryItem[]> {
  return fetchJson<RunHistoryItem[]>("/api/runs");
}

export function exportCsvUrl(run_id: string): string {
  return `${getApiBaseUrl()}/api/runs/${run_id}/export.csv`;
}

export async function deleteRun(run_id: string): Promise<void> {
  await fetchJson<{ status: string; run_id: string }>(`/api/runs/${run_id}`, {
    method: "DELETE",
  });
}
