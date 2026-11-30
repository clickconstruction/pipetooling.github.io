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

function library(canUseFormStudio: boolean, canDeletePeopleContracts = false) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const any = (x: unknown) => x as any
  renderWithProviders(
    <ContractLibraryModal open onClose={() => {}} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={[]} canDeletePeopleContracts={canDeletePeopleContracts} onSaved={() => {}} canUseFormStudio={canUseFormStudio} />,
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

/**
 * The Packets tab on a narrow screen (punch list #376, findings 436, 438 and 456). Its two parts stood side by side
 * at 375 px, the second 47 px wide, and the window slid sideways. The layout is the stylesheet's now, so one rule
 * can stack the parts, and the tab's presses wear the marks that make them 44 px for a thumb.
 */
describe('the Contract library’s Packets tab on a narrow screen', () => {
  function packets() {
    const strip = library(false, true)
    fireEvent.click(within(strip).getByRole('tab', { name: 'Packets 1' }))
    return screen.getByRole('tabpanel')
  }

  it('its two parts wear the mark the stylesheet reads, and carry no columns of their own', () => {
    const panel = packets()
    expect(panel.classList.contains('contractLibraryTwoParts')).toBe(true)
    expect(panel.style.display).toBe('')
    expect(panel.style.gridTemplateColumns).toBe('')
    expect(panel.children).toHaveLength(2)
  })

  it('the window’s Close and the tab’s presses, its name box and each tick’s line wear the marks for a thumb', () => {
    const panel = packets()
    expect(screen.getByRole('button', { name: 'Close' }).classList.contains('contractLibraryPress')).toBe(true)
    expect(within(panel).getByRole('button', { name: '+ New packet' }).classList.contains('contractLibraryPress')).toBe(true)
    fireEvent.click(within(panel).getByRole('button', { name: /New hire/ }))
    expect(within(panel).getByPlaceholderText('e.g. All Teammates').classList.contains('contractLibraryField')).toBe(true)
    for (const name of ['Delete packet', 'Cancel', 'Save']) expect(within(panel).getByRole('button', { name }).classList.contains('contractLibraryPress'), name).toBe(true)
    const ticks = within(panel).getAllByRole('checkbox')
    expect(ticks.length).toBeGreaterThan(0)
    for (const tick of ticks) expect(tick.closest('label')?.classList.contains('contractLibraryTick')).toBe(true)
  })

  it('a pick still loads the packet into the second part', () => {
    const panel = packets()
    fireEvent.click(within(panel).getByRole('button', { name: /New hire/ }))
    expect((within(panel).getByPlaceholderText('e.g. All Teammates') as HTMLInputElement).value).toBe('New hire')
  })

  it('a packet’s save says it is done, by the packet’s name (finding 521)', async () => {
    const panel = packets()
    fireEvent.click(within(panel).getByRole('button', { name: /New hire/ }))
    fireEvent.change(within(panel).getByPlaceholderText('e.g. All Teammates'), { target: { value: 'New hire crew' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('New hire crew is saved.')).toBeTruthy()
  })
})

describe('the stylesheet’s rules for the library’s two parts and its presses', () => {
  const css = readFileSync('src/index.css', 'utf8')
  const flat = (s: string) => s.replace(/\s+/g, ' ')
  const start = css.indexOf('/* The Contract library\'s Packets and Scope tabs')
  const blockAfter = (media: string, from: number) => {
    const at = css.indexOf(media, from)
    expect(at).toBeGreaterThan(-1)
    return flat(css.slice(at, css.indexOf('\n}\n', at)))
  }

  it('at a desk the two parts stand side by side, and a Scope item is one row with its words taking the room', () => {
    expect(start).toBeGreaterThan(-1)
    expect(flat(css)).toContain('.contractLibraryTwoParts { display: grid; grid-template-columns: minmax(180px, 240px) minmax(0, 1fr); gap: 1rem; }')
    expect(flat(css)).toContain('.contractScopeRow { display: flex; }')
    expect(flat(css)).toContain('.contractScopeRowWords { flex: 1; min-width: 0; }')
  })

  it('under 640 px the two parts stack, a Scope item’s words take the whole line and its presses go under them', () => {
    const block = blockAfter('@media (max-width: 640px) {', start)
    expect(block).toContain('.contractLibraryTwoParts { grid-template-columns: minmax(0, 1fr); }')
    expect(block).toContain('.contractScopeRow { flex-wrap: wrap; justify-content: flex-end; }')
    expect(block).toContain('.contractScopeRowWords { flex: 1 1 100%; }')
    expect(block).not.toContain('overflow-x')
  })

  it('for a thumb no press or box of the library is under 44 px, and a Scope item’s small presses are 44 px square at the least', () => {
    const block = blockAfter('@media (pointer: coarse), (max-width: 640px) {', start)
    expect(block).toContain('.contractLibraryPress, .contractLibraryField, .contractLibraryTick { min-height: 44px; }')
    expect(block).toContain('.contractScopePress { min-height: 44px; min-width: 44px; }')
  })
})

/**
 * The library's presses and boxes on a phone (punch list #376, findings 462 and 486). Its row presses stood 24 to
 * 26 px, **Add Contract** 32 and the Edit form's three 32, and two of its boxes typed under 16 px. The window wears
 * the mark the app's shared phone rule reads and draws that rule; the stylesheet gives its boxes their own.
 */
describe('the Contract library’s presses and boxes on a phone', () => {
  it('the window wears the shell’s mark and draws the shared rule for it', () => {
    library(false)
    const dialog = screen.getByRole('dialog')
    expect(dialog.hasAttribute('data-contract-library')).toBe(true)
    const rule = dialog.querySelector('style')?.textContent ?? ''
    expect(rule).toContain('@media (max-width: 640px)')
    expect(rule).toContain('[data-contract-library] button { min-height: 44px !important; }')
    expect(rule).toContain('[data-contract-library] select { box-sizing: border-box; height: 44px !important; }')
  })

  it('the stylesheet gives the library’s boxes 44 px and a 16 px type on a narrow screen', () => {
    const css = readFileSync('src/index.css', 'utf8')
    const start = css.indexOf('/* The library\'s boxes on a narrow screen (finding 486)')
    expect(start).toBeGreaterThan(-1)
    const at = css.indexOf('@media (max-width: 640px) {', start)
    const block = css.slice(at, css.indexOf('\n}\n', at)).replace(/\s+/g, ' ')
    expect(block).toContain("[data-contract-library] input:not([type='checkbox']):not([type='radio']):not([type='file']), [data-contract-library] textarea { min-height: 44px; font-size: 16px !important; }")
    expect(block).toContain('[data-contract-library] select { font-size: 16px !important; }')
  })
})
