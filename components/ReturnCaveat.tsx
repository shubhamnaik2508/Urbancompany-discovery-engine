import { insights, meta } from "@/lib/data";

// Shown wherever "won't return" counts appear (9 Dec 2026). A return_signal is what someone wrote, not what they did.
export default function ReturnCaveat({ style }: { style?: React.CSSProperties }) {
  const rc = insights.returner_comparison;
  // The 9 Dec step is described with the golden score it produced (before the 10 Dec cb-1.4 fix, which these 24 records
  // played no part in), and with the number of labels the 9 Dec re-code changed (cb-1.3), not every later re-code.
  const rs = meta.golden_eval?.return_signal_before_cb14 ?? meta.golden_eval?.per_field.find((f) => f.field === "return_signal");
  const before = meta.golden_eval?.return_signal_before_recode;
  const sc = meta.return_sample_check;
  const lv = meta.label_versions?.return_signal ?? {};
  const recoded = lv["cb-1.3"] ?? Object.entries(lv).filter(([v]) => v !== "cb-1.2").reduce((a, [, n]) => a + n, 0);
  return (
    <p className="panel-note" style={style}>
      <strong>Read the &ldquo;won&apos;t return&rdquo; side as an upper bound.</strong> It counts what people wrote, not what they did:{" "}
      {rc.n_will_not_return ?? "—"} accounts say they won&apos;t return and {rc.n_has_switched ?? "—"} say they switched.{" "}
      {rc.non_returner_low_star_store_pct ?? "—"}% of them are 1–2★ store reviews, and a complaint is not a confirmed non-return.
      {recoded && before && rs ? (
        <> The first coding read complaints as &ldquo;won&apos;t return&rdquo; (return-signal agreement with the {meta.golden_eval?.n} hand-labelled records {before.agreement_pct}%, κ {before.kappa}), so on 9 Dec {recoded.toLocaleString("en-IN")} labels were re-coded with a stricter rule (codebook cb-1.3): agreement on the same records rose to {rs.agreement_pct}% (κ {rs.kappa}). Those records showed the problem, so that rise is in-sample.{sc ? <> On {sc.n} other records checked blind, the re-coded labels agreed {sc.current.agreement_pct}% (κ {sc.current.kappa}), against {sc.before.agreement_pct}% (κ {sc.before.kappa}) before; &ldquo;intends to return&rdquo; was the weak label (the reviewer agreed with {sc.current.precision_by_ai_value.intends_to_return?.human_agreed ?? 0} of {sc.current.precision_by_ai_value.intends_to_return?.n ?? 0}).{sc.fix ? <> So on 10 Dec those labels were re-coded with a stricter rule (codebook {sc.fix.codebook_version}): &ldquo;came back&rdquo; fell from {sc.fix.recoded_in_scope} to {rc.n_returners} accounts. That fix was shaped by the same {sc.n} records, so its result there is in-sample.</> : null}</> : <> A separate blind sample of 60 is being checked.</>}</>
      ) : rs ? (
        <> In the {meta.golden_eval?.n}-record blind golden set the AI gave &ldquo;won&apos;t return&rdquo; more often than the hand labels did (return-signal agreement {rs.agreement_pct}%, κ {rs.kappa}). A stricter definition (codebook cb-1.3) is prepared; these counts still use the earlier one.</>
      ) : null}
    </p>
  );
}
