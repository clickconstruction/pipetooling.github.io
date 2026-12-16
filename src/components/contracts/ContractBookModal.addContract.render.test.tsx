// @vitest-environment jsdom
/**
 * The Contract library's **Add Contract**, its saves and its delete confirm (the NDA road's walk of 2026-11-29).
 *   - 518: the packet pick opens on nobody's packet when there is more than one.
 *   - 519: **New packet…** makes the packet with the paper, so there is no detour through the Packets tab.
 *   - 521: a save says it is done, and the form closes.
 *   - 523: every box of the two forms has a name, and the Secrecy agreement tick says its own.
 *   - 527: the delete's confirm says what happens to the copies people hold.
 * Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({
  writes: [] as Array<{ table: string; act: string; row?: Record<string, unknown> }>,
  rpcs: [] as string[],
  failPaper: false,
}))

vi.mock('../../lib/supabase', () => {
  const chain = (answer: { data: unknown; error: unknown }) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'limit', 'is']) b[m] = () => b
    b.single = () => Promise.resolve(answer)
    b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, bad)
    return b
  }
  return {
    supabase: {
      from: (table: string) => ({
        insert: (row: Record<string, unknown>) => {
          calls.writes.push({ table, act: 'insert', row })
          if (table === 'contract_templates') return chain({ data: { id: 'packet-new' }, error: null })
          if (calls.failPaper) return chain({ data: null, error: { message: 'permission denied for table contract_template_documents' } })
          return chain({ data: { id: 'paper-new', updated_at: '2026-11-28T00:00:00Z', canonical_document_url: null, ...row }, error: null })
        },
        update: (row: Record<string, unknown>) => {
          calls.writes.push({ table, act: 'update', row })
          return chain({ data: null, error: null })
        },
        delete: () => {
          calls.writes.push({ table, act: 'delete' })
          return chain({ data: null, error: null })
        },
        select: () => chain({ data: [], error: null }),
      }),
      rpc: (name: string) => {
        calls.rpcs.push(name)
        return Promise.resolve({ data: null, error: null })
      },
    },
  }
})

import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { ContractBookModal, type ContractBookTemplateDocument } from './ContractBookModal'

const ONE = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 } as never]
const TWO = [...ONE, { id: 't2', name: 'ZZ Test onboarding', sequence_order: 2 } as never]
const doc = (over: Partial<ContractBookTemplateDocument> = {}): ContractBookTemplateDocument =>
  ({ id: 'd1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', tags: [], canonical_document_url: null, updated_at: '2026-11-01T00:00:00Z', book_version_date: null, audience: 'staff', ...over }) as ContractBookTemplateDocument

function open(packets: never[], docs: ContractBookTemplateDocument[] = [], copies?: ReadonlyMap<string, number>, companies?: ReadonlyMap<string, number>) {
  const onSaved = vi.fn()
  renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={packets} templateDocuments={docs} onSaved={onSaved} sentCountByDocName={copies} companyHoldersByDocName={companies} />)
  return onSaved
}
const packetPick = () => screen.getByLabelText('Packet') as HTMLSelectElement
const paperWrites = () => calls.writes.filter((w) => w.table === 'contract_template_documents' && w.act === 'insert')

beforeEach(() => {
  calls.writes.length = 0
  calls.rpcs.length = 0
  calls.failPaper = false
})
afterEach(() => cleanup())

describe('Add Contract’s packet pick (finding 518)', () => {
  it('with more than one packet nothing is picked, and Save asks for one before anything is written', async () => {
    open(TWO)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(packetPick().value).toBe('')
    expect(Array.from(packetPick().options).map((o) => o.textContent)).toEqual(['Pick a packet…', 'ZZ Test papers', 'ZZ Test onboarding', 'New packet…'])
    fireEvent.change(screen.getByLabelText('Document name'), { target: { value: 'ZZ Test vendor NDA' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Pick a packet for this paper.')).toBeTruthy()
    expect(calls.writes).toEqual([])
    // Picked, the first line goes and the paper lands in the packet that was picked.
    fireEvent.change(packetPick(), { target: { value: 't2' } })
    expect(Array.from(packetPick().options).map((o) => o.textContent)).toEqual(['ZZ Test papers', 'ZZ Test onboarding', 'New packet…'])
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    expect(paperWrites()[0]!.row!.template_id).toBe('t2')
  })

  it('the format press that is on says so, not by its colour alone (finding 610)', () => {
    open(ONE)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    const format = within(screen.getByRole('group', { name: 'Library body format' }))
    const pressed = () => ['HTML', 'Plain text', 'Markdown'].map((name) => format.getByRole('button', { name }).getAttribute('aria-pressed'))
    expect(pressed().filter((p) => p === 'true')).toHaveLength(1)
    fireEvent.click(format.getByRole('button', { name: 'Markdown' }))
    expect(pressed()).toEqual(['false', 'false', 'true'])
  })

  it('with one packet there is no other to mean, so it is picked', () => {
    open(ONE)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(packetPick().value).toBe('t1')
  })
})

describe('Add Contract makes the packet it needs (finding 519)', () => {
  it('New packet… asks its name, and Save makes the packet, then keeps the paper in it', async () => {
    const onSaved = open(TWO)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(screen.queryByTestId('contract-book-new-packet')).toBeNull()
    fireEvent.change(packetPick(), { target: { value: 'new-packet' } })
    const name = screen.getByLabelText('New packet’s name') as HTMLInputElement
    expect(screen.getByText('Save makes this packet, then keeps the paper in it.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Document name'), { target: { value: 'ZZ Test vendor NDA' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter the new packet’s name.')).toBeTruthy()
    fireEvent.change(name, { target: { value: 'zz test PAPERS' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('A packet named zz test PAPERS is already here. Pick it from the list.')).toBeTruthy()
    expect(calls.writes).toEqual([])
    fireEvent.change(name, { target: { value: 'ZZ Test vendors' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    expect(calls.writes[0]).toEqual({ table: 'contract_templates', act: 'insert', row: { name: 'ZZ Test vendors', sequence_order: 2 } })
    expect(paperWrites()[0]!.row).toMatchObject({ template_id: 'packet-new', document_name: 'ZZ Test vendor NDA', sequence_order: 0 })
    // Finding 521: the save says it is done, names the packet, and the form closes.
    expect(await screen.findByText('ZZ Test vendor NDA is in the library, in ZZ Test vendors.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByLabelText('Document name')).toBeNull())
    expect(onSaved).toHaveBeenCalled()
  })

  it('a paper that fails after its packet was made is pressed again on that packet, and no second packet is made', async () => {
    calls.failPaper = true
    open(TWO)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(packetPick(), { target: { value: 'new-packet' } })
    fireEvent.change(screen.getByLabelText('New packet’s name'), { target: { value: 'ZZ Test vendors' } })
    fireEvent.change(screen.getByLabelText('Document name'), { target: { value: 'ZZ Test vendor NDA' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    // The paper's write is refused and its reason is said. The form stays, on the packet that now stands.
    expect(await screen.findByText(/permission denied for table contract_template_documents/, {}, { timeout: 4000 })).toBeTruthy()
    expect(screen.queryByTestId('contract-book-new-packet')).toBeNull()
    calls.failPaper = false
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(2))
    expect(calls.writes.filter((w) => w.table === 'contract_templates')).toHaveLength(1)
    expect(paperWrites()[1]!.row!.template_id).toBe('packet-new')
  })
})

describe('the two forms’ boxes have names (finding 523)', () => {
  it('Add Contract: every box is found by its label, and the tick says Secrecy agreement', () => {
    open(ONE)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    for (const label of ['Packet', 'Document name', 'Canonical document URL (optional)', 'Tags (comma-separated)', 'Audience', 'Version date (optional — otherwise follows the last edit)', 'Library body (optional)']) {
      expect(screen.getByLabelText(label), label).toBeTruthy()
    }
    const tick = screen.getByRole('checkbox', { name: 'Secrecy agreement' })
    expect(tick.getAttribute('aria-label')).toBe('Secrecy agreement')
    expect(document.getElementById(tick.getAttribute('aria-describedby')!)!.textContent).toBe('Tick this on a paper a secret site can ask its people to sign.')
  })

  it('Edit: the same, on the paper’s own form', async () => {
    open(ONE, [doc()])
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
    for (const label of ['Document name', 'Canonical document URL (optional)', 'Tags (comma-separated)', 'Audience', 'Library body']) {
      expect(screen.getByLabelText(label), label).toBeTruthy()
    }
    expect(screen.getByRole('checkbox', { name: 'Secrecy agreement' }).getAttribute('aria-label')).toBe('Secrecy agreement')
  })
})

describe('a save says it is done (finding 521)', () => {
  it('Edit’s Save names the paper and closes the form', async () => {
    open(ONE, [doc()])
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('ZZ Test site rules is saved.')).toBeTruthy()
    expect(calls.rpcs).toEqual(['update_contract_book_entry'])
    await waitFor(() => expect(screen.queryByLabelText('Document name')).toBeNull())
  })
})

describe('the Edit form names the paper’s packet (finding 621f)', () => {
  it('says which packet keeps the paper and where that is set, and offers no packet pick', async () => {
    open(ONE, [doc()])
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
    const line = screen.getByTestId('contract-book-edit-packet').textContent ?? ''
    expect(line).toMatch(/^Kept in the packet .+\. The Packets tab sets which packets hold a paper\.$/)
    expect(screen.queryByLabelText('Packet')).toBeNull()
  })
})

describe('the delete’s confirm says what stays (finding 527)', () => {
  async function confirmFor(copies?: ReadonlyMap<string, number>, companies?: ReadonlyMap<string, number>) {
    open(ONE, [doc()], copies, companies)
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Delete… ZZ Test site rules' }))
    return screen.getByTestId('contract-book-delete-stays')
  }

  it('counts the people who hold a copy and says their copies stay, signed or not', async () => {
    const stays = await confirmFor(new Map([['ZZ Test site rules', 3]]))
    expect(stays.textContent).toBe('3 people hold a copy of this paper. Those copies stay, signed or not. Only the library’s entry goes.')
    // The confirm reads it as part of what it describes.
    expect(screen.getByRole('alertdialog').getAttribute('aria-describedby')).toBe(stays.parentElement!.id)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('ZZ Test site rules is deleted from the library.')).toBeTruthy()
    expect(calls.writes).toEqual([{ table: 'contract_template_documents', act: 'delete' }])
  })

  it('a paper a company holds is never said to be held by nobody (finding 620)', async () => {
    // No person holds it, and a supply house holds two copies: one company.
    expect((await confirmFor(new Map(), new Map([['ZZ Test site rules', 1]]))).textContent).toBe('1 company holds a copy of this paper. Every copy stays, signed or not. Only the library’s entry goes.')
    cleanup()
    expect((await confirmFor(new Map([['ZZ Test site rules', 2]]), new Map([['ZZ Test site rules', 1]]))).textContent).toBe('2 people and 1 company hold a copy of this paper. Every copy stays, signed or not. Only the library’s entry goes.')
  })

  it('says nobody holds one when nobody does, and the rule alone when the window was given no counts', async () => {
    expect((await confirmFor(new Map())).textContent).toBe('Nobody holds a copy of this paper.')
    cleanup()
    expect((await confirmFor(undefined)).textContent).toBe('Copies people already hold stay, signed ones too. Only the library’s entry goes.')
  })
})

describe('the words first, and a new paper on plain text (punch list #459, step 2)', () => {
  const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('Add Contract opens on Plain text, and a save keeps the words as plain text (finding 666)', async () => {
    open(ONE)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    const format = within(screen.getByRole('group', { name: 'Library body format' }))
    expect(['HTML', 'Plain text', 'Markdown'].map((name) => format.getByRole('button', { name }).getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    fireEvent.change(screen.getByLabelText('Document name'), { target: { value: 'ZZ Test plain paper' } })
    fireEvent.change(screen.getByLabelText('Library body (optional)'), { target: { value: 'A first line.\n\nA second line.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    expect(paperWrites()[0]!.row).toMatchObject({ document_name: 'ZZ Test plain paper', book_body_format: 'plain', book_body_html: 'A first line.\n\nA second line.' })
  })

  it('Add Contract: the words stand above the fold of facts, and the fold’s line says what it holds', () => {
    open(ONE)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    const fold = screen.getByTestId('contract-book-add-facts')
    expect(before(screen.getByLabelText('Document name'), screen.getByLabelText('Library body (optional)'))).toBe(true)
    expect(before(screen.getByLabelText('Library body (optional)'), fold)).toBe(true)
    for (const label of ['Canonical document URL (optional)', 'Tags (comma-separated)', 'Audience']) expect(fold.contains(screen.getByLabelText(label)), label).toBe(true)
    expect(fold.contains(screen.getByRole('group', { name: 'Library body format' }))).toBe(true)
    expect((fold as HTMLDetailsElement).open).toBe(false)
    expect(fold.querySelector('summary')!.textContent).toBe('The paper’s facts For staff, no tags, kept as plain text.')
    fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), { target: { value: 'vendor, site' } })
    fireEvent.change(screen.getByLabelText('Audience'), { target: { value: 'sub' } })
    expect(fold.querySelector('summary')!.textContent).toBe('The paper’s facts For subs, 2 tags, kept as plain text.')
  })

  it('Edit: the words stand above the fold, and a paper kept as HTML stays HTML', async () => {
    open(ONE, [doc()])
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
    const fold = screen.getByTestId('contract-book-edit-facts')
    expect(before(screen.getByLabelText('Library body'), fold)).toBe(true)
    expect(fold.contains(screen.getByLabelText('Tags (comma-separated)'))).toBe(true)
    const format = within(screen.getByRole('group', { name: 'Library body format' }))
    expect(format.getByRole('button', { name: 'HTML' }).getAttribute('aria-pressed')).toBe('true')
    expect(fold.querySelector('summary')!.textContent).toContain('kept as HTML.')
  })
})

describe('what the signer reads, beside the words (punch list #459, step 3)', () => {
  const views = () => within(screen.getByRole('group', { name: 'Show the words, what the signer reads, or both' }))

  it('Add Contract: the signer’s view stands beside the box, says so while empty, and follows the typing', async () => {
    open(ONE)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    const read = screen.getByTestId('contract-book-add-read')
    expect(read.getAttribute('data-theme')).toBe('light')
    expect(read.textContent).toContain('As the signer reads it')
    expect(read.textContent).toContain('Nothing to read yet. What you type shows here as the signer will read it.')
    fireEvent.change(screen.getByLabelText('Library body (optional)'), { target: { value: 'A first line.\n\nA second line.' } })
    await waitFor(() => expect(read.textContent).toContain('A first line.\n\nA second line.'))
    // Plain text prints as it reads, so nothing is said about the PDF.
    expect(screen.queryByText(/The signed PDF prints these words as plain paragraphs/)).toBeNull()
  })

  it('Write shows the box alone, Read the signer’s view alone, and the typed words are kept through both', async () => {
    open(ONE)
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    const box = () => screen.getByLabelText('Library body (optional)') as HTMLTextAreaElement
    fireEvent.change(box(), { target: { value: 'Typed words.' } })
    expect(['Write', 'Both', 'Read'].map((name) => views().getByRole('button', { name }).getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    fireEvent.click(views().getByRole('button', { name: 'Write' }))
    expect(screen.queryByTestId('contract-book-add-read')).toBeNull()
    fireEvent.click(views().getByRole('button', { name: 'Read' }))
    await waitFor(() => expect(screen.getByTestId('contract-book-add-read').textContent).toContain('Typed words.'))
    expect(screen.getByTestId('contract-book-add-write').style.display).toBe('none')
    fireEvent.click(views().getByRole('button', { name: 'Both' }))
    expect(box().value).toBe('Typed words.')
    expect(screen.getByTestId('contract-book-add-write').style.display).toBe('block')
  })

  it('Edit: a paper kept as HTML reads as the signer reads it, and the form says the PDF prints it plain', async () => {
    open(ONE, [doc({ book_body_html: '<h2>A heading</h2><p>Words with a <strong>bold</strong> one.</p>' })])
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
    const read = screen.getByTestId('contract-book-edit-read')
    expect(read.querySelector('h2')!.textContent).toBe('A heading')
    expect(read.querySelector('strong')!.textContent).toBe('bold')
    expect(screen.getByText('The signed PDF prints these words as plain paragraphs. A heading or a bold word shows on the signing page only.')).toBeTruthy()
    // What is typed is never drawn as markup it did not hold: a script typed into the box does not run or show.
    fireEvent.change(screen.getByLabelText('Library body'), { target: { value: '<p>Kept.</p><script>window.x = 1</script>' } })
    await waitFor(() => expect(read.textContent).toContain('Kept.'))
    expect(read.querySelector('script')).toBeNull()
  })
})

describe('what this save changes, before Save (punch list #459, step 4)', () => {
  const edit = async (body: string, format = 'plain') => {
    open(ONE, [doc({ book_body_html: body, book_body_format: format })])
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
  }

  it('says nothing until the words differ from the saved ones, then counts the paragraphs', async () => {
    await edit('The first line of words stays here.\n\nA second paragraph.')
    expect(screen.queryByTestId('contract-book-save-changes')).toBeNull()
    fireEvent.change(screen.getByLabelText('Library body'), { target: { value: 'The first line of words stays there.\n\nA second paragraph.\n\nA third one.' } })
    const note = await screen.findByTestId('contract-book-save-changes')
    expect(note.textContent).toContain('This save changes the words: 1 paragraph changed, 1 added.')
    fireEvent.change(screen.getByLabelText('Library body'), { target: { value: 'The first line of words stays here.\n\nA second paragraph.' } })
    await waitFor(() => expect(screen.queryByTestId('contract-book-save-changes')).toBeNull())
  })

  it('See what this save changes marks the words that went and came, and reads who signed only then', async () => {
    await edit('The first line of words stays here.\n\nA second paragraph.')
    fireEvent.change(screen.getByLabelText('Library body'), { target: { value: 'The first line of words stays there.\n\nA second paragraph.' } })
    const note = await screen.findByTestId('contract-book-save-changes')
    expect(note.querySelector('del')).toBeNull()
    fireEvent.click(within(note).getByRole('button', { name: 'See what this save changes' }))
    expect(note.textContent).toContain('From the saved words to what you typed: 1 paragraph changed')
    expect(note.querySelector('del')!.textContent).toBe('here.')
    expect(note.querySelector('ins')!.textContent).toBe('there.')
    await waitFor(() => expect(screen.getByTestId('contract-book-save-signers').textContent).toBe('Nobody has signed this paper yet.'))
    fireEvent.click(within(note).getByRole('button', { name: 'Close what this save changes' }))
    expect(note.querySelector('del')).toBeNull()
    expect(calls.writes).toEqual([])
  })

  it('a change of format with the same words says the layout alone changes', async () => {
    await edit('<p>One line.</p>', 'html')
    const format = within(screen.getByRole('group', { name: 'Library body format' }))
    fireEvent.change(screen.getByLabelText('Library body'), { target: { value: 'One line.' } })
    fireEvent.click(format.getByRole('button', { name: 'Plain text' }))
    expect((await screen.findByTestId('contract-book-save-changes')).textContent).toContain('This save changes the layout only. The words read the same.')
  })
})
