import type { ReturnSampleCheck as Check } from "@/lib/data";
import { insights, meta } from "@/lib/data";
import { label } from "@/lib/labels";

// The 60-record return-signal check (10 Dec 2026): records the 9 Dec rule was not written from, and the
// partial fix it led to (codebook cb-1.4, intends_to_return only), whose result on these records is in-sample.
export default function ReturnSampleCheck({ c }: { c: Check }) {
  const p = c.current.precision_by_ai_value;
  const old = c.before.precision_by_ai_value;
  const order = ["has_returned", "intends_to_return", "will_not_return", "has_switched", "uncertain", "not_stated"];
  const cb = c.current.group_precision.came_back;
  const fx = c.fix;
  const af = c.after_fix;
  const afCb = af?.group_precision.came_back;
  const mv = (k: string) => fx?.moves[k] ?? 0;
  const rsNow = meta.golden_eval?.per_field.find((f) => f.field === "return_signal");
  const rsCb13 = meta.golden_eval?.return_signal_before_cb14;
  const rows = [
    { name: `Before the 9 Dec re-code (prompt ${c.before.prompt_version})`, b: c.before, tag: "" },
    { name: `After the 9 Dec re-code (prompt ${c.current.prompt_version})`, b: c.current, tag: "independent check" },
    ...(af ? [{ name: "After the 10 Dec fix to “intends to return”", b: af, tag: "in-sample" }] : []),
  ];
  return (
    <section className="panel">
      <div className="panel-head"><h2>Second check: {c.n} new records, return signal only</h2><span className="pill good">{c.n} checked</span></div>
      <p className="ink2">
        Drawn on 9 Dec, after the stricter 9 Dec rule was written, from the {c.pool.toLocaleString("en-IN")} eligible records outside the golden and development sets: {c.per_value} for each value the AI had given before that re-code.
        {c.provenance ? <> {c.provenance}</> : null} None of these records was used to write the 9 Dec rule.
      </p>
      <table style={{ marginTop: 12 }}>
        <thead><tr><th>Engine labels</th><th className="num">Agree</th><th className="num">Agreement</th><th className="num">Cohen&apos;s κ</th><th className="num">Weighted to all {c.pool.toLocaleString("en-IN")} (95% range)</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}><td>{r.name}{r.tag ? <span className="muted"> · {r.tag}</span> : null}</td><td className="num">{r.b.agree}/{r.b.n}</td><td className="num">{r.b.agreement_pct}%</td><td className="num">{r.b.kappa}</td><td className="num">{r.b.weighted_pct}% ({r.b.weighted_ci95[0]}–{r.b.weighted_ci95[1]}%)</td></tr>
          ))}
        </tbody>
      </table>
      <p className="panel-note">The sample has {c.per_value} records per old label, so rare labels are over-represented and the raw agreement is not a rate for the whole data; the weighted column corrects for that. {c.n} records is small: read the ranges, not the decimals.</p>
      <p className="ink2" style={{ marginTop: 12 }}>
        <strong>What it showed.</strong> The 9 Dec re-code fixed what it was aimed at: of the {old.will_not_return?.n ?? 0} records the old coding called &ldquo;won&apos;t return&rdquo;, the reviewer agreed with {old.will_not_return?.human_agreed ?? 0}. The weak spot was &ldquo;intends to return&rdquo;: the reviewer agreed with {p.intends_to_return?.human_agreed ?? 0} of {p.intends_to_return?.n ?? 0}, mostly praise or a recommendation to others read as the writer&apos;s own plan to book again. And {(p.has_returned?.n ?? 0) - (p.has_returned?.human_agreed ?? 0)} of {p.has_returned?.n ?? 0} &ldquo;has returned&rdquo; labels showed no completed, separate later booking. So the &ldquo;came back&rdquo; group was loose: the reviewer agreed with {cb.reviewer_agreed} of the {cb.ai_n} records the engine put in it.
      </p>
      {fx && af && afCb ? (
        <p className="ink2" style={{ marginTop: 12 }}>
          <strong>What changed on 10 Dec.</strong> With the Fellow&apos;s approval, the {fx.recoded_in_scope} in-scope &ldquo;came back&rdquo; labels were re-coded with a stricter rule (codebook {fx.codebook_version}, prompt {fx.prompt_version}{fx.cost_usd != null ? <>, ${fx.cost_usd.toFixed(2)}</> : null}). Only the &ldquo;intends to return&rdquo; part was kept: of {fx.merged}, {mv("intends_to_return → not_stated")} became &ldquo;not stated&rdquo;, {mv("intends_to_return → has_returned")} &ldquo;has returned&rdquo;, {mv("intends_to_return → uncertain")} &ldquo;uncertain&rdquo; and {mv("intends_to_return → intends_to_return")} stayed. {fx.why_partial} &ldquo;Came back&rdquo; is now {insights.returner_comparison.n_returners} accounts, down from {fx.recoded_in_scope}. On these {c.n} records it now holds for {afCb.reviewer_agreed} of {afCb.ai_n} and still finds {afCb.found} of the reviewer&apos;s {afCb.reviewer_n} returners, but these records shaped the fix, so that is in-sample.
          {rsNow && rsCb13 ? <> On the {meta.golden_eval?.n} golden records, which played no part in it, return-signal agreement went from {rsCb13.agreement_pct}% to {rsNow.agreement_pct}% (κ {rsCb13.kappa} → {rsNow.kappa}).</> : null}
        </p>
      ) : null}
      <table style={{ marginTop: 12 }}>
        <thead><tr><th>When the 9 Dec labels said</th><th className="num">Records in sample</th><th className="num">Reviewer agreed</th></tr></thead>
        <tbody>{order.filter((v) => p[v]).map((v) => <tr key={v}><td>{label(v)}</td><td className="num">{p[v].n}</td><td className="num">{p[v].human_agreed} ({p[v].pct}%)</td></tr>)}</tbody>
      </table>
      <details style={{ marginTop: 12 }}>
        <summary>All {c.disagreements.length} disagreements with the 9 Dec labels, with the reviewer&apos;s note</summary>
        <table style={{ marginTop: 8 }}>
          <thead><tr><th>Record</th><th>9 Dec label</th><th>Reviewer says</th>{af ? <th>Label now</th> : null}<th>Reviewer&apos;s note</th></tr></thead>
          <tbody>{c.disagreements.map((d) => <tr key={d.id}><td className="mono" style={{ fontSize: 12.5 }}>{d.id}</td><td>{label(d.ai)}</td><td>{label(d.reviewer)}</td>{af ? <td>{d.now ? label(d.now) : "—"}</td> : null}<td style={{ fontSize: 13 }}>{d.note}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}
