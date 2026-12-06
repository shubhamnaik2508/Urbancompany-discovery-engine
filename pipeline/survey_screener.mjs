// Screener survey (the Fellow's Google Form, responses exported 28-29 Nov 2026): de-identify and count.
//   node pipeline/survey_screener.mjs "<path to responses .xlsx>"
// Drops full name (Q1), email (Q16) and the free-text note (Q17) before anything is stored. Respondents are
// numbered R1..Rn in sheet order so the Fellow can map them back privately; the mapping is never stored here.
// 90-day status is computed against each response date: a "No" whose 90-day window has not yet closed is
// "not yet returned (window open)", not a confirmed non-returner.
import fs from "fs";
import ExcelJS from "exceljs";

const file = process.argv[2];
if (!file) throw new Error("usage: node pipeline/survey_screener.mjs <responses.xlsx>");
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(file);
const ws = wb.worksheets[0];
const val = (row, i) => { let x = row.getCell(i).value; if (x instanceof Date) return x.toISOString().slice(0, 10); if (x && typeof x === "object") x = x.text ?? x.result ?? ""; return String(x ?? "").trim(); };
const multi = (s) => (s ? s.split(/,\s(?=[A-Z])/).map((x) => x.trim()).filter(Boolean) : []);
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

const rows = [];
ws.eachRow((row, rn) => {
  if (rn === 1) return;
  const responded = val(row, 1).slice(0, 10);
  const eligible = val(row, 3) === "Yes";
  const anchor = val(row, 5) || null;
  const q7 = val(row, 8);
  const elapsed = anchor ? days(anchor, responded) : null;
  const status = !eligible ? "not_eligible" : q7 === "Yes" ? "returned_within_90" : q7 === "No" ? (elapsed >= 90 ? "not_returned_window_closed" : "not_returned_window_open") : "unsure";
  rows.push({
    id: `R${rn - 1}`, responded, eligible,
    categories_booked: multi(val(row, 4)), anchor_date: anchor, anchor_service: val(row, 6) || null, days_since_anchor: elapsed,
    total_bookings: val(row, 7) || null, returned_q7: q7 || null, status,
    returner: { next_type: val(row, 9) || null, reasons: multi(val(row, 10)), considered: multi(val(row, 11)) },
    non_returner: { reasons: multi(val(row, 12)), did_instead: multi(val(row, 13)), would_help: multi(val(row, 14)) },
    unsure_why: val(row, 15) || null,
    needed_since: multi(val(row, 16)), decides_by: multi(val(row, 17)), difficulties: multi(val(row, 18)),
    easier_free_text: val(row, 19) || null, interview: val(row, 20) || null,
  });
});

const E = rows.filter((r) => r.eligible);
const count = (arr, f) => { const c = {}; for (const r of arr) for (const k of [].concat(f(r))) if (k) c[k] = (c[k] || 0) + 1; return Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1])); };
const NR = E.filter((r) => r.status.startsWith("not_returned"));
const RT = E.filter((r) => r.status === "returned_within_90");
const summary = {
  responses: rows.length, eligible: E.length,
  status: count(E, (r) => r.status),
  anchor_service: count(E, (r) => r.anchor_service), total_bookings: count(E, (r) => r.total_bookings),
  non_returners: { n: NR.length, reasons: count(NR, (r) => r.non_returner.reasons), did_instead: count(NR, (r) => r.non_returner.did_instead), would_help: count(NR, (r) => r.non_returner.would_help) },
  non_returners_window_closed: { n: NR.filter((r) => r.status === "not_returned_window_closed").length, reasons: count(NR.filter((r) => r.status === "not_returned_window_closed"), (r) => r.non_returner.reasons) },
  returners: { n: RT.length, reasons: count(RT, (r) => r.returner.reasons), considered: count(RT, (r) => r.returner.considered), next_type: count(RT, (r) => r.returner.next_type) },
  all: { decides_by: count(E, (r) => r.decides_by), difficulties: count(E, (r) => r.difficulties), needed_since: count(E, (r) => r.needed_since) },
  interview: count(E, (r) => r.interview),
  options_never_chosen_by_non_returners: ["I had concerns about the previous service experience.", "I found the booking process inconvenient.", "I relied on recommendations from friends or family."].filter((o) => !NR.some((r) => r.non_returner.reasons.includes(o))),
};
fs.mkdirSync("data/manual/survey", { recursive: true });
fs.writeFileSync("data/manual/survey/screener_deidentified.json", JSON.stringify({ note: "De-identified: no names, emails or free-text notes. R-numbers follow sheet order.", source_file_rows: rows.length, rows, summary }, null, 1));
console.log(JSON.stringify(summary, null, 1));
