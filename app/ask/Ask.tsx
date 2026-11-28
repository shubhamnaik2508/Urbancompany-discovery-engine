"use client";
import { useEffect, useState } from "react";
import { SOURCE_LABEL, label } from "@/lib/labels";
import { ThinkingLine } from "@/components/Motion";

type Ev = { id: string; source: string; date: string | null; rating: number | null; url: string | null; quote: string; labels: Record<string, string | boolean> };
type Resp = { mode: string; message?: string; reason?: string; question?: string; matched?: number; corpus?: number; evidence?: Ev[]; computed_counts?: Record<string, Record<string, number>>; points?: { point: string; citations: string[]; dropped_citations: string[]; supported: boolean }[]; unsupported_points?: number; gaps?: string; confidence?: string; provider?: string; model?: string; latency_ms?: number; usd?: number; attempts?: { provider: string; ok: boolean; ms: number; error?: string }[]; injection_signals?: string[] };
const SUGGEST = ["Why do satisfied customers use a local provider for the next job?", "What do customers expect after an AC service?", "When do people go directly to the professional?", "What happens when a warranty or revisit is needed?"];

export default function Ask() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Resp | null>(null);
  const run = async (question = q) => {
    setBusy(true); setRes(null);
    try { const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) }); setRes(await r.json()); }
    catch { setRes({ mode: "error", message: "Network error. Try again." }); }
    finally { setBusy(false); }
  };
  // a question typed in the header search arrives as ?q= (or as an event if this page is already open)
  useEffect(() => {
    const start = (t: string) => { if (!t) return; setQ(t); if (t.trim().length >= 8) run(t); };
    try { start(new URLSearchParams(window.location.search).get("q") ?? ""); } catch {}
    const h = (e: Event) => start(String((e as CustomEvent).detail ?? ""));
    window.addEventListener("uc-ask", h);
    return () => window.removeEventListener("uc-ask", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const top = (c?: Record<string, number>) => Object.entries(c ?? {}).filter(([k]) => !["none", "none_mentioned", "unknown", "not_stated"].includes(k)).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return (
    <div className="stack">
      <section className="panel stack" style={{ gap: 10 }}>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 8) run(); }}>
          <input type="text" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="Ask a research question about the evidence…" aria-label="Your question" style={{ flex: 1, minWidth: 260 }} />
          <button className="btn primary" disabled={busy || q.trim().length < 8}>{busy ? "Searching…" : "Ask"}</button>
        </form>
        <div className="row" style={{ gap: 6 }}>{SUGGEST.map((s) => <button key={s} className="chip" onClick={() => { setQ(s); run(s); }}>{s}</button>)}</div>
      </section>
      {busy ? <div className="panel"><ThinkingLine steps={["Searching every coded account…", "Counting reasons across every match…", "Writing an answer from the top matches…", "Checking every citation…"]} hold={1600} /></div> : null}
      {res?.mode === "error" ? <div className="banner">{res.message}</div> : null}
      {res && res.mode !== "error" ? (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <section className="panel stack" style={{ gap: 12 }} aria-live="polite">
            <div className="row" style={{ gap: 6 }}>
              {res.mode === "live_ai" ? <span className="pill good">AI answer · {res.provider}</span> : <span className="pill warn">{res.mode === "no_evidence" ? "No matching evidence" : "Evidence only, no AI answer"}</span>}
              <span className="pill num">{res.matched} of {res.corpus} accounts match</span>
              {res.injection_signals?.length ? <span className="pill warn">instructions in the question ignored</span> : null}
            </div>
            {res.message ? <p className="ink2">{res.message}</p> : null}
            {res.points?.length ? (
              <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 10 }}>
                {res.points.map((p, i) => (
                  <li key={i}>{p.point}{" "}
                    {p.citations.map((c) => <a key={c} href={`#ev-${c}`} className="mono" style={{ fontSize: 12, marginRight: 4 }}>[{c}]</a>)}
                    {!p.supported ? <span className="pill warn" style={{ marginLeft: 4 }}>no valid citation — treat as unsupported</span> : null}
                    {p.dropped_citations.length ? <span className="muted" style={{ fontSize: 12 }}> (removed invented ids: {p.dropped_citations.join(", ")})</span> : null}
                  </li>
                ))}
              </ol>
            ) : null}
            {res.gaps ? <p className="ink2"><strong>What the evidence can&apos;t tell us:</strong> {res.gaps}</p> : null}
            <div>
              <h3 style={{ marginBottom: 6 }}>Computed over all {res.matched} matching accounts</h3>
              <table><tbody>{["primary_driver", "return_signal", "alternative_used"].map((f) => <tr key={f}><td className="muted" style={{ width: 150 }}>{label(f)}</td><td style={{ fontSize: 13 }}>{top(res.computed_counts?.[f]).map(([k, n]) => `${label(k)} ${n}`).join(" · ") || "—"}</td></tr>)}</tbody></table>
            </div>
            {res.mode === "live_ai" ? <p className="muted num" style={{ fontSize: 12.5 }}>{res.model} · {res.latency_ms} ms · ${res.usd?.toFixed(5)}{res.attempts && res.attempts.length > 1 ? ` · failover: ${res.attempts.map((a) => `${a.provider} ${a.ok ? "ok" : "failed"}`).join(" → ")}` : ""}</p> : null}
          </section>
          <section className="panel stack" style={{ gap: 10 }}>
            <h3>Evidence retrieved (top {res.evidence?.length ?? 0})</h3>
            {(res.evidence ?? []).map((e) => (
              <div key={e.id} id={`ev-${e.id}`} className="quote">&ldquo;{e.quote}&rdquo;<span className="src">{SOURCE_LABEL[e.source] ?? e.source}{e.rating != null ? ` · ${e.rating}★` : ""}{e.date ? ` · ${e.date}` : ""} · {label(String(e.labels.reason))} · <span className="mono">{e.id}</span> {e.url ? <a href={e.url} target="_blank" rel="noreferrer noopener">source ↗</a> : null}</span></div>
            ))}
          </section>
        </div>
      ) : null}
    </div>
  );
}
