// @vitest-environment jsdom
/**
 * Person desk → Paperwork (finding 841): the press on the On file row reads File a document, the
 * row it opens wears the same name, and the form inside is the one People → Subs opens. The
 * Contracts row keeps Add document, so two presses with one name no longer open two forms.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { PersonDeskPaperworkSection } from './PersonDeskPaperworkSection'
import type { PersonDeskViewer } from '../../../lib/people/personDeskGates'
import { renderWithProviders } from '../../../test/renderSmokeMocks'

vi.mock('../../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})

vi.mock('../../../lib/supabase', () => {
  function makeBuilder(): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'in', 'or', 'order']) builder[m] = () => builder
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(onFulfilled, onRejected)
    return builder
  }
  return { supabase: { from: () => makeBuilder() } }
})

const OFFICE: PersonDeskViewer = { role: 'assistant', isDev: false, canAccessPay: true, canAccessHours: true, canAccessVehicles: true, canAccessLicenses: true, canAccessContracts: true, readOnly: false }

afterEach(cleanup)

describe('PersonDeskPaperworkSection: File a document (finding 841)', () => {
  it('names the press File a document, and the row it opens wears the same name', async () => {
    renderWithProviders(<PersonDeskPaperworkSection payName="Jesse Ramos" personId="p-jesse" viewer={OFFICE} changeKey={0} onChanged={() => {}} />)
    await screen.findByText('No documents yet — assign a packet below')
    const press = screen.getByRole('button', { name: 'File a document' })
    expect(screen.queryByRole('button', { name: /Add document/ })).toBeNull()

    fireEvent.click(press)
    expect(screen.getByLabelText('File a document for Jesse Ramos')).toBeTruthy()
    // The press steps aside while its form is open, and the row's label is the name that is left.
    expect(screen.queryByRole('button', { name: 'File a document' })).toBeNull()
    expect(screen.getByText('File a document')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Add document')
  })

  it('offers no press to a person in training mode', async () => {
    renderWithProviders(<PersonDeskPaperworkSection payName="Jesse Ramos" personId="p-jesse" viewer={{ ...OFFICE, readOnly: true }} changeKey={0} onChanged={() => {}} />)
    await screen.findByText('No documents yet — assign a packet below')
    expect(screen.queryByRole('button', { name: 'File a document' })).toBeNull()
  })
})
