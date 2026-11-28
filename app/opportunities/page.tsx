import { insights } from "@/lib/data";
import { label } from "@/lib/labels";
import OpportunityLab from "./OpportunityLab";

export default function Opportunities() {
  const sens = insights.sensitivity;
  const byId = Object.fromEntries(insights.opportunities.map((o) => [o.id, o]));
  return (
    <main className="page">
      <div className="page-head">
        <h1>Where a customer-side change could lift 90-day repeat bookings</h1>
        <p className="ink2">Each opportunity area groups the reasons customers give, places them on the metric tree, and scores them on the same five factors. Two factors are judgement calls, so they are sliders: change them and the ranking updates. The weights were fixed on 28 Nov 2026, before the full coding run, so they could not be tuned to favour a preferred answer.</p>
      </div>
      <OpportunityLab opps={insights.opportunities} areas={insights.areas} proximity={insights.proximity} nodes={insights.metric_nodes} details={insights.synthesis.areas} />
      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <h2 style={{ marginBottom: 6 }}>Sensitivity: does the winner survive uncertainty?</h2>
          <p className="ink2" style={{ fontSize: 13.5, marginBottom: 10 }}>2,000 random draws, each moving every closeness and controllability weight by up to ±0.2. Share of draws where each area ranks first or in the top three.</p>
          <table>
            <thead><tr><th>Area</th><th className="num">Ranks #1</th><th className="num">Top 3</th></tr></thead>
            <tbody>{sens.map((s) => <tr key={s.id}><td><span className="mono muted">{s.id}</span> {byId[s.id]?.name}</td><td className="num">{s.rank1_pct}%</td><td className="num">{s.top3_pct}%</td></tr>)}</tbody>
          </table>
        </section>
        <section className="panel">
          <h2 style={{ marginBottom: 6 }}>Loud is not the same as lethal</h2>
          <p className="ink2" style={{ fontSize: 13.5, marginBottom: 10 }}>How often a reason is mentioned (frequency rank) against how much it matters for the metric under our constraints (opportunity rank). Big gaps are where a naive sentiment summary would mislead.</p>
          <table>
            <thead><tr><th>Area</th><th className="num">Frequency rank</th><th className="num">Opportunity rank</th><th className="num">Gap</th></tr></thead>
            <tbody>{insights.loud_vs_lethal.map((r) => <tr key={r.id}><td><span className="mono muted">{r.id}</span> {r.name}</td><td className="num">{r.frequency_rank}</td><td className="num">{r.opportunity_rank}</td><td className="num">{r.frequency_rank - r.opportunity_rank > 0 ? `+${r.frequency_rank - r.opportunity_rank}` : r.frequency_rank - r.opportunity_rank}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
      <section className="panel" style={{ marginTop: 16 }}>
        <h2 style={{ marginBottom: 10 }}>Which reasons feed each area</h2>
        <table>
          <thead><tr><th>Area</th><th>Codebook drivers</th><th>Why this controllability</th></tr></thead>
          <tbody>{insights.areas.map((a) => <tr key={a.id}><td><span className="mono muted">{a.id}</span> {a.name}</td><td className="ink2" style={{ fontSize: 13 }}>{a.drivers.map(label).join(", ")}</td><td className="ink2" style={{ fontSize: 13 }}>{a.why_ctrl}</td></tr>)}</tbody>
        </table>
      </section>
    </main>
  );
}
