// Stage 5 — builds the read-only public bundle the web app ships (data/public/*.json).
// node pipeline/publish.mjs --analysis data/processed/analysis.json --insights data/processed/insights.json
import fs from "fs";
import { maskPublic as maskNames, publicUrl, NAME_MASK_SIZE, requireNameMask } from "./lib/name_mask.mjs";
requireNameMask();
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : null)).filter(Boolean));
const read = (p, d = null) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : d);
const ANALYSIS = args.analysis || "data/processed/analysis.json";
// Reddit text is withheld from the public bundle unless the build is explicitly run with --include-reddit-text
// (pending the Fellow's review of Reddit's User Agreement / data-use terms). Links, dates and engine labels stay.
const INCLUDE_REDDIT_TEXT = !!args["include-reddit-text"];
const REDDIT_SOURCES = new Set(["reddit", "reddit_paraphrase"]);
const WITHHELD = "[Reddit text withheld from the public site pending data-use review. Open the source link to read it on Reddit.]";
// every published text also passes the name mask (pipeline/lib/name_mask.mjs)
const redact = (source, text) => (!INCLUDE_REDDIT_TEXT && REDDIT_SOURCES.has(source) ? WITHHELD : maskNames(text));
const INSIGHTS = args.insights || "data/processed/insights.json";
fs.mkdirSync("data/public", { recursive: true });
fs.mkdirSync("public/data", { recursive: true });

const cand = new Map(read("data/processed/candidates.json").map((r) => [r.id, r]));
const analysis = read(ANALYSIS, {});
const golden = new Set(read("data/golden/golden_ids.json", []));
const dev = new Set(read("data/golden/dev_ids.json", []));
const humanLabels = read("data/golden/human_labels.json", {}); // filled only from the Fellow's workbook
// The Fellow's decisions that replace an AI label in scoring (pipeline/human_overrides.json); shown on the record.
const overrides = new Map(read("pipeline/human_overrides.json", []).map((o) => [o.record_id, { ref: o.ref, field: o.field, ai_value: o.ai_value, value: o.value, decided_by: o.decided_by, decided_at: o.decided_at }]));

const KEEP = ["relevant", "category", "journey_stage", "usage_history", "return_signal", "primary_driver", "nothing_went_wrong", "alternative_used", "alternative_relation", "need_trigger", "post_service_expectation", "household_cue", "city", "discovery_channel", "emotional_intensity", "metric_impact", "user_goal", "pain_point", "unmet_need", "evidence_quote", "confidence", "grounded"];
const records = [];
for (const [id, a] of Object.entries(analysis)) {
  const c = cand.get(id);
  if (!c || !(a.status === "valid" || a.status === "valid_with_warnings")) continue;
  records.push({
    id, source: c.source, url: publicUrl(c.url), provenance: c.provenance, date: c.date, rating: c.rating, text: redact(c.source, c.text), text_type: c.text_type || "verbatim", record_id: c.record_id ?? null, external_labels: c.external_labels ?? null, text_withheld: !INCLUDE_REDDIT_TEXT && REDDIT_SOURCES.has(c.source), excerpt_only: c.excerpt_only, city_meta: c.city_meta ?? null,
    lexicon_tags: c.lexicon_tags, control_sample: !!c.control_sample, exclusion_check: !!c.exclusion_check,
    set: dev.has(id) ? "dev" : golden.has(id) ? "golden" : "main",
    review: humanLabels[id] ? "human_labelled" : dev.has(id) ? "reviewed_in_dev" : "ai_only",
    ...(overrides.has(id) ? { human_override: overrides.get(id) } : {}),
    ai: Object.fromEntries(KEEP.map((k) => [k, k === "evidence_quote" ? redact(c.source, a[k]) : ["pain_point", "user_goal", "unmet_need"].includes(k) ? maskNames(a[k]) : a[k]])), model: a.model, prompt_version: a.prompt_version, codebook_version: a.codebook_version, warnings: a.errors || [],
  });
}

const runs = fs.existsSync("data/processed/ai_runs.jsonl") ? fs.readFileSync("data/processed/ai_runs.jsonl", "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const runSummary = Object.values(runs.reduce((acc, r) => {
  const k = r.tag; const s = (acc[k] ||= { tag: k, calls: 0, records: 0, errors: 0, input_tokens: 0, output_tokens: 0, usd: 0, latency: [], prompt_version: r.prompt_version, codebook_version: r.codebook_version, model: r.model, first: r.at, last: r.at });
  if (r.error) { s.errors++; return acc; }
  s.calls++; s.records += r.n; s.input_tokens += r.input_tokens; s.output_tokens += r.output_tokens; s.usd += r.usd; s.latency.push(r.latency_ms); s.last = r.at; return acc;
}, {})).map((s) => { const l = s.latency.sort((a, b) => a - b); return { ...s, usd: +s.usd.toFixed(4), latency_p50_ms: l[Math.floor(l.length / 2)] ?? null, latency_p95_ms: l[Math.floor(l.length * 0.95)] ?? null, latency: undefined }; });

