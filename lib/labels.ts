export const SOURCE_LABEL: Record<string, string> = {
  google_play: "Google Play",
  app_store: "App Store",
  consumer_complaints_in: "ConsumerComplaints.in",
  uc_public_reviews_page: "UC public reviews page",
  uc_category_page: "UC category page (first-party)",
  reddit: "Reddit",
  reddit_paraphrase: "Reddit (paraphrase file)",
  youtube: "YouTube",
};

const L: Record<string, string> = {
  // category
  category: "Service category", ac_appliance_repair: "AC & appliance repair", cleaning: "Cleaning", plumbing: "Plumbing", electrician: "Electrician", carpentry: "Carpentry",
  pest_control: "Pest control", painting_waterproofing: "Painting & waterproofing", salon_women: "Salon (women)", salon_men: "Salon (men)",
  spa_massage: "Spa & massage", water_purifier_native: "Water purifier (Native)", smart_lock_native: "Smart lock (Native)",
  instahelp_househelp: "InstaHelp / house help", multiple: "Multiple", unknown: "Unknown",
  // stage
  need_trigger: "Need arises", search_and_choice: "Search & choice", booking_and_scheduling: "Booking & scheduling", pre_visit: "Before the visit", inspection_and_quote: "Inspection & quote",
  service_delivery: "During the job", payment_and_closure: "Payment & closure", post_service_aftercare: "After the job", next_need: "Next need", general_relationship: "Overall relationship",
  // usage
  first_time: "First time", repeat_user: "Repeat user", long_time_user: "Long-time user",
  // return
  has_returned: "Has returned", intends_to_return: "Intends to return", will_not_return: "Says they won't return", has_switched: "Says they switched", uncertain: "Uncertain", not_stated: "Not stated",
  // drivers
  service_quality_failure: "Job quality failed", professional_conduct: "Professional's conduct", damage_or_safety: "Damage or safety",
  aftercare_or_warranty_friction: "Aftercare / warranty friction", support_or_refund_friction: "Support / refund friction",
  price_or_value_perception: "Price / value perception", diagnosis_or_quote_distrust: "Doubts the diagnosis / quote", availability_or_slot: "No slot / availability", app_or_booking_friction: "App or booking friction",
  went_direct_to_professional: "Went direct to the professional", local_alternative_easier: "Local option easier", need_did_not_recur: "Need didn't recur",
  did_not_think_of_uc: "Didn't think of UC", did_not_know_uc_offers_it: "Didn't know UC offers it", positive_experience_reason: "Good experience",
  trusted_professional_continuity: "Trusted professional", other: "Other", none: "None stated",
  // alternatives
  same_professional_offline: "Same pro, off-app", local_provider: "Local provider", society_or_whatsapp_group: "Society / WhatsApp group",
  building_staff: "Building staff", family_or_neighbour: "Family / neighbour", other_platform: "Other platform", diy: "Do it themselves", none_mentioned: "None mentioned",
  uses_or_used: "Uses / used", will_use: "Will use", compared_only: "Compared only", not_applicable: "—",
  // trigger
  breakdown_or_urgent: "Breakdown / urgent", seasonal: "Seasonal", life_event: "Life event", routine_or_planned: "Routine / planned", grooming_routine: "Grooming routine",
  // expectation
  result_should_last: "Result should last", warranty_or_redo_honoured: "Warranty / redo honoured", follow_up_or_check: "Follow-up or check",
  same_professional_next_time: "Same professional next time", reminder_when_due: "Reminder when due", transparent_bill: "Transparent bill", none_stated: "None stated",
  // household / channel
  family_with_children: "Family with children", elderly_in_home: "Elderly at home", working_professional_household: "Working household", tenant: "Tenant", owner: "Owner",
  pet_owner: "Pet owner", single_or_bachelor: "Single / bachelor", friend_or_family_referral: "Friend / family referral", online_ad: "Online ad", search_engine: "Search engine",
  society_or_workplace: "Society / workplace",
  // funnel
  non_empty: "Non-empty text", exact_dedup: "Exact duplicates", near_dedup: "Near-duplicates", min_length: "Minimum length", time_window: "Time window (36 months)",
  // sheet stages
  not_matched_by_prefilter: "Eligible · no keyword match", candidate_awaiting_ai: "Candidate · awaiting AI", ai_not_relevant: "AI: not relevant", ai_relevant_instahelp_excluded: "AI: relevant · InstaHelp (excluded)", ai_relevant_in_scope: "AI: relevant · in scope",
  dropped_exact_duplicate: "Dropped · exact duplicate", dropped_near_duplicate: "Dropped · near-duplicate", dropped_too_short: "Dropped · too short", dropped_outside_window: "Dropped · older than 36 months", dropped_empty: "Dropped · empty",
  returner: "Says they came back or will", non_returner: "Says they won't return or switched",
  // dimensions
  city: "City", household_cue: "Household", discovery_channel: "How they found UC", usage_history: "Usage history", primary_driver: "Main reason", return_signal: "Return signal", alternative_used: "Alternative", alternative_relation: "Relation to alternative", journey_stage: "Journey stage", post_service_expectation: "Expectation after the job", metric_impact: "Effect on next booking", relevant: "Relevant", nothing_went_wrong: "Nothing went wrong", confidence: "AI confidence",
  repeat_or_return: "Repeat / return", alternatives: "Alternatives", aftercare: "Aftercare", same_professional: "Same professional", category_breadth: "Category breadth",
  // loyalty pass (lp-1.0)
  specific_professional: "The professional", platform: "Urban Company", both: "Both", none_expressed: "Not expressed",
  positive: "Positive", negative: "Negative", mixed: "Mixed", neutral: "Neutral",
  professional_trust: "Trust in the professional", personalization: "Understood what I wanted", result_quality: "Quality of the result", punctuality_reliability: "On time, reliable",
  convenience_at_home: "Convenience at home", durability_of_result: "Result lasted", emotional_comfort: "Made me feel at ease", hygiene_safety: "Hygiene & safety", extra_mile: "Went the extra mile",
  value_for_money: "Value for money", platform_features: "App, rebooking or support",
  quality_failure: "Poor result", conduct_or_attitude: "Conduct or attitude", hygiene_or_product: "Hygiene or products", lateness_or_no_show: "Late or no-show", upsell_or_extra_charge: "Upsell or extra charge",
  platform_assignment_or_cancellation: "Reassigned or cancelled by UC", support_or_refund: "Support or refund", price_too_high: "Price too high",
  platform_assigned: "Assigned by UC", chose_on_platform: "Chose on UC", instagram_or_social: "Instagram / social", word_of_mouth: "Word of mouth", salon_or_studio: "Salon or studio",
  wedding_or_festive: "Wedding / festive", party_or_event: "Party / event", routine_grooming: "Routine grooming", home_service_non_beauty: "Non-beauty home service",
  first_party: "UC's own pages", store: "App stores", independent: "Independent",
  // impact
  blocks_next_booking: "Blocks next booking", weakens_next_booking: "Weakens next booking", supports_next_booking: "Supports next booking", unclear: "Unclear",
};
/** Evidence explorer link that shows exactly these records (the explorer reads ?ids=a,b,c). */
export const exploreIds = (ids: string[]) => `/explore?ids=${ids.map(encodeURIComponent).join(",")}`;
// One line used wherever a quote check is shown (9 Dec 2026).
export const QUOTE_CAVEAT = "A verified quote proves the words are in the source text, not that the labels are right; the golden set measures label accuracy.";
export const label = (k: string | null | undefined) => (k == null ? "—" : L[k] ?? k.replace(/_/g, " "));
export const STAGE_ORDER = ["need_trigger", "search_and_choice", "booking_and_scheduling", "pre_visit", "inspection_and_quote", "service_delivery", "payment_and_closure", "post_service_aftercare", "next_need", "general_relationship"];
