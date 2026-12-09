// Stage 4 — aggregation, bias correction and opportunity scoring.
// Weights below were fixed on 2026-11-28 BEFORE the full coding run, and are adjustable in the UI.
// node pipeline/score.mjs [--analysis data/processed/analysis.json]
import fs from "fs";
import { areaDrilldown, stageCards, segments, questions, sourceYield, loyaltySynthesis, defaultGapLens } from "./lib/synth.mjs";
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : null)).filter(Boolean));
const ANALYSIS = args.analysis || "data/processed/analysis.json";
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

// Population rating distribution (Google Play listing, read via google-play-scraper on 2026-11-28): 2,150,841 ratings.
export const PLAY_POPULATION = { 1: 61586, 2: 8729, 3: 24115, 4: 201396, 5: 1855010 };

// ---- Metric tree (customer-side view of the 90-day repeat metric) ----
export const METRIC_NODES = {
  N1: { name: "Anchor job ends resolved and trusted", detail: "The anchor booking's result holds, and any post-job issue is resolved while the customer's trust holds. Redos/warranty claims do not count as a return, so they only matter through trust." },
  N2: { name: "A next need arises and is recognised in time", detail: "The household has (or notices) another need within 90 days: recurring maintenance, seasonal or life-event triggers, or a new category." },
  N3: { name: "UC is the first place the customer turns", detail: "When the need is recognised, the customer thinks of UC first (recall, knows UC does it, trusts it), ahead of a local provider, the professional directly, or a WhatsApp group." },
  N4: { name: "The second booking converts and completes", detail: "A suitable slot and service exist, booking is easy, and the job completes without cancellation or refund." },
};

// ---- Opportunity areas (groups of codebook drivers) ----
// controllability: how far a customer-side product change can move it under the brief's constraints
// (no discounts/memberships/pricing changes; no changes to professional earnings or management).
export const AREAS = [
  { id: "OA1", name: "Post-job resolution & aftercare confidence", node: "N1", drivers: ["aftercare_or_warranty_friction", "support_or_refund_friction"], controllability: 0.7, why_ctrl: "Customer-side flows (how to report, what warranty covers, status visibility) are in scope; changing technician management is not." },
  { id: "OA2", name: "Service failure during the job", node: "N1", drivers: ["service_quality_failure", "professional_conduct", "damage_or_safety"], controllability: 0.3, why_ctrl: "Root cause sits with professional performance and management, which is out of scope. Only expectation-setting and scoping are customer-side." },
  { id: "OA3", name: "Professional continuity / going direct", node: "N3", drivers: ["went_direct_to_professional", "trusted_professional_continuity"], controllability: 0.6, why_ctrl: "Customer-side rebooking of a trusted professional is in scope; changing what professionals earn or how they are managed is not." },
  { id: "OA4", name: "UC not recalled / not known for the next need", node: "N3", drivers: ["did_not_think_of_uc", "did_not_know_uc_offers_it"], controllability: 1.0, why_ctrl: "Entirely customer-side: what the customer knows and remembers at the moment of need." },
  { id: "OA5", name: "Local option is easier for small or urgent jobs", node: "N3", drivers: ["local_alternative_easier"], controllability: 0.6, why_ctrl: "Ease and clarity are customer-side; local price advantage cannot be matched (pricing is out of scope)." },
  { id: "OA6", name: "Next need is not anticipated", node: "N2", drivers: ["need_did_not_recur"], controllability: 0.8, why_ctrl: "Helping customers anticipate due maintenance is customer-side; actual need incidence is not controllable." },
  { id: "OA7", name: "Slot availability & scheduling reliability", node: "N4", drivers: ["availability_or_slot", "app_or_booking_friction"], controllability: 0.4, why_ctrl: "App friction is customer-side; supply and professional allocation are not." },
  { id: "OA9", name: "Trust in the diagnosis and quote (repairs)", node: "N3", drivers: ["diagnosis_or_quote_distrust"], controllability: 0.6, why_ctrl: "Customer-side transparency (what was diagnosed, why a part is needed, what the warranty covers, how to get a second view) is in scope; prices and professional incentives are not. Added in cb-1.2 (28 Nov 2026) from Reddit evidence, before the full run." },
  { id: "OA8", name: "Price / value perception", node: "N4", drivers: ["price_or_value_perception"], controllability: 0.2, why_ctrl: "Pricing changes are excluded; only price transparency/explanation is possible." },
];
// Metric proximity: how directly the node determines the 90-day return event.
export const PROXIMITY = { N1: 0.7, N2: 0.8, N3: 1.0, N4: 0.9 };
export const IMPACT_SEVERITY = { blocks_next_booking: 1, weakens_next_booking: 0.5, supports_next_booking: 0, unclear: 0.25 };

