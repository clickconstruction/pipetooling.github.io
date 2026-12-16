/**
 * A site's code name and contact (punch list #457, step 2). Pure: no React, no supabase.
 *
 * A site whose secrecy is on keeps three things a secrecy paper prints in its blanks: the code name
 * (`{code_name}`), and the company's contact for the site, a name and a phone (`{site_contact_name}`,
 * `{site_contact_phone}`). The office sets them on the site's panel, each as a value changed where it sits. The
 * database's limits are `20261130084700_site_details_and_blank_values.sql`'s, and are said here before the press.
 */
export interface SiteDetails {
  codeName: string
  contactName: string
  contactPhone: string
}

export const EMPTY_SITE_DETAILS: SiteDetails = { codeName: '', contactName: '', contactPhone: '' }

export const SITE_DETAIL_LIMITS = { codeName: 120, contactName: 120, contactPhone: 40 } as const

export type SiteDetailKey = keyof SiteDetails

export const SITE_DETAIL_WORDS = {
  /** The three values' names, on the panel's lines. */
  labels: { codeName: 'Code name', contactName: 'Site contact', contactPhone: 'Contact’s phone' } as Record<SiteDetailKey, string>,
  /** What a value's press and field are called. */
  fields: { codeName: 'the code name', contactName: 'the site contact’s name', contactPhone: 'the site contact’s phone' } as Record<SiteDetailKey, string>,
  /** Where a value is not set yet: the press that sets it. */
  unset: { codeName: 'Set a code name', contactName: 'Set a contact', contactPhone: 'Set a phone' } as Record<SiteDetailKey, string>,
  /** For a reader who cannot set one. */
  none: 'Not set',
  hint: 'A secrecy paper prints it where its words hold this blank.',
  tooLong: (key: SiteDetailKey): string => `${SITE_DETAIL_WORDS.labels[key]} holds ${SITE_DETAIL_LIMITS[key]} characters at most.`,
  readFailed: 'The site’s code name and contact did not read.',
  saveFailed: 'The change did not save.',
} as const

const tidy = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim()

/** A row of `site_secrecy` as the panel reads it. A row from before the columns exist reads as nothing set. */
export function siteDetailsFromRow(row: unknown): SiteDetails {
  const r = (typeof row === 'object' && row !== null ? row : {}) as Record<string, unknown>
  const str = (v: unknown): string => (typeof v === 'string' ? tidy(v) : '')
  return { codeName: str(r.code_name), contactName: str(r.contact_name), contactPhone: str(r.contact_phone) }
}

/** The details with one value changed, as they would be saved: tidied, an empty value cleared. */
export function withSiteDetail(details: SiteDetails, key: SiteDetailKey, value: string): SiteDetails {
  return { ...details, [key]: tidy(value) }
}

/** Why a value cannot be kept, or null. */
export function siteDetailProblem(key: SiteDetailKey, value: string): string | null {
  return tidy(value).length > SITE_DETAIL_LIMITS[key] ? SITE_DETAIL_WORDS.tooLong(key) : null
}

/** The values a secrecy paper's blanks take from a site, by the blank's key. An unset one is left out. */
export function siteBlankValues(details: SiteDetails): Record<string, string> {
  const out: Record<string, string> = {}
  if (details.codeName) out.code_name = details.codeName
  if (details.contactName) out.site_contact_name = details.contactName
  if (details.contactPhone) out.site_contact_phone = details.contactPhone
  return out
}
