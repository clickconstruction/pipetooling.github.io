/** `app_settings.key` — org-wide Job Parts Tally floor on Mercury `posted_at` (YYYY-MM-DD, Chicago day). Empty = no filter. */
export const APP_SETTINGS_KEY_JOB_TALLY_MIN_POSTED_YMD = 'job_tally_min_posted_ymd' as const

/** `app_settings.key` — 'true' in `value_text` hides dev-role staff transactions in the Stale tally follow-up (list + banner count) for everyone. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_HIDE_DEV_TALLY_TRANSACTIONS = 'hide_dev_tally_transactions' as const

/**
 * `app_settings.key` — 'true' in `value_text` lets the nightly `owner-confirm-nightly` edge function save the
 * appraisal roll's owner of record on every GC job with no owner, hours or not (v2.3747), as *from the roll ·
 * unconfirmed* (owner of record decision 5, v2.3450). Off on day one. Master + dev write (key-scoped UPDATE
 * policy); all authenticated read. @see `src/lib/ownerAutoConfirmSetting.ts`
 */
export const APP_SETTINGS_KEY_OWNER_AUTO_CONFIRM_FROM_ROLL_V1 = 'owner_auto_confirm_from_roll_v1' as const

/**
 * Where files go (punch list #211, 2026-10-29), Documents → Where files go: the four rows the office sets about a job's
 * Drive folders. Written only through the `job-drive-folders` function's `set` verb (the office roles, the service role
 * writes, so no key-scoped policy); all authenticated read. The rules and the parsers live in
 * `supabase/functions/_shared/whereFilesGo.ts` (`src/lib/documents/folderName.ts` re-exports them), whose own copies of
 * these four strings `folderName.test.ts` holds equal to the constants here.
 */
/** `value_text` — the Drive folder id of the jobs root the app makes job and bid folders under; empty = the functions' `DRIVE_JOBS_FOLDER_ID` env. */
export const APP_SETTINGS_KEY_DRIVE_JOBS_ROOT_FOLDER_ID = 'drive_jobs_root_folder_id' as const
/** `value_text` — a JSON list of a job folder's pieces in order (`number`, `name`, `customer`, `address`, `year`); missing = `["number","name"]`. */
export const APP_SETTINGS_KEY_DRIVE_JOB_FOLDER_PATTERN = 'drive_job_folder_pattern' as const
/** `value_text` — a JSON list of a bid folder's pieces in order (`project`, `number`, `customer`, `address`, `year`); missing = `["project"]`. */
export const APP_SETTINGS_KEY_DRIVE_BID_FOLDER_PATTERN = 'drive_bid_folder_pattern' as const
/** `value_text` — `upfront` (every folder when the job's is made) or `as-needed` (each when something first lands in it); missing = upfront. */
export const APP_SETTINGS_KEY_DRIVE_FOLDERS_MADE = 'drive_folders_made' as const
/** `value_text` — the Drive folder id of the company's papers, listed on Documents → Company and filled by its Upload press; missing = no folder yet. */
export const APP_SETTINGS_KEY_DRIVE_COMPANY_FOLDER_ID = 'drive_company_folder_id' as const
/** `value_text` — the Drive folder the people's files go under (a person's evidence, filed by `hr-evidence-drive` as People › <person> › <day · title>); missing = no folder yet. */
export const APP_SETTINGS_KEY_DRIVE_PEOPLE_FOLDER_ID = 'drive_people_folder_id' as const
/** `value_text` — the Drive folder the machines' folders go under (a machine's check photos, filed by `photo-save` as PipeTooling Fleet › <unit · make model>; punch list #270); missing = no folder yet. */
export const APP_SETTINGS_KEY_DRIVE_FLEET_ROOT_FOLDER_ID = 'drive_fleet_root_folder_id' as const
/** `value_text` — the Drive folder a task card's photos go under (`photo-save`, punch list #273: one folder per card, a roadmap card's under its roadmap and stage); missing = no folder yet. */
export const APP_SETTINGS_KEY_DRIVE_TASKS_FOLDER_ID = 'drive_tasks_folder_id' as const

/**
 * JSON in `value_text`: `LineBudgetSettings` (punch list #234 PR 1b, v2.6656) — the split a typed line takes per stage kind, the
 * burdened cost rate and the target margin, saved from Settings → Jobs & billing → Line budgets. Master + dev write (a key-scoped
 * UPDATE policy); all authenticated read. @see `src/lib/jobs/lineBudgetSettingsStore.ts`
 */
export const APP_SETTINGS_KEY_LINE_BUDGET_SETTINGS_V1 = 'line_budget_settings_v1' as const

