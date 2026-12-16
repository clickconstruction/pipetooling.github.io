/**
 * The outside companies on a site, and who a press would ask to sign (punch list #439, the person's call of
 * 2026-11-29: "Yes, build those", to one press that asks every outside company on a site).
 *
 * A site's vendor paper was asked one company at a time, five or six presses each, and a company that should have
 * been asked and was not showed nowhere. The app already knows who is on a site, in five places: a supply house with
 * a job account, a supply house asked to price a bid there, a sub with a work order, a trade company awarded a trade,
 * and the job's own GC. This kernel makes one row a company out of them and says what a press would do with each:
 * ask it, send its paper again, leave it alone because it signed, or hold it with the reason.
 *
 * Pure. The reads are `siteCompaniesIo.ts`. Nothing here sends anything.
 */
import { batchOutcomeWords, countedLabel, type BatchOutcome } from '../batchWords'
import { shortDay } from '../jobs/jobPapers'
import { formatErrorMessage } from '../../utils/errorHandling'
import { isPartyPaperName } from '../contracts/paperParty'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'

export type SiteCompanyKind = 'supply_house' | 'sub' | 'trade' | 'gc'

/** One sighting of a company on the site, as a read found it. */
export type SiteCompanySeen = { kind: SiteCompanyKind; id: string; name: string; why: string; signer?: { name: string; email: string } | null }

/** One company on the site: every reason it is there, and who signs for it when someone with an address is on file. */
export type SiteCompany = { key: string; kind: SiteCompanyKind; id: string; name: string; whys: string[]; signer: { name: string; email: string } | null }

/** What the site's own papers say of a company: it signed, or its paper is out. A company with neither has no entry. */
export type SitePaperState = { status: 'signed' | 'out'; day: string | null; opened: boolean }

export type SiteAskState = 'ready' | 'out' | 'signed' | 'held'

/** One row of the window. */
export type SiteAskRow = SiteCompany & { state: SiteAskState; sub: string; who: string; chip: string | null; held: string | null }

export const SITE_WHY = {
  jobAccount: 'has a job account here',
  priceRequest: 'asked to price a bid here',
} as const

/** `a work order on Job 2391`. */
export const whyWorkOrder = (jobNumber: string | null | undefined): string => ((jobNumber ?? '').trim() ? `a work order on Job ${(jobNumber ?? '').trim()}` : 'a work order here')
/** `awarded Electrical`. */
export const whyAwarded = (trade: string | null | undefined): string => ((trade ?? '').trim() ? `awarded ${(trade ?? '').trim()}` : 'awarded a trade here')
/** `GC on Job 2391`. */
export const whyGc = (jobNumber: string | null | undefined): string => ((jobNumber ?? '').trim() ? `GC on Job ${(jobNumber ?? '').trim()}` : 'GC on a job here')

const KIND_WORDS: Record<SiteCompanyKind, string> = { supply_house: 'Supply house', sub: 'Sub', trade: 'Trade company', gc: 'GC' }

/** Where the Contract library opens: People, its Contracts tab. The ask window leads there when no paper is ticked. */
export const CONTRACT_LIBRARY_PATH = '/people?tab=contracts'

export const SITE_ASK_WORDS = {
  heading: 'Outside companies on this site',
  /** Under the heading on the development's page: what the press does, in one sentence. */
  pressLead: 'Ask each one to sign this site’s secrecy agreement, in one press.',
  open: 'Ask every outside company on this site…',
  title: 'Ask every outside company on this site',
  lead: 'These companies are on a job or a bid at this site. Each gets its own email with its own link.',
  /** In place of who signs, when nobody with an address is on file. */
  nobody: 'Nobody to sign is on file.',
  heldNoEmail: 'Held: no email on file.',
  none: 'Nothing waiting on an outside company. No company is on a job or a bid at this site yet.',
  /** Over the companies that hold the site's paper and are on no job or bid here. */
  others: 'Others with this paper for the site',
  othersLead: 'These are on no job or bid here. This window sends them nothing.',
  othersUnread: 'Who else holds this paper for the site did not read.',
  /** After the press that leads to the Contract library, when no paper there is ticked Secrecy agreement (finding 441). */
  noPaperTail: 'to tick one, then come back here.',
  site: 'Site',
  paper: 'Paper',
  notYet: 'Not yet',
} as const

const COMPANY = ['company', 'companies'] as const

