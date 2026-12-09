// Computed synthesis for the web app. Every number is derived from coded records; nothing is hand-written.
const STOP = new Set("a an the and or of to for in on at by with from is are was were be been it its their them they this that these those as not no more better proper clear clearer option options service services customer customers uc urban company app need needs needed want wants have has had get getting should would could can will just very".split(" "));
const tokens = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ""));
const jac = (a, b) => { if (!a.size || !b.size) return 0; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };

// Greedy clustering of short free-text strings (unmet needs, pain points) by token overlap.
export function clusterTexts(items, { threshold = 0.34, min = 1, limit = 12 } = {}) {
  const clusters = [];
  for (const it of items) {
    const t = new Set(tokens(it.text));
    if (!t.size) continue;
    let best = null, bestS = 0;
    for (const c of clusters) { const s = jac(t, c.tok); if (s > bestS) { bestS = s; best = c; } }
    if (best && bestS >= threshold) { best.members.push(it); for (const x of t) best.tok.add(x); }
    else clusters.push({ tok: t, members: [it] });
  }
  return clusters
    .map((c) => {
      const texts = c.members.map((m) => m.text);
      const label = texts.sort((a, b) => a.length - b.length)[Math.floor(texts.length / 3)] || texts[0];
      return { label, n: c.members.length, sources: [...new Set(c.members.map((m) => m.source))], ids: c.members.map((m) => m.id).slice(0, 25) };
    })
    .filter((c) => c.n >= min)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit);
}

const quoteOf = (r) => ({ id: r.id, source: r.source, url: r.url ?? null, date: r.date ?? null, rating: r.rating ?? null, quote: r.ai.evidence_quote, category: r.ai.category, driver: r.ai.primary_driver, impact: r.ai.metric_impact, paraphrase: r.text_type === "analyst_paraphrase" });
const IMPACT_RANK = { blocks_next_booking: 3, weakens_next_booking: 2, supports_next_booking: 1, unclear: 0 };
export function topQuotes(rows, n = 4, pref = () => 0) {
  // Prefer grounded, confident, decision-relevant accounts, then diversify by source.
  // customer verbatim before analyst paraphrase
  const sorted = rows.filter((r) => r.ai.grounded).sort((a, b) => (a.text_type === "analyst_paraphrase") - (b.text_type === "analyst_paraphrase") || pref(b) - pref(a) || (IMPACT_RANK[b.ai.metric_impact] ?? 0) - (IMPACT_RANK[a.ai.metric_impact] ?? 0) || (b.ai.confidence ?? 0) - (a.ai.confidence ?? 0));
  const out = [], seenSrc = new Map();
  for (const r of sorted) { const k = seenSrc.get(r.source) || 0; if (k >= Math.ceil(n / 2)) continue; seenSrc.set(r.source, k + 1); out.push(quoteOf(r)); if (out.length >= n) break; }
  if (out.length < n) for (const r of sorted) { if (out.length >= n) break; if (!out.find((o) => o.id === r.id)) out.push(quoteOf(r)); }
  return out;
}
const count = (arr, f) => arr.reduce((a, r) => { const k = f(r); a[k] = (a[k] || 0) + 1; return a; }, {});
const pct = (n, d) => (d ? +(100 * n / d).toFixed(1) : 0);
const strength = (n, nSources) => (n >= 30 && nSources >= 2 ? "strong" : n >= 10 ? "moderate" : "thin");
const top = (c, drop = []) => Object.entries(c).filter(([k]) => !drop.includes(k)).sort((a, b) => b[1] - a[1]);
const NONE = ["none", "none_stated", "none_mentioned", "unknown", "not_stated", "n/a", "not_applicable"];

// Evidence that cuts against an area (9 Dec 2026): accounts in the same area where the person says they came back or
// will, or whose account the AI coded as supporting a next booking. The reason was present, yet did not stop them.
const RET_SIGNALS = ["has_returned", "intends_to_return"];
const cutsAgainst = (r) => RET_SIGNALS.includes(r.ai.return_signal) || r.ai.metric_impact === "supports_next_booking";

