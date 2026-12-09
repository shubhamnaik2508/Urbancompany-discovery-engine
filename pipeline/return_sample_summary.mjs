// Summarises the 60-record return-signal check (10 Dec 2026) for the public site. No AI calls.
// Inputs (all local, data/golden/ is gitignored):
//   return_sample_meta.json            how the sample was drawn (pipeline/return_sample.mjs)
//   return_sample_labels.json          the reviewer's labels (written by golden_eval.mjs --labels-out)
//   return_sample_eval_p1.3.json       golden_eval.mjs --fields return_signal against the current labels
//   return_sample_eval_p1.2.json       the same against the labels before the 9 Dec re-code
// node pipeline/return_sample_summary.mjs --labelled-on 2026-12-09 --provenance "..."
// Writes data/golden/return_sample_check.json, which publish.mjs copies into meta.json (notes masked there).
import fs from "fs";
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : null)).filter(Boolean));
const J = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const byId = (p) => { const a = J(p); return Array.isArray(a) ? Object.fromEntries(a.map((r) => [r.id, r])) : a; };

const meta = J("data/golden/return_sample_meta.json");
const labels = J("data/golden/return_sample_labels.json");
const evNow = J("data/golden/return_sample_eval_p1.3.json");
const evOld = J("data/golden/return_sample_eval_p1.2.json");
const now = byId(args.analysis || "data/processed/analysis.json");
const old = byId(args.before || "data/processed/analysis.backup-before-rs-recode.json");
const ids = Object.keys(labels);
if (ids.length !== evNow.n || ids.length !== evOld.n) throw new Error("label and eval counts differ");

// The sample was stratified by the AI label at draw time (p-1.2), 10 per value. Weight each record by its
// stratum's population / sampled to estimate agreement across the whole pool; bootstrap within strata for a range.
const strata = {};
for (const id of ids) (strata[old[id].return_signal] ||= []).push(id);
for (const s of Object.keys(strata)) if (!meta.strata[s]) throw new Error("no stratum " + s);
const weighted = (pick, lab) => { let w = 0, a = 0; for (const [s, arr] of Object.entries(pick)) { const W = meta.strata[s].population / arr.length; for (const id of arr) { w += W; if (lab(id) === labels[id].return_signal) a += W; } } return a / w; };
let seed = 1210; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const B = 5000, bootNow = [], bootOld = [];
for (let b = 0; b < B; b++) {
  const pick = Object.fromEntries(Object.entries(strata).map(([s, arr]) => [s, arr.map(() => arr[Math.floor(rnd() * arr.length)])]));
  bootNow.push(weighted(pick, (id) => now[id].return_signal)); bootOld.push(weighted(pick, (id) => old[id].return_signal));
}
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return +(100 * s[Math.floor(p * (s.length - 1))]).toFixed(1); };
const pct = (x) => +(100 * x).toFixed(1);

const GROUP = { has_returned: "came_back", intends_to_return: "came_back", will_not_return: "did_not", has_switched: "did_not" };
const groupPrecision = (lab) => Object.fromEntries(["came_back", "did_not"].map((g) => {
  const inG = ids.filter((id) => GROUP[lab(id)] === g); const ok = inG.filter((id) => GROUP[labels[id].return_signal] === g).length;
  return [g, { ai_n: inG.length, reviewer_agreed: ok }];
}));
const block = (ev, lab, version) => ({
  prompt_version: version,
  n: ev.n, agree: ev.per_field[0].agree, agreement_pct: ev.per_field[0].agreement_pct, kappa: ev.per_field[0].kappa,
  weighted_pct: pct(weighted(strata, lab)), weighted_ci95: [q(version === "p-1.3" ? bootNow : bootOld, 0.025), q(version === "p-1.3" ? bootNow : bootOld, 0.975)],
  precision_by_ai_value: ev.precision_by_ai_value, group_precision: groupPrecision(lab),
});

const out = {
  checked_at: new Date().toISOString(),
  labelled_on: args["labelled-on"] || null,
  provenance: args.provenance || null,
  n: ids.length, per_value: meta.per_value, pool: meta.pool, drawn_at: meta.drawn_at, seed: meta.seed,
  strata_basis: "the AI's label before the 9 Dec re-code (prompt p-1.2)", strata: meta.strata,
  excluded: meta.excluded,
  current: block(evNow, (id) => now[id].return_signal, "p-1.3"),
  before: block(evOld, (id) => old[id].return_signal, "p-1.2"),
  disagreements: ids.filter((id) => now[id].return_signal !== labels[id].return_signal)
    .map((id) => ({ id, ai: now[id].return_signal, reviewer: labels[id].return_signal, note: labels[id].note || "" })),
  note: "Raw agreement is on a sample stratified by the old labels, so it is not a population rate; the weighted figure estimates agreement across all eligible records. None of these 60 records was used to write codebook cb-1.3.",
};
fs.writeFileSync("data/golden/return_sample_check.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify({ current: { ...out.current, precision_by_ai_value: undefined }, before: { ...out.before, precision_by_ai_value: undefined }, disagreements: out.disagreements.length }, null, 0));
