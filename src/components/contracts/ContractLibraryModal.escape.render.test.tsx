// @vitest-environment jsdom
/**
 * Escape and the Contract library (finding 595, a walk of 2026-11-30). **Save and send…** opens *Who is it with?* over
 * the library, and one Escape there closed the library under it too: the library closed on any Escape. It now closes
 * only when it is the window on top and nothing above it took the key. The entry's delete confirm, drawn inside the
 * library, takes the key for itself. Made-up names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { resetModalStackForTests } from '../../lib/modalStack'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { ContractQuickSendPicker } from '../people/ContractQuickSendPicker'
import { ContractLibraryModal } from './ContractLibraryModal'

const TEMPLATES = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 }]
const BOOK = [{ id: 'b1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: 'Placeholder words.', book_body_format: 'plain', tags: [], canonical_document_url: null, updated_at: '2026-11-20T15:00:00Z', book_version_date: null, audience: 'staff', form_template_id: null, settings_def: null }]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const any = (x: unknown) => x as any

/** A window that says it is open over the library and holds no key of its own, as the send window does. */
function WindowAbove() {
  useModalStackEntry()
  return <div role="dialog" aria-label="A window above" />
}

function library(onClose: () => void, canDelete = false) {
  return <ContractLibraryModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={[]} canDeletePeopleContracts={canDelete} onSaved={() => {}} canUseFormStudio={false} />
}
const escape = () => fireEvent.keyDown(window, { key: 'Escape' })

beforeEach(() => resetModalStackForTests())
afterEach(cleanup)

describe('Escape and the Contract library (finding 595)', () => {
  it('closes the library when it is the window on top', () => {
    const onClose = vi.fn()
    renderWithProviders(library(onClose))
    escape()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves the library open while a window stands over it, and closes it once that window is gone', () => {
    const onClose = vi.fn()
    const view = renderWithProviders(
      <>
        {library(onClose)}
        <WindowAbove />
      </>,
    )
    escape()
    expect(onClose).not.toHaveBeenCalled()
    view.rerender(<>{library(onClose)}</>)
    escape()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('the quick send’s pick, opened over the library, closes alone on Escape', () => {
    const closeLibrary = vi.fn()
    const closePick = vi.fn()
    renderWithProviders(
      <>
        {library(closeLibrary)}
        <ContractQuickSendPicker documentName="ZZ Test site rules" rosterNames={['ZZ Test Learner']} personDocuments={[]} busy={false} onPick={() => {}} onClose={closePick} />
      </>,
    )
    escape()
    expect(closePick).toHaveBeenCalledTimes(1)
    expect(closeLibrary).not.toHaveBeenCalled()
  })

  it('leaves the library open when something above already took the key', () => {
    const onClose = vi.fn()
    renderWithProviders(library(onClose))
    const taken = (e: KeyboardEvent) => e.preventDefault()
    window.addEventListener('keydown', taken, true)
    escape()
    window.removeEventListener('keydown', taken, true)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('the entry’s delete confirm takes Escape for itself: the confirm goes and the library stays', async () => {
    const onClose = vi.fn()
    renderWithProviders(library(onClose, true))
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete… ZZ Test site rules' }))
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    escape()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    // With the confirm gone the next Escape is the library's own.
    escape()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('the Packets tab’s small things (finding 621)', () => {
  it('the picked packet says so, the name box is named, and the delete confirm says its papers go with it', () => {
    renderWithProviders(library(() => {}, true))
    fireEvent.click(screen.getByRole('tab', { name: /^Packets/ }))
    const packet = screen.getByRole('button', { name: /ZZ Test papers/ })
    // The first packet is picked when the tab opens.
    expect(packet.getAttribute('aria-pressed')).toBe('true')
    expect((screen.getByLabelText('Packet name') as HTMLInputElement).value).toBe('ZZ Test papers')
    fireEvent.click(screen.getByRole('button', { name: /^Delete packet/ }))
    const confirm = screen.getByRole('alertdialog')
    expect(confirm.textContent).toContain('Delete ZZ Test papers? Its 1 paper leaves the Contract library with it. Copies people already hold stay on file. This cannot be undone.')
    expect(confirm.textContent).not.toContain('—')
  })
})
