// ConsumerComplaints.in public company listing pages (robots.txt permits /urban-company-b115885/page/N).
// Keeps: headline, complaint body (or listing excerpt), date, coarse city (schema.org addressLocality), permalink.
// Drops: reviewer handle/name, street address fields, profile links.
import fs from "fs";
import crypto from "crypto";
const BASE = "https://www.consumercomplaints.in/urban-company-b115885";
const UA = "Mozilla/5.0 (academic product research; low volume; 2s delay)";
const MAX_PAGES = Number(process.argv[2] || 40);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => s.replace(/<table class="custom-fields"[\s\S]*?<\/table>/g, "").replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
const months = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const toISO = (d) => { const m = d.match(/(\w{3}) (\d{1,2}), (\d{4})/); return m ? `${m[3]}-${String(months[m[1]]).padStart(2, "0")}-${m[2].padStart(2, "0")}` : null; };
const rows = [];
for (let p = 1; p <= MAX_PAGES; p++) {
  const pageUrl = p === 1 ? BASE : `${BASE}/page/${p}`;
  const res = await fetch(pageUrl, { headers: { "User-Agent": UA } });
  if (res.status !== 200) { console.log("stop at page", p, res.status); break; }
  const h = await res.text();
  const blocks = h.split('<div class="author-box__date">').slice(1);
  let n = 0;
  for (const b of blocks) {
    const date = toISO(b.slice(0, 40));
    const idm = b.match(/openReportDialog\((\d+)\)/) || b.match(/id="cmcc(\d+)"/);
    if (!idm) continue;
    const cid = idm[1];
    const link = b.match(/href="(\/urban-company-[a-z0-9-]*-c\d+)"[^>]*class="complaint-box__link"[^>]*>([\s\S]*?)<\/a>/);
    const headline = b.match(/itemprop="headline" content="([^"]*)"/)?.[1] || (link ? link[2] : "");
    const body = b.match(/<div itemprop="reviewBody">([\s\S]*?)<\/div>/)?.[1] || b.match(/<div class="complaint-box__more-txt">([\s\S]*?)<\/div><\/div><\/div>/)?.[1] || "";
    const city = b.match(/itemprop="addressLocality" content="([^"]*)"/)?.[1] || null;
    const region = b.match(/itemprop="addressRegion" content="([^"]*)"/)?.[1] || null;
    const text = (clean(headline) + ". " + clean(body)).trim();
    if (text.length < 5) continue;
    rows.push({ id: "CC-" + crypto.createHash("sha256").update(cid).digest("hex").slice(0, 12), native_id: cid, source: "consumer_complaints_in",
      collected_via: `listing page ${p}`, url: link ? "https://www.consumercomplaints.in" + link[1] : `${pageUrl}#c${cid}`, date, rating: null,
      text, city_meta: city, region_meta: region, excerpt_only: !/itemprop="reviewBody"/.test(b) });
    n++;
  }
  process.stdout.write(`p${p}:${n} `);
  if (n === 0) { console.log("\nno complaints parsed on page", p, "— stopping"); break; }
  await sleep(2000);
}
const uniq = [...new Map(rows.map((r) => [r.native_id, r])).values()];
fs.writeFileSync("data/raw/consumercomplaints_raw.json", JSON.stringify({ collected_at: new Date().toISOString(), raw_pulled: rows.length, unique: uniq.length, rows: uniq }, null, 1));
const ds = uniq.map((r) => r.date).filter(Boolean).sort();
console.log("\nraw", rows.length, "unique", uniq.length, "dates", ds[0], "→", ds.at(-1), "with city", uniq.filter((r) => r.city_meta).length);
