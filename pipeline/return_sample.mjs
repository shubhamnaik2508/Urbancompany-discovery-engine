// Targeted human check of return_signal (9 Dec 2026). Local JSON only: no AI calls.
// Draws a blind sample of in-scope records stratified by the AI's current return_signal (about 10 per value), excluding
// the golden and dev sets, and writes a labelling workbook with one dropdown (the six values) and a notes column.
// No AI label is shown in the workbook, and the id list is not grouped by AI label.
//
//   node pipeline/return_sample.mjs [--per 10] [--seed 1209] [--force]
//
// Writes:
//   ../docs/review_sheets/return_signal_review_BLIND.xlsx  (outside the repository: the text includes Reddit posts)
//   data/golden/return_sample_ids.json                     (git-ignored; usable with analyze.mjs --ids-file)
//   data/golden/return_sample_meta.json                    (stratum sizes only; no AI label per id)
// Score it later, once every row is labelled:
//   node pipeline/golden_eval.mjs --xlsx "../docs/review_sheets/return_signal_review_BLIND.xlsx" --fields return_signal
import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { maskPublic, requireNameMask } from "./lib/name_mask.mjs";
requireNameMask();
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true] : null)).filter(Boolean));
const read = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : d);
const PER = Number(args.per || 10);
const XLSX = args.xlsx || path.join("..", "docs", "review_sheets", "return_signal_review_BLIND.xlsx");
const IDS = "data/golden/return_sample_ids.json";
const META = "data/golden/return_sample_meta.json";
const ANALYSIS = args.analysis || "data/processed/analysis.json";
for (const f of [XLSX, IDS]) if (fs.existsSync(f) && !args.force) { console.log(`${f} already exists (it may hold the Fellow's labels). Nothing written. Pass --force to redraw.`); process.exit(1); }

const cb = read("pipeline/codebook.json");
const VALUES = cb.fields.return_signal.values;
const cand = new Map(read("data/processed/candidates.json").map((r) => [r.id, r]));
const analysis = read(ANALYSIS);
const golden = new Set(read("data/golden/golden_ids.json", []));
const dev = new Set(read("data/golden/dev_ids.json", []));
const overrides = read("pipeline/human_overrides.json", []);
const rows = Object.values(analysis).filter((a) => a.status === "valid" || a.status === "valid_with_warnings").map((a) => ({ a: { ...a }, c: cand.get(a.id) })).filter((r) => r.c);
for (const o of overrides) { const r = rows.find((x) => x.a.id === o.record_id); if (r && r.a[o.field] === o.ai_value) r.a[o.field] = o.value; }
const pool = rows.filter((r) => r.a.relevant && r.a.category !== "instahelp_househelp" && !golden.has(r.a.id) && !dev.has(r.a.id));

let seed = Number(args.seed || 1209);
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const strata = {};
let sample = [];
for (const v of VALUES) {
  const group = pool.filter((r) => r.a.return_signal === v).sort((x, y) => (x.a.id < y.a.id ? -1 : 1));
  const take = shuffle(group).slice(0, PER);
  strata[v] = { population: group.length, sampled: take.length };
  sample.push(...take);
}
sample = shuffle(sample); // mixed order, so the rows do not reveal the strata

const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet("Label these (blind)", { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
ws.columns = [
  { header: "id", key: "id", width: 18 },
  { header: "source · rating · date", key: "meta", width: 26 },
  { header: "text (read fully)", key: "text", width: 100 },
  { header: "return_signal", key: "return_signal", width: 22 },
  { header: "your note (optional)", key: "note", width: 44 },
];
for (const r of sample) {
  const c = r.c;
  const kind = c.text_type === "analyst_paraphrase" ? " · analyst paraphrase" : "";
  ws.addRow({ id: c.id, meta: `${c.source} · ${c.rating ?? "—"}★ · ${c.date || "undated"}${kind}`, text: maskPublic(c.text) });
}
ws.getRow(1).font = { bold: true };
ws.getColumn("text").alignment = { wrapText: true, vertical: "top" };
const lists = wb.addWorksheet("lists");
VALUES.forEach((v, i) => (lists.getCell(i + 1, 1).value = v));
for (let row = 2; row <= sample.length + 1; row++) ws.getCell(`D${row}`).dataValidation = { type: "list", allowBlank: false, showErrorMessage: true, formulae: [`lists!$A$1:$A$${VALUES.length}`] };

// How to label: the cb-1.3 definitions, one value per row
const guide = wb.addWorksheet("How to label");
guide.columns = [{ header: "value", width: 22 }, { header: "use it when", width: 120 }];
const def = cb.fields.return_signal.definition;
for (const v of VALUES) { const m = def.match(new RegExp(`${v} = (.*?)(?= (?:${VALUES.join("|")}) = |$)`)); guide.addRow([v, m ? m[1] : ""]); }
guide.addRow([]);
guide.addRow(["general", "Label from the words only, not the star rating or the tone. Pick one value per row. Use the note column for anything unclear."]);
guide.addRow(["codebook", `${cb.version} (return_signal definitions). The AI's labels are not in this workbook.`]);
guide.getColumn(2).alignment = { wrapText: true, vertical: "top" };

fs.mkdirSync(path.dirname(XLSX), { recursive: true });
await wb.xlsx.writeFile(XLSX);
fs.writeFileSync(IDS, JSON.stringify(sample.map((r) => r.c.id)));
fs.writeFileSync(META, JSON.stringify({ drawn_at: new Date().toISOString(), seed: Number(args.seed || 1209), per_value: PER, analysis_file: ANALYSIS, labels_prompt_version: [...new Set(sample.map((r) => r.a.return_signal_prompt_version || r.a.prompt_version))], excluded: { golden: golden.size, dev: dev.size }, pool: pool.length, strata, workbook: path.resolve(XLSX) }, null, 1));
console.log(`sample ${sample.length} of ${pool.length} in-scope records (golden and dev excluded)`);
console.log("per AI value (population → sampled):", Object.entries(strata).map(([k, s]) => `${k} ${s.population}→${s.sampled}`).join(", "));
console.log(`wrote ${path.resolve(XLSX)}, ${IDS}, ${META}`);
