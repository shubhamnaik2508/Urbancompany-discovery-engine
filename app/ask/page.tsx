import Ask from "./Ask";

export default function AskPage() {
  return (
    <main className="page">
      <div className="page-head">
        <h1>Ask the evidence a question and get an answer that cites it</h1>
        <p className="ink2">Your question is matched against the coded accounts first. Counts are computed from every match, not by the AI. The AI then writes a short answer using only the top matches, and every point must cite a record id from them. Invented ids are stripped and the point is marked unsupported. If no AI provider is available, you get the evidence without a written answer, never a canned one.</p>
      </div>
      <Ask />
    </main>
  );
}
