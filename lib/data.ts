import insightsJson from "@/data/public/insights.json";
import metaJson from "@/data/public/meta.json";

export type Counts = Record<string, number>;
export type Opportunity = { id: string; name: string; node: string; n: number; raw_share: number; reweighted_share: number; severity: number; nothing_went_wrong_share: number; controllability: number; proximity: number; evidence_confidence: number; score: number };
export type Area = { id: string; name: string; node: string; drivers: string[]; controllability: number; why_ctrl: string };
export type CompareRow = { value: string; returners: number; returners_pct: number; non_returners: number; non_returners_pct: number };
export type Insights = {
  generated_at: string;
  counts: { coded: number; relevant: number; excluded_instahelp: number; in_scope: number; returners: number; non_returners: number; nothing_went_wrong: number; grounded_pct: number };
  metric_nodes: Record<string, { name: string; detail: string }>;
  areas: Area[];
  proximity: Record<string, number>;
  impact_severity: Record<string, number>;
  distributions: Record<string, Counts>;
  by_source: Counts;
  heatmaps: Record<string, Record<string, Counts>>;
  returner_comparison: { n_returners: number; n_non_returners: number; n_has_returned?: number; n_intends_to_return?: number; n_will_not_return?: number; n_has_switched?: number; non_returner_low_star_store?: number; non_returner_low_star_store_pct?: number; by_driver: CompareRow[]; by_expectation: CompareRow[]; by_usage_history: CompareRow[]; by_alternative: CompareRow[] };
  nothing_went_wrong: { n: number; share_of_non_returners: number; drivers: Counts; alternatives: Counts; ids: string[] };
  alternatives: { used_or_will_use: Counts; compared_only: Counts; n_used: number };
  opportunities: Opportunity[];
  opportunities_unweighted: Opportunity[];
  sensitivity: { id: string; rank1_pct: number; top3_pct: number }[];
  loud_vs_lethal: { id: string; name: string; opportunity_rank: number; frequency_rank: number; raw_share: number; reweighted_share: number; score: number }[];
  bias: {
    play_population: Counts; sample_rating_distribution: Counts; rating_weights: Record<string, number>; population_low_star_pct: number; sample_low_star_pct: number;
    relevant_by_rating: Counts; prefilter_recall_estimate: number | null; coverage_complete?: boolean; measured_keyword?: { recall: number; precision: number; relevant_found_by_keywords: number; relevant_missed_by_keywords: number; keyword_hits: number } | null; hit_vs_miss_drivers?: { hits: Record<string, number>; misses: Record<string, number>; n_hits: number; n_misses: number } | null; control_coded: number; control_relevant: number; lexicon_misses_total: number; est_relevant_missed: number;
    silent_churn_proxies: Record<string, number>;
    reweight_concentration?: { n_in_scope: number; by_star: Record<string, { n: number; pct_of_accounts: number; pct_of_weight: number }>; low_star?: { n: number; pct_of_accounts: number; pct_of_weight: number }; app_store: { n: number; pct_of_weight: number }; unrated: { n: number; pct_of_weight: number } };
  };
  synthesis: { areas: Record<string, AreaDetail>; stages: StageCard[]; segments: Record<string, SegmentDim>; questions: Question[]; source_yield: SourceYield[]; loyalty: Loyalty | null; beauty_opportunities: Opportunity[]; default_gap?: DefaultGap };
};
export type LoyaltyGroup = { n: number; sentiment: Counts; n_pos: number; n_neg: number; positive_drivers: Counts; negative_drivers: Counts; loyalty_object: Counts; names_professional: number; same_professional_again: number; off_platform: number; found_via: Counts; occasion: Counts };
export type Loyalty = {
  version: string; coded: number; beauty_n: number;
  beauty_by_group: { first_party: LoyaltyGroup; store: LoyaltyGroup; independent: LoyaltyGroup };
  loyalty_lens: Record<"beauty" | "non_beauty" | "first_party" | "store" | "independent" | "returners", Counts>;
  names_professional: { positive_pct: number; n_positive: number; negative_pct: number; n_negative: number };
  quotes: { professional_loyalty: Quote[]; platform_loyalty: Quote[]; beauty_platform_frustration: Quote[]; same_professional_blocked: Quote[] };
};
export type Quote = { id: string; source: string; url: string | null; date: string | null; rating: number | null; quote: string; category: string; driver: string; impact: string; paraphrase?: boolean; withheld?: boolean };
export type Cluster = { label: string; n: number; sources: string[]; ids: string[] };
export type Question = { id: string; question: string; n: number; n_sources: number; strength: "strong" | "moderate" | "thin"; distribution: [string, number][]; headline: string; quotes: Quote[]; returners?: number; non_returners?: number; quotes_returners?: Quote[]; quotes_non_returners?: Quote[]; clusters?: Cluster[]; consistent_clusters?: number };
export type SegmentDim = { coverage_pct: number; known: number; rows: { value: string; n: number; returner_pct: number; non_returner_pct: number; nothing_went_wrong_pct: number; top_drivers: [string, number][] }[] };
export type AreaDetail = { n: number; by_stage: Counts; by_category: Counts; by_source: Counts; by_return_signal: Counts; nothing_went_wrong: number; unmet_needs: Cluster[]; quotes: Quote[]; by_driver?: Counts; contra?: { n: number; by_return_signal: Counts; ids: string[]; quotes: Quote[] } };
export type LensSignal = { n: number; nothing_went_wrong: number; ids: string[] };
export type DefaultGap = { n_in_scope: number; nearest_areas: string[]; funnel: { next_need: LensSignal; next_need_elsewhere: LensSignal }; signals: Record<string, LensSignal>; core: { n: number; ids: string[]; by_driver: Counts; quotes: Quote[] }; contra: { n: number; ids: string[]; quotes: Quote[] } };
export type StageCard = { stage: string; n: number; blocks_pct: number; expectations: [string, number][]; pain_points: Cluster[]; quote: Quote | null };
export type SourceYield = { source: string; raw: number; dropped: number; dropped_by_reason: Counts; eligible: number; candidates: number; coded: number; relevant: number; in_scope: number; yield_pct: number };
export type GoldenEval = { note?: string; rescored_on?: string[]; return_signal_before_cb14?: { agreement_pct: number; kappa: number; agree: number; n: number; prompt_version: string; codebook_version: string; overall_field_agreement_pct: number; note?: string }; return_signal_before_recode?: { agreement_pct: number; kappa: number; agree: number; n: number; prompt_version: string; codebook_version: string; overall_field_agreement_pct: number }; evaluated_at: string; n: number; fields: string[]; overall_field_agreement_pct: number; all_fields_pass: number; per_field: { field: string; n: number; agree: number; agreement_pct: number; kappa: number | null }[]; items: { id: string; status: "PASS" | "FAIL"; fields_agreed: number; diffs: { field: string; human: string | boolean; ai: string | boolean }[]; human_note: string }[] };
export type Source = { id: string; name: string; status: "used" | "pending" | "excluded"; access: string; raw: number | null; collected_at?: string };
export type RunSummary = { tag: string; calls: number; records: number; errors: number; input_tokens: number; output_tokens: number; usd: number; latency_p50_ms: number | null; latency_p95_ms: number | null; prompt_version: string; codebook_version: string; model: string; first: string; last: string };
export type Correction = { id: string; record_id: string; field: string; ai_value: string; corrected_value: string; prompt_before: string; fix: string; why: string; after_fix: string; status: string; confirmed_by_fellow: boolean; fellow_decision?: "confirmed" | "rejected"; fellow_note?: string; decided_at?: string; applied?: string };
export type ReturnSampleBlock = { prompt_version: string; n: number; agree: number; agreement_pct: number; kappa: number; weighted_pct: number; weighted_ci95: [number, number]; precision_by_ai_value: Record<string, { n: number; human_agreed: number; pct: number }>; group_precision: Record<"came_back" | "did_not", { ai_n: number; reviewer_agreed: number; reviewer_n?: number; found?: number }> };
export type ReturnSampleCheck = { checked_at: string; labelled_on: string | null; provenance: string | null; n: number; per_value: number; pool: number; strata_basis: string; strata: Record<string, { population: number; sampled: number }>; current: ReturnSampleBlock; before: ReturnSampleBlock; after_fix?: ReturnSampleBlock & { in_sample: boolean }; fix?: { date: string; codebook_version: string; prompt_version: string; cost_usd: number | null; recoded_in_scope: number; merged: number; kept_unchanged_value: string; moves: Record<string, number>; why_partial: string }; disagreements: { id: string; ai: string; reviewer: string; now?: string; note: string; source: string | null }[]; note: string };
export type Meta = {
  published_at: string; dataset_stage: "dev_preview" | "full";
  funnel: { raw_unique_by_source: Counts; steps: { step: string; rule: string; before: number; after: number; dropped: number; by_source_after: Counts }[]; eligible: number; pii_scrubbed_records: number; prefilter: { eligible: number; lexicon_hits: number; lexicon_misses: number; control_sample: number; exclusion_check: number; candidates: number; hits_by_tag: Counts; hits_by_source: Counts; lexicon: Record<string, string> } };
  sources: Source[]; runs: RunSummary[]; corrections: Correction[];
  codebook: { version: string; note: string; changelog?: { version: string; date: string; basis: string; changes: string[] }[]; fields: Record<string, { values?: string[]; type?: string; definition?: string }> };
  label_versions?: { all_fields: Counts; return_signal: Counts }; return_sample_check?: ReturnSampleCheck | null;
  reddit_text_published?: boolean; golden_size: number; dev_size: number; human_labels: number; golden_eval: GoldenEval | null; sheet_rows: number; sheet_by_stage: Counts;
};

export const insights = insightsJson as unknown as Insights;
export const meta = metaJson as unknown as Meta;

export const sortCounts = (c: Counts, drop: string[] = []) => Object.entries(c).filter(([k]) => !drop.includes(k)).sort((a, b) => b[1] - a[1]);
export const sum = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);
export const pct = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : 0);
