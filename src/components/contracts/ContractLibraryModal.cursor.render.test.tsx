// @vitest-environment jsdom
/**
 * Where the cursor stands in the Contract library (findings 651, 655 and 656, the walks of 2026-11-30).
 *   - 651: the window opened with the cursor still on the press behind it.
 *   - 655: **Edit** opened with the cursor on the page, and **Cancel** on Edit, on Add Contract and on a delete confirm
 *     dropped it there.
 *   - 656: a delete confirm opened with the cursor on **Delete…** under it, never on **Cancel**.
 * Every name here is made up.
 */
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { resetModalStackForTests } from '../../lib/modalStack'
import { ContractLibraryModal } from './ContractLibraryModal'

const TEMPLATES = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 }]
const BOOK = [{ id: 'b1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: 'Placeholder words.', book_body_format: 'plain', tags: [], canonical_document_url: null, updated_at: '2026-11-20T15:00:00Z', book_version_date: null, audience: 'staff', form_template_id: null, settings_def: null }]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const any = (x: unknown) => x as any

/** A page with the press that opens the library, as Documents and People each have. */
function Page() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open the library
      </button>
      <ContractLibraryModal open={open} onClose={() => setOpen(false)} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />
    </>
  )
}

function openLibrary() {
  renderWithProviders(<Page />)
  const opener = screen.getByRole('button', { name: 'Open the library' })
  opener.focus()
  fireEvent.click(opener)
  return opener
}
const press = (name: string | RegExp) => screen.getByRole('button', { name })
const cursor = () => document.activeElement

beforeEach(() => resetModalStackForTests())
afterEach(cleanup)

describe('the window itself (finding 651)', () => {
  it('takes the cursor on its heading when it opens, and hands it back to the press that opened it', () => {
    const opener = openLibrary()
    expect(cursor()).toBe(screen.getByRole('heading', { name: 'Contract library' }))
    fireEvent.click(press('Close'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cursor()).toBe(opener)
  })
})

describe('the two forms (finding 655)', () => {
  it('Edit opens with the cursor on the form, named for its paper, and Cancel hands it back to that row’s Edit', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    const form = screen.getByRole('group', { name: 'Edit ZZ Test site rules' })
    expect(cursor()).toBe(form)
    fireEvent.click(press('Cancel'))
    expect(cursor()).toBe(press('Edit ZZ Test site rules'))
  })

  it('Add Contract opens with the cursor on the form and never on the Packet pick, whose menu a phone would open (finding 703)', () => {
    openLibrary()
    fireEvent.click(press('Add Contract'))
    expect(cursor()).toBe(screen.getByRole('group', { name: 'New library entry' }))
    expect(cursor()).not.toBe(screen.getByLabelText('Packet'))
  })

  it('a copy’s form still opens with the cursor on its name, the box a copy is given first', () => {
    openLibrary()
    fireEvent.click(press('Make a copy of ZZ Test site rules'))
    expect(cursor()).toBe(screen.getByLabelText('Document name'))
  })

  it('Cancel on Add Contract hands the cursor back to Add Contract', () => {
    openLibrary()
    fireEvent.click(press('Add Contract'))
    expect(screen.queryByRole('button', { name: 'Add Contract' })).toBeNull()
    fireEvent.click(press('Cancel'))
    expect(cursor()).toBe(press('Add Contract'))
  })
})

describe('the words box on a phone (finding 704)', () => {
  const widthIs = (narrow: boolean) => {
    window.matchMedia = ((query: string) => ({ matches: narrow, media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
  }
  afterEach(() => widthIs(false))

  it('stands 8 lines at a phone’s width and 18 at a desk’s, so the signer’s view is near it', () => {
    widthIs(true)
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect((screen.getByLabelText('Library body') as HTMLTextAreaElement).rows).toBe(8)
    cleanup()
    widthIs(false)
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect((screen.getByLabelText('Library body') as HTMLTextAreaElement).rows).toBe(18)
  })
})

describe('the delete confirms (findings 655 and 656)', () => {
  it('a paper’s confirm opens on Cancel, and Cancel hands the cursor back to Delete…', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    const del = press('Delete… ZZ Test site rules')
    del.focus()
    fireEvent.click(del)
    const confirm = screen.getByRole('alertdialog')
    const cancel = [...confirm.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!
    expect(cursor()).toBe(cancel)
    fireEvent.click(cancel)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(cursor()).toBe(del)
  })

  it('Escape on a paper’s confirm hands the cursor back the same way', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    const del = press('Delete… ZZ Test site rules')
    del.focus()
    fireEvent.click(del)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(cursor()).toBe(del)
  })

  it('once the paper is deleted its Delete… is gone, so the cursor goes to Add Contract', async () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    const del = press('Delete… ZZ Test site rules')
    del.focus()
    fireEvent.click(del)
    const confirm = screen.getByRole('alertdialog')
    fireEvent.click([...confirm.querySelectorAll('button')].find((b) => b.textContent === 'Delete')!)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(cursor()).toBe(press('Add Contract'))
  })

  it('a packet’s confirm opens on Cancel, and Cancel hands the cursor back to Delete packet', () => {
    openLibrary()
    fireEvent.click(screen.getByRole('tab', { name: /^Packets/ }))
    const del = press(/^Delete packet/)
    del.focus()
    fireEvent.click(del)
    const confirm = screen.getByRole('alertdialog')
    const cancel = [...confirm.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!
    expect(cursor()).toBe(cancel)
    fireEvent.click(cancel)
    expect(cursor()).toBe(del)
  })
})