/** The door of a company held for want of an address: a link where the app has one, else where to add it, in words. */
export function siteHeldDoor(row: Pick<SiteCompany, 'kind' | 'id'>): { href: string | null; words: string } {
  if (row.kind === 'gc') return { href: `/customers/${row.id}`, words: 'Open its record' }
  if (row.kind === 'supply_house') return { href: null, words: 'Add a rep with an email on Materials, under Supply Houses.' }
  if (row.kind === 'trade') return { href: null, words: 'Add its email on the company’s record.' }
  return { href: null, words: '' }
}

/** After a run: the toast, and the line over the companies that were not asked. */
export function siteAskOutcomeWords(done: number, failed: number): BatchOutcome {
  return batchOutcomeWords({ verb: 'send', past: 'asked', done, failed, noun: COMPANY })
}

/** One row a company: every reason kept in the order it was seen, and the first person with an address signs. */
export function gatherSiteCompanies(seen: ReadonlyArray<SiteCompanySeen>): SiteCompany[] {
  const byKey = new Map<string, SiteCompany>()
  for (const s of seen) {
    const id = (s.id ?? '').trim()
    const name = (s.name ?? '').trim()
    if (!id || !name) continue
    const key = `${s.kind}:${id}`
    const email = (s.signer?.email ?? '').trim()
    const signer = email ? { name: (s.signer?.name ?? '').trim(), email } : null
    const have = byKey.get(key)
    if (!have) {
      byKey.set(key, { key, kind: s.kind, id, name, whys: s.why ? [s.why] : [], signer })
      continue
    }
    if (s.why && !have.whys.includes(s.why)) have.whys.push(s.why)
    if (!have.signer && signer) have.signer = signer
  }
  return [...byKey.values()]
}

/** A person on file at a company, as a read found them. */
export type SiteContact = { id: string; name: string | null; email: string | null; role?: string | null; isDefault?: boolean | null }

/**
 * Who signs for a supply house: the rep its job account names, else the rep it keeps for job accounts, else its
 * default person, else anyone there with an address, else whoever a price request was sent to. Null with nobody.
 */
export function supplyHouseSigner(contacts: ReadonlyArray<SiteContact>, repContactId: string | null | undefined, sentTo: { name: string | null; email: string | null } | null = null): { name: string; email: string } | null {
  const withEmail = contacts.filter((c) => (c.email ?? '').trim() !== '')
  const pick = withEmail.find((c) => repContactId != null && c.id === repContactId) ?? withEmail.find((c) => c.role === 'job_accounts') ?? withEmail.find((c) => c.isDefault === true) ?? withEmail[0]
  if (pick) return { name: (pick.name ?? '').trim(), email: (pick.email ?? '').trim() }
  const email = (sentTo?.email ?? '').trim()
  return email ? { name: (sentTo?.name ?? '').trim(), email } : null
}

/** `Supply house · has a job account here`. A GC's reason already says what it is. */
export function siteCompanySub(company: SiteCompany): string {
  const whys = company.whys.join(' · ')
  return company.kind === 'gc' ? whys : [KIND_WORDS[company.kind], whys].filter(Boolean).join(' · ')
}

const ORDER: Record<SiteAskState, number> = { ready: 0, out: 1, signed: 2, held: 3 }

/**
 * What a press would do with each company, the ones it asks first. A company that signed for the site is never asked
 * again. A paper that is out goes again. A company with nobody to sign is held, with its reason. A sub is asked as
 * any company is, since a sub's own paper can name a site (v2.8827).
 */
export function siteAskRows(companies: ReadonlyArray<SiteCompany>, states: ReadonlyMap<string, SitePaperState>): SiteAskRow[] {
  const rows = companies.map((c): SiteAskRow => {
    const sub = siteCompanySub(c)
    const who = c.signer ? [c.signer.name, c.signer.email].filter(Boolean).join(' · ') : SITE_ASK_WORDS.nobody
    const paper = states.get(c.key)
    const day = shortDay(paper?.day ?? null)
    if (paper?.status === 'signed') return { ...c, sub, who, state: 'signed', chip: day ? `signed ${day}` : 'signed', held: null }
    if (!c.signer) return { ...c, sub, who, state: 'held', chip: null, held: SITE_ASK_WORDS.heldNoEmail }
    if (paper?.status === 'out') return { ...c, sub, who, state: 'out', chip: `sent${day ? ` ${day}` : ''}, ${paper.opened ? 'opened, not signed' : 'never opened'}`, held: null }
    return { ...c, sub, who, state: 'ready', chip: null, held: null }
  })
  return rows.map((r, i) => ({ r, i })).sort((a, b) => ORDER[a.r.state] - ORDER[b.r.state] || a.i - b.i).map((x) => x.r)
}

