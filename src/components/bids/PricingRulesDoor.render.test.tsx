// @vitest-environment jsdom
/**
 * v2.8775: the Pricing tab's door to Pricing rules. The press names itself, opens the same window the Bid Board opens
 * with the same role gates, and reads the rules once, on the open. An open and a close never draw the screen above the
 * door again, so the bid under it stays as it was. Escape closes the window and goes no further.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { useRef, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DIFFICULTY_PRICE_V1, DIFFICULTY_PRICE_WORDS as W } from '../../lib/bids/difficultyPrice'
import type { DifficultyPriceIo, DifficultyPriceVersion } from '../../lib/bids/difficultyPriceIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import PricingRulesDoor from './PricingRulesDoor'

const auth = vi.hoisted(() => ({ role: 'estimator' as string }))

vi.mock('../../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../../test/renderSmokeMocks')
  const value = () => makeUseAuthValue({ role: auth.role })
  return { useAuth: value, useOptionalAuth: value, AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</> }
})

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const V1: DifficultyPriceVersion = { id: 'p1', version: 1, status: 'published', body: DIFFICULTY_PRICE_V1, note: '', publishedAt: '2026-11-15T10:00:00Z', publishedByName: 'the app', updatedAt: '2026-11-15T10:00:00Z' }

function fakeIo(): DifficultyPriceIo {
  return {
    loadVersions: vi.fn(async () => [V1]),
    saveDraft: vi.fn(async () => {
      throw new Error('the door never saves')
    }),
    publish: vi.fn(async () => {
      throw new Error('the door never publishes')
    }),
  }
}

/** A stand-in for the Pricing tab: it counts how often it is drawn. */
function Tab({ io, draws }: { io: DifficultyPriceIo; draws: { n: number } }) {
  const n = useRef(0)
  n.current += 1
  draws.n = n.current
  return (
    <div>
      <span data-testid="the-bid">Bid B482 · $172,400</span>
      <PricingRulesDoor text="price list version 1 · 2026-11-15 by the app" label="Pricing rules: price list version 1 · 2026-11-15 by the app" io={io} />
    </div>
  )
}

afterEach(() => {
  cleanup()
  auth.role = 'estimator'
})

describe('PricingRulesDoor', () => {
  it('the press names itself and opens the window; an estimator reads, with no press to save', async () => {
    const io = fakeIo()
    const draws = { n: 0 }
    renderWithProviders(<Tab io={io} draws={draws} />)
    const press = screen.getByRole('button', { name: 'Pricing rules: price list version 1 · 2026-11-15 by the app' })
    expect(press.textContent).toBe('price list version 1 · 2026-11-15 by the app')
    expect(press.getAttribute('aria-haspopup')).toBe('dialog')
    expect(press.title).toBe(W.doorTitle)
    // Nothing is read until the door is pressed.
    expect(io.loadVersions).not.toHaveBeenCalled()
    expect(screen.queryByTestId('difficulty-price-modal')).toBeNull()

    fireEvent.click(press)
    expect(await screen.findByText(W.readOnly)).toBeTruthy()
    expect(screen.getByRole('heading', { name: W.title })).toBeTruthy()
    expect(screen.queryByTestId('difficulty-price-save')).toBeNull()
    await waitFor(() => expect(io.loadVersions).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: W.close }))
    expect(screen.queryByTestId('difficulty-price-modal')).toBeNull()
    // The screen above the door was drawn once: the open and the close stayed inside the door.
    expect(draws.n).toBe(1)
    expect(screen.getByTestId('the-bid').textContent).toBe('Bid B482 · $172,400')
    expect(document.activeElement).toBe(press)
    // One open is one read of the rules, and none after it closes.
    expect(io.loadVersions).toHaveBeenCalledTimes(1)
    expect(io.saveDraft).not.toHaveBeenCalled()
    expect(io.publish).not.toHaveBeenCalled()
  })

  it('the controller gets the same press to save the Bid Board gives', async () => {
    auth.role = 'controller'
    renderWithProviders(<Tab io={fakeIo()} draws={{ n: 0 }} />)
    fireEvent.click(screen.getByTestId('pricing-rules-door'))
    const save = (await screen.findByTestId('difficulty-price-save')) as HTMLButtonElement
    expect(save.textContent).toBe(W.saveAs(2))
    // Nothing was changed, so the press is dead.
    expect(save.disabled).toBe(true)
    expect(screen.queryByText(W.readOnly)).toBeNull()
  })

  it('Escape closes the window and goes no further, so a drawer under it stays open', async () => {
    const io = fakeIo()
    const under = vi.fn()
    document.addEventListener('keydown', under)
    try {
      renderWithProviders(<Tab io={io} draws={{ n: 0 }} />)
      fireEvent.click(screen.getByTestId('pricing-rules-door'))
      expect(await screen.findByTestId('difficulty-price-modal')).toBeTruthy()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(screen.queryByTestId('difficulty-price-modal')).toBeNull()
      expect(under).not.toHaveBeenCalled()
      // With the window closed, Escape is the page's again.
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(under).toHaveBeenCalledTimes(1)
    } finally {
      document.removeEventListener('keydown', under)
    }
  })
})
