import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import codebook from "@/pipeline/codebook.json";
import corpusHashes from "@/data/public/corpus_hashes.json";
// Same prompt, validator and cleaning rules as the batch pipeline (pipeline/lib/coding.mjs)
import { buildSystem, makeValidator, injectionSignals, PROMPT_VERSION, scrubPII, corpusNorm, wordCount, MIN_WORDS } from "@/pipeline/lib/coding.mjs";
import { meta, insights } from "@/lib/data";
import { checkAndCount, recordSpend, sameSite, GUARD_MODE } from "@/lib/guard";
import { callJSON, type Attempt } from "@/lib/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM = buildSystem(codebook);
const validate = makeValidator(codebook);
const HASHES = new Set(corpusHashes as string[]);
const SOURCES = ["google_play", "app_store", "consumer_complaints_in", "reddit", "youtube"];
const MAX_CHARS = 1500;

type Step = { n: number; name: string; status: "pass" | "flag" | "stop" | "info"; detail: string };

function lexicon(text: string) {
  return Object.entries(meta.funnel.prefilter.lexicon).filter(([, src]) => { try { return new RegExp(src, "i").test(text); } catch { return false; } }).map(([k]) => k);
}

export async function POST(req: NextRequest) {
  let body: { text?: unknown; source?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ mode: "error", message: "Send JSON: {\"text\": \"...\", \"source\": \"google_play\"}" }, { status: 400 }); }
  const raw = typeof body.text === "string" ? body.text.trim() : "";
  const source = typeof body.source === "string" && SOURCES.includes(body.source) ? body.source : "google_play";
  if (raw.length < 15) return NextResponse.json({ mode: "error", message: "Paste at least a sentence (15+ characters) of a review or post." }, { status: 400 });
  if (raw.length > MAX_CHARS) return NextResponse.json({ mode: "error", message: `Keep it under ${MAX_CHARS} characters so the demo stays within its shared budget.` }, { status: 400 });

  const trace: Step[] = [];
  const signals = injectionSignals(raw);
  // 1 · PII scrub
  const { text, removed } = scrubPII(raw);
  trace.push({ n: 1, name: "Privacy scrub", status: removed.length ? "flag" : "pass", detail: removed.length ? `Removed before anything else: ${removed.join(", ")}.` : "No phone numbers, emails, PIN codes, addresses or booking ids found." });
  // 2 · duplicate check against the collected corpus
  const h = crypto.createHash("sha256").update(corpusNorm(text)).digest("hex").slice(0, 16);
  const dup = HASHES.has(h);
  trace.push({ n: 2, name: "Duplicate check", status: dup ? "flag" : "pass", detail: dup ? "Identical (normalised) text already exists in the collected corpus. The batch pipeline would keep only the earliest copy." : `Not a duplicate of any of the ${HASHES.size.toLocaleString()} unique records collected.` });
  // 3 · quality rule
  const wc = wordCount(text), min = (MIN_WORDS as Record<string, number>)[source] ?? 8;
  if (wc < min) {
    trace.push({ n: 3, name: "Quality rule", status: "stop", detail: `${wc} words; ${source.replace(/_/g, " ")} records need at least ${min}. The batch pipeline drops it as too short to carry behavioural content, so no AI call is made.` });
    return NextResponse.json({ mode: "dropped", source, trace, injection_signals: signals });
  }
  trace.push({ n: 3, name: "Quality rule", status: "pass", detail: `${wc} words (minimum ${min} for this source). Dated today, so inside the 36-month window.` });
  // 4 · keyword pre-filter
  const tags = lexicon(text);
  trace.push({ n: 4, name: "Keyword pre-filter", status: tags.length ? "pass" : "info", detail: tags.length ? `Matches: ${tags.map((t) => t.replace(/_/g, " ")).join(", ")}. It would go to the AI.` : "No keyword group matched. In the batch run it reaches the AI only if drawn into the random control sample, which measures what keywords miss. Coding it anyway so you can see the result." });

  // 5 · AI coding (guarded)
  if (!sameSite(req)) {
    trace.push({ n: 5, name: "AI coding", status: "stop", detail: "Live AI only runs from this site's own pages, so this request got the rule-based fallback." });
    return NextResponse.json({ mode: "fallback_rules", reason: "not_same_site", message: "Live AI only runs from this site's own pages.", source, trace, injection_signals: signals, fallback: { lexicon_tags: tags, note: "Rule-based fallback: keyword groups only. No AI labels were produced." } });
  }
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const guard = await checkAndCount(ip);
  if (!guard.ok) {
    trace.push({ n: 5, name: "AI coding", status: "stop", detail: guard.message });
    return NextResponse.json({ mode: "fallback_rules", reason: guard.reason, message: guard.message, source, trace, injection_signals: signals, fallback: { lexicon_tags: tags, note: "Rule-based fallback: keyword groups only. No AI labels were produced." } });
  }
  const rec = { id: "LIVE-1", source, rating: null, date: null, text };
  try {
    const res = await callJSON(SYSTEM, JSON.stringify([rec]));
    await recordSpend(res.usd);
    const parsed = JSON.parse(res.text || "{}");
    const out = (Array.isArray(parsed) ? parsed : parsed.results)?.[0];
    if (!out) throw Object.assign(new Error("malformed_output"), { attempts: res.attempts });
    const { result, errors } = validate(rec, out);
    trace.push({ n: 5, name: "AI coding", status: errors.length ? "flag" : "pass", detail: `${res.provider} (${res.model}) coded it against codebook ${codebook.version}. ${result.grounded ? "Evidence quote found verbatim in the text." : "Evidence quote NOT found verbatim — flagged and down-weighted."}${errors.length ? ` Validator: ${errors.join("; ")}.` : ""}${res.attempts.length > 1 ? ` Failover: ${res.attempts.map((a) => `${a.provider} ${a.ok ? "ok" : "failed"}`).join(" → ")}.` : ""}` });
    // 6 · where it lands on the opportunity map
    const area = insights.areas.find((a) => a.drivers.includes(String(result.primary_driver)));
    const opp = area ? insights.opportunities.find((o) => o.id === area.id) : null;
    const inScope = result.relevant && result.category !== "instahelp_househelp";
    trace.push({ n: 6, name: "Opportunity mapping", status: inScope && area ? "pass" : "info", detail: !result.relevant ? "Not relevant to repeat booking, so it would not count toward any opportunity area." : result.category === "instahelp_househelp" ? "Relevant, but InstaHelp is excluded from the business metric's anchor, so it is kept out of scoring." : area ? `Feeds ${area.id} "${area.name}" (metric node ${area.node}; current score ${opp?.score ?? "—"}).` : "Relevant, but its reason maps to no opportunity area (e.g. a positive reason to return); it informs the returner comparison instead." });
    return NextResponse.json({ mode: "live_ai", source, provider: res.provider, model: res.model, attempts: res.attempts, prompt_version: PROMPT_VERSION, codebook_version: codebook.version, latency_ms: res.ms, input_tokens: res.inTok, output_tokens: res.outTok, usd: +res.usd.toFixed(5), labels: result, validation_warnings: errors, injection_signals: signals, remaining_this_hour: guard.remaining, guard_mode: GUARD_MODE, trace, area: area ? { id: area.id, name: area.name } : null });
  } catch (e) {
    const attempts = (e as Error & { attempts?: Attempt[] }).attempts ?? [];
    const msg = (e as Error).message;
    trace.push({ n: 5, name: "AI coding", status: "stop", detail: `${msg === "malformed_output" ? "The provider returned malformed output." : "No AI provider answered."} ${attempts.map((a) => `${a.provider}: ${a.ok ? "ok" : a.error}`).join("; ")}` });
    return NextResponse.json({ mode: "fallback_rules", reason: msg, message: "The AI providers failed, so the rule-based fallback answered instead.", source, trace, attempts, injection_signals: signals, fallback: { lexicon_tags: tags, note: "Rule-based fallback: keyword groups only. No AI labels were produced." } });
  }
}
