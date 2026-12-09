// Summarises the 60-record return-signal check for the public site (10 Dec 2026). No AI calls.
// Three label versions are scored against the same 60 reviewer labels:
//   before    p-1.2, the first coding          (data/processed/analysis.backup-before-rs-recode.json)
//   checked   p-1.3, the 9 Dec re-code          (data/processed/analysis.backup-before-cb14.json) — the independent result
//   after_fix p-1.4 for intends_to_return       (data/processed/analysis.json) — in-sample: these 60 records shaped it
// Inputs (all local, data/golden/ is gitignored): return_sample_meta.json, return_sample_labels.json and
// return_sample_eval_p1.2/p1.3/p1.4.json (golden_eval.mjs --fields return_signal against each version).
//   node pipeline/return_sample_summary.mjs --labelled-on 2026-12-09 --provenance "..." --fix-cost-usd 0.179
// Writes data/golden/return_sample_check.json, which publish.mjs copies into meta.json (notes masked there).
import fs from "fs";
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : null)).filter(Boolean));
const J = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const byId = (p) => { const a = J(p); return Array.isArray(a) ? Object.fromEntries(a.map((r) => [r.id, r])) : a; };

const meta = J("data/golden/return_sample_meta.json");
const labels = J("data/golden/return_sample_labels.json");
const versions = {
  before: { file: "data/processed/analysis.backup-before-rs-recode.json", ev: "data/golden/return_sample_eval_p1.2.json", prompt: "p-1.2" },
  checked: { file: "data/processed/analysis.backup-before-cb14.json", ev: "data/golden/return_sample_eval_p1.3.json", prompt: "p-1.3" },
  after_fix: { file: "data/processed/analysis.json", ev: "data/golden/return_sample_eval_p1.4.json", prompt: "p-1.4 for intends_to_return, p-1.3 otherwise" },
};
const ids = Object.keys(labels);
const lab = Object.fromEntries(Object.entries(versions).map(([k, v]) => [k, byId(v.file)]));
const ev = Object.fromEntries(Object.entries(versions).map(([k, v]) => [k, J(v.ev)]));
for (const [k, e] of Object.entries(ev)) if (e.n !== ids.length) throw new Error(`${k}: eval n ${e.n} vs ${ids.length} labels`);
for (const id of ids) if (ev.after_fix.items.find((i) => i.id === id)?.diffs.some((d) => d.ai !== lab.after_fix[id].return_signal)) throw new Error("p-1.4 eval is stale for " + id);

// The sample was stratified by the AI label at draw time (p-1.2), 10 per value. Weight each record by its stratum's
// population / sampled to estimate agreement across the whole pool; bootstrap within strata for a 95% range.
const strata = {};
for (const id of ids) (strata[lab.before[id].return_signal] ||= []).push(id);
for (const s of Object.keys(strata)) if (!meta.strata[s]) throw new Error("no stratum " + s);
const weighted = (pick, L) => { let w = 0, a = 0; for (const [s, arr] of Object.entries(pick)) { const W = meta.strata[s].population / arr.length; for (const id of arr) { w += W; if (L[id].return_signal === labels[id].return_signal) a += W; } } return a / w; };
let seed = 1210; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const boot = Object.fromEntries(Object.keys(versions).map((k) => [k, []]));
for (let b = 0; b < 5000; b++) {
  const pick = Object.fromEntries(Object.entries(strata).map(([s, arr]) => [s, arr.map(() => arr[Math.floor(rnd() * arr.length)])]));
  for (const k of Object.keys(versions)) boot[k].push(weighted(pick, lab[k]));
}
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return +(100 * s[Math.floor(p * (s.length - 1))]).toFixed(1); };
const pct = (x) => +(100 * x).toFixed(1);