const funnel = read("data/processed/funnel.json");
const stores = read("data/raw/stores_raw.json");
const cc = read("data/raw/consumercomplaints_raw.json");
const sources = [
  { id: "google_play", name: "Google Play reviews", status: "used", access: "Public listing via google-play-scraper (sort: newest + most helpful), country IN, English; reviewer names/avatars dropped at ingestion", raw: stores?.rows.filter((r) => r.source === "google_play").length ?? 0, collected_at: stores?.collected_at },
  { id: "app_store", name: "Apple App Store reviews", status: "used", access: "Apple's public customer-reviews RSS feed (IN storefront, most recent + most helpful, 10 pages each); author names dropped", raw: stores?.rows.filter((r) => r.source === "app_store").length ?? 0, collected_at: stores?.collected_at },
  { id: "consumer_complaints_in", name: "ConsumerComplaints.in", status: "used", access: "Public company listing pages (robots.txt allows); headline + complaint body + coarse city kept; handles, street addresses, phone numbers removed", raw: cc?.rows.length ?? 0, collected_at: cc?.collected_at },
  { id: "uc_public_reviews_page", name: "UC public reviews page (screenshots)", status: "used", access: "4 screenshots of a logged-out public page taken by the Fellow, transcribed manually; names removed. Used to test the InstaHelp exclusion rule", raw: 40, collected_at: "2026-11-28" },
  { id: "reddit", name: "Reddit (Indian city communities)", status: (read("data/manual/reddit_parsed.json")?.rows.length ?? 0) > 0 ? "used" : "pending", access: "Reddit blocks AI-agent access, so threads are saved by the Fellow in a browser and parsed locally (thread permalinks kept, usernames dropped), or captured as screenshots and transcribed verbatim (usernames dropped; thread URL not visible, so none is stored)", raw: (read("data/manual/reddit_parsed.json")?.rows.length ?? 0) + (read("data/manual/reddit_screenshots.json")?.rows.length ?? 0) },
  { id: "reddit_paraphrase", name: "Reddit research file (analyst paraphrases)", status: (read("data/manual/reddit_paraphrase.json")?.rows.length ?? 0) > 0 ? "used" : "pending", access: "External file of 35 paraphrased Reddit posts/comments with thread-level links (24 threads). The posts are real public posts, confirmed by the Fellow on 8 Dec 2026. Audited offline (links, ids, id-date chronology, duplicates); 1 same-incident duplicate removed. Paraphrases are weighted 0.6 as evidence and never shown as customer quotes", raw: read("data/manual/external/urban_company_reddit_research.json")?.records.length ?? 0 },
  { id: "youtube", name: "YouTube comments", status: ((read("data/manual/youtube_comments.json")?.rows.length ?? 0) + (read("data/manual/youtube_screenshots.json")?.rows.length ?? 0)) > 0 ? "used" : "pending", access: "Comments captured by the Fellow as screenshots (transcribed verbatim; handles dropped; dates approximate from YouTube's relative times). The official YouTube Data API v3 collector is ready but needs a key", raw: (read("data/manual/youtube_comments.json")?.rows.length ?? 0) + (read("data/manual/youtube_screenshots.json")?.rows.length ?? 0) },
  { id: "shareholder_letters", name: "UC shareholder letters & earnings calls", status: fs.existsSync("../docs/research/business_context.md") ? "used" : "pending", access: "Public investor-relations documents; used for business context and the metric tree, not coded as customer records", raw: null },
  { id: "trustpilot", name: "Trustpilot", status: "excluded", access: "Terms prohibit automated collection; not used", raw: 0 },
  { id: "mouthshut", name: "MouthShut", status: "excluded", access: "robots.txt disallows AI agents (ClaudeBot, anthropic-ai); not used", raw: 0 },
  { id: "uc_app", name: "Urban Company app / logged-in pages", status: "excluded", access: "Forbidden by the brief; never accessed", raw: 0 },
];

