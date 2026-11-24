export interface BusinessInput {
  name: string;
  type: string;
  country: string;
  country_code?: string;
  city: string;
  area?: string;
  specialty?: string;
  extra?: string;
  website?: string;
}

export type PromptCategory = "generic" | "location" | "product" | "intent";

export interface PromptItem {
  id: string;
  text: string;
  category: PromptCategory;
}

export interface CompetitorDetail {
  name: string;
  rank: number;
  source_url?: string;
  rank_type?: string;
}

export interface CompetitorFrequency {
  name: string;
  count: number;
  best_rank: number;
}

export interface RunResultItem {
  prompt: string;
  category?: PromptCategory;
  channel: string;
  found: boolean;
  rank?: number | null;
  rank_type?: "local_pack" | "organic" | "ai_citation" | "not_found";
  source_url?: string | null;
  matched_name?: string | null;
  match_score?: number | null;
  competitors: string[];
  competitors_detail?: CompetitorDetail[];
  error?: string | null;
}

export interface ChannelSummary {
  channel: string;
  channel_name: string;
  visibility_score: number; // 0 to 100
  average_rank?: number | null;
  found_count: number;
  total_count: number;
  top_competitors: CompetitorFrequency[];
  category_scores: Record<string, number>;
}

export interface RunSummary {
  overall_visibility_score: number;
  total_prompts: number;
  found_prompts: number;
  average_rank?: number | null;
  channels: Record<string, ChannelSummary>;
  top_competitors_overall: CompetitorFrequency[];
}

export interface CheckStatusResponse {
  run_id: string;
  status: "queued" | "running" | "done" | "failed";
  progress: {
    done: number;
    total: number;
  };
  business: BusinessInput;
  channels: string[];
  results: RunResultItem[];
  summary?: RunSummary | null;
  error?: string | null;
  created_at?: string;
  completed_at?: string;
}

export interface RunHistoryItem {
  run_id: string;
  business_name: string;
  business_type: string;
  business_city: string;
  business_country: string;
  channels: string[];
  total_prompts: number;
  overall_visibility_score: number;
  status: string;
  created_at: string;
}

export interface HealthResponse {
  status: string;
  channels: {
    google: boolean;
    ai_proxy: boolean;
    chatgpt: boolean;
    claude: boolean;
  };
  message?: string;
}
