"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { Area, AreaDetail, Opportunity } from "@/lib/data";
import Quotes from "@/components/Quotes";
import { exploreIds, label } from "@/lib/labels";

type Props = { opps: Opportunity[]; areas: Area[]; proximity: Record<string, number>; nodes: Record<string, { name: string; detail: string }>; details: Record<string, AreaDetail> };
const topN = (c: Record<string, number>, n = 4) => Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n);

export default function OpportunityLab({ opps, areas, proximity, nodes, details }: Props) {
  const [open, setOpen] = useState<string | null>(opps[0]?.id ?? null);
  const [prox, setProx] = useState<Record<string, number>>(proximity);
  const [ctrl, setCtrl] = useState<Record<string, number>>(Object.fromEntries(areas.map((a) => [a.id, a.controllability])));
  const [reweight, setReweight] = useState(true);

  const scored = useMemo(() => {
    const raw = opps.map((o) => ({ ...o, raw: ((reweight ? o.reweighted_share : o.raw_share) / 100) * o.severity * (prox[o.node] ?? 0) * (ctrl[o.id] ?? 0) * o.evidence_confidence }));
    const max = Math.max(1e-9, ...raw.map((r) => r.raw));
    return raw.map((r) => ({ ...r, live: Math.round((1000 * r.raw) / max) / 10 })).sort((a, b) => b.live - a.live);
  }, [opps, prox, ctrl, reweight]);
  const changed = scored[0]?.id !== opps[0]?.id;

  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-head">
          <h2>Metric tree: where a customer-side change can act</h2>
          <span className="muted" style={{ fontSize: 13 }}>90-day repeat = anchor resolved → next need recognised → UC chosen → booking completes</span>
        </div>
        <div className="grid-2" style={{ gridTemplateColumns: "repeat(4, minmax(0,1fr))" }}>
          {Object.entries(nodes).map(([id, n]) => (
            <div key={id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, background: "var(--surface-2)" }}>
              <div className="row" style={{ justifyContent: "space-between" }}><span className="mono muted" style={{ fontSize: 12 }}>{id}</span><span className="pill">closeness {prox[id]?.toFixed(2)}</span></div>
              <h3 style={{ margin: "6px 0" }}>{n.name}</h3>
              <p className="ink2" style={{ fontSize: 13 }}>{n.detail}</p>
              <div style={{ marginTop: 8, display: "grid", gap: 4 }}>
                {scored.filter((o) => o.node === id).map((o) => <span key={o.id} style={{ fontSize: 12.5 }}><span className="mono">{o.id}</span> {o.name} <span className="num muted">· {o.live}</span></span>)}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Opportunity scores {changed ? <span className="pill warn" style={{ marginLeft: 8 }}>top area changed with your weights</span> : null}</h2>
          <label className="row" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={reweight} onChange={(e) => setReweight(e.target.checked)} /> Reweight store reviews to the real rating mix</label>
        </div>
        <div style={{ overflowX: "auto" }}><table style={{ minWidth: 860 }}>
          <thead><tr><th>#</th><th style={{ minWidth: 240 }}>Opportunity area</th><th className="num">Accounts</th><th className="num">Raw share</th><th className="num">Reweighted</th><th className="num">Severity</th><th className="num">&ldquo;Nothing went wrong&rdquo;</th><th className="num">Control</th><th className="num">Confidence</th><th className="num">Score</th></tr></thead>
          <tbody>
            {scored.map((o, i) => (
              <tr key={o.id} onClick={() => setOpen(o.id)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(o.id); }} tabIndex={0} style={{ cursor: "pointer", background: open === o.id ? "var(--accent-wash)" : undefined }} aria-selected={open === o.id}>
                <td className="mono muted">{i + 1}</td>
                <td><span className="mono muted" style={{ fontSize: 12 }}>{o.id}</span> {o.name}</td>
                <td className="num">{o.n}</td><td className="num">{o.raw_share}%</td><td className="num">{o.reweighted_share}%</td><td className="num">{o.severity}</td>
                <td className="num">{o.nothing_went_wrong_share}%</td><td className="num">{(ctrl[o.id] ?? 0).toFixed(2)}</td><td className="num">{o.evidence_confidence}</td>
                <td className="num" style={{ fontWeight: 600 }}><span style={{ display: "inline-block", width: 60, height: 8, marginRight: 8, verticalAlign: "middle", background: "var(--grid)", borderRadius: 4 }}><span style={{ display: "block", height: 8, width: `${o.live}%`, background: "var(--accent)", borderRadius: 4 }} /></span>{o.live}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="panel-note">Click a row to open the evidence behind it. Severity = share of accounts whose labels say the issue blocks (1.0) or weakens (0.5) the next booking. Confidence = mean model confidence, halved for any label whose quote failed the verbatim check. Scores are relative to the top area (100).</p>
      </section>

      {open && details[open] ? (() => {
        const d = details[open]; const a = areas.find((x) => x.id === open);
        return (
          <section className="panel" aria-live="polite">
            <div className="panel-head"><h2><span className="mono muted" style={{ fontSize: 14 }}>{open}</span> {a?.name}: the evidence behind the score</h2><span className="muted" style={{ fontSize: 13 }}>{d.n} accounts · {d.nothing_went_wrong} where nothing went wrong</span></div>
            <div className="grid-2">
              <div className="stack" style={{ gap: 14 }}>
                <div><h3 style={{ marginBottom: 6 }}>Recurring unmet needs (grouped from AI-extracted statements)</h3>
                  {d.unmet_needs.length ? <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>{d.unmet_needs.map((c) => <li key={c.label}>{c.label} <span className="num muted">· {c.n} account{c.n === 1 ? "" : "s"}, {c.sources.length} source{c.sources.length === 1 ? "" : "s"}</span></li>)}</ul> : <p className="muted">None yet.</p>}
                </div>
                <table><tbody>
                  <tr><td className="muted" style={{ width: 130 }}>Journey stage</td><td style={{ fontSize: 13 }}>{topN(d.by_stage).map(([k, n]) => `${label(k)} ${n}`).join(" · ") || "—"}</td></tr>
                  <tr><td className="muted">Category</td><td style={{ fontSize: 13 }}>{topN(d.by_category).map(([k, n]) => `${label(k)} ${n}`).join(" · ") || "—"}</td></tr>
                  <tr><td className="muted">Return signal</td><td style={{ fontSize: 13 }}>{topN(d.by_return_signal).map(([k, n]) => `${label(k)} ${n}`).join(" · ") || "—"}</td></tr>
                  <tr><td className="muted">Sources</td><td style={{ fontSize: 13 }}>{topN(d.by_source).map(([k, n]) => `${k.replace(/_/g, " ")} ${n}`).join(" · ") || "—"}</td></tr>
                </tbody></table>
                <p className="muted" style={{ fontSize: 12.5 }}>{a?.why_ctrl}</p>
              </div>
              <div>
                <h3 style={{ marginBottom: 6 }}>Supporting evidence, in their words</h3>
                <Quotes items={d.quotes} />
                <p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>Read every account by reason:{" "}
                  {(a?.drivers ?? []).filter((k) => (d.by_driver?.[k] ?? 0) > 0).map((k, i) => <span key={k}>{i ? " · " : ""}<Link href={`/explore?primary_driver=${k}`}>{label(k)} ({d.by_driver?.[k]})</Link></span>)}
                  {(a?.drivers ?? []).every((k) => !(d.by_driver?.[k])) ? "none coded yet" : null}
                </p>
              </div>
            </div>
            <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
              <div className="panel-head" style={{ marginBottom: 6 }}>
                <h3>Evidence that cuts the other way: {d.contra?.n ?? 0} account{d.contra?.n === 1 ? "" : "s"}</h3>
                {d.contra?.n ? <Link href={exploreIds(d.contra.ids)}>Open {d.contra.n === 1 ? "it" : `all ${d.contra.n}`} in the explorer →</Link> : null}
              </div>
              <p className="ink2" style={{ fontSize: 13, marginBottom: 8 }}>Accounts in this area where the person says they came back or will, or the AI coded the account as supporting a next booking: the reason was there, yet it did not stop them. {d.contra?.n ? `Return signals: ${topN(d.contra.by_return_signal, 6).map(([k, n]) => `${label(k)} ${n}`).join(" · ")}.` : "None found in this area."}</p>
              {d.contra?.quotes.length ? <Quotes items={d.contra.quotes} /> : null}
            </div>
          </section>
        );
      })() : null}

      <div className="grid-2">
        <section className="panel">
          <h2 style={{ marginBottom: 12 }}>How directly each node drives the 90-day return</h2>
          {Object.keys(nodes).map((id) => (
            <div className="slider" key={id}>
              <span>{id} · {nodes[id].name}</span>
              <input type="range" min={0.05} max={1} step={0.05} value={prox[id]} onChange={(e) => setProx({ ...prox, [id]: Number(e.target.value) })} aria-label={`Closeness for ${nodes[id].name}`} />
              <span className="num">{prox[id].toFixed(2)}</span>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2 style={{ marginBottom: 12 }}>How far a customer-side change can move it</h2>
          {areas.map((a) => (
            <div className="slider" key={a.id} title={a.why_ctrl}>
              <span><span className="mono muted">{a.id}</span> {a.name}</span>
              <input type="range" min={0.05} max={1} step={0.05} value={ctrl[a.id]} onChange={(e) => setCtrl({ ...ctrl, [a.id]: Number(e.target.value) })} aria-label={`Controllability for ${a.name}`} />
              <span className="num">{ctrl[a.id].toFixed(2)}</span>
            </div>
          ))}
          <button className="btn" style={{ marginTop: 10 }} onClick={() => { setProx(proximity); setCtrl(Object.fromEntries(areas.map((a) => [a.id, a.controllability]))); setReweight(true); }}>Reset to published weights</button>
        </section>
      </div>
    </div>
  );
}
