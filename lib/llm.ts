// Provider router for live endpoints: Gemini first, Groq as failover. Every attempt is reported,
// so the UI can show which provider answered and why a failover happened. No silent fallbacks.
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export type Attempt = { provider: string; model: string; ok: boolean; ms: number; error?: string };
export type LLMResult = { text: string; provider: string; model: string; inTok: number; outTok: number; usd: number; ms: number; attempts: Attempt[] };

const PRICES: Record<string, { in: number; out: number }> = { "gemini-3.8-flash": { in: 0.75, out: 3.75 }, "openai/gpt-oss-120b": { in: 0.15, out: 0.75 } };
const cost = (m: string, i: number, o: number) => ((PRICES[m]?.in ?? 1) * i + (PRICES[m]?.out ?? 5) * o) / 1e6;
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

export function providersConfigured() {
  return { gemini: !!process.env.GEMINI_API_KEY, groq: !!process.env.GROQ_API_KEY };
}

export async function callJSON(system: string, user: string, opts: { timeoutMs?: number; maxTokens?: number } = {}): Promise<LLMResult> {
  const timeoutMs = opts.timeoutMs ?? 18000;
  const attempts: Attempt[] = [];
  const t0 = Date.now();
  if (process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const s = Date.now();
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const res = await withTimeout(ai.models.generateContent({ model, contents: user, config: { systemInstruction: system, temperature: 0, responseMimeType: "application/json", maxOutputTokens: opts.maxTokens ?? 4000, thinkingConfig: /gemini-3/.test(model) ? { thinkingLevel: ThinkingLevel.LOW } : undefined } }), timeoutMs);
      const u = res.usageMetadata ?? {};
      const inTok = u.promptTokenCount ?? 0, outTok = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
      attempts.push({ provider: "gemini", model, ok: true, ms: Date.now() - s });
      return { text: res.text ?? "", provider: "gemini", model: res.modelVersion || model, inTok, outTok, usd: cost(model, inTok, outTok), ms: Date.now() - t0, attempts };
    } catch (e) {
      attempts.push({ provider: "gemini", model, ok: false, ms: Date.now() - s, error: String((e as Error).message || e).slice(0, 120) });
    }
  }
  if (process.env.GROQ_API_KEY) {
    const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
    const s = Date.now();
    try {
      const r = await withTimeout(fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ model, temperature: 0, response_format: { type: "json_object" }, reasoning_effort: "low", max_completion_tokens: (opts.maxTokens ?? 4000) + 2000, messages: [{ role: "system", content: system }, { role: "user", content: user }] }) }), timeoutMs);
      if (!r.ok) throw new Error(`groq ${r.status}`);
      const j = await r.json();
      const inTok = j.usage?.prompt_tokens ?? 0, outTok = j.usage?.completion_tokens ?? 0;
      attempts.push({ provider: "groq", model, ok: true, ms: Date.now() - s });
      return { text: j.choices?.[0]?.message?.content ?? "", provider: "groq", model: j.model || model, inTok, outTok, usd: cost(model, inTok, outTok), ms: Date.now() - t0, attempts };
    } catch (e) {
      attempts.push({ provider: "groq", model, ok: false, ms: Date.now() - s, error: String((e as Error).message || e).slice(0, 120) });
    }
  }
  const err = new Error(attempts.length ? "all_providers_failed" : "no_provider_configured") as Error & { attempts?: Attempt[] };
  err.attempts = attempts;
  throw err;
}