const candidates = new Map(read("data/processed/candidates.json").map((r) => [r.id, r]));
const coded = Object.values(read(ANALYSIS)).filter((r) => r.status === "valid" || r.status === "valid_with_warnings").map((r) => ({ ...candidates.get(r.id), ai: r }));
// Human overrides (7 Dec 2026): where the Fellow rejected a label the full run still carries, the Fellow's label is
// used from here on. Listed in pipeline/human_overrides.json; the AI's own label stays in the published record.
const OVERRIDES = fs.existsSync("pipeline/human_overrides.json") ? read("pipeline/human_overrides.json") : [];
const overridesApplied = [];
for (const o of OVERRIDES) {
  const r = coded.find((x) => x.id === o.record_id);
  if (r && r.ai[o.field] === o.ai_value) { r.ai = { ...r.ai, [o.field]: o.value }; overridesApplied.push({ ref: o.ref, record_id: o.record_id, field: o.field, ai_value: o.ai_value, value: o.value }); }
}
const funnel = read("data/processed/funnel.json");

const count = (arr, f) => arr.reduce((a, r) => { const k = f(r); a[k] = (a[k] || 0) + 1; return a; }, {});
const pct = (n, d) => (d ? +(100 * n / d).toFixed(1) : 0);

// ---- Rating reweighting (store reviews only) ----
const storeCoded = coded.filter((r) => r.source === "google_play" || r.source === "app_store");
const popTotal = Object.values(PLAY_POPULATION).reduce((a, b) => a + b, 0);
const elig = read("data/processed/eligible.json").filter((r) => r.rating != null && (r.source === "google_play" || r.source === "app_store"));
const sampleDist = count(elig, (r) => Math.round(r.rating));
const sampleTotal = elig.length;
const ratingWeight = Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, sampleDist[k] ? (PLAY_POPULATION[k] / popTotal) / (sampleDist[k] / sampleTotal) : 0]));
const weightOf = (r) => (r.rating != null && (r.source === "google_play" || r.source === "app_store") ? ratingWeight[Math.round(r.rating)] : 1);

// ---- Scope ----
const relevant = coded.filter((r) => r.ai.relevant);
const inScope = relevant.filter((r) => r.ai.category !== "instahelp_househelp");
const excludedInstahelp = relevant.length - inScope.length;

// ---- Control-sample recall estimate ----
const control = coded.filter((r) => r.control_sample);
const controlRelevant = control.filter((r) => r.ai.relevant).length;
const controlRate = control.length ? controlRelevant / control.length : 0;
const missesTotal = funnel.prefilter?.lexicon_misses ?? 0;
// keyword-filter evaluation uses only sources that went through the keyword filter (not Fellow-curated Reddit, not the UC-page exclusion check)
const KEYWORD_SOURCES = new Set(["google_play", "app_store", "consumer_complaints_in", "youtube"]);
const hitsCoded = coded.filter((r) => KEYWORD_SOURCES.has(r.source) && !r.fellow_curated && (r.lexicon_tags || []).length > 0 && !r.control_sample);
const hitsRelevant = hitsCoded.filter((r) => r.ai.relevant).length;
const estMissedRelevant = Math.round(controlRate * missesTotal);
const recall = hitsRelevant + estMissedRelevant ? hitsRelevant / (hitsRelevant + estMissedRelevant) : null;
// Measured recall/precision once every eligible record has been coded (coverage extension).
const eligibleKeyword = read("data/processed/eligible.json").filter((r) => KEYWORD_SOURCES.has(r.source) && !r.fellow_curated);
const codedIds = new Set(coded.map((r) => r.id));
const coverageComplete = eligibleKeyword.every((r) => codedIds.has(r.id));
const kwCoded = coded.filter((r) => KEYWORD_SOURCES.has(r.source) && !r.fellow_curated);
const relHit = kwCoded.filter((r) => (r.lexicon_tags || []).length > 0 && r.ai.relevant).length;
const relMiss = kwCoded.filter((r) => (r.lexicon_tags || []).length === 0 && r.ai.relevant).length;
const allHits = kwCoded.filter((r) => (r.lexicon_tags || []).length > 0).length;
const measured = coverageComplete ? { recall: +(relHit / ((relHit + relMiss) || 1)).toFixed(2), precision: +(relHit / (allHits || 1)).toFixed(2), relevant_found_by_keywords: relHit, relevant_missed_by_keywords: relMiss, keyword_hits: allHits } : null;
// Does the AI-coded in-scope evidence differ between keyword hits and misses? (if not, the sample was representative)
const inScopeKw = kwCoded.filter((r) => r.ai.relevant && r.ai.category !== "instahelp_househelp");
const drvShare = (rows) => { const c = {}; for (const r of rows) c[r.ai.primary_driver] = (c[r.ai.primary_driver] || 0) + 1; const n = rows.length || 1; return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, +(100 * v / n).toFixed(1)])); };
const hitVsMiss = coverageComplete ? { hits: drvShare(inScopeKw.filter((r) => (r.lexicon_tags || []).length > 0)), misses: drvShare(inScopeKw.filter((r) => (r.lexicon_tags || []).length === 0)), n_hits: inScopeKw.filter((r) => (r.lexicon_tags || []).length > 0).length, n_misses: inScopeKw.filter((r) => (r.lexicon_tags || []).length === 0).length } : null;