/** The rows a press can ask: every one starts ticked. */
export function siteAskable(rows: ReadonlyArray<SiteAskRow>): string[] {
  return rows.filter((r) => r.state === 'ready' || r.state === 'out').map((r) => r.key)
}

/** `Ask 3 companies to sign`: exactly what the press does, with its count. Dead with nobody ticked. */
export function siteAskButton(ticked: number): { label: string; dead: boolean } {
  return ticked > 0 ? { label: `${countedLabel('Ask', ticked, COMPANY)} to sign`, dead: false } : { label: 'Nobody to ask', dead: true }
}

/** Under the list: what the press leaves alone, and each paper that goes again by its company's name. */
export function siteAskSummary(rows: ReadonlyArray<SiteAskRow>, ticked: ReadonlySet<string>): string {
  const signed = rows.filter((r) => r.state === 'signed').length
  const held = rows.filter((r) => r.state === 'held').length
  const again = rows.filter((r) => r.state === 'out' && ticked.has(r.key)).map((r) => r.name)
  const out: string[] = []
  if (signed > 0) out.push(`${signed} ${signed === 1 ? 'has' : 'have'} signed.`)
  if (held > 0) out.push(`${held} ${held === 1 ? 'is' : 'are'} held.`)
  if (again.length === 1) out.push(`${again[0]} is sent its paper again.`)
  else if (again.length > 1) out.push(`${again.length} are sent their paper again.`)
  return out.join(' ')
}

/** The most companies the confirm names one by one. A site with more says how many more go. */
export const SITE_ASK_CONFIRM_NAMED = 20

/**
 * The confirm before any email goes (finding 530, the person's yes of 2026-11-29). The window ticks every company it
 * can ask, and one press emailed them all: on a test site that list held real supply houses. So the press now says
 * who it is about to write to, each company with who signs and the address the email goes to, and the confirm's own
 * press names the act and its count. Null with nobody ticked: there is nothing to confirm.
 */
export function siteAskConfirm(rows: ReadonlyArray<SiteAskRow>, ticked: ReadonlySet<string>, documentName: string, siteLabel: string): { title: string; message: string; confirmLabel: string } | null {
  const going = rows.filter((r) => ticked.has(r.key) && (r.state === 'ready' || r.state === 'out'))
  const n = going.length
  if (n === 0) return null
  const paper = documentName.trim() || 'the paper'
  const site = siteLabel.trim()
  const lines = going.slice(0, SITE_ASK_CONFIRM_NAMED).map((r) => {
    const who = [r.signer?.name, r.signer?.email].map((s) => (s ?? '').trim()).filter(Boolean).join(', ')
    return `${r.name}: ${who || SITE_ASK_WORDS.nobody}${r.state === 'out' ? '. Its paper is sent again.' : ''}`
  })
  const more = n - lines.length
  if (more > 0) lines.push(`And ${more} more ${more === 1 ? COMPANY[0] : COMPANY[1]}.`)
  const lead = `${n === 1 ? 'One email goes' : `${n} emails go`} out now, each with ${paper} and its own signing link${site ? `, for ${site}` : ''}. An email cannot be taken back.`
  return {
    title: `${countedLabel('Email', n, COMPANY)}?`,
    message: `${lead}\n\n${lines.join('\n')}`,
    confirmLabel: countedLabel('Email', n, COMPANY),
  }
}

/** The columns of a paper's row that say where it stands. */
export type SitePaperRow = { person_name: string | null; document_name: string | null; status: string | null; signed_at?: string | null; sent_at?: string | null; signer_last_viewed_at?: string | null }

/**
 * What the site's own papers say of each company, for one paper by its name. `names` holds, for a company, the names
 * its papers are kept under: one for each contact that is the company. `rows` are the papers that name this site. A
 * signature wins over a copy that is out. A draft never sent is nothing yet.
 */
export function sitePaperStates(companies: ReadonlyArray<SiteCompany>, names: ReadonlyMap<string, ReadonlyArray<string>>, rows: ReadonlyArray<SitePaperRow>, documentName: string): Map<string, SitePaperState> {
  const out = new Map<string, SitePaperState>()
  for (const c of companies) {
    const mine = new Set(names.get(c.key) ?? [])
    if (mine.size === 0) continue
    const papers = rows.filter((r) => r.document_name === documentName && r.person_name != null && mine.has(r.person_name))
    const signed = papers.find((r) => r.status === 'signed')
    if (signed) {
      out.set(c.key, { status: 'signed', day: (signed.signed_at ?? '').slice(0, 10) || null, opened: true })
      continue
    }
    const sent = papers.filter((r) => r.status === 'sent').sort((a, b) => (b.sent_at ?? '').localeCompare(a.sent_at ?? ''))[0]
    if (sent) out.set(c.key, { status: 'out', day: (sent.sent_at ?? '').slice(0, 10) || null, opened: (sent.signer_last_viewed_at ?? '') !== '' })
  }
  return out
}

