/**
 * Materials on site (punch list #209): the box label. A short code from the container's id makes a
 * small code — HTTPS://PRTS.CO/B/1A2B3C4D, all capitals so the QR packs it as letters and
 * stays a 25-module square — and the label carries the box's lines with room to write: what the
 * ledger says is in it, then blank rows for the pen. Pure.
 */

export type LabelLine = { partName: string; manufacturer: string | null; onHand: number }

/** A row of the label's table: a line the ledger holds, or null for a blank ruled row. */
export type LabelRow = LabelLine | null

/** A label always has this many rows, so an empty box still has lines to write on. */
export const LABEL_MIN_ROWS = 10
/** And at least this many blank rows under what the ledger holds, for what gets added. */
export const LABEL_BLANK_ROWS = 4

/** The short host the label points at: prts.co forwards every path to clicktooling.com (bought 2026-10-28 for this). */
export const BOX_LINK_HOST = 'prts.co'

/**
 * The scheme the QR opens with (v2.6862, punch list #304). The code carried the bare address until then, on the
 * belief that a phone's camera opens one; an iPhone's camera reads it as words and hands it to a web search, as the
 * first strip off the PT-D610BT showed. With the scheme every camera offers the page. The price is one size of QR:
 * 26 characters is a version-2, 25-module code where 18 was a 21-module one.
 */
export const BOX_LINK_SCHEME = 'https://'

/** The id's first eight characters, as the label prints them under the code. */
export function boxCode(containerId: string): string {
  return containerId.replace(/-/g, '').slice(0, 8).toUpperCase()
}

/** What the QR carries: the scheme, the short host and the code, in capitals so the QR packs it as letters. */
export function boxUrl(containerId: string): string {
  return `${BOX_LINK_SCHEME}${BOX_LINK_HOST}/b/${boxCode(containerId)}`.toUpperCase()
}

/** The same address as a person types it, under the code. */
export function boxAddress(containerId: string): string {
  return `${BOX_LINK_HOST}/b/${boxCode(containerId)}`
}

/** The code as a person reads it: four characters, a dash, four characters (v2.6796, punch list #294), so it relays over the phone. */
export function dashedCode(code: string): string {
  const c = code.replace(/[^0-9a-z]/gi, '').toUpperCase()
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c
}

/** The label's line under the QR: `1A2B-3C4D`. The QR itself keeps `boxUrl`, with no dash. */
export function boxCodeWords(containerId: string): string {
  return dashedCode(boxCode(containerId))
}

/** The address as a person reads or relays it: `prts.co/b/1A2B-3C4D`; typed with or without the dash it opens the same box. */
export function boxAddressWords(containerId: string): string {
  return `${BOX_LINK_HOST}/b/${boxCodeWords(containerId)}`
}

/** What Copy the label code puts on the clipboard (v2.6800): the address in capitals with its scheme and its dash, for a QR typed into Brother's app; the dash reads either way. */
export function boxClipboardWords(containerId: string): string {
  return `${BOX_LINK_SCHEME}${boxAddressWords(containerId)}`.toUpperCase()
}

/** The toast after the copy. */
export function copiedLabelWords(containerId: string): string {
  return `Copied ${boxClipboardWords(containerId)}. Paste it into the Brother app as a QR code.`
}

/** The code typed or scanned, read the way `boxCode` prints it, the dash dropped. Empty when it cannot be a code. */
export function normalizeBoxCode(code: string): string {
  const c = code.replace(/[^0-9a-z]/gi, '').toUpperCase().slice(0, 8)
  return c.length === 8 ? c : ''
}

/** The label's rows: the lines on hand, then blank rows — at least `blankAfter`, and enough to reach `minRows`. */
export function labelRows(lines: ReadonlyArray<LabelLine>, minRows = LABEL_MIN_ROWS, blankAfter = LABEL_BLANK_ROWS): LabelRow[] {
  const filled: LabelRow[] = lines.filter((l) => l.onHand > 0).map((l) => ({ partName: l.partName, manufacturer: l.manufacturer, onHand: l.onHand }))
  const blanks = Math.max(blankAfter, minRows - filled.length)
  return [...filled, ...Array.from({ length: blanks }, () => null)]
}

/**
 * The letters and number a name starts with (v2.7195): `G12` of `G12 COPPER 90`, `G24B` of `G24B`. One letter after
 * the number stays, since G24 and G24B are two boxes. Null when the name does not start that way (`CONCRETE MIX`).
 */
