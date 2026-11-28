// First-party platform reviews from PUBLIC, logged-out Urban Company category pages (robots.txt allows these paths).
//   node pipeline/collect_uc_category_pages.mjs mumbai-party-makeup-artist delhi-ncr-party-makeup-artist
// Keeps: month, star rating, review text, the page's city. DROPS: reviewer name, street address / PIN, photo.
// Professional names inside the text are masked by the shared PII scrubber at ingestion.
import fs from "fs";
import crypto from "crypto";
import { UC_PAGE_PROFESSIONALS, requireNameMask } from "./lib/name_mask.mjs";
requireNameMask();

const slugs = process.argv.slice(2);
const CITY = { mumbai: "Mumbai", "delhi-ncr": "Delhi NCR", bangalore: "Bengaluru", hyderabad: "Hyderabad", pune: "Pune", chennai: "Chennai", kolkata: "Kolkata" };
const months = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Professional names found by reading every review on 29 Nov 2026 (manual privacy review); masked, but the fact that a
// specific professional is named is kept, because it matters for the loyalty analysis. The names are kept in the
// git-ignored data/manual/name_mask.json, never in the repository.
const PRO_NAMES = UC_PAGE_PROFESSIONALS;
const maskNames = (t) => PRO_NAMES.reduce((x, n) => x.replace(new RegExp(`\\b${n}\\b`, "gi"), "[pro name]"), t);

function extractArray(html, key) {
  const i = html.indexOf(`"${key}":[`);
  if (i < 0) return null;
  let j = html.indexOf("[", i), depth = 0, inStr = false, esc = false;
  for (let k = j; k < html.length; k++) {
    const ch = html[k];
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "[") depth++;
    else if (ch === "]") { depth--; if (depth === 0) return JSON.parse(html.slice(j, k + 1)); }
  }
  return null;
}

const rows = [];
const audit = [];
for (const slug of slugs) {
  const url = `https://www.urbancompany.com/${slug}`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (academic product research; low volume)" } });
  const html = await res.text();
  const arr = extractArray(html, "reviews") || [];
  const city = Object.entries(CITY).find(([k]) => slug.startsWith(k))?.[1] ?? null;
  const category = slug.replace(/^(mumbai|delhi-ncr|bangalore|hyderabad|pune|chennai|kolkata)-/, "");
  let kept = 0;
  for (const it of arr) {
    const items = it?.heading?.adsTextStack?.items || [];
    const desc = items.find((x) => x.type === "description")?.data?.text || "";
    const monthYear = desc.split("•")[0].trim(); // e.g. "November 2026"; the address after "•" is dropped
    const m = monthYear.match(/^(\w+)\s+(\d{4})$/);
    const date = m && months[m[1]] ? `${m[2]}-${String(months[m[1]]).padStart(2, "0")}-15` : null;
    const rating = Number(it?.heading?.ratingContent?.text) || null;
    const text = maskNames(String(it?.content?.content?.textValue || "").trim());
    if (!text) continue;
    const key = `${slug}|${monthYear}|${rating}|${text}`;
    rows.push({ id: "UCP-" + crypto.createHash("sha256").update(key).digest("hex").slice(0, 12), native_id: key, source: "uc_category_page", platform_role: "first_party",
      collected_via: `public UC category page (logged out), ${slug}`, url, provenance: `${url} (reviews block; reviewer name and address not stored)`,
      date, date_precision: date ? "month" : "unknown", rating, text, city_meta: city, page_category: category });
    kept++;
  }
  audit.push({ slug, url, http: res.status, reviews_on_page: arr.length, kept, city });
  await sleep(2000);
}
const uniq = [...new Map(rows.map((r) => [r.id, r])).values()];
fs.writeFileSync("data/raw/uc_category_pages.json", JSON.stringify({ collected_at: new Date().toISOString(), note: "First-party reviews shown on public UC category pages. Platform-curated display (UC chooses which reviews appear), so treat as a positively selected sample.", audit, raw_pulled: rows.length, unique: uniq.length, rows: uniq }, null, 1));
console.log(JSON.stringify(audit), "| unique", uniq.length);
