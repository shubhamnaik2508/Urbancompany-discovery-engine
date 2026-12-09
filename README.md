# Urban Company Discovery Engine: an AI discovery engine for 90-day repeat bookings

**Live:** https://urbancompany-discovery-engine.vercel.app/

**Question:** why do Urban Company customers book another home service within 90 days of a completed booking, or not, *even when nothing went wrong*?

This is an independent student research project for a product-management programme. It is **not affiliated with or endorsed by Urban Company** and uses public data only. It never accesses the Urban Company app or any logged-in page.

## What it does

1. **Collects** public feedback: Google Play and App Store reviews, ConsumerComplaints.in listings, Reddit threads saved by hand, an external Reddit research file, and YouTube comments (official API).
2. **Cleans** it: PII scrubbing (phones, emails, PIN codes, addresses, booking ids, professionals' names), exact and near-duplicate removal, a minimum length and a 36-month window. Every dropped record is counted.
3. **Pre-filters** with a transparent keyword lexicon, plus a random control sample of non-matches to measure what the keywords miss.
4. **Codes** each record with Gemini against a closed 21-field codebook (`pipeline/codebook.json`). A validator rejects values outside the codebook and checks that every evidence quote appears verbatim in the source text. A verified quote proves the words are in the source text, not that the labels are right; the golden set measures label accuracy.
5. **Scores** opportunity areas on a metric tree for the 90-day repeat rate. Score = reach (reweighted to the real rating mix) × severity × closeness to the return event × customer-side controllability × evidence confidence, followed by 2,000-draw sensitivity analysis.
6. **Validates** against a golden set the Fellow labels by hand and blind, and logs every AI output rejected or corrected.

The web app shows all of it:

| Group | Pages |
|---|---|
| Start here | A four-step walkthrough for mentors (`/walkthrough`), including a post-hoc Default Gap lens |
| Findings | Overview, the brief's 8 questions, opportunities with adjustable weights (with evidence for and against each), who says they'll come back vs who says they won't, journey heatmap |
| Evidence | Evidence explorer, data sheet (every record and why it was kept or dropped), Ask the evidence (answers must cite records), bias lab |
| Trust the engine | Validation, method, live sandbox |

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000 — uses the committed public bundle in data/public and public/data
```

Rebuilding the dataset needs the raw collections, which are **not** in this repository (see below):

```bash
node pipeline/collect_stores.mjs && node pipeline/collect_consumercomplaints.mjs 45
node pipeline/parse_reddit.mjs && node pipeline/intake_reddit_paraphrase.mjs   # needs locally saved Reddit files
npm run pipeline:offline        # ingest → prefilter → score → publish
node pipeline/analyze.mjs       # AI coding (needs GEMINI_API_KEY; resumable)
```

## Reading the return signal

`return_signal` records what a person *says* about booking again, not what they did. The first coding (p-1.2) read complaints as decisions: 950 in-scope accounts were coded "won't return" (832) or "switched" (118), 94% of them 1–2★ store reviews, and return-signal agreement with the 24 hand-labelled golden records was 66.7% (κ 0.39). On 9 Dec 2026 the 1,326 in-scope `will_not_return` / `has_switched` / `uncertain` records were re-coded with a stricter definition (codebook cb-1.3, prompt p-1.3; $1.45): 1,098 became `not_stated`, leaving 102 "won't return" and 57 "switched". Agreement on the same 24 records is now 87.5% (κ 0.65), but those records showed the problem, so that is in-sample. The independent check is a separate stratified sample of 60 records the rule was not written from (10 per pre-re-code label; labels drafted with AI assistance from the text alone, without the engine's labels, and each checked by the Fellow, 9–10 Dec 2026): current labels agree 42/60 (70%, κ 0.50), labels before the re-code 24/60 (40%, κ 0.28); weighted to all 1,789 eligible records about 74% (95% range 59–87%) against 24% (20–29%). The reviewer agreed with 0 of 10 old "won't return" labels. The weak label now is `intends_to_return` (1 of 10 agreed: mostly praise or a recommendation read as the writer's own plan), and 4 of 12 `has_returned` showed no completed, separate later booking (two were redo or follow-up visits), so the "came back" group was loose (10 of 22 sampled agreed).

On 10 Dec 2026, with the Fellow's approval, the 184 in-scope "came back" labels were re-coded with codebook cb-1.4 / prompt p-1.4 ($0.18), which names those misreads. Only the `intends_to_return` part was merged (`--only-from intends_to_return`): of 133, 104 became `not_stated`, 6 `has_returned`, 1 `uncertain`, 22 stayed. The stricter `has_returned` wording was not kept, because on the 60 records it dropped 6 returns the reviewer had confirmed while fixing 4 wrong ones. "Came back" is now 79 accounts (57 has returned, 22 intend to). On the 60 records the labels now agree 51/60 (85%, κ 0.71) and "came back" holds for 10 of 14, but those records shaped the fix, so that is in-sample; on the 24 golden records, which played no part, return-signal agreement went from 87.5% to 91.7%. No independent check of cb-1.4 exists. The site still shows these counts as an upper bound. The steps, for re-running:

```bash
node pipeline/return_recode.mjs ids          # writes data/processed/return_recode_ids.json (no AI calls)
node pipeline/analyze.mjs --ids-file data/processed/return_recode_ids.json --out data/processed/return_recode_p1.3.json --tag recode-rs-p1.3 --budget-usd 2   # paid, ≈ $1.4
node pipeline/return_recode.mjs merge        # copies only return_signal into analysis.json (backup kept)
node pipeline/score.mjs && node pipeline/publish.mjs
```

`pipeline/return_sample.mjs` draws a blind, stratified sample of 60 in-scope records (golden and dev sets excluded) for hand-checking this one field; `node pipeline/golden_eval.mjs --xlsx <workbook> --fields return_signal` scores it without touching the published golden-set result. Score it against both label versions (`--out data/golden/return_sample_eval_p1.3.json`, and `--analysis data/processed/analysis.backup-before-rs-recode.json --out data/golden/return_sample_eval_p1.2.json`), then `node pipeline/return_sample_summary.mjs --labelled-on <date> --provenance "<how the labels were made>"` and `node pipeline/publish.mjs` put the result on /validation.

## What the rating reweighting does not fix

Opportunity reach reweights store reviews to the Google Play rating mix. Its limits:

- **A few 5★ accounts carry most of the weight.** Of 1,813 in-scope accounts, the 210 five-star store reviews (11.6%) carry 76.6% of the total weight; the 1,363 one- and two-star reviews (75.2%) carry 4.5%.
- **App Store reviews get Play Store weights.** The App Store rating mix was not collected (286 in-scope accounts, 23.1% of the weight).
- **Unrated sources keep weight 1.** Complaint-site, Reddit, YouTube and UC-page accounts (108 in scope, 8.1% of the weight) each count about as much as 24 one-star store reviews.
- **Only opportunity reach is reweighted.** Return-signal counts, the eight questions, segment tables and severity use raw counts.
- **The sensitivity analysis does not vary it.** Its 2,000 draws move closeness and controllability only.
- **It cannot correct for customers who lapse silently.** It rebalances people who wrote, by star rating; people who never wrote are reached only through the proxies on the Bias page and primary research.

## Data policy

- **Not committed:** raw collections (unscrubbed text), Reddit pages and files, processed working files, and the hand-labelling workbook.
- **Committed:** only the public bundles (`data/public/`, `public/data/`). They contain scrubbed text with **all Reddit text withheld** pending a review of Reddit's data-use terms; only links, dates and engine labels are kept.
- Reviews are self-reported experiences, not verified facts. Shares describe what people write about, not UC-wide dissatisfaction or retention.

## Live AI on the public deployment

"Run it live" and "Ask the evidence" call Gemini (Groq as failover) only when `AI_DEMO_ENABLED=true`, and only for requests coming from the site's own pages. Usage limits come from one of two sources:

- **Shared store** (Upstash / Vercel KV): exact global limits; fails closed if the store is unreachable.
- **No store**, with `AI_DEMO_ALLOW_WITHOUT_STORE=true`: best-effort limits kept in each server instance's memory (defaults: 200 AI runs per visitor per day, 200 calls and $1 per instance per day; override with `DEMO_*` variables). They reset when Vercel starts a new instance (a cold start) and are not shared between instances, so the **hard cap is the provider-side quota on the API key** (for example, a daily request limit on the Gemini key in Google Cloud). The public deployment runs this way, without a shared store. If `KV_REST_API_URL`/`KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN`) are set, the shared-store path switches on automatically.

Without either, live AI is refused and a labelled rule-based fallback answers. See `.env.example`.
