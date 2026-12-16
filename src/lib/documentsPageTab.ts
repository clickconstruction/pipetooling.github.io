/** Documents page primary tab (`?tab=`). Legacy `?tab=ledger` + `?ledger=` supported. `where-files-go` is the office's Drive tab (punch list #211); `photos` every photo uploaded (punch list #232); `painted-maps` every painted map (punch list #345); `agreements` every agreement on file, the office's and an estimator's to read (punch lists #376 and #403: a role without the tab is shown Estimates, which `Documents.tsx` decides); `builder` the Document builder, a dev's (punch list #404). The `upload` placeholder tab is gone; an old `?tab=upload` lands on estimates like any unknown value. */

export type DocumentsPageTab =
  | 'company'
  | 'search'
  | 'estimates'
  | 'bid-proposals'
  | 'jobs'
  | 'supply-invoices'
  | 'sent'
  | 'where-files-go'
  | 'photos'
  | 'painted-maps'
  | 'agreements'
  | 'builder'

export function parseDocumentsPageTabFromSearch(search: string): DocumentsPageTab {
  const p = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const t = p.get('tab')
  const l = p.get('ledger')

  if (t === 'company') return 'company'
  if (t === 'search') return 'search'
  if (t === 'supply-invoices') return 'supply-invoices'
  if (t === 'sent') return 'sent'
  if (t === 'where-files-go') return 'where-files-go'
  if (t === 'photos') return 'photos'
  if (t === 'painted-maps') return 'painted-maps'
  if (t === 'agreements') return 'agreements'
  if (t === 'builder') return 'builder'
  if (t === 'jobs') return 'jobs'
  if (t === 'bid-proposals') return 'bid-proposals'
  if (t === 'estimates') return 'estimates'

  if (t === 'ledger' || t === null || t === '') {
    if (l === 'bid-proposals') return 'bid-proposals'
    return 'estimates'
  }

  return 'estimates'
}

/**
 * The tab the page draws for this reader. Agreements is the office's (punch list #376) and the Document builder is a
 * dev's (punch list #404): a role without one that follows an old link to it is shown Estimates, the page's opening
 * tab, and never a blank page.
 */
export function shownDocumentsPageTab(tab: DocumentsPageTab, can: { agreements: boolean; builder: boolean }): DocumentsPageTab {
  if (tab === 'agreements' && !can.agreements) return 'estimates'
  if (tab === 'builder' && !can.builder) return 'estimates'
  return tab
}

/**
 * The page's four tabs, each with its pills (the person's pick of 2026-11-30, design C). Twelve tabs in one row read
 * as twelve pages. They are four groups, and each old tab is a pill under its group's tab. The ids in `?tab=` are
 * unchanged, so every address still lands: an id lights its group's tab and its own pill.
 */
export type DocumentsTabGroupId = 'records' | 'papers' | 'pictures' | 'company'

export type DocumentsTabGroup = { id: DocumentsTabGroupId; label: string; tabs: readonly DocumentsPageTab[] }

export const DOCUMENTS_TAB_GROUPS: readonly DocumentsTabGroup[] = [
  { id: 'records', label: 'Records', tabs: ['search', 'estimates', 'bid-proposals', 'jobs', 'supply-invoices'] },
  { id: 'papers', label: 'Signatures', tabs: ['agreements', 'builder', 'sent'] },
  { id: 'pictures', label: 'Photos & maps', tabs: ['photos', 'painted-maps'] },
  { id: 'company', label: 'Company', tabs: ['company', 'where-files-go'] },
]

/**
 * The words on each pill: each old tab's own, but for Company documents, since Company is now the tab over it. Every
 * label of the page, tab or pill, is in this file, here and in `DOCUMENTS_TAB_GROUPS`, so a rename is one line and no
 * address moves (the person renamed three of them on 2026-11-30: Signatures, Photos & maps, Company documents).
 */
export const DOCUMENTS_PILL_LABEL: Record<DocumentsPageTab, string> = {
  search: 'Search',
  estimates: 'Estimates',
  'bid-proposals': 'Bids',
  jobs: 'Jobs',
  'supply-invoices': 'Supply invoices',
  agreements: 'Agreements',
  builder: 'Document builder',
  sent: 'Sent copies',
  photos: 'Photos',
  'painted-maps': 'Painted maps',
  company: 'Company documents',
  'where-files-go': 'Where files go',
}

/** The group a tab id sits under. Every id sits under one. */
export function documentsGroupOf(tab: DocumentsPageTab): DocumentsTabGroupId {
  return DOCUMENTS_TAB_GROUPS.find((g) => g.tabs.includes(tab))?.id ?? 'records'
}

/**
 * The tabs a reader is shown, each with the pills they may see. `canSee` is the page's own role gate for an id, which
 * this does not move. A tab with no pill the reader may see is not drawn.
 */
export function documentsTabGroupsFor(canSee: (tab: DocumentsPageTab) => boolean): DocumentsTabGroup[] {
  return DOCUMENTS_TAB_GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter(canSee) })).filter((g) => g.tabs.length > 0)
}

/**
 * Where a press on a group's tab lands. The group that is open stays on its pill. Records opens on Estimates, where
 * the page has always opened, and any other group on its first pill the reader may see.
 */
export function documentsGroupLanding(group: DocumentsTabGroup, current: DocumentsPageTab): DocumentsPageTab {
  if (group.tabs.includes(current)) return current
  if (group.id === 'records' && group.tabs.includes('estimates')) return 'estimates'
  return group.tabs[0] ?? current
}

/** A tab with one pill draws no pill row: the tab itself is the pick. */
export function documentsGroupShowsPills(group: DocumentsTabGroup): boolean {
  return group.tabs.length > 1
}
