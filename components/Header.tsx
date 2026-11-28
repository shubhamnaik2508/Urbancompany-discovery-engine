"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: { href: string; text: string; tag?: string }[][] = [
  [
    { href: "/", text: "Overview" },
    { href: "/questions", text: "8 questions", tag: "brief" },
    { href: "/opportunities", text: "Opportunities" },
    { href: "/returners", text: "Returners vs not" },
    { href: "/beauty", text: "Beauty & loyalty" },
    { href: "/journey", text: "Journey" },
  ],
  [
    { href: "/explore", text: "Evidence" },
    { href: "/sheet", text: "Data sheet", tag: "all rows" },
    { href: "/ask", text: "Ask the evidence", tag: "AI" },
    { href: "/bias", text: "Bias lab" },
  ],
  [
    { href: "/validation", text: "Validation" },
    { href: "/method", text: "Method & sources" },
    { href: "/live", text: "Run it live", tag: "AI" },
  ],
];

export default function Header({ stage, coded }: { stage: "dev_preview" | "full"; coded: number }) {
  const path = usePathname();
  return (
    <header className="header">
      <div className="header-row">
        <Link href="/" className="brand" aria-label="Urban Company Discovery Engine, home">
          <span className="brand-mark" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
          </span>
          <span>
            <span className="brand-name" style={{ display: "block" }}>Urban Company Discovery Engine</span>
            <span className="brand-sub">Independent research · not affiliated with Urban Company</span>
          </span>
        </Link>
        <div className="question" role="note" aria-label="Research question">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <span>Why do customers book again within 90 days, or not, even when nothing went wrong?</span>
        </div>
        <div className="header-actions">
          {stage === "dev_preview" ? <span className="pill warn">Preview data</span> : <span className="pill good">Full run · {coded.toLocaleString("en-IN")} coded</span>}
          <Link href="/live" className="btn dark">Try it live</Link>
        </div>
      </div>
      <nav className="nav" aria-label="Main">
        {GROUPS.map((g, gi) => (
          <span key={gi} style={{ display: "contents" }}>
            {gi > 0 ? <span className="nav-sep" aria-hidden /> : null}
            {g.map((it) => (
              <Link key={it.href} href={it.href} aria-current={path === it.href ? "page" : undefined}>
                {it.text}
                {it.tag ? <span className="tag">{it.tag}</span> : null}
              </Link>
            ))}
          </span>
        ))}
      </nav>
    </header>
  );
}
