import { insights, meta } from "@/lib/data";
import { label } from "@/lib/labels";

export default function Bias() {
  const b = insights.bias;
  const popTotal = Object.values(b.play_population).reduce((a, c) => a + c, 0);
  const sTotal = Object.values(b.sample_rating_distribution).reduce((a, c) => a + c, 0);
  const stars = ["1", "2", "3", "4", "5"];
  const reweightShift = insights.opportunities.map((o) => ({ ...o, unweighted: insights.opportunities_unweighted.find((u) => u.id === o.id) }));
  const rc = b.reweight_concentration;
  const low = rc?.low_star ? { n: rc.low_star.n, acc: rc.low_star.pct_of_accounts, w: rc.low_star.pct_of_weight } : null;
  return (
    <main className="page">
      <div className="page-head">
        <h1>Two biases the engine measures and corrects</h1>
        <p className="ink2"><strong>1. Loud complainers:</strong> people who had a bad experience are far more likely to write. <strong>2. Silent leavers:</strong> customers who simply never came back leave no trace at all. Below is how each is measured and corrected, and what cannot be corrected from public data.</p>
      </div>
      <div className="stack">
        <section className="panel">
          <div className="panel-head"><h2>1 · Written reviews are far more negative than the ratings they come from</h2></div>
          <div className="grid-2">
            <div>
              <div className="legend" style={{ marginBottom: 8 }}><span><i style={{ background: "var(--s1)" }} />All Play Store ratings ({popTotal.toLocaleString()})</span><span><i style={{ background: "var(--s2)" }} />Written reviews in our sample ({sTotal.toLocaleString()})</span></div>
              {stars.map((s) => {
                const p = (100 * (b.play_population[s] ?? 0)) / popTotal, q = (100 * (b.sample_rating_distribution[s] ?? 0)) / (sTotal || 1);
                return (
                  <div className="split" key={s} tabIndex={0} data-tip={`${s}★\nAll ratings: ${p.toFixed(1)}%\nOur sample: ${q.toFixed(1)}%\nWeight applied: ×${b.rating_weights[s]}`}>
                    <span className="num">{s}★ <span className="muted">weight ×{b.rating_weights[s]}</span></span>
                    <span className="half"><span className="f" style={{ width: `${p}%`, background: "var(--s1)" }} /><span className="num muted" style={{ fontSize: 12 }}>{p.toFixed(1)}%</span></span>
                    <span className="half"><span className="f" style={{ width: `${q}%`, background: "var(--s2)" }} /><span className="num muted" style={{ fontSize: 12 }}>{q.toFixed(1)}%</span></span>
                  </div>
                );
              })}
            </div>
            <div className="stack" style={{ gap: 10 }}>
              <p className="ink2"><strong className="num">{b.population_low_star_pct}%</strong> of all Google Play ratings are 1–2★, but <strong className="num">{b.sample_low_star_pct}%</strong> of the written store reviews we collected are. Treating review text as representative would massively overstate service failure.</p>
              <p className="ink2"><strong>Correction:</strong> every store review is weighted by (share of its star rating among all ratings) ÷ (share in our sample). Opportunity reach is reported both ways, and the Opportunities page has a toggle.</p>
              <p className="muted" style={{ fontSize: 13 }}>Limit: weighting assumes reviewers within a star band resemble raters in that band. Complaint sites have no star rating and are not reweighted. They are used for <em>what goes wrong after the job</em>, never for <em>how often</em>. More limits are listed below the table.</p>
            </div>
          </div>
          <table style={{ marginTop: 16 }}>
            <thead><tr><th>Opportunity area</th><th className="num">Raw share</th><th className="num">Reweighted share</th><th className="num">Score (raw)</th><th className="num">Score (reweighted)</th></tr></thead>
            <tbody>{reweightShift.map((o) => <tr key={o.id}><td><span className="mono muted">{o.id}</span> {o.name}</td><td className="num">{o.raw_share}%</td><td className="num">{o.reweighted_share}%</td><td className="num">{o.unweighted?.score}</td><td className="num">{o.score}</td></tr>)}</tbody>
          </table>
          <h3 style={{ margin: "16px 0 6px" }}>What the reweighting does not fix</h3>
          <ul className="ink2" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14 }}>
            {rc && low ? <li><strong>A few 5★ accounts carry most of the weight.</strong> Among the {rc.n_in_scope.toLocaleString()} in-scope accounts, {rc.by_star["5"].n} are 5★ store reviews ({rc.by_star["5"].pct_of_accounts}% of accounts) and they carry {rc.by_star["5"].pct_of_weight}% of the total weight. The {low.n.toLocaleString()} 1–2★ reviews ({low.acc}% of accounts) carry {low.w}%. Reweighted shares therefore lean on a small number of texts.</li> : null}
            <li><strong>App Store reviews get Play Store weights.</strong> The population rating mix comes from the Google Play listing only; the App Store mix was not collected, so the same weights are applied to App Store reviews{rc ? <> ({rc.app_store.n} in-scope accounts, {rc.app_store.pct_of_weight}% of the weight)</> : null}.</li>
            <li><strong>Unrated sources keep weight 1.</strong> Complaint-site, Reddit, YouTube and UC-page accounts have no star rating{rc ? <> ({rc.unrated.n} in-scope accounts, {rc.unrated.pct_of_weight}% of the weight)</> : null}, so each counts about as much as {b.rating_weights["1"] ? Math.round(1 / b.rating_weights["1"]) : "—"} one-star store reviews.</li>
            <li><strong>Only opportunity reach is reweighted.</strong> The &ldquo;says they won&apos;t return&rdquo; counts, the eight questions, segment tables and severity all use raw counts.</li>
            <li><strong>The sensitivity analysis does not vary it.</strong> Its 2,000 draws move closeness and controllability only; the rating weights stay fixed. The Opportunities page toggle shows the unweighted ranking instead.</li>
            <li><strong>It cannot reach people who never wrote.</strong> The weights rebalance reviewers by star rating. Customers who lapse silently leave no text to weight (section 2).</li>
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>2 · Silent leavers: reached through four proxies</h2></div>
          <div className="grid-2">
            <div className="stack" style={{ gap: 10 }}>
              <p className="ink2">No public source records a customer who quietly stopped booking. The engine uses four proxies and says what each can and cannot show:</p>
              <table>
                <tbody>
                  <tr><td>Accounts of using an alternative to UC</td><td className="num">{b.silent_churn_proxies.alternatives_used_records}</td></tr>
                  <tr><td>Accounts coded &ldquo;nothing went wrong&rdquo; (no failure of the UC job; some still say they came back)</td><td className="num">{b.silent_churn_proxies.nothing_went_wrong_records}</td></tr>
                  <tr><td>Reddit &ldquo;who do you call?&rdquo; threads (people choosing a provider, UC or not)</td><td className="num">{b.silent_churn_proxies.reddit_records || "pending"}</td></tr>
                  <tr><td>YouTube comments on home-service videos</td><td className="num">{b.silent_churn_proxies.youtube_records || "pending"}</td></tr>
                </tbody>
              </table>
            </div>
            <p className="ink2">The main correction is primary research. Interviews deliberately recruit people who did <strong>not</strong> book again within 90 days and reconstruct every home-service need they had since, including those handled outside UC. Each need becomes one row, so the share of needs that came back to UC is counted from what people did.</p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>3 · What the keyword pre-filter misses</h2></div>
          <p className="ink2">The pre-filter keeps records matching a transparent lexicon. To measure what it misses, a random, stratified <strong>control sample</strong> of {meta.funnel.prefilter.control_sample} non-matching records is coded too. {b.control_coded > 0 ? <>So far {b.control_relevant} of {b.control_coded} coded control records were relevant. Scaled to all {b.lexicon_misses_total.toLocaleString()} non-matches, that is about {b.est_relevant_missed} missed relevant records, so the estimated pre-filter recall is <strong className="num">{b.prefilter_recall_estimate == null ? "—" : `${Math.round(b.prefilter_recall_estimate * 100)}%`}</strong>.</> : <>The control sample is coded in the full run; recall will be reported here.</>}</p>
          {b.measured_keyword ? (
            <p className="ink2" style={{ marginTop: 10 }}><strong>Then we checked the estimate against the truth.</strong> Every remaining eligible record was coded as well, so recall no longer has to be estimated: the keywords found <strong className="num">{b.measured_keyword.relevant_found_by_keywords}</strong> of <strong className="num">{b.measured_keyword.relevant_found_by_keywords + b.measured_keyword.relevant_missed_by_keywords}</strong> relevant accounts, a <strong>measured recall of {Math.round(b.measured_keyword.recall * 100)}%</strong> (estimate from the control sample: {b.prefilter_recall_estimate == null ? "—" : Math.round(b.prefilter_recall_estimate * 100) + "%"}). Keyword precision is {Math.round(b.measured_keyword.precision * 100)}%. All findings on this site now use every eligible record, not only the keyword matches.</p>
          ) : null}
          <p className="panel-note">Lexicon groups and match counts: {Object.entries(meta.funnel.prefilter.hits_by_tag).map(([k, v]) => `${label(k)} ${v}`).join(" · ")}.</p>
        </section>
      </div>
    </main>
  );
}
