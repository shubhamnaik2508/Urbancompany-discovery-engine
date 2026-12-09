// Reads the Fellow's hand labels from the blind workbook and compares them with the AI's labels.
// node pipeline/golden_eval.mjs [--xlsx data/golden/golden_set_labelling_BLIND.xlsx] [--analysis data/processed/analysis.json]
// Writes data/golden/human_labels.json and data/golden/golden_eval.json. Refuses to report agreement on partial labels.
//
// --fields a,b (9 Dec 2026) scores only those fields, e.g. the return-signal review workbook from pipeline/return_sample.mjs:
//   node pipeline/golden_eval.mjs --xlsx "../docs/review_sheets/return_signal_review_BLIND.xlsx" --fields return_signal
// A --fields run never overwrites the published golden files: it writes data/golden/golden_eval_<fields>.json and
// data/golden/human_labels_<fields>.json unless --out / --labels-out say otherwise. --sheet picks the worksheet.
// For a single field it also prints the confusion matrix and, for each AI value, the share the human agreed with.
import fs from "fs";
import ExcelJS from "exceljs";
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : null)).filter(Boolean));
const XLSX = args.xlsx || "data/golden/golden_set_labelling_BLIND.xlsx";
const ANALYSIS = args.analysis || "data/processed/analysis.json";
const ALL_FIELDS = ["relevant", "category", "journey_stage", "return_signal", "primary_driver", "nothing_went_wrong", "alternative_used"];
const FIELDS = args.fields ? String(args.fields).split(",").map((f) => f.trim()).filter(Boolean) : ALL_FIELDS;
const unknown = FIELDS.filter((f) => !ALL_FIELDS.includes(f));
if (unknown.length) { console.log(`Unknown field(s): ${unknown.join(", ")}. Allowed: ${ALL_FIELDS.join(", ")}`); process.exit(1); }
const SUBSET = !!args.fields;
const tag = FIELDS.join("_");
const OUT = args.out || (SUBSET ? `data/golden/golden_eval_${tag}.json` : "data/golden/golden_eval.json");
const LABELS_OUT = args["labels-out"] || (SUBSET ? `data/golden/human_labels_${tag}.json` : "data/golden/human_labels.json");

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(XLSX);
const ws = wb.getWorksheet(args.sheet || "Label these (blind)");
if (!ws) { console.log(`No worksheet named "${args.sheet || "Label these (blind)"}" in ${XLSX}.`); process.exit(1); }
const header = ws.getRow(1).values.slice(1).map(String);
const col = (name) => header.indexOf(name) + 1;
const human = {};
ws.eachRow((row, i) => {
  if (i === 1) return;
  const id = String(row.getCell(col("id")).value || "").trim();
  if (!id) return;
  const rec = {};
  for (const f of FIELDS) {
    let v = row.getCell(col(f)).value;
    if (v && typeof v === "object" && "result" in v) v = v.result;
    if (v === null || v === undefined || v === "") continue;
    if (f === "relevant" || f === "nothing_went_wrong") v = String(v).toUpperCase() === "TRUE";
    rec[f] = typeof v === "boolean" ? v : String(v).trim();
  }
  rec.note = String(row.getCell(col("your note (optional)")).value || "");
  human[id] = rec;
});
const complete = Object.entries(human).filter(([, r]) => FIELDS.every((f) => f in r));
console.log(`labelled rows: ${complete.length}/${Object.keys(human).length} complete`);
if (complete.length < Object.keys(human).length) { console.log("Some rows are incomplete — fill every field before agreement is computed. Nothing written."); process.exit(1); }
fs.writeFileSync(LABELS_OUT, JSON.stringify(Object.fromEntries(complete), null, 1));

const ai = fs.existsSync(ANALYSIS) ? JSON.parse(fs.readFileSync(ANALYSIS, "utf8")) : {};
const missing = complete.filter(([id]) => !ai[id] || !(ai[id].status === "valid" || ai[id].status === "valid_with_warnings")).map(([id]) => id);
if (missing.length) { console.log(`AI labels missing for ${missing.length} golden records (run the full analysis first): ${missing.join(", ")}`); process.exit(1); }

function kappa(pairs) {
  const n = pairs.length; if (!n) return null;
  const po = pairs.filter(([a, b]) => a === b).length / n;
  const cats = [...new Set(pairs.flat().map(String))];
  const pe = cats.reduce((s, c) => s + (pairs.filter(([a]) => String(a) === c).length / n) * (pairs.filter(([, b]) => String(b) === c).length / n), 0);
  return pe === 1 ? 1 : +((po - pe) / (1 - pe)).toFixed(3);
}
const perField = FIELDS.map((f) => {
  const pairs = complete.map(([id, h]) => [h[f], ai[id][f]]);
  const agree = pairs.filter(([a, b]) => a === b).length;
  return { field: f, n: pairs.length, agree, agreement_pct: +(100 * agree / pairs.length).toFixed(1), kappa: kappa(pairs) };
});
const items = complete.map(([id, h]) => {
  const diffs = FIELDS.filter((f) => h[f] !== ai[id][f]).map((f) => ({ field: f, human: h[f], ai: ai[id][f] }));
  return { id, status: diffs.length === 0 ? "PASS" : "FAIL", fields_agreed: FIELDS.length - diffs.length, diffs, human_note: h.note };
});
const out = { evaluated_at: new Date().toISOString(), n: items.length, fields: FIELDS, overall_field_agreement_pct: +(100 * perField.reduce((a, f) => a + f.agree, 0) / (FIELDS.length * items.length)).toFixed(1), all_fields_pass: items.filter((i) => i.status === "PASS").length, per_field: perField, items };
// single-field detail: confusion matrix (human → AI) and, per AI value, how often the human agreed (its precision)
if (FIELDS.length === 1) {
  const f = FIELDS[0];
  const pairs = complete.map(([id, h]) => [String(h[f]), String(ai[id][f])]);
  const confusion = {}; for (const [h, a] of pairs) { (confusion[h] ||= {})[a] = (confusion[h][a] || 0) + 1; }
  const aiValues = [...new Set(pairs.map(([, a]) => a))];
  out.confusion_human_to_ai = confusion;
  out.precision_by_ai_value = Object.fromEntries(aiValues.map((v) => { const g = pairs.filter(([, a]) => a === v); const ok = g.filter(([h]) => h === v).length; return [v, { n: g.length, human_agreed: ok, pct: +(100 * ok / g.length).toFixed(1) }]; }));
  out.note = "If the sample was stratified by AI label (pipeline/return_sample.mjs), read precision per AI value; overall agreement is not a population rate.";
  console.log("human → AI:", JSON.stringify(confusion));
  console.log("per AI value, share the human agreed:", JSON.stringify(out.precision_by_ai_value));
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(perField, null, 0));
console.log(`wrote ${OUT} and ${LABELS_OUT}`);
