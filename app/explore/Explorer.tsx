"use client";
import { useEffect, useMemo, useState } from "react";
import RecordCard, { type Rec } from "@/components/RecordCard";
import { SOURCE_LABEL, label } from "@/lib/labels";
import { download, toCSV } from "@/lib/csv";
import { SkeletonRows } from "@/components/Motion";

const FILTERS = ["source", "category", "journey_stage", "return_signal", "primary_driver", "alternative_used"] as const;

export default function Explorer() {
  const [recs, setRecs] = useState<Rec[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [f, setF] = useState<Record<string, string>>({});
  const [onlyRelevant, setOnlyRelevant] = useState(true);
  const [nww, setNww] = useState(false);
  const [showN, setShowN] = useState(30);
  // ?ids=a,b,c shows exactly those records (links from quotes, the opportunity drill-down and the walkthrough)
  const [ids, setIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    try { const p = new URLSearchParams(window.location.search); const init: Record<string, string> = {}; for (const k of FILTERS) { const v = p.get(k); if (v) init[k] = v; } if (p.get("nww") === "1") setNww(true); const qs = p.get("q"); if (qs) setQ(qs); if (p.get("all") === "1") setOnlyRelevant(false); const idp = p.get("ids"); if (idp) { setIds(new Set(idp.split(",").map((x) => x.trim()).filter(Boolean))); setOnlyRelevant(false); } setF(init); } catch {}
    fetch("/data/records.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))).then(setRecs).catch((e) => setErr(String(e.message || e)));
  }, []);

  // header search while this page is already open
  useEffect(() => {
    const h = (e: Event) => { setQ(String((e as CustomEvent).detail ?? "")); setShowN(30); };
    window.addEventListener("uc-search", h);
    return () => window.removeEventListener("uc-search", h);
  }, []);

  const get = (r: Rec, k: string) => (k === "source" ? r.source : String(r.ai[k]));
  const options = useMemo(() => {
    const o: Record<string, [string, number][]> = {};
    for (const k of FILTERS) { const c: Record<string, number> = {}; for (const r of recs ?? []) { const v = get(r, k); c[v] = (c[v] || 0) + 1; } o[k] = Object.entries(c).sort((a, b) => b[1] - a[1]); }
    return o;
  }, [recs]);
  const shown = useMemo(() => (recs ?? []).filter((r) => (!ids || ids.has(r.id)) && (!onlyRelevant || r.ai.relevant) && (!nww || r.ai.nothing_went_wrong) && FILTERS.every((k) => !f[k] || get(r, k) === f[k]) && (!q || r.text.toLowerCase().includes(q.toLowerCase()))), [recs, f, q, onlyRelevant, nww, ids]);

  if (err) return <div className="banner">Could not load the evidence file ({err}). Reload the page; if it persists the deployment is missing <code>/data/records.json</code>.</div>;
  if (!recs) return <SkeletonRows rows={3} />;

  return (
    <div className="stack t-reveal">
      <div className="filters" role="search">
        <input type="search" placeholder="Search the text…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search record text" style={{ minWidth: 200 }} />
        {FILTERS.map((k) => (
          <select key={k} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-label={label(k)}>
            <option value="">{k === "source" ? "All sources" : `Any ${label(k).toLowerCase()}`}</option>
            {options[k].map(([v, n]) => <option key={v} value={v}>{(k === "source" ? SOURCE_LABEL[v] ?? v : label(v))} ({n})</option>)}
          </select>
        ))}
        <label className="row" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={onlyRelevant} onChange={(e) => setOnlyRelevant(e.target.checked)} /> Relevant only</label>
        <label className="row" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={nww} onChange={(e) => setNww(e.target.checked)} /> Nothing went wrong</label>
        {ids ? <span className="pill accent" title="Opened from a link that lists specific accounts">{ids.size} selected account{ids.size === 1 ? "" : "s"}</span> : null}
        {(Object.values(f).some(Boolean) || q || nww || ids) ? <button className="btn" onClick={() => { setF({}); setQ(""); setNww(false); setIds(null); }}>Clear</button> : null}
        <button className="btn" onClick={() => download("uc-evidence-log.csv", toCSV(shown.map((r) => ({ id: r.id, source: r.source, date: r.date, rating: r.rating, url: r.url, text: r.text, review_status: r.review, model: r.model, prompt_version: r.prompt_version, ...r.ai })), ["id","source","date","rating","url","review_status","model","prompt_version","relevant","category","journey_stage","usage_history","return_signal","primary_driver","nothing_went_wrong","alternative_used","alternative_relation","need_trigger","post_service_expectation","household_cue","city","discovery_channel","emotional_intensity","metric_impact","user_goal","pain_point","unmet_need","evidence_quote","grounded","confidence","text"]))}>Export evidence log (CSV)</button>
        <span className="muted num" style={{ marginLeft: "auto", fontSize: 13 }}>{shown.length} of {recs.length}</span>
      </div>
      {shown.length === 0 ? (
        <div className="panel"><h3>No accounts match these filters.</h3><p className="ink2" style={{ marginTop: 6 }}>Try clearing a filter, or untick &ldquo;Relevant only&rdquo; to include records the AI judged off-topic. Those are kept so you can check its relevance calls.</p></div>
      ) : shown.slice(0, showN).map((r) => <RecordCard key={r.id} r={r} />)}
      {shown.length > showN ? <button className="btn" onClick={() => setShowN(showN + 30)}>Show 30 more</button> : null}
    </div>
  );
}
