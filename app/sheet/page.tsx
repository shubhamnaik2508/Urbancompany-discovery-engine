import { meta } from "@/lib/data";
import Sheet from "./Sheet";

export default function SheetPage() {
  return (
    <main className="page" style={{ maxWidth: "none" }}>
      <div className="page-head">
        <h1>All {meta.sheet_rows.toLocaleString()} collected records, and how far each got through the pipeline</h1>
        <p className="ink2">Nothing is hidden: every record collected is here, including the noise the pipeline removed and why. Click a row to inspect it, or export the current view as CSV. Reviewer names, phone numbers and addresses were removed before this sheet was built.</p>
      </div>
      <Sheet />
    </main>
  );
}
