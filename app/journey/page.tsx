import { insights, sortCounts } from "@/lib/data";
import { BarList, Heatmap, Ruler } from "@/components/charts";
import { STAGE_ORDER, label } from "@/lib/labels";
import Quotes from "@/components/Quotes";

export default function Journey() {
  const h = insights.heatmaps.stage_x_category ?? {};
  const cats = sortCounts(insights.distributions.category ?? {}).map(([k]) => k);
  const stages = STAGE_ORDER.filter((s) => h[s]);
  const dh = insights.heatmaps.driver_x_category ?? {};
  const drivers = sortCounts(insights.distributions.primary_driver ?? {}, ["none"]).map(([k]) => k);
  return (
    <main className="page">
      <div className="page-head">
        <h1>Where in the journey repeat intent breaks, by service category</h1>
        <p className="ink2">Each relevant, in-scope account is placed at the journey stage its main point belongs to. Public feedback concentrates on the job and its aftermath. The stage that decides the metric, what happens at the <em>next need</em>, is mostly invisible in reviews. That gap is itself a finding, and it shapes the interview plan.</p>
      </div>
      <div className="stack">
        <section className="panel"><Ruler counts={insights.distributions.journey_stage ?? {}} highlight="next_need" /></section>
        <section className="panel">
          <div className="panel-head"><h2>Stage by stage: what people expected, what hurt, and how often it blocks the next booking</h2></div>
          <div className="grid-3">
            {insights.synthesis.stages.filter((c) => c.n > 0).map((c) => (
              <div key={c.stage} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, background: "var(--surface-2)", display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="row" style={{ justifyContent: "space-between" }}><h3>{label(c.stage)}</h3><span className="num muted" style={{ fontSize: 12.5 }}>{c.n} accounts</span></div>
                <div style={{ fontSize: 13 }}><span className="muted">Blocks next booking: </span><strong className="num">{c.blocks_pct}%</strong></div>
                <div style={{ fontSize: 13 }}><span className="muted">Expected: </span>{c.expectations.length ? c.expectations.map(([k, n]) => `${label(k)} (${n})`).join(", ") : <span className="muted">not stated</span>}</div>
                <div style={{ fontSize: 13 }}><span className="muted">What hurt: </span>{c.pain_points.length ? c.pain_points.map((p) => `${p.label} (${p.n})`).join("; ") : <span className="muted">—</span>}</div>
                {c.quote ? <Quotes items={[c.quote]} /> : null}
              </div>
            ))}
          </div>
          <p className="panel-note">Expectations and pain points are the AI&apos;s short extractions from each account, grouped by word overlap; counts are accounts. &ldquo;Blocks next booking&rdquo; is the share coded as blocking (not merely weakening) the next booking.</p>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Journey stage × service category</h2><span className="muted" style={{ fontSize: 13 }}>darker = more accounts</span></div>
          {stages.length ? <Heatmap rows={stages} cols={cats} data={h} /> : <p className="muted">No accounts yet.</p>}
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Reason × service category</h2></div>
          {drivers.length ? <Heatmap rows={drivers} cols={cats} data={dh} /> : <p className="muted">No accounts yet.</p>}
        </section>
        <div className="grid-3">
          <section className="panel"><h2 style={{ marginBottom: 10 }}>What triggered the need</h2><BarList data={sortCounts(insights.distributions.need_trigger ?? {}, ["unknown"])} unit="accounts" /></section>
          <section className="panel"><h2 style={{ marginBottom: 10 }}>How they first found UC</h2><BarList data={sortCounts(insights.distributions.discovery_channel ?? {}, ["unknown"])} unit="accounts" /></section>
          <section className="panel"><h2 style={{ marginBottom: 10 }}>Household (explicit only)</h2><BarList data={sortCounts(insights.distributions.household_cue ?? {}, ["unknown"])} unit="accounts" /></section>
        </div>
        <p className="panel-note">Household, city and discovery channel are recorded only when the text states them. The engine never infers age, gender, income or household type from writing style. Most accounts are therefore &ldquo;unknown&rdquo; on these, and the interviews fill that gap.</p>
      </div>
    </main>
  );
}