export function areaDrilldown(areas, inScope) {
  return Object.fromEntries(areas.map((A) => {
    const m = inScope.filter((r) => A.drivers.includes(r.ai.primary_driver));
    const contra = m.filter(cutsAgainst);
    return [A.id, {
      n: m.length,
      by_stage: count(m, (r) => r.ai.journey_stage), by_category: count(m, (r) => r.ai.category), by_source: count(m, (r) => r.source),
      by_return_signal: count(m, (r) => r.ai.return_signal), nothing_went_wrong: m.filter((r) => r.ai.nothing_went_wrong).length,
      unmet_needs: clusterTexts(m.filter((r) => r.ai.unmet_need && !/^none/i.test(r.ai.unmet_need)).map((r) => ({ id: r.id, source: r.source, text: r.ai.unmet_need })), { limit: 6 }),
      by_driver: count(m, (r) => r.ai.primary_driver),
      quotes: topQuotes(m.filter((r) => !cutsAgainst(r)), 5),
      contra: { n: contra.length, by_return_signal: count(contra, (r) => r.ai.return_signal), ids: contra.map((r) => r.id).slice(0, 60), quotes: topQuotes(contra, 4) },
    }];
  }));
}

// ---- Default Gap lens (post-hoc, 9 Dec 2026) ----
// The MVP's problem is the Default Gap: at the next household need, the customer does not think of Urban Company
// first. The codebook was fixed before that problem was defined, so it has no Default Gap field. This lens is built
// after the fact from existing labels only (no new AI coding). Nearest opportunity areas: OA4, OA5, OA6 and OA3.
const KNOWN_PERSON = ["same_professional_offline", "local_provider", "society_or_whatsapp_group", "building_staff", "family_or_neighbour"];
const GAP_DRIVERS = ["did_not_think_of_uc", "did_not_know_uc_offers_it", "local_alternative_easier", "went_direct_to_professional", "need_did_not_recur"];
export function defaultGapLens(inScope) {
  const usesAny = (r) => r.ai.alternative_used !== "none_mentioned" && ["uses_or_used", "will_use"].includes(r.ai.alternative_relation);
  const usesKnown = (r) => usesAny(r) && KNOWN_PERSON.includes(r.ai.alternative_used);
  const gapReason = (r) => GAP_DRIVERS.includes(r.ai.primary_driver);
  const wentElsewhere = (r) => usesAny(r) || gapReason(r) || r.ai.return_signal === "has_switched";
  const nww = (r) => !!r.ai.nothing_went_wrong;
  const nextNeed = inScope.filter((r) => r.ai.journey_stage === "next_need");
  const nnElsewhere = nextNeed.filter(wentElsewhere);
  // a lens match: nothing went wrong with the UC job, AND a need went (or will go) elsewhere for a Default Gap reason,
  // to a known local person, or by a stated switch
  const core = inScope.filter((r) => nww(r) && (gapReason(r) || usesKnown(r) || r.ai.return_signal === "has_switched" || (r.ai.journey_stage === "next_need" && usesAny(r))));
  // cuts the other way: the next need came back to UC
  const contra = nextNeed.filter((r) => RET_SIGNALS.includes(r.ai.return_signal));
  const ids = (rows) => rows.map((r) => r.id).slice(0, 60);
  const sig = (rows) => ({ n: rows.length, nothing_went_wrong: rows.filter(nww).length, ids: ids(rows) });
  return {
    n_in_scope: inScope.length,
    nearest_areas: ["OA4", "OA5", "OA6", "OA3"],
    funnel: {
      next_need: sig(nextNeed),
      next_need_elsewhere: sig(nnElsewhere),
    },
    signals: {
      ...Object.fromEntries(GAP_DRIVERS.map((d) => [d, sig(inScope.filter((r) => r.ai.primary_driver === d))])),
      known_person: sig(inScope.filter(usesKnown)),
      nothing_went_wrong: sig(inScope.filter(nww)),
    },
    core: { n: core.length, ids: ids(core), by_driver: count(core, (r) => r.ai.primary_driver), quotes: topQuotes(core, 4) },
    contra: { n: contra.length, ids: ids(contra), quotes: topQuotes(contra, 3) },
  };
}

