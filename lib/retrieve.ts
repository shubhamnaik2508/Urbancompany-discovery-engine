// Deterministic retrieval over the coded, relevant, in-scope evidence (BM25-style). Used by "Ask the engine".
import records from "@/data/public/records.json";
import { label } from "@/lib/labels";

type R = { id: string; source: string; url: string | null; date: string | null; rating: number | null; text: string; ai: Record<string, string | number | boolean> };
const STOP = new Set("a an the and or of to for in on at by with from is are was were be it its this that what why how do does did who which when where they them their customers customer people urban company uc".split(" "));
const tok = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ""));

const corpus = (records as unknown as R[]).filter((r) => r.ai.relevant && r.ai.category !== "instahelp_househelp");
const docs = corpus.map((r) => {
  const fields = ["category", "journey_stage", "primary_driver", "alternative_used", "need_trigger", "post_service_expectation", "return_signal"].map((k) => label(String(r.ai[k]))).join(" ");
  const t = tok(`${r.text} ${r.ai.user_goal} ${r.ai.pain_point} ${r.ai.unmet_need} ${fields}`);
  const tf = new Map<string, number>(); for (const w of t) tf.set(w, (tf.get(w) ?? 0) + 1);
  return { r, tf, len: t.length };
});
const N = docs.length || 1;
const avg = docs.reduce((a, d) => a + d.len, 0) / N || 1;
const df = new Map<string, number>();
for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);

export function retrieve(question: string, k = 8) {
  const q = [...new Set(tok(question))];
  const scored = docs.map((d) => {
    let s = 0;
    for (const w of q) { const f = d.tf.get(w) ?? 0; if (!f) continue; const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5)); s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.len / avg)))); }
    return { s, r: d.r };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return { matched: scored.length, corpus: N, top: scored.slice(0, k).map((x) => ({ score: +x.s.toFixed(2), ...x.r })), all: scored.map((x) => x.r) };
}