/**
 * JSON in `value_text`: `{ sharePct, period: 'month', paidAt: 'office_signoff' }` (punch list #234 PR 4, v2.6666) — the share
 * of the labor kept a superintendent is paid, on the owner's calls of 2026-11-07. Master + dev write (a key-scoped UPDATE
 * policy); the scoreboard's function reads it. @see `src/lib/people/superintendentScores.ts`
 */
export const APP_SETTINGS_KEY_SUPERINTENDENT_BONUS_V1 = 'superintendent_bonus_v1' as const
/** The share, 0–100, from the row's JSON; 10 when the row is missing or broken. */
export function parseSuperintendentBonusShare(valueText: string | null | undefined): number {
  try {
    const n = Number((JSON.parse(valueText ?? '') as { sharePct?: unknown }).sharePct)
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 10
  } catch {
    return 10
  }
}

/** JSON map in `value_text`: Mercury kind → `{ nickname, color }` for Jobs → Bank Payments. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BANK_PAYMENTS_KIND_BADGES = 'bank_payments_kind_badges_v1' as const

/**
 * JSON in `value_text`: `BankingSortingConfigV1` — Mercury filter for Jobs → Stages → Accounts Receivable
 * (kinds, accounts, debit cards, start date, exclusions). Dev writes; all authenticated read.
 */
export const APP_SETTINGS_KEY_BANK_PAYMENTS_SORTING_CONFIG = 'bank_payments_sorting_config_v1' as const

/** E.164 or free-form digits in `value_text` — dispatch phone for subcontractor Collect Payment step 2. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_FIELD_DISPATCH_PHONE = 'field_dispatch_phone_v1' as const

/**
 * JSON in `value_text`: `MapDefaultViewV1` (center lat/lng, zoom, address label) — org default for `/map` when no fit-bounds. Dev writes; all authenticated read.
 * @see `src/lib/mapDefaultViewSettings.ts`
 */
export const APP_SETTINGS_KEY_MAP_DEFAULT_VIEW_V1 = 'map_default_view_v1' as const

/** Office street address + geocoded coords — anchor for bid "Distance to Office" auto-fill. */
export const APP_SETTINGS_KEY_OFFICE_ADDRESS_V1 = 'office_address_v1' as const

/** UUID of `jobs_ledger.id` for People → Overhead “office job” (non–revenue work bucket). Dev writes; readers use Overhead tab. */
export const APP_SETTINGS_KEY_OVERHEAD_OFFICE_JOB_LEDGER_ID_V1 = 'overhead_office_job_ledger_id_v1' as const
/** Job Summary overhead allocation (v2.3259): JSON `{ smoothDays, carryShare, idleCapDays, openDef }` in `value_text`; absent = the original day-share. Dev-managed. */
export const APP_SETTINGS_KEY_OVERHEAD_ALLOCATION_V1 = 'overhead_allocation_v1' as const

/**
 * JSON in `value_text`: physical invoice footer presets (`v: 2` — builtins/alternate/custom/defaultPresetId).
 * Dev writes via Settings; all authenticated users read (Bill Customer Physical tab).
 */
export const APP_SETTINGS_KEY_PHYSICAL_INVOICE_FOOTER_PRESETS_V1 = 'physical_invoice_footer_presets_v1' as const

/**
 * JSON in `value_text`: `{ plumbing?, electrical? }` sparse overrides vs shipped Stripe footer presets.
 * Dev writes via Settings; all authenticated users read (Bill Customer Stripe tab).
 */
export const APP_SETTINGS_KEY_STRIPE_INVOICE_FOOTER_PRESETS_V1 = 'stripe_invoice_footer_presets_v1' as const

/**
 * JSON in `value_text`: Bill Customer memo presets (`v: 2` — builtins/alternate/custom/defaultPresetId).
 * Dev writes via Settings; all authenticated users read (Bill Customer modal memo fields).
 */
export const APP_SETTINGS_KEY_BILL_CUSTOMER_MEMO_PRESETS_V1 = 'bill_customer_memo_presets_v1' as const

/**
 * JSON in `value_text`: physical invoice issuer block (company, address, contact, tagline, license).
 * Dev writes via Settings; all authenticated users read (physical invoices, AIA, lien tooling).
 */
export const APP_SETTINGS_KEY_PHYSICAL_INVOICE_ISSUER_V1 = 'physical_invoice_issuer_v1' as const

/**
 * JSON in `value_text`: `TestReportSettings` (v2.3298) — the certifier, the letterhead lines and the
 * paper's text for hydrostatic / pinpoint / gas test reports. Office edits on Settings → Jobs, bills and liens;
 * every field falls back to the kernel default (`_shared/testReport.ts`).
 */
export const APP_SETTINGS_KEY_TEST_REPORT_SETTINGS_V1 = 'test_report_settings_v1' as const

