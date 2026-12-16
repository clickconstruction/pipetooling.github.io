/**
 * The Needs you line for a Leader who walked off from a signing code (punch list #458, step 7b). The window that
 * shows a code says who signed while it stands open. Once the code has ended, nobody is looking: a person who was
 * still reading signs a minute later, or never does. This works out one line a code for whoever showed it.
 *
 * A code has a line only when something happened after it ended, or is still waiting:
 *   - a paper off it was signed after the code ended, or
 *   - a paper off it was started and is not signed.
 * The line leaves three days after the code ended. Nothing is written to make it leave, so there is nothing to
 * press to dismiss it and nothing to keep.
 *
 * Pure: no React, no supabase, no clock of its own. The read is `codeNeedsYouIo.ts`.
 */

/** How long a code's line stays after the code ended. */
export const CODE_NEEDS_YOU_DAYS = 3

/** A code as far as the line reads it. */
export interface NeedsYouCode {
  id: string
  /** When it would end by itself. */
  ends_at: string
  /** When it was ended by hand, or null. */
  ended_at: string | null
  site_address?: string | null
}

/** A paper off a code as far as the line reads it. */
export interface NeedsYouCodePaper {
  signing_code_id: string | null
  status: string
  /** The moment of the signature. */
  signer_consented_at: string | null
}

/** One code's line. */
export interface CodeNeedsYouLine {
  codeId: string
  /** The site's address as the code kept it, or null for a code with no site. */
  site: string | null
  /** Papers signed after the code ended. */
  signedAfter: number
  /** Papers started off the code and not signed. */
  waiting: number
  /** When the code ended, in ms. */
  endedAtMs: number
}

const ms = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : Number.NaN)

/** When a code ended: by hand, else at its own time once that has passed. Null while it still works. */
export function codeEndedAtMs(code: Pick<NeedsYouCode, 'ends_at' | 'ended_at'>, nowMs: number): number | null {
  const byHand = ms(code.ended_at)
  if (!Number.isNaN(byHand)) return byHand
  const byTime = ms(code.ends_at)
  return !Number.isNaN(byTime) && byTime <= nowMs ? byTime : null
}

/**
 * The lines for the codes one person showed, newest ended first. A code that still works has none: its window says
 * what it needs to. A code that ended more than three days ago has none either.
 */
export function codeNeedsYouLines(codes: ReadonlyArray<NeedsYouCode>, papers: ReadonlyArray<NeedsYouCodePaper>, nowMs: number): CodeNeedsYouLine[] {
  const lines: CodeNeedsYouLine[] = []
  for (const code of codes) {
    const endedAtMs = codeEndedAtMs(code, nowMs)
    if (endedAtMs === null || nowMs - endedAtMs > CODE_NEEDS_YOU_DAYS * 86_400_000) continue
    let signedAfter = 0
    let waiting = 0
    for (const paper of papers) {
      if (paper.signing_code_id !== code.id) continue
      if (paper.status === 'signed') {
        const signedMs = ms(paper.signer_consented_at)
        if (!Number.isNaN(signedMs) && signedMs > endedAtMs) signedAfter += 1
      } else if (paper.status === 'sent') waiting += 1
    }
    if (signedAfter === 0 && waiting === 0) continue
    const site = (code.site_address ?? '').trim()
    lines.push({ codeId: code.id, site: site || null, signedAfter, waiting, endedAtMs })
  }
  return lines.sort((a, b) => b.endedAtMs - a.endedAtMs)
}

/** *2 signed after you closed your signing code* / *1 person has not signed off your signing code*. */
export function codeNeedsYouTitle(line: Pick<CodeNeedsYouLine, 'signedAfter' | 'waiting'>): string {
  if (line.signedAfter > 0) return `${line.signedAfter} signed after you closed your signing code`
  return line.waiting === 1 ? '1 person has not signed off your signing code' : `${line.waiting} people have not signed off your signing code`
}

/** The line under the title: the site, and whoever still waits when the title spoke of signatures. */
export function codeNeedsYouDetail(line: Pick<CodeNeedsYouLine, 'site' | 'signedAfter' | 'waiting'>): string {
  const parts: string[] = []
  if (line.site) parts.push(`The code was for ${line.site}.`)
  if (line.signedAfter > 0 && line.waiting > 0) parts.push(line.waiting === 1 ? '1 more person started and has not signed.' : `${line.waiting} more people started and have not signed.`)
  parts.push(line.signedAfter > 0 ? 'Each signed paper is on Agreements.' : 'Each keeps a signing link of their own for 14 days.')
  return parts.join(' ')
}

/**
 * Needs you holds one line a kind, so several codes in the three days are added up into one: the counts are summed,
 * and the site is named only when one code has a line. Null when no code has one.
 */
export function codeNeedsYouSum(lines: ReadonlyArray<CodeNeedsYouLine>): { signedAfter: number; waiting: number; site: string | null; codes: number } | null {
  if (lines.length === 0) return null
  return {
    signedAfter: lines.reduce((n, l) => n + l.signedAfter, 0),
    waiting: lines.reduce((n, l) => n + l.waiting, 0),
    site: lines.length === 1 ? lines[0]!.site : null,
    codes: lines.length,
  }
}

/**
 * The number beside the line: every person the line names, so the number and the words agree (finding 761). The title
 * names who signed after the code closed and the detail who started and has not signed, so the number is both groups.
 */
export function codeNeedsYouFigure(line: Pick<CodeNeedsYouLine, 'signedAfter' | 'waiting'>): string {
  return String(line.signedAfter + line.waiting)
}

/** The line as Needs you prints it, or null when no code has one. */
export function codeNeedsYouItem(lines: ReadonlyArray<CodeNeedsYouLine>): { title: string; detail: string; figure: string } | null {
  const sum = codeNeedsYouSum(lines)
  if (!sum) return null
  return { title: codeNeedsYouTitle(sum), detail: codeNeedsYouDetail(sum), figure: codeNeedsYouFigure(sum) }
}

/** Where the line's press leads: the Agreements list. */
export const CODE_NEEDS_YOU_HREF = '/documents?tab=agreements'
export const CODE_NEEDS_YOU_PRESS = 'Open Agreements'
