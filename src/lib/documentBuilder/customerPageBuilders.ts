/**
 * A builder on a GC's own page (punch list #404, step 9): what the page reads out of the customer portal's answer, where
 * each one sits, and the words of its block. A GC is a customer who is the GC on a job with us. The office sends them
 * a builder, about one job or about all their jobs, and it is then on the page they already open.
 *
 * A GC looks, and nothing here sends anything but the mark that they opened it. Since step 10 a builder the office
 * switched to *Look, then send their picks* also lets them send the levels they picked, at the end of the walk. The
 * picks set nothing: the office reads them. The words of that press are `gcPicksPress`.
 *
 * Every word is a placeholder in plain words. A GC reads the builder's name as *Secrecy on your jobs*: *Sub NDA* is the
 * owner's word for it, and the press alone carries it, as the drawing has it.
 *
 * Pure: no React, no supabase.
 */
import { formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { parsePaperDef } from './definition'
import type { PaperDef, PaperSettings } from './documentBuilder'

export type CustomerBuilder = {
  sendId: string
  builderKey: string
  /** The job it is about, and that job's label on the page. Both null when it is about all their jobs. */
  aboutJobId: string | null
  aboutJob: string | null
  revision: number
  /** The builder as published. */
  def: PaperDef
  /** The day they last opened it. Null until they do. */
  openedOn: string | null
  opened: boolean
  changed: boolean
  /** The office let a GC send their picks from this builder. False is look only. */
  canSendPicks: boolean
  /** The day they last sent their picks from this send. Null when they never did. */
  picksSentOn: string | null
}

/** The builders out of the customer portal's answer. A function deployed before this sends none, and the page draws no block. */
export function customerBuildersFrom(raw: unknown): CustomerBuilder[] {
  if (!Array.isArray(raw)) return []
  const out: CustomerBuilder[] = []
  for (const one of raw) {
    if (typeof one !== 'object' || one === null) continue
    const r = one as Record<string, unknown>
    if (typeof r.sendId !== 'string' || !r.sendId || typeof r.builderKey !== 'string' || !r.builderKey || typeof r.revision !== 'number') continue
    // A builder that does not read as a paper is left out, never half drawn on a customer's page.
    const parsed = parsePaperDef(r.contents)
    if (!parsed.ok) continue
    const aboutJobId = typeof r.aboutJobId === 'string' && r.aboutJobId ? r.aboutJobId : null
    out.push({
      sendId: r.sendId,
      builderKey: r.builderKey,
      aboutJobId,
      aboutJob: aboutJobId && typeof r.aboutJob === 'string' && r.aboutJob.trim() ? r.aboutJob.trim() : null,
      revision: r.revision,
      def: parsed.def,
      openedOn: typeof r.openedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.openedOn) ? r.openedOn : null,
      opened: r.opened === true,
      changed: r.changed === true,
      // A function deployed before step 10 sends neither, and the builder is then to look at.
      canSendPicks: r.canSendPicks === true,
      picksSentOn: r.canSendPicks === true && typeof r.picksSentOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.picksSentOn) ? r.picksSentOn : null,
    })
  }
  return out
}

/**
 * Where the builders sit on the page: one about all their jobs at the top, and one about a job under that job. A job
 * keeps the order the page lists its jobs in, and a job the page does not list comes after, by its label.
 */
export function placeCustomerBuilders(builders: ReadonlyArray<CustomerBuilder>, jobOrder: ReadonlyArray<string> = []): { top: CustomerBuilder[]; byJob: Array<{ jobId: string; job: string; builders: CustomerBuilder[] }> } {
  const top = builders.filter((b) => b.aboutJobId == null)
  const byJob = new Map<string, { jobId: string; job: string; builders: CustomerBuilder[] }>()
  for (const b of builders) {
    if (b.aboutJobId == null) continue
    const at = byJob.get(b.aboutJobId) ?? { jobId: b.aboutJobId, job: b.aboutJob ?? 'Job', builders: [] }
    at.builders.push(b)
    byJob.set(b.aboutJobId, at)
  }
  const place = (id: string) => {
    const i = jobOrder.indexOf(id)
    return i < 0 ? jobOrder.length : i
  }
  return { top, byJob: [...byJob.values()].sort((a, b) => place(a.jobId) - place(b.jobId) || a.job.localeCompare(b.job)) }
}

