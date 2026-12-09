// Deterministic retrieval over the coded, relevant, in-scope evidence (BM25-style). Used by "Ask the engine".
import records from "@/data/public/records.json";
import { label } from "@/lib/labels";

type R = { id: string; source: string; url: string | null; date: string | null; rating: number | null; text: string; ai: Record<string, string | number | boolean> };
const STOP = new Set("a an the and or of to for in on at by with from is are was were be it its this that what why how do does did who which when where they them their customers customer people urban company uc".split(" "));
// Phrases that mean "book again" are folded into one token so questions about returners find returner accounts
// (found by live test P5: "what keeps returners coming back" matched complaints about things that "came back").
const SYNONYMS: [RegExp, string][] = [
  // negated forms first, so "will not return" (a non-returner label) never matches a question about returners (test R1)
  [/\b(will not|won'?t|wont|not|never|stop(ped)?|don'?t|didn'?t)\s+(return|come back|coming back|book again|rebook|use again)\b/g, "notreturn"],
  [/\b(stop(s|ped)? booking|stop(s|ped)? using|switch(ed|ing)? (to|away)|has switched|lapse[ds]?|churn(ed)?)\b/g, "notreturn"],
  [/\b(coming|come|came|comes) back\b/g, "return"],
  [/\b(re-?book(s|ed|ing)?|book(ed|ing)? again|use(d)? again|keep(s)? using|regular(ly)?|loyal(ty)?)\b/g, "return"],
  [/\breturners?\b/g, "return"],
  [/\bnon-?return(ers?|ing)?\b/g, "notreturn"],
];
const norm = (s: string) => SYNONYMS.reduce((t, [re, rep]) => t.replace(re, rep), s.toLowerCase());
const stem = (w: string) => w.replace(/(ings?|ers?|ed|es|s)$/, "");
const tok = (s: string) => norm(s).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 1);

const corpus = (records as unknown as R[]).filter((r) => r.ai.relevant && r.ai.category !== "instahelp_househelp");
// Index text for return_signal is pinned to the original wording: the display labels became "Says they won't return" /
// "Says they switched" on 9 Dec 2026, and the index must not change with display copy (tests R1, L14).
const INDEX_LABEL: Record<string, string> = { will_not_return: "Will not return", has_switched: "Has switched" };
const docs = corpus.map((r) => {
  const fields = ["category", "journey_stage", "primary_driver", "alternative_used", "need_trigger", "post_service_expectation", "return_signal"].map((k) => (k === "return_signal" ? INDEX_LABEL[String(r.ai[k])] : undefined) ?? label(String(r.ai[k]))).join(" ");
  const t = tok(`${r.text} ${r.ai.user_goal} ${r.ai.pain_point} ${r.ai.unmet_need} ${fields}`);
  const tf = new Map<string, number>(); for (const w of t) tf.set(w, (tf.get(w) ?? 0) + 1);
  return { r, tf, len: t.length };
});
const N = docs.length || 1;
const avg = docs.reduce((a, d) => a + d.len, 0) / N || 1;
const df = new Map<string, number>();
for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);

const RETURNER = new Set(["has_returned", "intends_to_return"]);
const NON_RETURNER = new Set(["will_not_return", "has_switched"]);

export function retrieve(question: string, k = 8) {
  const q = [...new Set(tok(question))];
  // intent: a question about returners favours returner accounts, and one about leavers favours non-returners (test R1)
  const wantsReturners = q.includes("return") && !q.includes("notreturn");
  const wantsLeavers = q.includes("notreturn");
  const scored = docs.map((d) => {
    let s = 0, hit = 0;
    for (const w of q) { const f = d.tf.get(w) ?? 0; if (!f) continue; hit++; const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5)); s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.len / avg)))); }
    const rs = String(d.r.ai.return_signal);
    if (s > 0 && wantsReturners && RETURNER.has(rs)) s *= 1.8;
    if (s > 0 && wantsLeavers && NON_RETURNER.has(rs)) s *= 1.4;
    return { s, hit, r: d.r };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  // relevance floor (test L14): the best matches must cover at least half of the question's distinct content terms
  const coverage = q.length ? Math.max(0, ...scored.slice(0, k).map((x) => x.hit)) / q.length : 0;
  const onTopic = q.length <= 1 || coverage >= 0.5;
  const kept = onTopic ? scored : [];
  return { matched: kept.length, corpus: N, coverage: +coverage.toFixed(2), terms: q, top: kept.slice(0, k).map((x) => ({ score: +x.s.toFixed(2), ...x.r })), all: kept.map((x) => x.r) };
}
