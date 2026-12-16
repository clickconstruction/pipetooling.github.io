// @vitest-environment jsdom
/**
 * The window that makes a signing code to print (punch list #458, step 8): the paper, the site, the day and the limit
 * as values on their own lines, nothing made before the press, then the sheet as it prints. Every name, company and
 * address here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BookPaperRow } from '../../lib/jobs/jobPapers'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { PRINT_CODE_WORDS } from '../../lib/contracts/printCode'

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))

import { PrintCodeWindow, type PrintCodeWindowIo } from './PrintCodeWindow'

/** Tuesday Dec 1, 2026, 9:00 AM Central. */
const NOW = Date.parse('2026-12-01T15:00:00Z')
const SITE: PaperSite = { kind: 'address', key: '118 old quarry trl sampleton tx', address: '118 Old Quarry Trl, Sampleton, TX' }
const book = (over: Partial<BookPaperRow> & { id: string; document_name: string }): BookPaperRow => ({ book_body_html: '<p>The words.</p>', book_body_format: 'html', canonical_document_url: null, form_template_id: null, book_version_date: '2026-11-01', updated_at: '2026-11-01T00:00:00Z', tags: [], flow_kind: null, ...over }) as BookPaperRow
const SECRECY = book({ id: 'b-secrecy', document_name: 'Site secrecy agreement', tags: ['secrecy'] })
const NDA = book({ id: 'b-nda', document_name: 'Vendor NDA' })

const world = {
  book: [SECRECY, NDA] as BookPaperRow[],
  siteAsksId: null as string | null,
  made: [] as Array<Parameters<PrintCodeWindowIo['make']>[0]>,
  failMake: null as string | null,
  failRead: false,
}

const io: PrintCodeWindowIo = {
  readFacts: async () => {
    if (world.failRead) throw new Error('The library did not read.')
    return { book: world.book, siteAsksId: world.siteAsksId, lastShownId: null }
  },
  make: async (input) => {
    if (world.failMake) throw new Error(world.failMake)
    world.made.push(input)
    return { codeId: 'code-1', url: 'https://app.example.com/contract/code?c=token1', endsAt: '2027-01-01T05:59:59.999Z', paperCap: Number(input.papers), paperName: world.book.find((b) => b.id === input.bookDocumentId)?.document_name ?? '' }
  },
}

const open = (over: Partial<Parameters<typeof PrintCodeWindow>[0]> = {}) => renderWithProviders(<PrintCodeWindow site={SITE} userId="leader-1" userName="Sam Rivers" onClose={() => {}} io={io} nowMs={NOW} {...over} />)

beforeEach(() => {
  Object.assign(world, { book: [SECRECY, NDA], siteAsksId: null, made: [], failMake: null, failRead: false })
})
afterEach(() => vi.restoreAllMocks())

