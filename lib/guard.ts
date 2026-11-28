// Shared-usage guard for the public live demo. Fails CLOSED: if the Redis store is missing or unreachable,
// live AI is refused (the rest of the site keeps working). Visitor addresses are stored only as salted hashes.
import crypto from "crypto";

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const SALT = process.env.DEMO_SALT || TOKEN || "";
export const LIMITS = {
  visitorPerHour: Number(process.env.DEMO_VISITOR_HOURLY || 6),
  visitorPerDay: Number(process.env.DEMO_VISITOR_DAILY || 20),
  globalPerDay: Number(process.env.DEMO_GLOBAL_DAILY || 300),
  dailyBudgetUsd: Number(process.env.DEMO_DAILY_BUDGET_USD || 1),
};

async function redis(cmds: (string | number)[][]): Promise<unknown[]> {
  const r = await fetch(`${URL_}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(cmds), cache: "no-store", signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const j = (await r.json()) as { result?: unknown; error?: string }[];
  return j.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

export type GuardResult = { ok: true; remaining: number } | { ok: false; reason: "not_configured" | "store_unavailable" | "disabled" | "visitor_limit" | "global_limit" | "budget"; message: string };

export async function checkAndCount(ip: string): Promise<GuardResult> {
  if (process.env.AI_DEMO_ENABLED !== "true") return { ok: false, reason: "disabled", message: "Live AI is switched off on this deployment. Browse the stored results, or run the pipeline locally." };
  if (!URL_ || !TOKEN) return { ok: false, reason: "not_configured", message: "Live AI needs the shared usage store, which is not connected, so it stays off (fail-closed)." };
  const day = new Date().toISOString().slice(0, 10);
  const hour = new Date().toISOString().slice(0, 13);
  const v = crypto.createHash("sha256").update(SALT + ip).digest("hex").slice(0, 24);
  try {
    const [killed, spent] = await redis([["GET", "demo:disabled"], ["GET", `demo:usd:${day}`]]);
    if (killed) return { ok: false, reason: "disabled", message: "Live AI is paused by the operator." };
    if (Number(spent || 0) >= LIMITS.dailyBudgetUsd) return { ok: false, reason: "budget", message: "Today's shared AI budget is used up. It resets at midnight UTC." };
    const [vh, , vd, , g] = await redis([["INCR", `demo:vh:${v}:${hour}`], ["EXPIRE", `demo:vh:${v}:${hour}`, 3700], ["INCR", `demo:vd:${v}:${day}`], ["EXPIRE", `demo:vd:${v}:${day}`, 90000], ["INCR", `demo:g:${day}`]]);
    await redis([["EXPIRE", `demo:g:${day}`, 90000]]);
    if (Number(g) > LIMITS.globalPerDay) return { ok: false, reason: "global_limit", message: "The demo has reached today's shared limit. It resets at midnight UTC." };
    if (Number(vh) > LIMITS.visitorPerHour || Number(vd) > LIMITS.visitorPerDay) return { ok: false, reason: "visitor_limit", message: `You've reached the demo limit (${LIMITS.visitorPerHour} per hour, ${LIMITS.visitorPerDay} per day). Try again later.` };
    return { ok: true, remaining: Math.max(0, LIMITS.visitorPerHour - Number(vh)) };
  } catch {
    return { ok: false, reason: "store_unavailable", message: "The usage store is unreachable, so live AI is refused rather than run unmetered (fail-closed)." };
  }
}

export async function recordSpend(usd: number) {
  if (!URL_ || !TOKEN) return;
  const day = new Date().toISOString().slice(0, 10);
  try { await redis([["INCRBYFLOAT", `demo:usd:${day}`, usd.toFixed(6)], ["EXPIRE", `demo:usd:${day}`, 90000]]); } catch {}
}
