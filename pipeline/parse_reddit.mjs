// Parses Reddit thread pages the Fellow saved by hand into data/manual/reddit/*.html (new "shreddit" or old Reddit layouts).
// Keeps thread + comment permalinks, subreddit, date, depth, score, text. Drops usernames and avatars.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { parse } from "node-html-parser";

const DIR = "data/manual/reddit";
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => /\.(html?|mhtml?|mht)$/i.test(f)) : [];
const rows = [];
// Chrome "Webpage, Single File" saves MHTML: pull out the first text/html part and decode quoted-printable.
function readPage(file) {
  const raw = fs.readFileSync(file);
  if (!/\.(mhtml?|mht)$/i.test(file)) return raw.toString("utf8");
  const s = raw.toString("latin1");
  const i = s.search(/Content-Type:\s*text\/html/i);
  if (i < 0) return "";
  const hdrEnd = s.indexOf("\r\n\r\n", i) >= 0 ? s.indexOf("\r\n\r\n", i) + 4 : s.indexOf("\n\n", i) + 2;
  const header = s.slice(i, hdrEnd);
  const boundary = (s.match(/boundary="?([^"\r\n;]+)"?/i) || [])[1];
  const end = boundary ? s.indexOf("--" + boundary, hdrEnd) : -1;
  const body = s.slice(hdrEnd, end > 0 ? end : undefined);
  if (/quoted-printable/i.test(header)) {
    const bytes = [];
    const t = body.replace(/=\r?\n/g, "");
    for (let k = 0; k < t.length; k++) {
      if (t[k] === "=" && /^[0-9A-F]{2}$/i.test(t.slice(k + 1, k + 3))) { bytes.push(parseInt(t.slice(k + 1, k + 3), 16)); k += 2; }
      else bytes.push(t.charCodeAt(k) & 0xff);
    }
    return Buffer.from(bytes).toString("utf8");
  }
  return Buffer.from(body, "latin1").toString("utf8");
}
const txt = (el) => (el ? el.structuredText.replace(/\s+\n/g, "\n").trim() : "");
const abs = (p) => (p ? (p.startsWith("http") ? p : "https://www.reddit.com" + p) : null);

for (const f of files) {
  const root = parse(readPage(path.join(DIR, f)));
  const postEl = root.querySelector("shreddit-post");
  const canon =
    root.querySelector('link[rel="canonical"]')?.getAttribute("href") ||
    root.querySelector('meta[property="og:url"]')?.getAttribute("content") ||
    postEl?.getAttribute("content-href") ||
    abs(postEl?.getAttribute("permalink")) || "";
  const sub = (canon.match(/\/r\/([^/]+)/) || [])[1] || (postEl?.getAttribute("subreddit-prefixed-name") || "").replace(/^r\//, "") || null;
  const totalComments = Number(postEl?.getAttribute("comment-count") || 0) || null;

  if (postEl) {
    // new Reddit (shreddit)
    const title = postEl.getAttribute("post-title") || "";
    const body = txt(root.querySelector('shreddit-post [slot="text-body"]'));
    rows.push({ native_id: postEl.getAttribute("id") || canon, kind: "post", url: canon, subreddit: sub, date: (postEl.getAttribute("created-timestamp") || "").slice(0, 10) || null, score: Number(postEl.getAttribute("score") || 0) || null, text: [title, body].filter(Boolean).join(". "), file: f, thread_comment_count: totalComments });
    for (const c of root.querySelectorAll("shreddit-comment")) {
      const id = c.getAttribute("thingid");
      const t = txt(c.querySelector('[slot="comment"]'));
      if (!t) continue;
      rows.push({ native_id: id, kind: "comment", url: abs(c.getAttribute("permalink")) || (canon ? `${canon.replace(/\/$/, "")}/comment/${(id || "").replace(/^t1_/, "")}/` : null), subreddit: sub, date: (c.getAttribute("created") || c.querySelector("faceplate-timeago")?.getAttribute("ts") || "").slice(0, 10) || null, depth: Number(c.getAttribute("depth") || 0), score: Number(c.getAttribute("score") || 0) || null, text: t, file: f });
    }
    continue;
  }
  // old Reddit
  const op = root.querySelector("#siteTable .thing.link");
  if (op) rows.push({ native_id: op.getAttribute("data-fullname"), kind: "post", url: canon, subreddit: sub, date: (op.querySelector("time")?.getAttribute("datetime") || "").slice(0, 10) || null, text: [op.querySelector("a.title")?.text, txt(op.querySelector(".usertext-body .md"))].filter(Boolean).join(". "), file: f });
  for (const c of root.querySelectorAll(".commentarea .thing.comment")) {
    const t = txt(c.querySelector(":scope > .entry .usertext-body .md"));
    if (!t) continue;
    rows.push({ native_id: c.getAttribute("data-fullname"), kind: "comment", url: abs(c.getAttribute("data-permalink")) || canon, subreddit: sub, date: (c.querySelector(":scope > .entry time")?.getAttribute("datetime") || "").slice(0, 10) || null, text: t, file: f });
  }
}

// The same thread saved more than once (or overlapping saves) must not create duplicate records:
// keep each Reddit post/comment once, by its Reddit id. A later save that captured more comments adds only the new ones.
const byId = new Map();
for (const r of rows.filter((r) => r.text && !/^\[(deleted|removed)\]$/i.test(r.text))) {
  const key = String(r.native_id || r.url + r.text);
  if (!byId.has(key)) byId.set(key, { ...r, files: [r.file] });
  else if (!byId.get(key).files.includes(r.file)) byId.get(key).files.push(r.file);
}
const out = [...byId.values()].map((r) => ({ id: "RD-" + crypto.createHash("sha256").update(String(r.native_id || r.url + r.text)).digest("hex").slice(0, 12), source: "reddit", collected_via: `manual save by Fellow: ${r.files.join(", ")}`, provenance: r.url || r.file, rating: null, community: r.subreddit, ...r }));
const threadUrls = [...new Set(out.filter((r) => r.kind === "post").map((r) => r.url))];
const threads = threadUrls.map((u) => {
  const p = out.find((r) => r.kind === "post" && r.url === u);
  const comments = out.filter((r) => r.kind === "comment" && r.url && u && r.url.includes(u.replace(/^https:\/\/www\.reddit\.com/, "").split("/").slice(0, 5).join("/")));
  return { url: u, subreddit: p?.subreddit ?? null, posted: p?.date ?? null, files: p?.files ?? [], comments_saved: comments.length, comments_on_thread: p?.thread_comment_count ?? null };
});
const fileThread = Object.fromEntries(files.map((f) => [f, threads.find((t) => t.files.includes(f))?.url ?? null]));
fs.writeFileSync("data/manual/reddit_parsed.json", JSON.stringify({ parsed_at: new Date().toISOString(), files: files.length, unique_threads: threads.length, threads, file_thread: fileThread, rows: out }, null, 1));
console.log(JSON.stringify(threads));
console.log("files", files.length, "rows", out.length, "by subreddit", out.reduce((a, r) => ((a[r.subreddit] = (a[r.subreddit] || 0) + 1), a), {}));
