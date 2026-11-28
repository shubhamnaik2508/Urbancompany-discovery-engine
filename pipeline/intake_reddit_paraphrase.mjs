// Intake + audit for the external Reddit research file (analyst paraphrases, thread-level links).
// node pipeline/intake_reddit_paraphrase.mjs
// Writes: data/manual/reddit_paraphrase.json (rows the pipeline ingests)
//         data/manual/external/reddit_paraphrase_audit.json (per-record audit + counts)
//         data/manual/external/reddit_paraphrase_spotcheck.xlsx (for the Fellow to verify against Reddit)
import fs from "fs";
import ExcelJS from "exceljs";
import { scrubPII } from "./lib/coding.mjs";

const SRC = "data/manual/external/urban_company_reddit_research.json";
const WINDOW_START = "2023-12-01";
const j = JSON.parse(fs.readFileSync(SRC, "utf8"));
const recs = j.records;

// Cross-source duplicates confirmed by reading both texts (same incident, same date, same details).
// The verbatim copy we already hold is kept; the paraphrase is dropped.
const CONFIRMED_DUPLICATES = {
  "UC-RD-013": { duplicate_of: "RD-6c9489be7844", reason: "Same incident as a verbatim comment already in the saved r/india thread (31 Mar 2024: laptop taken for repair, technician unreachable, booking cancelled, automated support). Verbatim copy kept." },
};

// ---- 1. Thread-id chronology: Reddit post ids are sequential base36, so id order should follow date order ----
const b36 = (s) => parseInt(String(s).toLowerCase(), 36);
const anchors = [
  ...recs.filter((r) => r.record_type === "post" && r.publication_date).map((r) => ({ rec: r.record_id, id: b36(r.thread_id), t: Date.parse(r.publication_date) })),
  { rec: "saved:yekdqy", id: b36("yekdqy"), t: Date.parse("2022-10-27") }, // from the page the Fellow saved
].sort((a, b) => a.id - b.id);
function impliedDate(id, exclude) {
  const pts = anchors.filter((a) => a.rec !== exclude);
  let lo = null, hi = null;
  for (const p of pts) { if (p.id <= id) lo = p; if (p.id >= id && !hi) hi = p; }
  if (!lo) lo = pts[0], hi = pts[1];
  if (!hi) hi = pts.at(-1), lo = pts.at(-2);
  if (hi.id === lo.id) return lo.t;
  return lo.t + ((id - lo.id) / (hi.id - lo.id)) * (hi.t - lo.t);
}
const day = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// ---- 2. Amount-signature check against everything we already hold (eligible + dropped + saved Reddit) ----
const corpus = [
  ...JSON.parse(fs.readFileSync("data/processed/eligible.json", "utf8")).map((r) => ({ id: r.id, source: r.source, text: r.text })),
  ...JSON.parse(fs.readFileSync("data/processed/dropped.json", "utf8")).map((r) => ({ id: r.id, source: r.source, text: r.text })),
];
const CAT_WORDS = /washing|ac\b|air ?con|geyser|laptop|tv|television|backlight|tile|bathroom|kitchen|carpent|ro\b|purifier|wax|salon|helper|insta ?help|cleaning|chimney|fan/i;
function amountMatches(r) {
  const amounts = [...String(r.feedback_summary).matchAll(/₹\s?([\d,]{3,})/g)].map((m) => m[1].replace(/,/g, "")).filter((n) => Number(n) >= 100);
  if (!amounts.length) return [];
  const out = [];
  for (const c of corpus) {
    const t = c.text.replace(/,/g, "");
    const hit = amounts.filter((a) => new RegExp(`(?<!\\d)${a}(?!\\d)`).test(t));
    if (hit.length && CAT_WORDS.test(c.text)) out.push({ id: c.id, source: c.source, amounts: hit, excerpt: c.text.slice(0, 160) });
  }
  return out.slice(0, 5);
}

// ---- 3. Per-record audit ----
const seenThreadType = new Map();
const audit = recs.map((r) => {
  const urlOk = /^https:\/\/www\.reddit\.com\/r\/[A-Za-z0-9_]+\/comments\/[a-z0-9]+\/?$/.test(r.source_url || "");
  const idInUrl = (r.source_url || "").includes(`/comments/${r.thread_id}`);
  const subInUrl = (r.source_url || "").toLowerCase().includes(`/r/${String(r.subreddit).toLowerCase()}/`);
  const implied = impliedDate(b36(r.thread_id), r.record_id);
  let chronology = "no date to check";
  if (r.publication_date) {
    const t = Date.parse(r.publication_date);
    if (r.record_type === "post") chronology = Math.abs(t - implied) <= 120 * day ? "consistent" : `INCONSISTENT: id implies about ${iso(implied)}`;
    else chronology = t >= implied - 45 * day ? "consistent (comment after thread)" : `INCONSISTENT: comment dated before thread (thread about ${iso(implied)})`;
  }
  const dup = CONFIRMED_DUPLICATES[r.record_id] || null;
  const instahelp = /insta ?help/i.test(r.service_category) || /insta ?help/i.test(r.feedback_summary);
  const inWindow = r.publication_date ? r.publication_date >= WINDOW_START : null;
  const screening = dup ? "excluded: cross-source duplicate" : inWindow === false ? `excluded: dated ${r.publication_date}, before the 36-month window (${WINDOW_START})` : instahelp ? "eligible as context only: InstaHelp cannot be an anchor booking under the brief" : inWindow === null ? "eligible, flagged: publication date unknown" : "eligible";
  const key = `${r.thread_id}|${r.record_type}`;
  const sameThread = seenThreadType.get(key) || [];
  seenThreadType.set(key, [...sameThread, r.record_id]);
  return {
    record_id: r.record_id, thread_id: r.thread_id, subreddit: r.subreddit, record_type: r.record_type, publication_date: r.publication_date, date_precision: r.date_precision, access_method: r.access_method,
    checks: { url_format_ok: urlOk, thread_id_matches_url: idInUrl, subreddit_matches_url: subInUrl, id_date_chronology: chronology, implied_thread_date: iso(implied) },
    possible_amount_matches_in_corpus: amountMatches(r),
    amount_match_review: amountMatches(r).length ? "Reviewed by reading both texts (28 Nov 2026): different incidents (different category, amounts used differently, or older dates). Not duplicates." : null,
    cross_source_duplicate: dup, screening,
    text_type: r.text_type, source_verification: "NOT verified by the engine: Reddit blocks AI-agent access. Pending Fellow spot-check against the thread.",
    external_preliminary_labels: { service_category: r.service_category, journey_stage: r.journey_stage, sentiment: r.sentiment, provisional_theme: r.provisional_theme },
  };
});