/**
 * JSON in `value_text`: `DispatchNoteRequirementsConfigV1` — org-wide per-user schedule-block note
 * requirements (require-note vs skip-note assignee lists). Dispatch staff write via the
 * /schedule-dispatch "Dispatch Settings" modal; all authenticated read.
 * @see `src/lib/dispatchNoteRequirements.ts`
 */
export const APP_SETTINGS_KEY_DISPATCH_NOTE_REQUIREMENT_CONFIG =
  'dispatch_note_requirement_config_v1' as const

/** `value_text` — org default for the bid cover letter Terms & warranty paragraph (used when a bid's Terms box is empty). Blank/missing = built-in DEFAULT_TERMS_AND_WARRANTY. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BID_COVER_LETTER_TERMS_DEFAULT = 'bid_cover_letter_terms_default_v1' as const

/** `value_text` — org default for the bid cover letter Exclusions list (one per line; used when a bid's Exclusions box is empty). Blank/missing = built-in DEFAULT_EXCLUSIONS. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BID_COVER_LETTER_EXCLUSIONS_DEFAULT = 'bid_cover_letter_exclusions_default_v1' as const

/** `value_text` — the cover letter closing paragraph lines (before "Respectfully submitted…"). Blank/missing = built-in DEFAULT_COVER_LETTER_CLOSING. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BID_COVER_LETTER_CLOSING = 'bid_cover_letter_closing_v1' as const
/** Bid Board value rule for packages (v2.2124): 'base_sum' (default) | 'active_star'. */
export const APP_SETTINGS_KEY_BID_BOARD_VALUE_RULE = 'bid_board_value_rule_v1' as const

/** Dollars in `value_num` — default Turnaway trip charge when the client isn't home. NULL/≤0 = not configured. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_TRIP_CHARGE_CLIENT_NOT_HOME = 'trip_charge_client_not_home' as const

/** Dollars in `value_num` — default Turnaway trip charge when the site isn't ready. NULL/≤0 = not configured. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_TRIP_CHARGE_SITE_NOT_READY = 'trip_charge_site_not_ready' as const

export function isValidYmd(s: string): boolean {
  return /^(\d{4})-(\d{2})-(\d{2})$/.test(s.trim())
}

/** Returns trimmed YYYY-MM-DD or null if empty/invalid/missing (caller treats null as no filter). */
export function normalizeJobTallyMinPostedYmd(value: string | null | undefined): string | null {
  if (value == null) return null
  const t = value.trim()
  if (t === '') return null
  if (!isValidYmd(t)) return null
  return t
}

/** Parse the hide-dev-tally `app_settings.value_text`: only the literal 'true' (trimmed) enables hiding. */
export function parseHideDevTallyFlag(valueText: string | null | undefined): boolean {
  return (valueText ?? '').trim() === 'true'
}

/* ── Bulk-deletion alert (dev dashboard notice). Thresholds are ALSO read server-side by the
 * list_bulk_deletion_alerts() RPC, so these key names are load-bearing in SQL — see
 * 20260717120000_bulk_deletion_alerts.sql. Defaults below must match the RPC's COALESCE fallbacks. */

/** `value_text` — 'true'/'false'. Missing = enabled. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BULK_DELETE_ALERT_ENABLED = 'bulk_delete_alert_enabled_v1' as const

/** `value_num` — alert when one person deletes at least this many BUNDLES (distinct group_key) in a window. Missing = 5. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BULK_DELETE_ALERT_BUNDLES = 'bulk_delete_alert_bundles_v1' as const

/** `value_num` — second trigger: alert at this many archived ROWS in a window (catches one huge bundle, e.g. a customer cascading into many projects). Missing = 200. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BULK_DELETE_ALERT_ROWS = 'bulk_delete_alert_rows_v1' as const

/** `value_num` — width of the detection window, in minutes. Missing = 60. Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BULK_DELETE_ALERT_WINDOW_MINUTES = 'bulk_delete_alert_window_minutes_v1' as const

/** `value_num` — how far back the dashboard notice looks, in hours. Missing = 168 (7 days). Dev writes; all authenticated read. */
export const APP_SETTINGS_KEY_BULK_DELETE_ALERT_LOOKBACK_HOURS = 'bulk_delete_alert_lookback_hours_v1' as const

/** Defaults — must stay in sync with the COALESCE fallbacks in list_bulk_deletion_alerts(). */
export const BULK_DELETE_ALERT_DEFAULTS = {
  bundles: 5,
  rows: 200,
  windowMinutes: 60,
  lookbackHours: 168,
} as const

/**
 * Parse a bulk-delete-alert `value_num` threshold. Blank/garbage/≤0 falls back to `fallback` rather
 * than to zero — a mistyped setting must never silence the alarm or fire it on every delete.
 * Clamps to app_settings.value_num's numeric(10,2) ceiling.
 */
