# Urban Company Discovery Engine: an AI discovery engine for 90-day repeat bookings

**Live:** https://urbancompany-discovery-engine.vercel.app/

**Question:** why do Urban Company customers book another home service within 90 days of a completed booking, or not, *even when nothing went wrong*?

This is an independent student research project for a product-management programme. It is **not affiliated with or endorsed by Urban Company** and uses public data only. It never accesses the Urban Company app or any logged-in page.

## What it does

1. **Collects** public feedback: Google Play and App Store reviews, ConsumerComplaints.in listings, Reddit threads saved by hand, an external Reddit research file, and YouTube comments (official API).
2. **Cleans** it: PII scrubbing (phones, emails, PIN codes, addresses, booking ids, professionals' names), exact and near-duplicate removal, a minimum length and a 36-month window. Every dropped record is counted.
3. **Pre-filters** with a transparent keyword lexicon, plus a random control sample of non-matches to measure what the keywords miss.
4. **Codes** each record with Gemini against a closed 21-field codebook (`pipeline/codebook.json`). A validator rejects values outside the codebook and checks that every evidence quote appears verbatim in the source text.
5. **Scores** opportunity areas on a metric tree for the 90-day repeat rate. Score = reach (reweighted to the real rating mix) × severity × closeness to the return event × customer-side controllability × evidence confidence, followed by 2,000-draw sensitivity analysis.
6. **Validates** against a golden set the Fellow labels by hand and blind, and logs every AI output rejected or corrected.

The web app shows all of it:

| Group | Pages |
|---|---|
| Findings | Overview, the brief's 8 questions, opportunities with adjustable weights, returners vs non-returners, journey heatmap |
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

## Data policy

- **Not committed:** raw collections (unscrubbed text), Reddit pages and files, processed working files, and the hand-labelling workbook.
- **Committed:** only the public bundles (`data/public/`, `public/data/`). They contain scrubbed text with **all Reddit text withheld** pending a review of Reddit's data-use terms; only links, dates and engine labels are kept.
- Reviews are self-reported experiences, not verified facts. Shares describe what people write about, not UC-wide dissatisfaction or retention.

## Live AI on the public deployment

"Run it live" and "Ask the evidence" call Gemini (Groq as failover) only when `AI_DEMO_ENABLED=true`, and only for requests coming from the site's own pages. Usage limits come from one of two sources:

- **Shared store** (Upstash / Vercel KV): exact global limits; fails closed if the store is unreachable.
- **No store**, with `AI_DEMO_ALLOW_WITHOUT_STORE=true`: best-effort limits kept in each server instance's memory (defaults: 200 AI runs per visitor per day, 200 calls and $1 per instance per day; override with `DEMO_*` variables). They reset when Vercel starts a new instance, so the **hard cap is the provider-side quota on the API key** (for example, a daily request limit on the Gemini key in Google Cloud).

Without either, live AI is refused and a labelled rule-based fallback answers. See `.env.example`.
