"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: { label: string; items: { href: string; text: string; tag?: string }[] }[] = [
  { label: "Findings", items: [
    { href: "/", text: "Overview" },
    { href: "/questions", text: "The 8 questions", tag: "brief" },
    { href: "/opportunities", text: "Opportunities", tag: "metric tree" },
    { href: "/returners", text: "Returners vs not" },
    { href: "/journey", text: "Journey heatmap" },
  ] },
  { label: "Evidence", items: [
    { href: "/explore", text: "Evidence explorer" },
    { href: "/sheet", text: "Data sheet", tag: "all rows" },
    { href: "/ask", text: "Ask the evidence", tag: "AI" },
    { href: "/bias", text: "Bias lab" },
  ] },
  { label: "Trust the engine", items: [
    { href: "/validation", text: "Validation", tag: "golden set" },
    { href: "/method", text: "Method & sources" },
    { href: "/live", text: "Run it live", tag: "sandbox" },
  ] },
];

export default function Rail() {
  const path = usePathname();
  return (
    <nav className="rail" aria-label="Main">
      <div className="brand">
        <div className="brand-mark" aria-hidden>RS</div>
        <div>
          <div className="brand-name">Return Signals</div>
          <div className="brand-sub">UC discovery engine</div>
        </div>
      </div>
      {GROUPS.map((g) => (
        <div className="nav" key={g.label}>
          <div className="nav-group">{g.label}</div>
          {g.items.map((it) => (
            <Link key={it.href} href={it.href} aria-current={path === it.href ? "page" : undefined}>
              <span>{it.text}</span>
              {it.tag ? <span className="tag">{it.tag}</span> : null}
            </Link>
          ))}
        </div>
      ))}
      <p className="rail-foot">Independent student research for a product-management programme. Not affiliated with or endorsed by Urban Company. Public data only.</p>
    </nav>
  );
}
