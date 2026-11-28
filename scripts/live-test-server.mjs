// Local live-AI test server: production build with live AI on and test-sized limits.
//   node scripts/live-test-server.mjs <port> [--break-gemini]
// --break-gemini points Gemini at a model that does not exist, to exercise the Groq failover path.
// Keys come from .env.local (never printed). Used only for local testing; not part of the deployed site.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = process.argv[2] || "3018";
const env = {
  ...process.env,
  AI_DEMO_ENABLED: "true",
  AI_DEMO_ALLOW_WITHOUT_STORE: "true",
  DEMO_VISITOR_HOURLY: "100",
  DEMO_VISITOR_DAILY: "100",
  DEMO_GLOBAL_DAILY: "200",
  DEMO_DAILY_BUDGET_USD: "0.5",
  ...(process.argv.includes("--break-gemini") ? { GEMINI_MODEL: "gemini-model-that-does-not-exist" } : {}),
};
const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["next", "start", "-p", port], { cwd: dir, env, stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
