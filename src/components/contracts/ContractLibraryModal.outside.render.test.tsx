// @vitest-environment jsdom
/**
 * The Contract library's *Outside the library* rows (finding 460, a walk of 2026-11-29). Each row is a paper that
 * lives only as personal copies, with one press, **Send to…**. The rows of the library proper said their paper in
 * each press's name since finding 419, and these did not: four presses read *Send to…* alike. Made-up names.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The Documents list is its own file's to test. Here it says when a paper's own page stands in its place.
vi.mock('./ContractBookModal', () => ({
  ContractBookModal: (p: { onPaperPage?: (open: boolean) => void }) => (
    <div data-testid="the-documents-list">
      <button type="button" onClick={() => p.onPaperPage?.(true)}>
        a page opens
      </button>
      <button type="button" onClick={() => p.onPaperPage?.(false)}>
        the list is back
      </button>
    </div>
  ),
}))
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractLibraryModal } from './ContractLibraryModal'

afterEach(cleanup)

const TEMPLATES = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 }]
const BOOK = [{ id: 'b1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, form_template_id: null }]
const COPIES = [
  { id: 'p1', document_name: 'ZZ Test one-off letter', person_name: 'ZZ Test Person A', status: 'sent' },
  { id: 'p2', document_name: 'ZZ Test tool loan slip', person_name: 'ZZ Test Person B', status: 'signed' },
  { id: 'p3', document_name: 'ZZ Test site rules', person_name: 'ZZ Test Person A', status: 'signed' },
]

describe('the Contract library’s rows outside the library (finding 460)', () => {
  it('each Send to… says its paper, the words on the press first, and sends that paper', () => {
    const sent: string[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const any = (x: unknown) => x as any
    renderWithProviders(
      <ContractLibraryModal open onClose={() => {}} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={any(COPIES)} canDeletePeopleContracts={false} onSaved={() => {}} canUseFormStudio={false} onQuickSend={(name) => sent.push(name)} />,
    )
    const letter = screen.getByRole('button', { name: 'Send to… ZZ Test one-off letter' })
    const slip = screen.getByRole('button', { name: 'Send to… ZZ Test tool loan slip' })
    expect(letter.textContent?.trim()).toBe('Send to…')
    expect(slip.textContent?.trim()).toBe('Send to…')
    // A paper the library holds is no row here.
    expect(screen.queryByRole('button', { name: 'Send to… ZZ Test site rules' })).toBeNull()
    fireEvent.click(slip)
    expect(sent).toEqual(['ZZ Test tool loan slip'])
  })

  it('the rows are put away while a paper’s own page stands in the list’s place, and are back with the list', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const any = (x: unknown) => x as any
    renderWithProviders(
      <ContractLibraryModal open onClose={() => {}} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={any(COPIES)} canDeletePeopleContracts={false} onSaved={() => {}} canUseFormStudio={false} onQuickSend={() => {}} />,
    )
    expect(screen.getByRole('button', { name: 'Send to… ZZ Test one-off letter' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'a page opens' }))
    expect(screen.queryByRole('button', { name: 'Send to… ZZ Test one-off letter' })).toBeNull()
    expect(screen.queryByText(/Outside the library/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'the list is back' }))
    expect(screen.getByRole('button', { name: 'Send to… ZZ Test one-off letter' })).toBeTruthy()
  })

  it('the Documents tab counts the papers the list draws, and the rows outside the library count on their own heading (finding 596)', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const any = (x: unknown) => x as any
    renderWithProviders(
      <ContractLibraryModal open onClose={() => {}} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={any(COPIES)} canDeletePeopleContracts={false} onSaved={() => {}} canUseFormStudio={false} onQuickSend={() => {}} />,
    )
    // One paper is in the library, and two more live only as someone's copy.
    expect(screen.getByRole('tab', { name: /^Documents/ }).textContent).toBe('Documents 1')
    expect(screen.getByText(/Outside the library/).textContent).toBe('Outside the library · 2')
  })
})