/** What a run did: the companies asked, and each one that was not, by name with its reason. */
// ── Whoever else holds the site's paper (finding 531) ────────────────────────────────────────────────────────────────

/**
 * The site's papers that no listed company holds: a company that signed, or was sent, the paper for this site through
 * **Send a paper**, and is on no job or bid here. The window lists them so it reads whole, and asks them nothing.
 *
 * Only an outside party's paper counts, and a roster sub's own: our own people sign the same paper for a site, and
 * they are counted on the packet and never named. A draft never sent is nothing yet.
 */
export function siteOtherPaperIds(
  names: ReadonlyMap<string, ReadonlyArray<string>>,
  rows: ReadonlyArray<SitePaperRow & { id: string }>,
  documentName: string,
  subNames: ReadonlySet<string> = new Set(),
): string[] {
  const listed = new Set<string>()
  for (const held of names.values()) for (const n of held) listed.add(n)
  return rows
    .filter((r) => r.document_name === documentName && (r.status === 'signed' || r.status === 'sent'))
    .filter((r) => r.person_name != null && !listed.has(r.person_name) && (isPartyPaperName(r.person_name) || subNames.has(r.person_name)))
    .map((r) => r.id)
}

/** One such paper as its own row says it. */
export type SiteOtherPaper = SitePaperRow & { id: string; party_name?: string | null; signer_name?: string | null; signer_printed_name?: string | null }

/** One holder on no job or bid here, as the window lists them. */
export type SiteOtherHolder = { key: string; name: string; who: string; chip: string; signed: boolean }

/**
 * Those papers as rows of the window, one a holder: a signature wins over a copy that is out, and the newest copy
 * out stands for the rest. The signed come first, then by name.
 */
export function siteOtherHolders(papers: ReadonlyArray<SiteOtherPaper>): SiteOtherHolder[] {
  const byHolder = new Map<string, SiteOtherPaper[]>()
  for (const p of papers) {
    const key = (p.person_name ?? '').trim()
    if (!key || (p.status !== 'signed' && p.status !== 'sent')) continue
    byHolder.set(key, [...(byHolder.get(key) ?? []), p])
  }
  const out: SiteOtherHolder[] = []
  for (const [key, mine] of byHolder) {
    const signed = mine.find((p) => p.status === 'signed')
    const paper = signed ?? [...mine].sort((a, b) => (b.sent_at ?? '').localeCompare(a.sent_at ?? ''))[0]!
    const signer = (paper.signer_printed_name ?? '').trim() || (paper.signer_name ?? '').trim()
    // A party's paper is filed under a stored name, so the company is the name the paper kept. A sub's is their own.
    const name = (paper.party_name ?? '').trim() || (isPartyPaperName(key) ? signer : key) || 'A company'
    // The day signed is a date as kept. The moment sent is an instant, read in the company's own day.
    const day = shortDay(signed ? (paper.signed_at ?? '').slice(0, 10) || null : paper.sent_at ? calendarYmdInAppTzFromIso(paper.sent_at) : null)
    const chip = signed ? (day ? `signed ${day}` : 'signed') : `sent${day ? ` ${day}` : ''}, ${(paper.signer_last_viewed_at ?? '') !== '' ? 'opened, not signed' : 'never opened'}`
    out.push({ key, name, who: signer && signer !== name ? signer : '', chip, signed: Boolean(signed) })
  }
  return out.sort((a, b) => Number(b.signed) - Number(a.signed) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key))
}

export type SiteAskOutcome = { done: string[]; failed: Array<{ key: string; name: string; reason: string }> }

/**
 * Ask each ticked company in turn. A company that fails is named with its reason and the run goes on: a hold on one
 * never stops the rest. A held row and a signed one are never asked, ticked or not.
 */
export async function runSiteAsk(rows: ReadonlyArray<SiteAskRow>, ticked: ReadonlySet<string>, askOne: (row: SiteAskRow) => Promise<void>): Promise<SiteAskOutcome> {
  const out: SiteAskOutcome = { done: [], failed: [] }
  for (const row of rows) {
    if (!ticked.has(row.key) || (row.state !== 'ready' && row.state !== 'out')) continue
    try {
      await askOne(row)
      out.done.push(row.key)
    } catch (e) {
      out.failed.push({ key: row.key, name: row.name, reason: formatErrorMessage(e, 'The paper was not sent.') })
    }
  }
  return out
}
