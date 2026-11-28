// Shared-usage guard for the public live-AI features (sandbox + Ask).
//
// Two modes:
//  1. Shared store (Upstash/Vercel KV configured): global, exact limits. Fails CLOSED if the store is unreachable.
//  2. No store, AI_DEMO_ALLOW_WITHOUT_STORE=true (the Fellow's choice: no Upstash): best-effort limits kept in this
//     server instance's memory. They reset when Vercel starts a new instance, so they are NOT a hard global cap.
//     The hard cap is the provider-side quota on the API key (e.g. a daily request limit on the Gemini key in
//     Google Cloud). Responses say which mode is active.
// Without either, live AI is refused. Visitor addresses are only ever stored as salted hashes.
import crypto from "crypto";

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const MEMORY_MODE = !URL_ && process.env.AI_DEMO_ALLOW_WITHOUT_STORE === "true";
const SALT = process.env.DEMO_SALT || TOKEN || process.env.GEMINI_API_KEY?.slice(-8) || "uc-discovery";
const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
export const LIMITS = MEMORY_MODE
  // Raised on 28 Nov 2026 at the Fellow's request so 200 live tests can run (≈ $0.002–0.003 per call → ≈ $0.55 for 200).
  ? { visitorPerHour: num(process.env.DEMO_VISITOR_HOURLY, 200), visitorPerDay: num(process.env.DEMO_VISITOR_DAILY, 200), globalPerDay: num(process.env.DEMO_GLOBAL_DAILY, 200), dailyBudgetUsd: num(process.env.DEMO_DAILY_BUDGET_USD, 1) }
  : { visitorPerHour: num(process.env.DEMO_VISITOR_HOURLY, 6), visitorPerDay: num(process.env.DEMO_VISITOR_DAILY, 20), globalPerDay: num(process.env.DEMO_GLOBAL_DAILY, 300), dailyBudgetUsd: num(process.env.DEMO_DAILY_BUDGET_USD, 1) };
export const GUARD_MODE: "shared_store" | "memory" | "off" = URL_ && TOKEN ? "shared_store" : MEMORY_MODE ? "memory" : "off";

export type GuardResult =
  | { ok: true; remaining: number; mode: "shared_store" | "memory" }
  | { ok: false; reason: "not_configured" | "store_unavailable" | "disabled" | "visitor_limit" | "global_limit" | "budget"; message: string };

// ---- in-memory counters (per server instance) ----
type Mem = { day: string; global: number; usd: number; visitors: Map<string, { hour: string; h: number; d: number }> };
const g = globalThis as unknown as { __ucDemoMem?: Mem };
const mem = (): Mem => {
  const day = new Date().toISOString().slice(0, 10);
  if (!g.__ucDemoMem || g.__ucDemoMem.day !== day) g.__ucDemoMem = { day, global: 0, usd: 0, visitors: new Map() };
  return g.__ucDemoMem;
};

async function redis(cmds: (string | number)[][]): Promise<unknown[]> {
  const r = await fetch(`${URL_}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(cmds), cache: "no-store", signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const j = (await r.json()) as { result?: unknown; error?: string }[];
  return j.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

export async function checkAndCount(ip: string): Promise<GuardResult> {
  if (process.env.AI_DEMO_ENABLED !== "true") return { ok: false, reason: "disabled", message: "Live AI is switched off on this deployment. Browse the stored results, or run the pipeline locally." };
  const day = new Date().toISOString().slice(0, 10);
  const hour = new Date().toISOString().slice(0, 13);
  const v = crypto.createHash("sha256").update(SALT + ip).digest("hex").slice(0, 24);

  if (GUARD_MODE === "memory") {
    const m = mem();
    if (m.usd >= LIMITS.dailyBudgetUsd) return { ok: false, reason: "budget", message: "Today's AI budget for this server is used up. It resets at midnight UTC." };
    if (m.global >= LIMITS.globalPerDay) return { ok: false, reason: "global_limit", message: "The demo has reached today's limit on this server. It resets at midnight UTC." };
    const rec = m.visitors.get(v) ?? { hour, h: 0, d: 0 };
    if (rec.hour !== hour) { rec.hour = hour; rec.h = 0; }
    if (rec.h >= LIMITS.visitorPerHour || rec.d >= LIMITS.visitorPerDay) return { ok: false, reason: "visitor_limit", message: `You've reached the demo limit (${LIMITS.visitorPerHour} per hour, ${LIMITS.visitorPerDay} per day). Try again later.` };
    rec.h++; rec.d++; m.global++;
    m.visitors.set(v, rec);
    if (m.visitors.size > 5000) m.visitors.clear(); // bound memory
    return { ok: true, remaining: Math.max(0, LIMITS.visitorPerHour - rec.h), mode: "memory" };
  }

  if (GUARD_MODE === "off") return { ok: false, reason: "not_configured", message: "Live AI needs a usage guard (a shared store, or AI_DEMO_ALLOW_WITHOUT_STORE=true), so it stays off." };
  try {
    const [killed, spent] = await redis([["GET", "demo:disabled"], ["GET", `demo:usd:${day}`]]);
    if (killed) return { ok: false, reason: "disabled", message: "Live AI is paused by the operator." };
    if (Number(spent || 0) >= LIMITS.dailyBudgetUsd) return { ok: false, reason: "budget", message: "Today's shared AI budget is used up. It resets at midnight UTC." };
    const [vh, , vd, , gl] = await redis([["INCR", `demo:vh:${v}:${hour}`], ["EXPIRE", `demo:vh:${v}:${hour}`, 3700], ["INCR", `demo:vd:${v}:${day}`], ["EXPIRE", `demo:vd:${v}:${day}`, 90000], ["INCR", `demo:g:${day}`]]);
    await redis([["EXPIRE", `demo:g:${day}`, 90000]]);
    if (Number(gl) > LIMITS.globalPerDay) return { ok: false, reason: "global_limit", message: "The demo has reached today's shared limit. It resets at midnight UTC." };
    if (Number(vh) > LIMITS.visitorPerHour || Number(vd) > LIMITS.visitorPerDay) return { ok: false, reason: "visitor_limit", message: `You've reached the demo limit (${LIMITS.visitorPerHour} per hour, ${LIMITS.visitorPerDay} per day). Try again later.` };
    return { ok: true, remaining: Math.max(0, LIMITS.visitorPerHour - Number(vh)), mode: "shared_store" };
  } catch {
    return { ok: false, reason: "store_unavailable", message: "The usage store is unreachable, so live AI is refused rather than run unmetered (fail-closed)." };
  }
}

export async function recordSpend(usd: number) {
  if (GUARD_MODE === "memory") { mem().usd += usd; return; }
  if (GUARD_MODE !== "shared_store") return;
  const day = new Date().toISOString().slice(0, 10);
  try { await redis([["INCRBYFLOAT", `demo:usd:${day}`, usd.toFixed(6)], ["EXPIRE", `demo:usd:${day}`, 90000]]); } catch {}
}

/** Live AI is only for the site's own pages: reject requests whose Origin is missing or belongs to another site. */
export function sameSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}
