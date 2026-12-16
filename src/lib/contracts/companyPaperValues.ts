/**
 * The company's own values a secrecy paper prints (punch list #457, step 2). Pure: no React, no supabase.
 *
 * The card's table of blanks reads two of them from the company's own settings, and neither had a home:
 *
 * - **The company's legal name**, the blank `{company_name}` on the base agreement and the vendor's paper.
 * - **Who a secrecy paper from outside the company goes to first**, a name or a title, on the base (the owner's
 *   settled call 15: a signer handed such a paper does not sign it, and takes it to that person first).
 *
 * Each is one row of `app_settings`, plain words in `value_text`, so a function that fills a paper's blanks reads
 * them with no join. A value not set is an empty row or none, and the paper that holds its blank is not ready.
 *
 * No agreement wording is here: these are a name and a name or a title, typed by the office.
 */
export interface CompanyPaperValues {
  legalName: string
  outsidePaperGoesTo: string
}

export type CompanyPaperValueKey = keyof CompanyPaperValues

export const EMPTY_COMPANY_PAPER_VALUES: CompanyPaperValues = { legalName: '', outsidePaperGoesTo: '' }

/** `app_settings.key` of each value. A key is never renamed: the functions read it. */
export const COMPANY_PAPER_SETTING_KEYS: Record<CompanyPaperValueKey, string> = {
  legalName: 'secrecy_company_legal_name_v1',
  outsidePaperGoesTo: 'secrecy_outside_paper_goes_to_v1',
}

/** The blank each value fills, by the key a paper writes in braces. */
export const COMPANY_PAPER_BLANK_KEYS: Record<CompanyPaperValueKey, string> = {
  legalName: 'company_name',
  outsidePaperGoesTo: 'outside_paper_goes_to',
}

/** The card on Settings → Company that sets them (the owner's answer to the card's call C, 2026-11-30). */
export const COMPANY_PAPER_CARD = {
  slug: 'secrecy-company-values',
  anchor: 'settings-company-secrecy-company-values',
  title: 'The company on our secrecy papers',
  line: 'its legal name, and who an outside secrecy paper goes to',
} as const
export const COMPANY_PAPER_TAB = 'settings-company'

/** The owner and a dev set them (call D); the client's copy of the database's `is_master_or_dev()` on the two keys. */
export function canSetCompanyPaperValues(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician'
}

/** The office's four roles read them on the card. */
export function canReadCompanyPaperValues(role: string | null | undefined): boolean {
  return canSetCompanyPaperValues(role) || role === 'assistant' || role === 'controller'
}

export const COMPANY_PAPER_LIMITS: Record<CompanyPaperValueKey, number> = { legalName: 160, outsidePaperGoesTo: 120 }

export const COMPANY_PAPER_WORDS = {
  /** Over the two lines. */
  intro: 'A secrecy paper prints these two where its words hold their blanks. A paper that holds one is not ready to send until it is set.',
  /** For the office's roles who read and do not set. */
  readOnly: 'The owner or a dev sets these.',
  /** The two values' names, on their lines. */
  labels: { legalName: 'Our company’s legal name', outsidePaperGoesTo: 'An outside secrecy paper goes to' } as Record<CompanyPaperValueKey, string>,
  /** What a value's press and field are called. */
  fields: { legalName: 'the company’s legal name', outsidePaperGoesTo: 'who an outside secrecy paper goes to' } as Record<CompanyPaperValueKey, string>,
  /** Where a value is not set yet: the press that sets it. */
  unset: { legalName: 'Set the legal name', outsidePaperGoesTo: 'Set a name or a title' } as Record<CompanyPaperValueKey, string>,
  /** Under each line, what the value is for. */
  says: {
    legalName: 'The name the company signs under. The base agreement and a vendor’s paper print it.',
    outsidePaperGoesTo: 'A name or a title. The base agreement names them as who sees such a paper first.',
  } as Record<CompanyPaperValueKey, string>,
  /** For a reader who cannot set one. */
  none: 'Not set',
  tooLong: (key: CompanyPaperValueKey): string => `${COMPANY_PAPER_WORDS.labels[key]} holds ${COMPANY_PAPER_LIMITS[key]} characters at most.`,
  readFailed: 'The company’s two values did not read.',
  saveFailed: 'The change did not save.',
} as const

const KEYS: readonly CompanyPaperValueKey[] = ['legalName', 'outsidePaperGoesTo']

const tidy = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim()

/** The setting keys to read, for the one request that reads both. */
export function companyPaperSettingKeys(): string[] {
  return KEYS.map((k) => COMPANY_PAPER_SETTING_KEYS[k])
}

/** The two values from the rows of `app_settings` that hold them. A row that is missing or empty reads as not set. */
export function companyPaperValuesFromRows(rows: ReadonlyArray<{ key?: unknown; value_text?: unknown }> | null | undefined): CompanyPaperValues {
  const out: CompanyPaperValues = { ...EMPTY_COMPANY_PAPER_VALUES }
  for (const row of rows ?? []) {
    const key = KEYS.find((k) => COMPANY_PAPER_SETTING_KEYS[k] === row?.key)
    if (key && typeof row.value_text === 'string') out[key] = tidy(row.value_text)
  }
  return out
}

/** A value as it would be saved: its row's key and its tidied words. An empty value clears it. */
export function companyPaperValueToSave(key: CompanyPaperValueKey, value: string): { key: string; value_text: string } {
  return { key: COMPANY_PAPER_SETTING_KEYS[key], value_text: tidy(value) }
}

/** The values with one changed, as the screen holds them after a keep. */
export function withCompanyPaperValue(values: CompanyPaperValues, key: CompanyPaperValueKey, value: string): CompanyPaperValues {
  return { ...values, [key]: tidy(value) }
}

/** Why a value cannot be kept, or null. */
export function companyPaperValueProblem(key: CompanyPaperValueKey, value: string): string | null {
  return tidy(value).length > COMPANY_PAPER_LIMITS[key] ? COMPANY_PAPER_WORDS.tooLong(key) : null
}

/** The values a paper's blanks take from the company, by the blank's key. An unset one is left out. */
export function companyBlankValues(values: CompanyPaperValues): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of KEYS) if (values[k]) out[COMPANY_PAPER_BLANK_KEYS[k]] = values[k]
  return out
}

/** The card's folded line: both values, or what is still to set. */
export function companyPaperValueLine(values: CompanyPaperValues): string {
  const missing = companyPaperValuesMissing(values)
  if (missing.length === KEYS.length) return 'neither is set yet'
  if (missing.length > 0) return `${values.legalName || values.outsidePaperGoesTo} · ${missing[0]} is not set`
  return `${values.legalName} · ${values.outsidePaperGoesTo}`
}

/** The values still missing, by their names, for a line that says what to set. */
export function companyPaperValuesMissing(values: CompanyPaperValues): string[] {
  return KEYS.filter((k) => !values[k]).map((k) => COMPANY_PAPER_WORDS.labels[k])
}
