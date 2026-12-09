import Link from "next/link";
import { insights, meta } from "@/lib/data";
import { QUOTE_CAVEAT, exploreIds, label } from "@/lib/labels";
import { WALKTHROUGH_SAMPLE } from "@/lib/samples";
import Quotes from "@/components/Quotes";

export const metadata = { title: "Walkthrough · Urban Company Discovery Engine" };

const MVP_EVIDENCE = "https://urban-company-mvp.vercel.app/evidence";
const GAP_DRIVERS = ["did_not_think_of_uc", "did_not_know_uc_offers_it", "local_alternative_easier", "went_direct_to_professional", "need_did_not_recur"];

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="panel" id={`step-${n}`}>
      <div className="panel-head"><h2><span className="mono muted" style={{ fontSize: 14, marginRight: 8 }}>Step {n}</span>{title}</h2></div>
      <div className="stack" style={{ gap: 12 }}>{children}</div>
    </section>
  );
}

export default function Walkthrough() {
  const dg = insights.synthesis.default_gap;
  const areas = Object.fromEntries(insights.areas.map((a) => [a.id, a]));
  const opp = Object.fromEntries(insights.opportunities.map((o, i) => [o.id, { ...o, rank: i + 1 }]));
  const top = insights.opportunities[0];
  const topDetail = top ? insights.synthesis.areas[top.id] : null;
  const ge = meta.golden_eval;
  const rs = ge?.per_field.find((f) => f.field === "return_signal");
  const share = (n: number) => (dg && dg.n_in_scope ? `${Math.round((1000 * n) / dg.n_in_scope) / 10}%` : "—");
  return (
    <main className="page">
      <div className="page-head">
        <h1>A guided walkthrough in four steps</h1>
        <p className="ink2">For mentors and reviewers: about ten minutes to check the engine against its own evidence. Each step says what to open, what to look for, and what it can and cannot show.</p>
      </div>
      <div className="stack">
        <Step n={1} title="Explore the Default Gap opportunity">
          <p className="ink2">
            <strong>The Default Gap</strong> is the problem the Home Check MVP works on: after a first job that went fine, at the next household need the customer doesn&apos;t think of Urban Company first, and calls a local person they already know (<a href={MVP_EVIDENCE} target="_blank" rel="noreferrer noopener">problem definition ↗</a>).
            The engine&apos;s codebook was fixed on 28 Nov 2026, before that problem was defined, so it has no Default Gap area. The nearest are{" "}
            {(dg?.nearest_areas ?? ["OA4", "OA5", "OA6", "OA3"]).map((id, i) => <span key={id}>{i ? ", " : ""}<span className="mono">{id}</span> {areas[id]?.name ?? ""}{opp[id] ? <span className="muted"> ({opp[id].n} accounts, rank {opp[id].rank})</span> : null}</span>)}.
          </p>
          {dg ? (
            <>
              <p className="ink2"><span className="pill warn">Post-hoc lens</span> The figures below re-read labels the AI had already given. Nothing was re-coded, and the lens was defined after the data was in, so treat it as a description, not a test.</p>
              <div className="grid-2">
                <div>
                  <h3 style={{ marginBottom: 6 }}>How far public feedback reaches the next-need moment</h3>
                  <table>
                    <tbody>
                      <tr><td>Relevant, in-scope accounts</td><td className="num">{dg.n_in_scope.toLocaleString()}</td><td /></tr>
                      <tr><td>Describe the next need at all (journey stage &ldquo;next need&rdquo;)</td><td className="num">{dg.funnel.next_need.n}</td><td className="muted num">{share(dg.funnel.next_need.n)} · <Link href="/explore?journey_stage=next_need">read</Link></td></tr>
                      <tr><td>…and say that need went outside UC</td><td className="num">{dg.funnel.next_need_elsewhere.n}</td><td className="muted num">{dg.funnel.next_need_elsewhere.n ? <Link href={exploreIds(dg.funnel.next_need_elsewhere.ids)}>read</Link> : "—"}</td></tr>
                      <tr><td>…and say nothing went wrong with the UC job</td><td className="num">{dg.funnel.next_need_elsewhere.nothing_went_wrong}</td><td /></tr>
                    </tbody>
                  </table>
                </div>
                <div>
                  <h3 style={{ marginBottom: 6 }}>Default Gap signals in the existing labels</h3>
                  <table>
                    <thead><tr><th>Signal</th><th className="num">Accounts</th><th className="num">Nothing went wrong</th></tr></thead>
                    <tbody>
                      {GAP_DRIVERS.map((k) => <tr key={k}><td>Reason: {label(k)}</td><td className="num">{dg.signals[k]?.n ? <Link href={`/explore?primary_driver=${k}`}>{dg.signals[k].n}</Link> : 0}</td><td className="num">{dg.signals[k]?.nothing_went_wrong ?? 0}</td></tr>)}
                      <tr><td>Used, or will use, a known local person</td><td className="num">{dg.signals.known_person?.n ?? 0}</td><td className="num">{dg.signals.known_person?.nothing_went_wrong ?? 0}</td></tr>
                    </tbody>
                  </table>
                  <p className="panel-note">&ldquo;Known local person&rdquo; = a local provider, building staff, a society or WhatsApp group, family, or the same professional off the app. Only {dg.signals.known_person?.nothing_went_wrong ?? 0} of these {dg.signals.known_person?.n ?? 0} are coded &ldquo;nothing went wrong&rdquo;; most complain about the job, the diagnosis or the price, which is recovery rather than the Default Gap.</p>
                </div>
              </div>
              <div>
                <div className="panel-head" style={{ marginBottom: 6 }}>
                  <h3>Lens matches: nothing went wrong, and a need went elsewhere: {dg.core.n} account{dg.core.n === 1 ? "" : "s"} ({share(dg.core.n)})</h3>
                  {dg.core.n ? <Link href={exploreIds(dg.core.ids)}>Open them in the explorer →</Link> : null}
                </div>
                <p className="ink2" style={{ fontSize: 13.5, marginBottom: 8 }}>Main reasons given: {Object.entries(dg.core.by_driver).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${label(k)} ${n}`).join(" · ") || "—"}.{dg.core.by_driver.price_or_value_perception ? " The brief rules out pricing changes, so the price-led ones say little about the Default Gap." : null}</p>
                <Quotes items={dg.core.quotes} empty="No verified quote among the lens matches." />
              </div>
              <p className="banner" role="note" style={{ marginBottom: 0 }}>
                <span><strong>This is a finding, not a gap to hide.</strong> Public reviews rarely capture the next-need moment. People write when a job goes wrong; a satisfied customer who later calls a local electrician writes nothing about it. So the Default Gap rests on primary research (a screener survey and five need-episode interviews), and this engine&apos;s contribution is the negative result plus the evidence around it: what goes wrong after the job, and what the few next-need accounts say.</span>
              </p>
            </>
          ) : <p className="muted">The lens is computed by pipeline/score.mjs and is missing from this build.</p>}
        </Step>

        <Step n={2} title="Inspect supporting and contradicting evidence">
          <p className="ink2">
            Open <Link href="/opportunities">Opportunities</Link> and click any row. The drill-down shows supporting quotes, a link to every account behind each reason, and the accounts that cut the other way: the person says they came back or will, or the account supports a next booking.
            {top && topDetail ? <> For the top area, <span className="mono">{top.id}</span> {top.name}: {topDetail.n} accounts support it and {topDetail.contra?.n ?? 0} cut the other way.</> : null}
          </p>
          {dg ? (
            <div>
              <div className="panel-head" style={{ marginBottom: 6 }}>
                <h3>Against the Default Gap: the next need came back to UC ({dg.contra.n} account{dg.contra.n === 1 ? "" : "s"})</h3>
                {dg.contra.n ? <Link href={exploreIds(dg.contra.ids)}>Open them in the explorer →</Link> : null}
              </div>
              <p className="ink2" style={{ fontSize: 13.5, marginBottom: 8 }}>Accounts about the next need where the person says they came back to Urban Company or will. Compare them with the {dg.funnel.next_need_elsewhere.n} whose next need went elsewhere. These are the AI&apos;s return labels as they stand: read each one, because a revisit for the same job is not a return under the brief, and some read like one.</p>
              <Quotes items={dg.contra.quotes} empty="No verified quote among these accounts." />
            </div>
          ) : null}
          <p className="panel-note">Every quote&apos;s id opens that account in the <Link href="/explore">evidence explorer</Link>, with all its labels, the source link and the quote highlighted. Reddit text is withheld on this site; its labels and links are shown.</p>
        </Step>

        <Step n={3} title="Test the engine with a new feedback record">
          <p className="ink2">Run a record the engine has never seen. This one was written for the walkthrough; it is a sample, not a customer quote.</p>
          <blockquote className="quote" style={{ margin: 0 }}>
            {WALKTHROUGH_SAMPLE.text}
            <span className="src">Sample written for testing · not a real review</span>
          </blockquote>
          <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
            <Link className="btn primary" href={`/live?example=${WALKTHROUGH_SAMPLE.id}`}>Load it in Run it live →</Link>
            <span className="muted" style={{ fontSize: 13 }}>Nothing is sent until you press the run button.</span>
          </div>
          <p className="ink2" style={{ fontSize: 13.5 }}>What to look for: a Default Gap reading would code the main reason as &ldquo;{label("did_not_know_uc_offers_it")}&rdquo; or &ldquo;{label("local_alternative_easier")}&rdquo;, the alternative as &ldquo;{label("society_or_whatsapp_group")}&rdquo; or &ldquo;{label("building_staff")}&rdquo;, and &ldquo;nothing went wrong&rdquo; as yes. If the engine reads it differently, that is a useful test result too. If live AI is off or its limit is reached, the page says so and shows a rule-based fallback instead.</p>
        </Step>

        <Step n={4} title="Inspect the AI classification and source-verification result">
          <p className="ink2">The result shows a numbered trace: <strong>1</strong> privacy scrub, <strong>2</strong> duplicate check against the collected corpus, <strong>3</strong> quality rule, <strong>4</strong> keyword pre-filter, <strong>5</strong> AI coding against codebook {meta.codebook.version} with the validator, <strong>6</strong> which opportunity area it would feed. Below the trace: every codebook label, the evidence quote highlighted in your text, and whether that quote was found word for word.</p>
          <p className="ink2"><strong>{QUOTE_CAVEAT}</strong>{ge ? <> On the {ge.n}-record blind golden set, hand and AI labels agree on {ge.overall_field_agreement_pct}% of fields{rs ? <>; on the return signal, {rs.agreement_pct}% (κ {rs.kappa})</> : null}{ge.return_signal_before_recode ? <> (before the 9 Dec re-code: {ge.return_signal_before_recode.overall_field_agreement_pct}% and {ge.return_signal_before_recode.agreement_pct}%, κ {ge.return_signal_before_recode.kappa}; these records showed the problem, so the rise is in-sample)</> : null}{meta.return_sample_check ? <>; on {meta.return_sample_check.n} further records the rule was not written from, return-signal agreement was {meta.return_sample_check.current.agreement_pct}% (κ {meta.return_sample_check.current.kappa}), up from {meta.return_sample_check.before.agreement_pct}%{meta.return_sample_check.fix ? <>, and a 10 Dec fix to &ldquo;intends to return&rdquo; cut &ldquo;came back&rdquo; from {meta.return_sample_check.fix.recoded_in_scope} to {insights.returner_comparison.n_returners} accounts</> : null}</> : null}. See <Link href="/validation">Validation</Link>.</> : null}</p>
          <p className="panel-note">Every stored record carries the same result: open any account in the <Link href="/explore">evidence explorer</Link> to see its labels, its quote and the quote check.</p>
        </Step>
      </div>
    </main>
  );
}