export function parseBulkDeleteAlertThreshold(
  value: number | string | null | undefined,
  fallback: number,
): number {
  if (value === null || value === undefined || value === '') return fallback
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n) || n <= 0) return fallback
  return Math.min(Math.floor(n), 99_999_999)
}

/** Parse the bulk-delete-alert enabled flag: only the literal 'false' (trimmed) disables it; missing = on. */
export function parseBulkDeleteAlertEnabled(valueText: string | null | undefined): boolean {
  return (valueText ?? '').trim() !== 'false'
}

/* ── Bulk hours alert (v2.4281): one person typed hours onto several days in a short time. The
 * sibling of the bulk-deletion alert, read server-side by list_bulk_hours_alerts() — key names are
 * load-bearing in SQL (20260930233154_bulk_hours_alerts.sql); defaults match its COALESCE fallbacks.
 * Same parsers as the deletion alert. Dev writes; all authenticated read. */

/** `value_text` — 'true'/'false'. Missing = enabled. */
export const APP_SETTINGS_KEY_BULK_HOURS_ALERT_ENABLED = 'bulk_hours_alert_enabled_v1' as const
/** `value_num` — alert when one person types hours onto at least this many distinct (person, day)s in a window. Missing = 2. */
export const APP_SETTINGS_KEY_BULK_HOURS_ALERT_DAYS = 'bulk_hours_alert_days_v1' as const
/** `value_num` — width of the detection window, in minutes. Missing = 60. */
export const APP_SETTINGS_KEY_BULK_HOURS_ALERT_WINDOW_MINUTES = 'bulk_hours_alert_window_minutes_v1' as const
/** `value_num` — how far back the Needs You card looks, in days. Missing = 7. */
export const APP_SETTINGS_KEY_BULK_HOURS_ALERT_LOOKBACK_DAYS = 'bulk_hours_alert_lookback_days_v1' as const

/** Defaults — must stay in sync with the COALESCE fallbacks in list_bulk_hours_alerts(). */
export const BULK_HOURS_ALERT_DEFAULTS = {
  days: 2,
  windowMinutes: 60,
  lookbackDays: 7,
} as const

/**
 * JSON in `value_text`: `{ability,drive,integrity}` dimension weights for the Team → Review composite
 * (normalized by `parseCompositeWeights`; missing = equal thirds). Dev writes; all authenticated read.
 * @see `src/lib/prospects/teamComposite.ts`
 */
export const APP_SETTINGS_KEY_TEAM_REVIEW_COMPOSITE_WEIGHTS = 'team_review_composite_weights_v1' as const
/** 'true' when the anonymous crew lane counts as one more reviewer in the Team → Review composite + leaderboard (v2.2827). */
export const APP_SETTINGS_KEY_TEAM_REVIEW_INCLUDE_CREW = 'team_review_composite_include_crew_v1' as const

/**
 * JSON array of `users.id` uuid strings in `value_text`: who receives the "Customer paid" email
 * when a job hits Paid in Full (devs/masters get the detailed variant, others the sterilized one —
 * `paidEmailVariantForRole`). Dev writes; all authenticated read.
 * @see `src/lib/paidJobEmail.ts`
 */
export const APP_SETTINGS_KEY_PAID_JOB_EMAIL_RECIPIENTS = 'paid_job_email_recipients_v1' as const

/**
 * JSON array of `users.id` uuid strings in `value_text`: who receives an email when a customer
 * submits a portal visit/bid request (portal train PR 3, v2.1988). Same v1 id-array format as the
 * paid stream (`parsePaidJobEmailRecipients`); read by the `submit-portal-request` edge function.
 * Push already reaches the dispatch group via `notify-dispatch-request` regardless of this list.
 */
export const APP_SETTINGS_KEY_PORTAL_REQUEST_EMAIL_RECIPIENTS = 'portal_request_email_recipients_v1' as const

/**
 * JSON array of `users.id` uuid strings in `value_text`: who receives the "Payment made" email
 * whenever ANY payment lands on a job (Mark Paid, Mercury AR allocation, Stripe webhook, manual
 * Edit Job row) — the v2.1310 stream, separate from the Paid-in-Full list above. Same variant
 * split (detailed vs sterilized) and the same JSON shape; the paid-job-email edge function reads
 * this key for queue rows with kind='payment'. Dev writes; all authenticated read.
 * @see `src/lib/paidJobEmail.ts`
 */
export const APP_SETTINGS_KEY_PAYMENT_MADE_EMAIL_RECIPIENTS = 'payment_made_email_recipients_v1' as const

