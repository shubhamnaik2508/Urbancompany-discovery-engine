import { label } from "@/lib/labels";
import type { CompareRow, Counts } from "@/lib/data";

export function BarList({ data, total, color = "var(--s1)", max, labelFn = label, unit = "records", limit, showShare = true }: { data: [string, number][]; total?: number; color?: string; max?: number; labelFn?: (k: string) => string; unit?: string; limit?: number; showShare?: boolean }) {
  const rows = limit ? data.slice(0, limit) : data;
  const m = max ?? Math.max(1, ...rows.map((r) => r[1]));
  const t = total ?? rows.reduce((a, r) => a + r[1], 0);
  if (!rows.length) return <p className="muted">No records in this view yet.</p>;
  return (
    <div className="bars" role="table" aria-label="Bar chart">
      {rows.map(([k, v]) => {
        const share = t ? Math.round((1000 * v) / t) / 10 : 0;
        return (
          <div className="bar-row" role="row" key={k} tabIndex={0} data-tip={showShare ? `${labelFn(k)}\n${v} ${unit} · ${share}% of ${t}` : `${labelFn(k)}\n${unit}: ${v}`}>
            <span className="bar-label" role="cell">{labelFn(k)}</span>
            <span className="bar-track" role="cell" aria-hidden><span className="bar-fill" style={{ display: "block", width: `${(100 * v) / m}%`, background: color }} /></span>
            <span className="bar-val" role="cell">{v}{showShare ? <span className="muted"> · {share}%</span> : null}</span>
          </div>
        );
      })}
    </div>
  );
}

export function SplitBars({ rows, limit = 8, aName = "Say they came back or will", bName = "Say they won't return or switched" }: { rows: CompareRow[]; limit?: number; aName?: string; bName?: string }) {
  const r = rows.filter((x) => x.value !== "none" && x.value !== "none_stated" && x.value !== "none_mentioned" && x.value !== "unknown").slice(0, limit);
  const m = Math.max(1, ...r.flatMap((x) => [x.returners_pct, x.non_returners_pct]));
  return (
    <div>
      <div className="legend" style={{ marginBottom: 8 }}>
        <span><i style={{ background: "var(--s1)" }} />{aName} (% of group)</span>
        <span><i style={{ background: "var(--s2)" }} />{bName} (% of group)</span>
      </div>
      {r.length === 0 ? <p className="muted">Not enough accounts on either side in this view yet.</p> : r.map((x) => (
        <div className="split" key={x.value} tabIndex={0} data-tip={`${label(x.value)}\n${aName}: ${x.returners} (${x.returners_pct}%)\n${bName}: ${x.non_returners} (${x.non_returners_pct}%)`}>
          <span>{label(x.value)}</span>
          <span className="half"><span className="f" style={{ width: `${(100 * x.returners_pct) / m}%`, background: "var(--s1)" }} /><span className="num muted" style={{ fontSize: 12 }}>{x.returners_pct}%</span></span>
          <span className="half"><span className="f" style={{ width: `${(100 * x.non_returners_pct) / m}%`, background: "var(--s2)" }} /><span className="num muted" style={{ fontSize: 12 }}>{x.non_returners_pct}%</span></span>
        </div>
      ))}
    </div>
  );
}

