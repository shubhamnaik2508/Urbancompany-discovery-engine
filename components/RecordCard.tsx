import { QUOTE_CAVEAT, SOURCE_LABEL, label } from "@/lib/labels";

export type Rec = {
  id: string; source: string; url: string | null; provenance?: string; date: string | null; rating: number | null; text: string; excerpt_only?: boolean; city_meta?: string | null;
  lexicon_tags?: string[]; control_sample?: boolean; set: string; review: string; model?: string; prompt_version?: string; warnings?: string[];
  text_type?: string; text_withheld?: boolean; record_id?: string | null; external_labels?: Record<string, string | boolean> | null;
  ai: Record<string, string | number | boolean>;
};

function highlight(text: string, quote: string) {
  const q = String(quote || "").trim();
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return (<>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>);
}

const SHOW = ["category", "journey_stage", "return_signal", "primary_driver", "alternative_used", "alternative_relation", "need_trigger", "post_service_expectation", "usage_history", "metric_impact"];

export default function RecordCard({ r, compact = false }: { r: Rec; compact?: boolean }) {
  const a = r.ai;
  return (
    <article className="rec">
      <div className="rec-meta">
        <span className="pill">{SOURCE_LABEL[r.source] ?? r.source}</span>
        {r.rating != null ? <span className="num">{r.rating}★</span> : null}
        <span className="num">{r.date ?? "undated"}</span>
        <span className="mono">{r.id}</span>
        {a.relevant ? <span className="pill accent">relevant</span> : <span className="pill">not relevant</span>}
        {a.nothing_went_wrong ? <span className="pill accent">nothing went wrong</span> : null}
        {a.grounded ? <span className="pill good" title={`The evidence quote appears verbatim in the text. ${QUOTE_CAVEAT}`}>✓ quote found in text</span> : <span className="pill warn">quote not verbatim</span>}
        {r.control_sample ? <span className="pill" title="Random sample of records the keyword filter did NOT match">control sample</span> : null}
        {r.text_type === "analyst_paraphrase" ? <span className="pill warn" title="An analyst's summary of a Reddit post, not the customer's own words. Weighted 0.6 as evidence.">analyst paraphrase{r.record_id ? ` · ${r.record_id}` : ""}</span> : null}
        <span className="pill" title="Human review status">{r.review === "human_labelled" ? "human-labelled" : r.review === "reviewed_in_dev" ? "reviewed (dev set)" : "AI only"}</span>
        {r.url ? <a href={r.url} target="_blank" rel="noreferrer noopener">source ↗</a> : <span title={r.provenance}>provenance: {r.provenance}</span>}
      </div>
      <p className="rec-text">{r.text_withheld ? <span className="muted">{r.text}</span> : highlight(r.text, String(a.evidence_quote))}</p>
      {r.external_labels ? <p className="muted" style={{ fontSize: 12.5 }}>Labels from the external file (preliminary, not validated, not used for scoring): {Object.entries(r.external_labels).filter(([k]) => k !== "validated").map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(" · ")}</p> : null}
      {!compact ? (
        <>
          <div className="kv">
            {SHOW.map((k) => (<div key={k}><span>{label(k)}</span><span>{label(String(a[k]))}</span></div>))}
            <div><span>Intensity</span><span className="num">{String(a.emotional_intensity)}/5</span></div>
            <div><span>AI confidence</span><span className="num">{Number(a.confidence).toFixed(2)}</span></div>
          </div>
          <div className="kv" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
            <div><span>User goal</span><span>{String(a.user_goal)}</span></div>
            <div><span>Pain point</span><span>{String(a.pain_point)}</span></div>
            <div><span>Unmet need</span><span>{String(a.unmet_need)}</span></div>
          </div>
        </>
      ) : null}
    </article>
  );
}