/**
 * v2 (v2.1844) — JSON array of `{ id, email, push }` in `value_text`: who is notified when a
 * job moves to Ready to Bill (any writer — update_job_status, invoice reverts/deletes that
 * land a job back) and over WHICH channels, per person (push only reaches people with a
 * push_subscriptions row). Being a recipient = at least one channel on. Same variant split
 * as the paid streams (detailed vs sterilized). The paid-job-email edge function reads this
 * key for queue rows with kind='ready_to_bill'. Dev writes; all authenticated read.
 * @see `src/lib/readyToBillNotify.ts`
 */
export const APP_SETTINGS_KEY_READY_TO_BILL_NOTIFY_RECIPIENTS_V2 =
  'ready_to_bill_notify_recipients_v2' as const

/**
 * DEPRECATED v1 pair (v2.1836→v2.1844), kept as the edge function's fallback until the v2
 * key exists: uuid list + org-wide `{ email, push }` channels. The 20260819 v2 migration
 * converts them; nothing writes them anymore.
 * @see `src/lib/readyToBillNotify.ts`
 */
export const APP_SETTINGS_KEY_READY_TO_BILL_NOTIFY_RECIPIENTS =
  'ready_to_bill_notify_recipients_v1' as const

/** DEPRECATED — see APP_SETTINGS_KEY_READY_TO_BILL_NOTIFY_RECIPIENTS deprecation note. */
export const APP_SETTINGS_KEY_READY_TO_BILL_NOTIFY_CHANNELS =
  'ready_to_bill_notify_channels_v1' as const

/**
 * JSON array of `users.id` uuid strings in `value_text`: who is emailed on EVERY estimate
 * acceptance ("always notify"), unioned with that estimate's own `accept_notify_user_ids`.
 * Dev writes (⚙ on Estimates); all authenticated read. The `accept-estimate` edge function
 * reads the same key and applies the same union server-side.
 * @see `src/lib/estimateAcceptedNotify.ts`
 */
export const APP_SETTINGS_KEY_ESTIMATE_ACCEPTED_NOTIFY_RECIPIENTS =
  'estimate_accepted_notify_recipients_v1' as const

/**
 * `value_num`: days between team-member reviews before the Dashboard/Dispatch Inbox reminder fires
 * (default 50 via `parseTeamReviewCadenceDays`). Dev writes (Settings → Dashboard & alerts); all authenticated read.
 * @see `src/lib/prospects/teamReviewDue.ts`
 */
export const APP_SETTINGS_KEY_TEAM_REVIEW_CADENCE_DAYS = 'team_review_cadence_days_v1' as const

/**
 * `value_num`: $/hr used by Crew P&L to impute equivalent hours for flat-rate sub sheets
 * (cost ÷ rate weighs a per-job sub like a clocked crew member; default 50 via
 * DEFAULT_SUB_LABOR_EQUIVALENT_RATE). Dev writes (the inline box's Save for everyone on the dev-only Crew P&L tab);
 * all authenticated read. @see `src/lib/crewPnlSummary.ts`
 */
export const APP_SETTINGS_KEY_CREW_PNL_SUB_EQUIVALENT_RATE = 'crew_pnl_sub_equivalent_rate_v1' as const

/**
 * `value_num`: how many weeks of People → Hours history assistants can view
 * (current week counts as 1; default 3 = current + two back via
 * `parseAssistantHoursWindowWeeks`; explicit 0 = unlimited). Dev writes
 * (Settings → People & accounts); all authenticated read.
 * @see `src/lib/people/assistantHoursWindow.ts`
 */
/**
 * Typed hours (v2.4242): whether the hold applies — `off` (the ledger only), `test` (sample
 * accounts and ZZ-named people only) or `on`. Read by `typed_hours_rule_applies()`; dev writes
 * (Settings → People & teams). The ledger and the second-look record run in every mode.
 * @see `src/lib/clock/typedHoursSwitch.ts`
 */
export const APP_SETTINGS_KEY_TYPED_HOURS_SECOND_LOOK_V1 = 'typed_hours_second_look_v1' as const
/** Quick time add (v2.3655 / v2.3677): who gets the door — a comma list of roles (`parseQuickAddRoles`); missing = the kernel's default list. */
export const APP_SETTINGS_KEY_QUICK_ADD_ROLES_V1 = 'quick_add_roles_v1' as const
/** Quick time add: the most minutes of quick adds one person may add in a day (`value_num`; the migration seeded 120). No `_v1` — `add_quick_time()` reads this exact key. */
export const APP_SETTINGS_KEY_QUICK_ADD_DAILY_CEILING_MINUTES = 'quick_add_daily_ceiling_minutes' as const

