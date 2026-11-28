// Reads the Fellow's hand labels from the blind workbook and compares them with the AI's labels.
// node pipeline/golden_eval.mjs [--xlsx data/golden/golden_set_labelling_BLIND.xlsx] [--analysis data/processed/analysis.json]
// Writes data/golden/human_labels.json and data/golden/golden_eval.json. Refuses to report agreement on partial labels.
import fs from "fs";
import ExcelJS from "exceljs";
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1]] : null)).filter(Boolean));
const XLSX = args.xlsx || "data/golden/golden_set_labelling_BLIND.xlsx";
const ANALYSIS = args.analysis || "data/processed/analysis.json";
const FIELDS = ["relevant", "category", "journey_stage", "return_signal", "primary_driver", "nothing_went_wrong", "alternative_used"];

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(XLSX);
const ws = wb.getWorksheet("Label these (blind)");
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
fs.writeFileSync("data/golden/human_labels.json", JSON.stringify(Object.fromEntries(complete), null, 1));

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
fs.writeFileSync("data/golden/golden_eval.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(perField, null, 0));
