// Publish-time name mask (29 Nov 2026). The ingestion scrubber catches names after cues ("by X", "technician X",
// sign-offs); public reviews also name professionals and customers without a cue ("[name] who came for my facial").
// The list came from scanning every publishable text for capitalised mid-sentence words that never appear in lower case,
// then reading the list by hand and keeping only person names (places, brands and misspelt words were left out).
// The mask keeps the FACT that someone was named ("[name]"), which the loyalty analysis needs, and drops who.
// Case-sensitive, whole-word. Residual risk: names that are also common English words (Rose, Joy) are not masked.
//
// 7 Dec 2026: matching is now case-insensitive. Reviews written in capitals ("SANSKAR MISHRA") or in lower case
// ("sunita rajput") were slipping through. A name that is also an ordinary lower-case word can be kept case-sensitive
// by listing it under "case_sensitive" in the JSON file. The same day, the list grew by every person name found
// after a naming cue (Mr, Ms, technician, named…) or next to an existing [name] mask, read by hand.
// 7 Dec 2026: a scan of the published text (capitalised words never seen in lower case, words next to an existing
// [name] mask, lower-case self-introductions) found 40 more names and surnames, read by hand and added.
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
const CASE_SENSITIVE = new Set((cfg?.case_sensitive ?? []).map((n) => n.toLowerCase()));
const anyCase = cfg ? cfg.names.filter((n) => !CASE_SENSITIVE.has(n.toLowerCase())) : [];
const exactCase = cfg ? cfg.names.filter((n) => CASE_SENSITIVE.has(n.toLowerCase())) : [];
const RE = cfg ? new RegExp(`\\b(?:${anyCase.map(esc).join("|")})\\b`, "gi") : null;
const RE_EXACT = exactCase.length ? new RegExp(`\\b(?:${exactCase.map(esc).join("|")})\\b`, "g") : null;
const PHRASES = (cfg?.phrases ?? []).map((p) => new RegExp(`\\b${esc(p)}\\b`, "gi"));

export function requireNameMask() {
  if (!cfg) throw new Error(`${FILE} is missing: refusing to publish text without the name mask. Restore the file (local only) before running publish.`);
}
// A source link can carry a name in its slug (ConsumerComplaints: "...-provider-named-durgesh-verma-...-c3398574").
// ConsumerComplaints redirects any slug ending in the complaint id to the real page, so the published link drops the
// slug and still opens the source. A named link from any other site is withheld (null); the record keeps its id.
export function publicUrl(url) {
  if (typeof url !== "string" || !url || !RE) return url;
  const path = url.replace(/^https?:\/\/[^/]+/, "").replace(/[-_/]+/g, " ");
  RE.lastIndex = 0;
  const named = RE.test(path) || (RE_EXACT ? ((RE_EXACT.lastIndex = 0), RE_EXACT.test(path)) : false);
  RE.lastIndex = 0;
  if (!named) return url;
  const cc = url.match(/^https?:\/\/(?:www\.)?consumercomplaints\.in\/[^?#]*-c(\d+)\/?$/i);
  return cc ? `https://www.consumercomplaints.in/urban-company-complaint-c${cc[1]}` : null;
}
export function maskNames(text) {
  if (typeof text !== "string" || !text || !RE) return text;
  let t = text;
  for (const p of PHRASES) t = t.replace(p, MASK_TOKEN);
  t = t.replace(RE, MASK_TOKEN);
  if (RE_EXACT) t = t.replace(RE_EXACT, MASK_TOKEN);
  // collapse "[name] [name]" (first + last name) into one mask
  return t.replace(/\[name\](\s+\[name\])+/g, MASK_TOKEN);
}
