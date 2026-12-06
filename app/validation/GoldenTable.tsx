"use client";
import { useState } from "react";
import type { GoldenEval } from "@/lib/data";
import { label } from "@/lib/labels";

export default function GoldenTable({ ev }: { ev: GoldenEval }) {
  const [f, setF] = useState<"ALL" | "PASS" | "FAIL">("ALL");
  const items = ev.items.filter((i) => f === "ALL" || i.status === f);
  const fmt = (v: string | boolean) => (typeof v === "boolean" ? (v ? "yes" : "no") : label(v));
  const diffs = ev.items.flatMap((i) => i.diffs);
  const rel = diffs.filter((d) => d.field === "relevant");
  const relOver = rel.filter((d) => d.ai === true && d.human === false).length;
  const ret = diffs.filter((d) => d.field === "return_signal");
  const retOver = ret.filter((d) => d.human === "not_stated" && d.ai !== "not_stated").length;
  return (
    <div className="stack" style={{ gap: 12 }}>
      {rel.length + ret.length > 0 ? (
        <p className="ink2" style={{ margin: 0 }}>
          Where the labels differ, the AI mostly reads too much into the text. In {relOver} of {rel.length} relevance disagreements it marked an account relevant when the hand label said no. In {retOver} of {ret.length} return-signal disagreements it found a return decision the account never states. So the shares of relevant accounts and of &ldquo;won&apos;t return&rdquo; may be overstated: read them as upper bounds. This rests on {ev.n} records.
        </p>
      ) : null}
      <table>
        <thead><tr><th>Field</th><th className="num">Agree</th><th className="num">Agreement</th><th className="num">Cohen&apos;s κ</th></tr></thead>
        <tbody>{ev.per_field.map((p) => <tr key={p.field}><td>{label(p.field)}</td><td className="num">{p.agree}/{p.n}</td><td className="num">{p.agreement_pct}%</td><td className="num">{p.kappa ?? "—"}</td></tr>)}</tbody>
      </table>
      <div className="row" style={{ gap: 6 }}>
        {(["ALL", "PASS", "FAIL"] as const).map((k) => <button key={k} className={`chip ${f === k ? "on" : ""}`} onClick={() => setF(k)}>{k === "ALL" ? "All" : k === "PASS" ? "All 7 fields agree" : "At least one disagreement"} <span className="num">{k === "ALL" ? ev.items.length : ev.items.filter((i) => i.status === k).length}</span></button>)}
      </div>
      <table>
        <thead><tr><th>Record</th><th>Result</th><th>Where human and AI differ</th><th>Fellow&apos;s note</th></tr></thead>
        <tbody>{items.map((i) => (
          <tr key={i.id}>
            <td className="mono" style={{ fontSize: 12.5 }}>{i.id}</td>
            <td><span className={`pill ${i.status === "PASS" ? "good" : "warn"}`}>{i.status} · {i.fields_agreed}/7</span></td>
            <td style={{ fontSize: 13 }}>{i.diffs.length ? i.diffs.map((d) => <div key={d.field}>{label(d.field)}: human <strong>{fmt(d.human)}</strong> · AI <strong>{fmt(d.ai)}</strong></div>) : <span className="muted">—</span>}</td>
            <td className="ink2" style={{ fontSize: 13 }}>{i.human_note || "—"}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
