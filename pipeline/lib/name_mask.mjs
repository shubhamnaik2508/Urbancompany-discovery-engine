// Publish-time name mask (29 Nov 2026). The ingestion scrubber catches names after cues ("by X", "technician X",
// sign-offs); public reviews also name professionals and customers without a cue ("[name] who came for my facial").
// The list came from scanning every publishable text for capitalised mid-sentence words that never appear in lower case,
// then reading the list by hand and keeping only person names (places, brands and misspelt words were left out).
// The mask keeps the FACT that someone was named ("[name]"), which the loyalty analysis needs, and drops who.
// Case-sensitive, whole-word. Residual risk: names that are also common English words (Rose, Joy) are not masked.
//
// The list itself is personal data, so it lives in data/manual/name_mask.json (git-ignored), not in the repository.
// Publishing without it is refused, so a fresh checkout can never ship unmasked text by accident.
import fs from "fs";

const FILE = "data/manual/name_mask.json";
const cfg = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : null;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const MASK_TOKEN = "[name]";
export const NAME_MASK_SIZE = cfg ? cfg.names.length : 0;
export const UC_PAGE_PROFESSIONALS = cfg?.uc_page_professionals ?? [];
const RE = cfg ? new RegExp(`\\b(?:${cfg.names.map(esc).join("|")})\\b`, "g") : null;
const PHRASES = (cfg?.phrases ?? []).map((p) => new RegExp(`\\b${esc(p)}\\b`, "g"));

export function requireNameMask() {
  if (!cfg) throw new Error(`${FILE} is missing: refusing to publish text without the name mask. Restore the file (local only) before running publish.`);
}
export function maskNames(text) {
  if (typeof text !== "string" || !text || !RE) return text;
  let t = text;
  for (const p of PHRASES) t = t.replace(p, MASK_TOKEN);
  // collapse "[name] [name]" (first + last name) into one mask
  return t.replace(RE, MASK_TOKEN).replace(/\[name\](\s+\[name\])+/g, MASK_TOKEN);
}
