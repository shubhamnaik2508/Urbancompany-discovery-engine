// Run-level quality report for an analysis file: completeness, validation warnings, grounding, relevance by source,
// use of the newest codebook values, cost — plus a stratified sample for human reading.
// node pipeline/run_quality.mjs [--analysis data/processed/analysis.json] [--tag full-p1.2] [--sample 16]
import fs from "fs";
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : null)).filter(Boolean));
const A = JSON.parse(fs.readFileSync(args.analysis || "data/processed/analysis.json", "utf8"));
const cand = new Map(JSON.parse(fs.readFileSync("data/processed/candidates.json", "utf8")).map((r) => [r.id, r]));
const tag = args.tag || "full-p1.2";
const runs = fs.readFileSync("data/processed/ai_runs.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((r) => r.tag === tag);
const vals = Object.values(A);
const ok = vals.filter((v) => v.status === "valid" || v.status === "valid_with_warnings");
const count = (arr, f) => arr.reduce((a, r) => { const k = f(r); a[k] = (a[k] || 0) + 1; return a; }, {});
const pct = (n, d) => (d ? +(100 * n / d).toFixed(1) : 0);

const warnTypes = count(ok.flatMap((v) => v.errors || []), (e) => e.replace(/=.*not in codebook/, "=… not in codebook"));
const bySource = {};
for (const v of ok) { const s = cand.get(v.id)?.source || "?"; const b = (bySource[s] ||= { coded: 0, relevant: 0, grounded: 0 }); b.coded++; if (v.relevant) b.relevant++; if (v.grounded) b.grounded++; }
const usd = runs.reduce((a, r) => a + (r.usd || 0), 0);
const lat = runs.filter((r) => r.latency_ms).map((r) => r.latency_ms).sort((a, b) => a - b);
const report = {
  analysis_records: vals.length, candidates: cand.size, valid: vals.filter((v) => v.status === "valid").length, valid_with_warnings: vals.filter((v) => v.status === "valid_with_warnings").length,
  errors: vals.filter((v) => v.status === "error").length, missing_in_output: vals.filter((v) => v.status === "missing_in_output").length,
  grounded_pct: pct(ok.filter((v) => v.grounded).length, ok.length), relevant: ok.filter((v) => v.relevant).length, relevant_pct: pct(ok.filter((v) => v.relevant).length, ok.length),
  warning_types: warnTypes, by_source: Object.fromEntries(Object.entries(bySource).map(([k, b]) => [k, { ...b, relevant_pct: pct(b.relevant, b.coded), grounded_pct: pct(b.grounded, b.coded) }])),
  new_codes_cb12: { inspection_and_quote: ok.filter((v) => v.journey_stage === "inspection_and_quote").length, diagnosis_or_quote_distrust: ok.filter((v) => v.primary_driver === "diagnosis_or_quote_distrust").length },
  warranty_revisit_coded_as_return: ok.filter((v) => v.return_signal === "has_returned" && /warrant|revisit|redo|re-do/i.test(cand.get(v.id)?.text || "") && !/again|another|second time|regular|many times|years/i.test(cand.get(v.id)?.text || "")).map((v) => v.id),
  run: { calls: runs.filter((r) => !r.error).length, failed_calls: runs.filter((r) => r.error).length, usd: +usd.toFixed(4), inr_at_90: +(usd * 90).toFixed(0), latency_p50_s: lat.length ? +(lat[Math.floor(lat.length / 2)] / 1000).toFixed(1) : null, latency_p95_s: lat.length ? +(lat[Math.floor(lat.length * 0.95)] / 1000).toFixed(1) : null, input_tokens: runs.reduce((a, r) => a + (r.input_tokens || 0), 0), output_tokens: runs.reduce((a, r) => a + (r.output_tokens || 0), 0) },
};
// stratified reading sample: relevant, in scope, spread across sources and reasons (seeded)
let seed = 99; const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const rel = ok.filter((v) => v.relevant && v.category !== "instahelp_househelp");
const groups = {}; for (const v of rel) (groups[cand.get(v.id)?.source] ||= []).push(v);
const sample = []; const N = Number(args.sample || 16);
while (sample.length < N && Object.values(groups).some((g) => g.length)) for (const g of Object.values(groups)) { if (!g.length || sample.length >= N) continue; sample.push(g.splice(Math.floor(rand() * g.length), 1)[0]); }
fs.writeFileSync("data/processed/run_quality.json", JSON.stringify({ ...report, sample_ids: sample.map((s) => s.id) }, null, 1));
console.log(JSON.stringify(report, null, 1));
if (args.print) for (const v of sample) { const c = cand.get(v.id); console.log(`\n## ${v.id} [${c.source} ${c.rating ?? ""}★ ${c.date ?? ""}] ${c.text.slice(0, 380).replace(/\n/g, " ")}\n→ cat=${v.category} stage=${v.journey_stage} ret=${v.return_signal} drv=${v.primary_driver} nww=${v.nothing_went_wrong} alt=${v.alternative_used}/${v.alternative_relation} exp=${v.post_service_expectation} imp=${v.metric_impact}\n  quote="${v.evidence_quote}"`); }
