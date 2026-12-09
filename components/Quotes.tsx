import Link from "next/link";
import type { Quote } from "@/lib/data";
import { SOURCE_LABEL, exploreIds, label } from "@/lib/labels";

export default function Quotes({ items, empty = "No verified quotes in this view yet." }: { items: Quote[]; empty?: string }) {
  if (!items?.length) return <p className="muted" style={{ fontSize: 13 }}>{empty}</p>;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {items.map((q) => (
        <blockquote key={q.id} className="quote" style={{ margin: 0 }}>
          {q.withheld ? <span className="muted">{q.quote}</span> : q.paraphrase ? <>{q.quote} <span className="pill" title="Written by an analyst summarising a Reddit post; not the customer's own words">analyst paraphrase</span></> : <>&ldquo;{q.quote}&rdquo;</>}
          <span className="src">
            {SOURCE_LABEL[q.source] ?? q.source}{q.rating != null ? ` · ${q.rating}★` : ""}{q.date ? ` · ${q.date}` : ""} · {label(q.category)} · <Link className="mono" href={exploreIds([q.id])} title="Open this account, with all its labels, in the evidence explorer">{q.id}</Link>{" "}
            {q.url ? <a href={q.url} target="_blank" rel="noreferrer noopener">source ↗</a> : null}
          </span>
        </blockquote>
      ))}
    </div>
  );
}
