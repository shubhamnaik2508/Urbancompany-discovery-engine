// Stage 2 — transparent, high-recall lexical pre-filter + random control sample.
// Every eligible record gets lexicon tags. Candidates = any tag hit. A stratified random sample of
// NON-hits is also sent to the model so the pre-filter's recall can be measured (what the keywords miss).
import fs from "fs";

const LEXICON = {
  repeat_or_return: /\b(again|next time|never (use|book|again|order)|won'?t (use|book)|not (going to|gonna) (use|book)|every ?time|always (use|book|call)|regular(ly)?|every (month|week|year|few months|\d+ months?)|monthly|for (\d+|two|three|four|five|many|several) years|since 20\d\d|multiple times|many times|several times|(second|third|2nd|3rd|first|1st) time|first booking|repeat(ed)?|re-?book|loyal|uninstall|delet(e|ed|ing) (the )?app|switch(ed|ing)?|go back to|come back|stopped using|used to|any ?more|last (time|year|month)|dobara|phir se|kabhi nahi|hamesha)\b/i,
  alternatives: /\b(local|outside|nearby|market|neighbou?rs?|society|whats ?app|rwa|watchman|security guard|maintenance (guy|staff|team)|my own|directly|his number|her number|contact number|personal number|offline|cheaper|half (the )?price|just ?dial|housejoy|snabbit|pronto|yes ?madam|no ?broker|sulekha|bhaiya|local (guy|plumber|electrician|technician|vendor|parlou?r|salon))\b/i,
  aftercare: /\b(warranty|guarantee|redo|re-do|revisit|re-visit|follow[ -]?up|after (the )?service|after (\d+|a|one|two|few) (day|days|week|weeks|month|months)|next day|same (problem|issue)|stopped working|came back|recurr|reminder|remind|due|amc|filter change|service due|again after)\b/i,
  same_professional: /\b(same (professional|person|guy|lady|beautician|technician|partner|didi|bhaiya)|favou?rite (professional|partner|beautician)|preferred (professional|partner)|book (him|her) again|request(ed)? (him|her)|particular (professional|person))\b/i,
  need_trigger: /\b(summer|monsoon|diwali|festival|shift(ed|ing)|moving|new (house|home|flat|apartment)|guests?|wedding|party|pre-?wedding|before (the )?(festival|guests|party))\b/i,
  category_breadth: /\b(didn'?t know|did not know|also (do|does|offer|offers|provide|provides|has)|other services|all (the )?services|one app|one[- ]stop|different services|many services)\b/i,
};

const eligible = JSON.parse(fs.readFileSync("data/processed/eligible.json", "utf8"));

// seeded PRNG so the control sample is reproducible
let seed = 20261128;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

const tagged = eligible.map((r) => {
  const tags = Object.entries(LEXICON).filter(([, re]) => re.test(r.text)).map(([k]) => k);
  return { ...r, lexicon_tags: tags };
});
// Fellow-curated sources (Reddit threads chosen and saved by hand) skip the keyword filter: choosing the thread WAS the
// relevance step, so every eligible comment goes to the AI. YouTube (API search results) gets its own seeded control sample.
// Both are kept out of the main sampling below so adding them never changes the existing control sample, dev set or golden set.
const CURATED = new Set(["reddit", "reddit_paraphrase"]);
const SEPARATE = new Set(["youtube"]);
// Fellow-curated = chosen by hand (Reddit threads, the Reddit research file, YouTube comments captured as screenshots)
const isCurated = (r) => CURATED.has(r.source) || r.fellow_curated;
const base = tagged.filter((r) => !isCurated(r) && !SEPARATE.has(r.source));
const curated = tagged.filter(isCurated).map((r) => ({ ...r, control_sample: false, fellow_curated: true }));
const yt = tagged.filter((r) => SEPARATE.has(r.source) && !isCurated(r));
const hits = base.filter((r) => r.lexicon_tags.length > 0);
const misses = base.filter((r) => r.lexicon_tags.length === 0);
let ytSeed = 777;
const ytRand = () => ((ytSeed = (ytSeed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const ytHits = yt.filter((r) => r.lexicon_tags.length > 0).map((r) => ({ ...r, control_sample: false }));
const ytMisses = yt.filter((r) => r.lexicon_tags.length === 0);
const ytControl = [...ytMisses].sort(() => ytRand() - 0.5).slice(0, Math.round(ytMisses.length * 0.15)).map((r) => ({ ...r, control_sample: true, stratum: "youtube|na" }));

// Control sample: 15% of non-hits, stratified by source × rating band, minimum 1 per stratum, capped at 200
const band = (r) => (r.rating == null ? "na" : r.rating <= 2 ? "low" : r.rating === 3 ? "mid" : "high");
const strata = {};
for (const r of misses) (strata[`${r.source}|${band(r)}`] ||= []).push(r);
let control = [];
for (const [k, arr] of Object.entries(strata)) {
  const n = Math.max(1, Math.round(arr.length * 0.15));
  const shuffled = [...arr].sort(() => rand() - 0.5);
  control.push(...shuffled.slice(0, n).map((r) => ({ ...r, control_sample: true, stratum: k })));
}
if (control.length > 200) control = control.sort(() => rand() - 0.5).slice(0, 200);

// The 36 UC public-review-page records (mostly house-help ratings) are always analysed: they test the InstaHelp exclusion rule.
const exclusionCheck = tagged.filter((r) => r.source === "uc_public_reviews_page" && r.lexicon_tags.length === 0).map((r) => ({ ...r, control_sample: false, exclusion_check: true }));
control = control.filter((r) => r.source !== "uc_public_reviews_page");
const sampled = [...hits.map((r) => ({ ...r, control_sample: false })), ...control, ...exclusionCheck, ...curated, ...ytHits, ...ytControl];
// Coverage extension (Fellow-approved 28 Nov 2026): after the control sample showed the keywords miss many relevant
// records, every remaining eligible record is coded too. They are appended (flag coverage_extension) so the original
// sample, dev set and golden set are unchanged, and the control-sample recall ESTIMATE can be checked against the truth.
const RUN_CONFIG = fs.existsSync("pipeline/run_config.json") ? JSON.parse(fs.readFileSync("pipeline/run_config.json", "utf8")) : {};
const inSample = new Set(sampled.map((r) => r.id));
const extension = RUN_CONFIG.code_all_eligible ? tagged.filter((r) => !inSample.has(r.id)).map((r) => ({ ...r, control_sample: false, coverage_extension: true })) : [];
const candidates = [...sampled, ...extension];
fs.writeFileSync("data/processed/candidates.json", JSON.stringify(candidates, null, 1));
const summary = {
  sampled_candidates: sampled.length, coverage_extension: extension.length, all_eligible_coded: RUN_CONFIG.code_all_eligible === true,
  eligible: eligible.length, lexicon_hits: hits.length + ytHits.length, lexicon_misses: misses.length + ytMisses.length, control_sample: control.length + ytControl.length, exclusion_check: exclusionCheck.length,
  fellow_curated: curated.length, curated_note: "Reddit threads chosen and saved by the Fellow, and the external Reddit research file, skip the keyword filter; every eligible record is coded.", curated_by_source: curated.reduce((a, r) => ((a[r.source] = (a[r.source] || 0) + 1), a), {}), candidates: candidates.length,
  hits_by_tag: Object.fromEntries(Object.keys(LEXICON).map((k) => [k, hits.filter((r) => r.lexicon_tags.includes(k)).length])),
  hits_by_source: hits.reduce((a, r) => ((a[r.source] = (a[r.source] || 0) + 1), a), {}),
  control_by_stratum: control.reduce((a, r) => ((a[r.stratum] = (a[r.stratum] || 0) + 1), a), {}),
  lexicon: Object.fromEntries(Object.entries(LEXICON).map(([k, v]) => [k, v.source])),
};
const funnel = JSON.parse(fs.readFileSync("data/processed/funnel.json", "utf8"));
funnel.prefilter = summary;
fs.writeFileSync("data/processed/funnel.json", JSON.stringify(funnel, null, 1));
console.log(JSON.stringify({ ...summary, lexicon: undefined }, null, 1));
