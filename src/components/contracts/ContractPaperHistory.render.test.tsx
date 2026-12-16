// @vitest-environment jsdom
/**
 * A Contract library paper's own page (the contract editor's change 5): **History** on a row opens it in place of the
 * list, **Every version** lists the paper's kept wordings with the one that stands today, **Every copy sent** lists
 * who each copy went to and the wording it carries, and nothing is written. Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  reads: [] as Array<{ table: string; filters: string[] }>,
  writes: [] as string[],
  versions: [] as unknown[],
  copies: [] as unknown[],
  byName: [] as unknown[],
  removed: [] as unknown[],
  fail: false,
  failRemoved: false,
}))

vi.mock('../../lib/supabase', () => {
  const read = (table: string) => {
    const filters: string[] = []
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'order', 'limit', 'in']) b[m] = () => b
    b.eq = (col: string, v: unknown) => (filters.push(`${col}=${String(v)}`), b)
    b.is = (col: string, v: unknown) => (filters.push(`${col} is ${String(v)}`), b)
    b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => {
      db.reads.push({ table, filters })
      if (db.fail) return Promise.resolve({ data: null, error: { message: 'permission denied for table contract_text_versions' } }).then(ok, bad)
      if (table === 'person_contract_documents_removed' && db.failRemoved) return Promise.resolve({ data: null, error: { message: 'permission denied for table person_contract_documents_removed' } }).then(ok, bad)
      const byName = filters.some((f) => f.includes(' is null'))
      const data =
        table === 'contract_text_versions'
          ? db.versions
          : table === 'users'
            ? [{ id: 'u1', name: 'Dana Whitlock' }]
            : table === 'gc_companies'
              ? []
              : table === 'person_contract_documents_removed'
                ? byName
                  ? []
                  : db.removed
                : byName
                  ? db.byName
                  : db.copies
      return Promise.resolve({ data, error: null }).then(ok, bad)
    }
    return b
  }
  return {
    supabase: {
      from: (table: string) => ({
        select: () => read(table),
        insert: () => (db.writes.push(`insert ${table}`), read(table)),
        update: () => (db.writes.push(`update ${table}`), read(table)),
        delete: () => (db.writes.push(`delete ${table}`), read(table)),
      }),
      rpc: (name: string) => (db.writes.push(`rpc ${name}`), Promise.resolve({ data: null, error: null })),
    },
  }
})

const pdf = vi.hoisted(() => ({ asked: [] as string[], handed: [] as unknown[], refuse: null as string | null, file: false, blocked: false, tabs: [] as Array<{ went: string[]; closed: number }> }))
vi.mock('../../lib/contracts/paperCopyPdfIo', () => ({
  readPaperCopyPdf: async (id: string) => {
    pdf.asked.push(id)
    if (pdf.refuse) throw new Error(pdf.refuse)
    // A signed copy answers a link, and a copy that waits answers the file itself.
    return pdf.file ? { kind: 'file', fileName: `${id} - as sent.pdf`, base64: '' } : { kind: 'link', url: `https://example.test/${id}.pdf` }
  },
  handPaperCopyPdf: (p: { kind: 'link'; url: string } | { kind: 'file'; fileName: string }, held: { go: (url: string) => boolean; close: () => void } | null) => {
    pdf.handed.push(p)
    if (p.kind === 'file') {
      held?.close()
      return { kind: 'saved', fileName: p.fileName }
    }
    return held?.go(p.url) ? { kind: 'opened' } : { kind: 'held-back', url: p.url }
  },
}))
// The tab a press holds open: jsdom opens none, so each one is counted here, with where it went.
vi.mock('../../lib/contracts/pdfWindow', async (original) => ({
  ...(await original<typeof import('../../lib/contracts/pdfWindow')>()),
  holdPdfWindow: () => {
    const tab = { went: [] as string[], closed: 0 }
    pdf.tabs.push(tab)
    return {
      opened: !pdf.blocked,
      go: (url: string) => {
        if (pdf.blocked) return false
        tab.went.push(url)
        return true
      },
      close: () => {
        tab.closed += 1
      },
    }
  },
}))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractBookModal, type ContractBookTemplateDocument } from './ContractBookModal'

const PACKETS = [{ id: 't1', name: 'ZZ Test outside companies', sequence_order: 1 }] as never[]
const PAPER = { id: 'd1', template_id: 't1', document_name: 'ZZ Test vendor secrecy', sequence_order: 1, book_body_html: '<p>Second words.</p>', book_body_format: 'html', tags: [], canonical_document_url: null, updated_at: '2026-11-03T15:00:00Z', book_version_date: null, audience: 'sub' } as ContractBookTemplateDocument
const version = (id: string, body: string, at: string, over: Record<string, unknown> = {}) => ({ id, source_kind: 'contract_book', source_key: 'd1', name: 'ZZ Test vendor secrecy', body, body_format: 'html', version_date: null, change_kind: 'changed', changed_at: at, changed_by: null, ...over })
const copy = (id: string, over: Record<string, unknown> = {}) => ({ id, person_name: 'ZZ Test Person', party_name: null, signer_name: null, document_name: 'ZZ Test vendor secrecy', status: 'sent', sent_at: '2026-11-05T16:00:00Z', signed_at: null, signing_body_html: '<p>Second words.</p>', signing_body_format: 'html', applied_contract_template_document_id: 'd1', company: null, ...over })

function open(over: { onQuickSend?: (n: string) => void; onPickEntry?: () => void } = {}) {
  renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={PACKETS} templateDocuments={[PAPER]} onSaved={() => {}} onQuickSend={over.onQuickSend} onPickEntry={over.onPickEntry} />)
}

beforeEach(() => {
  db.reads.length = 0
  db.writes.length = 0
  db.fail = false
  db.failRemoved = false
  db.removed = []
  pdf.asked.length = 0
  pdf.handed.length = 0
  pdf.refuse = null
  pdf.file = false
  pdf.blocked = false
  pdf.tabs.length = 0
  db.versions = [version('v1', '<p>First words.</p>', '2026-09-01T15:00:00Z', { change_kind: 'baseline' }), version('v2', '<p>Second words.</p>', '2026-11-03T15:00:00Z', { changed_by: 'u1' })]
  db.copies = [copy('c1', { status: 'signed', signed_at: '2026-11-06' }), copy('c2', { person_name: 'party:00000000-0000-0000-0000-000000000001', party_name: 'ZZ Test Supply', signer_name: 'ZZ Test Signer', signing_body_html: '<p>Words for them alone.</p>', sent_at: '2026-11-08T16:00:00Z' }), copy('c3', { person_name: 'ZZ Test Unsent', status: 'unsent', sent_at: null })]
  db.byName = [copy('c4', { person_name: 'ZZ Test Early', applied_contract_template_document_id: null, signing_body_html: '<p>First words.</p>', sent_at: '2026-09-02T16:00:00Z' })]
})
afterEach(() => cleanup())

describe('a paper’s own page', () => {
  it('History opens it in place of the list, and Back to the library brings the list back', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const page = await screen.findByTestId('contract-paper-history')
    expect(within(page).getByRole('heading', { name: 'ZZ Test vendor secrecy' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add Contract' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the library' }))
    expect(screen.queryByTestId('contract-paper-history')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add Contract' })).toBeTruthy()
  })

  it('reads the paper’s versions, the copies that name it and the copies with its name, and writes nothing', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    await screen.findByTestId('contract-paper-history-versions')
    expect(db.reads.filter((r) => r.table !== 'users')).toEqual([
      { table: 'contract_text_versions', filters: ['source_kind=contract_book', 'source_key=d1'] },
      { table: 'person_contract_documents', filters: ['applied_contract_template_document_id=d1'] },
      { table: 'person_contract_documents', filters: ['applied_contract_template_document_id is null', 'document_name=ZZ Test vendor secrecy'] },
      { table: 'person_contract_documents_removed', filters: ['applied_contract_template_document_id=d1'] },
      { table: 'person_contract_documents_removed', filters: ['applied_contract_template_document_id is null', 'document_name=ZZ Test vendor secrecy'] },
    ])
    expect(db.writes).toEqual([])
  })

  it('Every version: newest first, the one that stands today, who saved it, and its words on a press', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-versions')).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.textContent).toContain('Version 2')
    expect(rows[0]!.textContent).toContain('stands today')
    expect(rows[0]!.textContent).toContain('Saved Nov 3, 2026 by Dana Whitlock')
    expect(rows[0]!.textContent).toContain('The words changed.')
    expect(rows[0]!.textContent).toContain('1 copy sent carries it')
    expect(rows[1]!.textContent).toContain('Version 1')
    expect(rows[1]!.textContent).not.toContain('stands today')
    expect(rows[1]!.textContent).toContain('The paper as it stood when its history began.')
    expect(rows[1]!.textContent).not.toContain('First words.')
    fireEvent.click(screen.getByRole('button', { name: 'Open the words of Version 1' }))
    expect(rows[1]!.textContent).toContain('First words.')
    fireEvent.click(screen.getByRole('button', { name: 'Close the words of Version 1' }))
    expect(rows[1]!.textContent).not.toContain('First words.')
  })

  it('a paragraph replaced by one with other words still shows as one taken out and one added, each said in words', async () => {
    db.versions = [version('v1', '<p>Payment is due in thirty days.</p>', '2026-09-01T15:00:00Z', { change_kind: 'baseline' }), version('v2', '<p>Texas law governs this paper.</p>', '2026-11-03T15:00:00Z', { changed_by: 'u1' })]
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    await screen.findByTestId('contract-paper-history-versions')
    fireEvent.click(screen.getByRole('button', { name: 'See what changed in Version 2' }))
    const panel = screen.getByTestId('contract-paper-history-change')
    expect(panel.textContent).toContain('From Version 1 to Version 2: 1 paragraph added, 1 taken out')
    expect(panel.textContent).not.toContain('In a paragraph that changed')
    expect(Array.from(panel.querySelectorAll('[data-change]')).map((p) => `${p.getAttribute('data-change')}|${p.textContent}`)).toEqual(['removed|Taken out:Payment is due in thirty days.', 'added|Added:Texas law governs this paper.'])
  })

  it('See what changed shows what a save took out and what it added, and the first version has no such press', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    await screen.findByTestId('contract-paper-history-versions')
    expect(screen.queryByRole('button', { name: 'See what changed in Version 1' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'See what changed in Version 2' }))
    const panel = screen.getByTestId('contract-paper-history-change')
    // The two wordings share half their words, so the paragraph is drawn once, as one that changed (finding 634):
    // the word that went is struck through and the word that came is underlined, and a line says so in words.
    expect(panel.textContent).toContain('From Version 1 to Version 2: 1 paragraph changed')
    expect(panel.textContent).toContain('In a paragraph that changed, words taken out are struck through and words added are underlined.')
    expect(Array.from(panel.querySelectorAll('[data-change]')).map((p) => `${p.getAttribute('data-change')}|${p.textContent}`)).toEqual(['changed|Changed:First Second words.'])
    expect(Array.from(panel.querySelectorAll('del')).map((d) => [d.textContent, d.style.textDecoration])).toEqual([['First', 'line-through']])
    expect(Array.from(panel.querySelectorAll('ins')).map((d) => [d.textContent, d.style.textDecoration])).toEqual([['Second', 'underline']])
    fireEvent.click(screen.getByRole('button', { name: 'Close what changed in Version 2' }))
    expect(screen.queryByTestId('contract-paper-history-change')).toBeNull()
    expect(db.writes).toEqual([])
  })

  it('Make a copy from this version opens the library’s copy form on that version’s words, and writes nothing', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    await screen.findByTestId('contract-paper-history-versions')
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy from Version 1' }))
    // The page closes and the copy form stands in the library, on the earlier words, in the paper's packet.
    expect(screen.queryByTestId('contract-paper-history')).toBeNull()
    const lead = screen.getByTestId('contract-book-copy-lead').textContent ?? ''
    expect(lead).toContain('A copy of ZZ Test vendor secrecy, from Version 1')
    expect(lead).toContain('It starts with the words of Version 1. Change them and save. ZZ Test vendor secrecy stays as it is.')
    expect((screen.getByLabelText('Library body (optional)') as HTMLTextAreaElement).value).toBe('<p>First words.</p>')
    expect((screen.getByLabelText('Document name') as HTMLInputElement).value).toBe('ZZ Test vendor secrecy (copy)')
    expect((screen.getByLabelText('Packet') as HTMLSelectElement).value).toBe('t1')
    expect(db.writes).toEqual([])
  })

  it('Cancel on a copy made from a version goes back to the paper’s page it was pressed from (finding 609)', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    await screen.findByTestId('contract-paper-history-versions')
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy from Version 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('contract-book-copy-lead')).toBeNull()
    expect(await screen.findByTestId('contract-paper-history')).toBeTruthy()
    expect(db.writes).toEqual([])
    // Back from there is still the library's list.
    fireEvent.click(screen.getByRole('button', { name: 'Back to the library' }))
    expect(screen.queryByTestId('contract-paper-history')).toBeNull()
    expect(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' })).toBeTruthy()
  })

  it('the cursor goes to the page’s heading when it opens, and back to the History press on Back to the library (finding 608)', async () => {
    // jsdom scrolls nothing: the call is counted, with what it was called on (finding 635, the page opens at its head).
    const scrolled: Array<{ el: Element; block: unknown }> = []
    const proto = Element.prototype as unknown as { scrollIntoView?: (o?: { block?: string }) => void }
    const before = proto.scrollIntoView
    proto.scrollIntoView = function (this: Element, o?: { block?: string }) {
      scrolled.push({ el: this, block: o?.block })
    }
    open()
    const press = screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' })
    fireEvent.click(press)
    await screen.findByTestId('contract-paper-history-versions')
    proto.scrollIntoView = before
    expect(scrolled).toEqual([{ el: screen.getByRole('heading', { name: 'ZZ Test vendor secrecy' }), block: 'start' }])
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'ZZ Test vendor secrecy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to the library' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
  })

  it('a form has no Make a copy from this version', async () => {
    cleanup()
    renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={PACKETS} templateDocuments={[{ ...PAPER, form_template_id: 'f1' }]} onSaved={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    await screen.findByTestId('contract-paper-history-versions')
    expect(screen.queryByRole('button', { name: /^Make a copy from/ })).toBeNull()
  })

  it('Every copy sent: who it went to, its state and days, and the wording it carries; an unsent copy is not listed', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-copies')).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('strong')?.textContent)).toEqual(['ZZ Test Supply', 'ZZ Test Person', 'ZZ Test Early'])
    expect(rows[0]!.textContent).toContain('ZZ Test Signer signs')
    expect(rows[0]!.textContent).toContain('Waiting to be signed')
    expect(rows[0]!.textContent).toContain('words changed for this send')
    expect(rows[1]!.textContent).toContain('Signed')
    expect(rows[1]!.textContent).toContain('Nov 6, 2026')
    expect(rows[1]!.textContent).toContain('Version 2')
    // A copy made before copies named their paper is found by the paper's name, and matched by its words.
    expect(rows[2]!.textContent).toContain('Version 1')
    expect(screen.getByTestId('contract-paper-history-counts').textContent).toBe('3 copies, 1 signed, 2 waiting, 0 taken back or deleted')
    // A copy's own words open as it went: a copy changed for its send is read here.
    expect(rows[0]!.textContent).not.toContain('Words for them alone.')
    fireEvent.click(screen.getByRole('button', { name: 'Open the words sent to ZZ Test Supply' }))
    expect(rows[0]!.querySelector('[data-copy-words]')?.textContent).toContain('Words for them alone.')
    fireEvent.click(screen.getByRole('button', { name: 'Close the words sent to ZZ Test Supply' }))
    expect(rows[0]!.querySelector('[data-copy-words]')).toBeNull()
  })

  it('Open the PDF on a copy asks for that copy’s PDF and hands it on; a refusal is said under the copy', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-copies')).getAllByRole('listitem')
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF sent to ZZ Test Person' }))
    await waitFor(() => expect(pdf.handed).toEqual([{ kind: 'link', url: 'https://example.test/c1.pdf' }]))
    expect(pdf.asked).toEqual(['c1'])
    pdf.refuse = 'This paper is not signed yet, so it has no PDF.'
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF sent to ZZ Test Supply' }))
    expect(await within(rows[0]!).findByRole('alert')).toBeTruthy()
    expect(within(rows[0]!).getByRole('alert').textContent).toBe('This paper is not signed yet, so it has no PDF.')
    expect(pdf.handed).toHaveLength(1)
    expect(db.writes).toEqual([])
  })

  it('a signed copy’s tab is opened in the press itself, before its link is asked for, and then pointed at the link (finding 624)', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-copies')).getAllByRole('listitem')
    const row = rows.find((r) => r.querySelector('strong')?.textContent === 'ZZ Test Person')!
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF sent to ZZ Test Person' }))
    // The tab is there at once: nothing has answered yet.
    expect(pdf.tabs).toHaveLength(1)
    expect(pdf.tabs[0]!.went).toEqual([])
    expect((await within(row).findByRole('status')).textContent).toBe('The PDF opened in a new tab.')
    expect(pdf.tabs[0]!.went).toEqual(['https://example.test/c1.pdf'])
    expect(within(row).queryByRole('link')).toBeNull()
  })

  it('when the browser holds the tab back the page says so, with the link as a press of its own', async () => {
    pdf.blocked = true
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-copies')).getAllByRole('listitem')
    const row = rows.find((r) => r.querySelector('strong')?.textContent === 'ZZ Test Person')!
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF sent to ZZ Test Person' }))
    expect((await within(row).findByRole('status')).textContent).toBe('Your browser held the new tab back. Open the PDF here')
    const link = within(row).getByRole('link', { name: 'Open the PDF here' })
    expect(link.getAttribute('href')).toBe('https://example.test/c1.pdf')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('a copy that waits holds no tab: its file is saved, and the page says under what name', async () => {
    pdf.file = true
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-copies')).getAllByRole('listitem')
    const row = rows.find((r) => r.querySelector('strong')?.textContent === 'ZZ Test Supply')!
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF sent to ZZ Test Supply' }))
    expect((await within(row).findByRole('status')).textContent).toBe('The PDF was saved as c2 - as sent.pdf.')
    expect(pdf.tabs).toEqual([])
  })

  it('a refusal closes the tab that was held for the link', async () => {
    pdf.refuse = 'This paper has no PDF.'
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    await screen.findByTestId('contract-paper-history-copies')
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF sent to ZZ Test Person' }))
    expect((await screen.findByRole('alert')).textContent).toBe('This paper has no PDF.')
    expect(pdf.tabs).toEqual([{ went: [], closed: 1 }])
  })

  it('lists a copy that was taken back and one that was signed and deleted, with the day and no PDF press', async () => {
    db.removed = [
      copy('r1', { person_name: 'ZZ Test Taken Back', sent_at: '2026-10-01T16:00:00Z', signing_body_html: '<p>First words.</p>', removed_at: '2026-10-03T16:00:00Z', company_id: null }),
      copy('r2', { person_name: 'ZZ Test Deleted', status: 'signed', signed_at: '2026-10-05', sent_at: '2026-10-04T16:00:00Z', removed_at: '2026-10-09T16:00:00Z', applied_text_version_id: 'v1', signing_body_html: '<p>Anything.</p>', company_id: null }),
    ]
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-copies')).getAllByRole('listitem')
    const row = (who: string) => rows.find((r) => r.querySelector('strong')?.textContent === who)!
    expect(row('ZZ Test Taken Back').textContent).toContain('Taken back')
    expect(row('ZZ Test Taken Back').textContent).toContain('Oct 3, 2026')
    expect(row('ZZ Test Taken Back').textContent).toContain('Version 1')
    // A copy's own pointer names its wording before its words are compared.
    expect(row('ZZ Test Deleted').textContent).toContain('Signed, then deleted')
    expect(row('ZZ Test Deleted').textContent).toContain('Version 1')
    expect(within(row('ZZ Test Deleted')).queryByRole('button', { name: /^Open the PDF/ })).toBeNull()
    expect(within(row('ZZ Test Deleted')).getByRole('button', { name: /^Open the words/ })).toBeTruthy()
    expect(screen.getByTestId('contract-paper-history-counts').textContent).toBe('5 copies, 1 signed, 2 waiting, 2 taken back or deleted')
  })

  it('kept records that do not read are said, and the copies that stand are still listed', async () => {
    db.failRemoved = true
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    expect(within(await screen.findByTestId('contract-paper-history-copies', {}, { timeout: 5000 })).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByTestId('contract-paper-history-removed-unread').textContent).toContain('The copies taken back or deleted did not read, so they are not listed here.')
    expect(screen.getByTestId('contract-paper-history-removed-unread').textContent).toContain('permission denied for table person_contract_documents_removed')
  })

  it('two copies to one party have presses that do not read alike, and a PDF that opens says so under its copy', async () => {
    db.copies = [
      copy('c1', { person_name: 'party:00000000-0000-0000-0000-000000000001', party_name: 'ZZ Test Supply', sent_at: '2026-11-05T16:00:00Z', status: 'signed', signed_at: '2026-11-06' }),
      copy('c2', { person_name: 'party:00000000-0000-0000-0000-000000000001', party_name: 'ZZ Test Supply', sent_at: '2026-11-08T16:00:00Z', status: 'signed', signed_at: '2026-11-09' }),
    ]
    db.byName = []
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const rows = within(await screen.findByTestId('contract-paper-history-copies')).getAllByRole('listitem')
    expect(screen.getAllByRole('button', { name: /^Open the PDF/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Open the PDF sent to ZZ Test Supply, sent Nov 8, 2026', 'Open the PDF sent to ZZ Test Supply, sent Nov 5, 2026'])
    expect(screen.getAllByRole('button', { name: /^Open the words sent to/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Open the words sent to ZZ Test Supply, sent Nov 8, 2026', 'Open the words sent to ZZ Test Supply, sent Nov 5, 2026'])
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF sent to ZZ Test Supply, sent Nov 5, 2026' }))
    expect((await within(rows[1]!).findByRole('status')).textContent).toBe('The PDF opened in a new tab.')
    expect(within(rows[0]!).queryByRole('status')).toBeNull()
  })

  it('a paper with no version and no copy says what fills each list, with its press', async () => {
    db.versions = []
    db.copies = []
    db.byName = []
    const onQuickSend = vi.fn()
    open({ onQuickSend })
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    const page = await screen.findByTestId('contract-paper-history')
    await waitFor(() => expect(page.textContent).toContain('No versions yet.'))
    expect(page.textContent).toContain('No copies sent yet.')
    fireEvent.click(within(page).getByRole('button', { name: 'Send to…' }))
    expect(onQuickSend).toHaveBeenCalledWith('ZZ Test vendor secrecy')
    fireEvent.click(within(page).getByRole('button', { name: 'Edit' }))
    // The page closes and the paper's Edit form opens in the list.
    expect(screen.queryByTestId('contract-paper-history')).toBeNull()
    expect((screen.getByLabelText('Document name') as HTMLInputElement).value).toBe('ZZ Test vendor secrecy')
  })

  it('a read that fails says why and offers Try again', async () => {
    db.fail = true
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    expect(await screen.findByText(/permission denied for table contract_text_versions/, {}, { timeout: 5000 })).toBeTruthy()
    db.fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('contract-paper-history-versions')).toBeTruthy()
  })

  it('the window that loads a paper into a form has no History', () => {
    open({ onPickEntry: () => {} })
    expect(screen.queryByRole('button', { name: /^History/ })).toBeNull()
  })
})

describe('who signed each version (punch list #459, step 1)', () => {
  const page = async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'History ZZ Test vendor secrecy' }))
    return within(await screen.findByTestId('contract-paper-history-versions')).getAllByRole('listitem')
  }

  it('each version says how many signed it and how many wait, and a version nobody signed has no Who signed', async () => {
    const rows = await page()
    expect(rows[0]!.textContent).toContain('1 copy sent carries it: 1 signed, 0 waiting')
    expect(rows[1]!.textContent).toContain('1 copy sent carries it: 0 signed, 1 waiting')
    expect(screen.getByRole('button', { name: 'Who signed Version 2' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Who signed Version 1' })).toBeNull()
    // Nobody signed an earlier version, so the head of the page says nothing about it.
    expect(screen.queryByTestId('contract-paper-history-earlier')).toBeNull()
  })

  it('Who signed opens the names and days under the version, and closes on a second press', async () => {
    await page()
    fireEvent.click(screen.getByRole('button', { name: 'Who signed Version 2' }))
    const signers = screen.getByTestId('contract-paper-history-signers')
    expect(signers.textContent).toContain('ZZ Test Person')
    expect(signers.textContent).toContain('signed Nov 6, 2026')
    expect(signers.textContent).not.toContain('ZZ Test Supply')
    fireEvent.click(screen.getByRole('button', { name: 'Close who signed Version 2' }))
    expect(screen.queryByTestId('contract-paper-history-signers')).toBeNull()
  })

  it('a signer’s Open the PDF asks for that copy’s PDF and says what it did under the signer, once', async () => {
    await page()
    fireEvent.click(screen.getByRole('button', { name: 'Who signed Version 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF signed by ZZ Test Person' }))
    await waitFor(() => expect(pdf.asked).toEqual(['c1']))
    const said = await screen.findAllByRole('status')
    expect(said).toHaveLength(1)
    expect(screen.getByTestId('contract-paper-history-signers').contains(said[0]!)).toBe(true)
  })

  it('a taken-back copy is counted apart under its version', async () => {
    db.removed = [copy('r1', { person_name: 'ZZ Test Gone', removed_at: '2026-11-09T16:00:00Z' })]
    const rows = await page()
    expect(rows[0]!.textContent).toContain('2 copies sent carry it: 1 signed, 0 waiting, 1 taken back or deleted')
  })

  it('the head of the page says when the wording is newer than what people signed, and who, on a press', async () => {
    db.byName = [copy('c4', { person_name: 'ZZ Test Early', applied_contract_template_document_id: null, signing_body_html: '<p>First words.</p>', sent_at: '2026-09-02T16:00:00Z', status: 'signed', signed_at: '2026-09-03' })]
    await page()
    const note = screen.getByTestId('contract-paper-history-earlier')
    expect(note.textContent).toContain('The wording is newer than what 1 signer signed.')
    expect(note.textContent).toContain('1 signed Version 2, the words that stand today. 1 signed an earlier version.')
    expect(screen.queryByTestId('contract-paper-history-earlier-list')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'See who signed earlier' }))
    const list = screen.getByTestId('contract-paper-history-earlier-list')
    expect(list.textContent).toContain('ZZ Test Early')
    expect(list.textContent).toContain('signed Version 1 on Sep 3, 2026')
    fireEvent.click(screen.getByRole('button', { name: 'Hide who signed earlier' }))
    expect(screen.queryByTestId('contract-paper-history-earlier-list')).toBeNull()
    expect(db.writes).toEqual([])
  })
})

describe('who signed the words a save is about to change (punch list #459, step 4)', () => {
  it('the Edit form counts the signers before Save, and names them on a press', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test vendor secrecy' }))
    fireEvent.change(await screen.findByLabelText('Library body'), { target: { value: '<p>Second words, with more.</p>' } })
    const note = await screen.findByTestId('contract-book-save-changes')
    fireEvent.click(within(note).getByRole('button', { name: 'See what this save changes' }))
    const signers = screen.getByTestId('contract-book-save-signers')
    await waitFor(() => expect(signers.textContent).toContain('1 person signed the words before this save. They keep the words they signed. Each signed copy says which version it carries.'))
    fireEvent.click(within(signers).getByRole('button', { name: 'See who signed' }))
    const list = screen.getByTestId('contract-book-save-signers-list')
    expect(list.textContent).toContain('ZZ Test Person')
    expect(list.textContent).toContain('signed Version 2 on Nov 6, 2026')
    expect(db.writes).toEqual([])
  })

  it('a read that fails says why and offers Try again', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test vendor secrecy' }))
    fireEvent.change(await screen.findByLabelText('Library body'), { target: { value: '<p>Second words, with more.</p>' } })
    db.fail = true
    fireEvent.click(within(await screen.findByTestId('contract-book-save-changes')).getByRole('button', { name: 'See what this save changes' }))
    const signers = screen.getByTestId('contract-book-save-signers')
    expect((await within(signers).findByRole('alert')).textContent).toContain('permission denied')
    db.fail = false
    fireEvent.click(within(signers).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(signers.textContent).toContain('1 person signed the words before this save.'))
  })
})
