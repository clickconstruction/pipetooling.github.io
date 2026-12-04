// @vitest-environment jsdom
/**
 * The Contract library's template shelf (punch list #459, step 6).
 *   - A library with no template draws its list as it always did.
 *   - A paper ticked onto the shelf stands under **Templates**, above **Papers in use**, with its chip and how many
 *     papers it started. Its row has **Start a paper from this** where a paper has **Send to…**.
 *   - A paper started from a template is a paper in use that says *Started from …*.
 *   - The tick is the tag's only door: the Tags box never shows it, and a save writes it only when the tick is on.
 *   - A new paper's form offers the shelf in its **Start from** row until a word is typed.
 * Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({
  writes: [] as Array<{ table: string; act: string; row?: Record<string, unknown> }>,
  rpcArgs: [] as Array<Record<string, unknown>>,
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
          return chain({ data: { id: 'paper-new', updated_at: '2026-12-04T00:00:00Z', ...row }, error: null })
        },
        update: (row: Record<string, unknown>) => {
          calls.writes.push({ table, act: 'update', row })
          return chain({ data: null, error: null })
        },
        delete: () => chain({ data: null, error: null }),
        select: () => chain({ data: [], error: null }),
      }),
      rpc: (_name: string, args: Record<string, unknown>) => {
        calls.rpcArgs.push(args ?? {})
        return Promise.resolve({ data: null, error: null })
      },
    },
  }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { TEMPLATE_TAG } from '../../lib/contracts/templateShelf'
import { ContractBookModal, type ContractBookTemplateDocument } from './ContractBookModal'

const PACKETS = [
  { id: 't1', name: 'ZZ Test site papers', sequence_order: 1 },
  { id: 't2', name: 'ZZ Test onboarding', sequence_order: 2 },
] as never[]
const doc = (over: Partial<ContractBookTemplateDocument> = {}): ContractBookTemplateDocument =>
  ({ id: 'd1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: 'Placeholder words.', book_body_format: 'plain', tags: [], canonical_document_url: null, updated_at: '2026-11-01T00:00:00Z', book_version_date: null, audience: 'staff', ...over }) as ContractBookTemplateDocument

const TEMPLATE = doc({ id: 'tp', document_name: 'ZZ Test rules template', sequence_order: 2, tags: ['yard', TEMPLATE_TAG], book_body_html: 'Template placeholder words.' })
const STARTED = doc({ id: 'st', document_name: 'ZZ Test gate rules', sequence_order: 3, tags: ['copy-of:tp'] })
const PLAIN = doc()
const SHELF = [PLAIN, TEMPLATE, STARTED]

function ui(docs: ContractBookTemplateDocument[], over: { onQuickSend?: (name: string) => void; onPickEntry?: () => void; onUnsaved?: (held: boolean) => void } = {}) {
  return <ContractBookModal open embedded onClose={() => {}} templates={PACKETS} templateDocuments={docs} onSaved={() => {}} onQuickSend={over.onQuickSend} onPickEntry={over.onPickEntry} onUnsaved={over.onUnsaved} />
}
const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const tick = () => screen.getByRole('checkbox', { name: 'Keep it on the template shelf' }) as HTMLInputElement
const rowOf = (name: string) => screen.getByText(name, { selector: 'strong' }).closest('li') as HTMLElement
const inserts = () => calls.writes.filter((w) => w.table === 'contract_template_documents' && w.act === 'insert')

beforeEach(() => {
  calls.writes.length = 0
  calls.rpcArgs.length = 0
})
afterEach(() => cleanup())

describe('the list', () => {
  it('a library with no template has no halves and no filter', () => {
    renderWithProviders(ui([PLAIN, doc({ id: 'd2', document_name: 'ZZ Test tool rules', sequence_order: 2 })]))
    expect(screen.queryByTestId('contract-book-shelf-filter')).toBeNull()
    expect(document.querySelector('[data-shelf-heading]')).toBeNull()
    expect(document.querySelector('[data-template-chip]')).toBeNull()
  })

  it('puts Templates above Papers in use, each under its heading', () => {
    renderWithProviders(ui(SHELF))
    const items = Array.from(document.querySelectorAll('ul > li')).map((li) => li.getAttribute('data-shelf-heading') ?? li.querySelector('strong')?.textContent)
    expect(items).toEqual(['templates', 'ZZ Test rules template', 'inUse', 'ZZ Test site rules', 'ZZ Test gate rules'])
    expect(screen.getByRole('heading', { name: 'Templates' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Papers in use' })).toBeTruthy()
  })

  it('a template’s row has its chip, what it started, and Start a paper from this in place of Send to…', () => {
    renderWithProviders(ui(SHELF, { onQuickSend: () => {} }))
    const row = rowOf('ZZ Test rules template')
    expect(row.querySelector('[data-template-chip]')?.textContent).toBe('Template')
    expect(row.querySelector('[data-template-started]')?.textContent).toBe('Started 1 paper')
    expect(row.querySelector('[data-template-started] [data-value="worked-out"]')?.textContent).toBe('1')
    expect(within(row).getByRole('button', { name: 'Start a paper from this: ZZ Test rules template' })).toBeTruthy()
    expect(within(row).queryByRole('button', { name: /Send to/ })).toBeNull()
    expect(within(row).queryByRole('button', { name: /Make a copy/ })).toBeNull()
    // The tag is the app's: no chip reads it.
    expect(row.textContent).not.toContain(TEMPLATE_TAG)
    expect(row.textContent).toContain('yard')
    // A paper in use keeps its send and its copy.
    const plain = rowOf('ZZ Test site rules')
    expect(within(plain).getByRole('button', { name: 'Send to… ZZ Test site rules' })).toBeTruthy()
    expect(within(plain).getByRole('button', { name: 'Make a copy of ZZ Test site rules' })).toBeTruthy()
  })

  it('a template that started nothing says so', () => {
    renderWithProviders(ui([PLAIN, TEMPLATE]))
    expect(rowOf('ZZ Test rules template').querySelector('[data-template-started]')?.textContent).toBe('It has started no paper yet.')
  })

  it('a paper started from a template says so, and a copy of a paper in use still reads Copy of', () => {
    renderWithProviders(ui([...SHELF, doc({ id: 'cp', document_name: 'ZZ Test site rules (copy)', sequence_order: 4, tags: ['copy-of:d1'] })]))
    expect(rowOf('ZZ Test gate rules').querySelector('[data-copy-of]')?.textContent).toBe('Started from ZZ Test rules template')
    expect(rowOf('ZZ Test site rules (copy)').querySelector('[data-copy-of]')?.textContent).toBe('Copy of ZZ Test site rules')
  })

  it('the presses keep one half, with each half’s count', () => {
    renderWithProviders(ui(SHELF))
    const filter = screen.getByRole('group', { name: 'Which papers show' })
    expect(within(filter).getAllByRole('button').map((b) => b.textContent)).toEqual(['All 3', 'Templates 1', 'Papers in use 2'])
    fireEvent.click(within(filter).getByRole('button', { name: /^Templates/ }))
    expect(Array.from(document.querySelectorAll('ul > li strong')).map((s) => s.textContent)).toEqual(['ZZ Test rules template'])
    expect(within(filter).getByRole('button', { name: /^Templates/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(filter).getByRole('button', { name: /^Papers in use/ }))
    expect(Array.from(document.querySelectorAll('ul > li strong')).map((s) => s.textContent)).toEqual(['ZZ Test site rules', 'ZZ Test gate rules'])
  })

  it('a half that holds none of the papers says so and names the press', () => {
    renderWithProviders(ui([TEMPLATE]))
    fireEvent.click(screen.getByRole('button', { name: /^Papers in use/ }))
    expect(screen.getByTestId('contract-book-shelf-empty').textContent).toBe('This half holds none of these papers. Press All to see every paper.')
  })

  it('the window that loads a paper into another form offers no start', () => {
    renderWithProviders(ui(SHELF, { onPickEntry: () => {} }))
    expect(screen.queryByRole('button', { name: /Start a paper from this/ })).toBeNull()
  })
})

describe('Start a paper from this', () => {
  it('opens the new-paper form on the template’s words, and writes nothing', () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Start a paper from this: ZZ Test rules template' }))
    const lead = screen.getByTestId('contract-book-start-lead')
    expect(lead.textContent).toContain('A paper started from ZZ Test rules template')
    expect(lead.textContent).toContain('It starts with the template’s words. Change them and save. ZZ Test rules template stays as it is.')
    expect(box('Library body (optional)').value).toBe('Template placeholder words.')
    expect(box('Packet').value).toBe('t1')
    expect(box('Tags (comma-separated)').value).toBe('yard')
    expect(tick().checked).toBe(false)
    // The form holds words already, so it offers no other start.
    expect(screen.queryByTestId('contract-book-start-from')).toBeNull()
    expect(calls.writes).toEqual([])
  })

  it('saves a paper in use that names the template, and never the template’s own tag', async () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Start a paper from this: ZZ Test rules template' }))
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test dock rules' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(inserts()).toHaveLength(1))
    expect(inserts()[0]!.row!.tags).toEqual(['yard', 'copy-of:tp'])
    expect(inserts()[0]!.row!.document_name).toBe('ZZ Test dock rules')
  })
})

describe('the tick', () => {
  it('a new paper ticked onto the shelf saves the tag, and has no Save and send…', async () => {
    renderWithProviders(ui([PLAIN], { onQuickSend: () => {} }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Packet'), { target: { value: 't1' } })
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test yard template' } })
    fireEvent.change(box('Library body (optional)'), { target: { value: 'Yard placeholder words.' } })
    expect(screen.getByRole('button', { name: 'Save and send…' })).toBeTruthy()
    fireEvent.click(tick())
    expect(screen.queryByRole('button', { name: 'Save and send…' })).toBeNull()
    expect(screen.getByTestId('contract-book-add-facts').querySelector('summary')?.textContent).toContain('on the template shelf')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(inserts()).toHaveLength(1))
    expect(inserts()[0]!.row!.tags).toEqual([TEMPLATE_TAG])
  })

  it('a template’s Edit form shows the tick on and keeps the tag out of the Tags box', () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test rules template' }))
    expect(tick().checked).toBe(true)
    expect(box('Tags (comma-separated)').value).toBe('yard')
  })

  it('unticking takes the paper off the shelf at the save, and ticking puts one on', async () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test rules template' }))
    fireEvent.click(tick())
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcArgs).toHaveLength(1))
    expect(calls.rpcArgs[0]!.p_tags).toEqual(['yard'])
    cleanup()
    calls.rpcArgs.length = 0
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test gate rules' }))
    fireEvent.click(tick())
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcArgs).toHaveLength(1))
    // The tag a copy carries stays: the tick adds its own beside it.
    expect(calls.rpcArgs[0]!.p_tags).toEqual([TEMPLATE_TAG, 'copy-of:tp'])
  })

  it('a tag of the tick’s shape typed into the Tags box is not saved', async () => {
    renderWithProviders(ui([PLAIN]))
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    fireEvent.change(box('Tags (comma-separated)'), { target: { value: `north, ${TEMPLATE_TAG}` } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcArgs).toHaveLength(1))
    expect(calls.rpcArgs[0]!.p_tags).toEqual(['north'])
  })

  it('a form, which the library never copies, has no tick', () => {
    renderWithProviders(ui([doc({ id: 'f1', document_name: 'ZZ Test form paper', form_template_id: 'form-1' } as never)]))
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test form paper' }))
    expect(screen.queryByRole('checkbox', { name: 'Keep it on the template shelf' })).toBeNull()
  })
})

describe('Start from, on a new paper', () => {
  it('offers a blank page, the shelf and a copy of any paper', () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    const pick = box('Start from') as unknown as HTMLSelectElement
    expect(Array.from(pick.querySelectorAll('optgroup')).map((g) => `${g.label}: ${Array.from(g.querySelectorAll('option')).map((o) => o.textContent).join(' | ')}`)).toEqual([
      'A template: ZZ Test rules template',
      'A copy of a paper: ZZ Test site rules | ZZ Test gate rules',
    ])
    expect(pick.options[0]!.textContent).toBe('A blank page')
    expect(pick.value).toBe('')
  })

  it('a template picked there fills the form, and a name already typed stays', () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test dock rules' } })
    fireEvent.change(box('Start from'), { target: { value: 'tp' } })
    expect(screen.getByTestId('contract-book-start-lead').textContent).toContain('A paper started from ZZ Test rules template')
    expect(box('Library body (optional)').value).toBe('Template placeholder words.')
    expect(box('Document name').value).toBe('ZZ Test dock rules')
    expect(screen.queryByTestId('contract-book-start-from')).toBeNull()
  })

  it('a name typed before the pick is still the form’s change, so the library asks before it closes on it', async () => {
    const onUnsaved = vi.fn()
    const lastTold = () => onUnsaved.mock.calls[onUnsaved.mock.calls.length - 1]?.[0] as boolean | undefined
    renderWithProviders(ui(SHELF, { onUnsaved }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test dock rules' } })
    fireEvent.change(box('Start from'), { target: { value: 'tp' } })
    await waitFor(() => expect(lastTold()).toBe(true))
    await new Promise((done) => setTimeout(done, 30))
    expect(lastTold()).toBe(true)
  })

  it('a start with nothing typed before it holds nothing unsaved', async () => {
    const onUnsaved = vi.fn()
    const lastTold = () => onUnsaved.mock.calls[onUnsaved.mock.calls.length - 1]?.[0] as boolean | undefined
    renderWithProviders(ui(SHELF, { onUnsaved }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Start from'), { target: { value: 'tp' } })
    expect(box('Library body (optional)').value).toBe('Template placeholder words.')
    await new Promise((done) => setTimeout(done, 30))
    expect(lastTold()).not.toBe(true)
  })

  it('a paper picked there opens as its copy', () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Start from'), { target: { value: 'd1' } })
    expect(screen.getByTestId('contract-book-copy-lead').textContent).toContain('A copy of ZZ Test site rules')
    expect(box('Document name').value).toBe('ZZ Test site rules (copy)')
  })

  it('stays through a typed name, and goes when a fact is changed, which the pick would replace unseen', () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test dock rules' } })
    expect(screen.getByTestId('contract-book-start-from')).toBeTruthy()
    fireEvent.click(tick())
    expect(screen.queryByTestId('contract-book-start-from')).toBeNull()
    fireEvent.click(tick())
    expect(screen.getByTestId('contract-book-start-from')).toBeTruthy()
  })

  it('goes at the first typed word', () => {
    renderWithProviders(ui(SHELF))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(screen.getByTestId('contract-book-start-from')).toBeTruthy()
    fireEvent.change(box('Library body (optional)'), { target: { value: 'A' } })
    expect(screen.queryByTestId('contract-book-start-from')).toBeNull()
  })

  it('an empty shelf says how a paper gets onto it', () => {
    renderWithProviders(ui([PLAIN]))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(screen.getByTestId('contract-book-start-from').textContent).toContain('The template shelf is empty. Tick Keep it on the template shelf in a paper’s facts to put one there.')
  })
})
