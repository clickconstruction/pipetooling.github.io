// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import EstimateDraftLineItems, { type EstimateDraftLineItemsProps } from './EstimateDraftLineItems'
import EstimateDraftStepRail from './EstimateDraftStepRail'
import { installDomShims } from '../../test/renderSmokeMocks'

// The catalog's window is its own test's; closed here, it draws nothing.
vi.mock('./EstimateLineItemCatalogModal', () => ({ EstimateLineItemCatalogModal: () => null }))

/** The page at a phone's width, or past it: the one media query the block asks. */
function setWidth(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('max-width: 640px'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const LINES = [
  { line_item: 'ZZ Test tank', description: '', quantity: 2, unit_price_cents: 10000, amount_cents: 20000 },
  { line_item: 'ZZ Test freight', description: '', quantity: 1, unit_price_cents: 5000, amount_cents: 5000 },
  { line_item: 'Credit: ZZ Test tank', description: '', quantity: 1, unit_price_cents: -3000, amount_cents: -3000 },
]

function props(over: Partial<EstimateDraftLineItemsProps> = {}): EstimateDraftLineItemsProps {
  return {
    isCO: true,
    totalCents: 22000,
    flash: false,
    stepDot: <span className="est-step-margin-dot done">✓</span>,
    lines: LINES,
    internalNotes: '',
    lineItemRecentChips: [],
    applyFromCatalogEntry: vi.fn(),
    catalogModalOpen: false,
    setCatalogModalOpen: vi.fn(),
    catalogLineItems: [],
    loadCatalogFromDb: vi.fn(async () => {}),
    canManageEstimateCatalog: true,
    addCoLine: vi.fn(),
    coFocusLineIndexRef: { current: null },
    updateLine: vi.fn(),
    setLines: vi.fn(),
    catalogIconHovered: false,
    setCatalogIconHovered: vi.fn(),
    ...over,
  }
}

afterEach(cleanup)

describe('EstimateDraftLineItems at a phone’s width', () => {
  it('draws the two chips as one box, a thumb tall', () => {
    installDomShims()
    setWidth(true)
    render(<EstimateDraftLineItems {...props()} />)
    const add = screen.getByRole('button', { name: '+ Added work' })
    const credit = screen.getByRole('button', { name: '− Credit / removed work' })
    expect(add.style.minHeight).toBe('44px')
    expect(credit.style.minHeight).toBe(add.style.minHeight)
    expect(credit.style.padding).toBe(add.style.padding)
    expect(credit.style.lineHeight).toBe(add.style.lineHeight)
  })

  it('tells one line item from the next with a rule under each', () => {
    installDomShims()
    setWidth(true)
    render(<EstimateDraftLineItems {...props()} />)
    const rows = screen.getAllByTestId('est-draft-line')
    expect(rows).toHaveLength(LINES.length)
    for (const row of rows) expect(row.style.borderBottom).toContain('var(--border-rule)')
  })

  it('puts the catalog’s book across from the net change, not on a line of its own', () => {
    installDomShims()
    setWidth(true)
    render(<EstimateDraftLineItems {...props()} />)
    const total = screen.getByTestId('est-draft-total')
    expect(total.textContent).toContain('Net change to contract:')
    expect(within(total).getByRole('button', { name: 'Open line item catalog' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Open line item catalog' })).toHaveLength(1)
  })

  it('keeps the book beside the chips past a phone’s width', () => {
    installDomShims()
    setWidth(false)
    render(<EstimateDraftLineItems {...props()} />)
    const total = screen.getByTestId('est-draft-total')
    expect(within(total).queryByRole('button', { name: 'Open line item catalog' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Open line item catalog' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: '+ Added work' }).style.minHeight).toBe('34px')
  })
})

describe('the step circle before a heading', () => {
  it('sits on the middle of its heading’s letters, not a fixed drop below them', () => {
    installDomShims()
    const { container } = render(
      <EstimateDraftStepRail
        steps={[{ key: 'customer', number: 1, label: 'Customer', sublabel: '', status: 'attention', group: 'paper' }]}
        sendGate={{ ready: false, remaining: ['customer'], sentence: '1 step left: customer', confirmZeroNet: false }}
        onStepClick={vi.fn()}
        onSend={vi.fn()}
        sending={false}
        sendLabel="Send to customer"
        customerViewOn={false}
        onToggleCustomerView={vi.fn()}
      />,
    )
    const css = container.querySelector('style')?.textContent ?? ''
    const dot = css.slice(css.indexOf('.est-step-margin-dot {'), css.indexOf('.est-step-margin-dot.done'))
    expect(dot).toContain('vertical-align: middle;')
    expect(dot).not.toContain('vertical-align: -3px')
  })
})
