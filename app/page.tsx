import Link from "next/link";
import { insights, meta, sortCounts, sum } from "@/lib/data";
import { BarList, Figures, Ruler } from "@/components/charts";
import { SOURCE_LABEL, label } from "@/lib/labels";

export default function Overview() {
  const f = meta.funnel;
  const rawTotal = sum(f.raw_unique_by_source);
  const c = insights.counts;
  const top = insights.opportunities.slice(0, 4);
  const used = meta.sources.filter((s) => s.status === "used").length;
  const preview = meta.dataset_stage === "dev_preview";
  return (
    <main className="page">
      {preview ? (
        <div className="banner" role="status">
          <strong>Preview.</strong>
          <span>Findings below come from a 20-record test run used to check the prompt and codebook. Collection and filtering are complete ({f.prefilter.candidates.toLocaleString()} candidates). The full AI coding run is pending approval, so treat every share on this page as illustrative.</span>
        </div>
      ) : null}
      <div className="page-head">
        <h1>What public feedback says about why customers book again, or don&apos;t</h1>
        <p className="ink2">This engine reads public feedback about Urban Company, codes each account against a fixed codebook with an AI model, checks that each account&apos;s evidence quote appears word for word in the source text, and scores where a customer-side product change could move the <strong>90-day repeat-booking rate</strong>. It is built to find reasons that are not &ldquo;the job went badly&rdquo;. The quote check shows the words are real, not that the labels are right; a hand-labelled golden set measures label accuracy (<Link href="/validation">Validation</Link>). New here? Take the <Link href="/walkthrough">four-step walkthrough</Link>.</p>
      </div>

      <div className="stack">
        <Figures items={[
          { v: rawTotal.toLocaleString(), l: "public records collected" },
          { v: f.eligible.toLocaleString(), l: "eligible after cleaning" },
          { v: f.prefilter.candidates.toLocaleString(), l: "candidates sent to AI" },
          { v: c.coded.toLocaleString(), l: preview ? "coded so far (test run)" : "coded by AI" },
          { v: c.in_scope.toLocaleString(), l: "relevant, in scope" },
          { v: `${used}`, l: "sources in use" },
        ]} />

        <section className="panel">
          <div className="panel-head">
            <h2>Where the evidence sits on the 90 days after a booking</h2>
            <Link href="/journey">Journey heatmap →</Link>
          </div>
          <Ruler counts={insights.distributions.journey_stage ?? {}} highlight="next_need" />
          <p className="panel-note">Each segment is a stretch of time after the anchor booking; bars count the relevant, in-scope accounts coded to each journey stage. Public reviews cluster around the job itself. The stage the metric depends on, the <em>next need</em>, is the quietest, because people who simply never came back rarely write anything. The Bias lab shows how we account for that.</p>
        </section>

        <div className="grid-2">
          <section className="panel">
            <div className="panel-head"><h2>Highest-scoring opportunity areas</h2><Link href="/opportunities">Scoring →</Link></div>
            <BarList data={top.map((o) => [o.name, o.score])} labelFn={(k) => k} unit="score" max={100} total={100} showShare={false} />
            <p className="panel-note">Score = reach (rating-reweighted) × severity × closeness to the 90-day return × how far a customer-side change can move it (no discounts, pricing or professional-management changes) × evidence confidence. Weights are adjustable on the Opportunities page.</p>
          </section>
          <section className="panel">
            <div className="panel-head"><h2>Who customers turn to instead</h2><Link href="/returners">Returners vs not →</Link></div>
            <BarList data={sortCounts(insights.alternatives.used_or_will_use)} unit="accounts" />
            <p className="panel-note">Counts only alternatives people say they used or will use. A price comparison (&ldquo;costlier than local&rdquo;) is tracked separately and not counted here.</p>
          </section>
        </div>

        <section className="panel">
          <div className="panel-head"><h2>Ingestion funnel: every drop is counted</h2><Link href="/method">Method →</Link></div>
          <table>
            <thead><tr><th>Step</th><th>Rule</th><th className="num">In</th><th className="num">Out</th><th className="num">Dropped</th></tr></thead>
            <tbody>
              {f.steps.map((s) => (
                <tr key={s.step}><td>{label(s.step)}</td><td className="ink2" style={{ fontSize: 13 }}>{s.rule}</td><td className="num">{s.before.toLocaleString()}</td><td className="num">{s.after.toLocaleString()}</td><td className="num muted">{s.dropped.toLocaleString()}</td></tr>
              ))}
              <tr><td>Relevance pre-filter</td><td className="ink2" style={{ fontSize: 13 }}>Transparent keyword lexicon (return, alternatives, aftercare, same professional, triggers, category breadth) + a random control sample of non-matches to measure what the keywords miss + all UC-page records as an InstaHelp exclusion test. Because the control sample showed the keywords miss many relevant accounts, every remaining eligible record was then coded too, so the findings use all eligible records</td><td className="num">{f.prefilter.eligible.toLocaleString()}</td><td className="num">{f.prefilter.candidates.toLocaleString()}</td><td className="num muted">{(f.prefilter.eligible - f.prefilter.candidates).toLocaleString()}</td></tr>
            </tbody>
          </table>
          <p className="panel-note">Raw unique records by source: {Object.entries(f.raw_unique_by_source).map(([k, v]) => `${SOURCE_LABEL[k] ?? k} ${v.toLocaleString()}`).join(" · ")}. {f.pii_scrubbed_records} records had phone numbers, emails, PIN codes or addresses removed before analysis.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Sources</h2><span className="muted" style={{ fontSize: 13 }}>Permitted sources only. No logged-in UC pages or app</span></div>
          <table>
            <thead><tr><th>Source</th><th>Status</th><th className="num">Raw records</th><th>Access &amp; privacy</th></tr></thead>
            <tbody>
              {meta.sources.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td><span className={`pill ${s.status === "used" ? "good" : s.status === "pending" ? "warn" : ""}`}>{s.status === "used" ? "✓ used" : s.status === "pending" ? "pending" : "excluded"}</span></td>
                  <td className="num">{s.raw == null ? "context" : s.raw.toLocaleString()}</td>
                  <td className="ink2" style={{ fontSize: 13 }}>{s.access}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h2 style={{ marginBottom: 10 }}>Test it in five minutes</h2>
          <ol className="ink2" style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6 }}>
            <li><Link href="/explore">Evidence explorer</Link>: filter to &ldquo;nothing went wrong&rdquo; and read the verbatim accounts behind each label.</li>
            <li><Link href="/opportunities">Opportunities</Link>: move the weights and watch whether the top opportunity changes. The sensitivity table shows how often each one ranks first.</li>
            <li><Link href="/questions">The 8 questions</Link>: the brief&apos;s discovery questions, each answered from computed counts with an evidence-strength flag.</li>
            <li><Link href="/sheet">Data sheet</Link>: every one of the {rawTotal.toLocaleString()} records, including the noise removed and why; export any view as CSV.</li>
            <li><Link href="/ask">Ask the evidence</Link>: ask your own question and get an answer whose every point cites a record, or the evidence alone if AI is unavailable.</li>
            <li><Link href="/live">Run it live</Link>: paste any review, including a tricky or adversarial one, and watch it pass stage by stage through the same cleaning rules, prompt and codebook.</li>
          </ol>
        </section>
      </div>
    </main>
  );
}
