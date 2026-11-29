// @vitest-environment jsdom
/**
 * The Contract library's tab strip (punch list #376, finding 405). At 375 px the fourth tab, *Forms*, ran past the
 * window's right edge and read *Fo…* over its count. The strip and its tabs now wear class names and carry no
 * padding or type size of their own, so one rule in the stylesheet can make four tabs fit a narrow window. The
 * rule itself is held by the second describe. The window's three lists are stood in for: this is the strip alone.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('./ContractBookModal', () => ({ ContractBookModal: () => <div data-testid="the-documents-list" /> }))
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractLibraryModal } from './ContractLibraryModal'

afterEach(cleanup)

const TEMPLATES = [{ id: 't1', name: 'New hire', sequence_order: 1 }]
const BOOK = [
  { id: 'b1', template_id: null, document_name: 'W-9', sequence_order: 1, form_template_id: null },
  { id: 'b2', template_id: null, document_name: 'Site rules', sequence_order: 2, form_template_id: 'f1' },
]

function library(canUseFormStudio: boolean) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const any = (x: unknown) => x as any
  renderWithProviders(
    <ContractLibraryModal open onClose={() => {}} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={[]} canDeletePeopleContracts={false} onSaved={() => {}} canUseFormStudio={canUseFormStudio} />,
  )
  return screen.getByRole('tablist', { name: 'Contract library sections' })
}

describe('the Contract library’s tab strip (punch list #376, finding 405)', () => {
  it('with Forms, the strip and its four tabs wear the marks the stylesheet reads, and carry no padding or size of their own', () => {
    const strip = library(true)
    expect(strip.classList.contains('contractLibraryTabs')).toBe(true)
    const tabs = within(strip).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Documents 2', 'Packets 1', 'Scope', 'Forms 1'])
    for (const tab of tabs) {
      expect(tab.classList.contains('contractLibraryTab')).toBe(true)
      expect(tab.style.padding).toBe('')
      expect(tab.style.fontSize).toBe('')
    }
  })

  it('a tab’s count is part of the tab, on its name’s line', () => {
    const strip = library(true)
    const forms = within(strip).getByRole('tab', { name: 'Forms 1' })
    expect(forms.querySelector('span')?.textContent).toBe('1')
    expect(forms.querySelector('br')).toBeNull()
  })

  it('without Forms there are three, and each still opens its own list', () => {
    const strip = library(false)
    expect(within(strip).getAllByRole('tab')).toHaveLength(3)
    expect(screen.getByTestId('the-documents-list')).toBeTruthy()
    fireEvent.click(within(strip).getByRole('tab', { name: 'Scope' }))
    expect(screen.getByTestId('the-scope-list')).toBeTruthy()
    expect(within(strip).getByRole('tab', { name: 'Scope' }).getAttribute('aria-selected')).toBe('true')
  })
})

describe('the stylesheet’s rule for the strip', () => {
  const css = readFileSync('src/index.css', 'utf8')
  const flat = (s: string) => s.replace(/\s+/g, ' ')

  it('at a desk a tab keeps the padding and the size it had', () => {
    expect(flat(css)).toContain('.contractLibraryTab { padding: 0.5rem 1rem; font-size: 0.9rem; }')
    expect(flat(css)).toContain('.contractLibraryTabs { display: flex; gap: 0.25rem; }')
  })

  it('on a narrow screen four tabs share the row: less padding, smaller type, one line each, 44 px tall, and never a sideways scroll', () => {
    const start = css.indexOf('/* The Contract library’s tab strip on a narrow screen')
    expect(start).toBeGreaterThan(-1)
    const media = css.indexOf('@media (max-width: 640px) {', start)
    const block = flat(css.slice(media, css.indexOf('\n}\n', media)))
    expect(block).toContain('.contractLibraryTabs { gap: 0; flex-wrap: wrap; }')
    expect(block).toContain('.contractLibraryTab { flex: 1 1 auto; min-width: 0; min-height: 44px; padding: 0.5rem 0.3rem; font-size: 0.8125rem; white-space: nowrap; }')
    expect(block).not.toContain('overflow-x')
  })
})