export function stageCards(inScope, stageOrder) {
  return stageOrder.map((s) => {
    const m = inScope.filter((r) => r.ai.journey_stage === s);
    return {
      stage: s, n: m.length,
      blocks_pct: pct(m.filter((r) => r.ai.metric_impact === "blocks_next_booking").length, m.length),
      expectations: top(count(m, (r) => r.ai.post_service_expectation), NONE).slice(0, 3),
      pain_points: clusterTexts(m.filter((r) => r.ai.pain_point && !/^none/i.test(r.ai.pain_point)).map((r) => ({ id: r.id, source: r.source, text: r.ai.pain_point })), { limit: 3 }),
      quote: topQuotes(m, 1)[0] ?? null,
    };
  });
}

export function segments(inScope) {
  const RET = ["has_returned", "intends_to_return"], NON = ["will_not_return", "has_switched"];
  const dims = {
    category: (r) => r.ai.category,
    city: (r) => (r.ai.city && r.ai.city !== "unknown" ? r.ai.city : r.city_meta || "unknown"),
    household_cue: (r) => r.ai.household_cue,
    discovery_channel: (r) => r.ai.discovery_channel,
    usage_history: (r) => r.ai.usage_history,
  };
  return Object.fromEntries(Object.entries(dims).map(([d, f]) => {
    const groups = {};
    for (const r of inScope) (groups[f(r)] ||= []).push(r);
    const known = inScope.filter((r) => !["unknown"].includes(f(r))).length;
    const rows = Object.entries(groups).map(([k, g]) => ({
      value: k, n: g.length,
      returner_pct: pct(g.filter((r) => RET.includes(r.ai.return_signal)).length, g.length),
      non_returner_pct: pct(g.filter((r) => NON.includes(r.ai.return_signal)).length, g.length),
      nothing_went_wrong_pct: pct(g.filter((r) => r.ai.nothing_went_wrong).length, g.length),
      top_drivers: top(count(g, (r) => r.ai.primary_driver), ["none"]).slice(0, 3),
    })).sort((a, b) => b.n - a.n);
    return [d, { coverage_pct: pct(known, inScope.length), known, rows }];
  }));
}

export function questions(inScope, rc, alternatives) {
  const RET = ["has_returned", "intends_to_return"], NON = ["will_not_return", "has_switched"];
  const srcCount = (rows) => new Set(rows.map((r) => r.source)).size;
  const mk = (id, q, rows, dist, headline, extra = {}) => ({ id, question: q, n: rows.length, n_sources: srcCount(rows), strength: strength(rows.length, srcCount(rows)), distribution: dist, headline, quotes: topQuotes(rows, 4), ...extra });

  const exp = inScope.filter((r) => !NONE.includes(r.ai.post_service_expectation));
  const expD = top(count(exp, (r) => r.ai.post_service_expectation));
  const trig = inScope.filter((r) => !NONE.includes(r.ai.need_trigger));
  const trigD = top(count(trig, (r) => r.ai.need_trigger));
  const alt = inScope.filter((r) => r.ai.alternative_used !== "none_mentioned" && ["uses_or_used", "will_use"].includes(r.ai.alternative_relation));
  const altD = top(count(alt, (r) => r.ai.alternative_used));
  const altAll = inScope.filter((r) => r.ai.alternative_used !== "none_mentioned");
  const altAllD = top(count(altAll, (r) => `${r.ai.alternative_used}|${r.ai.alternative_relation}`));
  const ret = inScope.filter((r) => RET.includes(r.ai.return_signal)), non = inScope.filter((r) => NON.includes(r.ai.return_signal));
  const words = [...ret, ...non];
  const cat = inScope.filter((r) => r.ai.category !== "unknown");
  const needs = clusterTexts(inScope.filter((r) => r.ai.unmet_need && !/^none/i.test(r.ai.unmet_need)).map((r) => ({ id: r.id, source: r.source, text: r.ai.unmet_need })), { limit: 10 });
  const consistent = needs.filter((c) => c.sources.length >= 2);
  const lead = (d, total) => (d.length ? `${d[0][0]}|${d[0][1]}|${total}` : "");

  return [
    mk("q1", "What do customers expect once a booking is complete?", exp, expD, lead(expD, exp.length)),
    mk("q2", "How do they decide that a home service is needed, and when?", trig, trigD, lead(trigD, trig.length)),
    mk("q3", "Who or what do they turn to when they need the same kind of service again, or a different one?", alt, altD, lead(altD, alt.length)),
    mk("q4", "How do customers describe why they did or did not book again, in their own words?", words, top(count(words, (r) => `${RET.includes(r.ai.return_signal) ? "returner" : "non_returner"}|${r.ai.primary_driver}`), []).filter(([k]) => !k.endsWith("|none")).slice(0, 8), "", { returners: ret.length, non_returners: non.length, quotes_returners: topQuotes(ret, 3), quotes_non_returners: topQuotes(non, 3) }),
    mk("q5", "What do they do outside the app: local providers, neighbours, family, WhatsApp groups?", altAll, altAllD, lead(altAllD, altAll.length)),
    mk("q6", "What separates customers who return from customers who do not, in their own accounts?", words, rc.by_driver.filter((x) => !NONE.includes(x.value)).slice(0, 6).map((x) => [x.value, +(x.returners_pct - x.non_returners_pct).toFixed(1)]), ""),
    mk("q7", "How do these patterns differ by service category, city, household type and how the customer first found UC?", cat, top(count(cat, (r) => r.ai.category)).slice(0, 8), ""),
    mk("q8", "What unmet needs emerge consistently across conversations?", inScope.filter((r) => r.ai.unmet_need && !/^none/i.test(r.ai.unmet_need)), needs.map((c) => [c.label, c.n]), "", { clusters: needs, consistent_clusters: consistent.length }),
  ];
}