// ---- Distributions ----
const dims = ["category", "journey_stage", "usage_history", "return_signal", "primary_driver", "alternative_used", "alternative_relation", "need_trigger", "post_service_expectation", "household_cue", "discovery_channel", "metric_impact"];
const distributions = Object.fromEntries(dims.map((d) => [d, count(inScope, (r) => r.ai[d] ?? "n/a")]));
const bySource = count(inScope, (r) => r.source);

// ---- Heatmaps ----
const heat = (rows, a, b) => { const m = {}; for (const r of rows) { const x = r.ai[a], y = r.ai[b]; (m[x] ||= {})[y] = (m[x][y] || 0) + 1; } return m; };
const heatmaps = { stage_x_category: heat(inScope, "journey_stage", "category"), driver_x_category: heat(inScope, "primary_driver", "category"), driver_x_return: heat(inScope, "primary_driver", "return_signal") };

// ---- Returners vs non-returners ----
// "Non-returners" here means accounts that SAY they won't return (will_not_return) or say they switched (has_switched).
// Most are 1–2★ store reviews, and the golden set shows the AI over-assigns will_not_return, so the UI reads these
// counts as an upper bound, not as confirmed non-returns (9 Dec 2026). The two signals are also counted separately.
const RET = ["has_returned", "intends_to_return"], NONRET = ["will_not_return", "has_switched"];
const returners = inScope.filter((r) => RET.includes(r.ai.return_signal));
const nonReturners = inScope.filter((r) => NONRET.includes(r.ai.return_signal));
const isLowStarStore = (r) => (r.source === "google_play" || r.source === "app_store") && r.rating != null && Math.round(r.rating) <= 2;
const compare = (field) => { const a = count(returners, (r) => r.ai[field]), b = count(nonReturners, (r) => r.ai[field]); const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]; return keys.map((k) => ({ value: k, returners: a[k] || 0, returners_pct: pct(a[k] || 0, returners.length), non_returners: b[k] || 0, non_returners_pct: pct(b[k] || 0, nonReturners.length) })).sort((x, y) => Math.abs(y.returners_pct - y.non_returners_pct) - Math.abs(x.returners_pct - x.non_returners_pct)); };
const returnerComparison = {
  n_returners: returners.length, n_non_returners: nonReturners.length,
  n_has_returned: returners.filter((r) => r.ai.return_signal === "has_returned").length, n_intends_to_return: returners.filter((r) => r.ai.return_signal === "intends_to_return").length,
  n_will_not_return: nonReturners.filter((r) => r.ai.return_signal === "will_not_return").length, n_has_switched: nonReturners.filter((r) => r.ai.return_signal === "has_switched").length,
  non_returner_low_star_store: nonReturners.filter(isLowStarStore).length, non_returner_low_star_store_pct: pct(nonReturners.filter(isLowStarStore).length, nonReturners.length),
  by_driver: compare("primary_driver"), by_expectation: compare("post_service_expectation"), by_usage_history: compare("usage_history"), by_alternative: compare("alternative_used"),
};

// ---- Nothing went wrong ----
const nww = inScope.filter((r) => r.ai.nothing_went_wrong);
const nothingWentWrong = { n: nww.length, share_of_non_returners: pct(nonReturners.filter((r) => r.ai.nothing_went_wrong).length, nonReturners.length), drivers: count(nww, (r) => r.ai.primary_driver), alternatives: count(nww, (r) => r.ai.alternative_used), ids: nww.map((r) => r.id) };

// ---- Alternatives actually used (silent-churn proxy) ----
const altUsed = inScope.filter((r) => r.ai.alternative_used !== "none_mentioned" && ["uses_or_used", "will_use"].includes(r.ai.alternative_relation));
const alternatives = { used_or_will_use: count(altUsed, (r) => r.ai.alternative_used), compared_only: count(inScope.filter((r) => r.ai.alternative_relation === "compared_only"), (r) => r.ai.alternative_used), n_used: altUsed.length };

