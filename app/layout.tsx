import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import { meta, insights } from "@/lib/data";

export const metadata: Metadata = {
  title: "Urban Company Discovery Engine",
  description: "An AI discovery engine that analyses public feedback to find why customers do or do not book home services again within 90 days. Independent student research; not affiliated with or endorsed by Urban Company.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <Header stage={meta.dataset_stage} coded={insights.counts.coded} />
          <div className="main">{children}</div>
          <footer className="footer">
            Urban Company Discovery Engine is independent student research for a product-management programme. It is not affiliated with, endorsed by or operated by Urban Company, and uses public data only. Reviews are self-reported experiences and are not independently verified.
          </footer>
        </div>
      </body>
    </html>
  );
}