describe('PrintCodeWindow', () => {
  it('opens on the only secrecy paper with the day 30 days out and 25 papers, and makes nothing', async () => {
    open()
    const set = await screen.findByTestId('print-code-set')
    expect(set.textContent).toContain('Site secrecy agreement')
    expect(set.textContent).toContain('118 Old Quarry Trl, Sampleton, TX')
    expect(set.textContent).toContain('Dec 31, 2026')
    expect(set.textContent).toContain('25')
    expect(set.textContent).toContain(PRINT_CODE_WORDS.setNote)
    expect(world.made).toEqual([])
    expect(screen.getByRole('dialog', { name: 'Code to print' })).toBeTruthy()
  })

  it('makes the code on the press, with the paper’s words, the site, the day and the limit', async () => {
    const onMade = vi.fn()
    open({ onMade })
    fireEvent.click(await screen.findByRole('button', { name: 'Make the code' }))
    await screen.findByTestId('print-code-made')
    expect(world.made).toEqual([{ bookDocumentId: 'b-secrecy', site: SITE, body: '<p>The words.</p>', format: 'html', ymd: '2026-12-31', papers: '25' }])
    expect(onMade).toHaveBeenCalledTimes(1)
  })

  it('shows the sheet as it prints: our company, the paper, the code, the day and who to ask, and never the site', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Make the code' }))
    const sheet = await screen.findByTestId('print-code-sheet')
    expect(sheet.getAttribute('data-theme')).toBe('light')
    expect(sheet.textContent).toContain('Site secrecy agreement')
    expect(sheet.textContent).toContain('Scan to read and sign')
    expect(sheet.textContent).toContain('This code works through Thursday Dec 31, 2026.')
    expect(sheet.textContent).toContain('Questions? Ask Sam Rivers.')
    expect(sheet.textContent).not.toContain('Old Quarry')
    expect(sheet.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Signing code for Site secrecy agreement')
    expect(screen.getByTestId('print-code-made-words').textContent).toBe('It works through Dec 31, 2026 and may make 25 papers.')
    expect(screen.getByTestId('print-code-made').textContent).toContain(PRINT_CODE_WORDS.once)
  })

  it('prints the sheet alone: the press calls the browser’s print, and the chrome is marked to leave', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Make the code' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Print the sheet' }))
    expect(print).toHaveBeenCalledTimes(1)
    const root = document.body.querySelector('.print-code-root')
    expect(root?.parentElement).toBe(document.body)
    expect(root?.querySelector('style')?.textContent).toContain('body > *:not(.print-code-root)')
    expect((screen.getByRole('button', { name: 'Print the sheet' }) as HTMLElement).closest('.print-code-chrome')).toBeTruthy()
    expect(screen.getByTestId('print-code-sheet').closest('.print-code-chrome')).toBeNull()
  })

  it('asks which paper once when the app knows none, and still makes nothing until the press', async () => {
    world.book = [NDA, book({ id: 'b-w9', document_name: 'Vendor terms' })]
    open()
    const pick = await screen.findByTestId('print-code-pick')
    expect(pick.textContent).toContain('Which paper?')
    fireEvent.click(screen.getByRole('button', { name: 'Vendor NDA' }))
    expect((await screen.findByTestId('print-code-set')).textContent).toContain('Vendor NDA')
    expect(world.made).toEqual([])
  })

  it('says a paper a code cannot carry only where a paper is picked, in the window’s own words (finding 1014)', async () => {
    const EMPTY = book({ id: 'b-empty', document_name: 'Empty paper', book_body_html: null })
    const why = 'It has nothing to sign yet. Add its words in the Contract library.'
    // Two papers to carry and the site asks one: the code is ready, and its foot says nothing of the empty paper.
    world.book = [SECRECY, NDA, EMPTY]
    world.siteAsksId = 'b-nda'
    const first = open()
    const set = await screen.findByTestId('print-code-set')
    expect(set.textContent).not.toContain('Empty paper')
    expect(set.textContent).not.toContain('No signable content')
    expect(screen.queryByTestId('print-code-held')).toBeNull()
    // The pick says it, once the paper is pressed.
    fireEvent.click(within(set).getByRole('button', { name: /Vendor NDA/ }))
    await waitFor(() => expect(set.textContent).toContain(`Not offered: Empty paper. ${why}`))
    first.unmount()
    // No paper known: the Which paper? pick lists it under the papers offered.
    world.siteAsksId = null
    world.book = [NDA, book({ id: 'b-w9', document_name: 'Vendor terms' }), EMPTY]
    const second = open()
    expect((await screen.findByTestId('print-code-held')).textContent).toBe(`Empty paper: ${why}`)
    second.unmount()
    // One paper to carry, so no pick: the line stands under the values, as the other paper's fact.
    world.book = [SECRECY, EMPTY]
    open()
    await screen.findByTestId('print-code-set')
    expect(screen.getByTestId('print-code-held').textContent).toBe(`Not offered: Empty paper. ${why}`)
  })

  it('opens on the paper the site asks', async () => {
    world.siteAsksId = 'b-nda'
    open()
    expect((await screen.findByTestId('print-code-set')).textContent).toContain('Vendor NDA')
  })

  it('says the function’s reason when the code is not made, and keeps what was set', async () => {
    world.failMake = 'This paper has a blank with no value for this site yet. Set it first.'
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Make the code' }))
    expect((await screen.findByTestId('print-code-failure')).textContent).toBe(world.failMake)
    expect(screen.getByTestId('print-code-set').textContent).toContain('Dec 31, 2026')
    expect(screen.queryByTestId('print-code-sheet')).toBeNull()
  })

  it('says how many printed codes the site already has', async () => {
    open({ already: 2 })
    expect((await screen.findByTestId('print-code-already')).textContent).toBe('This site already has 2 printed codes that still work.')
  })

  it('says when the library holds no paper a code can carry', async () => {
    world.book = []
    open()
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('The Contract library holds no paper a code can carry yet.'))
  })

  it('offers Try again when the library does not read', async () => {
    world.failRead = true
    open()
    expect((await screen.findByTestId('print-code-failed')).textContent).toContain('The library did not read.')
    world.failRead = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('print-code-set')).toBeTruthy()
  })

  it('closes on its ×, on Close and on Escape, and its presses stand 44 px tall', async () => {
    const onClose = vi.fn()
    open({ onClose })
    const make = await screen.findByRole('button', { name: 'Make the code' })
    expect(Number.parseFloat((make as HTMLElement).style.minHeight)).toBeGreaterThanOrEqual(44)
    fireEvent.click(screen.getByRole('button', { name: 'Close the code to print' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
    fireEvent.click(make)
    await screen.findByTestId('print-code-made')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(3)
  })
})
