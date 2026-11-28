"use client";
import { useEffect, useMemo, useState } from "react";
import { SOURCE_LABEL, label } from "@/lib/labels";
import { download, toCSV } from "@/lib/csv";
import { SkeletonRows } from "@/components/Motion";

type Row = { id: string; source: string; url: string | null; date: string | null; rating: number | null; text: string; text_type?: string; stage: string; why: string; driver: string | null; category: string | null };
const IN = ["ai_relevant_in_scope", "ai_relevant_instahelp_excluded", "ai_not_relevant", "candidate_awaiting_ai", "not_matched_by_prefilter"];
const OUT = ["dropped_exact_duplicate", "dropped_near_duplicate", "dropped_too_short", "dropped_outside_window", "dropped_empty"];
const PAGE = 100;

export default function Sheet() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<"kept" | "noise">("kept");
  const [stage, setStage] = useState("");
  const [src, setSrc] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Row | null>(null);

  useEffect(() => { fetch("/data/sheet.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))).then(setRows).catch((e) => setErr(String(e.message || e))); }, []);
  const pool = useMemo(() => (rows ?? []).filter((r) => (view === "kept" ? IN : OUT).includes(r.stage)), [rows, view]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const r of pool) c[r.stage] = (c[r.stage] || 0) + 1; return c; }, [pool]);
  const srcCounts = useMemo(() => { const c: Record<string, number> = {}; for (const r of pool) c[r.source] = (c[r.source] || 0) + 1; return c; }, [pool]);
  const shown = useMemo(() => pool.filter((r) => (!stage || r.stage === stage) && (!src || r.source === src) && (!q || r.text.toLowerCase().includes(q.toLowerCase()))), [pool, stage, src, q]);
  useEffect(() => setPage(0), [view, stage, src, q]);

  if (err) return <div className="banner">Could not load the data sheet ({err}).</div>;
  if (!rows) return <SkeletonRows rows={4} height={64} />;
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));

  return (
    <div className="stack t-reveal">
      <div className="filters">
        <div className="seg" role="tablist" aria-label="Rows">
          <button role="tab" aria-selected={view === "kept"} className={view === "kept" ? "on" : ""} onClick={() => { setView("kept"); setStage(""); }}>Kept for analysis <span className="num">{rows.filter((r) => IN.includes(r.stage)).length.toLocaleString()}</span></button>
          <button role="tab" aria-selected={view === "noise"} className={view === "noise" ? "on" : ""} onClick={() => { setView("noise"); setStage(""); }}>Filtered out <span className="num">{rows.filter((r) => OUT.includes(r.stage)).length.toLocaleString()}</span></button>
        </div>
        <input type="search" placeholder="Search text…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search rows" />
        <button className="btn" onClick={() => download(`uc-discovery-sheet-${view}.csv`, toCSV(shown as unknown as Record<string, unknown>[], ["id", "source", "date", "rating", "stage", "why", "category", "driver", "url", "text"]))}>Export {shown.length.toLocaleString()} rows (CSV)</button>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button className={`chip ${!stage ? "on" : ""}`} onClick={() => setStage("")}>All stages</button>
        {(view === "kept" ? IN : OUT).filter((s) => counts[s]).map((s) => <button key={s} className={`chip ${stage === s ? "on" : ""}`} onClick={() => setStage(stage === s ? "" : s)}>{label(s)} <span className="num">{counts[s].toLocaleString()}</span></button>)}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button className={`chip ${!src ? "on" : ""}`} onClick={() => setSrc("")}>All sources</button>
        {Object.entries(srcCounts).sort((a, b) => b[1] - a[1]).map(([s, n]) => <button key={s} className={`chip ${src === s ? "on" : ""}`} onClick={() => setSrc(src === s ? "" : s)}>{SOURCE_LABEL[s] ?? s} <span className="num">{n.toLocaleString()}</span></button>)}
      </div>
      <div className="sheet-wrap">
        <div className="panel" style={{ padding: 0, overflow: "auto" }}>
          <table className="sheet">
            <thead><tr><th>#</th><th>Source</th><th>Date</th><th className="num">★</th><th style={{ minWidth: 320 }}>Text</th><th>Pipeline stage</th><th>Why</th><th>AI reason</th></tr></thead>
            <tbody>
              {shown.slice(page * PAGE, (page + 1) * PAGE).map((r, i) => (
                <tr key={r.id} onClick={() => setSel(r)} className={sel?.id === r.id ? "sel" : ""} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setSel(r); }}>
                  <td className="num muted">{page * PAGE + i + 1}</td>
                  <td>{SOURCE_LABEL[r.source] ?? r.source}</td>
                  <td className="num" style={{ whiteSpace: "nowrap" }}>{r.date ?? "—"}</td>
                  <td className="num">{r.rating ?? "—"}</td>
                  <td>{r.text_type === "analyst_paraphrase" ? <span className="pill warn" style={{ marginBottom: 4 }}>paraphrase</span> : null}<span className="clamp">{r.text}</span></td>
                  <td style={{ whiteSpace: "nowrap" }}>{label(r.stage)}</td>
                  <td className="ink2" style={{ fontSize: 12.5 }}>{r.why}</td>
                  <td>{r.driver ? label(r.driver) : <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 ? <p className="muted" style={{ padding: 16 }}>No rows match. Clear the stage, source or search filter.</p> : null}
        </div>
        {sel ? (
          <aside className="panel inspector" aria-label="Row inspector">
            <div className="panel-head"><h3 className="mono">{sel.id}</h3><button className="btn" onClick={() => setSel(null)} aria-label="Close inspector">Close</button></div>
            <div className="rec-meta" style={{ marginBottom: 10 }}><span className="pill">{SOURCE_LABEL[sel.source] ?? sel.source}</span><span className="num">{sel.date ?? "undated"}</span>{sel.rating != null ? <span className="num">{sel.rating}★</span> : null}{sel.url ? <a href={sel.url} target="_blank" rel="noreferrer noopener">source ↗</a> : null}</div>
            <p className="rec-text">{sel.text}</p>
            <table style={{ marginTop: 12 }}><tbody>
              <tr><td className="muted">Pipeline stage</td><td>{label(sel.stage)}</td></tr>
              <tr><td className="muted">Why</td><td>{sel.why}</td></tr>
              {sel.category ? <tr><td className="muted">AI category</td><td>{label(sel.category)}</td></tr> : null}
              {sel.driver ? <tr><td className="muted">AI main reason</td><td>{label(sel.driver)}</td></tr> : null}
            </tbody></table>
            {sel.stage.startsWith("ai_") ? <a className="btn" style={{ display: "inline-block", marginTop: 12, textDecoration: "none" }} href={`/explore?all=1`}>See full AI labels in the explorer →</a> : null}
          </aside>
        ) : null}
      </div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="muted num" style={{ fontSize: 13 }}>{shown.length.toLocaleString()} rows · page {page + 1} of {pages}</span>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</button>
          <button className="btn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next →</button>
        </div>
      </div>
    </div>
  );
}
