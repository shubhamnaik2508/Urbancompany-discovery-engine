import { insights, type Question } from "@/lib/data";
import { BarList } from "@/components/charts";
import Quotes from "@/components/Quotes";
import { label } from "@/lib/labels";
import ReturnCaveat from "@/components/ReturnCaveat";

const STRENGTH_NOTE = { strong: "Strong: 30+ accounts from 2+ sources", moderate: "Moderate: 10–29 accounts", thin: "Thin: under 10 accounts. Treat as a lead, not a finding" } as const;

function Headline({ q }: { q: Question }) {
  const [v, n, total] = q.headline ? q.headline.split("|") : [];
  if (q.n === 0) return <p className="ink2">No coded account speaks to this yet.</p>;
  if (q.id === "q4") return <><p className="ink2">{q.returners} accounts say they came back or will, and {q.non_returners} say they won&apos;t return or switched, in their own words. The most frequent reason on each side is shown below.</p><ReturnCaveat style={{ marginTop: 0 }} /></>;
  if (q.id === "q6") return <p className="ink2">Positive values mean the reason is more common among returners; negative values mean it is more common among those who say they won&apos;t return or switched (percentage-point gap between the two groups). That side is mostly 1–2★ store reviews, so read it as complaints, not confirmed non-returns.</p>;
  if (q.id === "q7") return <p className="ink2">Category is known for {q.n} accounts. City, household and discovery channel are recorded only when stated; coverage for each is in the segment table below.</p>;
  if (q.id === "q8") return <p className="ink2">{q.clusters?.length ?? 0} recurring unmet needs found by grouping the AI-extracted need statements; {q.consistent_clusters ?? 0} recur across two or more sources, which is the bar for &ldquo;consistent&rdquo;.</p>;
  if (q.id === "q5") return <p className="ink2">{q.n} accounts name something outside UC. The split below separates alternatives people <em>use</em> from ones they only <em>compare</em> UC against.</p>;
  return <p className="ink2">Most common: <strong>{label(v)}</strong>, {n} of the {total} accounts that state one.</p>;
}

function Dist({ q }: { q: Question }) {
  if (q.id === "q6") {
    return (
      <div className="bars">
        {q.distribution.map(([k, gap]) => (
          <div className="bar-row" key={k} tabIndex={0} data-tip={`${label(k)}\n${gap > 0 ? "+" : ""}${gap} pts toward ${gap > 0 ? "say they came back or will" : "say they won't return or switched"}`}>
            <span className="bar-label">{label(k)}</span>
            <span className="bar-track"><span className="bar-fill" style={{ display: "block", width: `${Math.min(100, Math.abs(gap))}%`, background: gap > 0 ? "var(--s1)" : "var(--s2)" }} /></span>
            <span className="bar-val">{gap > 0 ? "+" : ""}{gap}</span>
          </div>
        ))}
      </div>
    );
  }
  if (q.id === "q4" || q.id === "q5") return <BarList data={q.distribution} labelFn={(k) => k.split("|").map(label).join(" · ")} unit="accounts" />;
  if (q.id === "q8") return <BarList data={q.distribution} labelFn={(k) => k} unit="accounts" />;
  return <BarList data={q.distribution} unit="accounts" />;
}

export default function Questions() {
  const qs = insights.synthesis.questions;
  const seg = insights.synthesis.segments;
  return (
    <main className="page">
      <div className="page-head">
        <h1>The brief&apos;s eight discovery questions, answered from the data</h1>
        <p className="ink2">Every answer below is computed from coded accounts. No figure is typed in by hand, and each question shows how much evidence stands behind it. Where evidence is thin, the page says so instead of filling the gap with a narrative.</p>
      </div>
      <div className="stack">
        {qs.map((q, i) => (
          <section key={q.id} className="panel" id={q.id}>
            <div className="panel-head">
              <h2><span className="mono muted" style={{ fontSize: 14, marginRight: 8 }}>Q{i + 1}</span>{q.question}</h2>
              <span className={`strength ${q.strength}`} title={STRENGTH_NOTE[q.strength]}>{q.strength} evidence · {q.n} accounts · {q.n_sources} source{q.n_sources === 1 ? "" : "s"}</span>
            </div>
            <div className="q-card">
              <div className="stack" style={{ gap: 12 }}><Headline q={q} /><Dist q={q} /></div>
              <div>
                {q.id === "q4" ? (
                  <div className="stack" style={{ gap: 14 }}>
                    <div><h3 style={{ marginBottom: 6 }}>Say they came back or will, in their words</h3><Quotes items={q.quotes_returners ?? []} /></div>
                    <div><h3 style={{ marginBottom: 6 }}>Say they won&apos;t return or switched, in their words</h3><Quotes items={q.quotes_non_returners ?? []} /></div>
                  </div>
                ) : (<><h3 style={{ marginBottom: 6 }}>Supporting evidence</h3><Quotes items={q.quotes} /></>)}
              </div>
            </div>
          </section>
        ))}

        <section className="panel" id="segments">
          <div className="panel-head"><h2>How patterns differ by segment (explicit mentions only)</h2></div>
          <p className="ink2" style={{ marginBottom: 12 }}>The engine never guesses age, gender, income or household from writing style. A segment value exists only when the text (or the complaint site&apos;s city field) states it, so coverage is reported first. The two return columns are shares of what people say; the &ldquo;won&apos;t return&rdquo; column is mostly 1–2★ store reviews, so read it as an upper bound.</p>
          <div className="stack">
            {Object.entries(seg).map(([dim, d]) => (
              <div key={dim}>
                <h3 style={{ marginBottom: 6 }}>{label(dim)} <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>· known for {d.coverage_pct}% of accounts ({d.known})</span></h3>
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <thead><tr><th>{label(dim)}</th><th className="num">Accounts</th><th className="num">Say they came back or will</th><th className="num" title="Says they won't return or switched. Mostly 1–2★ store reviews: an upper bound, not confirmed non-returns">Say they won&apos;t return or switched</th><th className="num">Nothing went wrong</th><th>Top reasons</th></tr></thead>
                    <tbody>{d.rows.slice(0, 8).map((r) => (
                      <tr key={r.value}><td>{r.value === "unknown" ? <span className="muted">Not stated</span> : label(r.value)}</td><td className="num">{r.n}</td><td className="num">{r.returner_pct}%</td><td className="num">{r.non_returner_pct}%</td><td className="num">{r.nothing_went_wrong_pct}%</td><td className="ink2" style={{ fontSize: 13 }}>{r.top_drivers.map(([k, n]) => `${label(k)} (${n})`).join(", ") || "—"}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
