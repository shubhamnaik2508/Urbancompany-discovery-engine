import Explorer from "./Explorer";

export default function ExplorePage() {
  return (
    <main className="page">
      <div className="page-head">
        <h1>Every label traces back to a verbatim quote and its source</h1>
        <p className="ink2">Filter the coded accounts, read the text, and check the highlighted quote the AI used as evidence. Records whose quote is not found word-for-word in the text are flagged rather than hidden. A quote that is found shows the words are real, not that the labels are right. Reviewer names, phone numbers and addresses were removed before analysis.</p>
      </div>
      <Explorer />
    </main>
  );
}
