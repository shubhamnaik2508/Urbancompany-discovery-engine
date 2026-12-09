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

// 9 Dec 2026: identifiers and street addresses the ingestion scrubber did not catch. Its booking-id rule needs a cue
// ("booking id", "order no"), so UC case, invoice and booking ids written without one stayed in the text, and its
// address rule needs "address:". These patterns hold no personal data, so they live here in the code.
const ID_PATTERNS = [
  // UC-style ids: "UC" + letters/digits with at least one digit, 8+ characters (e.g. a case or invoice number that starts with "UC")
  /\bUC[A-Z0-9]*\d[A-Z0-9]{4,}\b/g,
  // an id after an explicit cue: "case id", "ticket no", "invoice number", "complaint #", "ref:" (not "in this case 1500")
  /\b((?:case|ticket|invoice|inv|complaint|reference|ref)\.?\s*(?:id|no\.?|number|#|:)\s*[:#.-]?\s*)[A-Z0-9-]*\d[A-Z0-9-]{3,}\b/gi,
];
const ADDRESS_PATTERNS = [
  // "house no 12A, block, locality, city [pin]": from the unit number to the PIN code the scrubber already removed
  /\b(?:house|flat|apartment|apt|villa|plot|door)\b['’]?(?:\s*(?:no\.?|number|#))?[\s:.#-]*[A-Z]{0,3}[- ]?\d{1,5}[A-Z]?\b[^\n]{0,90}?\[pin\]/gi,
  // "B 1503, Society, Area, City - [pin]"
  /\b[A-Z][- ]?\d{2,5},\s*[A-Z][^\n]{0,90}?\[pin\]/g,
];
// a phone number the writer half-hid with X's ("74XXXX1234")
const PARTIAL_PHONE = /\b[6-9]\d?[Xx*]{3,6}\d{2,4}\b/g;
export function maskIdentifiers(text) {
  if (typeof text !== "string" || !text) return text;
  let t = text;
  t = t.replace(ID_PATTERNS[0], "[booking id]");
  t = t.replace(ID_PATTERNS[1], "$1[booking id]");
  for (const re of ADDRESS_PATTERNS) t = t.replace(re, "[address removed]");
  return t.replace(PARTIAL_PHONE, "[phone]");
}
// Everything published goes through both.
export const maskPublic = (text) => maskIdentifiers(maskNames(text));
