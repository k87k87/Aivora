export interface LocationProfile {
  country: string;
  country_code?: string;
  city?: string | null;
  area?: string | null;
  address?: string | null;
  is_online_only: boolean;
}

export interface BusinessProfile {
  business_name: string;
  business_type: string;
  offerings: string[];
  signature_products: string[];
  target_audience: string[];
  location: LocationProfile;
  price_level?: string | null;
  unique_points: string[];
  keywords: string[];
  language: string;
  confidence: number;
}

export interface SiteAnalyzeResponse {
  profile: BusinessProfile;
  pages_scanned: string[];
  warnings: string[];
}

export type PromptCategory = 
  | "generic" 
  | "location" 
  | "product_service" 
  | "intent_problem" 
  | "comparison_quality";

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

export type RankBucket = "top_3" | "top_10" | "top_11_50" | "not_in_top_50" | "not_in_top_10";

export interface RunResultItem {
  prompt: string;
  category?: PromptCategory;
  channel: string;
  found: boolean;
  rank?: number | null;
  bucket: RankBucket;
  rank_type?: "local_pack" | "organic" | "ai_citation" | "not_found";
  match_type?: "domain" | "name" | "third_party" | null;
  matched_url?: string | null;
  page_found?: number | null;
  pages_scanned: number;
  local_pack_rank?: number | null;
  cited: boolean;
  mentioned: boolean;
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
  visibility_score: number; // 0 to 100 percentage
  top_3_rate: number;
  top_10_rate: number;
  top_50_rate: number;
  local_pack_rate: number;
  average_rank?: number | null;
  best_page?: number | null;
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
    current_prompt?: string | null;
    current_page?: number | null;
  };
  website_url?: string;
  profile?: BusinessProfile | null;
  business?: BusinessInput;
  channels: string[];
  results: RunResultItem[];
  summary?: RunSummary | null;
  audit_id?: string | null;
  audit?: AuditData | null;
  error?: string | null;
  created_at?: string;
  completed_at?: string;
}

export interface RunHistoryItem {
  run_id: string;
  website_url?: string;
  business_name: string;
  business_type: string;
  business_city: string;
  business_country: string;
  channels: string[];
  total_prompts: number;
  overall_visibility_score: number;
  status: string;
  created_at: string;
  audit_score?: number | null;
  audit_status?: string | null;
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
  pagespeed?: boolean;
}

// Audit Data Types
export interface AuditMetaCategory {
  id: string;
  label: string;
  description: string;
}

export interface AuditMetaSeverity {
  id: string;
  label: string;
  color: string;
}

export interface AuditMetaItem {
  id: string;
  label: string;
}

export interface AuditMetadata {
  categories: AuditMetaCategory[];
  severities: AuditMetaSeverity[];
  efforts: AuditMetaItem[];
  statuses: AuditMetaItem[];
  stages: AuditMetaItem[];
}

export interface AuditFinding {
  id: string;
  category: string;
  title: string;
  status: "pass" | "fail" | "warn" | "unknown" | "not_applicable";
  severity: "critical" | "important" | "nice";
  affects: string[];
  effort: "minutes" | "hour" | "developer";
  evidence: string;
  pages: string[];
  data: Record<string, any>;
  priority_score: number;
}

export interface AuditGap {
  prompt: string;
  topic: string;
  coverage: "covered" | "weak" | "missing";
  best_page?: string | null;
  evidence: string;
  suggestion?: {
    proposed_heading?: string;
    proposed_outline?: string;
    outranking_competitors?: string[];
  };
}

export interface AuditPriority {
  finding_id?: string;
  gap_id?: string;
  title: string;
  why_it_matters: string;
  steps: string[];
  example?: string | null;
  effort: string;
  likely_impact: string;
}

export interface AuditAdvice {
  summary: string;
  priorities: AuditPriority[];
  quick_wins: string[];
  notes: string[];
}

export interface CategoryScore {
  category: string;
  score: number;
  weight: number;
  passed: number;
  failed: number;
  warn: number;
  unknown: number;
  not_applicable: number;
  total_checks: number;
}

export interface AuditScores {
  overall: number;
  coverage: number;
  total_checks: number;
  evaluated_checks: number;
  applicable_checks: number;
  categories: CategoryScore[];
}

export interface AuditPage {
  url: string;
  status: number;
  title: string;
  word_count: number;
  issue_count: number;
  facts: Record<string, any>;
  skipped_reason?: string | null;
}

export interface AuditData {
  id: string;
  run_id?: string | null;
  parent_audit_id?: string | null;
  mode: "website" | "presence";
  website_url?: string | null;
  domain?: string | null;
  business: BusinessProfile;
  status: "queued" | "running" | "done" | "failed";
  stage: string;
  progress: {
    done: number;
    total: number;
    current_url?: string;
  };
  scores?: AuditScores | null;
  findings: AuditFinding[];
  gaps: AuditGap[];
  advice?: AuditAdvice | null;
  pagespeed?: any;
  presence?: any;
  delta_info?: {
    previous_audit_id: string;
    delta: number;
    previous_score: number;
  } | null;
  error?: string | null;
  created_at: string;
  completed_at?: string | null;
}

export interface AuditHistoryItem {
  audit_id: string;
  run_id?: string | null;
  parent_audit_id?: string | null;
  mode: "website" | "presence";
  website_url?: string | null;
  domain?: string | null;
  business_name: string;
  status: string;
  overall_score?: number | null;
  coverage?: number | null;
  created_at: string;
  completed_at?: string | null;
}

// Backward compatibility helper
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
