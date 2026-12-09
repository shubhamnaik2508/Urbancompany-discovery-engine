import { meta } from "@/lib/data";
import { label } from "@/lib/labels";

const STAGES = [
  { n: "Collect", d: "Public sources only: Play Store and App Store reviews, ConsumerComplaints.in, a logged-out UC reviews page, Reddit threads saved by hand, YouTube comments through the official API. Names, avatars, handles and addresses are dropped at ingestion.", file: "pipeline/collect_*.mjs" },
  { n: "Clean", d: "PII scrub (phones, emails, PIN codes, addresses, booking ids) → exact and near-duplicate removal → minimum length → 36-month window. Every drop is counted.", file: "pipeline/ingest.mjs" },
  { n: "Pre-filter", d: "Transparent keyword lexicon for return, alternatives, aftercare, same-professional, triggers and category breadth, plus a random control sample of non-matches to measure recall.", file: "pipeline/prefilter.mjs" },
  { n: "Code with AI", d: "Gemini codes 10 records per call against a closed codebook (21 fields), temperature 0, JSON only. A validator rejects off-codebook values and checks each evidence quote verbatim. A verified quote proves the words are in the source text, not that the labels are right; the golden set measures label accuracy. Text is treated as data, never as instructions.", file: "pipeline/analyze.mjs + pipeline/lib/coding.mjs" },
  { n: "Score", d: "Metric tree (4 nodes) → 8 opportunity areas → score = reach (rating-reweighted) × severity × closeness to the 90-day return × customer-side controllability × evidence confidence, then 2,000-draw sensitivity analysis.", file: "pipeline/score.mjs" },
  { n: "Validate", d: "Golden set labelled by hand and blind before the full run; agreement and κ per field; AI corrections logged with the codebook change they caused.", file: "pipeline/golden_sample.mjs" },
];

const versions = (c: Record<string, number> | undefined) => Object.entries(c ?? {}).map(([v, n]) => `${v} (${n.toLocaleString("en-IN")} records)`).join(", ") || "—";

