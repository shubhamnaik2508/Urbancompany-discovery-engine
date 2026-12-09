import { insights, meta } from "@/lib/data";
import { QUOTE_CAVEAT, SOURCE_LABEL, label } from "@/lib/labels";
import GoldenTable from "./GoldenTable";
import ReturnSampleCheck from "./ReturnSampleCheck";
import { Figures } from "@/components/charts";

export default function Validation() {
  const runs = meta.runs;
  const human = meta.human_labels;
  const ge = meta.golden_eval;
  const sy = insights.synthesis.source_yield;
  const tot = sy.reduce((a, r) => ({ raw: a.raw + r.raw, dropped: a.dropped + r.dropped, eligible: a.eligible + r.eligible, candidates: a.candidates + r.candidates, coded: a.coded + r.coded, relevant: a.relevant + r.relevant, in_scope: a.in_scope + r.in_scope }), { raw: 0, dropped: 0, eligible: 0, candidates: 0, coded: 0, relevant: 0, in_scope: 0 });
  return (
    <main className="page">
      <div className="page-head">
        <h1>How far to trust the AI&apos;s labels, and where it was wrong</h1>
        <p className="ink2">Four checks: an automatic check that every evidence quote is really in the source text, a hand-labelled golden set the AI never saw during prompt design, a second sample of 60 records checked on the return signal alone, and a log of AI outputs we rejected or corrected, with the codebook change each one caused. Only the two hand-checked samples measure whether the labels are right.</p>
      </div>
      <div className="stack">
        <Figures items={[
          { v: ge ? ge.overall_field_agreement_pct + "%" : "pending", l: ge?.return_signal_before_recode ? `golden-set field agreement (hand vs AI); ${ge.return_signal_before_recode.overall_field_agreement_pct}% before the 9 Dec re-code, see below` : "golden-set field agreement (hand vs AI)" },
          { v: ge ? ge.all_fields_pass + "/" + ge.n : "0/" + meta.golden_size, l: ge ? "golden records agreeing on all 7 fields" : "golden records hand-labelled" },
          { v: insights.counts.grounded_pct + "%", l: "evidence quotes found word for word in the text (not label accuracy)" },
          { v: (tot.raw ? Math.round((100 * tot.dropped) / tot.raw) : 0) + "%", l: "of " + tot.raw.toLocaleString() + " raw records removed as noise" },
          { v: `${meta.corrections.filter((c) => c.confirmed_by_fellow).length}/${meta.corrections.length}`, l: "proposed AI corrections confirmed by hand" },
        ]} />

        <section className="panel">
          <div className="panel-head"><h2>Sources and volume: what each source contributed</h2></div>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Source</th><th className="num">Raw</th><th className="num">Removed as noise</th><th className="num">Eligible</th><th className="num">Sent to AI</th><th className="num">Coded</th><th className="num">Relevant</th><th className="num">In scope</th><th className="num">Yield (in scope ÷ coded)</th></tr></thead>
              <tbody>
                {sy.map((r) => <tr key={r.source}><td>{SOURCE_LABEL[r.source] ?? r.source}</td><td className="num">{r.raw.toLocaleString()}</td><td className="num" title={Object.entries(r.dropped_by_reason).map(([k, v]) => k.replace(/_/g, " ") + ": " + v).join(" · ")}>{r.dropped.toLocaleString()}</td><td className="num">{r.eligible.toLocaleString()}</td><td className="num">{r.candidates.toLocaleString()}</td><td className="num">{r.coded}</td><td className="num">{r.relevant}</td><td className="num">{r.in_scope}</td><td className="num">{r.yield_pct}%</td></tr>)}
                <tr style={{ fontWeight: 600 }}><td>Total</td><td className="num">{tot.raw.toLocaleString()}</td><td className="num">{tot.dropped.toLocaleString()}</td><td className="num">{tot.eligible.toLocaleString()}</td><td className="num">{tot.candidates.toLocaleString()}</td><td className="num">{tot.coded}</td><td className="num">{tot.relevant}</td><td className="num">{tot.in_scope}</td><td className="num">{tot.coded ? Math.round((100 * tot.in_scope) / tot.coded) : 0}%</td></tr>
              </tbody>
            </table>
          </div>
          <p className="panel-note">Raw = removed + eligible for every source, so the table reconciles. Hover a &ldquo;removed&rdquo; figure for the reasons (duplicates, too short, older than 36 months).</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Automatic check: is the evidence quote really in the text?</h2></div>
          <p className="ink2">Every coded record carries an evidence quote. A deterministic check (case-insensitive, ignoring quote marks and spacing) confirms it appears in the source text. <strong className="num">{insights.counts.grounded_pct}%</strong> of {insights.counts.coded} coded records pass. Failures stay visible in the explorer and get half weight in opportunity confidence.</p>
          <p className="panel-note">{QUOTE_CAVEAT} The prompt also tells the model to copy the most relevant sentence even when nothing supports the labels, so a passing quote can sit next to a wrong label.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Golden set: hand labels vs AI labels</h2><span className={`pill ${human ? "good" : "warn"}`}>{human ? `${human} labelled` : "awaiting hand labels"}</span></div>
          <p className="ink2">{meta.golden_size} records were drawn at random, stratified by source and rating, <strong>before</strong> the full run and kept out of prompt development. They are labelled by hand, blind to the AI&apos;s labels, on seven fields: relevance, category, journey stage, return signal, main reason, nothing-went-wrong and alternative used. {ge ? <>Labelled by hand on {new Date(ge.evaluated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}. Below: agreement per field (percent and Cohen&apos;s κ) and every disagreement.</> : "Agreement per field (percent and Cohen's κ) and every disagreement will appear here."}</p>
          {ge ? <div style={{ marginTop: 12 }}><GoldenTable ev={ge} />{ge.return_signal_before_recode ? <p className="panel-note"><strong>Return signal, before and after the 9 Dec re-code:</strong> {ge.return_signal_before_recode.agreement_pct}% agreement (κ {ge.return_signal_before_recode.kappa}) with prompt {ge.return_signal_before_recode.prompt_version}, now {ge.per_field.find((f) => f.field === "return_signal")?.agreement_pct}% (κ {ge.per_field.find((f) => f.field === "return_signal")?.kappa}); all fields {ge.return_signal_before_recode.overall_field_agreement_pct}% → {ge.overall_field_agreement_pct}%. These 24 records showed the problem the stricter codebook fixes, so the rise is in-sample, not independent evidence.{ge.return_signal_before_cb14 ? <> Part of it is not: {ge.return_signal_before_cb14.agreement_pct}% → {ge.per_field.find((f) => f.field === "return_signal")?.agreement_pct}% came from the 10 Dec fix to &ldquo;intends to return&rdquo;, which these records played no part in.</> : null} The independent check is the {meta.return_sample_check ? meta.return_sample_check.n : 60}-record sample below.</p> : null}</div> : <p className="panel-note">Status: blind labelling workbook prepared; hand labels pending ({human} of {meta.golden_size}). No agreement figure is shown until real hand labels exist. The engine never generates its own &ldquo;ground truth&rdquo;.</p>}
        </section>

        {meta.return_sample_check ? <ReturnSampleCheck c={meta.return_sample_check} /> : null}

        <section className="panel">
          <div className="panel-head"><h2>AI outputs we rejected or corrected</h2></div>
          <table>
            <thead><tr><th>Record</th><th>Field</th><th>AI said</th><th>Proposed correction</th><th>Why it mattered</th><th>Fix</th><th>Checked by hand</th></tr></thead>
            <tbody>
              {meta.corrections.map((c) => (
                <tr key={c.id}>
                  <td className="mono" style={{ fontSize: 12.5 }}>{c.record_id}</td>
                  <td>{label(c.field)}</td>
                  <td>{c.ai_value.split(" ").map(label).join(" ")}</td>
                  <td>{c.fellow_decision === "rejected" ? <s>{c.corrected_value.split(" ").map(label).join(" ")}</s> : c.corrected_value.split(" ").map(label).join(" ")}</td>
                  <td className="ink2" style={{ fontSize: 13 }}>{c.why}</td>
                  <td className="ink2" style={{ fontSize: 13 }}>{c.fix}. <span className="muted">{c.after_fix}.</span></td>
                  <td style={{ fontSize: 13 }}>
                    {c.fellow_decision ? <span className={`pill ${c.fellow_decision === "confirmed" ? "good" : "warn"}`}>{c.fellow_decision === "confirmed" ? "Confirmed" : "Rejected"}{c.decided_at ? `, ${new Date(c.decided_at + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}</span> : <span className="pill warn">Not checked yet</span>}
                    {c.fellow_note ? <div className="ink2" style={{ marginTop: 6 }}>{c.fellow_note}</div> : null}
                    {c.applied ? <div className="muted" style={{ marginTop: 6 }}>{c.applied}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="panel-note">Found by reviewing the 20-record development run against source text (prompt p-1.0 → p-1.1, codebook cb-1.0 → cb-1.1). Each proposed correction was then checked by hand against the record. A rejected one means the AI&apos;s first label was right, and it stays on this list so the mistake in the proposal is visible. The development records are excluded from the golden set.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Every AI run, with cost and latency</h2></div>
          <table>
            <thead><tr><th>Run</th><th>Model</th><th>Prompt / codebook</th><th className="num">Records</th><th className="num">Calls</th><th className="num">Errors</th><th className="num">Tokens in / out</th><th className="num">p50 / p95 latency</th><th className="num">Cost (USD)</th></tr></thead>
            <tbody>{runs.map((r) => (
              <tr key={r.tag}><td>{r.tag}</td><td className="mono" style={{ fontSize: 12.5 }}>{r.model}</td><td className="mono" style={{ fontSize: 12.5 }}>{r.prompt_version} / {r.codebook_version}</td><td className="num">{r.records}</td><td className="num">{r.calls}</td><td className="num">{r.errors}</td><td className="num">{r.input_tokens.toLocaleString()} / {r.output_tokens.toLocaleString()}</td><td className="num">{r.latency_p50_ms ? `${(r.latency_p50_ms / 1000).toFixed(1)}s` : "—"} / {r.latency_p95_ms ? `${(r.latency_p95_ms / 1000).toFixed(1)}s` : "—"}</td><td className="num">${r.usd.toFixed(4)}</td></tr>
            ))}</tbody>
          </table>
          <p className="panel-note">Batches of 10 records per call, temperature 0, JSON output validated against the codebook. Values outside the codebook are replaced and logged as warnings, never silently accepted.</p>
        </section>
      </div>
    </main>
  );
}
