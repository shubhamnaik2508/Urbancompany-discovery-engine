// Collects public store reviews for Urban Company. Drops reviewer names/avatars at ingestion (privacy).
import gplay from "google-play-scraper";
import fs from "fs";
import crypto from "crypto";
const APP_ID = "com.urbanclap.urbanclap";
const IOS_ID = "1032480595";
const out = "data/raw";
const h = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function play(sortName, maxPages) {
  const sort = gplay.sort[sortName];
  let token, rows = [];
  for (let p = 0; p < maxPages; p++) {
    const res = await gplay.reviews({ appId: APP_ID, lang: "en", country: "in", sort, num: 150, paginate: true, nextPaginationToken: token });
    for (const r of res.data) rows.push({
      native_id: r.id, source: "google_play", collected_via: `google-play-scraper sort=${sortName}`,
      url: `https://play.google.com/store/apps/details?id=${APP_ID}&reviewId=${encodeURIComponent(r.id)}`,
      date: r.date ? new Date(r.date).toISOString().slice(0, 10) : null, rating: r.score, text: r.text || "",
      helpful_votes: r.thumbsUp ?? null, app_version: r.version || null, has_dev_reply: !!r.replyText,
    });
    token = res.nextPaginationToken;
    if (!token) break;
    await sleep(1200);
  }
  return rows;
}
async function ios(sortby) {
  let rows = [];
  for (let p = 1; p <= 10; p++) {
    const url = `https://itunes.apple.com/in/rss/customerreviews/page=${p}/id=${IOS_ID}/sortby=${sortby}/json`;
    const j = await (await fetch(url)).json();
    const entries = j.feed?.entry || [];
    for (const e of entries) {
      if (!e["im:rating"]) continue;
      rows.push({ native_id: e.id.label, source: "app_store", collected_via: `itunes rss sortby=${sortby}`,
        url: `https://apps.apple.com/in/app/id${IOS_ID}?see-all=reviews#review-${e.id.label}`, feed_url: url,
        date: e.updated?.label?.slice(0, 10) || null, rating: Number(e["im:rating"].label),
        text: [e.title?.label, e.content?.label].filter(Boolean).join(". "), app_version: e["im:version"]?.label || null });
    }
    if (entries.length === 0) break;
    await sleep(800);
  }
  return rows;
}
const all = [];
for (const s of ["NEWEST", "HELPFULNESS"]) { const r = await play(s, s === "NEWEST" ? 40 : 12); console.log("play", s, r.length); all.push(...r); }
for (const s of ["mostrecent", "mosthelpful"]) { const r = await ios(s); console.log("ios", s, r.length); all.push(...r); }
const seen = new Map();
for (const r of all) { const k = r.source + ":" + r.native_id; if (!seen.has(k)) seen.set(k, { id: `${r.source === "google_play" ? "GP" : "AS"}-${h(k)}`, ...r }); }
const rows = [...seen.values()];
fs.writeFileSync(`${out}/stores_raw.json`, JSON.stringify({ collected_at: new Date().toISOString(), raw_pulled: all.length, unique: rows.length, rows }, null, 1));
console.log("raw pulled", all.length, "unique", rows.length);
