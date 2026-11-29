/**
 * A GC's picks, as the office reads them (punch list #404, step 10): what a GC can do with a walked builder, the row
 * for each time one sent their picks, and what those picks say, topic by topic.
 *
 * The picks set nothing. A GC walked the published builder on their own page, moved the pages they wanted, and
 * pressed the last press. The row is what they sent. The office reads it, and decides alone what to do with it.
 *
 * The picks were made on one revision of the builder and are read against the one published now. A topic the builder
 * no longer has is left out, and one it gained since reads as not picked.
 *
 * Pure: no React, no supabase. The reads and the writes are `gcPicksIo.ts`.
 */
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { PAPER_OFF, paperStops, plural, stopName, type PaperDef, type PaperSettings } from './documentBuilder'

/** The two things a GC can do, as the drawing has them. `send` is the builder's `gc_picks` switch. */
export const GC_CAN_WORDS = {
  title: 'What a GC can do',
  look: { label: 'Look only', says: 'They walk the builder and read each level. Nothing comes back to you.' },
  send: { label: 'Look, then send their picks', says: 'Their last step reads Send these picks. Their picks land here for you to read. Nothing is set by it.' },
  list: 'Picks sent to you',
  open: 'Open',
  close: 'Close',
  notSaved: 'What a GC can do was not changed.',
  notRead: 'The picks were not marked as read.',
} as const

/** One send of picks, as the table holds it, with who sent it. */
export type GcPicksRow = {
  id: string
  sendId: string
  /** The GC's name. Empty when the customer could not be read. */
  customerName: string
  /** The builder's revision they walked. */
  revision: number
  settings: PaperSettings
  sentAt: string
  readAt: string | null
  readByName: string
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Picks out of a stored row. Null when they are not picks: such a row is never half drawn. */
export function picksSettingsFrom(raw: unknown): PaperSettings | null {
  if (!isObject(raw) || typeof raw.off !== 'boolean' || typeof raw.basis !== 'string' || !isObject(raw.topics)) return null
  const topics: Record<string, string> = {}
  for (const [key, stop] of Object.entries(raw.topics)) if (typeof stop === 'string') topics[key] = stop
  return { off: raw.off, basis: raw.basis, topics }
}

/** One row out of `document_builder_picks`, with the GC's name beside it. Null when it does not read as a send of picks. */
export function gcPicksRowFrom(raw: unknown, customerName: string): GcPicksRow | null {
  if (!isObject(raw)) return null
  const settings = picksSettingsFrom(raw.settings)
  if (typeof raw.id !== 'string' || typeof raw.send_id !== 'string' || typeof raw.revision !== 'number' || typeof raw.sent_at !== 'string' || !settings) return null
  return {
    id: raw.id,
    sendId: raw.send_id,
    customerName: customerName.trim(),
    revision: raw.revision,
    settings,
    sentAt: raw.sent_at,
    readAt: typeof raw.read_at === 'string' ? raw.read_at : null,
    readByName: typeof raw.read_by_name === 'string' ? raw.read_by_name.trim() : '',
  }
}

/** Newest first, and an unread one before a read one sent the same instant. */
export function sortGcPicks(rows: ReadonlyArray<GcPicksRow>): GcPicksRow[] {
  return [...rows].sort((a, b) => b.sentAt.localeCompare(a.sentAt) || Number(a.readAt != null) - Number(b.readAt != null) || a.id.localeCompare(b.id))
}

export function unreadGcPicks(rows: ReadonlyArray<GcPicksRow>): number {
  return rows.filter((r) => r.readAt == null).length
}

const dayOf = (iso: string | null): string => {
  const ymd = iso ? calendarYmdInAppTzFromIso(iso) : ''
  return ymd ? formatWorkDateYmdMonthDayShort(ymd) : ''
}

/** One topic of the picks: where they put it, and whether that is off their basis. */
export type GcPickLine = { key: string; label: string; stop: string; offBasis: boolean; picked: boolean }

/** The picks topic by topic, in the builder's own order, against the builder as published now. */
export function gcPickLines(def: PaperDef, settings: PaperSettings): GcPickLine[] {
  const stops = paperStops(def)
  return def.topics.map((t) => {
    const stop = settings.topics[t.key]
    const picked = typeof stop === 'string' && stops.includes(stop)
    return { key: t.key, label: t.label, stop: picked ? stopName(def, stop) : 'Not picked', offBasis: picked && stop !== settings.basis, picked }
  })
}

/** The picks in a few words, for a chip: *Elevated*, or *Elevated, 1 page off it*. Counted over the topics the builder still has. */
export function gcPicksLevelLine(def: PaperDef, settings: PaperSettings): string {
  if (settings.off) return 'Off'
  const basis = paperStops(def).includes(settings.basis) && settings.basis !== PAPER_OFF ? stopName(def, settings.basis) : 'A level this builder no longer has'
  const n = gcPickLines(def, settings).filter((l) => l.offBasis).length
  return n === 0 ? basis : `${basis}, ${plural(n, 'page', 'pages')} off it`
}

export type GcPicksRowWords = {
  /** Who and when, apart: the screen draws each as a value. */
  who: string
  day: string
  level: string
  /** *New* until someone in the office opens it. */
  fresh: boolean
  /** Who read it and when. Empty while unread. */
  read: string
  /** Said when the picks were made on a revision before the one published now. Empty when they match. */
  older: string
}

/** The words of one row. `revision` is the builder's published revision now. */
export function gcPicksRowWords(row: GcPicksRow, def: PaperDef, revision: number): GcPicksRowWords {
  const readDay = dayOf(row.readAt)
  return {
    who: row.customerName || 'A GC',
    day: dayOf(row.sentAt),
    level: gcPicksLevelLine(def, row.settings),
    fresh: row.readAt == null,
    read: row.readAt == null ? '' : `Read${row.readByName ? ` by ${row.readByName}` : ''}${readDay ? ` on ${readDay}` : ''}.`,
    older: row.revision < revision ? `Picked on revision ${row.revision}. The builder is on revision ${revision} now.` : '',
  }
}

/** The line over the list: how many, and how many nobody has opened. Empty for an empty list. */
export function gcPicksCountLine(rows: ReadonlyArray<GcPicksRow>): string {
  if (rows.length === 0) return ''
  const fresh = unreadGcPicks(rows)
  return fresh === 0 ? `${plural(rows.length, 'send', 'sends')}, all read.` : `${plural(rows.length, 'send', 'sends')}, ${fresh} not read yet.`
}