export function sourceYield(funnel, dropped, candidates, coded, inScopeIds) {
  const raw = funnel.raw_unique_by_source;
  return Object.keys(raw).map((s) => {
    const d = dropped.filter((r) => r.source === s);
    const c = candidates.filter((r) => r.source === s);
    const k = coded.filter((r) => r.source === s);
    const rel = k.filter((r) => r.ai.relevant);
    const ins = k.filter((r) => inScopeIds.has(r.id));
    const eligible = funnel.steps.at(-1).by_source_after[s] || 0;
    return { source: s, raw: raw[s], dropped: d.length, dropped_by_reason: count(d, (r) => r.reason), eligible, candidates: c.length, coded: k.length, relevant: rel.length, in_scope: ins.length, yield_pct: pct(ins.length, k.length) };
  });
}

// ---- Beauty & loyalty lens (loyalty pass lp-1.0) ----
// Evidence groups are kept apart: first_party = UC's own pages (UC chooses what appears), store = app-store reviews,
// independent = Reddit, Reddit research file, YouTube, complaint site.
export function loyaltySynthesis(L, coded) {
  const role = (s) => (["uc_category_page", "uc_public_reviews_page"].includes(s) ? "first_party" : ["google_play", "app_store"].includes(s) ? "store" : "independent");
  const byId = new Map(coded.map((r) => [r.id, r]));
  // beauty = salon/spa category, UC's makeup pages, or a beauty keyword match the loyalty pass did not code as a non-beauty home service
  const isBeauty = (v, c) => v.why.includes("beauty_category") || c.source === "uc_category_page" || (v.why.some((w) => w.startsWith("beauty")) && v.occasion !== "home_service_non_beauty");
  const rows = Object.entries(L).filter(([, v]) => v.status && v.status.startsWith("valid")).map(([id, v]) => { const c = byId.get(id); return c ? { id, v, c, role: role(c.source), beauty: isBeauty(v, c) } : null; }).filter(Boolean);
  const cnt = (arr, f) => arr.reduce((a, r) => { for (const k of [].concat(f(r))) a[k] = (a[k] || 0) + 1; return a; }, {});
  const quote = (r) => ({ id: r.id, source: r.c.source, url: r.c.url ?? null, date: r.c.date ?? null, rating: r.c.rating ?? null, quote: r.v.evidence_quote, category: r.c.ai.category, driver: r.c.ai.primary_driver, impact: r.c.ai.metric_impact, paraphrase: r.c.text_type === "analyst_paraphrase" });
  const pick = (arr, n) => arr.filter((r) => r.v.grounded).sort((a, b) => (b.v.confidence ?? 0) - (a.v.confidence ?? 0)).slice(0, n).map(quote);
  const group = (arr) => {
    const pos = arr.filter((r) => ["positive", "mixed"].includes(r.v.sentiment)), neg = arr.filter((r) => ["negative", "mixed"].includes(r.v.sentiment));
    return { n: arr.length, sentiment: cnt(arr, (r) => r.v.sentiment), n_pos: pos.length, n_neg: neg.length, positive_drivers: cnt(pos, (r) => r.v.positive_drivers), negative_drivers: cnt(neg, (r) => r.v.negative_drivers), loyalty_object: cnt(arr, (r) => r.v.loyalty_object), names_professional: arr.filter((r) => r.v.names_or_addresses_professional).length, same_professional_again: arr.filter((r) => r.v.same_professional_again === "wants_or_rebooks").length, off_platform: arr.filter((r) => r.v.off_platform_signal).length, found_via: cnt(arr, (r) => r.v.how_professional_found), occasion: cnt(arr, (r) => r.v.occasion) };
  };
  const beauty = rows.filter((r) => r.beauty);
  const loyal = rows.filter((r) => r.v.loyalty_object !== "none_expressed");
  const RET = ["has_returned", "intends_to_return"];
  const P = rows.filter((r) => r.v.sentiment === "positive"), N = rows.filter((r) => r.v.sentiment === "negative");
  return {
    version: "lp-1.0", coded: rows.length, beauty_n: beauty.length,
    beauty_by_group: { first_party: group(beauty.filter((r) => r.role === "first_party")), store: group(beauty.filter((r) => r.role === "store")), independent: group(beauty.filter((r) => r.role === "independent")) },
    loyalty_lens: {
      beauty: cnt(loyal.filter((r) => r.beauty), (r) => r.v.loyalty_object), non_beauty: cnt(loyal.filter((r) => !r.beauty), (r) => r.v.loyalty_object),
      first_party: cnt(loyal.filter((r) => r.role === "first_party"), (r) => r.v.loyalty_object), store: cnt(loyal.filter((r) => r.role === "store"), (r) => r.v.loyalty_object), independent: cnt(loyal.filter((r) => r.role === "independent"), (r) => r.v.loyalty_object),
      returners: cnt(rows.filter((r) => RET.includes(r.c.ai.return_signal)), (r) => r.v.loyalty_object),
    },
    names_professional: { positive_pct: P.length ? +(100 * P.filter((r) => r.v.names_or_addresses_professional).length / P.length).toFixed(1) : 0, n_positive: P.length, negative_pct: N.length ? +(100 * N.filter((r) => r.v.names_or_addresses_professional).length / N.length).toFixed(1) : 0, n_negative: N.length },
    quotes: (() => {
      // each quote appears once across the four lists; beauty accounts lead the professional-loyalty list (one per evidence group first)
      const used = new Set();
      const take = (arr, n) => { const out = pick(arr.filter((r) => !used.has(r.id)), n); out.forEach((q) => used.add(q.id)); return out; };
      const proLoyal = (r) => ["specific_professional", "both"].includes(r.v.loyalty_object) && r.v.sentiment !== "negative";
      const blocked = take(rows.filter((r) => r.v.same_professional_again === "wants_or_rebooks" && ["negative", "mixed"].includes(r.v.sentiment)), 3);
      const professional = [...take(beauty.filter((r) => proLoyal(r) && r.role === "first_party"), 2), ...take(beauty.filter((r) => proLoyal(r) && r.role !== "first_party"), 2)];
      if (professional.length < 4) professional.push(...take(rows.filter(proLoyal), 4 - professional.length));
      return {
        professional_loyalty: professional,
        platform_loyalty: take(rows.filter((r) => r.v.loyalty_object === "platform" && r.v.sentiment !== "negative"), 3),
        beauty_platform_frustration: take(beauty.filter((r) => ["salon_women", "salon_men", "spa_massage"].includes(r.c.ai.category) && r.v.negative_drivers.includes("platform_assignment_or_cancellation")), 3),
        same_professional_blocked: blocked,
      };
    })(),
  };
}
