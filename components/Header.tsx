"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

// Header search. Enter searches the words of every coded account (Evidence page, free, instant);
// the second option sends the same words to "Ask the evidence" (live AI, cited answer).
const POPULAR = ["same professional", "warranty", "no slot", "local technician", "refund"];
function SearchBox() {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLFormElement>(null);
  const go = (mode: "explore" | "ask", value = term) => {
    const t = value.trim();
    const base = mode === "ask" ? "/ask" : "/explore";
    router.push(t ? `${base}?q=${encodeURIComponent(t)}` : base);
    // a page that is already open does not remount on a new query, so it also hears this event
    window.dispatchEvent(new CustomEvent(mode === "ask" ? "uc-ask" : "uc-search", { detail: t }));
    setOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };
  useEffect(() => {
    const close = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const t = term.trim();
  return (
    <form ref={boxRef} className="question" role="search" onSubmit={(e) => { e.preventDefault(); go("explore"); }} onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); (e.target as HTMLElement).blur(); } }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input type="search" value={term} onChange={(e) => { setTerm(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} maxLength={300}
        placeholder="Search the evidence: same professional, warranty, slot…" aria-label="Search the evidence" aria-expanded={open} aria-controls="search-pop" autoComplete="off" />
      {open ? (
        <div className="search-pop" id="search-pop">
          {t ? (
            <>
              <button type="submit" className="search-opt">
                <span className="search-opt-main">Search the evidence for &ldquo;{t}&rdquo;</span>
                <span className="search-opt-sub">Every coded account that contains these words · instant <kbd>Enter</kbd></span>
              </button>
              <button type="button" className="search-opt" onClick={() => go("ask")}>
                <span className="search-opt-main">Ask the AI: &ldquo;{t}&rdquo;</span>
                <span className="search-opt-sub">A written answer that cites the accounts it used · uses the live AI</span>
              </button>
            </>
          ) : (
            <div className="search-popular">
              <span className="search-opt-sub">Popular searches</span>
              <div className="row" style={{ gap: 6, marginTop: 8 }}>
                {POPULAR.map((p) => <button type="button" key={p} className="chip" onClick={() => { setTerm(p); go("explore", p); }}>{p}</button>)}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </form>
  );
}

const GROUPS: { href: string; text: string; tag?: string }[][] = [
  [
    { href: "/", text: "Overview" },
    { href: "/walkthrough", text: "Walkthrough", tag: "4 steps" },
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
  // The tab row scrolls sideways when it is wider than the screen. A mouse wheel only scrolls vertically and the
  // scrollbar is hidden, so: arrow buttons at the edges (shown only when there is more to see), vertical wheel
  // turned into sideways scroll while over the row, and the current page's tab kept in view.
  const navRef = useRef<HTMLElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const update = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; // trackpad sideways swipe: let the browser handle it
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      // at either end, hand the wheel back to the page so vertical scrolling never gets stuck on the header
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft = Math.max(0, Math.min(max, el.scrollLeft + e.deltaY));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener("scroll", update); el.removeEventListener("wheel", onWheel); };
  }, [update]);
  useEffect(() => {
    const el = navRef.current;
    const a = el?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!el || !a) return;
    const left = a.offsetLeft, right = left + a.offsetWidth;
    if (left < el.scrollLeft + 56 || right > el.scrollLeft + el.clientWidth - 56) el.scrollLeft = left - (el.clientWidth - a.offsetWidth) / 2;
    update();
  }, [path, update]);
  const nudge = (dir: 1 | -1) => navRef.current?.scrollBy({ left: dir * Math.round(navRef.current.clientWidth * 0.6), behavior: "smooth" });
  const chevron = (d: string) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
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
        <SearchBox />
        <div className="header-actions">
          {stage === "dev_preview" ? <span className="pill warn">Preview data</span> : <span className="pill good">Full run · {coded.toLocaleString("en-IN")} coded</span>}
          <Link href="/explore" className="btn icon search-mobile" aria-label="Search the evidence"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></Link>
          <Link href="/live" className="btn dark">Try it live</Link>
        </div>
      </div>
      <div className="nav-wrap">
      {edge.left ? <button type="button" className="nav-arrow left" tabIndex={-1} aria-label="Show earlier tabs" onClick={() => nudge(-1)}><span>{chevron("M15 18l-6-6 6-6")}</span></button> : null}
      {edge.right ? <button type="button" className="nav-arrow right" tabIndex={-1} aria-label="Show more tabs" onClick={() => nudge(1)}><span>{chevron("M9 18l6-6-6-6")}</span></button> : null}
      <nav className="nav" aria-label="Main" ref={navRef}>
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
      </div>
    </header>
  );
}