export function labelPlate(name: string): string | null {
  const m = /^([A-Z]+\d+[A-Z]?)(?=\s|$)/i.exec(name.trim())
  return m ? m[1]!.toUpperCase() : null
}

type NamedBox = { id: string; label: string; retiredAt?: string | null }

/**
 * What each label prints in large type (the owner's ask, 2026-11-13): the letters and number alone, without the
 * words typed after them, so a label stays true when what the box holds changes. Two names print whole: one with no
 * letters and number to print, and one whose short form another live box in the list shares, since two labels that
 * read the same would send a person to the wrong box. The QR is the box's own either way.
 */
export function labelPrintNames(containers: ReadonlyArray<NamedBox>): Map<string, string> {
  const live = containers.filter((c) => !c.retiredAt)
  const shared = new Map<string, number>()
  for (const c of live) {
    const plate = labelPlate(c.label) ?? c.label.trim().toUpperCase()
    shared.set(plate, (shared.get(plate) ?? 0) + 1)
  }
  const out = new Map<string, string>()
  for (const c of containers) {
    const plate = labelPlate(c.label)
    out.set(c.id, plate && (shared.get(plate) ?? 0) <= 1 ? plate : c.label)
  }
  return out
}

/** One box's printed name out of `labelPrintNames`, the whole name when the box is not in the list. */
export function labelPrintName(names: ReadonlyMap<string, string>, box: { id: string; label: string }): string {
  return names.get(box.id) ?? box.label
}

/**
 * The line under the pick when a ticked label prints shorter than its name, so nobody is surprised at the printer.
 * Null when every ticked label prints its whole name.
 */
export function shortenedLabelsNote(picked: ReadonlyArray<{ id: string; label: string }>, names: ReadonlyMap<string, string>): string | null {
  const short = picked.filter((c) => labelPrintName(names, c) !== c.label)
  const first = short[0]
  if (!first) return null
  const more = short.length - 1
  const lead = `${first.label} prints as ${labelPrintName(names, first)}${more > 0 ? `, and ${more} more like it` : ''}.`
  return `${lead} The large type shows just the letters and number.`
}

/**
 * Exclusive row ends for the printed sheets of one container. Keep the last part
 * with the writing space so a continuation never contains just blank lines.
 * Null means even a single row or an empty label's writing grid cannot fit.
 */
export function labelSheetEnds(heights: readonly number[], filled: number, available: number): number[] | null {
  if (available <= 0 || heights.some((h, i) => i < filled && h > available)) return null
  if (!filled) return heights.reduce((sum, h) => sum + h, 0) <= available ? [heights.length] : null
  // Only an unusually tall last part can crowd out even the blank lines on
  // a sheet of its own. Keep every part and as many spare lines as fit.
  let end = filled
  let last = heights[filled - 1]!
  while (end < heights.length && last + heights[end]! <= available) {
    last += heights[end]!
    end++
  }
  const ends: number[] = []
  let used = 0
  for (let i = 0; i < filled; i++) {
    const height = i === filled - 1 ? last : heights[i]!
    if (used && used + height > available) {
      ends.push(i)
      used = 0
    }
    used += height
  }
  return [...ends, end]
}

type MeasuredLabel = {
  id: string
  label: string
  heights: number[]
  filled: number
  available: number
}

/** A hold applies to a whole container. A repeated stencil or short code
 * never decides which table is sent to print or which box gets a mark. */
export function paperLabelPlan(labels: readonly MeasuredLabel[]) {
  const sheets = new Map<string, number[]>()
  const held: { id: string; reason: string }[] = []
  for (const [index, { id, label, heights, filled, available }] of labels.entries()) {
    const ends = labelSheetEnds(heights, filled, available)
    if (ends) {
      sheets.set(id, ends)
      continue
    }
    const row = heights.findIndex((height, i) => i < filled && height > available)
    const issue = available <= 0 ? 'The heading is too tall.'
      : row < 0 ? 'The heading leaves too little room for writing.'
      : `The heading and part ${row + 1} cannot fit on one Letter sheet.`
    const fix = row >= 0 && available > 0
      ? 'Shorten the part details, job name, label or location.'
      : 'Shorten the job name, label or location.'
    const name = label.length > 24 ? label.slice(0, 24) + '…' : label
    held.push({ id, reason: `Selected label ${index + 1}, ${name} (${boxCodeWords(id)}). ${issue} ${fix}` })
  }
  return { sheets, ready: Array.from(sheets.keys()), held }
}

export type PaperLabelPlan = ReturnType<typeof paperLabelPlan>
