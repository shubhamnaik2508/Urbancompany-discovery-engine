// Stage 3 — AI coding of candidate records against the closed codebook.
// Usage:
//   node pipeline/analyze.mjs --dry-run                 # no API calls; prints batches + token/cost estimate
//   node pipeline/analyze.mjs --limit 20 --tag dev      # small development run
//   node pipeline/analyze.mjs                           # full run (resumable; skips ids already coded)
//   node pipeline/analyze.mjs --ids-file data/golden/ids.json --out data/processed/rerun.json
// Env: GEMINI_API_KEY (preferred) or GROQ_API_KEY; loaded from .env.local if present.
import fs from "fs";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { buildSystem, makeValidator, PROMPT_VERSION } from "./lib/coding.mjs";

const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => (a.startsWith("--") ? [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true] : null)).filter(Boolean));
if (fs.existsSync(".env.local")) for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) { const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, ""); }

const BATCH = Number(args.batch || 10);
const CONCURRENCY = Number(args.concurrency || 3);
const OUT = args.out || "data/processed/analysis.json";
const RUNLOG = "data/processed/ai_runs.jsonl";
const PRICES = { "gemini-3.8-flash": { in: 0.75, out: 3.75 }, "openai/gpt-oss-120b": { in: 0.15, out: 0.75 } }; // USD per 1M tokens — Gemini price per Google's pricing page (valid to 31 Dec 2026), Groq per groq.com/pricing; verify before quoting
const provider = args.provider || (process.env.GEMINI_API_KEY ? "gemini" : process.env.GROQ_API_KEY ? "groq" : "none");
const MODEL = provider === "gemini" ? process.env.GEMINI_MODEL || "gemini-3.8-flash" : process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const codebook = JSON.parse(fs.readFileSync("pipeline/codebook.json", "utf8"));
const SYSTEM = buildSystem(codebook);
const validate = makeValidator(codebook);

async function callGemini(user) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const t0 = Date.now();
  const res = await ai.models.generateContent({ model: MODEL, contents: user, config: { systemInstruction: SYSTEM, temperature: 0, responseMimeType: "application/json", maxOutputTokens: 9000, thinkingConfig: /gemini-3/.test(MODEL) ? { thinkingLevel: ThinkingLevel.LOW } : undefined } });
  const u = res.usageMetadata || {};
  return { text: res.text || "", ms: Date.now() - t0, inTok: u.promptTokenCount || 0, outTok: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), served: res.modelVersion || MODEL };
}
async function callGroq(user) {
  const t0 = Date.now();
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, temperature: 0, response_format: { type: "json_object" }, reasoning_effort: "low", max_completion_tokens: 9000, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }] }) });
  if (!r.ok) { const e = new Error(`groq ${r.status}: ${(await r.text()).slice(0, 300)}`); e.status = r.status; throw e; }
  const j = await r.json();
  return { text: j.choices?.[0]?.message?.content || "", ms: Date.now() - t0, inTok: j.usage?.prompt_tokens || 0, outTok: j.usage?.completion_tokens || 0, served: j.model || MODEL };
}
const call = provider === "gemini" ? callGemini : callGroq;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Budget guard: once spend reaches --budget-usd, no new batch starts (in-flight batches finish and are saved).
let spent = 0, budgetStop = false;
const BUDGET = args["budget-usd"] ? Number(args["budget-usd"]) : null;
async function runBatch(batch, idx) {
  const user = JSON.stringify(batch.map((r) => ({ id: r.id, source: r.source, rating: r.rating, date: r.date, text: r.text.slice(0, 2500) })));
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await call(user);
      const parsed = JSON.parse(res.text);
      const list = Array.isArray(parsed) ? parsed : parsed.results;
      if (!Array.isArray(list)) throw new Error("no results array");
      const byId = new Map(list.map((x) => [x.id, x]));
      const out = [];
      for (const rec of batch) {
        const raw = byId.get(rec.id);
        if (!raw) { out.push({ id: rec.id, status: "missing_in_output" }); continue; }
        const { result, errors } = validate(rec, raw);
        out.push({ id: rec.id, status: errors.length ? "valid_with_warnings" : "valid", errors, ...result });
      }
      const usd = ((PRICES[MODEL]?.in || 0) * res.inTok + (PRICES[MODEL]?.out || 0) * res.outTok) / 1e6;
      spent += usd;
      fs.appendFileSync(RUNLOG, JSON.stringify({ at: new Date().toISOString(), tag: args.tag || "main", batch: idx, n: batch.length, provider, model: res.served, prompt_version: PROMPT_VERSION, codebook_version: codebook.version, latency_ms: res.ms, input_tokens: res.inTok, output_tokens: res.outTok, usd: +usd.toFixed(5), missing: out.filter((o) => o.status === "missing_in_output").length, warnings: out.filter((o) => o.status === "valid_with_warnings").length }) + "\n");
      return out.map((o) => ({ ...o, provider, model: res.served, prompt_version: PROMPT_VERSION, codebook_version: codebook.version, coded_at: new Date().toISOString() }));
    } catch (e) {
      const st = e.status || 0;
      if (attempt < 4 && (st === 429 || st >= 500 || /JSON|results array/i.test(e.message))) { await sleep(2 ** attempt * 1500); continue; }
      fs.appendFileSync(RUNLOG, JSON.stringify({ at: new Date().toISOString(), tag: args.tag || "main", batch: idx, error: String(e.message).slice(0, 300) }) + "\n");
      return batch.map((r) => ({ id: r.id, status: "error", error: String(e.message).slice(0, 200) }));
    }
  }
}

