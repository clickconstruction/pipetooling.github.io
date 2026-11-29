/**
 * Documents → Agreements, sending a paper from the tab (punch list #376, the second train). One press picks a paper
 * from the Contract Book, then a person, then opens the Send for signature window: People → Contracts' quick send, on
 * this page. The Book's papers come through `pickablePapers`, the rule a job's Add a paper uses, so the customer's
 * contracts and the flows' own papers stay out here as they do there. Who can be picked is the living roster.
 *
 * Pure: no React, no supabase. The reads are `agreementsSendIo.ts`; the pick's plan is `contractsQuickSend.ts`.
 */
import { pickablePapers, type BookPaperRow, type PickablePaper } from '../jobs/jobPapers'
import type { RosterPerson } from '../people/rosterPeople'
import { companyByPersonName, type PersonCompanyLink, type SubCompany } from '../people/subCompanies'

export const SEND_A_PAPER_LABEL = 'Send a paper'

/**
 * A paper built from settings in the paper step (punch list #439). It is put together for one job's settings, so no
 * copy of it goes from here: the send's own content check and the database both refuse one, and they did so only at
 * **Send email**, after a contact had been written. The row says why and where its words become a paper that can go.
 */
export const BUILT_PAPER_SEND_WORDS = {
  why: 'Built from settings, so it goes from a job. To send it to a company, keep its words as a paper first.',
  /** The door to Settings → Contracts and clauses, where **Keep its words as a paper** is. */
  door: 'Open Contracts and clauses',
} as const

/** The same, when another door names the paper: said once, and nothing opens. */
export function builtPaperSendRefusal(documentName: string): string {
  return `${documentName.trim() || 'This paper'} is built from settings, so it goes from a job. Keep its words as a paper first, then send that.`
}

/**
 * The paper step's own words. The window that keeps the papers has been the **Contract library** since v2.1411, and
 * the step's press to it says so, so its lead, its empty line and its failed read say that name too (finding 522).
 */
export const SEND_A_PAPER_WORDS = {
  lead: 'Pick a paper from the Contract library. You pick who it is with next.',
  /** The noun of the empty line, *No papers to send yet.*, which the press **Contract library** follows. */
  emptyNoun: 'papers to send',
  unread: 'The Contract library did not read.',
} as const

/**
 * The day a paper was signed, as its row keeps it (finding 548). `person_contract_documents.signed_at` is a day with
 * no time. Read as an instant it is midnight UTC, which is the evening before in the company's zone, so the
 * site hold said the day before the paper's row and its record did. The first ten characters are the day.
 */
export function signedDayYmd(signedAt: string | null | undefined): string {
  const day = (signedAt ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : ''
}

/**
 * A row of a list under a find box, on a phone with the keyboard up (finding 509). A tap on a row took the cursor out
 * of the box first: the keyboard went down, the list moved under the finger, and the tap picked nothing. A row that
 * spreads this keeps the cursor in the box when it is pressed, so the first tap picks. Scrolling the list by a row
 * still scrolls: the pick stays on the click.
 */
export const KEEPS_THE_KEYBOARD = {
  onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
} as const

/** What the paper step offers: one entry per named paper in the Contract Book, its newest copy. */
export function sendablePapers(book: readonly BookPaperRow[]): PickablePaper[] {
  return pickablePapers(book, []).map((p) => (p.built ? { ...p, from: BUILT_PAPER_SEND_WORDS.why } : p))
}

/** True when the Book's paper of that name is built from settings, so no copy of it goes from Send a paper. */
export function isBuiltPaperName(book: readonly BookPaperRow[], documentName: string): boolean {
  return sendablePapers(book).some((p) => p.built && p.paperName === documentName)
}

/** The papers a typed word keeps: every word found in the paper's name, without case. Nothing typed keeps all. */
export function papersMatching(papers: readonly PickablePaper[], typed: string): PickablePaper[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...papers]
  return papers.filter((p) => {
    const name = p.paperName.toLowerCase()
    return words.every((w) => name.includes(w))
  })
}

/**
 * The living roster for **Who is it with?** (punch list #403): each person once, by the name their papers are filed
 * under, with whether the roster says sub. The same people `sendRosterNames` names.
 */
export function sendRoster(roster: ReadonlyArray<Pick<RosterPerson, 'account_kind' | 'is_archived' | 'roster_name' | 'account_name' | 'pay_name' | 'kind'>>): Array<{ name: string; sub: boolean }> {
  const people = new Map<string, { name: string; sub: boolean }>()
  for (const r of roster) {
    if (r.account_kind !== 'person' || r.is_archived) continue
    const name = (r.roster_name ?? r.account_name ?? r.pay_name ?? '').trim()
    if (name && !people.has(name.toLowerCase())) people.set(name.toLowerCase(), { name, sub: r.kind === 'sub' })
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * The send roster with each person's trade company (punch list #403, step 6), so **Who is it with?** finds a worker by
 * the company's name. A name two roster rows share gets no company, as People draws it. With no links read (anyone but
 * the office's four roles) the roster is as it was.
 */
export function sendRosterWithCompanies(
  people: ReadonlyArray<{ name: string; sub: boolean }>,
  roster: ReadonlyArray<Pick<RosterPerson, 'person_id' | 'account_kind' | 'is_archived' | 'roster_name' | 'account_name' | 'pay_name'>>,
  links: readonly PersonCompanyLink[],
  companies: readonly SubCompany[],
): Array<{ name: string; sub: boolean; company?: string }> {
  if (links.length === 0) return [...people]
  const named = roster
    .filter((r) => r.account_kind === 'person' && !r.is_archived && r.person_id)
    .map((r) => ({ id: r.person_id as string, name: (r.roster_name ?? r.account_name ?? r.pay_name ?? '').trim() }))
    .filter((r) => r.name !== '')
  const places = companyByPersonName(named, links, companies)
  return people.map((p) => {
    const place = places.get(p.name)
    return place ? { ...p, company: place.company.name } : p
  })
}

/**
 * Who a paper can go to: each living person once, by the name their papers are filed under, A to Z. A twin, a sample
 * account and a tester are not people, and an archived person is not sent a new paper.
 */
export function sendRosterNames(roster: ReadonlyArray<Pick<RosterPerson, 'account_kind' | 'is_archived' | 'roster_name' | 'account_name' | 'pay_name'>>): string[] {
  const names = new Map<string, string>()
  for (const r of roster) {
    if (r.account_kind !== 'person' || r.is_archived) continue
    const name = (r.roster_name ?? r.account_name ?? r.pay_name ?? '').trim()
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name)
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b))
}
