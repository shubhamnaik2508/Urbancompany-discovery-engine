// Re-code return_signal with codebook cb-1.3 / prompt p-1.3 (prepared 9 Dec 2026). Local JSON only: this script makes
// no AI calls. The paid step in between is pipeline/analyze.mjs, which the Fellow runs.
//
//   1. node pipeline/return_recode.mjs ids
//        writes data/processed/return_recode_ids.json: in-scope records whose current return_signal is
//        will_not_return, has_switched or uncertain (human overrides applied, as in score.mjs)
//   2. node pipeline/analyze.mjs --ids-file data/processed/return_recode_ids.json --out data/processed/return_recode_p1.3.json --tag recode-rs-p1.3 --budget-usd 2
//        (paid; codes every field with p-1.3 into a SEPARATE file; analysis.json is not touched)
//   3. node pipeline/return_recode.mjs merge [--recode data/processed/return_recode_p1.3.json] [--dry-run]
//        backs up analysis.json, then copies ONLY return_signal from the re-code into it. Every other field keeps its
//        p-1.2 value. Each changed record keeps its previous label in return_signal_prev.
//   4. node pipeline/score.mjs && node pipeline/publish.mjs
//
// Second pass (10 Dec 2026, codebook cb-1.4 / prompt p-1.4): the same steps for the "came back" values only.
//   node pipeline/return_recode.mjs ids --values has_returned,intends_to_return --ids-out data/processed/return_recode_cb14_ids.json
//   node pipeline/analyze.mjs --ids-file data/processed/return_recode_cb14_ids.json --out data/processed/return_recode_p1.4.json --tag recode-rs-p1.4 --budget-usd 0.5
//   node pipeline/return_recode.mjs merge --recode data/processed/return_recode_p1.4.json --backup-tag cb14
// A record re-coded twice keeps its first label in return_signal_prev and every later one in return_signal_history.
import fs from "fs";
const args = Object.fromEntries(process.argv.slice(3).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true] : null)).filter(Boolean));
const cmd = process.argv[2];
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const ANALYSIS = args.analysis || "data/processed/analysis.json";
const IDS = args["ids-out"] || "data/processed/return_recode_ids.json";
const RECODE_VALUES = args.values ? String(args.values).split(",").map((v) => v.trim()) : ["will_not_return", "has_switched", "uncertain"];
const valid = (a) => a && (a.status === "valid" || a.status === "valid_with_warnings");

if (cmd === "ids") {
  const analysis = read(ANALYSIS);
  const overrides = fs.existsSync("pipeline/human_overrides.json") ? read("pipeline/human_overrides.json") : [];
  const rows = Object.values(analysis).filter(valid).map((a) => ({ ...a }));
  for (const o of overrides) { const r = rows.find((x) => x.id === o.record_id); if (r && r[o.field] === o.ai_value) r[o.field] = o.value; }
  const inScope = rows.filter((r) => r.relevant && r.category !== "instahelp_househelp");
  const ids = inScope.filter((r) => RECODE_VALUES.includes(r.return_signal)).map((r) => r.id);
  const by = ids.reduce((m, id) => { const v = analysis[id].return_signal; m[v] = (m[v] || 0) + 1; return m; }, {});
  fs.writeFileSync(IDS, JSON.stringify(ids));
  // cost from the logged p-1.2 runs on the same model (USD per record), for an estimate before anything is sent
  const runs = fs.existsSync("data/processed/ai_runs.jsonl") ? fs.readFileSync("data/processed/ai_runs.jsonl", "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r) => !r.error && /^(full|coverage)-p1\.2$/.test(r.tag)) : [];
  const perRec = runs.length ? runs.reduce((a, r) => a + r.usd, 0) / runs.reduce((a, r) => a + r.n, 0) : 0.00108;
  console.log(`wrote ${IDS}: ${ids.length} in-scope records (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(", ")}) of ${inScope.length} in scope`);
  console.log(`estimate: ${Math.ceil(ids.length / 10)} calls of 10 records; ≈ $${(ids.length * perRec).toFixed(2)} at the logged p-1.2 rate of $${perRec.toFixed(5)} per record (≈ $${(ids.length * 0.00108).toFixed(2)} at $0.00108)`);
} else if (cmd === "merge") {
  const RECODE = args.recode || "data/processed/return_recode_p1.3.json";
  if (!fs.existsSync(RECODE)) { console.log(`${RECODE} not found. Run step 2 (analyze.mjs) first.`); process.exit(1); }
  const analysis = read(ANALYSIS), recode = read(RECODE);
  const moves = {}; let merged = 0, unchanged = 0; const skipped = [];
  // --only-from v1,v2 merges only records whose current label is one of these (10 Dec: the cb-1.4 re-code kept for
  // intends_to_return only; on the 60-record check its has_returned change removed more real returns than wrong ones).
  const onlyFrom = args["only-from"] ? String(args["only-from"]).split(",").map((v) => v.trim()) : null;
  for (const [id, n] of Object.entries(recode)) {
    const a = analysis[id];
    if (!valid(a)) { skipped.push([id, "not in analysis"]); continue; }
    if (onlyFrom && !onlyFrom.includes(a.return_signal)) { skipped.push([id, `kept (label ${a.return_signal} not in --only-from)`]); continue; }
    if (!valid(n)) { skipped.push([id, n?.status || "missing"]); continue; }
    if ((n.errors || []).some((e) => e.startsWith("return_signal"))) { skipped.push([id, "return_signal off-codebook"]); continue; }
    const k = `${a.return_signal} → ${n.return_signal}`; moves[k] = (moves[k] || 0) + 1;
    if (a.return_signal === n.return_signal) unchanged++;
    const cur = { value: a.return_signal, prompt_version: a.return_signal_prompt_version || a.prompt_version, codebook_version: a.return_signal_codebook_version || a.codebook_version };
    if (!a.return_signal_prev) a.return_signal_prev = cur;
    else (a.return_signal_history ||= []).push(cur);
    a.return_signal = n.return_signal;
    a.return_signal_prompt_version = n.prompt_version;
    a.return_signal_codebook_version = n.codebook_version;
    a.return_signal_recoded_at = n.coded_at;
    merged++;
  }
  console.log(`re-coded records: ${Object.keys(recode).length}; merged ${merged} (${unchanged} unchanged); skipped ${skipped.length}`);
  if (skipped.length) console.log("skipped (re-run step 2 to retry errors):", Object.entries(skipped.reduce((m, [, why]) => ((m[why] = (m[why] || 0) + 1), m), {})).map(([k, v]) => `${k} ${v}`).join(", "));
  console.log("before → after:\n" + Object.entries(moves).sort((x, y) => y[1] - x[1]).map(([k, v]) => `  ${k}: ${v}`).join("\n"));
  if (args["dry-run"]) { console.log("Dry run: analysis.json not changed."); process.exit(0); }
  const backup = ANALYSIS.replace(/\.json$/, args["backup-tag"] ? `.backup-before-${args["backup-tag"]}.json` : ".backup-before-rs-recode.json");
  if (!fs.existsSync(backup)) fs.copyFileSync(ANALYSIS, backup);
  fs.writeFileSync(ANALYSIS, JSON.stringify(analysis, null, 1));
  console.log(`analysis.json updated (backup: ${backup}). Next: node pipeline/score.mjs && node pipeline/publish.mjs`);
} else {
  console.log("usage: node pipeline/return_recode.mjs ids | merge [--recode file] [--dry-run]");
  process.exit(1);
}
