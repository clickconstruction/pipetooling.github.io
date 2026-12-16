/**
 * What the Form Studio's Publish window opens on for a form that already has a library entry (finding 998, v2.9455).
 * The packet and the document name were read back from the entry, and the audience and the version date were not: the
 * window opened on *sub* with no date, so one Republish press turned a staff paper into a sub's and took its version
 * date off, with nothing said. Every value of the entry is read back here, and the audience picker offers the
 * entry's own audience even when it is not one of the three the Studio publishes.
 */
export const PUBLISH_AUDIENCES = ['sub', 'staff', 'customer'] as const

export type PublishStartEntry = { template_id: string; document_name: string; audience?: string | null; book_version_date?: string | null }

export type PublishStart = {
  packet: string
  name: string
  /** The entry's audience, or null when the read did not carry one: the window then keeps what it shows. */
  audience: string | null
  /** The entry's version date as a date field takes it, or '' for none. */
  versionDate: string
}

export function publishStartOf(entry: PublishStartEntry): PublishStart {
  const audience = (entry.audience ?? '').trim()
  return {
    packet: entry.template_id,
    name: entry.document_name,
    audience: audience || null,
    versionDate: (entry.book_version_date ?? '').slice(0, 10),
  }
}

/** The audiences the picker offers: the Studio's three, and the one in hand when it is another. */
export function publishAudienceOptions(current: string): string[] {
  const three: string[] = [...PUBLISH_AUDIENCES]
  return !current || three.includes(current) ? three : [...three, current]
}
