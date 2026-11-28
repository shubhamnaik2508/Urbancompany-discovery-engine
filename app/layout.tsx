import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import Rail from "@/components/Rail";
import { meta } from "@/lib/data";

const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Return Signals — UC Discovery Engine",
  description: "An AI discovery engine that analyses public feedback to find why Urban Company customers do or do not book again within 90 days. Independent student research; not affiliated with Urban Company.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <div className="shell">
          <Rail />
          <div className="main">
            <header className="topbar">
              <div className="row" style={{ gap: 10 }}>
                <span className="pill accent">Question</span>
                <span className="ink2" style={{ fontSize: 14 }}>Why do customers book again within 90 days, or not, even when nothing went wrong?</span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {meta.dataset_stage === "dev_preview" ? <span className="pill warn">Preview · 20-record test run</span> : <span className="pill good">Full run</span>}
                <a className="pill" href="/live">Try it live →</a>
              </div>
            </header>
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