// "Came back" = has_returned or intends_to_return; "didn't" = will_not_return or has_switched (as on /returners).
const GROUP = { has_returned: "came_back", intends_to_return: "came_back", will_not_return: "did_not", has_switched: "did_not" };
const groups = (L) => Object.fromEntries(["came_back", "did_not"].map((g) => {
  const ai = ids.filter((id) => GROUP[L[id].return_signal] === g); const rev = ids.filter((id) => GROUP[labels[id].return_signal] === g);
  return [g, { ai_n: ai.length, reviewer_agreed: ai.filter((id) => GROUP[labels[id].return_signal] === g).length, reviewer_n: rev.length, found: rev.filter((id) => GROUP[L[id].return_signal] === g).length }];
}));
const block = (k) => ({
  prompt_version: versions[k].prompt, n: ev[k].n, agree: ev[k].per_field[0].agree, agreement_pct: ev[k].per_field[0].agreement_pct, kappa: ev[k].per_field[0].kappa,
  weighted_pct: pct(weighted(strata, lab[k])), weighted_ci95: [q(boot[k], 0.025), q(boot[k], 0.975)],
  precision_by_ai_value: ev[k].precision_by_ai_value, group_precision: groups(lab[k]),
});

// What the 10 Dec fix changed across all in-scope records
const inScope = Object.values(lab.after_fix).filter((a) => (a.status === "valid" || a.status === "valid_with_warnings") && a.relevant && a.category !== "instahelp_househelp");
const moves = {}; let recoded = 0;
for (const a of inScope) { if (a.return_signal_prompt_version !== "p-1.4") continue; recoded++; const k = `${lab.checked[a.id].return_signal} → ${a.return_signal}`; moves[k] = (moves[k] || 0) + 1; }

const out = {
  checked_at: new Date().toISOString(),
  labelled_on: args["labelled-on"] || null,
  provenance: args.provenance || null,
  n: ids.length, per_value: meta.per_value, pool: meta.pool, drawn_at: meta.drawn_at, seed: meta.seed,
  strata_basis: "the AI's label before the 9 Dec re-code (prompt p-1.2)", strata: meta.strata, excluded: meta.excluded,
  before: block("before"),
  current: block("checked"), // the 9 Dec labels: the independent result (kept under this key for the pages)
  after_fix: { ...block("after_fix"), in_sample: true },
  fix: {
    date: "2026-12-10", codebook_version: "cb-1.4", prompt_version: "p-1.4", cost_usd: args["fix-cost-usd"] ? Number(args["fix-cost-usd"]) : null,
    recoded_in_scope: 184, merged: recoded, kept_unchanged_value: "has_returned", moves,
    why_partial: "The stricter “has returned” wording was not kept: on these 60 records it dropped 6 returns the reviewer had confirmed while fixing 4 wrong ones.",
  },
  disagreements: ids.filter((id) => lab.checked[id].return_signal !== labels[id].return_signal)
    .map((id) => ({ id, ai: lab.checked[id].return_signal, reviewer: labels[id].return_signal, now: lab.after_fix[id].return_signal, note: labels[id].note || "" })),
  note: "Raw agreement is on a sample stratified by the old labels, so it is not a population rate; the weighted figure estimates agreement across all eligible records. None of these 60 records was used to write codebook cb-1.3; they did shape cb-1.4, so the after-fix figures are in-sample.",
};
fs.writeFileSync("data/golden/return_sample_check.json", JSON.stringify(out, null, 1));
const brief = (b) => `${b.agree}/${b.n} ${b.agreement_pct}% κ${b.kappa} w${b.weighted_pct} [${b.weighted_ci95}] came_back ${b.group_precision.came_back.reviewer_agreed}/${b.group_precision.came_back.ai_n} found ${b.group_precision.came_back.found}/${b.group_precision.came_back.reviewer_n}`;
console.log("before   ", brief(out.before)); console.log("checked  ", brief(out.current)); console.log("after_fix", brief(out.after_fix)); console.log("fix", JSON.stringify(out.fix.moves), "merged", recoded);