// ---- Data sheet: every raw record and how far it got through the pipeline ----
const eligibleRows = read("data/processed/eligible.json", []);
const droppedRows = read("data/processed/dropped.json", []);
const candIds = new Map([...cand.values()].map((c) => [c.id, c]));
const sheet = [
  ...eligibleRows.map((r) => {
    const c = candIds.get(r.id); const a = analysis[r.id];
    const coded = a && (a.status === "valid" || a.status === "valid_with_warnings");
    const stage = !c ? "not_matched_by_prefilter" : !coded ? "candidate_awaiting_ai" : !a.relevant ? "ai_not_relevant" : a.category === "instahelp_househelp" ? "ai_relevant_instahelp_excluded" : "ai_relevant_in_scope";
    return { id: r.id, source: r.source, url: publicUrl(r.url), date: r.date, rating: r.rating, text: redact(r.source, r.text.slice(0, 1200)), text_type: r.text_type || "verbatim", stage, why: c ? (c.control_sample ? "control sample" : c.exclusion_check ? "InstaHelp exclusion check" : "keyword match: " + c.lexicon_tags.join(", ")) : "no keyword group matched", driver: coded ? a.primary_driver : null, category: coded ? a.category : null };
  }),
  ...droppedRows.map((r) => ({ id: r.id, source: r.source, url: publicUrl(r.url), date: r.date, rating: r.rating, text: redact(r.source, r.text.slice(0, 200)), stage: "dropped_" + r.reason, why: r.duplicate_of ? "duplicate of " + r.duplicate_of : r.reason.replace(/_/g, " "), driver: null, category: null })),
];
fs.writeFileSync("public/data/sheet.json", JSON.stringify(sheet));
fs.copyFileSync("data/processed/corpus_hashes.json", "data/public/corpus_hashes.json");
const goldenEval = read("data/golden/golden_eval.json", null);

const corrections = read("data/golden/ai_corrections.json", []);
// The 60-record return-signal check (10 Dec 2026, pipeline/return_sample_summary.mjs). Reviewer notes describe the
// record's text, so they pass the same masking; a note on a Reddit record is withheld like Reddit text.
const returnSampleCheck = read("data/golden/return_sample_check.json", null);
if (returnSampleCheck) for (const d of returnSampleCheck.disagreements) {
  const src = cand.get(d.id)?.source;
  d.source = src || null;
  d.note = !INCLUDE_REDDIT_TEXT && REDDIT_SOURCES.has(src) ? "Note withheld (Reddit record)." : maskNames(d.note);
}
// Which codebook version produced the published labels (9 Dec 2026). The codebook file can be ahead of the data
// (cb-1.3 was prepared before its re-code ran), so the site states both.
const validA = Object.values(analysis).filter((a) => a.status === "valid" || a.status === "valid_with_warnings");
const tally = (f) => validA.reduce((m, a) => { const k = f(a) || "unknown"; m[k] = (m[k] || 0) + 1; return m; }, {});
const labelVersions = { all_fields: tally((a) => a.codebook_version), return_signal: tally((a) => a.return_signal_codebook_version || a.codebook_version) };
const insights = read(INSIGHTS);
const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") { if (typeof o.url === "string") o.url = publicUrl(o.url); if (typeof o.quote === "string") { o.quote = redact(o.source, o.quote); if (REDDIT_SOURCES.has(o.source)) o.withheld = !INCLUDE_REDDIT_TEXT; } Object.values(o).forEach(walk); } };
if (insights) walk(insights);
fs.writeFileSync("data/public/records.json", JSON.stringify(records));
fs.writeFileSync("public/data/records.json", JSON.stringify(records));
fs.writeFileSync("data/public/insights.json", JSON.stringify(insights));
fs.writeFileSync("data/public/meta.json", JSON.stringify({ published_at: new Date().toISOString(), analysis_file: ANALYSIS, dataset_stage: ANALYSIS.includes("dev") ? "dev_preview" : "full", funnel, sources, runs: runSummary, corrections, codebook: read("pipeline/codebook.json"), label_versions: labelVersions, return_sample_check: returnSampleCheck, reddit_text_published: INCLUDE_REDDIT_TEXT, reddit_paraphrase_audit: read("data/manual/external/reddit_paraphrase_audit.json")?.summary ?? null, golden_size: golden.size, dev_size: dev.size, human_labels: Object.keys(humanLabels).length, golden_eval: goldenEval, sheet_rows: sheet.length, sheet_by_stage: sheet.reduce((a, r) => ((a[r.stage] = (a[r.stage] || 0) + 1), a), {}) }));
console.log("name mask:", NAME_MASK_SIZE, "names");
console.log(INCLUDE_REDDIT_TEXT ? "Reddit text INCLUDED (explicit flag)" : "Reddit text withheld from public bundle");
console.log("published", records.length, "records;", runSummary.length, "run tags; stage", ANALYSIS.includes("dev") ? "dev_preview" : "full");
