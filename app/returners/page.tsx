import Link from "next/link";
import { insights, sortCounts } from "@/lib/data";
import { BarList, SplitBars } from "@/components/charts";
import ReturnCaveat from "@/components/ReturnCaveat";

export default function Returners() {
  const rc = insights.returner_comparison;
  const n = insights.nothing_went_wrong;
  return (
    <main className="page">
      <div className="page-head">
        <h1>Who says they&apos;ll book again, who says they won&apos;t, and why</h1>
        <p className="ink2">Accounts are split by what the person <em>says</em> about booking again: those who say they came back or will ({rc.n_returners}) against those who say they won&apos;t return ({rc.n_will_not_return ?? "—"}) or say they switched ({rc.n_has_switched ?? "—"}). Bars show the share of each group, so the two compare fairly despite different sizes. Nobody here is a confirmed returner or non-returner: these are statements in public feedback.</p>
        <ReturnCaveat style={{ marginTop: 10 }} />
      </div>
      <div className="stack">
        <div className="grid-2">
          <section className="panel">
            <div className="panel-head"><h2>Reasons given</h2></div>
            <SplitBars rows={rc.by_driver} />
          </section>
          <section className="panel">
            <div className="panel-head"><h2>What they expected after the job</h2></div>
            <SplitBars rows={rc.by_expectation} />
          </section>
        </div>
        <div className="grid-2">
          <section className="panel">
            <div className="panel-head"><h2>Usage history</h2></div>
            <SplitBars rows={rc.by_usage_history} />
          </section>
          <section className="panel">
            <div className="panel-head"><h2>Alternatives mentioned</h2></div>
            <SplitBars rows={rc.by_alternative} />
          </section>
        </div>
        <section className="panel">
          <div className="panel-head">
            <h2>When nothing went wrong: {n.n} accounts</h2>
            <Link href="/explore?nww=1">Read them →</Link>
          </div>
          <p className="ink2" style={{ marginBottom: 12 }}>The brief asks why customers don&apos;t return <em>even when nothing went wrong with the booking</em>. These accounts describe lapsing, switching or using an alternative without any failure of the UC job. {n.share_of_non_returners}% of the accounts that say they won&apos;t return or switched fall here. Public reviews under-represent this group because satisfied lapsers rarely write anything, which is why primary interviews deliberately include non-returners.</p>
          <div className="grid-2">
            <div><h3 style={{ marginBottom: 8 }}>Reasons</h3><BarList data={sortCounts(n.drivers, ["none"])} unit="accounts" /></div>
            <div><h3 style={{ marginBottom: 8 }}>What they turned to</h3><BarList data={sortCounts(n.alternatives, ["none_mentioned"])} unit="accounts" color="var(--s3)" /></div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Alternatives people actually use, versus only compare</h2></div>
          <div className="grid-2">
            <div><h3 style={{ marginBottom: 8 }}>Used or will use</h3><BarList data={sortCounts(insights.alternatives.used_or_will_use)} unit="accounts" /></div>
            <div><h3 style={{ marginBottom: 8 }}>Named only as a price or quality comparison</h3><BarList data={sortCounts(insights.alternatives.compared_only)} unit="accounts" color="var(--s2)" /></div>
          </div>
          <p className="panel-note">Kept apart since codebook v1.1. In the first test run the AI counted &ldquo;a little costlier than local&rdquo; from a satisfied customer as using a local provider. See Validation → AI corrections.</p>
        </section>
      </div>
    </main>
  );
}