/**
 * The rate the company charges for an hour of a worker's time (punch list #251, v2.6431): dollars an hour in
 * `value_num`, seeded 285.00 by migration 20261103040000. The hours charged statement prices a worker's recorded hours
 * at the job's own rate (`jobs_ledger.hourly_charge_rate`) when it has one, else at this. Dev writes (Settings → Jobs &
 * dispatch). Never the wage the worker is paid.
 */
export const APP_SETTINGS_KEY_HOURLY_CHARGE_RATE_V1 = 'hourly_charge_rate_v1' as const

export const DEFAULT_HOURLY_CHARGE_RATE = 285

/** Parse the rate's `value_num`: a finite number over zero, to the cent; anything else is the default. */
export function parseHourlyChargeRate(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : DEFAULT_HOURLY_CHARGE_RATE
}

export const APP_SETTINGS_KEY_ASSISTANT_HOURS_WINDOW_WEEKS = 'assistant_hours_window_weeks_v1' as const

export const DEFAULT_ASSISTANT_HOURS_WINDOW_WEEKS = 3

/**
 * Parse the assistant hours window `value_num`. Missing/blank/garbage/negative
 * falls back to the default (the limit is the safe state); an explicit 0 means
 * unlimited (today's unrestricted behavior).
 */
export function parseAssistantHoursWindowWeeks(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return DEFAULT_ASSISTANT_HOURS_WINDOW_WEEKS
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n) || n < 0) return DEFAULT_ASSISTANT_HOURS_WINDOW_WEEKS
  if (n === 0) return 0
  return Math.max(1, Math.floor(n))
}

/**
 * `value_text`: org-added city names (one per line) appended to the built-in
 * TX_JOB_ADDRESS_LOCALITY_KEYWORDS list that decides where one-line job addresses split
 * into street / "City ST" lines (Stages + Billing rows, lien prefill, AIA form).
 * Dev writes (Settings → Jobs & dispatch); all authenticated read (hydrated once per
 * session in Layout). @see `src/lib/jobAddressLocalitySettings.ts`
 */
export const APP_SETTINGS_KEY_JOB_ADDRESS_EXTRA_LOCALITIES_V1 = 'job_address_extra_localities_v1' as const

/**
 * `app_settings.key` — org-added "City = County" pairs (one per line) extending the
 * built-in Texas city→county suggestion map on customer-address legal panels (the
 * county a lien files in). Extras override built-ins. Dev writes (Settings → Jobs &
 * dispatch); all authenticated read (hydrated once per session in Layout).
 * @see `src/lib/txCountySettings.ts`
 */
export const APP_SETTINGS_KEY_TX_COUNTY_EXTRA_MAPPINGS_V1 = 'tx_county_extra_mappings_v1' as const

/** `app_settings.key` — JSON easter-egg targeting ({ eggs: [...] }); dev writes via Settings → Easter eggs, all authenticated read. Parse/match kernel: src/lib/easterEggsConfig.ts. */
export const APP_SETTINGS_KEY_EASTER_EGGS = 'easter_eggs_v1' as const

/** v2.2743 — Signed agreements stream (Settings → Emails & reports). JSON array of user ids; empty = role defaults. */
export const APP_SETTINGS_KEY_SIGNED_AGREEMENTS_NOTIFY_RECIPIENTS = 'signed_agreements_notify_recipients_v1' as const
/** v2.2743 — '1' creates the job automatically when a customer accepts an estimate. */
export const APP_SETTINGS_KEY_SIGNED_AGREEMENTS_AUTO_CREATE_JOB_ESTIMATES = 'signed_agreements_auto_create_job_estimates' as const
/** v2.2743 — '1' creates the job automatically when a GC signs a bid-room proposal. */
export const APP_SETTINGS_KEY_SIGNED_AGREEMENTS_AUTO_CREATE_JOB_BIDS = 'signed_agreements_auto_create_job_bids' as const

/**
 * `value_num` — the labor burden factor (v2.3291, the Labor refresh PR 2): the multiplier on a
 * recorded field wage that gives the crew rate a bid is costed at (taxes, insurance, the truck).
 * Seeded at 1.20 by the migration; the crew-rate card (PR 4) reads it. Dev writes; all authenticated read.
 */
export const APP_SETTINGS_KEY_LABOR_BURDEN_FACTOR_V1 = 'labor_burden_factor_v1' as const

export const DEFAULT_LABOR_BURDEN_FACTOR = 1.2

/** Parse the burden factor: missing, garbage, or outside 1–3 falls back to the default (a wage never shrinks under burden). */
export function parseLaborBurdenFactor(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return DEFAULT_LABOR_BURDEN_FACTOR
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n) || n < 1 || n > 3) return DEFAULT_LABOR_BURDEN_FACTOR
  return n
}