export type CustomerBuilderChip = { tone: 'new' | 'changed'; words: string }

/** The words of one builder's block. `company` is our name, as the page's letterhead has it. */
export function customerBuilderWords(builder: Pick<CustomerBuilder, 'aboutJobId' | 'opened' | 'changed' | 'openedOn'> & Partial<Pick<CustomerBuilder, 'canSendPicks' | 'picksSentOn'>>, company: string): { title: string; chip: CustomerBuilderChip | null; says: string; open: string; close: string; fine: string } {
  const jobs = builder.aboutJobId == null ? 'your jobs' : 'this job'
  const us = company.trim() || 'our company'
  const chip: CustomerBuilderChip | null = builder.changed ? { tone: 'changed', words: 'Changed since you opened it' } : !builder.opened ? { tone: 'new', words: 'New' } : null
  const openedLine = builder.openedOn ? `You opened this on ${formatWorkDateYmdMonthDayShort(builder.openedOn)}. ` : ''
  return {
    title: `Secrecy on ${jobs}`,
    chip,
    says: `See how ${us} binds the people it brings onto ${jobs}. Pick a level and read what it asks.`,
    open: 'Open the Sub NDA builder',
    close: 'Close the builder',
    fine: builder.canSendPicks
      ? `${openedLine}${builder.picksSentOn ? `You sent your picks on ${formatWorkDateYmdMonthDayShort(builder.picksSentOn)}. ` : ''}You can send your picks to ${us} at the end. Nothing is set until they confirm.`
      : `${openedLine}You can look. Nothing is sent.`,
  }
}

/** Where a send of picks stands on the page this visit. `sentOn` is the day of a send that landed, as the function said it. */
export type GcPicksState = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent'; sentOn: string | null; picks: PaperSettings } | { kind: 'failed'; said: string | null }

/**
 * The refusals of a send of picks that a GC can act on, by the `code` the function answers with. The words are the
 * function's own (`BUILDER_PICKS_WORDS` in `supabase/functions/_shared/documentBuilderPicks.ts`), held here because
 * a public page shows no server sentence it does not know. A test holds the two copies together.
 */
export const GC_PICKS_REFUSALS: Readonly<Record<string, string>> = {
  gone: 'That builder is no longer on your page.',
  lookOnly: 'This builder is to look at. Nothing is sent from it.',
  changed: 'This builder changed since you opened it. Reload the page to see the new one.',
  tooMany: 'That is many sends in one hour. Try again later, or call our office.',
}

/** The words of a keyed refusal, or null for one the page words by its class alone. */
export function gcPicksRefusal(body: unknown): string | null {
  const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : null
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(GC_PICKS_REFUSALS, code) ? (GC_PICKS_REFUSALS[code] ?? null) : null
}

/** True when two sets of picks are the same choice on every page. */
export function samePicks(a: PaperSettings, b: PaperSettings): boolean {
  if (a.off !== b.off || a.basis !== b.basis) return false
  const keys = new Set([...Object.keys(a.topics), ...Object.keys(b.topics)])
  for (const k of keys) if (a.topics[k] !== b.topics[k]) return false
  return true
}

/**
 * The last press of the walk on a GC's own page, and the line under it. While the paper is Off the flow keeps its own
 * dead press and its own line, so this answers nothing for it. After a send the press is dead until a pick changes:
 * the same picks are never sent twice by a second tap.
 */
export function gcPicksPress(state: GcPicksState, held: PaperSettings, company: string): { label?: string; dead?: boolean; note?: string } {
  if (held.off) return {}
  const us = company.trim() || 'our company'
  const label = `Send these picks to ${us}`
  const unset = `Nothing is set until ${us} confirms.`
  if (state.kind === 'sending') return { label: 'Sending your picks…', dead: true, note: unset }
  if (state.kind === 'failed') return { label, dead: false, note: state.said ? `${state.said} Your picks were not sent.` : 'Your picks were not sent.' }
  if (state.kind === 'sent') {
    const day = state.sentOn ? ` on ${formatWorkDateYmdMonthDayShort(state.sentOn)}` : ''
    if (samePicks(state.picks, held)) return { label, dead: true, note: `Sent${day}. ${us} will read your picks. ${unset}` }
    return { label, dead: false, note: `You sent other picks${day}. This sends these ones too. ${unset}` }
  }
  return { label, dead: false, note: unset }
}
