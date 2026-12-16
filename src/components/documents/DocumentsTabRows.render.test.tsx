// @vitest-environment jsdom
/**
 * The Documents page's two rows (design C, the person's pick of 2026-11-30): four tabs and the open tab's pills. A
 * dev sees all four. A field role sees Records and Photos & maps. A tab with one pill draws no pill row. A press hands
 * the page an id it already knows, so every address still lands.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { documentsTabGroupsFor, type DocumentsPageTab } from '../../lib/documentsPageTab'
import { DocumentsTabRows } from './DocumentsTabRows'

afterEach(cleanup)

const DEV = () => true
const FIELD = (id: DocumentsPageTab) => !['sent', 'agreements', 'company', 'where-files-go', 'builder'].includes(id)
const ESTIMATOR = (id: DocumentsPageTab) => !['sent', 'where-files-go', 'builder'].includes(id)
const names = (el: HTMLElement) => within(el).getAllByRole('button').map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`)

function rows(canSee: (id: DocumentsPageTab) => boolean, tab: DocumentsPageTab, phone = false) {
  const onPick = vi.fn()
  render(<DocumentsTabRows groups={documentsTabGroupsFor(canSee)} tab={tab} phone={phone} onPick={onPick} />)
  return onPick
}

describe('the Documents page’s tabs and pills', () => {
  it('a dev sees four tabs, and the open tab’s pills with the open one lit', () => {
    rows(DEV, 'estimates')
    expect(names(screen.getByTestId('documents-tabs'))).toEqual(['Records*', 'Signatures', 'Photos & maps', 'Company'])
    expect(names(screen.getByTestId('documents-pills'))).toEqual(['Search', 'Estimates*', 'Bids', 'Jobs', 'Supply invoices'])
  })

  it('an old address lights its tab and its pill', () => {
    rows(DEV, 'sent')
    expect(names(screen.getByTestId('documents-tabs'))).toEqual(['Records', 'Signatures*', 'Photos & maps', 'Company'])
    expect(names(screen.getByTestId('documents-pills'))).toEqual(['Agreements', 'Document builder', 'Sent copies*'])
  })

  it('a field role sees Records and Photos & maps alone', () => {
    rows(FIELD, 'photos')
    expect(names(screen.getByTestId('documents-tabs'))).toEqual(['Records', 'Photos & maps*'])
    expect(names(screen.getByTestId('documents-pills'))).toEqual(['Photos*', 'Painted maps'])
    expect(screen.queryByRole('button', { name: 'Signatures' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Company' })).toBeNull()
  })

  it('a tab with one pill draws no pill row', () => {
    rows(ESTIMATOR, 'agreements')
    expect(names(screen.getByTestId('documents-tabs'))).toEqual(['Records', 'Signatures*', 'Photos & maps', 'Company'])
    expect(screen.queryByTestId('documents-pills')).toBeNull()
  })

  it('a press on a tab or a pill hands the page an id it already knows', () => {
    const onPick = rows(DEV, 'jobs')
    fireEvent.click(screen.getByRole('button', { name: 'Signatures' }))
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(screen.getByRole('button', { name: 'Supply invoices' }))
    fireEvent.click(screen.getByRole('button', { name: 'Company' }))
    expect(onPick.mock.calls.map((c) => c[0])).toEqual(['agreements', 'jobs', 'supply-invoices', 'company'])
  })

  it('from another tab, Records opens on Estimates, where the page has always opened', () => {
    const onPick = rows(DEV, 'photos')
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    expect(onPick).toHaveBeenCalledWith('estimates')
  })

  it('on a phone every tab and pill stands a fingertip tall, and at a desk a pill is as People draws it', () => {
    rows(DEV, 'estimates', true)
    for (const b of screen.getAllByRole('button')) expect(b.style.minHeight, b.textContent ?? '').toBe('44px')
    cleanup()
    rows(DEV, 'estimates', false)
    expect(screen.getByRole('button', { name: 'Estimates' }).style.minHeight).toBe('')
  })
})