/**
 * `value_num` — the schedule-of-values material factor (Materials by stage, v2.3671): the multiplier on a
 * stage's raw takeoff material that gives the number on the schedule of values (Wendi's × 1.5). Seeded at
 * 1.5 by the migration; a bid may override it in `bids.sov_material_factor`. Dev writes (Settings →
 * Templates & testing → Bid cover letter); all authenticated read. Parse: `parseSovMaterialFactor`
 * in `src/lib/bids/materialsByStage.ts`.
 */
export const APP_SETTINGS_KEY_BID_SOV_MATERIAL_FACTOR_V1 = 'bid_sov_material_factor_v1' as const

/**
 * Cover Letter schedule of values, split labor and material (v2.4075): the company
 * labor share (0–100, seeded 45) used for a stage that has no labor hours on the
 * Labor tab. Dev writes (Settings → Bid Cover Letter Defaults); every bid reads it.
 */
export const APP_SETTINGS_KEY_BID_SOV_LABOR_SHARE_PCT_V1 = 'bid_sov_labor_share_pct_v1' as const

/**
 * `value_num` — the company sales tax rate on a bid's material, percent (punch list #128 PR 1,
 * v2.5653): the rate a bid taxes its takeoff material at when `bids.tax_rate_pct` is null. Seeded
 * at 8.25 (the Takeoffs box's old constant); the rate varies by city, so a bid keeps its own. Dev
 * writes (Settings → Bid Cover Letter Defaults); every bid reads it. Parse: `parseBidTaxRatePct`.
 */
export const APP_SETTINGS_KEY_BID_TAX_RATE_PCT_V1 = 'bid_tax_rate_pct_v1' as const

export const DEFAULT_BID_TAX_RATE_PCT = 8.25

/** Parse a tax rate, percent: missing, garbage, or outside 0–100 falls back. */
export function parseBidTaxRatePct(value: number | string | null | undefined, fallback = DEFAULT_BID_TAX_RATE_PCT): number {
  if (value === null || value === undefined || value === '') return fallback
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[%,\s]/g, ''))
  if (!Number.isFinite(n) || n < 0 || n > 100) return fallback
  return Math.round(n * 1000) / 1000
}

/**
 * `value_num` — the contract floor in cents (Contract sweep PR 0): a live job whose amount is
 * under it is not counted as a contract gap by the Needs You item, the Pipeline card, the
 * No-contract filter or the sweep. 0 / missing = no floor (every live job counts). Dev writes
 * from the Pipeline card; all authenticated read. A job with no amount is never "under" it.
 */
export const APP_SETTINGS_KEY_JOB_CONTRACT_FLOOR_CENTS_V1 = 'job_contract_floor_cents_v1' as const

/** Parse the floor: missing, garbage or negative reads 0 (no floor); fractions round to whole cents. */
export function parseJobContractFloorCents(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.round(n)
}

/**
 * `value_text` — Who gets a new message (Messages, cut 2's migration `20261012160000_messages_follow_up.sql`): the
 * seats the rule reads, `{"customer": uuid|null, "trade": uuid|null, "arch": uuid|null}`. The owner and a dev write it
 * from Settings → Phone and texts; the office reads it. Parsed by `messages/assignRule.ts`.
 */
export const APP_SETTINGS_KEY_MESSAGES_ASSIGN_RULE_V1 = 'messages_assign_rule_v1' as const

/**
 * `value_text` — Quo's seats (Messages, cut 5's migration `20261013040000_quo_seats.sql`): which of Quo's workspace
 * users is which of ours, `{"US…": "<users.id>"}`. The owner and a dev write it from Settings → Phone and texts;
 * `quo-send` and `quo-webhook` read it as the service role. Parsed by `quo/seatsCard.ts`.
 */
export const APP_SETTINGS_KEY_MESSAGES_QUO_SEATS_V1 = 'messages_quo_seats_v1' as const

/**
 * `value_text` — Read bids@ (Messages, cut 6's migration `20261013080000_messages_email_in.sql`): 'true' lets the cron
 * post to the `gmail-sync` reader, and anything else, 'false' as it ships, keeps it off. The owner and a dev set it from
 * Settings → Phone and texts (its own UPDATE policy, `master_or_dev_update_gmail_sync_on`). Read by `messages/emailReader.ts`.
 */
export const APP_SETTINGS_KEY_GMAIL_SYNC_ON_V1 = 'gmail_sync_on_v1' as const

/**
 * `value_text` — the reminders the app sends itself, the owner's switch (Messages, cut 5's migration
 * `20261014012000_messages_nudge_settings.sql`): `{"<kind>": {"<step id>": true}}`, `{}` as it ships, so every step is
 * off. The ids nest under their kind because a step id is unique only within its kind's flow. The owner and a dev write
 * it (its own UPDATE policy, `master_or_dev_update_messages_nudge_app_sends`); `messages-nudge-dispatch` reads it as the
 * service role. Parsed by `flows/nudgeRunInputs.ts`.
 */
