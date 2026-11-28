// YouTube comments via the official YouTube Data API v3 (needs YOUTUBE_API_KEY in .env.local).
// Seed videos and query list come from the Fellow's collector (urban_company_youtube_collector.py), ported to Node
// because Python is not installed on this machine. Same method: newest top-level comments per video, no replies,
// purposive video sample. Author names and channel ids are NOT stored.
//   node pipeline/collect_youtube.mjs                 # seed videos only (≈ 1 quota unit per 100 comments)
//   node pipeline/collect_youtube.mjs --discover      # also search the fixed queries (100 units per query)
//   options: --per-video 100 --search-per-query 5
import fs from "fs";
import crypto from "crypto";
const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true] : null)).filter(Boolean));
if (fs.existsSync(".env.local")) for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) { const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; }
const KEY = process.env.YOUTUBE_API_KEY;
if (!KEY) { console.log("YOUTUBE_API_KEY not set in .env.local — nothing collected."); process.exit(0); }

const SEEDS = {
  "9OeHg77aiWQ": "Bathroom cleaning review",
  "3c5qjRF7CZ0": "Salon facial and pedicure",
  "R0g43dB9ur0": "Salon waxing and manicure",
  "1YRdkz6jdvQ": "Insta service house cleaning",
  "rx-CYlfvXpk": "InstaHelp trial",
  "h7IMOitxWao": "AC deep cleaning",
  "ai-qilKxv_c": "AC service experience",
};
const QUERIES = [
  "Urban Company honest customer review",
  "Urban Company InstaHelp customer experience",
  "Urban Company AC service review",
  "Urban Company salon at home review",
  "Urban Company home cleaning review",
  "Urban Company service complaint customer experience",
  "Urban Company customer review Hindi",
];
const PER_VIDEO = Number(args["per-video"] || 100);
const PER_QUERY = Number(args["search-per-query"] || 5);

const api = async (path, params) => {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries({ ...params, key: KEY })) u.searchParams.set(k, v);
  const r = await fetch(u);
  if (!r.ok) { let reason = "unknown"; try { reason = (await r.json()).error.errors[0].reason; } catch {} throw new Error(`HTTP ${r.status}: ${reason}`); }
  return r.json();
};

const videos = new Map(Object.entries(SEEDS).map(([id, label]) => [id, { video_id: id, label, origin: "seed" }]));
const audit = [];
if (args.discover) {
  for (const q of QUERIES) {
    try {
      const j = await api("search", { part: "snippet", q, type: "video", regionCode: "IN", maxResults: PER_QUERY });
      for (const it of j.items || []) if (!videos.has(it.id.videoId)) videos.set(it.id.videoId, { video_id: it.id.videoId, label: it.snippet.title, origin: `search: ${q}` });
      audit.push({ operation: "search", query: q, status: "ok", returned: (j.items || []).length });
    } catch (e) { audit.push({ operation: "search", query: q, status: String(e.message) }); if (/quotaExceeded/.test(e.message)) break; }
  }
}
const rows = [], seen = new Set();
for (const v of videos.values()) {
  let token, count = 0, status = "ok";
  try {
    while (count < PER_VIDEO) {
      const j = await api("commentThreads", { part: "snippet", videoId: v.video_id, maxResults: Math.min(100, PER_VIDEO - count), textFormat: "plainText", order: "time", ...(token ? { pageToken: token } : {}) });
      const items = j.items || [];
      for (const it of items) {
        const c = it.snippet.topLevelComment, s = c.snippet;
        if (seen.has(c.id)) continue;
        seen.add(c.id); count++;
        rows.push({ id: "YT-" + crypto.createHash("sha256").update(c.id).digest("hex").slice(0, 12), native_id: c.id, source: "youtube", collected_via: `YouTube Data API v3 (${v.origin})`,
          url: `https://www.youtube.com/watch?v=${v.video_id}&lc=${c.id}`, provenance: `video: ${v.label}`, video_id: v.video_id, date: (s.publishedAt || "").slice(0, 10) || null, rating: null, likes: s.likeCount ?? null, text: s.textOriginal ?? s.textDisplay ?? "" });
      }
      token = j.nextPageToken;
      if (!token || !items.length) break;
    }
  } catch (e) { status = String(e.message); }
  audit.push({ operation: "commentThreads", video_id: v.video_id, label: v.label, status, unique_comments: count, more_pages_possible: !!token });
  console.log(`${v.video_id}: ${count} comments; ${status}`);
  if (/quotaExceeded/.test(status)) break;
}
fs.writeFileSync("data/manual/youtube_comments.json", JSON.stringify({ collected_at: new Date().toISOString(), method: "YouTube Data API v3; newest top-level comments per video; no replies; purposive video sample (seed list + optional fixed queries)", notice: "Candidate records only; relevance, promotion and first-person experience are screened by the pipeline. Not a representative sample.", videos: [...videos.values()], fetch_audit: audit, rows }, null, 1));
console.log(`Saved ${rows.length} comments from ${videos.size} videos`);