// ---- main ----
let pool = JSON.parse(fs.readFileSync(args.input || "data/processed/candidates.json", "utf8"));
// Reddit-derived text (saved threads + external research file) is only sent to an AI provider with explicit opt-in,
// pending the Fellow's review of Reddit's data-use terms.
const REDDIT_SOURCES = new Set(["reddit", "reddit_paraphrase"]);
const RUN_CONFIG = fs.existsSync("pipeline/run_config.json") ? JSON.parse(fs.readFileSync("pipeline/run_config.json", "utf8")) : {};
if (!args["include-reddit"] && !RUN_CONFIG.include_reddit_in_ai_coding) { const before = pool.length; pool = pool.filter((r) => !REDDIT_SOURCES.has(r.source)); if (before !== pool.length) console.log(`Excluded ${before - pool.length} Reddit-derived records from AI coding (pass --include-reddit to opt in).`); }
else if (pool.some((r) => REDDIT_SOURCES.has(r.source))) console.log(`Including ${pool.filter((r) => REDDIT_SOURCES.has(r.source)).length} Reddit-derived records (Fellow opt-in recorded in pipeline/run_config.json).`);
if (args["ids-file"]) { const ids = new Set(JSON.parse(fs.readFileSync(args["ids-file"], "utf8"))); pool = pool.filter((r) => ids.has(r.id)); }
const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
let todo = pool.filter((r) => !existing[r.id] || existing[r.id].status === "error" || existing[r.id].status === "missing_in_output");
if (args.limit) todo = todo.slice(0, Number(args.limit));
const batches = [];
for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));
const estIn = batches.reduce((a, b) => a + Math.ceil((SYSTEM.length + JSON.stringify(b).length) / 3.6), 0);
const estOut = todo.length * 330;
const p = PRICES[MODEL] || { in: 0, out: 0 };
console.log(`provider=${provider} model=${MODEL} records=${todo.length} batches=${batches.length} est_in≈${estIn} est_out≈${estOut} est_cost≈$${((p.in * estIn + p.out * estOut) / 1e6).toFixed(2)} (≈₹${((p.in * estIn + p.out * estOut) / 1e6 * 90).toFixed(0)} at ₹90/$)`);
if (args["dry-run"] || provider === "none") { console.log(provider === "none" ? "No API key found — nothing sent." : "Dry run — nothing sent."); process.exit(0); }

let done = 0;
const queue = batches.map((b, i) => [b, i]);
async function worker() {
  while (queue.length) {
    if (BUDGET && spent >= BUDGET) { budgetStop = true; break; }
    const [b, i] = queue.shift();
    const res = await runBatch(b, i);
    for (const r of res) existing[r.id] = r;
    done += b.length;
    fs.writeFileSync(OUT, JSON.stringify(existing, null, 1));
    process.stdout.write(`${done}/${todo.length} `);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
const vals = Object.values(existing);
if (budgetStop) console.log("\nBUDGET STOP: spent $" + spent.toFixed(3) + " >= $" + BUDGET + "; " + queue.length + " batches not started (re-run to resume).");
console.log("\nthis run spent $" + spent.toFixed(3));
console.log(`\ncoded=${vals.length} valid=${vals.filter((v) => v.status === "valid").length} warnings=${vals.filter((v) => v.status === "valid_with_warnings").length} errors=${vals.filter((v) => v.status === "error").length} relevant=${vals.filter((v) => v.relevant).length} grounded=${vals.filter((v) => v.grounded).length}`);
