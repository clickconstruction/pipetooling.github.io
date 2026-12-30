/**
 * The Legal desk's address (punch list #182, PR 1): the desk is a page at `/legal-desk`, and
 * what it shows is in the address, so a reload keeps your place and the address bar is the
 * link to paste. `?account=<payer key>` is the account, `&tab=` one of the eight tabs by a plain
 * name, `&view=map` the county map, and since v2.6166 `&doc=<id>` with `&tab=evidence` the
 * Evidence row to land on (Show on Evidence from the Timeline), lit when the tab opens. The default
 * view and the default tab are never written, and `doc` rides only with its tab.
 *
 * `/legal` is the firm's own portal, so the desk's route is `/legal-desk`.
 *
 * The links in the wild keep working: `/jobs?tab=stages&legal=1`, `?legal=<key>` and
 * `&legalTab=fees|timeline` (the Dashboard's Needs you line, the guides, bookmarks) are mapped
 * by `legalDeskRedirect` and the Jobs page sends them here with `replace`.
 */

/**
 * The Legal desk's tabs and its two views. Their home is here, beside the kernel that reads and writes the desk's
 * address (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/jobs/legal/legalDeskShared.tsx` exports them again.
 */
export const TABS = ['narrative', 'account', 'paper', 'evidence', 'communications', 'fees_steps', 'timeline', 'themes'] as const
export type Tab = (typeof TABS)[number] | 'overview'
export type DeskView = 'accounts' | 'map' | 'actions'

export const LEGAL_DESK_PATH = '/legal-desk'

/** The eight tabs by the names the address uses. `fees` is the old name of `firm` and still reads; `themes` is By theme (v2.6588). */
const TAB_BY_ADDRESS: Record<string, Tab> = {
  overview: 'overview',
  narrative: 'narrative',
  account: 'account',
  paper: 'paper',
  evidence: 'evidence',
  communications: 'communications',
  firm: 'fees_steps',
  fees: 'fees_steps',
  timeline: 'timeline',
  themes: 'themes',
}

const ADDRESS_BY_TAB: Record<Tab, string> = {
  overview: 'overview',
  narrative: 'narrative',
  account: 'account',
  paper: 'paper',
  evidence: 'evidence',
  communications: 'communications',
  fees_steps: 'firm',
  timeline: 'timeline',
  themes: 'themes',
}

/** The tab the desk opens on when the address names none. */
export const LEGAL_DESK_DEFAULT_TAB: Tab = 'account'

export type LegalDeskAddress = {
  /** The payer key of the account to show; null for the rail's own pick. */
  account: string | null
  /** Which tab; null when the address names none (the default applies). */
  tab: Tab | null
  view: DeskView
  /** The Evidence row to land on (v2.6166); null when none, and always null off the Evidence tab. */
  doc: string | null
}

/** The tab an address word names, or null for a word the desk does not know. */
export function legalDeskTabFromWord(word: string | null | undefined): Tab | null {
  if (!word) return null
  return TAB_BY_ADDRESS[word] ?? null
}

/** The address of a tab, a view and an account: `/legal-desk?account=…&tab=…` or `/legal-desk?view=map`; with `doc`, `&tab=evidence&doc=<id>`. */
export function legalDeskHref(parts: { account?: string | null; tab?: Tab | null; view?: DeskView | null; doc?: string | null } = {}): string {
  const q = new URLSearchParams()
  if (parts.account) q.set('account', parts.account)
  if (parts.tab && parts.tab !== LEGAL_DESK_DEFAULT_TAB) q.set('tab', ADDRESS_BY_TAB[parts.tab])
  // v2.6166: the Evidence row to land on rides only with its tab; on any other tab the word is dropped.
  if (parts.doc && parts.tab === 'evidence') q.set('doc', parts.doc)
  // The map keeps the account and the tab in the address: Accounts brings them back as they were.
  if (parts.view === 'map' || parts.view === 'actions') q.set('view', parts.view)
  const s = q.toString()
  return s ? `${LEGAL_DESK_PATH}?${s}` : LEGAL_DESK_PATH
}

/** What the address asks the desk to show. An unknown tab word reads as no tab. */
export function legalDeskFromSearch(search: URLSearchParams): LegalDeskAddress {
  const account = (search.get('account') ?? '').trim()
  const tab = legalDeskTabFromWord(search.get('tab'))
  const doc = (search.get('doc') ?? '').trim()
  return {
    account: account || null,
    tab,
    view: search.get('view') === 'map' ? 'map' : search.get('view') === 'actions' ? 'actions' : 'accounts',
    doc: tab === 'evidence' && doc ? doc : null,
  }
}

/**
 * The old links, mapped: `?legal=1` / `?legal=true` opens the desk, `?legal=<key>` one account,
 * `&legalTab=fees` the firm tab and `&legalTab=timeline` the timeline. Null when the search
 * carries no `legal` param, so the caller leaves the page alone.
 */
export function legalDeskRedirect(search: URLSearchParams): string | null {
  const legal = search.get('legal')
  if (legal == null || legal === '') return null
  const account = legal === '1' || legal === 'true' ? null : legal
  return legalDeskHref({ account, tab: legalDeskTabFromWord(search.get('legalTab')) })
}

// A scoped door also works for matters whose jobs never entered Collections.
export function communicationsHref(scope: { job: string } | { matter: string }): string {
  return LEGAL_DESK_PATH + '?' + new URLSearchParams({ tab: 'communications', ...scope }).toString()
}

/** The Pipeline's own address; its one-shot doors (`?stagesJob=`, `?chase=1`, `?lienwindow=`) ride on it. */
export const PIPELINE_HREF = '/jobs?tab=stages'

/** The Pipeline opened at a job's row: the desk's door back onto the board. */
export function pipelineJobHref(jobId: string): string {
  return `${PIPELINE_HREF}&stagesJob=${encodeURIComponent(jobId)}`
}