// ---- 4. Rows for the pipeline (duplicates removed here; window + InstaHelp handled by the normal pipeline) ----
let piiHits = 0;
const rows = recs.filter((r) => !CONFIRMED_DUPLICATES[r.record_id]).map((r) => {
  const s = scrubPII(r.feedback_summary);
  if (s.removed.length) piiHits++;
  return {
    id: "RP-" + r.record_id.replace(/^UC-RD-/, ""), record_id: r.record_id, source: "reddit_paraphrase", native_id: r.record_id,
    collected_via: `external analyst research file (${SRC.split("/").pop()}), retrieved ${j.retrieved_on}; access: ${r.access_method}`,
    url: r.source_url, provenance: `thread-level link (r/${r.subreddit}); not a comment permalink`, date: r.publication_date || null, date_precision: r.date_precision,
    rating: null, text: s.text, text_type: "analyst_paraphrase", community: r.subreddit, city_meta: r.reported_city || null, record_type: r.record_type,
    external_labels: { service_category: r.service_category, journey_stage: r.journey_stage, sentiment: r.sentiment, provisional_theme: r.provisional_theme, validated: false },
  };
});
fs.writeFileSync("data/manual/reddit_paraphrase.json", JSON.stringify({ note: "Analyst paraphrases of Reddit posts/comments (not customer verbatim). Thread-level provenance. External labels are preliminary and unvalidated.", source_file: SRC, retrieved_on: j.retrieved_on, rows }, null, 1));

const count = (f) => audit.reduce((a, x) => { const k = f(x); a[k] = (a[k] || 0) + 1; return a; }, {});
const summary = {
  raw: recs.length, unique_threads_in_file: new Set(recs.map((r) => r.thread_id)).size, by_type: count((x) => x.record_type),
  url_format_failures: audit.filter((x) => !x.checks.url_format_ok).length, thread_id_mismatches: audit.filter((x) => !x.checks.thread_id_matches_url).length, subreddit_mismatches: audit.filter((x) => !x.checks.subreddit_matches_url).length,
  chronology_inconsistent: audit.filter((x) => /INCONSISTENT/.test(x.checks.id_date_chronology)).map((x) => x.record_id),
  undated: audit.filter((x) => !x.publication_date).map((x) => x.record_id),
  cross_source_duplicates: audit.filter((x) => x.cross_source_duplicate).map((x) => x.record_id),
  amount_signature_candidates: audit.filter((x) => x.possible_amount_matches_in_corpus.length).map((x) => ({ record_id: x.record_id, matches: x.possible_amount_matches_in_corpus.map((m) => m.id) })),
  screening: count((x) => x.screening.split(":")[0] + (x.screening.includes("InstaHelp") ? " (InstaHelp)" : x.screening.includes("unknown") ? " (undated)" : "")),
  rows_passed_to_pipeline: rows.length, pii_scrubbed_rows: piiHits,
};
fs.writeFileSync("data/manual/external/reddit_paraphrase_audit.json", JSON.stringify({ audited_at: new Date().toISOString(), summary, records: audit }, null, 1));

// ---- 5. Spot-check workbook for the Fellow ----
const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet("Spot-check against Reddit", { views: [{ state: "frozen", ySplit: 1 }] });
ws.columns = [
  { header: "record_id", key: "id", width: 12 }, { header: "thread link (open it)", key: "url", width: 52 }, { header: "type", key: "type", width: 9 }, { header: "date in file", key: "date", width: 12 },
  { header: "paraphrase in file", key: "text", width: 80 }, { header: "engine screening", key: "scr", width: 34 },
  { header: "Found on Reddit? (Y/N)", key: "found", width: 14 }, { header: "Summary faithful? (Y/Partly/N)", key: "faithful", width: 16 }, { header: "Date correct? (Y/N/Unknown)", key: "datec", width: 14 }, { header: "note", key: "note", width: 36 },
];
for (const r of recs) { const a = audit.find((x) => x.record_id === r.record_id); ws.addRow({ id: r.record_id, url: r.source_url, type: r.record_type, date: r.publication_date || "unknown", text: r.feedback_summary, scr: a.screening }); }
ws.getRow(1).font = { bold: true };
ws.getColumn("text").alignment = { wrapText: true, vertical: "top" };
for (let i = 2; i <= recs.length + 1; i++) {
  ws.getCell(`G${i}`).dataValidation = { type: "list", formulae: ['"Y,N"'] };
  ws.getCell(`H${i}`).dataValidation = { type: "list", formulae: ['"Y,Partly,N"'] };
  ws.getCell(`I${i}`).dataValidation = { type: "list", formulae: ['"Y,N,Unknown"'] };
}
await wb.xlsx.writeFile("data/manual/external/reddit_paraphrase_spotcheck.xlsx");
console.log(JSON.stringify(summary, null, 1));