const SEQ = ["var(--surface-2)", "var(--seq-100)", "var(--seq-200)", "var(--seq-300)", "var(--seq-400)", "var(--seq-500)", "var(--seq-600)", "var(--seq-700)"];
export function Heatmap({ rows, cols, data, rowLabel = label, colLabel = label }: { rows: string[]; cols: string[]; data: Record<string, Counts>; rowLabel?: (k: string) => string; colLabel?: (k: string) => string }) {
  const max = Math.max(1, ...rows.flatMap((r) => cols.map((c) => data[r]?.[c] ?? 0)));
  return (
    <div style={{ overflowX: "auto" }}>
      <div className="heat" style={{ gridTemplateColumns: `minmax(150px, 180px) repeat(${cols.length}, minmax(58px, 1fr))` }}>
        <span />
        {cols.map((c) => <span className="hdr" key={c}>{colLabel(c)}</span>)}
        {rows.map((r) => (
          <div key={r} style={{ display: "contents" }}>
            <span className="rowh">{rowLabel(r)}</span>
            {cols.map((c) => {
              const v = data[r]?.[c] ?? 0;
              const step = v === 0 ? 0 : Math.min(7, 1 + Math.floor((6 * v) / max));
              return (
                <span key={c} className="cell" tabIndex={0} data-tip={`${rowLabel(r)} × ${colLabel(c)}\n${v} records`} style={{ background: SEQ[step], color: step >= 5 ? "#fff" : "var(--ink)" }}>
                  {v || ""}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// Signature: the 90-day ruler. The anchor booking is day 0; the metric window runs to day 90.
// Journey stages sit in the time segment where they happen; segment widths follow time, with a floor so nothing collides.
const SEGMENTS: { id: string; title: string; span: string; flex: number; stages: string[] }[] = [
  { id: "before", title: "Before the anchor", span: "need → booking", flex: 1.2, stages: ["need_trigger", "search_and_choice", "booking_and_scheduling", "pre_visit"] },
  { id: "day0", title: "Day 0: the job", span: "anchor booking", flex: 1.2, stages: ["inspection_and_quote", "service_delivery", "payment_and_closure"] },
  { id: "after", title: "Days 1–30", span: "after the job", flex: 1.4, stages: ["post_service_aftercare"] },
  { id: "next", title: "Days 30–90", span: "the next need", flex: 2, stages: ["next_need"] },
  { id: "beyond", title: "Across bookings", span: "the relationship", flex: 1, stages: ["general_relationship"] },
];
export function Ruler({ counts, highlight }: { counts: Counts; highlight?: string }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const max = Math.max(1, ...Object.values(counts));
  return (
    <div className="ruler2" aria-label="Where evidence sits on the 90 days after the anchor booking">
      <div className="ruler2-segs">
        {SEGMENTS.map((seg) => {
          const segN = seg.stages.reduce((a, k) => a + (counts[k] ?? 0), 0);
          const hot = seg.stages.includes(highlight ?? "");
          return (
            <div key={seg.id} className={`ruler2-seg${hot ? " hot" : ""}`} style={{ flex: seg.flex }}>
              <div className="ruler2-head"><strong>{seg.title}</strong><span className="muted">{seg.span}</span></div>
              <div className="ruler2-n num">{segN}<span className="muted"> · {Math.round((100 * segN) / total)}%</span></div>
              {seg.stages.map((k) => {
                const v = counts[k] ?? 0;
                return (
                  <div key={k} className="ruler2-stage" tabIndex={0} data-tip={`${label(k)}: ${v} accounts (${Math.round((100 * v) / total)}%)`}>
                    <span className="ruler2-row"><span className="ruler2-name">{label(k)}</span><span className="num muted">{v}</span></span>
                    <span className="ruler2-bar"><span style={{ width: `${(100 * v) / max}%`, background: hot ? "var(--accent)" : "var(--s1)" }} /></span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="ruler2-axis">
        {SEGMENTS.map((seg, i) => (
          <div key={seg.id} style={{ flex: seg.flex }} className="ruler2-axseg">
            <span className="ruler2-tick" />
            <span className="ruler2-lab mono">{["", "day 0", "day 1", "day 30", "day 90"][i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Figures({ items }: { items: { v: string | number; l: string }[] }) {
  return (
    <div className="figures">
      {items.map((it) => (
        <div className="figure" key={it.l}>
          <div className="v">{it.v}</div>
          <div className="l">{it.l}</div>
        </div>
      ))}
    </div>
  );
}
