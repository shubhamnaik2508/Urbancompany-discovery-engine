// Draws the human-labelled golden set BEFORE the full AI run, excluding the dev set, and writes a blind
// labelling workbook (no AI labels shown) with dropdowns restricted to the codebook values.
import fs from "fs";
import ExcelJS from "exceljs";
const cand = JSON.parse(fs.readFileSync("data/processed/candidates.json", "utf8"));
const dev = new Set(JSON.parse(fs.readFileSync("data/golden/dev_ids.json", "utf8")));
const cb = JSON.parse(fs.readFileSync("pipeline/codebook.json", "utf8")).fields;
let seed = 2026;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pool = cand.filter((r) => !dev.has(r.id));
const pick = (f, n) => pool.filter(f).sort(() => rand() - 0.5).slice(0, n);
const golden = [
  ...pick((r) => r.source === "google_play" && !r.control_sample && r.rating <= 2, 5),
  ...pick((r) => r.source === "google_play" && !r.control_sample && r.rating >= 4, 5),
  ...pick((r) => r.source === "app_store" && !r.control_sample, 5),
  ...pick((r) => r.source === "consumer_complaints_in", 4),
  ...pick((r) => r.control_sample, 3),
  ...pick((r) => r.source === "uc_public_reviews_page", 2),
];
fs.writeFileSync("data/golden/golden_ids.json", JSON.stringify(golden.map((r) => r.id)));

const FIELDS = ["relevant", "category", "journey_stage", "return_signal", "primary_driver", "nothing_went_wrong", "alternative_used"];
const valuesOf = (f) => cb[f].values || ["TRUE", "FALSE"];
const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet("Label these (blind)", { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
ws.columns = [
  { header: "id", key: "id", width: 18 },
  { header: "source · rating · date", key: "meta", width: 24 },
  { header: "text (read fully)", key: "text", width: 90 },
  ...FIELDS.map((f) => ({ header: f, key: f, width: 26 })),
  { header: "your note (optional)", key: "note", width: 40 },
];
for (const r of golden) ws.addRow({ id: r.id, meta: `${r.source} · ${r.rating ?? "—"}★ · ${r.date || "undated"}`, text: r.text });
ws.getRow(1).font = { bold: true };
ws.getColumn("text").alignment = { wrapText: true, vertical: "top" };

const lists = wb.addWorksheet("lists");
FIELDS.forEach((f, i) => valuesOf(f).forEach((v, j) => (lists.getCell(j + 1, i + 1).value = v)));
const colLetter = (n) => String.fromCharCode(64 + n); // 1 → A
FIELDS.forEach((f, i) => {
  const targetCol = colLetter(4 + i); // label columns start at D
  const listCol = colLetter(1 + i);
  const range = ["lists!", "$", listCol, "$1:", "$", listCol, "$", String(valuesOf(f).length)].join("");
  for (let row = 2; row <= golden.length + 1; row++) ws.getCell(targetCol + row).dataValidation = { type: "list", allowBlank: false, formulae: [range] };
});

const guide = wb.addWorksheet("Codebook");
guide.columns = [{ header: "field", width: 22 }, { header: "allowed values", width: 70 }, { header: "definition", width: 110 }];
for (const f of FIELDS) guide.addRow([f, valuesOf(f).join(", "), cb[f].definition]);
guide.getColumn(2).alignment = { wrapText: true };
guide.getColumn(3).alignment = { wrapText: true };

await wb.xlsx.writeFile("data/golden/golden_set_labelling_BLIND.xlsx");
console.log("golden", golden.length, golden.reduce((a, r) => ((a[r.source] = (a[r.source] || 0) + 1), a), {}));