export default function Method() {
  const cb = meta.codebook;
  const lv = meta.label_versions;
  const ahead = lv && !Object.keys(lv.return_signal).includes(cb.version);
  return (
    <main className="page">
      <div className="page-head">
        <h1>How the engine works, and how to reproduce it</h1>
        <p className="ink2">Six stages, each a script in the repository, each writing a file the next stage reads. Re-running the scripts in order reproduces every number on this site.</p>
      </div>
      <div className="stack">
        <section className="panel">
          <ol className="method-steps" style={{ margin: 0, paddingLeft: 0, listStyle: "none", display: "grid", gap: 12 }}>
            {STAGES.map((s, i) => (
              <li key={s.n} style={{ display: "grid", gridTemplateColumns: "32px 160px 1fr", gap: 12, alignItems: "baseline" }}>
                <span className="mono muted">{i + 1}</span>
                <strong>{s.n}</strong>
                <span className="ink2">{s.d} <span className="mono muted" style={{ fontSize: 12 }}>{s.file}</span></span>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Codebook {cb.version}</h2><span className="muted" style={{ fontSize: 13 }}>{cb.note}</span></div>
          {lv ? <p className="panel-note" style={{ marginTop: 0, marginBottom: 10 }}>Labels on this site were coded with: all fields {versions(lv.all_fields)}; return signal {versions(lv.return_signal)}.{ahead ? <> The codebook shown here is newer than the labels: its return-signal definitions are prepared and the re-code has not run yet.</> : null}</p> : null}
          <table>
            <thead><tr><th>Field</th><th>Allowed values</th><th>Definition</th></tr></thead>
            <tbody>{Object.entries(cb.fields).map(([k, v]) => (
              <tr key={k}><td className="mono" style={{ fontSize: 12.5 }}>{k}</td><td className="ink2" style={{ fontSize: 12.5 }}>{v.values ? v.values.map(label).join(" · ") : v.type}</td><td className="ink2" style={{ fontSize: 13 }}>{v.definition ?? ""}</td></tr>
            ))}</tbody>
          </table>
          {cb.changelog?.map((c) => (
            <div key={c.version} className="panel-note"><strong>{c.version}</strong> ({c.date}). {c.basis}: <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{c.changes.map((x) => <li key={x}>{x}</li>)}</ul></div>
          ))}
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Collection runs</h2><span className="muted" style={{ fontSize: 13 }}>Ingestion runs from the repository's scripts</span></div>
          <table>
            <thead><tr><th>Source</th><th>Status</th><th>Collected</th><th className="num">Raw records</th></tr></thead>
            <tbody>{meta.sources.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.status}</td><td className="num">{s.collected_at ? s.collected_at.slice(0, 16).replace("T", " ") + " UTC" : "—"}</td><td className="num">{s.raw == null ? "context" : s.raw.toLocaleString()}</td></tr>)}</tbody>
          </table>
          <p className="panel-note">Why there is no &ldquo;pull scrapers&rdquo; button: anonymous visitors must not be able to change the official evidence or spend an unbounded API budget, and a public scrape button is a reliability risk (a database outage would leave mentors looking at an empty sheet). Every number on this site is rebuilt by running <span className="mono">pipeline/*.mjs</span> in order.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Seen after the snapshot, not counted</h2><span className="muted" style={{ fontSize: 13 }}>Logged so that leaving it out is a visible choice</span></div>
          <p className="ink2" style={{ margin: 0 }}>Early December 2026, r/LegalAdviceIndia: <a href="https://www.reddit.com/r/LegalAdviceIndia/comments/1ya0dd0/urban_company_bathroom_cleaning_service_damaged/" target="_blank" rel="noreferrer noopener">a thread about a bathroom cleaning that damaged chrome fittings</a>. Its comments add many similar accounts of damage during cleaning and repair jobs, and doubts about how professionals are trained.</p>
          <p className="panel-note">It isn&apos;t in any count, for three reasons:</p>
          <ul className="ink2" style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            <li>It was posted after the collection runs above.</li>
            <li>It describes jobs that went wrong. That is service recovery, outside the segment the engine scores.</li>
            <li>Adding one hand-picked thread would skew shares that come from systematic collection.</li>
          </ul>
          <p className="panel-note">It is linked only, because Reddit text isn&apos;t published on this site. It informed the Home Check MVP&apos;s damage-and-complaints guardrail.</p>
        </section>

        <section className="panel">
          <h2 style={{ marginBottom: 8 }}>Pre-filter lexicon</h2>
          <table><tbody>{Object.entries(meta.funnel.prefilter.lexicon).map(([k, v]) => <tr key={k}><td style={{ whiteSpace: "nowrap" }}>{label(k)} <span className="num muted">({meta.funnel.prefilter.hits_by_tag[k]})</span></td><td className="mono" style={{ fontSize: 11.5, wordBreak: "break-word" }}>{v}</td></tr>)}</tbody></table>
        </section>

        <section className="panel">
          <h2 style={{ marginBottom: 8 }}>Limits we state up front</h2>
          <ul className="ink2" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
            <li>Public complaint frequency is not churn probability. Shares describe what people write about; churn needs UC's own data.</li>
            <li>No public source gives Urban Company&apos;s 90-day repeat rate. UC reports the share of NTV from retained users (84.2% for 9M FY26, India consumer services excl. InstaHelp; Q3 FY26 shareholder letter, p.17), which is a value share over a year. No 90-day customer rate is published.</li>
            <li>City, household and discovery channel are recorded only when stated, so most are unknown. They are not inferred.</li>
            <li>Store reviews are recent (2025–26); ConsumerComplaints.in accounts in the window are fewer (Dec 2023 onward).</li>
            <li>&ldquo;Says they won&apos;t return&rdquo; is a statement in a review, not an observed non-return. Most of those accounts are 1–2★ store reviews, so the count is an upper bound.</li>
            <li>Live AI usage limits (&ldquo;Run it live&rdquo;, &ldquo;Ask the evidence&rdquo;) are counted in each server instance&apos;s memory, because this deployment has no shared store. They reset when the host starts a new instance (a cold start), so they are not a global cap; the hard cap is the daily quota set on the AI provider&apos;s key. If Redis keys are added (<span className="mono">KV_REST_API_URL</span> / <span className="mono">KV_REST_API_TOKEN</span> or the <span className="mono">UPSTASH_REDIS_REST_*</span> pair), exact shared limits switch on automatically.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