// ---- Opportunity scoring ----
export function scoreAreas(rows, { proximity = PROXIMITY, controlOverride = {}, reweight = true } = {}) {
  const totalW = rows.reduce((a, r) => a + (reweight ? weightOf(r) : 1), 0) || 1;
  const res = AREAS.map((A) => {
    const m = rows.filter((r) => A.drivers.includes(r.ai.primary_driver));
    const w = m.reduce((a, r) => a + (reweight ? weightOf(r) : 1), 0);
    const reach = w / totalW;
    const severity = m.length ? m.reduce((a, r) => a + (IMPACT_SEVERITY[r.ai.metric_impact] ?? 0.25), 0) / m.length : 0;
    const nwwShare = m.length ? m.filter((r) => r.ai.nothing_went_wrong).length / m.length : 0;
    // analyst paraphrases are second-hand evidence: 0.6 weight in confidence; ungrounded quotes 0.5
    const conf = m.length ? m.reduce((a, r) => a + (r.ai.confidence || 0) * (r.ai.grounded ? 1 : 0.5) * (r.text_type === "analyst_paraphrase" ? 0.6 : 1), 0) / m.length : 0;
    const ctrl = controlOverride[A.id] ?? A.controllability;
    const prox = proximity[A.node];
    return { id: A.id, name: A.name, node: A.node, n: m.length, raw_share: pct(m.length, rows.length), reweighted_share: +(100 * reach).toFixed(1), severity: +severity.toFixed(2), nothing_went_wrong_share: +(100 * nwwShare).toFixed(1), controllability: ctrl, proximity: prox, evidence_confidence: +conf.toFixed(2), score: 0, _raw: reach * severity * prox * ctrl * conf };
  });
  const max = Math.max(...res.map((r) => r._raw), 1e-9);
  for (const r of res) { r.score = +(100 * r._raw / max).toFixed(1); delete r._raw; }
  return res.sort((a, b) => b.score - a.score);
}
const opportunities = scoreAreas(inScope);
const opportunitiesUnweighted = scoreAreas(inScope, { reweight: false });

// Sensitivity: Monte-Carlo over controllability (±0.2) and proximity (±0.2), 2,000 draws; how often each area ranks #1 / top-3
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const clamp = (x) => Math.min(1, Math.max(0.05, x));
const rank1 = {}, top3 = {};
const DRAWS = 2000;
for (let i = 0; i < DRAWS; i++) {
  const prox = Object.fromEntries(Object.entries(PROXIMITY).map(([k, v]) => [k, clamp(v + (rand() - 0.5) * 0.4)]));
  const ctrl = Object.fromEntries(AREAS.map((A) => [A.id, clamp(A.controllability + (rand() - 0.5) * 0.4)]));
  const s = scoreAreas(inScope, { proximity: prox, controlOverride: ctrl });
  rank1[s[0].id] = (rank1[s[0].id] || 0) + 1;
  for (const x of s.slice(0, 3)) top3[x.id] = (top3[x.id] || 0) + 1;
}
const sensitivity = AREAS.map((A) => ({ id: A.id, rank1_pct: pct(rank1[A.id] || 0, DRAWS), top3_pct: pct(top3[A.id] || 0, DRAWS) })).sort((a, b) => b.rank1_pct - a.rank1_pct);

// Loud vs lethal: raw frequency rank vs opportunity rank
const byRaw = [...opportunities].sort((a, b) => b.raw_share - a.raw_share).map((o) => o.id);
const loudVsLethal = opportunities.map((o, i) => ({ id: o.id, name: o.name, opportunity_rank: i + 1, frequency_rank: byRaw.indexOf(o.id) + 1, raw_share: o.raw_share, reweighted_share: o.reweighted_share, score: o.score }));

