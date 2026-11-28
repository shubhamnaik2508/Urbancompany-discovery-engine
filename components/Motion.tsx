"use client";
// Motion from the transitions.dev skill (recipes 15/28 "thinking states", 14 "skeleton reveal"), tokens kept as published.
import { useEffect, useState } from "react";

/** A status line that shimmers while it holds, then swaps (8px rise + 2px blur, 150ms) to the next step. */
export function ThinkingLine({ steps, hold = 2000 }: { steps: string[]; hold?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (steps.length < 2) return;
    const t = setInterval(() => setI((x) => Math.min(x + 1, steps.length - 1)), hold);
    return () => clearInterval(t);
  }, [steps, hold]);
  const text = steps[i] ?? "";
  return (
    <span className="t-think" role="status" aria-live="polite">
      <span key={i} className="t-think-text" data-text={text}>{text}</span>
    </span>
  );
}

/** Pulsing placeholder rows shown while data loads. */
export function SkeletonRows({ rows = 3, height = 120 }: { rows?: number; height?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, k) => (
        <div key={k} className="t-skel-card" style={{ height }}>
          <span className="t-skel-bar" style={{ width: "38%" }} />
          <span className="t-skel-bar" style={{ width: "92%" }} />
          <span className="t-skel-bar" style={{ width: "76%" }} />
        </div>
      ))}
    </div>
  );
}
