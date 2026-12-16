import { describe, expect, it } from 'vitest'
import { DOCUMENTS_PILL_LABEL, DOCUMENTS_TAB_GROUPS, documentsGroupLanding, documentsGroupOf, documentsGroupShowsPills, documentsTabGroupsFor, parseDocumentsPageTabFromSearch, shownDocumentsPageTab, type DocumentsPageTab } from './documentsPageTab'

describe('parseDocumentsPageTabFromSearch', () => {
  it('reads each tab by name, the Sent tab among them', () => {
    for (const tab of ['company', 'search', 'estimates', 'bid-proposals', 'jobs', 'supply-invoices', 'sent', 'where-files-go', 'photos', 'painted-maps', 'agreements', 'builder'] as const) {
      expect(parseDocumentsPageTabFromSearch(`?tab=${tab}`)).toBe(tab)
    }
  })

  it('opens on Estimates with no tab or one it does not know, and still reads the old ledger links', () => {
    expect(parseDocumentsPageTabFromSearch('')).toBe('estimates')
    expect(parseDocumentsPageTabFromSearch('?tab=nope')).toBe('estimates')
    expect(parseDocumentsPageTabFromSearch('?tab=upload')).toBe('estimates')
    expect(parseDocumentsPageTabFromSearch('?tab=ledger&ledger=bid-proposals')).toBe('bid-proposals')
  })

  it('shows Estimates to a reader without the Agreements tab, and every other tab as asked', () => {
    expect(shownDocumentsPageTab('agreements', { agreements: true, builder: false })).toBe('agreements')
    expect(shownDocumentsPageTab('agreements', { agreements: false, builder: false })).toBe('estimates')
    expect(shownDocumentsPageTab('jobs', { agreements: false, builder: false })).toBe('jobs')
    expect(shownDocumentsPageTab('sent', { agreements: true, builder: false })).toBe('sent')
  })

  it('shows the Document builder to a reader with the tab, and Estimates to one without it', () => {
    expect(shownDocumentsPageTab('builder', { agreements: true, builder: true })).toBe('builder')
    expect(shownDocumentsPageTab('builder', { agreements: true, builder: false })).toBe('estimates')
    expect(shownDocumentsPageTab('agreements', { agreements: true, builder: true })).toBe('agreements')
  })
})

describe('the page’s four tabs and their pills (design C)', () => {
  const ALL: DocumentsPageTab[] = ['company', 'search', 'estimates', 'bid-proposals', 'jobs', 'supply-invoices', 'sent', 'where-files-go', 'photos', 'painted-maps', 'agreements', 'builder']
  // What a primary or a superintendent may see: the gated five are the office's or a dev's.
  const FIELD = (id: DocumentsPageTab) => !['sent', 'agreements', 'company', 'where-files-go', 'builder'].includes(id)

  it('every tab id sits under one tab, and under no other', () => {
    for (const id of ALL) expect(DOCUMENTS_TAB_GROUPS.filter((g) => g.tabs.includes(id)).map((g) => g.id), id).toEqual([documentsGroupOf(id)])
    expect(DOCUMENTS_TAB_GROUPS.flatMap((g) => g.tabs).sort()).toEqual([...ALL].sort())
  })

  it('names the four tabs and which pills each holds, in the drawing’s order', () => {
    expect(DOCUMENTS_TAB_GROUPS.map((g) => [g.label, g.tabs.map((id) => DOCUMENTS_PILL_LABEL[id])])).toEqual([
      ['Records', ['Search', 'Estimates', 'Bids', 'Jobs', 'Supply invoices']],
      ['Signatures', ['Agreements', 'Document builder', 'Sent copies']],
      ['Photos & maps', ['Photos', 'Painted maps']],
      ['Company', ['Company documents', 'Where files go']],
    ])
  })

  it('every old address lights its own tab and its own pill', () => {
    expect(documentsGroupOf(parseDocumentsPageTabFromSearch('?tab=sent'))).toBe('papers')
    expect(documentsGroupOf(parseDocumentsPageTabFromSearch('?tab=where-files-go'))).toBe('company')
    expect(documentsGroupOf(parseDocumentsPageTabFromSearch('?tab=painted-maps'))).toBe('pictures')
    expect(documentsGroupOf(parseDocumentsPageTabFromSearch('?tab=ledger&ledger=bid-proposals'))).toBe('records')
    // With no tab named the page opens where it always has: Estimates, under Records.
    expect(parseDocumentsPageTabFromSearch('')).toBe('estimates')
    expect(documentsGroupOf('estimates')).toBe('records')
  })

  it('a dev is shown all four tabs with every pill', () => {
    expect(documentsTabGroupsFor(() => true)).toEqual(DOCUMENTS_TAB_GROUPS)
  })

  it('a field role is shown Records and Photos & maps alone: a tab with no pill they may see is not drawn', () => {
    expect(documentsTabGroupsFor(FIELD).map((g) => [g.label, g.tabs])).toEqual([
      ['Records', ['search', 'estimates', 'bid-proposals', 'jobs', 'supply-invoices']],
      ['Photos & maps', ['photos', 'painted-maps']],
    ])
  })

  it('an estimator, who has Agreements and Company documents alone of the gated ones, gets each as a tab with no pill row', () => {
    const groups = documentsTabGroupsFor((id) => !['sent', 'where-files-go', 'builder'].includes(id))
    const papers = groups.find((g) => g.id === 'papers')!
    const company = groups.find((g) => g.id === 'company')!
    expect(papers.tabs).toEqual(['agreements'])
    expect(company.tabs).toEqual(['company'])
    expect(documentsGroupShowsPills(papers)).toBe(false)
    expect(documentsGroupShowsPills(company)).toBe(false)
    expect(documentsGroupShowsPills(groups[0]!)).toBe(true)
  })

  it('a press on a tab stays on the open pill, opens Records on Estimates and any other tab on its first pill', () => {
    const [records, papers, pictures] = DOCUMENTS_TAB_GROUPS as [typeof DOCUMENTS_TAB_GROUPS[number], typeof DOCUMENTS_TAB_GROUPS[number], typeof DOCUMENTS_TAB_GROUPS[number]]
    expect(documentsGroupLanding(records, 'jobs')).toBe('jobs')
    expect(documentsGroupLanding(records, 'photos')).toBe('estimates')
    expect(documentsGroupLanding(papers, 'estimates')).toBe('agreements')
    expect(documentsGroupLanding(pictures, 'sent')).toBe('photos')
    // A reader without Agreements lands on the first pill they do have.
    expect(documentsGroupLanding({ ...papers, tabs: ['sent'] }, 'estimates')).toBe('sent')
  })
})
