// Stage 1 — deterministic ingestion. Every drop is counted so the funnel reconciles.
// raw → PII scrub → non-empty → exact dedup → near-dup dedup → quality (min words) → window → eligible
import fs from "fs";
import crypto from "crypto";
import { scrubPII } from "./lib/coding.mjs";

const WINDOW_START = "2023-12-01"; // 36 months before collection: reflects the current product
const MIN_WORDS = { google_play: 12, app_store: 12, consumer_complaints_in: 8, uc_public_reviews_page: 1, reddit: 8, youtube: 6, reddit_paraphrase: 8, uc_category_page: 1 };

const load = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null);
const sources = [
  "data/raw/stores_raw.json",
  "data/raw/consumercomplaints_raw.json",
  "data/manual/uc_public_reviews.json",
  "data/raw/uc_category_pages.json",
  "data/manual/reddit_parsed.json",
  "data/manual/reddit_paraphrase.json",
  "data/manual/youtube_comments.json",
  "data/manual/youtube_screenshots.json",
  "data/manual/reddit_screenshots.json",
];

const norm = (t) => t.toLowerCase().replace(/https?:\S+/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const words = (t) => t.split(/\s+/).filter(Boolean).length;
const shingles = (t, k = 4) => { const w = norm(t).split(" "); const s = new Set(); for (let i = 0; i + k <= w.length; i++) s.add(w.slice(i, i + k).join(" ")); return s; };
const jaccard = (a, b) => { if (!a.size || !b.size) return 0; let inter = 0; for (const x of a) if (b.has(x)) inter++; return inter / (a.size + b.size - inter); };
const script = (t) => (/[ऀ-ॿ]/.test(t) ? "devanagari" : /[ঀ-৿஀-௿ఀ-౿ಀ-೿ഀ-ൿ]/.test(t) ? "other_indic" : "latin");

// PII scrub — the same rules the live sandbox applies (pipeline/lib/coding.mjs)
let piiScrubbed = 0;
const scrub = (t) => { const r = scrubPII(t); if (r.removed.length) piiScrubbed++; return r.text; };

let all = [];
const perSourceRaw = {};
for (const p of sources) {
  const j = load(p);
  if (!j) continue;
  for (const r of j.rows) {
    all.push({ ...r, text: scrub((r.text || "").trim()) });
    perSourceRaw[r.source] = (perSourceRaw[r.source] || 0) + 1;
  }
}

const funnel = { raw_unique_by_source: perSourceRaw, steps: [] };
const dropped = [];
const drop = (r, reason, extra = {}) => dropped.push({ id: r.id, source: r.source, url: r.url ?? null, date: r.date ?? null, rating: r.rating ?? null, text: (r.text || "").slice(0, 600), reason, ...extra });
const step = (name, before, after, rule) => funnel.steps.push({ step: name, rule, before: before.length, after: after.length, dropped: before.length - after.length, by_source_after: after.reduce((a, r) => ((a[r.source] = (a[r.source] || 0) + 1), a), {}) });

// 1. empty text
const s1 = all.filter((r) => (r.text.length > 0 ? true : (drop(r, "empty"), false)));
step("non_empty", all, s1, "text is not empty");

// 2. exact duplicate text (normalised) across the corpus — keep earliest
const seen = new Map();
const s2 = [];
for (const r of [...s1].sort((a, b) => (a.date || "").localeCompare(b.date || ""))) {
  const k = norm(r.text);
  if (seen.has(k)) { seen.get(k).dup_ids.push(r.id); drop(r, "exact_duplicate", { duplicate_of: seen.get(k).id }); continue; }
  const keep = { ...r, dup_ids: [] };
  seen.set(k, keep);
  s2.push(keep);
}
step("exact_dedup", s1, s2, "identical normalised text appears once (earliest kept; duplicates listed)");

// 3. near-duplicate (4-gram Jaccard ≥ 0.85) among records ≥ 12 words, same source
const s3 = [];
const bySrc = {};
for (const r of s2) {
  if (words(r.text) < 12) { s3.push(r); continue; }
  const sh = shingles(r.text);
  const pool = (bySrc[r.source] ||= []);
  const hit = pool.find((x) => jaccard(x.sh, sh) >= 0.85);
  if (hit) { hit.r.dup_ids.push(r.id); drop(r, "near_duplicate", { duplicate_of: hit.r.id }); continue; }
  pool.push({ sh, r });
  s3.push(r);
}
step("near_dedup", s2, s3, "4-gram Jaccard similarity ≥ 0.85 within a source is a duplicate");

// 4. quality: minimum words per source
const s4 = s3.filter((r) => (words(r.text) >= (MIN_WORDS[r.source] ?? 8) ? true : (drop(r, "too_short"), false)));
step("min_length", s3, s4, `minimum words per source ${JSON.stringify(MIN_WORDS)}: one-line ratings carry no behavioural content`);

// 5. time window (undated records kept and flagged)
const s5 = s4.filter((r) => (!r.date || r.date >= WINDOW_START ? true : (drop(r, "outside_window"), false)));
step("time_window", s4, s5, `date ≥ ${WINDOW_START} (current product); undated kept`);

const eligible = s5.map((r) => ({
  id: r.id, source: r.source, url: r.url, provenance: r.provenance || r.feed_url || r.collected_via, date: r.date, rating: r.rating ?? null,
  text: r.text, words: words(r.text), script: script(r.text), helpful_votes: r.helpful_votes ?? null, city_meta: r.city_meta ?? null,
  excerpt_only: !!r.excerpt_only, duplicates: r.dup_ids.length, text_type: r.text_type || "verbatim", record_id: r.record_id ?? null, fellow_curated: !!r.fellow_curated || r.source === "uc_category_page", platform_role: r.platform_role ?? null, page_category: r.page_category ?? null, date_precision: r.date_precision ?? null, community: r.community ?? null, external_labels: r.external_labels ?? null,
}));

fs.mkdirSync("data/processed", { recursive: true });
fs.writeFileSync("data/processed/eligible.json", JSON.stringify(eligible, null, 1));
fs.writeFileSync("data/processed/dropped.json", JSON.stringify(dropped));
// normalised-text hashes of the corpus, for the live sandbox's duplicate check
fs.writeFileSync("data/processed/corpus_hashes.json", JSON.stringify(s2.map((r) => crypto.createHash("sha256").update(norm(r.text)).digest("hex").slice(0, 16))));
funnel.eligible = eligible.length;
funnel.pii_scrubbed_records = piiScrubbed;
funnel.generated_at = new Date().toISOString();
fs.writeFileSync("data/processed/funnel.json", JSON.stringify(funnel, null, 1));
for (const s of funnel.steps) console.log(s.step.padEnd(13), String(s.before).padStart(6), "→", String(s.after).padStart(6), JSON.stringify(s.by_source_after));
console.log("eligible", eligible.length, "| PII-scrubbed records", piiScrubbed);
const ym = {};
for (const r of eligible) { const k = r.source + ":" + (r.date || "none").slice(0, 4); ym[k] = (ym[k] || 0) + 1; }
console.log(ym);