// ---- Bias summary ----
const ratingRaw = count(storeCoded.filter((r) => r.ai.relevant), (r) => Math.round(r.rating));
// How concentrated the reweighting is (9 Dec 2026): share of the in-scope weight carried by each star band, App Store
// reviews (weighted with the Play Store mix) and unrated sources (weight 1).
const isStore = (r) => r.rating != null && (r.source === "google_play" || r.source === "app_store");
const inScopeW = inScope.reduce((a, r) => a + weightOf(r), 0) || 1;
const wShare = (rows) => +(100 * rows.reduce((a, r) => a + weightOf(r), 0) / inScopeW).toFixed(1);
const reweightConcentration = {
  n_in_scope: inScope.length,
  by_star: Object.fromEntries([1, 2, 3, 4, 5].map((k) => { const rows = inScope.filter((r) => isStore(r) && Math.round(r.rating) === k); return [k, { n: rows.length, pct_of_accounts: pct(rows.length, inScope.length), pct_of_weight: wShare(rows) }]; })),
  low_star: (() => { const rows = inScope.filter((r) => isStore(r) && Math.round(r.rating) <= 2); return { n: rows.length, pct_of_accounts: pct(rows.length, inScope.length), pct_of_weight: wShare(rows) }; })(),
  app_store: { n: inScope.filter((r) => isStore(r) && r.source === "app_store").length, pct_of_weight: wShare(inScope.filter((r) => isStore(r) && r.source === "app_store")) },
  unrated: { n: inScope.filter((r) => !isStore(r)).length, pct_of_weight: wShare(inScope.filter((r) => !isStore(r))) },
};
const bias = {
  reweight_concentration: reweightConcentration,
  play_population: PLAY_POPULATION, sample_rating_distribution: sampleDist, rating_weights: Object.fromEntries(Object.entries(ratingWeight).map(([k, v]) => [k, +v.toFixed(3)])),
  population_low_star_pct: pct(PLAY_POPULATION[1] + PLAY_POPULATION[2], popTotal), sample_low_star_pct: pct((sampleDist[1] || 0) + (sampleDist[2] || 0), sampleTotal),
  relevant_by_rating: ratingRaw,
  prefilter_recall_estimate: recall == null ? null : +recall.toFixed(2), coverage_complete: coverageComplete, measured_keyword: measured, hit_vs_miss_drivers: hitVsMiss, control_coded: control.length, control_relevant: controlRelevant, lexicon_misses_total: missesTotal, est_relevant_missed: estMissedRelevant,
  silent_churn_proxies: { alternatives_used_records: altUsed.length, nothing_went_wrong_records: nww.length, reddit_records: coded.filter((r) => r.source === "reddit").length, youtube_records: coded.filter((r) => r.source === "youtube").length },
};

const STAGE_ORDER = ["need_trigger", "search_and_choice", "booking_and_scheduling", "pre_visit", "inspection_and_quote", "service_delivery", "payment_and_closure", "post_service_aftercare", "next_need", "general_relationship"];
const droppedRows = fs.existsSync("data/processed/dropped.json") ? read("data/processed/dropped.json") : [];
const inScopeIds = new Set(inScope.map((r) => r.id));
const synthesis = {
  areas: areaDrilldown(AREAS, inScope),
  stages: stageCards(inScope, STAGE_ORDER),
  segments: segments(inScope),
  questions: questions(inScope, returnerComparison, alternatives),
  source_yield: sourceYield(funnel, droppedRows, [...candidates.values()], coded, inScopeIds),
  loyalty: fs.existsSync("data/processed/loyalty.json") ? loyaltySynthesis(read("data/processed/loyalty.json"), coded) : null,
  // segment lens: the same opportunity score computed on beauty accounts only
  beauty_opportunities: scoreAreas(inScope.filter((r) => ["salon_women", "salon_men", "spa_massage"].includes(r.ai.category))),
  // post-hoc lens (9 Dec 2026) for the MVP's problem, the Default Gap; built from existing labels, no new AI coding
  default_gap: defaultGapLens(inScope),
};

const out = {
  generated_at: new Date().toISOString(), analysis_file: ANALYSIS, human_overrides: overridesApplied,
  counts: { coded: coded.length, relevant: relevant.length, excluded_instahelp: excludedInstahelp, in_scope: inScope.length, returners: returners.length, non_returners: nonReturners.length, nothing_went_wrong: nww.length, grounded_pct: pct(coded.filter((r) => r.ai.grounded).length, coded.length) },
  metric_nodes: METRIC_NODES, areas: AREAS, proximity: PROXIMITY, impact_severity: IMPACT_SEVERITY,
  distributions, by_source: bySource, heatmaps, returner_comparison: returnerComparison, nothing_went_wrong: nothingWentWrong, alternatives,
  opportunities, opportunities_unweighted: opportunitiesUnweighted, sensitivity, loud_vs_lethal: loudVsLethal, bias, synthesis,
};
fs.writeFileSync(args.out || "data/processed/insights.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.counts), "\n", opportunities.map((o) => `${o.id} ${o.score} (n=${o.n})`).join(" | "), "\nrecall≈", bias.prefilter_recall_estimate, "measured", JSON.stringify(bias.measured_keyword), "weights", bias.rating_weights);