export const APP_SETTINGS_KEY_MESSAGES_NUDGE_APP_SENDS_V1 = 'messages_nudge_app_sends_v1' as const

/**
 * `value_text` — the newest morning's run of those reminders (the same migration): what went and what was kept back and
 * why, `{}` until the first run. `messages-nudge-dispatch` writes it as the service role; it has no UPDATE policy of
 * its own.
 */
export const APP_SETTINGS_KEY_MESSAGES_NUDGE_LAST_RUN_V1 = 'messages_nudge_last_run_v1' as const

/**
 * `value_text` — Send texts (Messages, cut 5's migration `20261014160000_messages_texts_on.sql`): 'true' lets the office
 * text from the company number, and anything else, 'false' as it ships, keeps texts off. The owner and a dev set it from
 * Settings → Phone and texts (its own UPDATE policy, `master_or_dev_update_messages_texts_on`); the send window and
 * `quo-send` read it. HELP answers and a stop's confirmation go either way. Read by `quo/textsSwitch.ts`.
 */
export const APP_SETTINGS_KEY_MESSAGES_TEXTS_ON_V1 = 'messages_texts_on_v1' as const

/**
 * JSON in `value_text` — the text back after a missed call (punch list #195, migration `20261028150000_missed_call_reply.sql`):
 * `{"on":false,"inHours":"…","afterHours":"…","voicemail":"…"}`, the card's switch (off as it ships) and the three
 * lines quo-webhook sends from the company number when nobody answers. The owner or a dev changes it from Settings →
 * Phone and texts → Missed calls (its own UPDATE policy, `master_or_dev_update_messages_missed_call_reply`); everyone
 * signed in reads it. @see `src/lib/quo/missedReply.ts`
 */
export const APP_SETTINGS_KEY_MESSAGES_MISSED_CALL_REPLY_V1 = 'messages_missed_call_reply_v1' as const

/**
 * `value_text` — Mail the app counts (Quickfill's Email station, punch list #159, `20261024160000_email_box_count.sql`):
 * 'true' lets the cron post to the `gmail-count` sweep every 15 minutes, and anything else, 'false' as it ships, keeps
 * it off. The owner and a dev set it from Settings → Phone and texts (one UPDATE policy for the three keys,
 * `master_or_dev_update_email_count`). Read by `emailIn/countCard.ts`.
 */
export const APP_SETTINGS_KEY_EMAIL_COUNT_ON_V1 = 'email_count_on_v1' as const

/**
 * `value_text` — the one lead who sees every person's counted rows on the Email station (the same migration): a
 * `users.id`, or '' as it ships for nobody. `email_box_can_see` reads it in the policies; the owner and a dev set it.
 */
export const APP_SETTINGS_KEY_EMAIL_COUNT_LEAD_V1 = 'email_count_lead_v1' as const

/**
 * `value_text` — the days a thread may sit in a counted label before the station lists it as past the limit (the same
 * migration): a whole number, '3' as it ships. Parsed by `emailIn/countCard.ts`'s `limitDaysFrom`.
 */
export const APP_SETTINGS_KEY_EMAIL_COUNT_LIMIT_DAYS_V1 = 'email_count_limit_days_v1' as const

/**
 * `value_text` — the office's county for the venue line of a sworn statement made on the Legal desk (punch list #220,
 * migration `20261031040000`): *Guadalupe* as seeded (the owner, 2026-10-30). The office roles change it under a
 * key-scoped UPDATE policy; all authenticated read. `src/lib/legal/affidavitPaper.ts`'s `OFFICE_COUNTY_DEFAULT` stands
 * in when the row is missing.
 */
export const APP_SETTINGS_KEY_OFFICE_COUNTY = 'office_county' as const

/**
 * JSON in `value_text`: `RobotsBesideSettings` (punch list #468, step 2) — who is offered *Beside me* on a bid: `liveBids`
 * (off: only a ZZ bid can be one) and `off` (the people switched off, by user id; everyone else is on). A dev writes it
 * from Bids → Robots → Console (the table's own dev policy, no key-scoped one); all authenticated read. A missing row
 * reads as on for everyone with live bids off. @see `src/lib/bids/robotWay.ts`
 */
export const APP_SETTINGS_KEY_ROBOTS_BESIDE_V1 = 'robots_beside_v1' as const

/**
 * `value_num` — under how many days left a part on a site reads as running low (punch list #503); missing = 7
 * (`lowDaysSetting`, `src/lib/materials/runningLow.ts`). Dev writes; all authenticated read.
 */
export const APP_SETTINGS_KEY_MATERIALS_RUNNING_LOW_DAYS = 'materials_running_low_days' as const
