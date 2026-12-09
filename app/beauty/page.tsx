import Link from "next/link";
import { insights, sortCounts, pct } from "@/lib/data";
import type { Counts, LoyaltyGroup } from "@/lib/data";
import { BarList, Figures } from "@/components/charts";
import Quotes from "@/components/Quotes";
import { label } from "@/lib/labels";

export const metadata = { title: "Beauty & loyalty · Urban Company Discovery Engine" };

// Where loyalty points: the person, both, or the platform. Fixed order and colour, never by rank.
const OBJ: [string, string][] = [["specific_professional", "var(--s1)"], ["both", "var(--s3)"], ["platform", "var(--s2)"]];
const loyalN = (c: Counts) => OBJ.reduce((a, [k]) => a + (c[k] ?? 0), 0);
const merge = (...cs: Counts[]) => cs.reduce<Counts>((a, c) => { for (const [k, v] of Object.entries(c)) a[k] = (a[k] ?? 0) + v; return a; }, {});

function LoyaltyStack({ rows }: { rows: { key: string; name: string; note?: string; c: Counts }[] }) {
  return (
    <div>
      <div className="legend" style={{ marginBottom: 10 }}>
        {OBJ.map(([k, c]) => <span key={k}><i style={{ background: c }} />{label(k)}</span>)}
      </div>
      {rows.map((r) => {
        const n = loyalN(r.c);
        return (
          <div className="lstack" key={r.key}>
            <span className="lstack-name">{r.name}{r.note ? <span className="muted"> {r.note}</span> : null}</span>
            <span className="lstack-bar" aria-hidden>
              {OBJ.map(([k, c]) => {
                const v = r.c[k] ?? 0;
                return v ? <span key={k} data-tip={`${r.name}\n${label(k)}: ${v} of ${n} (${pct(v, n)}%)`} style={{ flex: v, background: c }} /> : null;
              })}
            </span>
            <span className="lstack-pcts num">
              {OBJ.map(([k]) => `${label(k)} ${pct(r.c[k] ?? 0, n)}%`).join(" · ")} <span className="muted">· n={n}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Sentiment({ g }: { g: LoyaltyGroup }) {
  const order = ["positive", "mixed", "negative", "neutral"];
  return (
    <div className="row" style={{ gap: 6, flexWrap: "wrap", margin: "4px 0 14px" }}>
      {order.filter((k) => g.sentiment[k]).map((k) => <span className="chip" key={k}>{label(k)} <strong className="num">{g.sentiment[k]}</strong></span>)}
    </div>
  );
}

const GROUPS: { key: "first_party" | "store" | "independent"; title: string; note: string }[] = [
  { key: "first_party", title: "UC's own category pages", note: "Reviews Urban Company chooses to show on its public makeup pages (Mumbai, Delhi NCR). A positively selected sample: useful for what praise sounds like, not for how common it is." },
  { key: "store", title: "App store reviews", note: "Google Play and App Store accounts about salon, makeup, spa and grooming. Skews negative because unhappy customers write more." },
  { key: "independent", title: "Independent sources", note: "Reddit, YouTube and the complaint site. Reddit text is withheld here pending a data-use review; the coded labels are shown." },
];

export default function Beauty() {
  const L = insights.synthesis.loyalty;
  if (!L) return <main className="page"><div className="page-head"><h1>Beauty & loyalty</h1><p className="muted">The loyalty pass has not been run on this build.</p></div></main>;
  const lens = L.loyalty_lens;
  const beautyN = loyalN(lens.beauty), nonN = loyalN(lens.non_beauty), retN = loyalN(lens.returners);
  const G = L.beauty_by_group;
  const allPos = merge(G.first_party.positive_drivers, G.store.positive_drivers, G.independent.positive_drivers);
  const allNeg = merge(G.first_party.negative_drivers, G.store.negative_drivers, G.independent.negative_drivers);
  const POS_ALL = ["result_quality", "professional_trust", "emotional_comfort", "personalization", "convenience_at_home", "punctuality_reliability", "hygiene_safety", "value_for_money", "platform_features", "extra_mile", "durability_of_result"];
  const posRows: [string, number][] = POS_ALL.map((k) => [k, allPos[k] ?? 0] as [string, number]).sort((a, b) => b[1] - a[1]);
  const nPos = G.first_party.n_pos + G.store.n_pos + G.independent.n_pos;
  const nNeg = G.first_party.n_neg + G.store.n_neg + G.independent.n_neg;
  const mixed = (G.first_party.sentiment.mixed ?? 0) + (G.store.sentiment.mixed ?? 0) + (G.independent.sentiment.mixed ?? 0);
  const allRank = new Map(insights.opportunities.map((o, i) => [o.id, i + 1]));
  const beautyOpps = insights.synthesis.beauty_opportunities.filter((o) => o.n > 0);

  return (
    <main className="page">
      <div className="page-head">
        <h1>In beauty, customers praise the professional; in repairs and cleaning, they praise Urban Company</h1>
        <p className="ink2">
          A second, focused AI pass (loyalty schema {L.version}) re-read {L.coded} accounts: every salon, makeup, spa and grooming account, every first-party review, every returner and every
          account about staying with a professional. It asks one question the main codebook does not: when someone is happy or wants to come back, is that attachment to
          <strong> a specific professional</strong> or to <strong>Urban Company</strong>? The three evidence groups are never pooled for shares, because they are selected in different ways.
        </p>
      </div>
      <div className="stack">
        <Figures items={[
          { v: `${pct(lens.beauty.specific_professional ?? 0, beautyN)}%`, l: `of beauty accounts that express loyalty point it at the professional (n=${beautyN})` },
          { v: `${pct(lens.non_beauty.platform ?? 0, nonN)}%`, l: `of non-beauty accounts that express loyalty point it at Urban Company (n=${nonN})` },
          { v: `${L.names_professional.positive_pct}%`, l: `of positive accounts name or address the professional, against ${L.names_professional.negative_pct}% of negative ones` },
          { v: `${pct(lens.returners.platform ?? 0, retN)}%`, l: `of returners who say why point to Urban Company itself (n=${retN})` },
        ]} />

        <section className="panel">
          <div className="panel-head"><h2>Hypothesis: loyalty is to the professional, not the platform. Supported for beauty, not for the rest</h2></div>
          <LoyaltyStack rows={[
            { key: "b", name: "Beauty accounts", note: "(all groups)", c: lens.beauty },
            { key: "nb", name: "Non-beauty accounts", note: "(all groups)", c: lens.non_beauty },
            { key: "r", name: "Returners", note: "(any category)", c: lens.returners },
            { key: "fp", name: "UC's own pages", note: "(curated, all categories)", c: lens.first_party },
            { key: "st", name: "App stores", note: "(all categories)", c: lens.store },
            { key: "in", name: "Independent", note: "(all categories)", c: lens.independent },
          ]} />
          <p className="panel-note">
            Only accounts that express loyalty are counted (&ldquo;not expressed&rdquo; is left out). Beauty is the one category where the person outweighs the platform. On UC&apos;s own makeup pages every
            account that expresses loyalty names or speaks to the artist (&ldquo;you are an amazing artist&rdquo;); the selection is UC&apos;s, so read that as how praise sounds, not how often it happens.
            Returners in general credit Urban Company: reliability, the app, rebooking. Independent sources barely touch beauty loyalty ({loyalN(lens.independent)} accounts), so this is the weakest leg of the triangle.
          </p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Praise is about the person; complaints are about the platform</h2></div>
          <div className="grid-2">
            <div>
              <h3 style={{ marginBottom: 4 }}>What beauty customers praise</h3>
              <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>{nPos} positive or mixed accounts. Every driver the brief asked about is shown, including the ones almost nobody mentions.</p>
              <BarList data={posRows} total={nPos} unit="accounts" />
            </div>
            <div>
              <h3 style={{ marginBottom: 4 }}>What beauty customers complain about</h3>
              <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>{nNeg} negative or mixed accounts. An account can carry several drivers.</p>
              <BarList data={sortCounts(allNeg)} total={nNeg} unit="accounts" color="var(--s2)" />
            </div>
          </div>
          <p className="panel-note">
            The top praise drivers (result, trust, feeling at ease) belong to the individual professional. The top complaints (UC reassigning or cancelling, support and refunds) belong to the
            platform. Punctuality behaves like a hygiene factor: rarely praised, often complained about when it fails (late or no-show). Nobody mentions a result that lasted. {mixed} accounts are mixed: praise for the person and a complaint about the platform in the same review,
            and they are counted on both sides. Allegations are self-reported and unverified, and none of these shares estimates Urban Company&apos;s overall satisfaction or retention.
          </p>
        </section>

        <div className="grid-3">
          {GROUPS.map(({ key, title, note }) => {
            const g = G[key];
            return (
              <section className="panel" key={key}>
                <div className="panel-head"><h2>{title}</h2><span className="muted num">{g.n} accounts</span></div>
                <p className="muted" style={{ fontSize: 13 }}>{note}</p>
                <Sentiment g={g} />
                <h3 style={{ marginBottom: 8 }}>Praised</h3>
                <BarList data={sortCounts(g.positive_drivers)} total={g.n_pos} unit="accounts" limit={5} />
                <h3 style={{ margin: "14px 0 8px" }}>Complained about</h3>
                <BarList data={sortCounts(g.negative_drivers)} total={g.n_neg} unit="accounts" limit={5} color="var(--s2)" />
                <p className="panel-note">Names the professional: {g.names_professional} · wants the same one again: {g.same_professional_again} · contact off the app: {g.off_platform}</p>
              </section>
            );
          })}
        </div>

        <section className="panel">
          <div className="panel-head"><h2>Customers who want the same professional again, and what stops them</h2></div>
          <div className="grid-2">
            <div><h3 style={{ marginBottom: 8 }}>Loyalty to a specific professional</h3><Quotes items={L.quotes.professional_loyalty} /></div>
            <div><h3 style={{ marginBottom: 8 }}>Wants the same person, but something got in the way</h3><Quotes items={L.quotes.same_professional_blocked} /></div>
          </div>
          <div className="grid-2" style={{ marginTop: 16 }}>
            <div><h3 style={{ marginBottom: 8 }}>Loyalty to Urban Company</h3><Quotes items={L.quotes.platform_loyalty} /></div>
            <div><h3 style={{ marginBottom: 8 }}>Beauty: Urban Company reassigned or cancelled the booking</h3><Quotes items={L.quotes.beauty_platform_frustration} /></div>
          </div>
          <p className="panel-note">Quotes are verbatim spans the AI had to copy from the text (checked by string match). People&apos;s names are masked as [name] or [pro name]. Customer allegations are self-reported.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Opportunity scores, recomputed on beauty accounts only</h2><Link href="/opportunities">All categories →</Link></div>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Beauty rank</th><th>Opportunity area</th><th className="num">Beauty accounts</th><th className="num">Beauty score</th><th className="num">Rank across all categories</th></tr></thead>
              <tbody>
                {beautyOpps.map((o, i) => (
                  <tr key={o.id}><td className="num">{i + 1}</td><td><span className="mono muted">{o.id}</span> {o.name}</td><td className="num">{o.n}</td><td className="num">{o.score}</td><td className="num">{allRank.get(o.id) ?? "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="panel-note">Same formula as the main ranking (reach reweighted to the Play rating mix × severity × proximity × controllability × confidence), applied to the salon, spa and grooming subset. In beauty, slot availability leads and continuity with a professional rises to second. The subset is small, so treat the order as directional.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>What this evidence can and cannot say</h2></div>
          <ul className="ink2" style={{ paddingLeft: 18, display: "grid", gap: 6, fontSize: 14 }}>
            <li><strong>First-party reviews are curated by Urban Company</strong> and are 100% positive here. They show what praise sounds like, never how common it is.</li>
            <li><strong>Independent beauty evidence is thin.</strong> Four Reddit makeup-artist threads (Hyderabad, Gurgaon, Delhi, Bangalore) are not in yet: Reddit blocks automated access, so they are added once saved by hand.</li>
            <li><strong>No demographics are inferred.</strong> Occasion and how the professional was found are coded only when stated; most accounts do not say.</li>
            <li><strong>The interviews must test this.</strong> Ask beauty returners whether they rebook the same person, and how; ask customers who did not book again whether they followed a professional off the app.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
